/**
 * GulfTraderLogic — pure game rules for Gulf Trader / تاجر الخليج (GDD-10 v1.6).
 * No rendering imports, no timers — fully synchronous and unit-testable.
 * Board, economy, cards, upgrades, bankruptcy, quick/classic modes,
 * lobby seats (human / bot / open) and bot personalities per GDD.
 */

export type Family =
	| 'pearl'
	| 'harbor'
	| 'oasis'
	| 'caravan'
	| 'frankincense'
	| 'incense'
	| 'fort'
	| 'sea';
export type SpaceKind = 'port' | 'property' | 'card' | 'jail' | 'goToJail' | 'oasisRest' | 'fee';
export type DeckKind = 'opportunity' | 'community';
export type BotPersonality = 'qasim' | 'mariam' | 'salem';
export type TokenKind = 'camel' | 'dhow' | 'falcon' | 'palm';
export type GameMode = 'quick' | 'classic';
export type GulfTraderPhase =
	| 'lobby'
	| 'awaitRoll'
	| 'awaitPurchase'
	| 'awaitEndTurn'
	| 'auction'
	| 'over';

// ---------------------------------------------------------------------------
// Board data (GDD §7.1–7.3)
// ---------------------------------------------------------------------------

export interface PropertyDef {
	id: string;
	family: Family;
	nameAr: string;
	nameEn: string;
	price: number;
	baseFee: number;
	boardIndex: number;
}

export interface BoardSpace {
	index: number;
	kind: SpaceKind;
	propertyId?: string;
	deck?: DeckKind;
	feeAmount?: number;
	nameAr: string;
	nameEn: string;
}

const PROPS: Array<[string, Family, string, string, number, number, number]> = [
	// Bottom side: brown Pearl Diving + light-blue Harbor.
	['pearl-bank', 'pearl', 'مصرف اللؤلؤ', 'Pearl Bank', 60, 6, 1],
	['divers-rest', 'pearl', 'راحة الغواص', "Diver's Rest", 70, 7, 2],
	['oyster-dock', 'harbor', 'رصيف المحار', 'Oyster Dock', 85, 9, 4],
	['captains-berth', 'harbor', 'مرسى النوخذة', "Captain's Berth", 100, 12, 6],
	// Right side: pink Oasis & Dates + orange Caravan.
	['palm-grove', 'oasis', 'بستان النخيل', 'Palm Grove', 100, 10, 8],
	['date-press', 'oasis', 'معصرة التمر', 'Date Press', 115, 12, 9],
	['well-house', 'caravan', 'بيت البئر', 'Well House', 130, 14, 12],
	['caravanserai', 'caravan', 'خان القوافل', 'Caravanserai', 140, 16, 13],
	// Top side: red Frankincense + yellow Incense Road.
	['resin-field', 'frankincense', 'حقل اللبان', 'Resin Field', 140, 14, 15],
	['drying-yard', 'frankincense', 'ساحة التجفيف', 'Drying Yard', 150, 15, 16],
	['packers-stall', 'incense', 'بسطة التعبئة', "Packer's Stall", 165, 17, 18],
	['incense-road', 'incense', 'طريق البخور', 'Incense Road', 180, 20, 20],
	// Left side: green Fort + dark-blue Sea.
	['watchtower', 'fort', 'برج المراقبة', 'Watchtower', 180, 20, 22],
	['fort-gate', 'fort', 'بوابة القلعة', 'Fort Gate', 200, 23, 24],
	['harbor-chain', 'sea', 'سلسلة الميناء', 'Harbor Chain', 220, 26, 26],
	['governors-quay', 'sea', 'رصيف الحاكم', "Governor's Quay", 240, 30, 27]
];

export const PROPERTIES: PropertyDef[] = PROPS.map(
	([id, family, nameAr, nameEn, price, baseFee, boardIndex]) => ({
		id,
		family,
		nameAr,
		nameEn,
		price,
		baseFee,
		boardIndex
	})
);

export const PROPERTY_BY_ID: Record<string, PropertyDef> = Object.fromEntries(
	PROPERTIES.map((p) => [p.id, p])
);

export const UPGRADE_TIERS = [
	{ tier: 1, nameAr: 'بيت', nameEn: 'House', cost: 50, multiplier: 2 },
	{ tier: 2, nameAr: 'فرع', nameEn: 'Branch', cost: 100, multiplier: 4 },
	{ tier: 3, nameAr: 'سوق', nameEn: 'Souq', cost: 150, multiplier: 7 }
] as const;

export const BOARD_SIZE = 28;

