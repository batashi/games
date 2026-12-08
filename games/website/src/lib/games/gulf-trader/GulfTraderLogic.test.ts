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

/** Decline the offered property, then pass every human auction turn. */
function skipAndPass(h: Harness): void {
	h.logic.skipPurchase();
	let guard = 0;
	while (h.state().phase === 'auction' && guard++ < 20) {
		runBots(h.logic);
		if (h.state().phase === 'auction') h.logic.passBid();
	}
}

/** Focused fixture for upgrade rules; avoids a long, unrelated dice journey. */
function grantProperty(h: Harness, seat: number, propId: string): void {
	const internal = h.logic as unknown as {
		owners: Record<string, number>;
		players: Array<{ seat: number; properties: string[] }>;
	};
	internal.owners[propId] = seat;
	internal.players.find((p) => p.seat === seat)!.properties.push(propId);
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
		h.r.roll(1, 3); // 0 -> 4 (oyster-dock)
		h.logic.rollDice();
		const s = h.state();
		expect(s.players[0].position).toBe(4);
		expect(s.phase).toBe('awaitPurchase');
		expect(s.pendingPurchase).toBe('oyster-dock');
		expect(h.events.some((e) => e.type === 'roll')).toBe(true);
		expect(h.events.some((e) => e.type === 'move')).toBe(true);
	});

	it('purchase deducts money and records ownership', () => {
		h.r.roll(1, 3);
		h.logic.rollDice();
		expect(h.logic.purchaseProperty()).toBe(true);
		const s = h.state();
		expect(s.players[0].money).toBe(600 - 85);
		expect(s.owners['oyster-dock']).toBe(0);
		expect(s.phase).toBe('awaitEndTurn');
	});

	it('declining opens an auction and everyone can pass', () => {
		h.r.roll(1, 3);
		h.logic.rollDice();
		h.logic.skipPurchase();
		expect(h.state().phase).toBe('auction');
		expect(h.state().auction?.propertyId).toBe('oyster-dock');
		h.logic.passBid();
		h.logic.passBid();
		expect(h.state().owners['oyster-dock']).toBeUndefined();
		expect(h.state().phase).toBe('awaitEndTurn');
	});

	it('cannot buy without enough money', () => {
		const g = makeGame({ startingMoney: 100 });
		g.logic.startMatch();
		g.r.roll(5, 4); // date-press costs 115
		g.logic.rollDice();
		expect(g.logic.purchaseProperty()).toBe(false);
		expect(g.state().phase).toBe('awaitPurchase');
	});

	it('passing the port pays the caravan profit', () => {
		const turn = (a: number, b: number) => {
			h.r.roll(a, b);
			h.logic.rollDice();
			if (h.state().phase === 'awaitPurchase') skipAndPass(h);
			if (h.state().phase === 'awaitEndTurn') h.logic.endTurn();
		};
		turn(3, 2); // P1: 0 -> 5 opportunity (+50)
		turn(1, 3); // P2: 0 -> 4, decline and pass auction
		turn(6, 5); // P1: 5 -> 16 drying-yard, decline and pass auction
		turn(1, 2); // P2: 4 -> 6 captains-berth, decline and pass auction
		turn(6, 5); // P1: 16 -> 27 governors-quay, decline and pass auction
		turn(1, 2); // P2: 6 -> 8 palm-grove, decline and pass auction
		h.r.roll(1, 2); // P1: 27 -> 2, wrapping past the port
		h.logic.rollDice();
		const s = h.state();
		expect(s.players[0].position).toBe(2);
		expect(s.players[0].money).toBe(600 + 50 + 200);
		expect(h.events.some((e) => e.type === 'caravanProfit')).toBe(true);
	});

	it('doubles grant an extra roll', () => {
		h.r.roll(3, 3); // -> 6 captains-berth
		h.logic.rollDice();
		h.logic.purchaseProperty();
		expect(h.state().phase).toBe('awaitRoll');
		h.r.roll(1, 2); // 6 -> 9 date-press
		h.logic.rollDice();
		skipAndPass(h);
		expect(h.state().phase).toBe('awaitEndTurn');
	});
});

