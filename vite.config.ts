import solid from '@solidjs/vite-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ command }) => ({
	plugins: [solid({ ssr: true, start: { middleware: './src/middleware.ts', nodeServer: true } })],
	build: {
		target: 'esnext',
		assetsInlineLimit: 0,
		// Drawings are named after equations, which make poor file names.
		rolldownOptions: { output: { assetFileNames: 'assets/[hash][extname]' } },
	},
	// The built server carries its packages, so it runs with nothing but Node.
	ssr: { noExternal: command === 'build' ? true : undefined },
	test: { environment: 'node', include: ['{src,scripts}/**/*.test.ts'] },
}))
