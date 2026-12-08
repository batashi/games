import { Client, type Room } from '@colyseus/sdk';
import { GulfTraderAudio } from './GulfTraderAudio';
import type {
	GulfTraderEvent,
	GulfTraderState,
	SeatState
} from './GulfTraderLogic';
import type { GulfTraderGameOptions } from './GulfTraderGame';
import type { OnlineRole, OnlineRoomSummary } from './OnlineTypes';

const PLAYER_KEY_STORAGE = 'gulf-trader-player-key';
const ROOM_STORAGE = 'gulf-trader-room-invites';

function endpoint(): string {
	if (import.meta.env.VITE_MULTIPLAYER_URL) return import.meta.env.VITE_MULTIPLAYER_URL;
	if (import.meta.env.DEV) return 'http://localhost:2567';
	if (['localhost', '127.0.0.1'].includes(window.location.hostname)) {
		return `http://localhost:${window.location.port === '4173' ? 2568 : 2567}`;
	}
	return `${window.location.protocol}//${window.location.host}`;
}

function newOnlineClient(): Client {
	const target = new URL(endpoint());
	return new Client(target.origin, {
		urlBuilder: (url) => {
			if (url.protocol === 'ws:' || url.protocol === 'wss:') {
				url.pathname = `/colyseus${url.pathname}`;
			}
			return url.toString();
		}
	});
}

export function getOnlinePlayerKey(): string {
	let key = localStorage.getItem(PLAYER_KEY_STORAGE);
	if (!key) {
		key = crypto.randomUUID();
		localStorage.setItem(PLAYER_KEY_STORAGE, key);
	}
	return key;
}

function rememberedInvites(): Record<string, string> {
	try {
		return JSON.parse(localStorage.getItem(ROOM_STORAGE) ?? '{}') as Record<string, string>;
	} catch {
		return {};
	}
}

function rememberInvite(roomId: string, inviteCode: string): void {
	if (!inviteCode) return;
	const invites = rememberedInvites();
	invites[roomId] = inviteCode;
	localStorage.setItem(ROOM_STORAGE, JSON.stringify(invites));
}

async function request<T>(path: string): Promise<T> {
	const response = await fetch(`${endpoint()}${path}`, { cache: 'no-store' });
	const body = await response.json() as T & { error?: string };
	if (!response.ok) throw new Error(body.error ?? 'تعذر الاتصال بالخادم.');
	return body;
}

export interface OnlineGulfTraderOptions extends GulfTraderGameOptions {
	onError?: (message: string) => void;
	publicLobby?: boolean;
}

/** Colyseus-backed controller with the same public API as the local wrapper. */
export class OnlineGulfTraderGame {
	private muted = false;
	private disposed = false;
	private lastState: GulfTraderState | null = null;
	private role: OnlineRole = 'player';
	private seat: number | null = null;
	private inviteCode = '';

	private constructor(
		private room: Room,
		private onChange: (state: GulfTraderState) => void,
		private options: OnlineGulfTraderOptions
	) {
		room.onMessage('joined', (data: { role: OnlineRole; seat: number | null; inviteCode: string }) => {
			this.role = data.role;
			this.seat = data.seat;
			this.inviteCode = data.inviteCode;
			rememberInvite(room.roomId, data.inviteCode);
			localStorage.setItem(`gulf-trader-role:${room.roomId}`, data.role);
			if (this.lastState) this.onChange(this.lastState);
		});
		room.onMessage('roomState', (state: GulfTraderState) => {
			const previousPhase = this.lastState?.phase;
			this.lastState = state;
			this.onChange(state);
			if (state.phase !== 'lobby' && state.phase !== 'over') this.audio.playMusic();
			if (state.phase === 'over' || (state.phase === 'lobby' && previousPhase !== 'lobby')) {
				this.audio.stopMusic();
			}
		});
		room.onMessage('gameEvent', (event: GulfTraderEvent) => {
			this.handleAudio(event);
			this.options.onEvent?.(event);
		});
		room.onMessage('spectatorsAllowed', () => undefined);
		room.onError(() => options.onError?.('حدث خطأ في الاتصال بالغرفة.'));
		room.onLeave(() => {
			if (!this.disposed) options.onError?.('انقطع الاتصال. يمكنك إعادة الانضمام من قائمة الغرف.');
		});
		room.send('getState');
	}

	private audio = new GulfTraderAudio();

	static async listRooms(): Promise<OnlineRoomSummary[]> {
		const key = encodeURIComponent(getOnlinePlayerKey());
		const response = await request<{ rooms: OnlineRoomSummary[] }>(`/api/online/rooms?viewerKey=${key}`);
		return response.rooms;
	}

	static async create(
		onChange: (state: GulfTraderState) => void,
		options: OnlineGulfTraderOptions = {}
	): Promise<OnlineGulfTraderGame> {
		const client = newOnlineClient();
		const room = await client.create('gulf-trader', {
			playerKey: getOnlinePlayerKey(),
			mode: options.config?.mode ?? 'quick',
			publicLobby: options.publicLobby === true
		});
		const game = new OnlineGulfTraderGame(room, onChange, options);
		game.seat = 0;
		await game.refreshInviteCode();
		return game;
	}

