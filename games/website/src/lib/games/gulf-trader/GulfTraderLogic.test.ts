import { describe, it, expect, beforeEach } from 'vitest';
import {
	GulfTraderLogic,
	type GulfTraderState,
	type GulfTraderEvent,
	type LobbyConfig,
	type SeatState,
	BOARD,
	PROPERTIES,
	PROPERTY_BY_ID
} from './GulfTraderLogic';

// ---------------------------------------------------------------------------
// Deterministic RNG control: FIFO queue of raw values, then a fallback.
// Dice consume two values each: value (n-1)/6 produces die face n.
// Deck shuffles at startMatch consume 10 values (5 per 6-card deck):
//  - fallback 0.999999 -> identity shuffle (deck order preserved)
//  - fallback 0        -> rotation (first drawn card = deck[1])
// ---------------------------------------------------------------------------

function rngCtl() {
	const queue: number[] = [];
	let fallback = 0.999999;
	return {
		rng: () => (queue.length ? queue.shift()! : fallback),
		setFallback(v: number) {
			fallback = v;
		},
		roll(a: number, b: number) {
			queue.push((a - 1) / 6, (b - 1) / 6);
		},
		value(v: number) {
			queue.push(v);
		}
	};
}

function human(nickname: string, token: 'camel' | 'dhow' | 'falcon' | 'palm'): SeatState {
	return { kind: 'human', nickname, token };
}

const CLOSED: SeatState = { kind: 'closed' };

function makeConfig(overrides: Partial<LobbyConfig> = {}): LobbyConfig {
	return {
		mode: 'quick',
		rounds: 12,
		startingMoney: 600,
		caravanProfit: 200,
		seats: [human('أحمد', 'camel'), human('سارة', 'dhow'), CLOSED, CLOSED],
		...overrides
	};
}

interface Harness {
	logic: GulfTraderLogic;
	state: () => GulfTraderState;
	events: GulfTraderEvent[];
	r: ReturnType<typeof rngCtl>;
}

function makeGame(overrides: Partial<LobbyConfig> = {}, fallback = 0.999999): Harness {
	const r = rngCtl();
	r.setFallback(fallback);
	const events: GulfTraderEvent[] = [];
	let state: GulfTraderState;
	const logic = new GulfTraderLogic(
		makeConfig(overrides),
		(s) => (state = s),
		{ onEvent: (e) => events.push(e) },
		r.rng
	);
	return { logic, state: () => state, events, r };
}

/** Run bot actions until the game needs a human (or ends). */
function runBots(logic: GulfTraderLogic, cap = 500): void {
	let n = 0;
	while (logic.botAct() && n++ < cap) {
		/* keep going */
	}
}

describe('GulfTraderLogic — lobby', () => {
	it('requires at least 2 active seats to start', () => {
		const { logic } = makeGame({ seats: [human('أحمد', 'camel'), CLOSED, CLOSED, CLOSED] });
		expect(logic.startMatch()).toBe(false);
		expect(logic.getState().phase).toBe('lobby');
	});

	it('starts with 2+ active seats and initializes players', () => {
		const { logic, state } = makeGame();
		expect(logic.startMatch()).toBe(true);
		const s = state();
		expect(s.phase).toBe('awaitRoll');
		expect(s.players).toHaveLength(2);
		expect(s.players[0].money).toBe(600);
		expect(s.players[0].position).toBe(0);
		expect(s.currentSeat).toBe(0);
	});

	it('cycles seats open → bots → closed → open', () => {
		const { logic } = makeGame({
			seats: [human('أحمد', 'camel'), { kind: 'open' }, CLOSED, CLOSED]
		});
		const kind = () => logic.getState().lobbySeats[1];
		expect(kind().kind).toBe('open');
		logic.cycleSeat(1);
		expect(kind()).toEqual({ kind: 'bot', personality: 'qasim' });
		logic.cycleSeat(1);
		expect(kind()).toEqual({ kind: 'bot', personality: 'mariam' });
		logic.cycleSeat(1);
		expect(kind()).toEqual({ kind: 'bot', personality: 'salem' });
		logic.cycleSeat(1);
		expect(kind().kind).toBe('closed');
		logic.cycleSeat(1);
		expect(kind().kind).toBe('open');
	});
});

