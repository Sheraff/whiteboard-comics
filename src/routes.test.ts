import { expect, test } from 'vitest'
import { drawings, tags } from './drawings.ts'
import { drawingHref, parse, wallHref } from './routes.ts'

const at = (path: string) => parse(new URL(path, 'https://comics.test'))

test('every drawing and every tag has an address that leads back to it', () => {
	for (const drawing of drawings) expect(at(drawingHref(drawing.name))).toEqual({ page: 'drawing', drawing })
	for (const { tag } of tags) expect(at(wallHref(tag))).toEqual({ page: 'wall', tag })
})

test('addresses from the original site still work', () => {
	expect(at('/pizzas_eaten=f(exercise,sitting)')).toMatchObject({ page: 'drawing', drawing: { release: '2016-02-08' } })
})

test('addresses read as formulas', () => {
	const encoded = drawings.map(drawing => drawingHref(drawing.name)).filter(href => /%[2-7]/.test(href.replace(/%3E/g, '')))
	expect(encoded).toEqual([])
	expect(drawingHref('pizzas_eaten=f(exercise,sitting)')).toBe('/pizzas_eaten=f(exercise,sitting)')
	expect(at('/pizzas_eaten%3Df(exercise%2Csitting)')).toEqual(at('/pizzas_eaten=f(exercise,sitting)'))
})

test('unknown addresses', () => {
	expect(at('/nope')).toEqual({ page: 'missing' })
	expect(at('/%E0%A4%A')).toEqual({ page: 'missing' })
	expect(at('/?tag=nope')).toEqual({ page: 'wall', tag: undefined })
})
