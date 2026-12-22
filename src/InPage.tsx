import { NoHydration } from 'solid-js'
import type { InPage as Data } from '../scripts/drawings.ts'
import { fileOf, type Item } from './drawings.ts'

// Only the server has this: the browser gets the result inside the page, and none of the code or data.
const page = import.meta.env.SSR ? (await import('../drawings/ready/page.json')).default as Data : undefined

/** The shapes of all letters, which the cards below refer to. */
export function Letters() {
	return (
		<NoHydration>
			<svg class="letters" aria-hidden="true"><defs innerHTML={page?.alphabet} /></svg>
		</NoHydration>
	)
}

/** A drawing that came with the page, so that its card is never empty. */
export function InPage(props: { item: Item, label: string, complete?: boolean }) {
	return (
		<NoHydration>
			{props.complete
				? <span class="complete" role="img" aria-label={props.label} innerHTML={page?.greetings[props.item.name]} />
				: (
					<svg
						class="light"
						viewBox={`0 0 ${props.item.width} ${props.item.height}`}
						role="img"
						aria-label={props.label}
						fill="none"
						stroke-linecap="round"
						stroke-linejoin="round"
						innerHTML={page?.cards[props.item.name]}
					/>
				)}
			{/* The complete file, for when the card is opened. */}
			<link rel="prefetch" href={fileOf(props.item.name)} />
		</NoHydration>
	)
}

const idle = () => new Promise(resolve => requestIdleCallback(resolve))

/**
 * The drawings inside the page made the first paint possible, but they are
 * thousands of elements. Once the page is quiet, each becomes a single image.
 */
export async function lighten(signal: AbortSignal) {
	await idle()
	for (const svg of document.querySelectorAll<SVGSVGElement>('.card > svg.light')) {
		await lightenCard(svg)
		await idle()
		if (signal.aborted) return
	}
	document.querySelector('.letters')?.remove()
}

export async function lightenCard(drawing: Element) {
	const ahead = drawing.nextElementSibling as HTMLLinkElement
	const { width, height } = (drawing.matches('svg') ? drawing as SVGSVGElement : drawing.querySelector('svg')!).viewBox.baseVal
	const image = Object.assign(new Image(width, height), { src: ahead.href, alt: drawing.ariaLabel ?? '' })
	try { await image.decode() }
	catch { return } // offline, or the site was updated: what is there is fine
	drawing.replaceWith(image)
	ahead.remove()
}