describe('GulfTraderLogic — movement & purchases', () => {
	let h: Harness;

	beforeEach(() => {
		h = makeGame();
		h.logic.startMatch();
	});

	it('rolls, moves, and offers an unowned property for purchase', () => {
		h.r.roll(6, 5); // 0 -> 11 (resin-field)
		h.logic.rollDice();
		const s = h.state();
		expect(s.players[0].position).toBe(11);
		expect(s.phase).toBe('awaitPurchase');
		expect(s.pendingPurchase).toBe('resin-field');
		expect(h.events.some((e) => e.type === 'roll')).toBe(true);
		expect(h.events.some((e) => e.type === 'move')).toBe(true);
	});

	it('purchase deducts money and records ownership', () => {
		h.r.roll(6, 5);
		h.logic.rollDice();
		expect(h.logic.purchaseProperty()).toBe(true);
		const s = h.state();
		expect(s.players[0].money).toBe(600 - 140);
		expect(s.owners['resin-field']).toBe(0);
		expect(s.phase).toBe('awaitEndTurn');
	});

	it('skip leaves the property unowned', () => {
		h.r.roll(6, 5);
		h.logic.rollDice();
		h.logic.skipPurchase();
		expect(h.state().owners['resin-field']).toBeUndefined();
		expect(h.state().phase).toBe('awaitEndTurn');
	});

	it('cannot buy without enough money', () => {
		const g = makeGame({ startingMoney: 100 });
		g.logic.startMatch();
		g.r.roll(6, 5); // resin-field costs 140
		g.logic.rollDice();
		expect(g.logic.purchaseProperty()).toBe(false);
		expect(g.state().phase).toBe('awaitPurchase');
	});

	it('passing the port pays the caravan profit', () => {
		h.r.roll(6, 5); // P1: 0 -> 11 resin-field, skip
		h.logic.rollDice();
		h.logic.skipPurchase();
		h.logic.endTurn();
		h.r.roll(1, 2); // P2: 0 -> 3 oyster-dock, skip
		h.logic.rollDice();
		h.logic.skipPurchase();
		h.logic.endTurn();
		// P1 doubles to 23 (community: +20 from P2), then wraps past the port.
		h.r.roll(6, 6); // 11 -> 23
		h.logic.rollDice();
		expect(h.state().phase).toBe('awaitRoll'); // doubles streak
		h.r.roll(1, 2); // 23 -> 26 % 24 = 2 (wrap!)
		h.logic.rollDice();
		const s = h.state();
		expect(s.players[0].position).toBe(2);
		expect(s.players[0].money).toBe(600 + 20 + 200);
		expect(h.events.some((e) => e.type === 'caravanProfit')).toBe(true);
	});

	it('doubles grant an extra roll', () => {
		h.r.roll(3, 3); // -> 6 palm-grove
		h.logic.rollDice();
		expect(h.state().phase).toBe('awaitPurchase');
		h.logic.purchaseProperty();
		// Doubles: instead of awaitEndTurn, the player rolls again.
		expect(h.state().phase).toBe('awaitRoll');
		h.r.roll(1, 2); // 6 -> 9 caravanserai
		h.logic.rollDice();
		h.logic.skipPurchase();
		expect(h.state().phase).toBe('awaitEndTurn');
	});
});

describe('GulfTraderLogic — fees', () => {
	it('landing on a rival property pays the base fee to its owner', () => {
		const h = makeGame({
			seats: [human('أحمد', 'camel'), { kind: 'bot', personality: 'mariam' }, CLOSED, CLOSED]
		});
		h.logic.startMatch();
		h.r.roll(6, 5); // human -> 11 resin-field
		h.logic.rollDice();
		h.logic.purchaseProperty(); // human 460
		h.logic.endTurn();
		h.r.roll(6, 5); // bot -> 11, pays fee 14
		runBots(h.logic);
		const s = h.state();
		expect(s.players[1].money).toBe(600 - 14);
		expect(s.players[0].money).toBe(460 + 14);
		expect(h.events.some((e) => e.type === 'feePaid' && e.amount === 14)).toBe(true);
		expect(s.currentSeat).toBe(0); // back to the human
	});
});

