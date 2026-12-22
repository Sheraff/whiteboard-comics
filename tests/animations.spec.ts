import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { ANIMATIONS } from '../playwright.config.ts'

const ORIGIN = 'https://comics.sheraff.dev'
const PAGE = '/toothpaste=f(time)'

test('a drawing gets its animation, and shared links use it from then on', async ({ page, request }) => {
	const content = async (property: string) => (await (await request.get(PAGE, { headers: { accept: 'text/html' } })).text()).match(new RegExp(`${property}" content="([^"]*)"`))?.[1]
	expect(await content('og:image')).toBe(`${ORIGIN}/share/toothpaste=f(time).png`)
	expect(await content('og:video')).toBeUndefined()

	// Let the maker loose on this drawing only.
	const assets = 'dist/client/assets'
	const drawing = readFileSync(`drawings/ready${PAGE}.svg`)
	const file = readdirSync(assets).find(name => name.endsWith('.svg') && drawing.equals(readFileSync(join(assets, name))))!
	const from = mkdtempSync(join(tmpdir(), 'drawings-'))
	mkdirSync(ANIMATIONS, { recursive: true })
	copyFileSync(join(assets, file), join(from, file))
	execFileSync('node', ['server/animate.ts', from, ANIMATIONS])

	const [gif, mp4] = [await content('og:image'), await content('og:video')]
	expect(gif).toBe(`${ORIGIN}/animated/${file.replace('.svg', '.gif')}`)
	expect(await content('og:image:type')).toBe('image/gif')
	expect(await (await request.get('/rss')).text()).not.toContain('undefined')

	const image = await request.get(gif!.replace(ORIGIN, ''))
	expect(image.headers()['content-type']).toBe('image/gif')
	const bytes = await image.body()
	expect(bytes.length).toBeLessThan(600_000) // WhatsApp shows nothing above that

	const video = await request.get(mp4!.replace(ORIGIN, ''), { headers: { range: 'bytes=0-99' } })
	expect(video.status()).toBe(206)
	expect(video.headers()).toMatchObject({ 'content-type': 'video/mp4', 'content-length': '100' })

	// Apps that show a single frame must get the finished drawing.
	await page.goto('/')
	const ink = await page.evaluate(async base64 => {
		const data = await (await fetch(`data:image/gif;base64,${base64}`)).arrayBuffer()
		const decoder = new ImageDecoder({ data, type: 'image/gif' })
		await decoder.tracks.ready
		const count = decoder.tracks.selectedTrack!.frameCount
		return Promise.all([0, 1, count - 1].map(async frameIndex => {
			const { image } = await decoder.decode({ frameIndex })
			const context = new OffscreenCanvas(1200, 630).getContext('2d')!
			context.drawImage(image, 0, 0)
			return context.getImageData(0, 0, 1200, 630).data.reduce((sum, value, i) => sum + Number(i % 4 === 1 && value < 128), 0)
		}))
	}, bytes.toString('base64'))
	expect(ink[0]).toBeGreaterThan(10_000)
	expect(ink[1]).toBeLessThan(ink[0]! / 50) // a stroke grows: it does not appear at once
	expect(ink[2]).toBe(ink[0])
})

test('only animations are served from their folder', async ({ request }) => {
	for (const path of ['/animated/nope.gif', '/animated/..%2F..%2Fpackage.json', '/animated/']) expect((await request.get(path)).status()).toBe(404)
})
