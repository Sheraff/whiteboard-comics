import { expect, test } from '@playwright/test'
import { CARDS } from './setup.ts'

test('health check', async ({ request }) => {
	expect(await (await request.get('/internal/health')).text()).toBe('ok')
})

test('an unknown address is a 404 that leads back to the wall', async ({ page }) => {
	const response = await page.goto('/nope')
	expect(response?.status()).toBe(404)
	await page.getByRole('link', { name: 'See all the graphs' }).click()
	await expect(page).toHaveURL('/')
})

test('every drawing on the wall can be loaded, and is cached for good', async ({ request }) => {
	const html = await (await request.get('/', { headers: { accept: 'text/html' } })).text()
	const files = [...html.matchAll(/(?:src|href)="([^"]*\.svg)"/g)].map(match => match[1]!)
	expect(new Set(files).size).toBe(CARDS)
	const responses = await Promise.all(files.map(file => request.get(file)))
	for (const response of responses) {
		expect(response.status()).toBe(200)
		expect(response.headers()['cache-control']).toContain('immutable')
	}
})

test('a shared link shows its drawing, and the title follows the address', async ({ page, request, baseURL }) => {
	await page.goto('/pizzas_eaten=f(exercise,sitting)')
	await expect(page).toHaveTitle('Pizzas eaten = f(exercise, sitting) · Whiteboard Comics')
	const image = await page.locator('meta[property="og:image"]').getAttribute('content')
	const response = await request.get(image!.replace('https://comics.sheraff.dev', baseURL!))
	expect(response.headers()['content-type']).toBe('image/png')

	await page.keyboard.press('Escape')
	await expect(page).toHaveTitle('Whiteboard Comics')
	await expect(page.locator('title')).toHaveCount(1)
	await expect(page.locator('meta[property="og:title"]')).toHaveCount(1)
	await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'Whiteboard Comics')
})

test('every page in the sitemap answers, with a share image', async ({ request, baseURL }) => {
	const local = (address: string) => address.replaceAll('&#39;', "'").replace('https://comics.sheraff.dev', baseURL!)
	const map = await (await request.get('/sitemap.xml')).text()
	const pages = [...map.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => local(match[1]!))
	expect(pages).toHaveLength(CARDS + 1)
	const failures: string[] = []
	await Promise.all(Array.from({ length: 8 }, async () => {
		for (let address = pages.pop(); address; address = pages.pop()) {
			const response = await request.get(address, { headers: { accept: 'text/html' } })
			const image = (await response.text()).match(/og:image" content="([^"]*)"/)?.[1]
			if (response.status() !== 200 || !image || (await request.get(local(image))).status() !== 200) failures.push(address)
		}
	}))
	expect(failures).toEqual([])
})

test('the feed is valid XML', async ({ page }) => {
	const problem = await page.goto('/').then(() => page.evaluate(async () => {
		const read = async (path: string) => new DOMParser().parseFromString(await (await fetch(path)).text(), 'text/xml').querySelector('parsererror')?.textContent
		return await read('/rss') ?? await read('/sitemap.xml')
	}))
	expect(problem).toBeUndefined()
})

test.describe('with every file but the style blocked', () => {
	test.use({ javaScriptEnabled: false, viewport: { width: 2560, height: 1440 } })

	for (const address of ['/', '/?tag=depression']) test(`no card on screen is empty: ${address}`, async ({ page }) => {
		await page.route(/\.(js|svg|png|ico)$/, route => route.abort())
		await page.goto(address)
		const cards = await page.locator('.card:visible').evaluateAll(cards => cards
			.filter(card => card.getBoundingClientRect().top < innerHeight)
			.map(card => (card.querySelector<SVGSVGElement>('svg')?.getBBox().width ?? 0) > 50))
		expect(cards.length).toBeGreaterThan(20)
		expect(cards.filter(drawn => !drawn).length).toBe(0)
	})
})
