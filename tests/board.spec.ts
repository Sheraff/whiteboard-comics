import { expect, test, type Page } from './setup.ts'

const HAPPY = '/expected_happiness=f(happiness)'
const board = (page: Page) => page.getByRole('dialog')
const card = (page: Page, path: string) => page.locator(`.card[href="${path}"]`)
const drawings = (page: Page) => page.locator('.stage svg:not(.wipe)')
/** How many pen strokes are finished or under way. */
const drawn = (page: Page) => page.locator('.stage svg:not(.wipe)').evaluate(svg => [...svg.querySelectorAll<SVGElement>('[data-t]')].filter(stroke => stroke.style.visibility !== 'hidden').length)
const path = (page: Page) => page.evaluate(() => location.pathname + location.search)

/** Nothing of the board is left behind, and the wall can be used again. */
async function expectWall(page: Page, address = '/') {
	await expect(board(page)).toBeHidden()
	await expect(drawings(page)).toHaveCount(0)
	await expect(page.locator('.lifted')).toHaveCount(0)
	await expect(page.locator('[inert]')).toHaveCount(0)
	expect(await path(page)).toBe(address)
}

/** Records whether the board ever jumps, looking at every frame until it rests. */
async function watch(page: Page) {
	await page.evaluate(() => {
		const sizes: number[] = []
		Object.assign(window, { sizes })
		const look = () => {
			const sheet = document.querySelector('.sheet')!.getBoundingClientRect()
			if (sheet.width) sizes.push(sheet.width)
			requestAnimationFrame(look)
		}
		look()
	})
	return () => page.evaluate(() => {
		const { sizes } = window as unknown as { sizes: number[] }
		return Math.max(...sizes.map((size, i) => i ? Math.abs(size - sizes[i - 1]!) : 0)) / innerWidth
	})
}

/** How many pixels clearly differ between two screenshots. A missing letter is over a hundred. */
const difference = (page: Page, ...shots: Buffer[]) => page.evaluate(async shots => {
	const [a, b] = await Promise.all(shots.map(async shot => {
		const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob())
		const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!
		context.drawImage(bitmap, 0, 0)
		return context.getImageData(0, 0, bitmap.width, bitmap.height).data
	}))
	return a!.reduce((sum, value, i) => sum + Number(i % 4 === 1 && Math.abs(value - b![i]!) > 60), 0)
}, shots.map(shot => shot.toString('base64')))

test('a card opens into the board, draws, and closes back into its card', async ({ page }) => {
	await page.goto('/')
	await page.evaluate(() => scrollTo(0, 700))
	const place = await card(page, HAPPY).boundingBox()
	await card(page, HAPPY).click()
	await expect(page).toHaveURL(HAPPY)
	await expect(board(page)).toHaveClass(/ready/)
	await expect(card(page, HAPPY)).toBeHidden()
	const early = await drawn(page)
	await expect.poll(() => drawn(page)).toBeGreaterThan(early)

	await page.getByRole('link', { name: 'Close', exact: true }).click()
	await expectWall(page)
	expect(await card(page, HAPPY).boundingBox()).toEqual(place)
	await expect(card(page, HAPPY)).toBeFocused()
})

test('closing halfway through opening turns around without a jump', async ({ page }) => {
	await page.goto('/')
	await page.evaluate(() => scrollTo(0, 700))
	const biggestJump = await watch(page)
	await card(page, HAPPY).click()
	await page.waitForTimeout(350)
	await page.goBack()
	await expectWall(page)
	expect(await biggestJump()).toBeLessThan(.25)
})

test('closing while drawing finishes the drawing on the way', async ({ page }) => {
	await page.goto('/')
	await card(page, HAPPY).click()
	await expect(board(page)).toHaveClass(/ready/)
	await page.waitForTimeout(500)
	const counts = page.evaluate(() => new Promise<number[]>(resolve => {
		const counts: number[] = []
		const look = () => {
			const svg = document.querySelector('.stage svg:not(.wipe)')
			if (!svg) return resolve(counts)
			counts.push([...svg.querySelectorAll<SVGElement>('[data-t]')].filter(stroke => stroke.style.visibility !== 'hidden').length)
			requestAnimationFrame(look)
		}
		look()
	}))
	await page.keyboard.press('Escape')
	await expectWall(page)
	const steps = await counts
	const total = Math.max(...steps)
	const jump = Math.max(...steps.map((count, i) => i ? count - steps[i - 1]! : 0))
	expect(steps.at(-1)).toBe(total)
	expect(jump).toBeLessThan(total / 4)
})

test('closing halfway through a wipe lands on the card of the new drawing', async ({ page }) => {
	await page.goto('/')
	await card(page, HAPPY).click()
	await expect(board(page)).toHaveClass(/ready/)
	await page.waitForTimeout(400)
	const next = await page.getByRole('link', { name: 'Older graph' }).getAttribute('href')
	await page.keyboard.press('ArrowRight')
	await page.waitForTimeout(100)
	await page.keyboard.press('Escape')
	await expectWall(page)
	await expect(card(page, next!)).toBeFocused()
	await expect(card(page, next!)).toBeInViewport({ ratio: 1 })
})

