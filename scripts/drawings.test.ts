import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import type { Index, InPage } from './drawings.ts'
import { drawings, readList } from './list.ts'
import { fontFace, openPage } from './page.ts'

const read = (path: string) => readFileSync(join(drawings, path), 'utf8')
const { drawings: index } = JSON.parse(read('ready/index.json')) as Index

test('the finished drawings are up to date with the list', () => {
	expect(index).toMatchObject(readList())
})

const pages: Awaited<ReturnType<typeof openPage>>[] = []
beforeAll(async () => { pages.push(...await Promise.all(Array.from({ length: 4 }, openPage))) })
afterAll(() => Promise.all(pages.map(page => page[Symbol.asyncDispose]())))

/** Draws the original and the finished file, and measures the ink that is more than a unit off, in square units. */
async function compare({ original, finished, width, height }: { original: string, finished: string, width: number, height: number }) {
	const scale = 2
	const render = async (svg: string) => {
		const image = new Image(width * scale, height * scale)
		image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
		await image.decode()
		const context = new OffscreenCanvas(width * scale, height * scale).getContext('2d')!
		context.fillStyle = '#fff'
		context.fillRect(0, 0, width * scale, height * scale)
		context.drawImage(image, 0, 0, width * scale, height * scale)
		return context
	}
	const [a, b] = await Promise.all([render(original), render(finished)])
	const { width: w, height: h } = a.canvas
	const ink = (context: typeof a) => {
		const { data } = context.getImageData(0, 0, w, h)
		return Uint8Array.from({ length: w * h }, (_, i) => Number(Math.min(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!) < 128))
	}
	const [before, after] = [ink(a), ink(b)]
	const near = (map: Uint8Array, i: number) => {
		for (let y = -scale; y <= scale; y++) for (let x = -scale; x <= scale; x++) if (map[i + y * w + x]) return true
		return false
	}
	let off = 0
	for (let i = 0; i < before.length; i++) {
		if (before[i] && !near(after, i) || after[i] && !near(before, i)) off++
	}
	return off / scale ** 2
}

// The alphabet has a real ampersand where the font has a looped plus sign.
const usesAmpersand = (source: string) => source.includes('&amp;')

test('every finished drawing matches its original', async () => {
	const queue = index.filter(({ name }) => !usesAmpersand(read(`source/${name}.svg`)))
	const results: { name: string, off: number }[] = []
	await Promise.all(pages.map(async page => {
		for (let drawing = queue.pop(); drawing; drawing = queue.pop()) {
			const { name, width, height } = drawing
			const source = read(`source/${name}.svg`)
			const original = source.slice(source.indexOf('<svg'))
				.replace(/<svg[^>]*>/, open => `${open.replace(/\s(width|height)="[^"]*"/g, '')}<style>${fontFace}</style>`)
				.replace('<svg', `<svg width="${width}" height="${height}"`)
			results.push({ name, off: await page.evaluate(compare, { original, finished: read(`ready/${name}.svg`), width, height }) })
		}
	}))
	// The smallest pen stroke covers about 20 square units.
	expect(results.filter(({ off }) => off > 12)).toEqual([])
}, 60_000)

test('the light version for the first cards looks the same', async () => {
	const { alphabet, cards } = JSON.parse(read('ready/page.json')) as InPage
	const queue = [...index]
	const results: { name: string, off: number }[] = []
	await Promise.all(pages.map(async page => {
		for (let drawing = queue.pop(); drawing; drawing = queue.pop()) {
			const { name, width, height } = drawing
			const light = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" fill="none" stroke-linecap="round" stroke-linejoin="round"><defs>${alphabet}</defs>${cards[name]}</svg>`
			results.push({ name, off: await page.evaluate(compare, { original: read(`ready/${name}.svg`), finished: light, width, height }) })
		}
	}))
	expect(results.filter(({ off }) => off > 12)).toEqual([])
}, 60_000)
