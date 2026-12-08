import { Room, ServerError, type Client } from '@colyseus/core';
import { Schema } from '@colyseus/schema';
import {
	GulfTraderLogic,
	type GulfTraderState,
	type LobbyConfig,
	type SeatState,
	type TokenKind
} from '../src/lib/games/gulf-trader/GulfTraderLogic.ts';
import type { OnlineRoomCatalog } from './catalog.ts';

export class GulfTraderRoomState extends Schema {}

interface ClientData {
	playerKey: string;
	role: 'player' | 'spectator';
	seat: number | null;
}

type OnlineClient = Client<{ userData: ClientData }>;

interface JoinOptions {
	playerKey?: string;
	inviteCode?: string;
	role?: 'player' | 'spectator';
}

interface CreateOptions extends JoinOptions {
	mode?: 'quick' | 'classic';
	publicLobby?: boolean;
	publicExhibition?: boolean;
}

const TOKEN_ORDER: TokenKind[] = ['dhow', 'falcon', 'palm', 'camel'];
const MAX_SPECTATORS = 8;

/** Server-authoritative Gulf Trader room. Clients send intents, never state. */
export class GulfTraderRoom extends Room<{
	state: GulfTraderRoomState;
	client: OnlineClient;
}> {
	static catalog: OnlineRoomCatalog;
	private logic!: GulfTraderLogic;
	private catalog!: OnlineRoomCatalog;
	private seatByPlayerKey = new Map<string, number>();
	private spectators = new Set<string>();
	private botTimer: ReturnType<typeof setTimeout> | null = null;
	private exhibitionResetTimer: ReturnType<typeof setTimeout> | null = null;
	private publicLobby = false;
	private publicExhibition = false;
	private spectatorsAllowed = true;
	private emptyMinutes = 0;

	onCreate(options: CreateOptions): void {
		if (!GulfTraderRoom.catalog) throw new Error('OnlineRoomCatalog is not configured.');
		this.catalog = GulfTraderRoom.catalog;
		this.maxClients = 12; // four players + eight spectators
		this.maxMessagesPerSecond = 20;
		this.autoDispose = false;
		this.patchRate = 100;
		this.publicLobby = options.publicLobby === true;
		this.publicExhibition = options.publicExhibition === true;
		if (!this.publicExhibition && options.playerKey) this.seatByPlayerKey.set(options.playerKey, 0);
		this.catalog.register({
			roomId: this.roomId,
			hostKey: options.playerKey ?? '',
			mode: options.mode ?? 'quick',
			publicLobby: this.publicLobby,
			publicExhibition: this.publicExhibition
		});
		this.setState(new GulfTraderRoomState());

		const host: SeatState = { kind: 'human', nickname: 'المضيف', token: 'camel' };
		const botSeats: SeatState[] = [
			{ kind: 'bot', personality: 'qasim' },
			{ kind: 'bot', personality: 'mariam' },
			{ kind: 'bot', personality: 'salem' },
			{ kind: 'bot', personality: 'mariam' }
		];
		const config: LobbyConfig = {
			mode: options.mode ?? 'quick',
			rounds: 12,
			startingMoney: 600,
			caravanProfit: 200,
			seats: this.publicExhibition
				? [botSeats[0], botSeats[1], botSeats[2], botSeats[3]]
				: [host, { kind: 'open' }, { kind: 'open' }, { kind: 'open' }]
		};
		this.logic = new GulfTraderLogic(
			config,
			(state) => this.handleState(state),
			{ onEvent: (event) => this.broadcast('gameEvent', event) }
		);
		const actions = [
			'getState', 'cycleSeat', 'setMode', 'startMatch', 'backToLobby', 'setSpectators',
			'rollDice', 'purchaseProperty', 'skipPurchase', 'upgradeProperty', 'endTurn',
			'placeBid', 'passBid'
		];
		for (const action of actions) {
			this.onMessage(action, (client, payload: unknown) => this.handleMessage(client, action, payload));
		}
		if (this.publicExhibition) this.logic.startMatch();

		// Keep an empty private room reconnectable for ten minutes, then remove it.
		this.clock.setInterval(() => {
			if (this.publicExhibition) return;
			this.emptyMinutes = this.clients.length === 0 ? this.emptyMinutes + 1 : 0;
			if (this.emptyMinutes >= 10) void this.disconnect();
		}, 60_000);
	}

	onAuth(client: OnlineClient, options: JoinOptions): boolean {
		const playerKey = options.playerKey;
		if (!playerKey || playerKey.length > 80) throw new ServerError(401, 'A player key is required.');
		const role = options.role === 'spectator' ? 'spectator' : 'player';
		if (this.publicExhibition) {
			if (role !== 'spectator') throw new ServerError(403, 'Exhibition seats are bot-only.');
			return true;
		}
		if (this.seatByPlayerKey.has(playerKey)) return true; // reconnecting player
		if (!this.publicLobby && !this.catalog.matchesInvite(this.roomId, options.inviteCode ?? '')) {
			throw new ServerError(401, 'A valid invitation is required.');
		}
		if (role === 'spectator') {
			if (!this.spectatorsAllowed) throw new ServerError(403, 'Spectators are disabled.');
			if (this.spectators.size >= MAX_SPECTATORS) throw new ServerError(403, 'Spectator room is full.');
			return true;
		}
		const state = this.logic.getState();
		if (state.phase !== 'lobby' || !state.lobbySeats.some((seat) => seat.kind === 'open')) {
			throw new ServerError(403, 'No open player seat is available.');
		}
		return true;
	}

	onJoin(client: OnlineClient, options: JoinOptions): void {
		const playerKey = options.playerKey!;
		const role = options.role === 'spectator' ? 'spectator' : 'player';
		let seat = this.seatByPlayerKey.get(playerKey) ?? null;

		if (role === 'player' && seat === null) {
			const state = this.logic.getState();
			const openSeat = state.lobbySeats.findIndex((item) => item.kind === 'open');
			if (state.phase !== 'lobby' || openSeat < 0) throw new ServerError(403, 'No open player seat.');
			const usedTokens = state.lobbySeats
				.filter((item) => item.kind === 'human')
				.map((item) => item.kind === 'human' ? item.token : null)
				.filter(Boolean);
			const token = TOKEN_ORDER.find((item) => !usedTokens.includes(item)) ?? 'falcon';
			this.logic.setSeat(openSeat, { kind: 'human', nickname: `ضيف ${openSeat}`, token });
			seat = openSeat;
			this.seatByPlayerKey.set(playerKey, seat);
		}

		client.userData = { playerKey, role, seat };
		this.catalog.addParticipant(this.roomId, playerKey);
		if (role === 'spectator') this.spectators.add(client.sessionId);
		if (seat !== null) this.logic.setConnected(seat, true);
		this.catalog.setSpectatorCount(this.roomId, this.spectators.size);
		client.send('joined', { role, seat, inviteCode: this.catalog.inviteCode(this.roomId) });
	}

	onLeave(client: OnlineClient): void {
		const data = client.userData;
		if (!data) return;
		if (data.role === 'spectator') this.spectators.delete(client.sessionId);
		if (data.seat !== null) this.logic.setConnected(data.seat, false);
		this.catalog.setSpectatorCount(this.roomId, this.spectators.size);
	}

	onDispose(): void {
		if (this.botTimer) clearTimeout(this.botTimer);
		if (this.exhibitionResetTimer) clearTimeout(this.exhibitionResetTimer);
		this.logic.dispose();
		this.catalog.remove(this.roomId);
	}

	private handleMessage(client: OnlineClient, type: string, payload: unknown): void {
		const data = client.userData;
		if (!data) return;
		if (type === 'getState') {
			client.send('joined', {
				role: data.role,
				seat: data.seat,
				inviteCode: this.catalog.inviteCode(this.roomId)
			});
			client.send('roomState', this.logic.getState());
			return;
		}
		if (type === 'cycleSeat' || type === 'setMode' || type === 'startMatch' || type === 'backToLobby' || type === 'setSpectators') {
			this.hostMessage(data, type, payload);
			return;
		}
		if (data.role !== 'player' || data.seat === null) return;
		const state = this.logic.getState();

		if (type === 'placeBid' || type === 'passBid') {
			if (state.phase !== 'auction' || !state.auction) return;
			const bidder = state.auction.order[state.auction.pointer];
			if (bidder !== data.seat) return;
			if (type === 'placeBid' && typeof payload === 'number') this.logic.placeBid(payload);
			if (type === 'passBid') this.logic.passBid();
			return;
		}
		if (state.currentSeat !== data.seat) return;
		switch (type) {
			case 'rollDice': this.logic.rollDice(); break;
			case 'purchaseProperty': this.logic.purchaseProperty(); break;
			case 'skipPurchase': this.logic.skipPurchase(); break;
			case 'upgradeProperty':
				if (typeof payload === 'string') this.logic.upgradeProperty(payload);
				break;
			case 'endTurn': this.logic.endTurn(); break;
		}
	}

	private hostMessage(data: ClientData, type: string, payload: unknown): void {
		if (data.seat !== 0 || this.seatByPlayerKey.get(data.playerKey) !== 0) return;
		switch (type) {
			case 'cycleSeat':
				if (typeof payload === 'number') this.logic.cycleSeat(payload);
				break;
			case 'setMode':
				if (payload === 'quick' || payload === 'classic') this.logic.setMode(payload);
				break;
			case 'startMatch': this.logic.startMatch(); break;
			case 'backToLobby':
				if (this.logic.getState().phase === 'over') this.logic.backToLobby();
				break;
			case 'setSpectators':
				if (typeof payload === 'boolean') {
					this.spectatorsAllowed = payload;
					this.catalog.setSpectatorsAllowed(this.roomId, payload);
					this.broadcast('spectatorsAllowed', payload);
				}
				break;
		}
	}

	private handleState(state: GulfTraderState): void {
		this.broadcast('roomState', state);
		this.catalog.updateFromState(this.roomId, state);
		this.scheduleBots();
		if (this.publicExhibition && state.phase === 'over' && !this.exhibitionResetTimer) {
			this.exhibitionResetTimer = setTimeout(() => {
				this.exhibitionResetTimer = null;
				this.logic.backToLobby();
				this.logic.startMatch();
			}, 5000);
		}
	}

	private scheduleBots(): void {
		if (this.botTimer || !this.logic) return;
		const state = this.logic.getState();
		if (state.players.length === 0 || state.phase === 'over') return;
		this.botTimer = setTimeout(() => {
			this.botTimer = null;
			if (this.logic.botAct()) this.scheduleBots();
		}, 900);
	}
}
