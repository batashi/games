/**
 * GulfTraderAudio — procedural Web Audio for Gulf Trader / تاجر الخليج (GDD-10 §10).
 * No external assets. Calm majlis oud loop + board-game SFX.
 */

export type GulfTraderSfx =
	| 'dice'
	| 'step'
	| 'purchase'
	| 'fee'
	| 'upgrade'
	| 'card'
	| 'sandstorm'
	| 'gavel'
	| 'win'
	| 'lose';

export class GulfTraderAudio {
	private ctx: AudioContext | null = null;
	private muted = false;
	private musicTimer: ReturnType<typeof setInterval> | null = null;
	private musicPlaying = false;

	setMuted(muted: boolean): void {
		this.muted = muted;
		if (muted) {
			this.pauseMusic();
		} else if (this.musicPlaying) {
			this.playMusic();
		}
	}

	getMuted(): boolean {
		return this.muted;
	}

	private ensureCtx(): AudioContext | null {
		if (this.muted) return null;
		return this.getCtx();
	}

	private getCtx(): AudioContext {
		if (!this.ctx) {
			this.ctx = new (
				window.AudioContext ||
				(window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
			)();
		}
		if (this.ctx.state === 'suspended') {
			void this.ctx.resume();
		}
		return this.ctx;
	}

	playMusic(): void {
		this.musicPlaying = true;
		if (this.muted || this.musicTimer) return;

		const ctx = this.ensureCtx();
		if (!ctx) return;

		this.playMusicBar(ctx);
		this.musicTimer = setInterval(() => {
			if (this.muted) return;
			this.playMusicBar(this.getCtx());
		}, 4000);
	}

	stopMusic(): void {
		this.musicPlaying = false;
		this.pauseMusic();
	}

	private pauseMusic(): void {
		if (this.musicTimer) {
			clearInterval(this.musicTimer);
			this.musicTimer = null;
		}
	}

	/** Calm majlis loop: warm drone + slow oud-style plucks (GDD §10). */
	private playMusicBar(ctx: AudioContext): void {
		const now = ctx.currentTime;
		const bar = 3.8;

		const drone = ctx.createOscillator();
		drone.type = 'sine';
		drone.frequency.setValueAtTime(65.41, now); // C2
		const droneGain = ctx.createGain();
		droneGain.gain.setValueAtTime(0.035, now);
		droneGain.gain.exponentialRampToValueAtTime(0.001, now + bar);
		drone.connect(droneGain);
		droneGain.connect(ctx.destination);
		drone.start(now);
		drone.stop(now + bar);

		// Hijaz-flavored pluck phrase.
		const notes = [196, 207.65, 261.63, 293.66, 392];
		const pluckTimes = [0, 1.1, 1.9, 2.8];
		pluckTimes.forEach((t, i) => {
			const freq = notes[(i * 3) % notes.length];
			const osc = ctx.createOscillator();
			osc.type = 'triangle';
			osc.frequency.setValueAtTime(freq, now + t);
			const gain = ctx.createGain();
			gain.gain.setValueAtTime(0.0001, now + t);
			gain.gain.exponentialRampToValueAtTime(0.04, now + t + 0.02);
			gain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.7);
			osc.connect(gain);
			gain.connect(ctx.destination);
			osc.start(now + t);
			osc.stop(now + t + 0.75);
		});
	}

