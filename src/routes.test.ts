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

test('unknown addresses', () => {
	expect(at('/nope')).toEqual({ page: 'missing' })
	expect(at('/%E0%A4%A')).toEqual({ page: 'missing' })
	expect(at('/?tag=nope')).toEqual({ page: 'wall', tag: undefined })
})
