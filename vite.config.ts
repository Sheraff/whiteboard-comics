import solid from '@solidjs/vite-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig({
	plugins: [solid({ ssr: true, start: { middleware: './src/middleware.ts', nodeServer: true } })],
	build: { target: 'esnext' },
	test: { environment: 'node', include: ['{src,scripts}/**/*.test.ts'] },
})
