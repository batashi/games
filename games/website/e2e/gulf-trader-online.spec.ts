import { expect, test, type Page } from '@playwright/test';

function captureErrors(page: Page, errors: string[]): void {
	page.on('pageerror', (error) => {
		errors.push(error.message);
		console.log('PAGE_ERROR', error.message);
	});
	page.on('response', (response) => {
		if (response.status() >= 400) console.log('HTTP_ERROR', response.status(), response.url());
	});
	page.on('console', (message) => {
		if (message.type() === 'error') {
			errors.push(message.text());
			console.log('CONSOLE_ERROR', message.text());
		}
	});
}

async function openOnlineLobby(page: Page): Promise<void> {
	await page.goto('/play/gulf-trader');
	await page.locator('[data-lobby="online"]').click();
	await expect(page.locator('[data-testid="online-lobby"]')).toBeVisible();
}

test('Gulf Trader host, guest, and spectator share an authoritative room', async ({ browser }) => {
	test.setTimeout(60000);
	const host = await browser.newPage();
	const guest = await browser.newPage();
	const spectator = await browser.newPage();
	const errors: string[] = [];
	for (const page of [host, guest, spectator]) captureErrors(page, errors);

	await openOnlineLobby(host);
	await host.locator('[data-online="create"]').click();
	await expect(host.locator('[data-testid="invite-code"]')).toHaveText(/^[A-Z2-9]{6}$/);
	const inviteCode = (await host.locator('[data-testid="invite-code"]').textContent())?.trim() ?? '';
	expect(inviteCode).toMatch(/^[A-Z2-9]{6}$/);
	await expect(host.locator('[data-action="start-match"]')).toBeDisabled();

	await openOnlineLobby(guest);
	await guest.locator('[data-online="invite-code"]').fill(inviteCode);
	await guest.locator('[data-online="join-code"]').click();
	await expect(guest.locator('[data-testid="invite-code"]')).toHaveText(inviteCode);
	await expect(guest.locator('[data-action="start-match"]')).toBeDisabled();
	await expect(host.locator('[data-seat="1"]')).toContainText('ضيف 1');

	await host.locator('[data-action="start-match"]').click();
	await expect(host.locator('[data-tile="27"]')).toBeVisible();
	await expect(guest.locator('[data-tile="27"]')).toBeVisible();
	await expect(guest.locator('[data-testid="player-panels"]')).toContainText('المضيف');

	await openOnlineLobby(spectator);
	await spectator.locator('[data-online="invite-code"]').fill(inviteCode);
	await spectator.locator('[data-online="watch-code"]').click();
	await expect(spectator.locator('[data-testid="spectator-mode"]')).toBeVisible();
	await expect(spectator.locator('[data-tile="27"]')).toBeVisible();
	await expect(spectator.locator('[data-testid="player-panels"]')).toContainText('ضيف 1');

	await host.locator('[data-action="roll"]').click();
	await expect(host.locator('[data-testid="dice"]')).toHaveAttribute('data-rolling', 'false');
	await expect(guest.locator('[data-testid="dice"]')).toHaveAttribute('data-rolling', 'false');
	await expect(spectator.locator('[data-testid="dice"]')).toHaveAttribute('data-rolling', 'false');

	expect(errors).toEqual([]);
});

test('Gulf Trader public room is discoverable and joins without an invite code', async ({ browser }) => {
	test.setTimeout(60000);
	const host = await browser.newPage();
	const guest = await browser.newPage();
	const errors: string[] = [];
	for (const page of [host, guest]) captureErrors(page, errors);

	await openOnlineLobby(host);
	await host.locator('[data-online="create-public"]').click();
	await expect(host.locator('[data-testid="invite-code"]')).toHaveText(/^[A-Z2-9]{6}$/);

	await openOnlineLobby(guest);
	const publicRoom = guest.locator('[data-room-id]').filter({ hasText: '🌍 عامة' }).first();
	await expect(publicRoom).toBeVisible();
	await publicRoom.locator('[data-online="open-room"]').click();
	await expect(guest.locator('[data-testid="invite-code"]')).toHaveText(/^[A-Z2-9]{6}$/);
	await expect(host.locator('[data-seat="1"]')).toContainText('ضيف 1');
	await expect(guest.locator('[data-action="start-match"]')).toBeDisabled();
	expect(errors).toEqual([]);
});
