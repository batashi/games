import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { startOnlineServer } from './index.ts';
import { GulfTraderRoomState } from './GulfTraderRoom.ts';
import type { GulfTraderState } from '../src/lib/games/gulf-trader/GulfTraderLogic.ts';

let handle: Awaited<ReturnType<typeof startOnlineServer>>;
let client: Client;
let endpoint = '';
const rooms: Room<GulfTraderRoomState>[] = [];
const latestStates = new WeakMap<Room<GulfTraderRoomState>, GulfTraderState>();

function snapshot(room: Room<GulfTraderRoomState>): GulfTraderState {
	const state = latestStates.get(room);
	if (!state) throw new Error('No authoritative snapshot received yet.');
	return state;
}

async function waitForState(
	room: Room<GulfTraderRoomState>,
	predicate: (state: GulfTraderState) => boolean
): Promise<GulfTraderState> {
	return new Promise((resolve, reject) => {
		const timeout = setTimeout(() => reject(new Error('Timed out waiting for roomState')), 5000);
		const check = (state: GulfTraderState) => {
			latestStates.set(room, state);
			if (predicate(state)) {
				clearTimeout(timeout);
				resolve(state);
			}
		};
		room.onMessage('roomState', check);
		room.onMessage('joined', () => undefined);
		room.onMessage('gameEvent', () => undefined);
		const current = latestStates.get(room);
		if (current) check(current);
		room.send('getState');
	});
}

beforeAll(async () => {
	handle = await startOnlineServer({ port: 0, publicExhibition: false });
	endpoint = `http://localhost:${handle.port}`;
	client = new Client(endpoint);
}, 15000);

afterAll(async () => {
	await handle.gameServer.gracefullyShutdown(false);
	if (handle.httpServer.listening) await new Promise<void>((resolve) => handle.httpServer.close(() => resolve()));
}, 15000);

describe('Gulf Trader online rooms', () => {
	it('joins a guest and spectator, rejects unauthorized turns, and reconnects a player', async () => {
		const host = await client.create<GulfTraderRoomState>('gulf-trader', { playerKey: 'host-key' });
		rooms.push(host);
		await waitForState(host, (state) => state.phase === 'lobby');
		const inviteCode = handle.catalog.inviteCode(host.roomId);
		expect(inviteCode).toMatch(/^[A-Z2-9]{6}$/);
		expect(handle.catalog.matchesInvite(host.roomId, inviteCode)).toBe(true);

		const guest = await client.joinById<GulfTraderRoomState>(host.roomId, {
			playerKey: 'guest-key', inviteCode, role: 'player'
		});
		rooms.push(guest);
		await waitForState(host, (state) => state.lobbySeats[1].kind === 'human');
		const spectator = await client.joinById<GulfTraderRoomState>(host.roomId, {
			playerKey: 'spectator-key', inviteCode, role: 'spectator'
		});
		rooms.push(spectator);

		host.send('startMatch');
		await waitForState(guest, (state) => state.phase === 'awaitRoll');
		guest.send('rollDice'); // Guest is seat 1, but host seat 0 must roll first.
		await new Promise((resolve) => setTimeout(resolve, 250));
		expect(snapshot(host).players[0].position).toBe(0);

		host.send('rollDice');
		const afterRoll = await waitForState(spectator, (state) => state.players[0].position > 0);
		expect(afterRoll.currentSeat).toBe(0);
		const guestAfterRoll = await waitForState(guest, (state) => state.players[0].position > 0);
		expect(guestAfterRoll).toEqual(afterRoll);

		await guest.leave();
		await waitForState(host, (state) => state.players[1].connected === false);
		const reconnected = await client.joinById<GulfTraderRoomState>(host.roomId, {
			playerKey: 'guest-key', inviteCode, role: 'player'
		});
		rooms.push(reconnected);
		await waitForState(host, (state) => state.players[1].connected === true);
		expect(handle.catalog.list('outsider-key')).toHaveLength(0);
		expect(handle.catalog.list('host-key')[0].joined).toBe(true);
	}, 15000);

	it('lists public lobby rooms and joins them without an invitation code', async () => {
		const created = await matchMaker.createRoom('gulf-trader', {
			playerKey: 'public-host', publicLobby: true
		});
		const listed = handle.catalog.list('brand-new-device').find((room) => room.roomId === created.roomId);
		expect(listed?.publicLobby).toBe(true);
		expect(listed?.canJoin).toBe(true);
		const guest = await client.joinById<GulfTraderRoomState>(created.roomId, {
			playerKey: 'public-guest', role: 'player'
		});
		rooms.push(guest);
		await waitForState(guest, (state) => state.lobbySeats[1].kind === 'human');
		expect(snapshot(guest).lobbySeats[1]).toMatchObject({ kind: 'human', nickname: 'ضيف 1' });
	}, 15000);

	it('lists public exhibitions to new devices and allows read-only spectating', async () => {
		const created = await matchMaker.createRoom('gulf-trader', { publicExhibition: true });
		const listed = handle.catalog.list('new-device').filter((room) => room.publicExhibition);
		expect(listed).toHaveLength(1);
		expect(listed[0].roomId).toBe(created.roomId);
		expect(listed[0].canWatch).toBe(true);
		expect(listed[0].canJoin).toBe(false);
		const spectator = await client.joinById<GulfTraderRoomState>(created.roomId, {
			playerKey: 'public-viewer', role: 'spectator'
		});
		rooms.push(spectator);
		await waitForState(spectator, (state) => state.phase !== 'lobby');
		spectator.send('startMatch');
		spectator.send('rollDice');
		await new Promise((resolve) => setTimeout(resolve, 200));
		expect(snapshot(spectator).players.every((player) => player.isBot)).toBe(true);
	}, 15000);
});