test('pressing next quickly goes straight to the last drawing', async ({ page }) => {
	await page.goto('/?tag=money')
	const order = await page.locator('.card:visible').evaluateAll(cards => cards.map(card => card.getAttribute('href')))
	await card(page, order[0]!).click()
	await expect(board(page)).toHaveClass(/ready/)
	for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight')
	await expect(page).toHaveURL(order[6]!)
	await expect(drawings(page)).toHaveCount(1)
	await expect(board(page)).toHaveClass(/ready/)

	await page.keyboard.press('ArrowLeft')
	await expect(page).toHaveURL(order[5]!)
	await page.goBack()
	await expect(page).toHaveURL(order[6]!)
	await page.keyboard.press('Escape')
	await expectWall(page, '/?tag=money')
	await expect(card(page, order[6]!)).toBeFocused()
})

test('the arrows stop at both ends', async ({ page }) => {
	await page.goto('/kindness=f(IQ)')
	await expect(page.getByRole('link', { name: 'Newer graph' })).toBeVisible()
	await expect(page.getByRole('link', { name: 'Older graph' })).toHaveCount(0)
	await page.keyboard.press('ArrowRight')
	expect(await path(page)).toBe('/kindness=f(IQ)')
})

test('a shared link opens on the board, and closing it reveals the wall around its card', async ({ page }) => {
	await page.goto('/pizzas_eaten=f(exercise,sitting)')
	await expect(board(page)).toHaveClass(/ready/)
	await expect(board(page)).toHaveAccessibleName('Pizzas eaten = f(exercise, sitting)')
	await expect(drawings(page)).toHaveCount(1)
	await page.getByRole('link', { name: 'Close', exact: true }).click()
	await expectWall(page)
	await expect(card(page, '/pizzas_eaten=f(exercise,sitting)')).toBeInViewport({ ratio: 1 })
})

test('the latest drawing carries on when it is opened while drawing itself', async ({ page }) => {
	await page.goto('/')
	await expect(page.locator('.greeting')).toBeVisible()
	await page.waitForTimeout(700)
	await page.locator('.card').first().click()
	await expect(board(page)).toHaveClass(/ready/)
	await expect(drawings(page)).toHaveCount(1)
	await page.keyboard.press('Escape')
	await expectWall(page)
	await expect(page.locator('.card [style*="hidden"]')).toHaveCount(0)
})

for (const wall of ['/', '/?tag=money']) test(`the drawing that greets visitors looks the same on the board: ${wall}`, async ({ page }) => {
	await page.goto(wall)
	const first = page.locator('.card:visible').first()
	const href = await first.getAttribute('href')
	await first.click()
	await page.addStyleTag({ content: '.icon { display: none !important }' })
	const finished = () => expect.poll(() => page.locator('.stage svg:not(.wipe)').evaluate(svg => svg.querySelectorAll('[data-t][style]:not([style=""])').length), { timeout: 12_000 }).toBe(0)
	await expect(board(page)).toHaveClass(/ready/)
	await finished()
	const doubles = await page.evaluate(() => {
		const ids = [...document.querySelectorAll('[id]')].map(({ id }) => id)
		return ids.filter((id, i) => ids.indexOf(id) !== i)
	})
	expect(doubles).toEqual([])
	const opened = await page.locator('.stage').screenshot()

	await page.goto(href!)
	await page.addStyleTag({ content: '.icon { display: none !important }' })
	await expect(drawings(page)).toHaveCount(1)
	await finished()
	expect(await difference(page, opened, await page.locator('.stage').screenshot())).toBeLessThan(50)
})

test('credits, with and without a link', async ({ page }) => {
	await page.goto('/perceived_complexity_of_society=f(age)')
	await expect(page.getByRole('link', { name: 'SMBC comics' })).toHaveAttribute('href', /smbc-comics\.com/)
	await page.goto('/(exploitation)∪(luck)=riches')
	await expect(page.locator('.credit')).toHaveText(/^By Jason “Danger” Block$/)
	await expect(page.locator('.credit a')).toHaveCount(0)
	await page.goto('/about')
	await expect(page.locator('.credit')).toHaveText('suggest a graph or follow along')
})

test('the wall does not scroll behind the board', async ({ page }) => {
	await page.goto('/')
	await card(page, HAPPY).click()
	await expect(board(page)).toHaveClass(/ready/)
	const before = await page.evaluate(() => scrollY)
	await page.mouse.move(600, 400)
	await page.mouse.wheel(0, 900)
	await page.keyboard.press('PageDown')
	await page.waitForTimeout(200)
	expect(await page.evaluate(() => scrollY)).toBe(before)
})

test.describe('on a phone', () => {
	test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })

	test('swiping moves between drawings', async ({ page }) => {
		await page.goto(HAPPY)
		await expect(board(page)).toHaveClass(/ready/)
		const next = await page.getByRole('link', { name: 'Older graph' }).getAttribute('href')
		const session = await page.context().newCDPSession(page)
		const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) => session.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y: 400 }] : [] })
		await touch('touchStart', 300)
		for (const x of [260, 200, 140, 100]) await touch('touchMove', x)
		await touch('touchEnd')
		await expect(page).toHaveURL(next!)
	})
})

test.describe('with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } })

	test('the board fades in with the drawing already finished', async ({ page }) => {
		await page.goto('/')
		await card(page, HAPPY).click()
		await expect(board(page)).toHaveClass(/ready/)
		expect(await drawings(page).evaluate(svg => svg.querySelectorAll('[style*="hidden"]').length)).toBe(0)
		await page.keyboard.press('Escape')
		await expectWall(page)
	})
})

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false })

	test('a shared link still shows the drawing and its neighbours', async ({ page }) => {
		await page.goto(HAPPY)
		await expect(page.locator('.stage img')).toBeVisible({ timeout: 6000 })
		await page.getByRole('link', { name: 'Older graph' }).click()
		await expect(page).not.toHaveURL(HAPPY)
	})
})