export const BOARD: BoardSpace[] = Array.from({ length: BOARD_SIZE }, (_, index) => {
	if (index === 0) return { index, kind: 'port', nameAr: 'الميناء', nameEn: 'The Port' };
	if (index === 3) return { index, kind: 'card', deck: 'community', nameAr: 'بطاقة مساعدة', nameEn: 'Community' };
	if (index === 5) return { index, kind: 'card', deck: 'opportunity', nameAr: 'بطاقة فرصة', nameEn: 'Opportunity' };
	if (index === 7) return { index, kind: 'jail', nameAr: 'السجن', nameEn: 'Jail (Just Visiting)' };
	if (index === 10) return { index, kind: 'fee', feeAmount: 50, nameAr: 'إصلاح الطريق', nameEn: 'Road Repairs' };
	if (index === 11) return { index, kind: 'card', deck: 'community', nameAr: 'بطاقة مساعدة', nameEn: 'Community' };
	if (index === 14) return { index, kind: 'goToJail', nameAr: 'اذهب إلى السجن', nameEn: 'Go to Jail' };
	if (index === 17) return { index, kind: 'card', deck: 'opportunity', nameAr: 'بطاقة فرصة', nameEn: 'Opportunity' };
	if (index === 19) return { index, kind: 'fee', feeAmount: 75, nameAr: 'رسوم السوق', nameEn: 'Market Fee' };
	if (index === 21) return { index, kind: 'oasisRest', nameAr: 'واحة الراحة', nameEn: 'Oasis Rest' };
	if (index === 23) return { index, kind: 'card', deck: 'opportunity', nameAr: 'بطاقة فرصة', nameEn: 'Opportunity' };
	if (index === 25) return { index, kind: 'card', deck: 'community', nameAr: 'بطاقة مساعدة', nameEn: 'Community' };
	const prop = PROPERTIES.find((p) => p.boardIndex === index);
	if (!prop) throw new Error(`No property for board index ${index}`);
	return { index, kind: 'property', propertyId: prop.id, nameAr: prop.nameAr, nameEn: prop.nameEn };
});

// ---------------------------------------------------------------------------
// Majlis cards (GDD §7.4)
// ---------------------------------------------------------------------------

export type CardEffect =
	| { kind: 'gain'; amount: number }
	| { kind: 'lose'; amount: number }
	| { kind: 'collectFromEach'; amount: number }
	| { kind: 'payEach'; amount: number }
	| { kind: 'moveToFamily'; family: Family }
	| { kind: 'moveToOasisRest' }
	| { kind: 'shield' };

export interface MajlisCard {
	id: string;
	deck: DeckKind;
	textAr: string;
	textEn: string;
	effect: CardEffect;
}

export const OPPORTUNITY_DECK: MajlisCard[] = [
	{
		id: 'opp-dhow-guide',
		deck: 'opportunity',
		textAr: 'دللت سفينة إلى الميناء. اجمع ٥٠ ريالاً.',
		textEn: 'You guided a dhow to harbor. Collect 50 riyals.',
		effect: { kind: 'gain', amount: 50 }
	},
	{
		id: 'opp-falcon-race',
		deck: 'opportunity',
		textAr: 'فاز صقرك بالسباق! اجمع ٧٥ ريالاً.',
		textEn: 'Your falcon won the race! Collect 75 riyals.',
		effect: { kind: 'gain', amount: 75 }
	},
	{
		id: 'opp-storm-repairs',
		deck: 'opportunity',
		textAr: 'عاصفة رملية أتلفت قافلتك. ادفع ٤٠ ريالاً للإصلاح.',
		textEn: 'A sandstorm scattered your caravan. Pay 40 riyals for repairs.',
		effect: { kind: 'lose', amount: 40 }
	},
	{
		id: 'opp-incense-route',
		deck: 'opportunity',
		textAr: 'تقدم إلى أقرب عقار من عائلة اللبان.',
		textEn: 'Move forward to the nearest Frankincense property.',
		effect: { kind: 'moveToFamily', family: 'frankincense' }
	},
	{
		id: 'opp-pearl',
		deck: 'opportunity',
		textAr: 'وجدت لؤلؤة نادرة! اجمع ٣٠ ريالاً.',
		textEn: 'You found a rare pearl! Collect 30 riyals.',
		effect: { kind: 'gain', amount: 30 }
	},
	{
		id: 'opp-free-pass',
		deck: 'opportunity',
		textAr: 'رسومك القادمة مجانية.',
		textEn: 'Your next fee is waived.',
		effect: { kind: 'shield' }
	}
];

export const COMMUNITY_DECK: MajlisCard[] = [
	{
		id: 'com-majlis-dates',
		deck: 'community',
		textAr: 'شارك الحي التمر في المجلس. اجمع ٢٠ ريالاً من كل لاعب.',
		textEn: 'The neighborhood shared dates at the majlis. Collect 20 riyals from each player.',
		effect: { kind: 'collectFromEach', amount: 20 }
	},
	{
		id: 'com-well-repair',
		deck: 'community',
		textAr: 'ساعدت في إصلاح البئر. تقدم إلى واحة الراحة.',
		textEn: 'You helped repair the well. Advance to the Oasis Rest.',
		effect: { kind: 'moveToOasisRest' }
	},
	{
		id: 'com-fort-gate',
		deck: 'community',
		textAr: 'ادفع ٣٠ ريالاً مساهمة في بوابة القلعة الجديدة.',
		textEn: 'Pay 30 riyals toward the new fort gate.',
		effect: { kind: 'lose', amount: 30 }
	},
	{
		id: 'com-blessing',
		deck: 'community',
		textAr: 'دعوة الجدة: رسومك القادمة مجانية.',
		textEn: "Grandmother's blessing: your next fee is waived.",
		effect: { kind: 'shield' }
	},
	{
		id: 'com-caravan',
		deck: 'community',
		textAr: 'وصلت قافلتك محملة بالبضائع! اجمع ١٠٠ ريال.',
		textEn: 'Your caravan arrived loaded with goods! Collect 100 riyals.',
		effect: { kind: 'gain', amount: 100 }
	},
	{
		id: 'com-host-majlis',
		deck: 'community',
		textAr: 'أقمت مجلساً للضيوف. ادفع ٢٠ ريالاً لكل لاعب.',
		textEn: 'You hosted the majlis. Pay 20 riyals to each player.',
		effect: { kind: 'payEach', amount: 20 }
	}
];