describe('GulfTraderLogic — special spaces', () => {
	it('opportunity card: first draw (identity shuffle) grants +50', () => {
		const h = makeGame();
		h.logic.startMatch();
		h.r.roll(3, 2); // 0 -> 5 opportunity
		h.logic.rollDice();
		const s = h.state();
		expect(s.lastCard?.id).toBe('opp-dhow-guide');
		expect(s.players[0].money).toBe(650);
		expect(s.phase).toBe('awaitEndTurn');
	});

	it('community card: majlis dates collects 20 from each player', () => {
		const h = makeGame();
		h.logic.startMatch();
		const skipTurn = (a: number, b: number) => {
			h.r.roll(a, b);
			h.logic.rollDice();
			if (h.state().phase === 'awaitPurchase') h.logic.skipPurchase();
			if (h.state().phase === 'awaitEndTurn') h.logic.endTurn();
		};
		skipTurn(1, 2); // P1: 0 -> 3
		skipTurn(1, 2); // P2: 0 -> 3
		skipTurn(6, 5); // P1: 3 -> 14
		skipTurn(1, 2); // P2: 3 -> 6
		skipTurn(1, 2); // P1: 14 -> 17
		skipTurn(1, 2); // P2: 6 -> 9
		skipTurn(6, 5); // P1: 17 -> 28 % 24 = 4
		skipTurn(1, 2); // P2: 9 -> 12
		// P1: 4 -> 15 community; first draw (identity shuffle) = majlis dates
		h.r.roll(6, 5);
		h.logic.rollDice();
		const s = h.state();
		expect(s.lastCard?.id).toBe('com-majlis-dates');
		expect(s.players[1].money).toBe(600 - 20);
		// P1 wrapped past the port on the 17 -> 4 hop (+200), then collected 20.
		expect(s.players[0].money).toBe(600 + 200 + 20);
		expect(s.phase).toBe('awaitEndTurn');
	});

	it('sandstorm makes the player miss their next turn', () => {
		const h = makeGame();
		h.logic.startMatch();
		h.r.roll(6, 4); // P1: 0 -> 10 sandstorm
		h.logic.rollDice();
		expect(h.state().players[0].skipTurns).toBe(1);
		expect(h.state().phase).toBe('awaitEndTurn');
		h.logic.endTurn();
		// P2 normal turn
		h.r.roll(1, 2); // P2: 0 -> 3
		h.logic.rollDice();
		h.logic.skipPurchase();
		h.logic.endTurn();
		// P1 is skipped; turn passes straight back to P2.
		const s = h.state();
		expect(s.players[0].skipTurns).toBe(0);
		expect(s.currentSeat).toBe(1);
	});
});

