import type { GameMode } from './GulfTraderLogic.ts';

export interface OnlineRoomSummary {
	roomId: string;
	gameId: 'gulf-trader';
	mode: GameMode;
	status: 'waiting' | 'playing' | 'finished';
	openSeats: number;
	round: number;
	spectatorCount: number;
	canJoin: boolean;
	canWatch: boolean;
	joined: boolean;
	publicLobby: boolean;
	publicExhibition: boolean;
}

export type OnlineRole = 'player' | 'spectator';
