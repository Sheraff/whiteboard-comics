import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { sameShape } from './drawings.ts'
import { drawings, readList } from './list.ts'

const list = readList()
const read = (path: string) => readFileSync(join(drawings, path), 'utf8')

test('the list is complete and newest first', () => {
	expect(list).toHaveLength(191)
	expect(list[0]?.name).toBe('(life)⋂(death)=exercising')
	expect(list.filter(entry => entry.featured)).toHaveLength(13)
})

test('every name is unique, since it is the URL', () => {
	expect(new Set(list.map(entry => entry.name)).size).toBe(list.length)
})

test('every credit has a text, and a valid link if any', () => {
	const broken = list.filter(({ credit }) => credit && !(credit.text && (!credit.source || URL.canParse(credit.source))))
	expect(broken).toEqual([])
})

test('every drawing exists and starts with its eraser stroke', () => {
	const broken = list.filter(({ name }) => {
		const file = `source/${name}.svg`
		return !existsSync(join(drawings, file)) || !/^[^<]*<path[^>]*stroke="#FFFFFF"/.test(read(file).split(/<svg[^>]*>/)[1] ?? '')
	})
	expect(broken).toEqual([])
})

test('the alphabet covers every character used in a drawing', () => {
	const alphabet = new Set(Object.values(JSON.parse(read('alphabet/characters.json')) as Record<string, string>))
	const missing = new Set<string>()
	for (const { name } of list) {
		for (const [text] of read(`source/${name}.svg`).matchAll(/<text[\s\S]*?<\/text>/g)) {
			const plain = text.replace(/<[^>]*>/g, '').replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>')
			for (const char of [...plain].map(sameShape))
				if (char.trim() && !alphabet.has(char)) missing.add(`${char} in ${name}`)
		}
	}
	expect([...missing]).toEqual([])
})