// ---------------------------------------------------------------------------
// Lobby / seats (GDD §7.8, LobbyConfig contract)
// ---------------------------------------------------------------------------

export type SeatState =
	| { kind: 'open' }
	| { kind: 'closed' }
	| { kind: 'bot'; personality: BotPersonality }
	| { kind: 'human'; nickname: string; token: TokenKind };

export interface LobbyConfig {
	mode: GameMode;
	rounds: number; // quick mode only
	startingMoney: number;
	caravanProfit: number; // default 200
	seats: [SeatState, SeatState, SeatState, SeatState];
}

export const BOT_NAMES: Record<BotPersonality, string> = {
	qasim: 'قاسم',
	mariam: 'مريم',
	salem: 'سالم'
};

const ALL_TOKENS: TokenKind[] = ['camel', 'dhow', 'falcon', 'palm'];

// ---------------------------------------------------------------------------
// Player & state snapshots
// ---------------------------------------------------------------------------

export interface PlayerState {
	seat: number;
	nickname: string;
	token: TokenKind;
	isBot: boolean;
	personality: BotPersonality | null;
	money: number;
	position: number;
	properties: string[];
	upgrades: Record<string, number>; // propertyId -> tier 0-3
	skipTurns: number;
	shieldNextFee: boolean;
	eliminated: boolean;
	connected: boolean;
}

export interface AuctionState {
	propertyId: string;
	currentBid: number;
	currentBidder: number; // seat index, -1 = none
	order: number[]; // seat indexes in bidding order
	pointer: number; // index into order
	passed: boolean[]; // parallel to order
}

export interface GulfTraderState {
	phase: GulfTraderPhase;
	mode: GameMode;
	round: number;
	maxRounds: number; // 0 = classic (no cap)
	players: PlayerState[];
	currentSeat: number;
	dice: [number, number];
	doublesStreak: number;
	pendingPurchase: string | null; // propertyId offered for purchase
	auction: AuctionState | null;
	lastCard: MajlisCard | null;
	owners: Record<string, number>; // propertyId -> seat index
	winners: number[]; // seat indexes when phase === 'over'
	feed: string[]; // short Arabic event lines, newest first (max 8)
	lobbySeats: [SeatState, SeatState, SeatState, SeatState];
}

export type GulfTraderEvent =
	| { type: 'roll'; seat: number; dice: [number, number] }
	| { type: 'move'; seat: number; from: number; to: number; passedPort: boolean }
	| { type: 'purchaseOffer'; seat: number; propertyId: string; price: number }
	| { type: 'purchased'; seat: number; propertyId: string; price: number }
	| { type: 'feePaid'; from: number; to: number; amount: number; propertyId: string }
	| { type: 'feeShielded'; seat: number; propertyId: string }
	| { type: 'upgrade'; seat: number; propertyId: string; tier: number }
	| { type: 'card'; seat: number; card: MajlisCard }
	| { type: 'goToJail'; seat: number }
	| { type: 'boardFee'; seat: number; amount: number }
	| { type: 'caravanProfit'; seat: number; amount: number }
	| { type: 'auctionStart'; propertyId: string }
	| { type: 'auctionBid'; seat: number; amount: number }
	| { type: 'auctionPass'; seat: number }
	| { type: 'auctionWon'; seat: number; propertyId: string; amount: number }
	| { type: 'auctionUnsold'; propertyId: string }
	| { type: 'bankrupt'; seat: number; creditor: number | null }
	| { type: 'turnStart'; seat: number }
	| { type: 'roundEnd'; round: number }
	| { type: 'gameOver'; winners: number[] };

export interface GulfTraderCallbacks {
	onEvent?: (event: GulfTraderEvent) => void;
}

const MAX_FEED = 8;

function defaultRng(): number {
	return Math.random();
}

function botToken(used: TokenKind[], personality: BotPersonality): TokenKind {
	const preferred: Record<BotPersonality, TokenKind> = {
		qasim: 'palm',
		mariam: 'dhow',
		salem: 'falcon'
	};
	if (!used.includes(preferred[personality])) return preferred[personality];
	return ALL_TOKENS.find((t) => !used.includes(t)) ?? 'camel';
}

export class GulfTraderLogic {
	private config: LobbyConfig;
	private onChange: (state: GulfTraderState) => void;
	private callbacks: GulfTraderCallbacks;
	private rng: () => number;

	private phase: GulfTraderPhase = 'lobby';
	private seats: [SeatState, SeatState, SeatState, SeatState];
	private players: PlayerState[] = [];
	private owners: Record<string, number> = {};
	private currentSeat = 0;
	private round = 1;
	private dice: [number, number] = [1, 1];
	private doublesStreak = 0;
	private pendingPurchase: string | null = null;
	private auction: AuctionState | null = null;
	private lastCard: MajlisCard | null = null;
	private oppDeck: MajlisCard[] = [];
	private comDeck: MajlisCard[] = [];
	private winners: number[] = [];
	private feed: string[] = [];

	constructor(
		config: LobbyConfig,
		onChange: (state: GulfTraderState) => void,
		callbacks: GulfTraderCallbacks = {},
		rng: () => number = defaultRng
	) {
		this.config = config;
		this.seats = [...config.seats] as [SeatState, SeatState, SeatState, SeatState];
		this.onChange = onChange;
		this.callbacks = callbacks;
		this.rng = rng;
		this.emit();
	}

	// -----------------------------------------------------------------------
	// Snapshot
	// -----------------------------------------------------------------------

