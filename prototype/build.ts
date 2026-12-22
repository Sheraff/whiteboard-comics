// Turns the Illustrator exports into the two data files the prototype loads.
// Run from anywhere: node prototype/build.ts
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const read = (path: string) => readFileSync(join(root, path), 'utf8')

type Graph = {
	name: string; slug: string; date: string; tags: string[]
	credit: string; author: string; source: string
	featured: boolean; w: number; h: number; wipe: string; svg: string
}

const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? ''
const squash = (s: string) => s.replace(/\s+/g, ' ').trim()

const slugify = (name: string) => name
	.replace(/≠/g, '-not-').replace(/>/g, '-over-').replace(/→/g, '-to-')
	.replace(/[∩⋂]/g, '-and-').replace(/∪/g, '-or-').replace(/×/g, '-by-').replace(/∅/g, 'nothing')
	.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()

function drawing(source: string, prefix: string) {
	const open = source.match(/<svg[^>]*>/)![0]
	const [, , w, h] = attr(open, 'viewBox').split(/\s+/).map(Number)
	let inner = source.slice(source.indexOf(open) + open.length, source.lastIndexOf('</svg>'))
	const first = inner.match(/<path[^>]*\/>/)!
	if (attr(first[0], 'stroke') !== '#FFFFFF') throw new Error(`${prefix}: first path is not the eraser`)
	inner = squash(inner.replace(first[0], ''))
		.replace(/\sid="([^"]*)"/g, ` id="${prefix}-$1"`)
		.replace(/url\(#/g, `url(#${prefix}-`)
		.replace(/xlink:href="#/g, `xlink:href="#${prefix}-`)
	return { w, h, wipe: squash(attr(first[0], 'd')), svg: inner }
}

const featured = new Set([...read('index.html').matchAll(/<svg-card featured name="([^"]*)"/g)].map(m => m[1]))
const [head, ...rows] = read('data/graph_list.tsv').split(/\r?\n/).filter(Boolean).map(l => l.split('\t'))
const graphs: Graph[] = rows.map((cells, i) => {
	const row = Object.fromEntries(head.map((key, n) => [key, (cells[n] ?? '').trim()]))
	return {
		name: row.name, slug: slugify(row.name), date: row.release,
		tags: row.tags.split(',').map(t => t.trim()).filter(t => t && t !== 'miscellaneous'),
		credit: row.credit, author: row.author, source: row.source,
		featured: featured.has(row.name),
		...drawing(read(`graphs/graphs_${row.name}.svg`), `g${i}`),
	}
}).sort((a, b) => b.date.localeCompare(a.date))

const clash = graphs.find((g, i) => graphs.findIndex(o => o.slug === g.slug) !== i)
if (clash) throw new Error(`duplicate slug ${clash.slug}`)

// Each glyph is a list of pen strokes, each masked by a piece of the real letter shape.
const { chars } = JSON.parse(read('data/alphabet.json')) as { chars: [string, string][] }
// alignment.json: how far each pen-drawn character sits from the same character in the font.
const alignment = JSON.parse(read('prototype/alignment.json')) as Record<string, [number, number]>
const alphabet = Object.fromEntries(chars.map(([file, char]) => {
	const source = read(`alphabet/alphabet_${file}.svg`)
	const height = Number(attr(source.match(/<svg[^>]*>/)![0], 'viewBox').split(/\s+/)[3])
	const strokes = [...source.matchAll(/<defs>\s*(<path[^>]*\/>)\s*<\/defs>[\s\S]*?<\/clipPath>\s*(<(?:path|line|polyline)[^>]*\/>)/g)]
		.map(([, clip, pen]) => ({
			clip: squash(attr(clip, 'd')),
			pen: squash(pen.replace(/\s(clip-path|fill|stroke|stroke-linecap|stroke-linejoin|stroke-miterlimit)="[^"]*"/g, '')),
		}))
	if (char === '6') strokes.shift() // a leftover piece of the 5
	if (!strokes.length) throw new Error(`no strokes for ${char}`)
	return [char, { height, shift: alignment[char], strokes }]
}))

writeFileSync(join(import.meta.dirname, 'graphs.json'), `[\n${graphs.map(g => JSON.stringify(g)).join(',\n')}\n]\n`)
writeFileSync(join(import.meta.dirname, 'alphabet.json'), JSON.stringify(alphabet))
console.log(`${graphs.length} graphs, ${featured.size} featured, ${Object.keys(alphabet).length} glyphs`)
