import { createSignal, onFlush } from 'solid-js'
import { fileOf, shareOf, type Item } from './drawings.ts'
import { fetchInk, Ink } from './ink.ts'
import { drawingHref } from './routes.ts'
import { skipSlide } from './slide.ts'

const ZOOM = 650 // ms
const WIPE = 600 // ms
const FADE = 200 // ms, for reduced motion

type Phase = 'closed' | 'moving' | 'ready'
type Doing = 'nothing' | 'loading' | 'opening' | 'wiping' | 'drawing' | 'closing'
type Elements = { board: HTMLElement, sheet: HTMLElement, stage: HTMLElement }

/**
 * The motion between a card and the board. Everything can be interrupted at any
 * frame: each new action aborts the previous one and starts from what is on screen.
 */
export function createScene(open: Item | undefined) {
	const [phase, setPhase] = createSignal<Phase>(open ? 'ready' : 'closed')

	let elements: Elements
	let doing: Doing = 'nothing'
	let current: Item | undefined
	/** What is on the board: the previous drawing's ink while it is being wiped. */
	let on: { item: Item, ink: Ink } | undefined
	let zoom = 0 // 0: in its card, 1: full screen
	/** Where the motion starts and ends. Measured once per motion, since nothing else moves meanwhile. */
	let places: { from: DOMRect | undefined, full: ReturnType<typeof boardBox>, bar: number }
	let coming: Promise<Ink> | undefined
	let greeting: { item: Item, ink: Ink, stop(): void } | undefined
	let controller = new AbortController()

	const act = () => {
		controller.abort()
		controller = new AbortController()
		return controller.signal
	}

	/** Called whenever the address bar names another drawing, or none. */
	function show(item: Item | undefined) {
		if (item === current && doing !== 'closing') return
		if (!item) return void close()
		if (!current || doing === 'loading' || doing === 'closing') return void raise(item)
		void swap(item)
	}

	/** Zooms a card open while its drawing is wiped, then draws. */
	async function raise(item: Item) {
		const signal = act()
		const resuming = doing === 'closing' && current === item
		if (!resuming) {
			doing = 'loading'
			current = item
			const ink = await load(item, signal)
			if (!ink) return
			lift(item)
			put(item, ink)
			zoom = 0
			// Still drawing itself on the wall? Carry on from the same stroke.
			if (greeting?.item === item) {
				ink.clear()
				ink.seek(greeting.ink.at)
				greeting.stop()
			}
		}
		skipSlide()
		doing = 'opening'
		measure()
		paint(zoom)
		setPhase('moving')
		const wipe = calm() || tween(WIPE, on!.ink.wiped, 1, signal, part => on!.ink.erase(part))
		const done = await Promise.all([tween(calm() ? FADE : ZOOM, zoom, 1, signal, paint), wipe])
		if (done.every(Boolean)) await sketch(signal)
	}

	/** The page was opened on a drawing: no zoom, straight to drawing. */
	async function start(item: Item) {
		const signal = act()
		doing = 'loading'
		current = item
		lift(item)
		reveal(item, true)
		const ink = await fetchInk(fileOf(item.name), signal).catch(() => undefined) // the server's image is still there
		if (!ink || signal.aborted) return
		elements.stage.replaceChildren()
		put(item, ink)
		await sketch(signal)
	}

	async function sketch(signal: AbortSignal) {
		doing = 'drawing'
		setPhase('ready')
		measure()
		paint(1)
		const { ink } = on!
		if (calm()) return ink.finish()
		ink.clear()
		await ink.draw(signal)
	}

	/** Wipes the board for another drawing. */
	async function swap(item: Item) {
		lift(item)
		reveal(item)
		current = item
		coming = fetchInk(fileOf(item.name))
		coming.catch(() => {}) // handled once the board is clean
		if (doing === 'wiping') return // the wipe under way picks up the new drawing
		const signal = act()
		doing = 'wiping'
		setPhase('ready')
		measure()
		paint(1)
		const { ink } = on!
		// Hardly anything drawn yet: a quick swipe is enough.
		const length = WIPE * (ink.at < ink.total * .1 ? .4 : 1)
		if (!calm() && !await tween(length, ink.wiped, 1, signal, part => ink.erase(part))) return
		let next: Ink | undefined
		for (let waiting; waiting !== coming;) {
			waiting = coming
			next = await waiting.catch(refresh)
			if (signal.aborted || !next) return
		}
		put(current, next!)
		await sketch(signal)
	}

	/** Shrinks the board back into its card, finishing the drawing on the way. */
	async function close() {
		const signal = act()
		const item = current!
		if (!on) return leave() // it never got to open
		doing = 'closing'
		setPhase('moving')
		reveal(item)
		measure()
		const from = zoom
		const settle = settling(item)
		const length = calm() || !cardOf(item) ? FADE : ZOOM
		const done = await tween(length, from, 0, signal, now => {
			settle(1 - now / from)
			paint(now)
		})
		if (done) leave()
	}

	function leave() {
		const card = current && cardOf(current)
		doing = 'nothing'
		on = current = coming = undefined
		zoom = 0
		elements.stage.replaceChildren()
		elements.board.removeAttribute('style')
		setPhase('closed')
		lift(undefined)
		onFlush(() => card?.focus({ preventScroll: true })) // once the wall is no longer inert
	}

	/** Whatever was going on, reach the finished drawing by the time the card is home. */
	function settling(item: Item) {
		const leaving = on!.item !== item
		const { wiped } = on!.ink
		let next: Ink | undefined
		if (leaving) coming?.then(ink => { next = ink }, () => {})
		let { at } = on!.ink
		return (part: number) => {
			if (calm()) {
				if (next && on!.item !== item) {
					put(item, next)
					measure()
				}
				return on!.ink.finish()
			}
			// Halfway through a wipe: finish it, then draw the drawing this card holds.
			if (leaving && (part < .4 || !next)) return on!.ink.erase(Math.min(1, wiped + (1 - wiped) * part / .4))
			if (leaving && on!.item !== item) {
				put(item, next!)
				next!.clear()
				at = 0
				measure()
			}
			const { ink } = on!
			const progress = leaving ? (part - .4) / .6 : part
			if (ink.at < ink.total) ink.seek(at + (ink.total - at) * progress)
			if (!leaving && wiped) ink.erase(wiped * (1 - progress))
			if (part >= 1) ink.finish()
		}
	}

	async function load(item: Item, signal: AbortSignal) {
		const ink = await fetchInk(fileOf(item.name), signal).catch(error => signal.aborted ? undefined : refresh(error))
		return signal.aborted ? undefined : ink
	}

	function put(item: Item, ink: Ink) {
		on = { item, ink }
		elements.stage.replaceChildren(ink.svg, ink.wipe)
	}

	function measure() {
		const { item, ink } = on!
		const full = boardBox(item)
		places = { from: current && cardOf(current)?.getBoundingClientRect(), full, bar: barHeight() }
		// At its final size, so that its pixels are made once and only scaled while it moves.
		for (const layer of [ink.svg, ink.wipe]) {
			layer.style.width = `${item.width * full.scale}px`
			layer.style.height = `${item.height * full.scale}px`
		}
	}

	/** Places the sheet and the drawing between the card and the full screen. */
	function paint(now: number) {
		zoom = now
		const { board, sheet, stage } = elements
		const { item, ink } = on!
		const { from, full, bar } = places
		const place = (x: number, y: number, scale: number) => { ink.svg.style.transform = ink.wipe.style.transform = `translate(${x}px, ${y}px) scale(${scale})` }
		if (calm() || !from) {
			board.style.opacity = String(now)
			sheet.style.transform = stage.style.clipPath = board.style.clipPath = ''
			return place(full.x, full.y, 1)
		}
		const part = now < .5 ? 4 * now ** 3 : 1 - (2 - 2 * now) ** 3 / 2
		const mix = (a: number, b: number) => a + (b - a) * part
		const small = from.width * shareOf(item) / item.width
		const [x, y, width, height] = [mix(from.x, 0), mix(from.y, 0), mix(from.width, full.width), mix(from.height, full.height)]
		sheet.style.transform = `translate(${x}px, ${y}px) scale(${width / full.width}, ${height / full.height})`
		place(mix(from.x + (from.width - item.width * small) / 2, full.x), mix(from.y + (from.height - item.height * small) / 2, full.y), mix(small, full.scale) / full.scale)
		// Ink and eraser stay on the card, and the card comes out from under the bar.
		stage.style.clipPath = now === 1 ? '' : `inset(${y}px ${full.width - x - width}px ${full.height - y - height}px ${x}px)`
		board.style.clipPath = now === 1 ? '' : `inset(${mix(bar, 0)}px 0 0)`
	}

	return {
		phase,
		show,

		attach(parts: Elements) {
			elements = parts
			if (open) void start(open)
			const controller = new AbortController()
			addEventListener('resize', () => { if (!on || zoom !== 1) return
				measure()
				paint(1)
			}, { signal: controller.signal })
			return () => controller.abort()
		},

		/** Draws a drawing in its card, where the server put its strokes. */
		async greet(card: HTMLElement, item: Item, signal: AbortSignal) {
			if (calm()) return
			const ink = new Ink(card.querySelector('svg')!)
			const stopped = new AbortController()
			greeting = { item, ink, stop() { stopped.abort(); ink.finish(); greeting = undefined } }
			ink.clear()
			ink.svg.style.animation = 'none' // no need to appear on its own any more
			const watcher = new IntersectionObserver(([card]) => { ink.paused = !card!.isIntersecting })
			watcher.observe(card)
			await ink.draw(AbortSignal.any([signal, stopped.signal]))
			watcher.disconnect()
			greeting?.stop()
		},
	}
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const barHeight = () => document.querySelector<HTMLElement>('.bar')!.offsetHeight

/** The card of a drawing, unless the filter hides it. */
const cardOf = (item: Item) => document.querySelector<HTMLElement>(`.card:not([hidden])[href="${CSS.escape(drawingHref(item.name))}"]`)

/** The card on the board leaves an empty place on the wall. */
function lift(item: Item | undefined) {
	document.querySelector('.card.lifted')?.classList.remove('lifted')
	if (item) cardOf(item)?.classList.add('lifted')
}

/** Brings the wall behind the board to the right place, so that closing lands on the card. */
function reveal(item: Item, always = false) {
	const box = cardOf(item)?.getBoundingClientRect()
	if (!box || !always && box.top >= barHeight() && box.bottom <= innerHeight) return
	scrollBy({ top: (box.top + box.bottom - innerHeight - barHeight()) / 2, behavior: 'instant' })
}

function boardBox(item: Item) {
	const { clientWidth: width, clientHeight: height } = document.documentElement
	const small = width < 760
	const [top, bottom, side] = small ? [60, 76, 18] : [60, 60, 84]
	const [roomX, roomY] = [width - side * 2, height - top - bottom]
	const scale = Math.min(.00135 * height, roomX / item.width, roomY / item.height)
	// On whole pixels, or a layer looks soft on ordinary screens.
	return { x: Math.round((width - item.width * scale) / 2), y: Math.round(top + (roomY - item.height * scale) / 2), scale, width, height }
}

/** A drawing is missing, most likely because the site was updated since this page loaded. */
function refresh(_error: unknown) {
	location.reload()
	return undefined
}

async function tween(length: number, from: number, to: number, signal: AbortSignal, paint: (now: number) => void) {
	const start = performance.now()
	const time = Math.max(1, length * Math.abs(to - from))
	for (let part = 0; part < 1;) {
		part = Math.min(1, Math.max(0, (await new Promise(requestAnimationFrame) - start) / time))
		if (signal.aborted) return false
		paint(from + (to - from) * part)
	}
	return true
}
