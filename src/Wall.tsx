import { createSignal, For, onSettled, Show, useContext } from 'solid-js'
import { about, drawings, fileOf, readable, shareOf, type Item } from './drawings.ts'
import { InPage, Letters, lighten, lightenCard } from './InPage.tsx'
import { drawingHref } from './routes.ts'
import { SiteContext } from './site.ts'

export default function Wall() {
	const site = useContext(SiteContext)
	onSettled(() => {
		const controller = new AbortController()
		void lighten(controller.signal)
		return () => controller.abort()
	})
	return (
		<main class="wall">
			<Show when={site.inPage.size}><Letters /></Show>
			<div class="grid">
				<For each={drawings}>
					{drawing => <Card item={drawing} label={readable(drawing.name)} hidden={!site.listed().includes(drawing)} greets={drawing === site.greeting} />}
				</For>
				{/* Like a signature: for whoever went through them all. */}
				<Card item={about} label="About this site" hidden={site.tag() !== undefined} />
			</div>
		</main>
	)
}

function Card(props: { item: Item, label: string, hidden: boolean, greets?: boolean }) {
	const { scene, inPage } = useContext(SiteContext)
	const [greeting, setGreeting] = createSignal(() => props.greets)
	let card!: HTMLAnchorElement

	onSettled(() => {
		if (!props.greets) return
		const controller = new AbortController()
		void scene.greet(card, props.item, controller.signal).then(async () => {
			setGreeting(false)
			const drawing = card.querySelector('.complete')
			if (drawing && !controller.signal.aborted) await lightenCard(drawing)
		})
		return () => controller.abort()
	})

	return (
		<a
			ref={card}
			class={['card', { featured: props.item.featured, greeting: greeting() }]}
			href={drawingHref(props.item.name)}
			hidden={props.hidden}
			style={{ '--share': `${(shareOf(props.item) * 100).toFixed(2)}%` }}
		>
			<Show
				when={inPage.has(props.item)}
				fallback={<img src={fileOf(props.item.name)} width={props.item.width} height={props.item.height} alt={props.label} loading="lazy" />}
			>
				<InPage item={props.item} label={props.label} complete={props.greets} />
			</Show>
		</a>
	)
}
