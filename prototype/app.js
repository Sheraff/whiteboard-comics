// Layout prototype. Data files come from build.ts.
const $ = id => document.getElementById(`x-${id}`)
const SVG = 'http://www.w3.org/2000/svg'
const root = document.documentElement
const [board, grid, bar] = [$('board'), $('grid'), document.querySelector('.bar')]
const [sheet, stage] = [board.querySelector('.sheet'), board.querySelector('.stage')]
const calm = matchMedia('(prefers-reduced-motion: reduce)')
history.scrollRestoration = 'manual'

const ZOOM = 650 // ms
const WIPE = 600 // ms
const LONGEST = 8000 // ms; busier drawings speed up to fit

/* ---------- A drawing: ink strokes on a timeline, plus its eraser ---------- */

let alphabet
const clips = $('clips').firstElementChild

function glyph(raw) {
	const char = raw.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
	const entry = alphabet[char]
	if (!entry) return
	if (!entry.ids) {
		const base = `x-glyph-${char.codePointAt(0)}`
		entry.ids = entry.strokes.map((s, i) => {
			clips.insertAdjacentHTML('beforeend', `<clipPath id="${base}-${i}"><path d="${s.clip}"/></clipPath>`)
			return `${base}-${i}`
		})
	}
	return entry
}

class Drawing {
	constructor(graph, parent) {
		this.graph = graph
		this.at = 0
		this.wiped = 0
		const svg = this.svg = document.createElementNS(SVG, 'svg')
		svg.setAttribute('viewBox', `0 0 ${graph.w} ${graph.h}`)
		svg.innerHTML = graph.svg
		parent.append(svg)
		this.write()
		svg.insertAdjacentHTML('beforeend', `<path class="eraser" d="${graph.wipe}" fill="none" stroke-width="120" stroke-linejoin="bevel" visibility="hidden"/>`)
		this.eraser = svg.lastElementChild
		this.eraserLength = this.eraser.getTotalLength()
		this.plan()
		this.finish()
	}

	// Trace every letter with pen strokes. The real text stays, transparent, so it can be selected.
	write() {
		for (const text of this.svg.querySelectorAll('text')) {
			const runs = text.querySelector('tspan') ? text.querySelectorAll('tspan') : [text]
			const ink = document.createDocumentFragment()
			for (const run of runs) {
				const colour = run.closest('[fill]')?.getAttribute('fill') ?? '#000'
				const size = parseFloat(run.closest('[font-size]')?.getAttribute('font-size') ?? 30.74) / 30.74
				let index = 0
				for (const char of run.textContent) {
					const entry = char.trim() && glyph(char)
					if (entry && index < run.getNumberOfChars()) {
						const { x, y } = run.getStartPositionOfChar(index)
						const g = document.createElementNS(SVG, 'g')
						g.setAttribute('class', 'letter')
						g.setAttribute('transform', `${text.getAttribute('transform') ?? ''} translate(${x} ${y}) scale(${size}) translate(${entry.shift[0]} ${10 - entry.height + entry.shift[1]})`)
						g.setAttribute('fill', 'none')
						g.setAttribute('stroke', colour)
						g.setAttribute('stroke-linecap', 'round')
						g.setAttribute('stroke-linejoin', 'round')
						g.innerHTML = entry.strokes.map((s, i) => s.pen.replace(/\/>$/, ` clip-path="url(#${entry.ids[i]})"/>`)).join('')
						ink.append(g)
					}
					index += char.length
				}
			}
			text.before(ink)
		}
		this.svg.classList.add('inked')
	}

	plan() {
		this.strokes = []
		let t = 0, group, colour
		for (const el of this.svg.querySelectorAll('path, line, polyline, polygon, rect, circle, ellipse')) {
			if (el === this.eraser || el.closest('defs, clipPath')) continue
			const letter = el.parentNode.classList.contains('letter')
			const length = el.getTotalLength()
			const filled = !letter && (el.getAttribute('fill') ?? '#000') !== 'none'
			const owner = letter ? el.parentNode.parentNode : el.parentNode
			const pen = letter ? el.parentNode.getAttribute('stroke') : el.getAttribute('stroke') ?? el.getAttribute('fill')
			if (t) t += pen !== colour ? 260 : owner !== group ? 200 : letter ? 0 : 90
			;[group, colour] = [owner, pen]
			const ms = letter ? 10 + length * .6 : filled ? 200 : 20 * length ** .6
			this.strokes.push({ el, length, filled, from: t, to: t += ms })
		}
		this.total = t
		this.next = 0
	}

