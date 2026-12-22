type Stroke = { element: SVGElement, start: number, end: number, filled: boolean }

/** Plays the timeline that `pnpm drawings` wrote into a finished SVG. */
export class Ink {
	readonly svg: SVGSVGElement
	/** The eraser is a separate picture on top, so that wiping never redraws the ink below. */
	readonly wipe: SVGSVGElement
	/** Stops the pen for as long as nobody can see it. */
	paused = false
	readonly total: number
	#strokes: Stroke[]
	#next = 0
	#at = 0
	#wiped = 0
	#eraser: SVGElement

	constructor(svg: SVGSVGElement) {
		this.svg = svg
		this.#strokes = [...svg.querySelectorAll<SVGElement>('[data-t]')].map(element => {
			const [start = 0, length = 0] = element.dataset.t!.split(' ').map(Number)
			return { element, start, end: start + length, filled: 'fill' in element.dataset }
		})
		this.wipe = svg.cloneNode() as SVGSVGElement
		this.wipe.classList.add('wipe')
		this.#eraser = svg.querySelector<SVGElement>('.eraser')!
		this.wipe.append(this.#eraser)
		this.total = this.#strokes.at(-1)?.end ?? 0
	}

	/** An empty board. */
	clear() {
		for (const { element } of this.#strokes) element.style.visibility = 'hidden'
		this.#at = this.#next = 0
		this.erase(0)
	}

	/** The finished drawing. */
	finish() {
		for (const { element } of this.#strokes) element.removeAttribute('style')
		this.#at = this.total
		this.#next = this.#strokes.length
		this.erase(0)
	}

	get at() { return this.#at }
	get wiped() { return this.#wiped }

	/** Rubs out part of the drawing, from 0 to 1. Leaves a damp smear that dries to clean white. */
	erase(part: number) {
		this.#wiped = part
		this.#eraser.setAttribute('visibility', part ? 'visible' : 'hidden')
		this.#eraser.style.strokeDasharray = `${part} 2`
		this.#eraser.style.stroke = `color-mix(in srgb, #fff ${part * 100}%, #ececf0)`
	}

	/** Moves the pen forward to a moment on the timeline, in ms. */
	seek(at: number) {
		this.#at = Math.min(this.total, at)
		for (; this.#next < this.#strokes.length; this.#next++) {
			const { element, start, end, filled } = this.#strokes[this.#next]!
			if (this.#at < start) return
			if (this.#at < end) {
				const part = 1 - (1 - (this.#at - start) / (end - start)) ** 2
				element.style.visibility = 'visible'
				if (filled) element.style.opacity = String(part)
				else element.style.strokeDasharray = `${part} 2` // every stroke has pathLength="1"
				return
			}
			element.removeAttribute('style')
		}
	}

	/** Draws from where the pen is to the end, unless stopped. */
	async draw(signal: AbortSignal) {
		let last = performance.now()
		while (this.#next < this.#strokes.length) {
			const now = await new Promise(requestAnimationFrame)
			if (signal.aborted) return
			// A hidden tab pauses the pen instead of skipping ahead.
			if (!this.paused) this.seek(this.#at + Math.min(64, Math.max(0, now - last)))
			last = now
		}
	}
}

/** Fetches a finished drawing as an element that can be animated. */
export async function fetchInk(file: string, signal?: AbortSignal) {
	const response = await fetch(file, { signal })
	if (!response.ok) throw new Error(`${response.status} ${file}`)
	const { documentElement } = new DOMParser().parseFromString(await response.text(), 'image/svg+xml')
	const ink = new Ink(document.importNode(documentElement, true) as unknown as SVGSVGElement)
	ink.finish()
	return ink
}