describe('GulfTraderLogic — upgrades', () => {
	it('gates upgrades behind full-family ownership and scales the fee', () => {
		const h = makeGame({ rounds: 30 }); // long game: the script takes 23 rounds
		h.logic.startMatch();

		const turn = (
			rolls: Array<[number, number]>,
			actions: Array<'buy' | 'skip'> = []
		): void => {
			let actionIdx = 0;
			for (const [a, b] of rolls) {
				h.r.roll(a, b);
				h.logic.rollDice();
				if (h.state().phase === 'awaitPurchase') {
					if (actions[actionIdx++] === 'buy') h.logic.purchaseProperty();
					else h.logic.skipPurchase();
				}
			}
			if (h.state().phase === 'awaitEndTurn') h.logic.endTurn();
		};

		// T1: P1 buys oyster-dock (3). P2 lands on it and pays fee 9.
		turn([[1, 2]], ['buy']);
		expect(h.state().players[0].money).toBe(515);
		expect(h.logic.canUpgrade(0, 'oyster-dock')).toBe(false); // family incomplete
		turn([[1, 2]]);
		expect(h.state().players[1].money).toBe(591);

		// P1 journeys on and completes the pearl family (1, 2, 3, 4).
		turn([[1, 1], [1, 2]], ['skip']); // T2 P1: 3 -> 5 card (+50) -> 8
		turn([[1, 2]]); // T2 P2: 3 -> 6
		turn([[1, 2]]); // T3 P1: 8 -> 11
		turn([[1, 2]]); // T3 P2: 6 -> 9
		turn([[1, 2]]); // T4 P1: 11 -> 14
		turn([[1, 2]]); // T4 P2: 9 -> 12
		turn([[6, 5]], ['buy']); // T5 P1: 14 -> 1 pearl-bank (+200 port)
		turn([[6, 5]]); // T5 P2: 12 -> 23 community #1 (P1 pays 20)
		// P1: 600 - 85 (oyster-dock) + 9 (P2's fee) + 50 (card) + 200 (port) - 60 (pearl-bank) - 20 (card)
		expect(h.state().players[0].money).toBe(694);
		expect(h.state().players[1].money).toBe(611);
		turn([[1, 1], [1, 2]], ['skip']); // T6 P1: 1 -> 3 own (doubles) -> 6
		turn([[1, 2]], ['skip']); // T6 P2: 23 -> 2 divers-rest offer (+200 wrap)
		turn([[1, 2]], ['skip']); // T7 P1: 6 -> 9
		turn([[1, 2]]); // T7 P2: 2 -> 5 opportunity #2 (+75)
		turn([[1, 2]], ['skip']); // T8 P1: 9 -> 12
		turn([[1, 2]], ['skip']); // T8 P2: 5 -> 8
		turn([[6, 5]], ['skip']); // T9 P1: 12 -> 23 community #2 (well-repair -> 22, +200)
		turn([[1, 2]], ['skip']); // T9 P2: 8 -> 11
		turn([[1, 2]]); // T10 P1: 22 -> 25 % 24 = 1 own
		turn([[1, 2]], ['skip']); // T10 P2: 11 -> 14
		turn([[1, 2]]); // T11 P1: 1 -> 3 own
		turn([[1, 2]], ['skip']); // T11 P2: 14 -> 17
		turn([[1, 1], [1, 2]], ['skip']); // T12 P1: 3 -> 5 opportunity #3 (-40) -> 8
		turn([[1, 2]], ['skip']); // T12 P2: 17 -> 20
		turn([[6, 5]], ['skip']); // T13 P1: 8 -> 19
		turn([[1, 2]]); // T13 P2: 20 -> 23 community #3 (-30)
		turn([[1, 2]], ['skip']); // T14 P1: 19 -> 22
		turn([[1, 2]], ['skip']); // T14 P2: 23 -> 2 offer (+200 wrap)
		// T15 P1: triple move — port, divers-rest buy, card move
		turn([[1, 1], [1, 1], [1, 2]], ['buy', 'skip']); // 22 -> 0 (+200) -> 2 buy -> 5 card -> 11
		turn([[1, 2]]); // T15 P2: 2 -> 5 opportunity #5 (+30)
		turn([[6, 5]], ['skip']); // T16 P1: 11 -> 22
		turn([[1, 2]], ['skip']); // T16 P2: 5 -> 8
		turn([[1, 2]]); // T17 P1: 22 -> 1 own
		turn([[1, 2]], ['skip']); // T17 P2: 8 -> 11
		turn([[1, 1], [1, 2]], ['skip']); // T18 P1: 1 -> 3 own -> 6
		turn([[1, 2]], ['skip']); // T18 P2: 11 -> 14
		turn([[1, 2]], ['skip']); // T19 P1: 6 -> 9
		turn([[1, 2]], ['skip']); // T19 P2: 14 -> 17
		turn([[6, 5]], ['skip']); // T20 P1: 9 -> 20
		turn([[1, 2]], ['skip']); // T20 P2: 17 -> 20
		turn([[1, 2]]); // T21 P1: 20 -> 23 community #4 (blessing: shield)
		turn([[1, 2]]); // T21 P2: 20 -> 23 community #5 (+100)
		turn([[1, 2]]); // T22 P1: 23 -> 2 own (+200)
		turn([[1, 2]]); // T22 P2: 23 -> 2 divers-rest, pays fee 7 (+200 wrap)

		// T23–T30: P1 picks up divers-rest (2) and captains-berth (4).
		turn([[6, 5]], ['skip']); // T23 P1: 11 -> 22
		turn([[1, 2]]); // T23 P2: 2 -> 5 opportunity #5 (+30)
		turn([[1, 2]]); // T24 P1: 22 -> 1 own
		turn([[1, 2]], ['skip']); // T24 P2: 5 -> 8
		turn([[1, 1], [1, 2]]); // T25 P1: 1 -> 3 own -> 6 own
		turn([[1, 2]], ['skip']); // T25 P2: 8 -> 11
		turn([[1, 2]], ['skip']); // T26 P1: 6 -> 9
		turn([[1, 2]], ['skip']); // T26 P2: 11 -> 14
		turn([[6, 5]], ['skip']); // T27 P1: 9 -> 20
		turn([[1, 2]], ['skip']); // T27 P2: 14 -> 17
		turn([[1, 2]]); // T28 P1: 20 -> 23 community (reshuffled #1: +20 from P2)
		turn([[1, 2]], ['skip']); // T28 P2: 17 -> 20
		turn([[1, 2]], ['buy']); // T29 P1: 23 -> 2 divers-rest BUY (+200 wrap)
		turn([[1, 2]]); // T29 P2: 20 -> 23 community (well-repair -> 22, +200)
		// T30 P1: buy captains-berth (4) to complete the family.
		h.r.roll(1, 1); // 2 -> 4 captains-berth (doubles)
		h.logic.rollDice();
		expect(h.state().phase).toBe('awaitPurchase');
		h.logic.purchaseProperty();
		h.r.roll(1, 2); // 4 -> 7 date-press (streak roll)
		h.logic.rollDice();
		h.logic.skipPurchase();

		const s = h.state();
		expect(s.phase).toBe('awaitEndTurn');
		expect(h.logic.ownsFamily(0, 'pearl')).toBe(true);
		expect(h.logic.canUpgrade(0, 'oyster-dock')).toBe(true);
		expect(h.logic.canUpgrade(0, 'palm-grove')).toBe(false); // not owned
		expect(h.logic.canUpgrade(1, 'oyster-dock')).toBe(false); // not the owner
		expect(h.logic.upgradeProperty('oyster-dock')).toBe(true);
		expect(h.state().players[0].upgrades['oyster-dock']).toBe(1);
		expect(h.logic.getFee('oyster-dock')).toBe(9 * 2); // stall doubles the fee
		expect(h.events.some((e) => e.type === 'upgrade' && e.seat === 0)).toBe(true);
	});
});

