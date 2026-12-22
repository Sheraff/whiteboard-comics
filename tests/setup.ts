import { expect, test as base, type Page } from '@playwright/test'

/** Any error or warning in the console fails the test. */
export const test = base.extend<{ page: Page }>({
	page: async ({ page, javaScriptEnabled }, use) => {
		const problems: string[] = []
		page.on('pageerror', error => problems.push(error.message))
		page.on('console', message => {
			// Without JavaScript, nothing picks up what was fetched ahead for it.
			if (!javaScriptEnabled && message.text().includes('preloaded')) return
			if (['error', 'warning'].includes(message.type())) problems.push(message.text())
		})
		await use(page)
		expect(problems).toEqual([])
	},
})

export { expect, type Page }
