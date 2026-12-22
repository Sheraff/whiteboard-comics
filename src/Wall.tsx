import { createSignal, For, onSettled, Show, useContext } from 'solid-js'
import { about, drawings, fileOf, readable, type Drawing } from './drawings.ts'
import { fetchInk } from './ink.ts'
import { drawingHref } from './routes.ts'
import { SiteContext } from './site.ts'

const ABOUT_AFTER = drawings[3]

export default function Wall() {
	const site = useContext(SiteContext)
	return (
		<main class="wall">
			<div class="grid">
				<For each={drawings}>
					{drawing => (
						<>
							<Card drawing={drawing} hidden={!site.listed().includes(drawing)} greets={drawing === site.greeting} />
							<Show when={drawing === ABOUT_AFTER}>
								<a class="card" href="/about" hidden={site.tag() !== undefined} style={{ '--share': share(about) }}>
									<img src={fileOf('about')} width={about.width} height={about.height} alt="About this site" loading="lazy" />
								</a>
							</Show>
						</>
					)}
				</For>
			</div>
		</main>
	)
}

function Card(props: { drawing: Drawing, hidden: boolean, greets: boolean }) {
	const [greeting, setGreeting] = createSignal(() => props.greets)
	let card!: HTMLAnchorElement

	onSettled(() => {
		if (!props.greets) return
		const controller = new AbortController()
		drawItself(card, fileOf(props.drawing.name), controller.signal).finally(() => setGreeting(false))
		return () => controller.abort()
	})

	return (
		<a
			ref={card}
			class={['card', { featured: props.drawing.featured, greeting: greeting() }]}
			href={drawingHref(props.drawing.name)}
			hidden={props.hidden}
			style={{ '--share': share(props.drawing) }}
		>
			<img
				src={fileOf(props.drawing.name)}
				width={props.drawing.width}
				height={props.drawing.height}
				alt={readable(props.drawing.name)}
				loading={props.greets ? 'eager' : 'lazy'}
			/>
		</a>
	)
}

/** Drawings keep their relative size: 1000 units would fill 126% of a card. */
const share = ({ width, height }: { width: number, height: number }) => `${Math.min(.126 * width, 90, 90 * width / height).toFixed(2)}%`

/** Plays a drawing on top of its hidden image, then leaves. */
async function drawItself(card: HTMLElement, file: string, signal: AbortSignal) {
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
	const ink = await fetchInk(file, signal)
	ink.svg.ariaHidden = 'true'
	ink.clear()
	card.append(ink.svg)
	await ink.draw(signal)
	ink.svg.remove()
}