describe('GulfTraderLogic — fees', () => {
	it('landing on a rival property pays the base fee to its owner', () => {
		const h = makeGame({
			seats: [human('أحمد', 'camel'), { kind: 'bot', personality: 'mariam' }, CLOSED, CLOSED]
		});
		h.logic.startMatch();
		h.r.roll(1, 3); // human -> 4 oyster-dock
		h.logic.rollDice();
		h.logic.purchaseProperty(); // human 515
		h.logic.endTurn();
		h.r.roll(1, 3); // bot -> 4, pays fee 9
		runBots(h.logic);
		const s = h.state();
		expect(s.players[1].money).toBe(600 - 9);
		expect(s.players[0].money).toBe(515 + 9);
		expect(h.events.some((e) => e.type === 'feePaid' && e.amount === 9)).toBe(true);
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
		h.r.roll(1, 2); // 0 -> 3 community
		h.logic.rollDice();
		const s = h.state();
		expect(s.lastCard?.id).toBe('com-majlis-dates');
		expect(s.players[1].money).toBe(580);
		expect(s.players[0].money).toBe(620);
		expect(s.phase).toBe('awaitEndTurn');
	});

	it('road-repairs space charges its fixed 50-riyal fee', () => {
		const h = makeGame();
		h.logic.startMatch();
		h.r.roll(6, 4); // 0 -> 10 road repairs
		h.logic.rollDice();
		expect(h.state().players[0].money).toBe(550);
		expect(h.state().phase).toBe('awaitEndTurn');
		expect(h.events.some((e) => e.type === 'boardFee' && e.amount === 50)).toBe(true);
	});

	it('go-to-jail moves to jail without port profit and skips the next turn', () => {
		const h = makeGame();
		h.logic.startMatch();
		h.r.roll(6, 6); // P1: 0 -> 12 well-house; decline the property
		h.logic.rollDice();
		skipAndPass(h);
		expect(h.state().phase).toBe('awaitRoll'); // doubles
		h.r.roll(1, 1); // P1: 12 -> 14 go-to-jail, then 7
		h.logic.rollDice();
		expect(h.state().players[0].position).toBe(7);
		expect(h.state().players[0].money).toBe(600);
		expect(h.state().players[0].skipTurns).toBe(1);
		expect(h.state().phase).toBe('awaitEndTurn');
		expect(h.events.some((e) => e.type === 'goToJail' && e.seat === 0)).toBe(true);
		expect(h.events.some((e) => e.type === 'caravanProfit')).toBe(false);
		h.logic.endTurn();
		// P2 normal turn.
		h.r.roll(1, 3); // P2: 0 -> 4
		h.logic.rollDice();
		skipAndPass(h);
		h.logic.endTurn();
		// P1 is skipped; turn passes straight back to P2.
		const s = h.state();
		expect(s.players[0].skipTurns).toBe(0);
		expect(s.currentSeat).toBe(1);
		expect(s.phase).toBe('awaitRoll');
	});
});