	get progress() { return this.total ? this.at / this.total : 1 }

	clear() {
		for (const { el } of this.strokes) el.style.visibility = 'hidden'
		this.at = this.next = this.wiped = 0
		this.eraser.setAttribute('visibility', 'hidden')
	}

	finish() {
		for (const { el } of this.strokes) el.removeAttribute('style')
		this.at = this.total
		this.next = this.strokes.length
		this.wiped = 0
		this.eraser.setAttribute('visibility', 'hidden')
	}

	advance(ms) {
		this.at = Math.min(this.total, this.at + ms)
		while (this.next < this.strokes.length) {
			const { el, length, filled, from, to } = this.strokes[this.next]
			if (this.at < from) return
			if (this.at >= to) { el.removeAttribute('style'); this.next++; continue }
			const p = 1 - (1 - (this.at - from) / (to - from)) ** 2
			el.style.visibility = 'visible'
			if (filled) el.style.opacity = p
			else el.style.strokeDasharray = `${length * p} ${length + 200}`
			return
		}
	}

	erase(p) {
		this.wiped = p
		const { style } = this.eraser
		this.eraser.setAttribute('visibility', 'visible')
		style.strokeDasharray = `${this.eraserLength * p} ${this.eraserLength + 200}`
		// a damp smear that dries to clean white
		style.stroke = `color-mix(in srgb, #fff ${p * 100}%, #ececf0)`
	}

	async draw(alive) {
		this.clear()
		if (calm.matches) return this.finish()
		const squeeze = Math.max(1, this.total / LONGEST)
		let last = performance.now()
		while (this.next < this.strokes.length) {
			const now = await frame()
			if (!alive()) return
			// a hidden tab pauses the pen rather than skipping ahead
			this.advance(Math.min(64, Math.max(0, now - last)) * squeeze)
			last = now
		}
	}
}

const frame = () => new Promise(requestAnimationFrame)
const ease = p => p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2

async function tween(ms, from, to, alive, paint) {
	const start = performance.now()
	const length = Math.max(1, ms * Math.abs(to - from))
	for (let p = 0; p < 1;) {
		p = Math.min(1, Math.max(0, (await frame() - start) / length))
		if (!alive()) return false
		paint(from + (to - from) * p)
	}
	return true
}

/* ---------- Data and wall ---------- */

const blurb = ['insightful and funny,', 'while still being', 'an ironic side project']
const about = {
	slug: 'about', name: 'about', about: true, tags: [], w: 560, h: 330,
	wipe: 'M-10 30 550 10 C590 60 20 60 0 110 S590 90 550 170 20 150 10 220 580 200 540 280 60 260 10 330 L560 320',
	svg: `<g><text transform="translate(120 44)" fill="#AD123C" font-size="30.74">about this site</text><path fill="none" stroke="#AD123C" stroke-width="7" stroke-linecap="round" d="M118 66c70-6 180 5 292-3"/></g><g>${blurb.map((l, i) => `<text transform="translate(${[88, 132, 72][i]} ${130 + i * 42})" font-size="30.74">${l}</text>`).join('')}</g><g><text transform="translate(98 306)" fill="#22B573" font-size="30.74">have an idea? tell me</text></g>`,
}

const load = name => fetch(name).then(r => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.json() })
let graphs, all, bySlug
try {
	[graphs, alphabet] = await Promise.all([load('graphs.json'), load('alphabet.json')])
} catch (error) {
	$('loading').textContent = 'The drawings could not be loaded. Reload the page to try again.'
	throw error
}
all = graphs.toSpliced(4, 0, about)
bySlug = new Map(all.map(g => [g.slug, g]))

const counts = Object.entries(Object.groupBy(graphs.flatMap(g => g.tags), t => t)).map(([tag, list]) => [tag, list.length]).sort((a, b) => b[1] - a[1])
const tagSlug = tag => `tag-${tag.replaceAll(' ', '-')}`
const tagBySlug = new Map(counts.map(([tag]) => [tagSlug(tag), tag]))
const wallHash = () => tag ? tagSlug(tag) : 'all'

