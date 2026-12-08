import { defineConfig, devices } from '@playwright/test';

/**
 * E2E smoke tests for Sahara Play / صحراء بلاي.
 * Runs against the production static build so we catch build-time and runtime
 * regressions that unit tests cannot.
 */
export default defineConfig({
	testDir: './e2e',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	workers: process.env.CI ? 1 : undefined,
	reporter: 'list',
	use: {
		baseURL: 'http://localhost:4173',
		trace: 'on-first-retry'
	},
	projects: [
		{
			name: 'chromium',
			use: { ...devices['Desktop Chrome'] }
		}
	],
	webServer: [
		{
			command: 'npm run server',
			url: 'http://localhost:2567/api/online/health',
			reuseExistingServer: !process.env.CI,
			timeout: 120 * 1000
		},
		{
			command: 'VITE_MULTIPLAYER_URL=http://localhost:2567 npm run build && npm run preview',
			url: 'http://localhost:4173',
			reuseExistingServer: !process.env.CI,
			timeout: 120 * 1000
		}
	]
});