describe('GulfTraderLogic — upgrades', () => {
	it('allows houses and branches only after the full family is owned', () => {
		const h = makeGame();
		h.logic.startMatch();
		h.r.roll(4, 3); // 0 -> 7 jail (just visiting), reaching awaitEndTurn
		h.logic.rollDice();
		grantProperty(h, 0, 'captains-berth');
		expect(h.logic.canUpgrade(0, 'oyster-dock')).toBe(false); // second family property missing
		grantProperty(h, 0, 'oyster-dock');

		expect(h.logic.ownsFamily(0, 'harbor')).toBe(true);
		expect(h.logic.canUpgrade(0, 'oyster-dock')).toBe(true);
		expect(h.logic.canUpgrade(0, 'palm-grove')).toBe(false); // not owned
		expect(h.logic.canUpgrade(1, 'oyster-dock')).toBe(false); // not the owner
		expect(h.logic.upgradeProperty('oyster-dock')).toBe(true); // house
		expect(h.state().players[0].upgrades['oyster-dock']).toBe(1);
		expect(h.state().players[0].money).toBe(550);
		expect(h.logic.getFee('oyster-dock')).toBe(9 * 2);
		expect(h.logic.upgradeProperty('oyster-dock')).toBe(true); // branch
		expect(h.state().players[0].upgrades['oyster-dock']).toBe(2);
		expect(h.state().players[0].money).toBe(450);
		expect(h.logic.getFee('oyster-dock')).toBe(9 * 4);
		expect(h.events.filter((e) => e.type === 'upgrade' && e.seat === 0)).toHaveLength(2);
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
		h.r.roll(1, 2); // P1: 0 -> 3 community #1 (well-repair -> oasis 21)
		h.logic.rollDice();
		expect(h.state().players[0].position).toBe(21);
		h.logic.endTurn();
		h.r.roll(1, 3); // P2: 0 -> 4 oyster-dock (85) buy -> 15
		h.logic.rollDice();
		h.logic.purchaseProperty();
		h.logic.endTurn();
		h.r.roll(1, 2); // P1: 21 -> 24 fort-gate; decline and pass auction
		h.logic.rollDice();
		skipAndPass(h);
		h.logic.endTurn();
		h.r.roll(4, 3); // P2: 4 -> 11 community #2 (fort-gate -30)
		h.logic.rollDice();
		h.logic.endTurn();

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
	it('runs a bid war for a declined property and sells to the highest bidder', () => {
		const h = makeGame();
		h.logic.startMatch();
		h.r.roll(1, 3); // 0 -> 4 oyster-dock
		h.logic.rollDice();
		h.logic.skipPurchase();
		expect(h.state().phase).toBe('auction');
		expect(h.state().auction?.propertyId).toBe('oyster-dock');

		expect(h.logic.placeBid(100)).toBe(true); // P1 bids
		expect(h.logic.placeBid(150)).toBe(true); // P2 bids
		expect(h.logic.placeBid(120)).toBe(false); // too low — pointer is P1 anyway
		h.logic.passBid(); // P1 passes -> P2 wins
		const s = h.state();
		expect(s.auction).toBeNull();
		expect(s.owners['oyster-dock']).toBe(1);
		expect(s.players[1].money).toBe(600 - 150);
		expect(h.events.some((e) => e.type === 'auctionWon' && e.seat === 1)).toBe(true);
		expect(s.phase).toBe('awaitEndTurn');
		expect(s.currentSeat).toBe(0);
	});

	it('leaves the declined property unsold when everyone passes', () => {
		const h = makeGame();
		h.logic.startMatch();
		h.r.roll(1, 3);
		h.logic.rollDice();
		h.logic.skipPurchase();
		h.logic.passBid();
		h.logic.passBid();
		const s = h.state();
		expect(s.owners['oyster-dock']).toBeUndefined();
		expect(h.events.some((e) => e.type === 'auctionUnsold')).toBe(true);
		expect(s.phase).toBe('awaitEndTurn');
	});
});

describe('GulfTraderLogic — bots', () => {
	it('qasim declines properties above 120 but joins the resulting auction', () => {
		const h = makeGame({
			seats: [{ kind: 'bot', personality: 'qasim' }, human('أحمد', 'camel'), CLOSED, CLOSED]
		});
		h.logic.startMatch();
		h.r.roll(6, 6); // bot (seat 0) -> 12 well-house (130)
		runBots(h.logic);
		expect(h.state().phase).toBe('auction');
		expect(h.state().auction?.propertyId).toBe('well-house');
		expect(h.state().auction?.currentBid).toBe(10);
		expect(h.state().owners['well-house']).toBeUndefined();
		expect(h.state().players[0].money).toBe(600);
		h.logic.passBid(); // human passes; Qasim wins the 10-riyal bid
		expect(h.state().owners['well-house']).toBe(0);
		expect(h.state().players[0].money).toBe(590);
		expect(h.state().phase).toBe('awaitRoll'); // doubles grant another roll
	});

	it('mariam buys aggressively', () => {
		const h = makeGame({
			seats: [{ kind: 'bot', personality: 'mariam' }, human('أحمد', 'camel'), CLOSED, CLOSED]
		});
		h.logic.startMatch();
		h.r.roll(5, 4);
		runBots(h.logic);
		expect(h.state().owners['date-press']).toBe(0);
		expect(h.state().players[0].money).toBe(485);
	});

	it('never buys or bids into bankruptcy', () => {
		const h = makeGame(
			{
				startingMoney: 100,
				seats: [{ kind: 'bot', personality: 'mariam' }, human('أحمد', 'camel'), CLOSED, CLOSED]
			}
		);
		h.logic.startMatch();
		h.r.roll(5, 4); // date-press costs 115 > 100, so Mariam declines
		runBots(h.logic);
		expect(h.state().phase).toBe('auction');
		h.logic.passBid();
		runBots(h.logic);
		const s = h.state();
		expect(s.owners['date-press']).toBe(0);
		expect(s.players[0].money).toBe(90);
		expect(s.players[0].money).toBeGreaterThanOrEqual(0);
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
	it('has 28 spaces, standard card distribution, four corners, and 16 properties', () => {
		expect(BOARD).toHaveLength(28);
		expect(PROPERTIES).toHaveLength(16);
		expect(BOARD[0].kind).toBe('port');
		expect(BOARD[7].kind).toBe('jail');
		expect(BOARD[14].kind).toBe('goToJail');
		expect(BOARD[21].kind).toBe('oasisRest');
		const cards = BOARD.filter((s) => s.kind === 'card');
		expect(cards.map((s) => s.index)).toEqual([3, 5, 11, 17, 23, 25]);
		expect(cards.filter((s) => s.deck === 'opportunity')).toHaveLength(3);
		expect(cards.filter((s) => s.deck === 'community')).toHaveLength(3);
		const sideCardCounts = [[0, 7], [7, 14], [14, 21], [21, 28]].map(([start, end]) =>
			BOARD.slice(start + 1, end).filter((s) => s.kind === 'card').length
		);
		expect(sideCardCounts).toEqual([2, 1, 1, 2]);
		const sideFamilyCounts = [[0, 7], [7, 14], [14, 21], [21, 28]].map(([start, end]) =>
			new Set(
				BOARD.slice(start + 1, end)
					.filter((s) => s.kind === 'property')
					.map((s) => PROPERTY_BY_ID[s.propertyId!].family)
			).size
		);
		expect(sideFamilyCounts).toEqual([2, 2, 2, 2]);
		for (const family of new Set(PROPERTIES.map((p) => p.family))) {
			expect(PROPERTIES.filter((p) => p.family === family)).toHaveLength(2);
		}
		expect(BOARD.filter((s) => s.kind === 'fee').map((s) => s.index)).toEqual([10, 19]);
		expect(BOARD.filter((s) => s.kind === 'property')).toHaveLength(16);
		for (const p of PROPERTIES) {
			expect(BOARD[p.boardIndex].propertyId).toBe(p.id);
			expect(PROPERTY_BY_ID[p.id]).toBe(p);
		}
	});
});
