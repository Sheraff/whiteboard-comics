import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { drawings, readList } from './list.ts'

const list = readList()
const read = (path: string) => readFileSync(join(drawings, path), 'utf8')
/** The alphabet's own names for characters the font has several shapes of. */
const sameShape = (char: string) => ({ '‘': "'", '’': "'", '”': '"' })[char] ?? char.toLowerCase()

test('the list is newest first, and nothing is dated in the future', () => {
	expect(list.map(entry => entry.release)).toEqual(list.map(entry => entry.release).sort().reverse())
	expect(list[0]!.release <= new Date().toISOString().slice(0, 10)).toBe(true)
})

test('every name is unique, since it is the URL', () => {
	expect(new Set(list.map(entry => entry.name)).size).toBe(list.length)
})

test('every credit has a text, and a valid link if any', () => {
	const broken = list.filter(({ credit }) => credit && !(credit.text && (!credit.source || URL.canParse(credit.source))))
	expect(broken).toEqual([])
})

test('every drawing is in the list', () => {
	const files = readdirSync(join(drawings, 'source')).map(file => file.replace(/\.svg$/, '')).filter(name => name !== 'about')
	expect(files.filter(name => !list.some(entry => entry.name === name))).toEqual([])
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