	getState(): GulfTraderState {
		return {
			phase: this.phase,
			mode: this.config.mode,
			round: this.round,
			maxRounds: this.config.mode === 'quick' ? this.config.rounds : 0,
			players: this.players.map((p) => ({
				...p,
				properties: [...p.properties],
				upgrades: { ...p.upgrades }
			})),
			currentSeat: this.currentSeat,
			dice: [...this.dice] as [number, number],
			doublesStreak: this.doublesStreak,
			pendingPurchase: this.pendingPurchase,
			auction: this.auction
				? { ...this.auction, order: [...this.auction.order], passed: [...this.auction.passed] }
				: null,
			lastCard: this.lastCard,
			owners: { ...this.owners },
			winners: [...this.winners],
			feed: [...this.feed],
			lobbySeats: [...this.seats] as [SeatState, SeatState, SeatState, SeatState]
		};
	}

	private emit(): void {
		this.onChange(this.getState());
	}

	private event(e: GulfTraderEvent): void {
		this.callbacks.onEvent?.(e);
	}

	private pushFeed(line: string): void {
		this.feed.unshift(line);
		if (this.feed.length > MAX_FEED) this.feed.length = MAX_FEED;
	}

	// -----------------------------------------------------------------------
	// Lobby (GDD §7.8)
	// -----------------------------------------------------------------------

	setSeat(index: number, seat: SeatState): void {
		if (this.phase !== 'lobby' || index < 0 || index > 3) return;
		this.seats[index] = seat;
		this.emit();
	}

	/** Switch Quick / Classic while still in the lobby. */
	setMode(mode: GameMode): void {
		if (this.phase !== 'lobby') return;
		this.config.mode = mode;
		this.emit();
	}

	/** Cycle a lobby seat: open → bot(qasim) → bot(mariam) → bot(salem) → closed → open */
	cycleSeat(index: number): void {
		if (this.phase !== 'lobby' || index < 0 || index > 3) return;
		if (index === 0 && this.seats[0].kind === 'human') return; // host seat
		const s = this.seats[index];
		let next: SeatState;
		switch (s.kind) {
			case 'open':
				next = { kind: 'bot', personality: 'qasim' };
				break;
			case 'bot':
				next =
					s.personality === 'qasim'
						? { kind: 'bot', personality: 'mariam' }
						: s.personality === 'mariam'
							? { kind: 'bot', personality: 'salem' }
							: { kind: 'closed' };
				break;
			case 'closed':
				next = { kind: 'open' };
				break;
			default:
				next = { kind: 'open' };
		}
		this.seats[index] = next;
		this.emit();
	}

	private activeSeatCount(): number {
		return this.seats.filter((s) => s.kind === 'human' || s.kind === 'bot').length;
	}

	/** Start the match. Open seats are dropped (v1 local: they never fill remotely). */
	startMatch(): boolean {
		if (this.phase !== 'lobby' || this.activeSeatCount() < 2) return false;

		const usedTokens: TokenKind[] = [];
		this.players = [];
		this.owners = {};

		this.seats.forEach((seat, i) => {
			if (seat.kind === 'human') {
				usedTokens.push(seat.token);
				this.players.push({
					seat: i,
					nickname: seat.nickname,
					token: seat.token,
					isBot: false,
					personality: null,
					money: this.config.startingMoney,
					position: 0,
					properties: [],
					upgrades: {},
					skipTurns: 0,
					shieldNextFee: false,
					eliminated: false,
					connected: true
				});
			} else if (seat.kind === 'bot') {
				const token = botToken(usedTokens, seat.personality);
				usedTokens.push(token);
				this.players.push({
					seat: i,
					nickname: BOT_NAMES[seat.personality],
					token,
					isBot: true,
					personality: seat.personality,
					money: this.config.startingMoney,
					position: 0,
					properties: [],
					upgrades: {},
					skipTurns: 0,
					shieldNextFee: false,
					eliminated: false,
					connected: true
				});
			}
		});

		this.oppDeck = this.shuffleDeck(OPPORTUNITY_DECK);
		this.comDeck = this.shuffleDeck(COMMUNITY_DECK);
		this.round = 1;
		this.doublesStreak = 0;
		this.pendingPurchase = null;
		this.auction = null;
		this.lastCard = null;
		this.winners = [];
		this.feed = [];
		this.currentSeat = this.players[0].seat;

		this.phase = 'awaitRoll';
		this.pushFeed('بدأ موسم البازار الكبير! 🐪');
		this.event({ type: 'turnStart', seat: this.currentSeat });
		this.emit();
		return true;
	}

	/** Presence flag for online seats; does not alter turn order or ownership. */
	setConnected(seat: number, connected: boolean): void {
		const player = this.players.find((p) => p.seat === seat);
		if (!player || player.connected === connected) return;
		player.connected = connected;
		this.emit();
	}

	backToLobby(): void {
		this.phase = 'lobby';
		this.players = [];
		this.owners = {};
		this.auction = null;
		this.pendingPurchase = null;
		this.lastCard = null;
		this.winners = [];
		this.feed = [];
		this.emit();
	}

	// -----------------------------------------------------------------------
	// Turn flow
	// -----------------------------------------------------------------------

	private current(): PlayerState {
		const p = this.players.find((pl) => pl.seat === this.currentSeat);
		if (!p) throw new Error('No current player');
		return p;
	}

	rollDice(): void {
		if (this.phase !== 'awaitRoll' || this.current().isBot) return;
		this.doRoll();
	}