for (const nav of document.querySelectorAll('[data-tags]'))
	nav.innerHTML = [['all', graphs.length], ...counts].map(([t, n]) => `<a class="tag" href="#${t === 'all' ? t : tagSlug(t)}">${t} <small>${n}</small></a>`).join('')

const readable = name => {
	const s = name.replaceAll('_', ' ').replaceAll(',', ', ').replace(/\s*([≠=⋂∩∪→><×])\s*/g, ' $1 ').trim()
	return s[0].toUpperCase() + s.slice(1)
}

// Drawings keep their relative size: 1000 units would be 126% of a card.
const cardShare = g => Math.min(.00126 * g.w, .9, .9 * g.w / g.h)

for (const g of all) {
	const el = g.el = document.createElement('a')
	el.className = g.featured ? 'card mid' : 'card'
	el.href = `#${g.slug}`
	el.ariaLabel = g.about ? 'About this site' : readable(g.name)
	el.style.setProperty('--w', `${cardShare(g) * 100}%`)
	el.innerHTML = `<svg viewBox="0 0 ${g.w} ${g.h}" aria-hidden="true">${g.svg}</svg>`
}
$('loading').remove()
grid.append(...all.map(g => g.el))

/* ---------- Filter ---------- */

let tag = '', listed = graphs, moving

function applyTag() {
	listed = tag ? graphs.filter(g => g.tags.includes(tag)) : graphs
	const shown = new Set(listed)
	for (const g of all) {
		g.el.hidden = g.about ? Boolean(tag) : !shown.has(g)
		g.el.classList.toggle('big', g === listed[0])
	}
	$('label').textContent = tag ? `${tag} ${listed.length}` : 'all graphs'
	$('clear').hidden = !tag
	for (const a of document.querySelectorAll('[data-tags] a')) a.ariaCurrent = String(a.hash === `#${wallHash()}`)
}

async function filter(next, animate) {
	if (next === tag) return
	tag = next
	if (!animate || calm.matches) { applyTag(); if (animate) scrollTo(0, 0); return }
	moving?.skipTransition()
	// Only cards that are on screen before or after take part.
	const named = new Set()
	const name = () => all.forEach((g, i) => {
		if (g.el.hidden) return
		const { top, bottom } = g.el.getBoundingClientRect()
		if (bottom > 0 && top < innerHeight) { g.el.style.viewTransitionName = `card-${i}`; named.add(g.el) }
	})
	name()
	const mine = moving = document.startViewTransition(() => { applyTag(); scrollTo(0, 0); name() })
	await mine.finished.catch(() => {})
	if (moving === mine) { moving = undefined; for (const el of named) el.style.viewTransitionName = '' }
}
$('clear').onclick = () => location.hash = 'all'
$('filter').onclick = e => e.target.closest('a') && $('filter').hidePopover()
bar.querySelector('[data-home]').onclick = () => { if (!tag) scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }) }

/* ---------- Board ---------- */

let current        // graph the board is about
let drawing        // drawing on the board; the previous graph's while it is being wiped
let zoom = 0       // 0: in its card, 1: full screen
let phase = 'wall' // wall, opening, wiping, drawing, closing
let run = 0        // every new action takes a number, which stops the older ones

const take = () => { const mine = ++run; return () => mine === run }

function boardBox(g) {
	const { width, height } = board.getBoundingClientRect()
	const small = width < 760
	const pad = { top: 60, bottom: small ? 76 : 60, side: small ? 18 : 84 }
	const [w, h] = [width - pad.side * 2, height - pad.top - pad.bottom]
	const scale = Math.min(.00135 * height, w / g.w, h / g.h)
	return { x: (width - g.w * scale) / 2, y: pad.top + (h - g.h * scale) / 2, scale, width, height }
}

