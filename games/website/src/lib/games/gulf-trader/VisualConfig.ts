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
		// Property family colors (flat fills)
		pearl: '#2DD4BF',
		oasis: '#4ADE80',
		frankincense: '#FBBF24',
		fort: '#60A5FA',
		// Special tiles
		port: '#F472B6',
		card: '#A78BFA',
		sandstorm: '#FB923C',
		oasisRest: '#34D399',
		auction: '#F87171',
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
		tokenHopMs: 200, // per-space token hop
		popMs: 180 // card/popup spring
	},
	upgradeIcons: ['', '🏕️', '🏪', '🏰'] as const // tier 1..3: stall, shop, souq
} as const;

export type GulfTraderVisual = typeof GT_VISUAL;
