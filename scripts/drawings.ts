// Turns every Illustrator export into one finished SVG, used by both the wall and the board.
// pnpm drawings
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { chromium, type Page } from '@playwright/test'
import { drawings, readList, type Entry } from './list.ts'

const FONT_SIZE = 30.74 // the size the alphabet was drawn at
const LONGEST = 8000 // ms; busier drawings speed up to fit

type Stroke = { clip: string, pen: string }
type Glyph = { height: number, strokes: Stroke[], shift: [x: number, y: number] }
type Alphabet = Record<string, Glyph>

/** What the site knows about a drawing without opening its file. */
export type Drawing = Entry & Facts
export type Index = { drawings: Drawing[], about: Facts }
/** What the server puts inside the page, so that the first cards need no request of their own. */
export type InPage = {
	/** The shape of every letter, shared by all cards. */
	alphabet: string
	/** Each drawing without its masks, timing and text. */
	cards: Record<string, string>
	/** The complete file of each drawing that can greet a visitor: the latest one, and the latest of each tag. */
	greetings: Record<string, string>
}
type Facts = {
	width: number
	height: number
	/** The first colour that isn't black, for the logo's arrow. */
	pen: string
}

const read = (path: string) => readFileSync(join(drawings, path), 'utf8')
const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]?.replace(/\s+/g, ' ').trim() ?? ''

/** The alphabet's own names for characters the font has several shapes of. */
export const sameShape = (char: string) => ({ '‘': "'", '’': "'", '”': '"' })[char] ?? char.toLowerCase()

export const fontFace = `@font-face { font-family: PermanentMarker; src: url(data:font/woff2;base64,${readFileSync(createRequire(import.meta.url).resolve('@fontsource/permanent-marker/files/permanent-marker-latin-400-normal.woff2'), 'base64')}) }`

/** Each character is a list of pen strokes, each masked by a piece of the real letter. */
function readAlphabet(): Alphabet {
	const files = JSON.parse(read('alphabet/characters.json')) as Record<string, string>
	return Object.fromEntries(Object.entries(files).map(([file, char]) => {
		const source = read(`alphabet/${file}.svg`)
		const height = Number(attribute(source.match(/<svg[^>]*>/)?.[0] ?? '', 'viewBox').split(' ')[3])
		const strokes = [...source.matchAll(/<defs>\s*(<path[^>]*>)\s*<\/defs>[\s\S]*?<\/clipPath>\s*(<(?:path|line|polyline)[^>]*>)/g)]
			.map(([, clip = '', pen = '']) => ({ clip: attribute(clip, 'd'), pen: toPath(pen) }))
		if (!height || !strokes.length) throw new Error(`alphabet/${file}.svg has no strokes`)
		return [char, { height, strokes, shift: [0, 0] }]
	}))
}

function toPath(tag: string) {
	if (tag.startsWith('<line')) return `M${attribute(tag, 'x1')},${attribute(tag, 'y1')}L${attribute(tag, 'x2')},${attribute(tag, 'y2')}`
	if (tag.startsWith('<polyline')) return `M${attribute(tag, 'points')}`
	return attribute(tag, 'd')
}

/** Finds how far each character sits from the font's, and drops strokes that belong to a neighbour. */
function align({ alphabet, size }: { alphabet: Alphabet, size: number }) {
	const [scale, width, height] = [4, 280, 280]
	const canvas = () => {
		const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
		context.setTransform(scale, 0, 0, scale, 16 * scale, 42 * scale)
		return context
	}
	const inked = (context: OffscreenCanvasRenderingContext2D) => {
		const { data } = context.getImageData(0, 0, width, height)
		return Uint8Array.from({ length: width * height }, (_, i) => Number(data[i * 4 + 3]! > 127))
	}
	return Object.fromEntries(Object.entries(alphabet).map(([char, { height: tall, strokes }]) => {
		const font = canvas()
		font.font = `${size}px PermanentMarker`
		font.fillText(char, 0, 0)
		const target = inked(font)
		const draw = (list: Stroke[]) => {
			const context = canvas()
			context.translate(0, 10 - tall)
			for (const { clip } of list) context.fill(new Path2D(clip))
			return inked(context)
		}
		const own = strokes.filter(stroke => draw([stroke]).some((on, i) => on && i % width > 16 * scale))
		const points = draw(own).reduce<number[]>((list, on, i) => { if (on) list.push(i); return list }, [])
		let best = { overlap: -1, x: 0, y: 0 }
		for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) {
			let overlap = 0
			for (const point of points) overlap += target[point + y * width + x] ?? 0
			if (overlap > best.overlap) best = { overlap, x, y }
		}
		return [char, { height: tall, strokes: own, shift: [best.x / scale, best.y / scale] as [number, number] }]
	}))
}