	private doRoll(): void {
		const d1 = 1 + Math.floor(this.rng() * 6);
		const d2 = 1 + Math.floor(this.rng() * 6);
		this.dice = [d1, d2];
		const player = this.current();
		this.event({ type: 'roll', seat: player.seat, dice: this.dice });

		const from = player.position;
		const steps = d1 + d2;
		const to = (from + steps) % BOARD_SIZE;
		const passedPort = to <= from; // wrapped past the port
		player.position = to;
		if (passedPort) {
			player.money += this.config.caravanProfit;
			this.pushFeed(`${player.nickname} مرّ بالميناء +${this.config.caravanProfit} 💰`);
			this.event({ type: 'caravanProfit', seat: player.seat, amount: this.config.caravanProfit });
		}
		this.event({ type: 'move', seat: player.seat, from, to, passedPort });

		if (d1 === d2 && this.doublesStreak < 2) {
			this.doublesStreak++;
		} else {
			this.doublesStreak = 0;
		}

		this.resolveLanding(true);
	}

	private resolveLanding(fromDice: boolean): void {
		const player = this.current();
		const space = BOARD[player.position];

		switch (space.kind) {
			case 'port':
			case 'jail': // Just visiting: safe, no penalty.
			case 'oasisRest':
				this.finishResolution(fromDice);
				return;
			case 'goToJail': {
				this.movePlayerTo(player, 7, space.index, false);
				player.skipTurns = 1;
				this.doublesStreak = 0; // Going to jail always ends the roll sequence.
				this.pushFeed(`${player.nickname} دخل السجن! 🚔`);
				this.event({ type: 'goToJail', seat: player.seat });
				this.finishResolution(false);
				return;
			}
			case 'fee': {
				const amount = space.feeAmount ?? 0;
				this.payDebt(player, amount, null);
				if (!player.eliminated) {
					this.pushFeed(`${player.nickname} دفع ${amount} ريالاً: ${space.nameAr}`);
					this.event({ type: 'boardFee', seat: player.seat, amount });
				}
				if (this.phase === 'over') return;
				this.finishResolution(fromDice);
				return;
			}
			case 'card': {
				const card = this.drawCard(space.deck ?? 'opportunity');
				this.lastCard = card;
				this.pushFeed(`${player.nickname}: ${card.textAr}`);
				this.event({ type: 'card', seat: player.seat, card });
				this.applyCard(card, player);
				if (this.phase === 'over') return;
				// Card movement resolves the new landing once, but never chains another card.
				if (space.kind === 'card' && BOARD[player.position].kind === 'card') {
					this.finishResolution(fromDice);
					return;
				}
				if (BOARD[player.position].index !== space.index) {
					this.resolveLanding(fromDice);
					return;
				}
				this.finishResolution(fromDice);
				return;
			}
			case 'property': {
				const propId = space.propertyId!;
				const owner = this.owners[propId];
				if (owner === undefined) {
					this.pendingPurchase = propId;
					this.phase = 'awaitPurchase';
					const prop = PROPERTY_BY_ID[propId];
					this.event({
						type: 'purchaseOffer',
						seat: player.seat,
						propertyId: propId,
						price: prop.price
					});
					this.emit();
					return;
				}
				if (owner === player.seat) {
					this.finishResolution(fromDice);
					return;
				}
				// Pay fee to the owner.
				const fee = this.getFee(propId);
				const ownerPlayer = this.players.find((p) => p.seat === owner);
				if (player.shieldNextFee) {
					player.shieldNextFee = false;
					this.pushFeed(`${player.nickname} نجا من الرسوم 🛡️`);
					this.event({ type: 'feeShielded', seat: player.seat, propertyId: propId });
				} else if (ownerPlayer) {
					this.payDebt(player, fee, ownerPlayer);
					if (!player.eliminated) {
						this.pushFeed(`${player.nickname} دفع ${fee} إلى ${ownerPlayer.nickname}`);
						this.event({
							type: 'feePaid',
							from: player.seat,
							to: ownerPlayer.seat,
							amount: fee,
							propertyId: propId
						});
					}
				}
				if (this.phase === 'over') return;
				this.finishResolution(fromDice);
				return;
			}
		}
	}

	/** After landing is resolved: either roll again (doubles) or end turn. */
	private finishResolution(fromDice: boolean): void {
		if (this.phase === 'over') return;
		if (fromDice && this.doublesStreak > 0) {
			this.phase = 'awaitRoll';
			this.pushFeed(`${this.current().nickname} حصل على زوج متماثل! ارمِ مجدداً 🎲`);
		} else {
			this.phase = 'awaitEndTurn';
		}
		this.emit();
	}

	purchaseProperty(): boolean {
		if (this.phase !== 'awaitPurchase' || !this.pendingPurchase) return false;
		if (this.current().isBot) return false;
		return this.doPurchase(this.current(), this.pendingPurchase);
	}

	skipPurchase(): void {
		if (this.phase !== 'awaitPurchase' || this.current().isBot || !this.pendingPurchase) return;
		const propId = this.pendingPurchase;
		this.pendingPurchase = null;
		this.startAuction(propId);
	}

	private doPurchase(player: PlayerState, propId: string): boolean {
		const prop = PROPERTY_BY_ID[propId];
		if (!prop || this.owners[propId] !== undefined || player.money < prop.price) return false;
		player.money -= prop.price;
		player.properties.push(propId);
		this.owners[propId] = player.seat;
		this.pendingPurchase = null;
		this.pushFeed(`${player.nickname} اشترى ${prop.nameAr} مقابل ${prop.price}`);
		this.event({ type: 'purchased', seat: player.seat, propertyId: propId, price: prop.price });
		this.finishResolution(true);
		return true;
	}

