// Makes the pictures that chat apps and social sites show next to a link. Part of pnpm build.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderAsync } from '@resvg/resvg-js'
import { drawings, readList } from './list.ts'

const [WIDTH, HEIGHT, MARGIN_X, MARGIN_Y] = [1200, 630, 60, 45]
const folder = join(import.meta.dirname, '../dist/client/share')
mkdirSync(folder, { recursive: true })

const queue = ['about', ...readList().map(({ name }) => name)]
const total = queue.length
await Promise.all(Array.from({ length: 4 }, async () => {
	for (let name = queue.pop(); name; name = queue.pop()) {
		const drawing = readFileSync(join(drawings, `ready/${name}.svg`), 'utf8')
			.replace(/<g class="text"[\s\S]*?<\/g>/, '')
			.replace(/<path class="eraser"[^>]*>/, '')
			.replace(/ width="[^"]*" height="[^"]*"/, ` x="${MARGIN_X}" y="${MARGIN_Y}" width="${WIDTH - MARGIN_X * 2}" height="${HEIGHT - MARGIN_Y * 2}"`)
		const image = await renderAsync(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}"><rect width="100%" height="100%" fill="#fff"/>${drawing}</svg>`, { font: { loadSystemFonts: false } })
		writeFileSync(join(folder, `${name}.png`), image.asPng())
	}
}))
console.log(`${total} share images`)
