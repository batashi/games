import http from 'node:http';
import { pathToFileURL } from 'node:url';
import express from 'express';
import cors from 'cors';
import { Server, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { GulfTraderRoom } from './GulfTraderRoom.ts';
import { OnlineRoomCatalog } from './catalog.ts';

export interface OnlineServerOptions {
	port?: number;
	publicExhibition?: boolean;
}

export async function startOnlineServer(options: OnlineServerOptions = {}) {
	const catalog = new OnlineRoomCatalog();
	GulfTraderRoom.catalog = catalog;
	const app = express();
	app.disable('x-powered-by');
	app.use(cors({ origin: true, credentials: false }));
	app.use((_, res, next) => {
		res.set('Cache-Control', 'no-store');
		next();
	});

	app.get('/api/online/health', (_, res) => res.json({ ok: true }));
	app.get('/api/online/rooms', (req, res) => {
		const viewerKey = typeof req.query.viewerKey === 'string' ? req.query.viewerKey : '';
		res.json({ rooms: catalog.list(viewerKey) });
	});
	app.get('/api/online/invite', (req, res) => {
		const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : '';
		const playerKey = typeof req.query.playerKey === 'string' ? req.query.playerKey : '';
		if (!catalog.isParticipant(roomId, playerKey)) {
			res.status(403).json({ error: 'Not a room participant.' });
			return;
		}
		res.json({ inviteCode: catalog.inviteCode(roomId) });
	});
	app.get('/api/online/resolve', (req, res) => {
		const code = typeof req.query.code === 'string' ? req.query.code.trim().toUpperCase() : '';
		if (!/^[A-Z2-9]{6}$/.test(code)) {
			res.status(400).json({ error: 'Invalid invitation code.' });
			return;
		}
		const room = catalog.resolveInvite(code);
		if (!room) {
			res.status(404).json({ error: 'Room not found.' });
			return;
		}
		res.json({ room, inviteCode: code });
	});

	const httpServer = http.createServer(app);
	const gameServer = new Server({
		transport: new WebSocketTransport({ server: httpServer }),
		greet: false
	});
	gameServer.define('gulf-trader', GulfTraderRoom);
	const port = options.port ?? Number(process.env.PORT ?? 2567);
	await gameServer.listen(port, '0.0.0.0');
	if (options.publicExhibition !== false) {
		await matchMaker.createRoom('gulf-trader', { publicExhibition: true });
	}
	const address = httpServer.address();
	const actualPort = address && typeof address === 'object' ? address.port : port;
	console.log(`Sahara Play online server listening on ${actualPort}`);
	return { gameServer, httpServer, catalog, port: actualPort };
}

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : '';
if (entry === import.meta.url) {
	const handle = await startOnlineServer();
	const shutdown = async () => {
		await handle.gameServer.gracefullyShutdown(false);
		process.exit(0);
	};
	process.on('SIGINT', () => void shutdown());
	process.on('SIGTERM', () => void shutdown());
}
