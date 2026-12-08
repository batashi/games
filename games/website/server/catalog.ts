import { randomInt } from 'node:crypto';
import type { GameMode, GulfTraderState } from '../src/lib/games/gulf-trader/GulfTraderLogic.ts';
import type { OnlineRoomSummary } from '../src/lib/games/gulf-trader/OnlineTypes.ts';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface RoomRecord {
	roomId: string;
	inviteCode: string;
	hostKey: string;
	mode: GameMode;
	status: OnlineRoomSummary['status'];
	openSeats: number;
	round: number;
	spectatorCount: number;
	spectatorsAllowed: boolean;
	publicLobby: boolean;
	publicExhibition: boolean;
	participants: Set<string>;
}

export interface RegisterRoomOptions {
	roomId: string;
	hostKey: string;
	mode: GameMode;
	publicLobby?: boolean;
	publicExhibition?: boolean;
}

/**
 * In-memory catalogue. Private rooms are limited to known devices. Public
 * lobby rooms contain fixed game actions only, never chat or free-form input.
 */
export class OnlineRoomCatalog {
	private rooms = new Map<string, RoomRecord>();

	register(options: RegisterRoomOptions): RoomRecord {
		const record: RoomRecord = {
			roomId: options.roomId,
			inviteCode: options.publicExhibition ? '' : this.newInviteCode(),
			hostKey: options.hostKey,
			mode: options.mode,
			status: 'waiting',
			openSeats: options.publicExhibition ? 0 : 3,
			round: 0,
			spectatorCount: 0,
			spectatorsAllowed: true,
			publicLobby: options.publicLobby === true,
			publicExhibition: options.publicExhibition === true,
			participants: new Set(options.publicExhibition ? [] : [options.hostKey])
		};
		this.rooms.set(record.roomId, record);
		return record;
	}

	private newInviteCode(): string {
		let code = '';
		do {
			code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
		} while ([...this.rooms.values()].some((room) => room.inviteCode === code));
		return code;
	}

	inviteCode(roomId: string): string {
		return this.rooms.get(roomId)?.inviteCode ?? '';
	}

	isParticipant(roomId: string, playerKey: string): boolean {
		return this.rooms.get(roomId)?.participants.has(playerKey) ?? false;
	}

	isPublicLobby(roomId: string): boolean {
		return this.rooms.get(roomId)?.publicLobby ?? false;
	}

	addParticipant(roomId: string, playerKey: string): void {
		this.rooms.get(roomId)?.participants.add(playerKey);
	}

	matchesInvite(roomId: string, inviteCode: string): boolean {
		const expected = this.rooms.get(roomId)?.inviteCode;
		return !!expected && expected === inviteCode.toUpperCase();
	}

	updateFromState(roomId: string, state: GulfTraderState): void {
		const room = this.rooms.get(roomId);
		if (!room) return;
		room.mode = state.mode;
		room.status = state.phase === 'lobby' ? 'waiting' : state.phase === 'over' ? 'finished' : 'playing';
		room.round = state.phase === 'lobby' ? 0 : state.round;
		room.openSeats = state.phase === 'lobby'
			? state.lobbySeats.filter((seat) => seat.kind === 'open').length
			: 0;
	}

	setSpectatorCount(roomId: string, count: number): void {
		const room = this.rooms.get(roomId);
		if (room) room.spectatorCount = Math.max(0, count);
	}

	setSpectatorsAllowed(roomId: string, allowed: boolean): void {
		const room = this.rooms.get(roomId);
		if (room) room.spectatorsAllowed = allowed;
	}

	list(playerKey: string): OnlineRoomSummary[] {
		return [...this.rooms.values()]
			.filter((room) => room.publicExhibition || room.publicLobby || room.participants.has(playerKey))
			.map((room) => this.summary(room, playerKey));
	}

	resolveInvite(inviteCode: string): OnlineRoomSummary | null {
		const room = [...this.rooms.values()].find((item) => item.inviteCode === inviteCode.toUpperCase());
		return room ? this.summary(room, '') : null;
	}

	private summary(room: RoomRecord, viewerKey: string): OnlineRoomSummary {
		return {
			roomId: room.roomId,
			gameId: 'gulf-trader',
			mode: room.mode,
			status: room.status,
			openSeats: room.openSeats,
			round: room.round,
			spectatorCount: room.spectatorCount,
			canJoin: !room.publicExhibition && room.status === 'waiting' && room.openSeats > 0,
			canWatch: room.spectatorsAllowed && (room.status !== 'waiting' || room.publicExhibition),
			joined: !room.publicExhibition && room.participants.has(viewerKey),
			publicLobby: room.publicLobby,
			publicExhibition: room.publicExhibition
		};
	}

	remove(roomId: string): void {
		this.rooms.delete(roomId);
	}

	clear(): void {
		this.rooms.clear();
	}
}
