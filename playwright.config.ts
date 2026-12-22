import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

/** Empty at first. The site runs without the maker of animations, or it would make them all. */
export const ANIMATIONS = process.env.TEST_ANIMATIONS ??= join(import.meta.dirname, `test-results/animations-${Date.now()}`)

const port = 4319

export default defineConfig({
	testDir: 'tests',
	fullyParallel: true,
	workers: 6,
	reporter: 'line',
	use: { channel: 'chrome', baseURL: `http://localhost:${port}`, viewport: { width: 1280, height: 800 } },
	webServer: { command: 'pnpm build && node dist/server/node.js', env: { PORT: String(port), ANIMATIONS }, port },
})
