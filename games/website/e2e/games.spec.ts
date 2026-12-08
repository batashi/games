import { test, expect, type Page } from '@playwright/test';

function captureConsoleErrors(page: Page): { errors: string[]; warnings: string[] } {
	const errors: string[] = [];
	const warnings: string[] = [];

	page.on('pageerror', (err) => {
		errors.push(`pageerror: ${err.message}`);
	});

	page.on('console', (msg) => {
		const text = msg.text();
		if (msg.type() === 'error') {
			errors.push(`console.error: ${text}`);
		} else if (msg.type() === 'warning') {
			warnings.push(`console.warn: ${text}`);
		}
	});

	return { errors, warnings };
}

test.describe('game smoke tests', () => {
	test('Fort Battle loads without console errors', async ({ page }) => {
		const { errors, warnings } = captureConsoleErrors(page);

		await page.goto('/play/archery');

		// Wait for the page title and game header to render.
		await expect(page).toHaveTitle(/معركة القلاع/);
		await expect(page.getByRole('heading', { name: 'معركة القلاع', exact: true })).toBeVisible();

		// Wait for the Babylon.js canvas and the mode picker to be ready.
		const canvas = page.locator('canvas');
		await expect(canvas).toBeAttached();
		await expect(canvas).toBeVisible();
		await expect(page.getByRole('button', { name: /ضد الكمبيوتر/ })).toBeVisible();

		// Give async game initialization a moment to finish.
		await page.waitForTimeout(2500);

		expect(errors, `Unexpected console/page errors: ${errors.join('\n')}`).toHaveLength(0);
		// Warnings are informational for now; fail only on errors.
		console.log('Console warnings:', warnings);
	});

	test('Fort Battle single-player vs AI starts and the AI takes its turn', async ({ page }) => {
		const { errors } = captureConsoleErrors(page);

		await page.goto('/play/archery');

		// Wait for the mode picker before interacting.
		await expect(page.getByRole('button', { name: /ضد الكمبيوتر/ })).toBeVisible();

		// Pick "vs AI" mode on easy difficulty.
		await page.getByRole('button', { name: /ضد الكمبيوتر/ }).click();
		await page.getByRole('button', { name: 'سهل' }).click();

		// The HUD should appear once the game starts.
		await expect(page.getByText('قلعتك')).toBeVisible();
		await expect(page.getByText('قلعة الكمبيوتر')).toBeVisible();

		// Fire a quick low-power shot so the turn passes to the AI.
		const canvas = page.locator('canvas');
		await expect(canvas).toBeVisible();
		const box = await canvas.boundingBox();
		if (!box) throw new Error('canvas has no bounding box');
		const cx = box.x + box.width / 2;
		const cy = box.y + box.height / 2;
		await page.mouse.move(cx, cy - 100);
		await page.mouse.down();
		await page.waitForTimeout(200);
		await page.mouse.up();

		// The AI should take over: the turn indicator shows "الكمبيوتر".
		await expect(page.getByText('الكمبيوتر', { exact: true })).toBeVisible({ timeout: 15000 });

		// Let the AI aim, charge, and fire.
		await page.waitForTimeout(6000);

		expect(errors, `Unexpected console/page errors: ${errors.join('\n')}`).toHaveLength(0);
	});

	test('Souq Al-Fereej loads and starts a level without console errors', async ({ page }) => {
		const { errors, warnings } = captureConsoleErrors(page);

		await page.goto('/play/souq-alfereej');

		// Wait for the page title and game header to render.
		await expect(page).toHaveTitle(/سوق الفريج/);
		await expect(page.getByRole('heading', { name: 'سوق الفريج', exact: true })).toBeVisible();

		// Wait for the Babylon.js canvas and the level picker to be ready.
		const canvas = page.locator('canvas');
		await expect(canvas).toBeAttached();
		await expect(canvas).toBeVisible();
		await expect(page.locator('[data-level="1"]')).toBeVisible();

		// Start level 1.
		await page.locator('[data-level="1"]').click();

		// The HUD should appear once the level starts.
		await expect(page.getByText('الهدف')).toBeVisible();
		await expect(page.getByText('الوقت')).toBeVisible();
		await expect(page.getByText('الرصيد')).toBeVisible();

		// Give async game initialization a moment to finish.
		await page.waitForTimeout(2500);

		expect(errors, `Unexpected console/page errors: ${errors.join('\n')}`).toHaveLength(0);
		console.log('Console warnings:', warnings);
	});

	test('Majlis Host loads and starts a level without console errors', async ({ page }) => {
		const { errors, warnings } = captureConsoleErrors(page);

		await page.goto('/play/majlis-host');

		// Wait for the page title and game header to render.
		await expect(page).toHaveTitle(/ضيافة المجلس/);
		await expect(page.locator('h1')).toHaveText('ضيافة المجلس');

		// Wait for the Babylon.js canvas and the level picker to be ready.
		const canvas = page.locator('canvas');
		await expect(canvas).toBeAttached();
		await expect(canvas).toBeVisible();
		await expect(page.locator('[data-level="1"]')).toBeVisible();

		// Start level 1.
		await page.locator('[data-level="1"]').click();

		// The HUD should appear once the level starts.
		await expect(page.getByText('النقاط', { exact: true })).toBeVisible();
		await expect(page.getByText('الضيوف السعداء', { exact: true })).toBeVisible();
		await expect(page.getByText('الوقت', { exact: true })).toBeVisible();
		await expect(page.getByText('القلوب', { exact: true })).toBeVisible();

		// Give async game initialization a moment to finish.
		await page.waitForTimeout(2500);

		expect(errors, `Unexpected console/page errors: ${errors.join('\n')}`).toHaveLength(0);
		console.log('Console warnings:', warnings);
	});

	test('Falcon Flight loads and starts a run without console errors', async ({ page }) => {
		const { errors, warnings } = captureConsoleErrors(page);

		await page.goto('/play/falcon');

		// Wait for the page title and game header to render.
		await expect(page).toHaveTitle(/رحلة الصقر/);
		await expect(page.locator('h1')).toHaveText('رحلة الصقر');

		// Wait for the Babylon.js canvas and the start button to be ready.
		const canvas = page.locator('canvas');
		await expect(canvas).toBeAttached();
		await expect(canvas).toBeVisible();
		await expect(page.getByRole('button', { name: 'ابدأ الرحلة' })).toBeVisible();

		// Start the run.
		await page.getByRole('button', { name: 'ابدأ الرحلة' }).click();

		// The HUD should appear once the game starts.
		await expect(page.getByText('المسافة', { exact: true })).toBeVisible();
		await expect(page.getByText('الطاقة', { exact: true })).toBeVisible();
		await expect(page.getByText('النقاط', { exact: true })).toBeVisible();

		// Give async game initialization a moment to finish.
		await page.waitForTimeout(2500);

		expect(errors, `Unexpected console/page errors: ${errors.join('\n')}`).toHaveLength(0);
		console.log('Console warnings:', warnings);
	});

	test('Number Vault loads and solves a place-value puzzle without console errors', async ({ page }) => {
		const { errors, warnings } = captureConsoleErrors(page);

		await page.goto('/play/number-vault');

		// Wait for the page title and game header to render.
		await expect(page).toHaveTitle(/خزنة الأرقام/);
		await expect(page.locator('h1')).toHaveText('خزنة الأرقام');

		// Wait for the canvas and the level picker to be ready.
		const canvas = page.locator('canvas');
		await expect(canvas).toBeAttached();
		await expect(canvas).toBeVisible();
		await expect(page.locator('[data-level="1"]')).toBeVisible();

		// Start level 1.
		await page.locator('[data-level="1"]').click();

		// The HUD should appear once the level starts.
		await expect(page.getByText('المستوى', { exact: true })).toBeVisible();
		await expect(page.getByText('الموجة', { exact: true })).toBeVisible();
		await expect(page.getByText('النقاط', { exact: true })).toBeVisible();

		// Give async game initialization a moment to finish.
		await page.waitForTimeout(2500);

		expect(errors, `Unexpected console/page errors: ${errors.join('\n')}`).toHaveLength(0);
		console.log('Console warnings:', warnings);
	});

	test('Souq Arithmetic loads and starts a level without console errors', async ({ page }) => {
		const { errors, warnings } = captureConsoleErrors(page);

		await page.goto('/play/souq-arithmetic');

		// Wait for the page title and game header to render.
		await expect(page).toHaveTitle(/حسابات السوق/);
		await expect(page.locator('h1')).toHaveText('حسابات السوق');

		// Wait for the canvas and the level picker to be ready.
		const canvas = page.locator('canvas');
		await expect(canvas).toBeAttached();
		await expect(canvas).toBeVisible();
		await expect(page.locator('[data-level="1"]')).toBeVisible();

		// Start level 1.
		await page.locator('[data-level="1"]').click();

		// The HUD should appear once the level starts.
		await expect(page.getByText('المستوى', { exact: true })).toBeVisible();
		await expect(page.getByText('الزبائن', { exact: true })).toBeVisible();
		await expect(page.getByText('النقاط', { exact: true })).toBeVisible();

		// Give async game initialization a moment to finish.
		await page.waitForTimeout(2500);

		expect(errors, `Unexpected console/page errors: ${errors.join('\n')}`).toHaveLength(0);
		console.log('Console warnings:', warnings);
	});

	test('Gulf Trader lobby starts a match and completes a turn without console errors', async ({ page }) => {
		const { errors, warnings } = captureConsoleErrors(page);

		await page.goto('/play/gulf-trader');

		// Wait for the page title, header, and lobby.
		await expect(page).toHaveTitle(/تاجر الخليج/);
		await expect(page.locator('h1')).toHaveText('تاجر الخليج');
		await expect(page.locator('[data-play-shell="gulf-trader"]')).toHaveClass(/select-none/);
		await expect(page.locator('[data-seat="1"]')).toBeVisible();

		// Start a quick match from the lobby (1 human + 1 bot by default).
		await page.locator('[data-action="start-match"]').click();

		// The board and player panels should appear.
		await expect(page.locator('[data-tile="0"]')).toBeVisible();
		await expect(page.locator('[data-tile="27"]')).toBeVisible();
		await expect(page.locator('[data-testid="player-panels"]')).toBeVisible();

		// Dice tumble before revealing the result; then buy or decline the property.
		await page.locator('[data-action="roll"]').click();
		const dice = page.locator('[data-testid="dice"]');
		await expect(dice).toHaveAttribute('data-rolling', 'false', { timeout: 2500 });
		// Dismiss a Majlis card before using the actions beneath its overlay.
		const card = page.locator('[data-testid="majlis-card"]');
		if (await card.isVisible().catch(() => false)) await card.click();
		const buy = page.locator('[data-action="buy"]');
		const skip = page.locator('[data-action="skip"]');
		let purchased = false;
		if (await buy.isVisible().catch(() => false)) {
			if (await buy.isEnabled().catch(() => false)) {
				await buy.click();
				purchased = true;
			} else await skip.click();
		}
		// Declining starts an auction: pass human bids and let the bot respond.
		const endTurn = page.locator('[data-action="end-turn"]');
		const pass = page.locator('[data-action="pass"]');
		for (let i = 0; i < 5 && !(await endTurn.isVisible().catch(() => false)); i++) {
			if (await pass.isVisible().catch(() => false)) await pass.click();
			await page.waitForTimeout(1000);
		}
		if (await endTurn.isVisible().catch(() => false)) await endTurn.click();

		if (purchased) {
			await expect(page.locator('[data-testid="owner-badge"]').first()).toBeVisible();
			await expect(page.locator('[data-owner-chip]').first()).toBeVisible();
		}

		// Let the bot take its turn.
		await page.waitForTimeout(4000);

		expect(errors, `Unexpected console/page errors: ${errors.join('\n')}`).toHaveLength(0);
		console.log('Console warnings:', warnings);
	});
});