	// -----------------------------------------------------------------------
	// Upgrades (GDD §7.3) — allowed while awaiting end of turn
	// -----------------------------------------------------------------------

	ownsFamily(seat: number, family: Family): boolean {
		return PROPERTIES.filter((p) => p.family === family).every(
			(p) => this.owners[p.id] === seat
		);
	}

	getFee(propId: string): number {
		const prop = PROPERTY_BY_ID[propId];
		if (!prop) return 0;
		const owner = this.owners[propId];
		const tier = owner !== undefined ? (this.players.find((p) => p.seat === owner)?.upgrades[propId] ?? 0) : 0;
		if (tier === 0) return prop.baseFee;
		return prop.baseFee * (UPGRADE_TIERS[tier - 1]?.multiplier ?? 1);
	}

	canUpgrade(seat: number, propId: string): boolean {
		const prop = PROPERTY_BY_ID[propId];
		const player = this.players.find((p) => p.seat === seat);
		if (!prop || !player || player.eliminated) return false;
		if (this.owners[propId] !== seat) return false;
		if (!this.ownsFamily(seat, prop.family)) return false;
		const tier = player.upgrades[propId] ?? 0;
		if (tier >= 3) return false;
		return player.money >= UPGRADE_TIERS[tier].cost;
	}

	upgradeProperty(propId: string): boolean {
		if (this.phase !== 'awaitEndTurn') return false;
		const player = this.current();
		if (!this.canUpgrade(player.seat, propId)) return false;
		const tier = (player.upgrades[propId] ?? 0) + 1;
		player.money -= UPGRADE_TIERS[tier - 1].cost;
		player.upgrades[propId] = tier;
		const prop = PROPERTY_BY_ID[propId];
		this.pushFeed(`${player.nickname} طوّر ${prop.nameAr} إلى ${UPGRADE_TIERS[tier - 1].nameAr}`);
		this.event({ type: 'upgrade', seat: player.seat, propertyId: propId, tier });
		this.emit();
		return true;
	}

	endTurn(): void {
		if (this.phase !== 'awaitEndTurn' || this.current().isBot) return;
		this.advanceTurn();
	}

	private advanceTurn(): void {
		if (this.phase === 'over') return;
		this.pendingPurchase = null;
		this.lastCard = null;
		this.doublesStreak = 0;

		const active = this.players.filter((p) => !p.eliminated);
		const activeIdx = active.findIndex((p) => p.seat === this.currentSeat);
		const nextIdx = (activeIdx + 1) % active.length;
		if (nextIdx === 0) {
			this.round++;
			this.event({ type: 'roundEnd', round: this.round - 1 });
			if (this.config.mode === 'quick' && this.round > this.config.rounds) {
				this.endGameByNetWorth();
				return;
			}
		}
		this.currentSeat = active[nextIdx].seat;

		const next = this.current();
		if (next.skipTurns > 0) {
			next.skipTurns--;
			this.pushFeed(`${next.nickname} في السجن — تخطى الدور 🔒`);
			this.emit();
			this.advanceTurn();
			return;
		}

		this.phase = 'awaitRoll';
		this.event({ type: 'turnStart', seat: next.seat });
		this.emit();
	}

	// -----------------------------------------------------------------------
	// Cards
	// -----------------------------------------------------------------------

	private shuffleDeck(deck: MajlisCard[]): MajlisCard[] {
		const copy = [...deck];
		for (let i = copy.length - 1; i > 0; i--) {
			const j = Math.floor(this.rng() * (i + 1));
			[copy[i], copy[j]] = [copy[j], copy[i]];
		}
		return copy;
	}

	private drawCard(deck: DeckKind): MajlisCard {
		if (deck === 'opportunity') {
			if (this.oppDeck.length === 0) this.oppDeck = this.shuffleDeck(OPPORTUNITY_DECK);
			return this.oppDeck.shift()!;
		}
		if (this.comDeck.length === 0) this.comDeck = this.shuffleDeck(COMMUNITY_DECK);
		return this.comDeck.shift()!;
	}

	private applyCard(card: MajlisCard, player: PlayerState): void {
		const e = card.effect;
		switch (e.kind) {
			case 'gain':
				player.money += e.amount;
				break;
			case 'lose':
				this.payDebt(player, e.amount, null);
				break;
			case 'collectFromEach':
				for (const other of this.players) {
					if (other.seat === player.seat || other.eliminated) continue;
					this.payDebt(other, e.amount, player);
				}
				break;
			case 'payEach':
				for (const other of this.players) {
					if (other.seat === player.seat || other.eliminated) continue;
					this.payDebt(player, e.amount, other);
					if (player.eliminated) break;
				}
				break;
			case 'moveToFamily': {
				const from = player.position;
				const targets = PROPERTIES.filter((p) => p.family === e.family).map(
					(p) => p.boardIndex
				);
				let best = -1;
				for (const t of targets) {
					const dist = (t - from + BOARD_SIZE) % BOARD_SIZE;
					if (dist > 0 && (best === -1 || dist < best)) best = dist;
				}
				if (best > 0) this.movePlayerTo(player, (from + best) % BOARD_SIZE, from);
				break;
			}
			case 'moveToOasisRest': {
				const from = player.position;
				const dist = (21 - from + BOARD_SIZE) % BOARD_SIZE;
				if (dist > 0) this.movePlayerTo(player, 21, from);
				break;
			}
			case 'shield':
				player.shieldNextFee = true;
				break;
		}
	}

