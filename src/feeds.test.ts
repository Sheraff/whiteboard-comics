import { expect, test } from 'vitest'
import { rss, sitemap } from './feeds.ts'
import { describe, metaOf, ORIGIN } from './meta.ts'
import { findDrawing } from './drawings.ts'
import { parse } from './routes.ts'

test('every address in the sitemap is a page of the site', () => {
	const addresses = [...sitemap().matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]!.replaceAll('&#39;', "'"))
	expect(addresses).toHaveLength(193)
	expect(addresses.filter(address => parse(new URL(address)).page === 'missing')).toEqual([])
})

test('the feed holds the latest drawings', () => {
	const feed = rss()
	expect(feed.match(/<item>/g)).toHaveLength(50)
	expect(feed).toContain('<title>(life) ⋂ (death) = exercising</title>')
	expect(feed).toContain('<pubDate>Mon, 24 Jun 2019 12:00:00 GMT</pubDate>')
	expect(feed).not.toMatch(/&(?!#\d+;)/)
})

test('what a page says about itself', () => {
	const meta = (path: string) => metaOf(parse(new URL(path, ORIGIN)))
	expect(meta('/').title).toBe('Whiteboard Comics')
	expect(meta('/?tag=money')).toMatchObject({ title: 'Graphs about money · Whiteboard Comics', image: `${ORIGIN}/share/${encodeURIComponent('defund→blame→privatise')}.png` })
	expect(meta('/relationships=f(reciprocity_of_care)')).toEqual({
		title: 'Relationships = f(reciprocity of care) · Whiteboard Comics',
		description: 'A graph about relationships and morality, drawn on a whiteboard. Inspired by Indexed.',
		url: `${ORIGIN}/relationships%3Df(reciprocity_of_care)`,
		image: `${ORIGIN}/share/relationships%3Df(reciprocity_of_care).png`,
	})
	expect(describe(findDrawing('toothpaste=f(time)')!)).toBe('A graph, drawn on a whiteboard. By Chaz Hutton.')
})