function paintZoom(z) {
	zoom = z
	root.classList.toggle('covered', z === 1)
	const g = drawing.graph
	const to = boardBox(g)
	drawing.svg.style.width = `${g.w}px`
	drawing.svg.style.height = `${g.h}px`
	if (calm.matches) { board.style.opacity = z; stage.style.clipPath = board.style.clipPath = ''; sheet.style.transform = ''; drawing.svg.style.transform = `translate(${to.x}px, ${to.y}px) scale(${to.scale})`; return }
	const card = current.el.getBoundingClientRect()
	const e = ease(z)
	const mix = (a, b) => a + (b - a) * e
	const share = card.width * cardShare(g) / g.w
	const from = { x: card.x + (card.width - g.w * share) / 2, y: card.y + (card.height - g.h * share) / 2 }
	const [x, y, w, h] = [mix(card.x, 0), mix(card.y, 0), mix(card.width, to.width), mix(card.height, to.height)]
	sheet.style.transform = `translate(${x}px, ${y}px) scale(${w / to.width}, ${h / to.height})`
	// Ink and eraser stay on the card, and the card comes out from under the bar.
	stage.style.clipPath = z === 1 ? '' : `inset(${y}px ${to.width - x - w}px ${to.height - y - h}px ${x}px)`
	board.style.clipPath = z === 1 ? '' : `inset(${mix(bar.offsetHeight, 0)}px 0 0)`
	drawing.svg.style.transform = `translate(${mix(from.x, to.x)}px, ${mix(from.y, to.y)}px) scale(${mix(share, to.scale)})`
}

function put(g) {
	drawing?.svg.remove()
	drawing = new Drawing(g, stage)
}

function describe(g) {
	document.title = g.about ? 'About, Whiteboard Comics' : `${readable(g.name)}, Whiteboard Comics`
	board.ariaLabel = g.about ? 'About Whiteboard Comics' : readable(g.name)
	const credit = $('credit')
	credit.replaceChildren()
	if (g.about) credit.append('contact@whiteboard-comics.com')
	else if (g.author) {
		const link = Object.assign(document.createElement('a'), { href: g.source, textContent: g.author, target: '_blank', rel: 'noopener' })
		const line = document.createElement('span')
		line.append(`${g.credit} `, link)
		credit.append(line)
	}
	const at = listed.indexOf(g)
	for (const [side, other] of [['prev', listed[at - 1]], ['next', at < 0 ? undefined : listed[at + 1]]]) {
		const a = board.querySelector(`.${side}`)
		a.hidden = Boolean(g.about)
		a.ariaDisabled = String(!other)
		if (other) a.href = `#${other.slug}`
		else a.removeAttribute('href')
	}
	const pen = g.svg.matchAll(/(?:stroke|fill)="(#[0-9A-Fa-f]{6})"/g).map(m => m[1].toUpperCase()).find(c => !['#000000', '#010101', '#FFFFFF', '#231F20'].includes(c))
	root.style.setProperty('--pen', pen ?? '#ad123c')
}

function setCurrent(g) {
	current?.el.classList.remove('out')
	current = g
	g.el.classList.add('out')
	describe(g)
}

// Bring the wall behind the board to the right place, so closing lands on the card.
function reveal(g, force) {
	const { top, bottom } = g.el.getBoundingClientRect()
	if (!force && top >= bar.offsetHeight && bottom <= innerHeight) return
	scrollBy(0, (top + bottom - innerHeight - bar.offsetHeight) / 2)
}

async function open(g, direct) {
	const alive = take()
	const resuming = phase === 'closing' && current === g
	moving?.skipTransition()
	if (!resuming) zoom = 0
	setCurrent(g)
	phase = 'opening'
	board.hidden = false
	root.classList.add('boarded')
	$('page').inert = true
	if (!resuming) {
		put(g)
		// Still drawing itself on the wall? Carry on from the same stroke.
		if (greeting?.graph === g) { const { at } = greeting.live; hush(); drawing.clear(); drawing.advance(at) }
	}
	if (direct) {
		reveal(g, true)
		paintZoom(1)
	} else {
		paintZoom(zoom)
		board.focus({ preventScroll: true })
		const wipe = calm.matches ? true : tween(WIPE, drawing.wiped, 1, alive, p => drawing.erase(p))
		const [zoomed, wiped] = await Promise.all([tween(calm.matches ? 200 : ZOOM, zoom, 1, alive, paintZoom), wipe])
		if (!zoomed || !wiped) return
	}
	sketch(alive)
}

function sketch(alive) {
	phase = 'drawing'
	board.classList.add('ready')
	if (drawing.graph !== current) put(current)
	paintZoom(1)
	return drawing.draw(alive)
}

