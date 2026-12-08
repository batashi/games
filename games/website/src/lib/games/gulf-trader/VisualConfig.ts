/**
 * VisualConfig — single source of truth for the Gulf Trader look (GDD-10 §9.0, §13.2).
 * Flat, dark-mode, richup.io-inspired board. No visual values hard-coded elsewhere.
 */

export const GT_VISUAL = {
	palette: {
		backdrop: '#171A26',
		boardWell: '#1F2433',
		tileDefault: '#2A3044',
		tileText: '#F8FAFC',
		tileMuted: '#9AA3B8',
		// Standard eight-color ladder: two property families per side.
		pearl: '#9A6B4F',
		harbor: '#38BDF8',
		oasis: '#EC4899',
		caravan: '#FB923C',
		frankincense: '#EF4444',
		incense: '#FACC15',
		fort: '#22C55E',
		sea: '#1E40AF',
		// Fixed corners, card tiles, and board fees.
		port: '#EF4444',
		card: '#A78BFA',
		jail: '#64748B',
		goToJail: '#2563EB',
		oasisRest: '#22C55E',
		fee: '#F87171',
		// UI accents
		gold: '#FFD166',
		danger: '#EF4444',
		panel: '#222839'
	},
	players: ['#F472B6', '#60A5FA', '#4ADE80', '#FBBF24'] as const, // by seat
	tokens: {
		camel: '🐪',
		dhow: '⛵',
		falcon: '🦅',
		palm: '🌴'
	} as const,
	timings: {
		botActionMs: 900, // delay between automated bot actions
		diceRollMs: 700, // tumble before revealing the actual roll
		diceFaceMs: 80, // cycling face interval while tumbling
		diceSettleMs: 220, // final springy bounce
		tokenHopMs: 120, // per-space token hop
		popMs: 180 // card/popup spring
	},
	upgradeIcons: ['', '🏠', '🏪', '🏰'] as const // tier 1..3: house, branch, souq
} as const;

export type GulfTraderVisual = typeof GT_VISUAL;