describe('GulfTraderLogic — bankruptcy (reversed shuffle: first opp card = +75, second = -40)', () => {
	it('eliminates a player who cannot pay and has no assets', () => {
		const h = makeGame({ startingMoney: 25 }, 0);
		h.logic.startMatch();
		h.r.setFallback(0.4);
		h.r.roll(3, 2); // P1: 0 -> 5, card +75 -> 100
		h.logic.rollDice();
		expect(h.state().players[0].money).toBe(100);
		h.logic.endTurn();
		h.r.roll(3, 2); // P2: 0 -> 5, card -40 with only 25 -> bankrupt
		h.logic.rollDice();
		const s = h.state();
		expect(s.players[1].eliminated).toBe(true);
		expect(s.phase).toBe('over');
		expect(s.winners).toEqual([0]);
		expect(h.events.some((e) => e.type === 'bankrupt' && e.seat === 1)).toBe(true);
	});

	it('auto-sells property at half price to survive a debt', () => {
		const h = makeGame({ startingMoney: 100 }, 0);
		h.logic.startMatch();
		h.r.setFallback(0.4);
		h.r.roll(1, 1); // P1 doubles: 0 -> 2 divers-rest offer
		h.logic.rollDice();
		h.logic.skipPurchase();
		h.r.roll(1, 2); // P1 streak roll: 2 -> 5 card +75 -> 175
		h.logic.rollDice();
		h.logic.endTurn();
		h.r.roll(1, 2); // P2: 0 -> 3 oyster-dock (85) buy -> 15
		h.logic.rollDice();
		h.logic.purchaseProperty();
		h.logic.endTurn();

		// P1 wanders; P2 reaches the community space and draws -30 (com-fort-gate,
		// the second community card under the rotation shuffle).
		const wander = (rolls: Array<[number, number]>, skip = true) => {
			for (const [a, b] of rolls) {
				h.r.roll(a, b);
				h.logic.rollDice();
				if (h.state().phase === 'awaitPurchase' && skip) h.logic.skipPurchase();
			}
			if (h.state().phase === 'awaitEndTurn') h.logic.endTurn();
		};
		wander([[1, 2]]); // P1: 5 -> 8
		wander([[1, 2]]); // P2: 3 -> 6
		wander([[1, 2]]); // P1: 8 -> 11
		wander([[1, 2]]); // P2: 6 -> 9
		wander([[1, 2]]); // P1: 11 -> 14
		wander([[3, 2]]); // P2: 9 -> 14
		wander([[1, 2]]); // P1: 14 -> 17
		wander([[1, 2]]); // P2: 14 -> 17
		wander([[1, 2]]); // P1: 17 -> 20
		wander([[1, 2]]); // P2: 17 -> 20
		wander([[1, 2]]); // P1: 20 -> 23 community #1 (well-repair -> oasis rest)
		wander([[1, 2]]); // P2: 20 -> 23 community #2 (fort-gate -30)

		const s = h.state();
		// P2 had 15 < 30: oyster-dock auto-sold for 42, debt paid, survives with 27.
		expect(s.players[1].eliminated).toBe(false);
		expect(s.players[1].money).toBe(27);
		expect(s.owners['oyster-dock']).toBeUndefined();
		expect(s.phase).toBe('awaitRoll'); // turn passed back to P1
		expect(s.currentSeat).toBe(0);
	});
});

