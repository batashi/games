import {
	GulfTraderLogic,
	type GulfTraderState,
	type GulfTraderEvent,
	type LobbyConfig,
	type SeatState
} from './GulfTraderLogic';
import { GulfTraderAudio } from './GulfTraderAudio';
import { GT_VISUAL } from './VisualConfig';

export interface GulfTraderGameOptions {
	config?: Partial<LobbyConfig>;
	onEvent?: (event: GulfTraderEvent) => void;
}

const DEFAULT_CONFIG: LobbyConfig = {
	mode: 'quick',
	rounds: 12,
	startingMoney: 600,
	caravanProfit: 200,
	seats: [
		{ kind: 'human', nickname: 'أنت', token: 'camel' },
		{ kind: 'bot', personality: 'salem' },
		{ kind: 'open' },
		{ kind: 'open' }
	]
};

/**
 * GulfTraderGame — logic + audio + bot driver. The Svelte component talks
 * only to this wrapper; the logic stays UI-free.
 */
export class GulfTraderGame {
	private logic: GulfTraderLogic;
	private audio: GulfTraderAudio;
	private muted = false;
	private botTimer: ReturnType<typeof setTimeout> | null = null;
	private disposed = false;

	constructor(
		private onChange: (state: GulfTraderState) => void,
		options: GulfTraderGameOptions = {}
	) {
		this.audio = new GulfTraderAudio();
		const config: LobbyConfig = {
			...DEFAULT_CONFIG,
			...options.config,
			seats: options.config?.seats ?? DEFAULT_CONFIG.seats
		};
		this.logic = new GulfTraderLogic(
			config,
			(state) => {
				this.onChange(state);
				this.scheduleBots();
			},
			{
				onEvent: (e) => {
					this.handleEventAudio(e);
					options.onEvent?.(e);
				}
			}
		);
	}

	// ------------------------------------------------------------------ lobby

	cycleSeat(index: number): void {
		this.logic.cycleSeat(index);
	}

	setSeat(index: number, seat: SeatState): void {
		this.logic.setSeat(index, seat);
	}

	setMode(mode: 'quick' | 'classic'): void {
		this.logic.setMode(mode);
	}

	startMatch(): boolean {
		const ok = this.logic.startMatch();
		if (ok) this.audio.playMusic();
		return ok;
	}

	backToLobby(): void {
		this.logic.backToLobby();
		this.audio.stopMusic();
	}

	// ------------------------------------------------------------------- turn

	rollDice(): void {
		this.logic.rollDice();
	}

	purchaseProperty(): void {
		this.logic.purchaseProperty();
	}

	skipPurchase(): void {
		this.logic.skipPurchase();
	}

	upgradeProperty(propId: string): void {
		this.logic.upgradeProperty(propId);
	}

	endTurn(): void {
		this.logic.endTurn();
	}

	placeBid(amount: number): void {
		this.logic.placeBid(amount);
	}

	passBid(): void {
		this.logic.passBid();
	}

	// ------------------------------------------------------------------- misc

	setMuted(muted: boolean): void {
		this.muted = muted;
		this.audio.setMuted(muted);
	}

	isMuted(): boolean {
		return this.muted;
	}

	dispose(): void {
		this.disposed = true;
		if (this.botTimer) {
			clearTimeout(this.botTimer);
			this.botTimer = null;
		}
		this.logic.dispose();
		this.audio.dispose();
	}

	// ----------------------------------------------------------------- private

	/** Drive bot turns one action at a time so kids can follow the board. */
	private scheduleBots(): void {
		if (this.disposed || this.botTimer) return;
		this.botTimer = setTimeout(() => {
			this.botTimer = null;
			if (this.disposed) return;
			if (this.logic.botAct()) {
				this.scheduleBots();
			}
		}, GT_VISUAL.timings.botActionMs);
	}

	private handleEventAudio(e: GulfTraderEvent): void {
		switch (e.type) {
			case 'roll':
				this.audio.playSfx('dice');
				break;
			case 'move':
				this.audio.playSfx('step');
				break;
			case 'purchased':
				this.audio.playSfx('purchase');
				break;
			case 'feePaid':
			case 'boardFee':
				this.audio.playSfx('fee');
				break;
			case 'upgrade':
				this.audio.playSfx('upgrade');
				break;
			case 'card':
				this.audio.playSfx('card');
				break;
			case 'goToJail':
				this.audio.playSfx('gavel');
				break;
			case 'auctionStart':
			case 'auctionWon':
				this.audio.playSfx('gavel');
				break;
			case 'gameOver': {
				const state = this.logic.getState();
				const humanWon = e.winners.some((seat) => {
					const p = state.players.find((pl) => pl.seat === seat);
					return p && !p.isBot;
				});
				this.audio.playSfx(humanWon ? 'win' : 'lose');
				this.audio.stopMusic();
				break;
			}
		}
	}
}