	private movePlayerTo(player: PlayerState, to: number, from: number, collectPort = true): void {
		const passedPort = to <= from && to !== from;
		player.position = to;
		if (collectPort && passedPort) {
			player.money += this.config.caravanProfit;
			this.event({ type: 'caravanProfit', seat: player.seat, amount: this.config.caravanProfit });
		}
		this.event({ type: 'move', seat: player.seat, from, to, passedPort: collectPort && passedPort });
	}

	// -----------------------------------------------------------------------
	// Debt & bankruptcy (GDD §6)
	// -----------------------------------------------------------------------

	/** Pay a debt, auto-selling upgrades then properties at half price; eliminate if insolvent. */
	private payDebt(player: PlayerState, amount: number, creditor: PlayerState | null): void {
		// Sell upgrades first (half cost back), most expensive tiers first.
		while (player.money < amount) {
			const upgradable = player.properties
				.map((id) => ({ id, tier: player.upgrades[id] ?? 0 }))
				.filter((u) => u.tier > 0)
				.sort((a, b) => b.tier - a.tier);
			if (upgradable.length === 0) break;
			const u = upgradable[0];
			player.money += Math.floor(UPGRADE_TIERS[u.tier - 1].cost / 2);
			player.upgrades[u.id] = u.tier - 1;
		}
		// Then sell properties at half price.
		while (player.money < amount && player.properties.length > 0) {
			const id = player.properties
				.map((pid) => ({ pid, price: PROPERTY_BY_ID[pid].price }))
				.sort((a, b) => a.price - b.price)[0].pid;
			player.properties = player.properties.filter((p) => p !== id);
			delete this.owners[id];
			player.money += Math.floor(PROPERTY_BY_ID[id].price / 2);
		}

		if (player.money < amount) {
			// Bankrupt: creditor gets whatever is left; player eliminated.
			if (creditor) creditor.money += player.money;
			player.money = 0;
			player.eliminated = true;
			this.pushFeed(`${player.nickname} أعلن إفلاسه! 🐪`);
			this.event({ type: 'bankrupt', seat: player.seat, creditor: creditor ? creditor.seat : null });
			if (this.checkGameOver()) return;
			return;
		}

		player.money -= amount;
		if (creditor) creditor.money += amount;
	}

	private checkGameOver(): boolean {
		const active = this.players.filter((p) => !p.eliminated);
		if (active.length <= 1) {
			this.winners = active.map((p) => p.seat);
			this.phase = 'over';
			this.pushFeed('انتهت اللعبة! 🏆');
			this.event({ type: 'gameOver', winners: this.winners });
			this.emit();
			return true;
		}
		return false;
	}

	private endGameByNetWorth(): void {
		const worths = this.players
			.filter((p) => !p.eliminated)
			.map((p) => ({ seat: p.seat, worth: this.netWorth(p) }));
		const max = Math.max(...worths.map((w) => w.worth));
		this.winners = worths.filter((w) => w.worth === max).map((w) => w.seat);
		this.phase = 'over';
		this.pushFeed('انتهى الموسم! 🏆');
		this.event({ type: 'gameOver', winners: this.winners });
		this.emit();
	}

	netWorth(player: PlayerState): number {
		let worth = player.money;
		for (const id of player.properties) {
			worth += PROPERTY_BY_ID[id].price;
			const tier = player.upgrades[id] ?? 0;
			for (let t = 0; t < tier; t++) worth += UPGRADE_TIERS[t].cost;
		}
		return worth;
	}

	// -----------------------------------------------------------------------
	// Auction (GDD §7.1 — declining a purchase opens bidding to everyone)
	// -----------------------------------------------------------------------

	private startAuction(propId: string): void {
		const prop = PROPERTY_BY_ID[propId];
		if (!prop || this.owners[propId] !== undefined) {
			this.finishResolution(true);
			return;
		}
		const order = this.players.filter((p) => !p.eliminated).map((p) => p.seat);
		this.auction = {
			propertyId: prop.id,
			currentBid: 0,
			currentBidder: -1,
			order,
			pointer: 0,
			passed: order.map(() => false)
		};
		this.phase = 'auction';
		this.pushFeed(`مزاد على ${prop.nameAr}! 🔨`);
		this.event({ type: 'auctionStart', propertyId: prop.id });
		this.emit();
	}

	private auctionCurrentSeat(): number {
		return this.auction!.order[this.auction!.pointer];
	}

	placeBid(amount: number): boolean {
		if (this.phase !== 'auction' || !this.auction) return false;
		const seat = this.auctionCurrentSeat();
		const player = this.players.find((p) => p.seat === seat);
		if (!player || player.isBot) return false;
		return this.doBid(player, amount);
	}

	passBid(): boolean {
		if (this.phase !== 'auction' || !this.auction) return false;
		const seat = this.auctionCurrentSeat();
		const player = this.players.find((p) => p.seat === seat);
		if (!player || player.isBot) return false;
		return this.doPass(player);
	}

	private doBid(player: PlayerState, amount: number): boolean {
		const a = this.auction!;
		if (amount <= a.currentBid || amount > player.money) return false;
		a.currentBid = amount;
		a.currentBidder = player.seat;
		this.event({ type: 'auctionBid', seat: player.seat, amount });
		this.advanceAuctionPointer();
		return true;
	}