describe('GulfTraderLogic — auction', () => {
	it('runs a bid war and sells to the highest bidder', () => {
		const h = makeGame();
		h.logic.startMatch();
		h.r.roll(6, 6); // doubles: 0 -> 12 drying-yard
		h.logic.rollDice();
		h.logic.skipPurchase(); // streak continues
		h.r.roll(2, 2); // doubles again: 12 -> 16 auction
		h.r.value(0.5); // auction picks PROPERTIES[8] = resin-field
		h.logic.rollDice();
		expect(h.state().phase).toBe('auction');
		expect(h.state().auction?.propertyId).toBe('resin-field');

		expect(h.logic.placeBid(100)).toBe(true); // P1 bids
		expect(h.logic.placeBid(150)).toBe(true); // P2 bids
		expect(h.logic.placeBid(120)).toBe(false); // too low — pointer is P1 anyway
		h.logic.passBid(); // P1 passes -> P2 wins
		const s = h.state();
		expect(s.auction).toBeNull();
		expect(s.owners['resin-field']).toBe(1);
		expect(s.players[1].money).toBe(600 - 150);
		expect(h.events.some((e) => e.type === 'auctionWon' && e.seat === 1)).toBe(true);
		// Doubles streak (2) still grants P1 another roll after the auction.
		expect(s.phase).toBe('awaitRoll');
		expect(s.currentSeat).toBe(0);
	});

	it('leaves the property unsold when everyone passes', () => {
		const h = makeGame();
		h.logic.startMatch();
		h.r.roll(6, 6);
		h.logic.rollDice();
		h.logic.skipPurchase();
		h.r.roll(2, 2);
		h.r.value(0.5);
		h.logic.rollDice();
		h.logic.passBid();
		h.logic.passBid();
		const s = h.state();
		expect(s.owners['resin-field']).toBeUndefined();
		expect(h.events.some((e) => e.type === 'auctionUnsold')).toBe(true);
		expect(s.phase).toBe('awaitRoll');
	});
});

