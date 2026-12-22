import { expect, test as base, type Page } from '@playwright/test'
import { readList } from '../scripts/list.ts'

const list = readList()
/** How many drawings there are, in all or with a tag. */
export const count = (tag?: string) => tag ? list.filter(({ tags }) => tags.includes(tag)).length : list.length
/** Every drawing, and the one about the site. */
export const CARDS = count() + 1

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
