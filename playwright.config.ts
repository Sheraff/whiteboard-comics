import { defineConfig } from '@playwright/test'

const port = 4319

export default defineConfig({
	testDir: 'tests',
	fullyParallel: true,
	workers: 6,
	reporter: 'line',
	use: { channel: 'chrome', baseURL: `http://localhost:${port}`, viewport: { width: 1280, height: 800 } },
	webServer: { command: 'pnpm build && pnpm start', env: { PORT: String(port) }, port },
})
