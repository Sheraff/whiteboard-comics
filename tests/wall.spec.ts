import { CARDS, count, expect, test, type Page } from './setup.ts'

const cards = (page: Page) => page.locator('.card:visible')
const openFilter = (page: Page) => page.getByRole('button', { name: 'all graphs' }).click()

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false })

	test('the wall and its filters come from the server', async ({ page }) => {
		await page.goto('/')
		await expect(cards(page)).toHaveCount(CARDS)
		await expect(page.locator('.greeting svg')).toBeVisible({ timeout: 6000 })
		await page.goto('/?tag=money')
		await expect(cards(page)).toHaveCount(count('money'))
	})
})

test('the latest drawing draws itself, then becomes an ordinary card', async ({ page }) => {
	await page.goto('/')
	const latest = cards(page).first()
	const hidden = () => latest.evaluate(card => card.querySelectorAll('[style*="hidden"]').length)
	expect(await hidden()).toBeGreaterThan(5)
	await expect(latest).not.toHaveClass(/greeting/, { timeout: 10_000 })
	expect(await hidden()).toBe(0)
	await expect(latest.locator('img')).toBeVisible()
})

test('the page gets light once it is quiet', async ({ page }) => {
	await page.goto('/?tag=money')
	await expect(cards(page).last().locator('img')).toBeVisible()
	await expect(page.locator('.letters, svg.light')).toHaveCount(0)
	await expect(cards(page).locator('img')).toHaveCount(count('money') - 1) // the first one is still drawing
	expect(await page.evaluate(() => document.querySelectorAll('.card:not(.greeting) *').length)).toBeLessThan(CARDS * 2)
})

test('cards glide all the way to their new place', async ({ page }) => {
	await page.goto('/')
	await page.evaluate(() => scrollTo(0, 250))
	const result = page.evaluate(() => new Promise<{ planned: number, played: number }>(resolve => {
		const start = document.startViewTransition.bind(document)
		document.startViewTransition = change => {
			const transition = start(change)
			void transition.ready.then(async () => {
				const from = performance.now()
				const planned = Math.max(...document.getAnimations().map(animation => Number(animation.effect!.getComputedTiming().endTime)))
				await transition.finished
				resolve({ planned, played: performance.now() - from })
			})
			return transition
		}
	}))
	await openFilter(page)
	await page.getByRole('link', { name: `morality ${count('morality')}` }).click()
	const { planned, played } = await result
	expect(planned).toBeGreaterThanOrEqual(450)
	expect(played).toBeGreaterThan(planned - 30)
})

test('filtering happens in place, and the back button undoes it', async ({ page }) => {
	await page.goto('/')
	await page.evaluate(() => { document.body.dataset.same = 'page' })
	await page.evaluate(() => scrollTo(0, 1500))
	await openFilter(page)
	await page.getByRole('link', { name: `money ${count('money')}` }).evaluate((link: HTMLElement) => link.click()) // Playwright's own click scrolls the page
	await expect(page).toHaveURL('/?tag=money')
	await expect(cards(page)).toHaveCount(count('money'))
	await expect(page.getByRole('link', { name: 'About this site' })).toBeHidden()
	await expect(page.locator('#tags')).toBeHidden()
	expect(await page.evaluate(() => scrollY)).toBe(0)

	await page.goBack()
	await expect(cards(page)).toHaveCount(CARDS)
	await expect.poll(() => page.evaluate(() => scrollY)).toBe(1500)
	await expect(page.locator('body')).toHaveAttribute('data-same', 'page')
	await expect(page.locator('[data-moving]')).toHaveCount(0)
})

test('the card about the site comes last', async ({ page }) => {
	await page.goto('/')
	await expect(cards(page).last()).toHaveAttribute('href', '/about')
	const [about, others] = await cards(page).evaluateAll(cards => {
		const bottoms = cards.map(card => card.getBoundingClientRect().bottom)
		return [bottoms.at(-1)!, Math.max(...bottoms.slice(0, -1))]
	})
	expect(about).toBeGreaterThanOrEqual(others!)
})

test('quick clicks end on the last filter', async ({ page }) => {
	await page.goto('/')
	await page.evaluate(() => {
		for (const tag of ['money', 'politics', 'ecology']) document.querySelector<HTMLElement>(`#tags a[href$="=${tag}"]`)!.click()
	})
	await expect(page).toHaveURL('/?tag=ecology')
	await expect(cards(page)).toHaveCount(count('ecology'))
	await page.getByRole('link', { name: 'Clear the filter' }).click()
	await expect(cards(page)).toHaveCount(CARDS)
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
	await expect(page.getByRole('link', { name: `procrastination ${count('procrastination')}` })).toBeInViewport()
})

test('with reduced motion, the latest drawing is simply there', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' })
	await page.goto('/')
	await expect(cards(page).first().locator('svg, img')).toBeVisible()
	await expect(page.locator('.card [style*="hidden"]')).toHaveCount(0)
})