async function swap(g) {
	setCurrent(g)
	reveal(g)
	if (phase === 'wiping') return // the wipe under way will pick up the new graph
	const alive = take()
	phase = 'wiping'
	board.classList.add('ready')
	paintZoom(1)
	// Hardly anything drawn yet: a quick swipe is enough.
	const ms = WIPE * (drawing.progress < .1 ? .4 : 1)
	if (!calm.matches && !await tween(ms, drawing.wiped, 1, alive, p => drawing.erase(p))) return
	put(current)
	return sketch(alive)
}

// Whatever was going on, get to the finished drawing by the time the card is home.
function settling() {
	const wrong = drawing.graph !== current
	let { wiped, at } = drawing
	return p => {
		if (wrong && p < .4) return drawing.erase(wiped + (1 - wiped) * p / .4)
		if (wrong && drawing.graph !== current) { put(current); drawing.clear(); wiped = at = 0 }
		const q = wrong ? (p - .4) / .6 : p
		if (drawing.at < drawing.total) drawing.advance(at + (drawing.total - at) * q - drawing.at)
		if (wiped) drawing.erase(wiped * (1 - q))
		if (p === 1) drawing.finish()
	}
}

async function close() {
	const alive = take()
	phase = 'closing'
	board.classList.remove('ready')
	reveal(current)
	const start = zoom
	const settle = calm.matches ? () => {} : settling()
	if (calm.matches) { if (drawing.graph !== current) put(current); drawing.finish() }
	if (!await tween(calm.matches ? 200 : ZOOM, start, 0, alive, z => { settle(start ? 1 - z / start : 1); paintZoom(z) })) return
	phase = 'wall'
	board.hidden = true
	board.style.opacity = ''
	root.classList.remove('boarded')
	$('page').inert = false
	drawing.svg.remove()
	drawing = undefined
	const { el } = current
	el.classList.remove('out')
	current = undefined
	el.focus({ preventScroll: true })
	document.title = 'Whiteboard Comics'
}

const wallward = () => location.hash = wallHash()
$('close').onclick = wallward
addEventListener('keydown', e => {
	if (!root.classList.contains('boarded') || e.altKey || e.ctrlKey || e.metaKey) return
	if (e.key === 'Escape') wallward()
	const side = { ArrowLeft: 'prev', ArrowRight: 'next' }[e.key]
	if (side) step(side)
})
const step = side => { const a = board.querySelector(`.${side}`); if (a.href && !a.hidden) location.hash = a.hash }

let touch
board.addEventListener('pointerdown', e => touch = e.pointerType === 'touch' && e.isPrimary ? e : undefined)
board.addEventListener('pointerup', e => {
	if (!touch) return
	const [dx, dy] = [e.clientX - touch.clientX, e.clientY - touch.clientY]
	touch = undefined
	if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 'next' : 'prev')
})
for (const type of ['wheel', 'touchmove']) board.addEventListener(type, e => e.preventDefault(), { passive: false })
new ResizeObserver(() => { if (drawing && (phase === 'drawing' || phase === 'wiping')) paintZoom(1) }).observe(board)

/* ---------- The latest graph draws itself when you land on the wall ---------- */

let greeting
function greet() {
	const g = graphs[0]
	const original = g.el.firstElementChild
	const live = new Drawing(g, g.el)
	original.remove()
	let on = true
	greeting = { graph: g, live, stop() { on = false; live.svg.remove(); g.el.append(original) } }
	live.draw(() => on).then(() => { if (on) hush() })
}
function hush() { greeting?.stop(); greeting = undefined }

/* ---------- Routes: #all, #tag-money, #pizzas-eaten-f-exercise-sitting ---------- */

function route(first) {
	const hash = location.hash.slice(1)
	const g = bySlug.get(hash)
	if (g) {
		if (tag && !g.tags.includes(tag)) filter('', false)
		if (!current) open(g, first)
		else if (phase === 'closing') open(g)
		else if (g !== current) swap(g)
		return
	}
	const next = tagBySlug.get(hash) ?? ''
	if (current) { filter(next, false); if (phase !== 'closing') close() }
	else if (first) { filter(next, false); greet() }
	else filter(next, true)
}

applyTag()
await document.fonts.load("30px 'Permanent Marker'").catch(() => {})
addEventListener('hashchange', () => route(false))
route(true)