	static async joinByCode(
		code: string,
		role: OnlineRole,
		onChange: (state: GulfTraderState) => void,
		options: OnlineGulfTraderOptions = {}
	): Promise<OnlineGulfTraderGame> {
		const inviteCode = code.trim().toUpperCase();
		const resolved = await request<{ room: OnlineRoomSummary }>(
			`/api/online/resolve?code=${encodeURIComponent(inviteCode)}`
		);
		if (role === 'player' && !resolved.room.canJoin) throw new Error('لا يوجد مقعد متاح في هذه الغرفة.');
		if (role === 'spectator' && !resolved.room.canWatch) throw new Error('المشاهدة غير متاحة لهذه الغرفة.');
		const client = newOnlineClient();
		const room = await client.joinById(resolved.room.roomId, {
			playerKey: getOnlinePlayerKey(),
			inviteCode,
			role
		});
		rememberInvite(resolved.room.roomId, inviteCode);
		const game = new OnlineGulfTraderGame(room, onChange, options);
		game.role = role;
		game.inviteCode = inviteCode;
		return game;
	}

	static async openRoom(
		summary: OnlineRoomSummary,
		onChange: (state: GulfTraderState) => void,
		options: OnlineGulfTraderOptions = {}
	): Promise<OnlineGulfTraderGame> {
		const rememberedRole = localStorage.getItem(`gulf-trader-role:${summary.roomId}`) as OnlineRole | null;
		const role: OnlineRole = rememberedRole ?? (summary.publicExhibition || (!summary.joined && !summary.canJoin)
			? 'spectator'
			: 'player');
		const client = newOnlineClient();
		const room = await client.joinById(summary.roomId, {
			playerKey: getOnlinePlayerKey(),
			inviteCode: rememberedInvites()[summary.roomId] ?? '',
			role
		});
		const game = new OnlineGulfTraderGame(room, onChange, options);
		game.role = role;
		await game.refreshInviteCode();
		return game;
	}

	private async refreshInviteCode(): Promise<void> {
		const query = new URLSearchParams({ roomId: this.room.roomId, playerKey: getOnlinePlayerKey() });
		const response = await request<{ inviteCode: string }>(`/api/online/invite?${query}`);
		this.inviteCode = response.inviteCode;
		rememberInvite(this.room.roomId, response.inviteCode);
	}

	setOnChange(onChange: (state: GulfTraderState) => void): void {
		this.onChange = onChange;
		if (this.lastState) onChange(this.lastState);
	}

	get roomId(): string { return this.room.roomId; }
	get roomInviteCode(): string { return this.inviteCode; }
	get isSpectator(): boolean { return this.role === 'spectator'; }
	get isHost(): boolean { return this.role === 'player' && this.seat === 0; }

	cycleSeat(index: number): void { this.sendHost('cycleSeat', index); }
	setSeat(_index: number, _seat: SeatState): void { /* Hosts cycle seats; direct seat assignment is server-only. */ }
	setMode(mode: 'quick' | 'classic'): void { this.sendHost('setMode', mode); }
	startMatch(): void { this.sendHost('startMatch'); }
	backToLobby(): void { this.sendHost('backToLobby'); }
	setSpectators(allowed: boolean): void { this.sendHost('setSpectators', allowed); }

	rollDice(): void { this.sendPlayer('rollDice'); }
	purchaseProperty(): void { this.sendPlayer('purchaseProperty'); }
	skipPurchase(): void { this.sendPlayer('skipPurchase'); }
	upgradeProperty(propId: string): void { this.sendPlayer('upgradeProperty', propId); }
	endTurn(): void { this.sendPlayer('endTurn'); }
	placeBid(amount: number): void { this.sendPlayer('placeBid', amount); }
	passBid(): void { this.sendPlayer('passBid'); }

	private sendHost(type: string, payload?: unknown): void {
		if (this.isHost && !this.disposed) this.room.send(type, payload);
	}

	private sendPlayer(type: string, payload?: unknown): void {
		if (!this.isSpectator && !this.disposed) this.room.send(type, payload);
	}

	setMuted(muted: boolean): void {
		this.muted = muted;
		this.audio.setMuted(muted);
	}

	isMuted(): boolean { return this.muted; }

	dispose(): void {
		this.disposed = true;
		this.audio.dispose();
		void this.room.leave().catch(() => undefined);
	}

	private handleAudio(event: GulfTraderEvent): void {
		switch (event.type) {
			case 'roll': this.audio.playSfx('dice'); break;
			case 'move': this.audio.playSfx('step'); break;
			case 'purchased': this.audio.playSfx('purchase'); break;
			case 'feePaid':
			case 'boardFee': this.audio.playSfx('fee'); break;
			case 'upgrade': this.audio.playSfx('upgrade'); break;
			case 'card': this.audio.playSfx('card'); break;
			case 'goToJail':
			case 'auctionStart':
			case 'auctionWon': this.audio.playSfx('gavel'); break;
			case 'gameOver': {
				const humanWon = event.winners.some((seat) => {
					const player = this.lastState?.players.find((item) => item.seat === seat);
					return player && !player.isBot;
				});
				this.audio.playSfx(humanWon ? 'win' : 'lose');
				break;
			}
		}
	}
}