/** Runs in Chrome: writes the text as pen strokes and puts every stroke on a timeline. */
function finish({ source, id, alphabet, shapes, size, longest }: { source: string, id: string, alphabet: Alphabet, shapes: Record<string, string>, size: number, longest: number }) {
	const NS = 'http://www.w3.org/2000/svg'
	document.body.innerHTML = source.slice(source.indexOf('<svg'))
	const from = document.querySelector('svg')!
	const { width, height } = from.viewBox.baseVal
	const eraser = from.querySelector('path')!
	if (eraser.getAttribute('stroke') !== '#FFFFFF') throw new Error('the first path is not the eraser')
	eraser.remove()

	const round = (n: number, digits = 2) => String(Number(n.toFixed(digits)))
	const clean = (d: string) => d.replace(/\s+/g, ' ').trim()
	const used = new Map<string, string>()
	const items: { group: Element, pen: string, letter: boolean, ms: number, filled: boolean, element: Element }[] = []
	const texts: string[] = []

	const measure = (d: string) => {
		const path = document.createElementNS(NS, 'path')
		path.setAttribute('d', d)
		return path.getTotalLength()
	}
	const make = (tag: string, attributes: Record<string, string | undefined>) => {
		const element = document.createElementNS(NS, tag)
		for (const [name, value] of Object.entries(attributes)) if (value !== undefined) element.setAttribute(name, value)
		return element
	}

	const write = (text: SVGTextElement) => {
		const matrix = text.transform.baseVal.consolidate()?.matrix ?? from.createSVGMatrix()
		const runs = text.querySelector('tspan') ? [...text.querySelectorAll('tspan')] : [text]
		const lines: { x: number, y: number, words: string }[] = []
		for (const run of runs) {
			const pen = run.closest('[fill]')?.getAttribute('fill') ?? '#000000'
			const scale = parseFloat(getComputedStyle(run).fontSize) / size
			if (!run.getNumberOfChars()) continue
			const { x, y } = run.getStartPositionOfChar(0)
			const line = lines.at(-1)
			if (line?.y === y) line.words += run.textContent
			else lines.push({ x, y, words: run.textContent })
			let index = 0
			for (const char of run.textContent) {
				const key = shapes[char] ?? char
				if (char.trim()) {
					const glyph = alphabet[key]
					if (!glyph) throw new Error(`no "${char}" in the alphabet`)
					const at = run.getStartPositionOfChar(index)
					const { a, b, c, d, e, f } = matrix.translate(at.x, at.y).scale(scale).translate(glyph.shift[0], 10 - glyph.height + glyph.shift[1])
					const flat = [a, d].every(n => Math.abs(n - 1) < 1e-3) && [b, c].every(n => Math.abs(n) < 1e-3)
					glyph.strokes.forEach((stroke, i) => {
						const name = `${id}-${key.codePointAt(0)!.toString(36)}${i}`
						used.set(name, `<clipPath id="${name}c"><path d="${stroke.clip}"/></clipPath><path id="${name}" clip-path="url(#${name}c)" stroke-width="6" pathLength="1" data-l="${round(measure(stroke.pen), 1)}" d="${stroke.pen}"/>`)
						items.push({
							group: text.parentElement!, pen, letter: true, filled: false,
							ms: 10 + measure(stroke.pen) * .6,
							element: make('use', { href: `#${name}`, stroke: pen, ...(flat ? { x: round(e), y: round(f) } : { transform: `matrix(${[a, b, c, d].map(n => round(n, 4)).join(' ')} ${round(e)} ${round(f)})` }) }),
						})
					})
				}
				index += char.length
			}
		}
		const { a, b, c, d, e, f } = matrix
		texts.push(`<text transform="matrix(${[a, b, c, d].map(n => round(n, 4)).join(' ')} ${round(e)} ${round(f)})" font-size="${size}">${lines.map(({ x, y, words }) => {
			const span = document.createElement('i')
			span.textContent = clean(words)
			return `<tspan x="${round(x)}" y="${round(y)}">${span.innerHTML}</tspan>`
		}).join('')}</text>`)
	}

	const trace = (shape: SVGGeometryElement) => {
		const style = getComputedStyle(shape)
		const get = (name: string) => shape.getAttribute(name) ?? ''
		const d = shape.tagName === 'line' ? `M${get('x1')},${get('y1')}L${get('x2')},${get('y2')}`
			: shape.tagName === 'polyline' ? `M${clean(get('points'))}`
			: clean(get('d'))
		const [stroke, fill] = [get('stroke') || 'none', get('fill') || '#000000']
		const filled = fill !== 'none'
		items.push({
			group: shape.parentElement!, pen: stroke === 'none' ? fill : stroke, letter: false, filled,
			ms: filled ? 200 : 20 * shape.getTotalLength() ** .6,
			element: make('path', {
				d,
				pathLength: filled ? undefined : '1',
				'data-l': filled ? undefined : round(shape.getTotalLength(), 1),
				stroke: stroke === 'none' ? undefined : stroke,
				fill: filled ? fill : undefined,
				'stroke-width': stroke === 'none' ? undefined : round(parseFloat(style.strokeWidth)),
				'stroke-linecap': style.strokeLinecap === 'round' ? undefined : style.strokeLinecap,
				'stroke-linejoin': style.strokeLinejoin === 'round' ? undefined : style.strokeLinejoin,
			}),
		})
	}

	for (const element of from.querySelectorAll('path, line, polyline, text')) {
		if (element instanceof SVGTextElement) write(element)
		else trace(element as SVGGeometryElement)
	}

	// Pause to change pens, to move to another part of the drawing, or to lift the hand.
	let end = 0
	const starts = items.map((item, i) => {
		const last = items[i - 1]
		if (last) end += last.pen !== item.pen ? 260 : last.group !== item.group ? 200 : item.letter ? 0 : 90
		const start = end
		end += item.ms
		return start
	})
	const squeeze = Math.min(1, longest / end)
	items.forEach(({ element, ms, filled }, i) => {
		element.setAttribute('data-t', `${Math.round(starts[i]! * squeeze)} ${Math.max(1, Math.round(ms * squeeze))}`)
		if (filled) element.setAttribute('data-fill', '')
	})

	const dark = ['#000000', '#010101', '#231F20', '#FFFFFF']
	return {
		width: Number(round(width)),
		height: Number(round(height)),
		pen: items.map(item => item.pen.toUpperCase()).find(pen => !dark.includes(pen)) ?? '#AD123C',
		svg: `<svg xmlns="${NS}" viewBox="0 0 ${round(width)} ${round(height)}" width="${round(width)}" height="${round(height)}" fill="none" stroke-linecap="round" stroke-linejoin="round">`
			+ `<defs>${[...used.values()].join('')}</defs>\n`
			+ items.map(({ element }) => element.outerHTML.replace(` xmlns="${NS}"`, '').replace(/><\/\w+>$/, '/>')).join('\n')
			+ `\n<g class="text" fill="transparent" font-family="Permanent Marker">${texts.join('')}</g>\n`
			+ `<path class="eraser" visibility="hidden" pathLength="1" stroke="#fff" stroke-width="120" stroke-linecap="butt" stroke-linejoin="bevel" d="${clean(eraser.getAttribute('d')!)}"/></svg>\n`,
	}
}

