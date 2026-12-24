// A page in Chrome with the font of the drawings, for the tests.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { chromium, type Page } from '@playwright/test'

export const fontFace = `@font-face { font-family: PermanentMarker; src: url(data:font/woff2;base64,${readFileSync(createRequire(import.meta.url).resolve('@fontsource/permanent-marker/files/permanent-marker-latin-400-normal.woff2'), 'base64')}) }`

export async function openPage() {
	const browser = await chromium.launch({ channel: 'chrome' })
	const page = await browser.newPage()
	await page.setContent(`<style>${fontFace}</style>`)
	await page.evaluate(() => document.fonts.load('30px PermanentMarker'))
	return Object.assign(page, { [Symbol.asyncDispose]: () => browser.close() }) as Page & AsyncDisposable
}
