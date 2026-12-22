import { expect, test as base, type Page } from '@playwright/test'

/** Any error or warning in the console fails the test. */
const test = base.extend<{ page: Page }>({
	page: async ({ page }, use) => {
		const problems: string[] = []
		page.on('pageerror', error => problems.push(error.message))
		page.on('console', message => ['error', 'warning'].includes(message.type()) && problems.push(message.text()))
		await use(page)
		expect(problems).toEqual([])
	},
})

const cards = (page: Page) => page.locator('.card:visible')
const openFilter = (page: Page) => page.getByRole('button', { name: 'all graphs' }).click()

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false })

	test('the wall and its filters come from the server', async ({ page }) => {
		await page.goto('/')
		await expect(cards(page)).toHaveCount(192)
		await expect(page.locator('.greeting img')).toBeVisible()
		await page.goto('/?tag=money')
		await expect(cards(page)).toHaveCount(19)
	})
})

test('the latest drawing draws itself, then becomes an ordinary card', async ({ page }) => {
	await page.goto('/')
	const latest = cards(page).first()
	await expect(latest.locator('svg')).toBeVisible()
	await expect(latest.locator('img')).toBeHidden()
	await expect(latest.locator('svg')).toHaveCount(0, { timeout: 10_000 })
	await expect(latest.locator('img')).toBeVisible()
})

test('filtering happens in place, and the back button undoes it', async ({ page }) => {
	await page.goto('/')
	await page.evaluate(() => { document.body.dataset.same = 'page' })
	await page.evaluate(() => scrollTo(0, 1500))
	await openFilter(page)
	await page.getByRole('link', { name: 'money 19' }).click()
	await expect(page).toHaveURL('/?tag=money')
	await expect(cards(page)).toHaveCount(19)
	await expect(page.getByRole('link', { name: 'About this site' })).toBeHidden()
	await expect(page.locator('#tags')).toBeHidden()
	expect(await page.evaluate(() => scrollY)).toBe(0)

	await page.goBack()
	await expect(cards(page)).toHaveCount(192)
	await expect.poll(() => page.evaluate(() => scrollY)).toBe(1500)
	await expect(page.locator('body')).toHaveAttribute('data-same', 'page')
	await expect(page.locator('[data-moving]')).toHaveCount(0)
})

test('quick clicks end on the last filter', async ({ page }) => {
	await page.goto('/')
	await page.evaluate(() => {
		for (const tag of ['money', 'politics', 'ecology']) document.querySelector<HTMLElement>(`#tags a[href$="=${tag}"]`)!.click()
	})
	await expect(page).toHaveURL('/?tag=ecology')
	await expect(cards(page)).toHaveCount(7)
	await page.getByRole('link', { name: 'Clear the filter' }).click()
	await expect(cards(page)).toHaveCount(192)
})

test('the bar stays put while scrolling', async ({ page }) => {
	await page.goto('/')
	for (const y of [600, 1800, 900]) {
		await page.evaluate(y => scrollTo(0, y), y)
		expect(await page.locator('.bar').boundingBox()).toMatchObject({ y: 0, height: 60 })
	}
})

test('nothing is wider than a phone', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 })
	await page.goto('/')
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
	await openFilter(page)
	await expect(page.getByRole('link', { name: 'procrastination 26' })).toBeInViewport()
})

test('with reduced motion, the latest drawing is simply there', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' })
	await page.goto('/')
	await expect(cards(page).first().locator('img')).toBeVisible()
	await expect(page.locator('.card svg')).toHaveCount(0)
})