export async function openPage() {
	const browser = await chromium.launch({ channel: 'chrome' })
	const page = await browser.newPage()
	await page.setContent(`<style>${fontFace}</style>`)
	await page.evaluate(() => document.fonts.load('30px PermanentMarker'))
	return Object.assign(page, { [Symbol.asyncDispose]: () => browser.close() }) as Page & AsyncDisposable
}

/**
 * A drawing for its card only, as small as possible. Letters become plain shapes:
 * the pen strokes fill their masks completely, so the masks alone look the same.
 */
function lighten(svg: string, letters: Map<string, Set<string>>) {
	for (const [, letter, shape] of svg.matchAll(/<clipPath id="[^"-]+-([^"]+)\dc"><path d="([^"]+)"/g))
		letters.set(letter!, (letters.get(letter!) ?? new Set()).add(shape!))
	const short = (text: string) => text.replace(/-?\d+\.\d+/g, number => String(Number(Number(number).toFixed(1))))
	let colour = ''
	return svg
		.replace(/^<svg[^>]*>|<\/svg>\s*$/g, '')
		.replace(/<defs>[\s\S]*?<\/defs>/, '')
		.replace(/<g class="text"[\s\S]*?<\/g>/, '')
		.replace(/<path class="eraser"[^>]*>/, '')
		.replace(/ (data-t|data-l|data-fill|pathLength)="[^"]*"/g, '')
		.split('\n')
		.map(line => {
			const [, letter, piece, pen, place] = line.match(/^<use href="#[^"-]+-([^"]+)(\d)" stroke="([^"]+)" ?([^>]*)\/>$/) ?? []
			const next = pen ?? ''
			const change = next === colour ? '' : `${colour && '</g>'}${next && `<g fill="${next}">`}`
			colour = next
			if (!letter) return change + line
			// A letter is made of several strokes in the same place. One reference draws them all.
			return change + (piece === '0' ? `<use href="#l${letter}" ${place!.startsWith('transform') ? place : short(place!)}/>` : '')
		})
		.join('') + (colour && '</g>')
}

/** Short, stable and unique, so two drawings can be on the page at once. */
function identify(name: string) {
	let hash = 7
	for (const char of name) hash = (Math.imul(hash, 31) + char.codePointAt(0)!) >>> 0
	return `d${hash.toString(36)}`
}

if (import.meta.main) {
	await using page = await openPage()
	const alphabet = await page.evaluate(align, { alphabet: readAlphabet(), size: FONT_SIZE })
	const list = readList()
	if (new Set(list.map(({ name }) => identify(name))).size !== list.length) throw new Error('two drawings share an id')
	const ready = join(drawings, 'ready')
	rmSync(ready, { recursive: true, force: true })
	mkdirSync(ready)
	const letters = new Map<string, Set<string>>()
	const inPage: InPage = { alphabet: '', cards: {}, greetings: {} }
	const prepare = async (name: string): Promise<Facts> => {
		const source = read(`source/${name}.svg`)
		const shapes = Object.fromEntries([...new Set(source)].map(char => [char, sameShape(char)]))
		const { svg, ...facts } = await page.evaluate(finish, { source, id: identify(name), alphabet, shapes, size: FONT_SIZE, longest: LONGEST })
			.catch(error => { throw new Error(`${name}: ${error.message}`) })
		writeFileSync(join(ready, `${name}.svg`), svg)
		inPage.cards[name] = lighten(svg, letters)
		return facts
	}
	const index: Drawing[] = []
	for (const entry of list) index.push({ ...entry, ...await prepare(entry.name) })
	const about = await prepare('about')
	writeFileSync(join(ready, 'index.json'), `{"about":${JSON.stringify(about)},"drawings":[\n${index.map(drawing => JSON.stringify(drawing)).join(',\n')}\n]}\n`)
	inPage.alphabet = [...letters].map(([letter, shapes]) => `<g id="l${letter}">${[...shapes].map(shape => `<path d="${shape}"/>`).join('')}</g>`).join('')
	const greeted = new Set<string>()
	for (const { name, tags } of index) {
		if (greeted.size && tags.every(tag => greeted.has(tag))) continue
		for (const tag of ['', ...tags]) greeted.add(tag)
		inPage.greetings[name] = read(`ready/${name}.svg`).trim().replaceAll(`${identify(name)}-`, `in-${identify(name)}-`) // the same drawing can be on the board too
	}
	writeFileSync(join(ready, 'page.json'), JSON.stringify(inPage, null, '\t') + '\n')
	console.log(`${index.length} drawings`)
}
