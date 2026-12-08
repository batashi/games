import { describe, expect, it } from 'vitest';
import { BOARD, PROPERTY_BY_ID, type Family } from './GulfTraderLogic';
import { GT_VISUAL } from './VisualConfig';

describe('GulfTrader VisualConfig', () => {
	it('uses the standard two-color sequence on every board side', () => {
		const corners = [[0, 7], [7, 14], [14, 21], [21, 28]];
		const expected = [
			['#9A6B4F', '#38BDF8'], // brown, light blue
			['#EC4899', '#FB923C'], // pink, orange
			['#EF4444', '#FACC15'], // red, yellow
			['#22C55E', '#1E40AF'] // green, dark blue
		];

		for (const [side, [start, end]] of corners.entries()) {
			const colors = [
				...new Set(
					BOARD.slice(start + 1, end)
						.filter((space) => space.kind === 'property')
						.map((space) => PROPERTY_BY_ID[space.propertyId!].family)
						.map((family) => GT_VISUAL.palette[family as Family])
				)
			];
			expect(colors).toEqual(expected[side]);
		}
	});
});