	private doPass(player: PlayerState): boolean {
		const a = this.auction!;
		a.passed[a.pointer] = true;
		this.event({ type: 'auctionPass', seat: player.seat });
		this.advanceAuctionPointer();
		return true;
	}

	private advanceAuctionPointer(): void {
		const a = this.auction!;
		const total = a.order.length;
		let steps = 0;
		do {
			a.pointer = (a.pointer + 1) % total;
			steps++;
		} while (a.passed[a.pointer] && steps < total);

		const remaining = a.order.filter((_, i) => !a.passed[i]);
		const noOneLeft = remaining.length === 0;
		const onlyBidderLeft =
			a.currentBidder !== -1 && remaining.every((s) => s === a.currentBidder);

		if (noOneLeft || onlyBidderLeft) {
			this.closeAuction();
			return;
		}
		// Everyone passed without any bid.
		if (a.currentBidder === -1 && remaining.length === 0) {
			this.closeAuction();
			return;
		}
		this.emit();
	}

	private closeAuction(): void {
		const a = this.auction!;
		if (a.currentBidder !== -1) {
			const winner = this.players.find((p) => p.seat === a.currentBidder)!;
			const prop = PROPERTY_BY_ID[a.propertyId];
			winner.money -= a.currentBid;
			winner.properties.push(a.propertyId);
			this.owners[a.propertyId] = winner.seat;
			this.pushFeed(`${winner.nickname} فاز بمزاد ${prop.nameAr} مقابل ${a.currentBid} 🔨`);
			this.event({
				type: 'auctionWon',
				seat: winner.seat,
				propertyId: a.propertyId,
				amount: a.currentBid
			});
		} else {
			this.event({ type: 'auctionUnsold', propertyId: a.propertyId });
		}
		this.auction = null;
		this.finishResolution(true);
	}

	// -----------------------------------------------------------------------
	// Bots (GDD §7.6) — one action per call; the wrapper drives the loop
	// -----------------------------------------------------------------------

	/** Perform one bot action if a bot is expected to act. Returns true if it did. */
	botAct(): boolean {
		if (this.phase === 'over') return false;

		// Auction participation: any player (bot or human) may be the bidder pointer.
		if (this.phase === 'auction' && this.auction) {
			const seat = this.auctionCurrentSeat();
			const player = this.players.find((p) => p.seat === seat);
			if (!player || !player.isBot) return false;
			const prop = PROPERTY_BY_ID[this.auction.propertyId];
			const maxBid = this.botMaxBid(player, prop.price);
			if (maxBid > this.auction.currentBid) {
				return this.doBid(player, Math.min(maxBid, this.auction.currentBid + 10));
			}
			return this.doPass(player);
		}

		const player = this.current();
		if (!player.isBot) return false;

		switch (this.phase) {
			case 'awaitRoll':
				this.doRoll();
				return true;
			case 'awaitPurchase': {
				const prop = PROPERTY_BY_ID[this.pendingPurchase!];
				if (this.botShouldBuy(player, prop.price)) {
					return this.doPurchase(player, prop.id);
				}
				this.pendingPurchase = null;
				this.startAuction(prop.id);
				return true;
			}
			case 'awaitEndTurn': {
				if (this.botTryUpgrade(player)) return true;
				this.advanceTurn();
				return true;
			}
			default:
				return false;
		}
	}

	private botReserve(player: PlayerState): number {
		switch (player.personality) {
			case 'qasim':
				return 200;
			case 'mariam':
				return 0;
			default:
				return 100;
		}
	}

	private botShouldBuy(player: PlayerState, price: number): boolean {
		// Never buy into bankruptcy (GDD §13.4).
		if (player.money - price < 0) return false;
		switch (player.personality) {
			case 'qasim':
				return price <= 120 && player.money - price >= this.botReserve(player);
			case 'mariam':
				return true;
			default:
				return player.money - price >= this.botReserve(player);
		}
	}

	private botMaxBid(player: PlayerState, value: number): number {
		const reserve = this.botReserve(player);
		const affordable = Math.max(0, player.money - reserve);
		const factor = player.personality === 'mariam' ? 1.3 : player.personality === 'qasim' ? 0.6 : 0.9;
		return Math.min(affordable, Math.floor(value * factor));
	}

	private botTryUpgrade(player: PlayerState): boolean {
		const candidates = player.properties
			.filter((id) => this.canUpgrade(player.seat, id))
			.filter((id) => {
				const tier = player.upgrades[id] ?? 0;
				const cost = UPGRADE_TIERS[tier].cost;
				return player.money - cost >= this.botReserve(player);
			})
			.sort((a, b) => PROPERTY_BY_ID[b].baseFee - PROPERTY_BY_ID[a].baseFee);
		if (candidates.length === 0) return false;
		// Qasim only upgrades late-game (after round 3).
		if (player.personality === 'qasim' && this.round < 3) return false;
		return this.upgradePropertyForBot(player, candidates[0]);
	}

	private upgradePropertyForBot(player: PlayerState, propId: string): boolean {
		if (!this.canUpgrade(player.seat, propId)) return false;
		const tier = (player.upgrades[propId] ?? 0) + 1;
		player.money -= UPGRADE_TIERS[tier - 1].cost;
		player.upgrades[propId] = tier;
		this.event({ type: 'upgrade', seat: player.seat, propertyId: propId, tier });
		this.emit();
		return true;
	}

	// -----------------------------------------------------------------------

	dispose(): void {
		// Stateless logic — nothing to release (no timers, no subscriptions).
	}
}
