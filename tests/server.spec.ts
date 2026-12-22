import { expect, test } from '@playwright/test'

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
	const files = [...html.matchAll(/src="([^"]*\.svg)"/g)].map(match => match[1]!)
	expect(files).toHaveLength(192)
	const responses = await Promise.all(files.map(file => request.get(file)))
	for (const response of responses) {
		expect(response.status()).toBe(200)
		expect(response.headers()['cache-control']).toContain('immutable')
	}
})
