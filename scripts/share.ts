// Makes the still pictures shown next to a link until its animation exists. Part of pnpm build.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { framesOf } from '../server/frame.ts'
import { drawings, readList } from './list.ts'

const folder = join(import.meta.dirname, '../dist/client/share')
mkdirSync(folder, { recursive: true })

const queue = ['about', ...readList().map(({ name }) => name)]
const total = queue.length
await Promise.all(Array.from({ length: 4 }, async () => {
	for (let name = queue.pop(); name; name = queue.pop()) {
		const image = await framesOf(readFileSync(join(drawings, `ready/${name}.svg`), 'utf8')).at()
		writeFileSync(join(folder, `${name}.png`), image.asPng())
	}
}))
console.log(`${total} share images`)