describe('GulfTraderLogic — bots', () => {
	it('qasim declines properties above 120', () => {
		const h = makeGame({
			seats: [{ kind: 'bot', personality: 'qasim' }, human('أحمد', 'camel'), CLOSED, CLOSED]
		});
		h.logic.startMatch();
		h.r.roll(6, 5); // bot (seat 0) -> 11 resin-field (140)
		runBots(h.logic);
		const s = h.state();
		expect(s.owners['resin-field']).toBeUndefined();
		expect(s.players[0].money).toBe(600);
		expect(s.currentSeat).toBe(1); // human's turn
	});

	it('mariam buys aggressively', () => {
		const h = makeGame({
			seats: [{ kind: 'bot', personality: 'mariam' }, human('أحمد', 'camel'), CLOSED, CLOSED]
		});
		h.logic.startMatch();
		h.r.roll(6, 5);
		runBots(h.logic);
		expect(h.state().owners['resin-field']).toBe(0);
		expect(h.state().players[0].money).toBe(460);
	});

	it('never buys into bankruptcy', () => {
		const h = makeGame(
			{
				startingMoney: 100,
				seats: [{ kind: 'bot', personality: 'mariam' }, human('أحمد', 'camel'), CLOSED, CLOSED]
			}
		);
		h.logic.startMatch();
		h.r.roll(6, 5); // resin-field costs 140 > 100
		runBots(h.logic);
		const s = h.state();
		expect(s.owners['resin-field']).toBeUndefined();
		expect(s.players[0].money).toBe(100);
	});

	it('botAct returns false when a human must act', () => {
		const h = makeGame();
		h.logic.startMatch();
		expect(h.logic.botAct()).toBe(false);
	});
});

describe('GulfTraderLogic — game end', () => {
	it('quick mode ends after the configured rounds, winner by net worth', () => {
		const h = makeGame({ rounds: 1 });
		h.logic.startMatch();
		h.r.roll(3, 2); // P1: -> 5 card +50 -> 650
		h.logic.rollDice();
		h.logic.endTurn();
		h.r.roll(3, 2); // P2: -> 5 card +75 -> 675 (identity shuffle: 2nd opp card)
		h.logic.rollDice();
		h.logic.endTurn();
		const s = h.state();
		expect(s.phase).toBe('over');
		expect(s.winners).toEqual([1]); // P2 richer
		expect(h.events.some((e) => e.type === 'gameOver')).toBe(true);
	});

	it('a full all-bot quick game completes without errors', () => {
		const h = makeGame({
			rounds: 12,
			seats: [
				{ kind: 'bot', personality: 'qasim' },
				{ kind: 'bot', personality: 'mariam' },
				{ kind: 'bot', personality: 'salem' },
				{ kind: 'bot', personality: 'mariam' }
			]
		});
		h.logic.startMatch();
		runBots(h.logic, 20000);
		const s = h.state();
		expect(s.phase).toBe('over');
		expect(s.winners.length).toBeGreaterThan(0);
		// Every survivor is solvent.
		for (const p of s.players.filter((p) => !p.eliminated)) {
			expect(p.money).toBeGreaterThanOrEqual(0);
		}
	});
});

describe('GulfTraderLogic — board data integrity', () => {
	it('has 24 spaces and 16 properties matching the GDD', () => {
		expect(BOARD).toHaveLength(24);
		expect(PROPERTIES).toHaveLength(16);
		expect(BOARD[0].kind).toBe('port');
		expect(BOARD[10].kind).toBe('sandstorm');
		expect(BOARD[22].kind).toBe('oasisRest');
		expect(BOARD[16].kind).toBe('auction');
		for (const p of PROPERTIES) {
			expect(BOARD[p.boardIndex].propertyId).toBe(p.id);
			expect(PROPERTY_BY_ID[p.id]).toBe(p);
		}
	});
});