	playSfx(type: GulfTraderSfx): void {
		const ctx = this.ensureCtx();
		if (!ctx) return;
		const now = ctx.currentTime;

		switch (type) {
			case 'dice': {
				// Two wooden clicks + rattle.
				[0, 0.07, 0.16].forEach((t, i) => {
					const osc = ctx.createOscillator();
					osc.type = 'square';
					osc.frequency.setValueAtTime(320 - i * 60, now + t);
					const gain = ctx.createGain();
					gain.gain.setValueAtTime(0.05, now + t);
					gain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.06);
					osc.connect(gain);
					gain.connect(ctx.destination);
					osc.start(now + t);
					osc.stop(now + t + 0.07);
				});
				break;
			}
			case 'step': {
				// Soft camel-foot thud.
				const osc = ctx.createOscillator();
				osc.type = 'sine';
				osc.frequency.setValueAtTime(120, now);
				osc.frequency.exponentialRampToValueAtTime(70, now + 0.09);
				const gain = ctx.createGain();
				gain.gain.setValueAtTime(0.08, now);
				gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
				osc.connect(gain);
				gain.connect(ctx.destination);
				osc.start(now);
				osc.stop(now + 0.11);
				break;
			}
			case 'purchase': {
				// Coin pour: descending bright clinks.
				[880, 1174.66, 1567.98].forEach((freq, i) => {
					const t = i * 0.07;
					const osc = ctx.createOscillator();
					osc.type = 'triangle';
					osc.frequency.setValueAtTime(freq, now + t);
					const gain = ctx.createGain();
					gain.gain.setValueAtTime(0.06, now + t);
					gain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.15);
					osc.connect(gain);
					gain.connect(ctx.destination);
					osc.start(now + t);
					osc.stop(now + t + 0.16);
				});
				break;
			}
			case 'fee': {
				// Coin clinks + rising oud pluck.
				const osc = ctx.createOscillator();
				osc.type = 'triangle';
				osc.frequency.setValueAtTime(293.66, now);
				osc.frequency.exponentialRampToValueAtTime(392, now + 0.18);
				const gain = ctx.createGain();
				gain.gain.setValueAtTime(0.07, now);
				gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
				osc.connect(gain);
				gain.connect(ctx.destination);
				osc.start(now);
				osc.stop(now + 0.26);
				break;
			}
			case 'upgrade': {
				// Sand puff + hammer taps.
				[0, 0.12].forEach((t) => {
					const osc = ctx.createOscillator();
					osc.type = 'square';
					osc.frequency.setValueAtTime(180, now + t);
					const gain = ctx.createGain();
					gain.gain.setValueAtTime(0.06, now + t);
					gain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.05);
					osc.connect(gain);
					gain.connect(ctx.destination);
					osc.start(now + t);
					osc.stop(now + t + 0.06);
				});
				const chime = ctx.createOscillator();
				chime.type = 'sine';
				chime.frequency.setValueAtTime(987.77, now + 0.24);
				const chimeGain = ctx.createGain();
				chimeGain.gain.setValueAtTime(0.05, now + 0.24);
				chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
				chime.connect(chimeGain);
				chimeGain.connect(ctx.destination);
				chime.start(now + 0.24);
				chime.stop(now + 0.5);
				break;
			}
			case 'card': {
				// Paper slide + chime.
				const osc = ctx.createOscillator();
				osc.type = 'sine';
				osc.frequency.setValueAtTime(659.25, now);
				osc.frequency.linearRampToValueAtTime(987.77, now + 0.12);
				const gain = ctx.createGain();
				gain.gain.setValueAtTime(0.05, now);
				gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
				osc.connect(gain);
				gain.connect(ctx.destination);
				osc.start(now);
				osc.stop(now + 0.3);
				break;
			}
			case 'sandstorm': {
				// Filtered noise whoosh.
				const size = Math.floor(ctx.sampleRate * 0.5);
				const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
				const data = buffer.getChannelData(0);
				for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
				const src = ctx.createBufferSource();
				src.buffer = buffer;
				const filter = ctx.createBiquadFilter();
				filter.type = 'bandpass';
				filter.frequency.setValueAtTime(400, now);
				filter.frequency.exponentialRampToValueAtTime(900, now + 0.4);
				const gain = ctx.createGain();
				gain.gain.setValueAtTime(0.0001, now);
				gain.gain.exponentialRampToValueAtTime(0.06, now + 0.1);
				gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
				src.connect(filter);
				filter.connect(gain);
				gain.connect(ctx.destination);
				src.start(now);
				src.stop(now + 0.5);
				break;
			}
			case 'gavel': {
				// Auction gavel: single wood knock.
				const osc = ctx.createOscillator();
				osc.type = 'square';
				osc.frequency.setValueAtTime(220, now);
				const gain = ctx.createGain();
				gain.gain.setValueAtTime(0.09, now);
				gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
				osc.connect(gain);
				gain.connect(ctx.destination);
				osc.start(now);
				osc.stop(now + 0.13);
				break;
			}
			case 'win': {
				// Short oud fanfare.
				[293.66, 392, 440, 587.33].forEach((freq, i) => {
					const t = i * 0.12;
					const osc = ctx.createOscillator();
					osc.type = 'triangle';
					osc.frequency.setValueAtTime(freq, now + t);
					const gain = ctx.createGain();
					gain.gain.setValueAtTime(0.07, now + t);
					gain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.3);
					osc.connect(gain);
					gain.connect(ctx.destination);
					osc.start(now + t);
					osc.stop(now + t + 0.32);
				});
				break;
			}
			case 'lose': {
				// Gentle descending phrase — sympathetic, never mocking.
				[392, 329.63, 293.66].forEach((freq, i) => {
					const t = i * 0.16;
					const osc = ctx.createOscillator();
					osc.type = 'sine';
					osc.frequency.setValueAtTime(freq, now + t);
					const gain = ctx.createGain();
					gain.gain.setValueAtTime(0.06, now + t);
					gain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.35);
					osc.connect(gain);
					gain.connect(ctx.destination);
					osc.start(now + t);
					osc.stop(now + t + 0.36);
				});
				break;
			}
		}
	}

	dispose(): void {
		this.stopMusic();
		if (this.ctx) {
			void this.ctx.close();
			this.ctx = null;
		}
	}
}
