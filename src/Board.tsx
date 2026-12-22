import { createEffect, createMemo, onSettled, Show, useContext } from 'solid-js'
import { fileOf, readable, type Item } from './drawings.ts'
import { drawingHref, wallHref } from './routes.ts'
import { SiteContext } from './site.ts'

/** Keys that would scroll the wall behind the board. */
const scrolls = new Set([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'])

export default function Board() {
	const site = useContext(SiteContext)
	const { scene } = site
	let board!: HTMLElement, sheet!: HTMLDivElement, stage!: HTMLDivElement

	/** Still the last drawing while the board shrinks back. */
	const item = createMemo<Item | undefined>(previous => site.open() ?? previous)
	const name = () => item()?.name === 'about' ? 'About Whiteboard Comics' : readable(item()?.name ?? '')

	const go = (to: Item | undefined) => to && navigation.navigate(drawingHref(to.name))
	const close = () => navigation.navigate(wallHref(site.tag()))

	onSettled(() => scene.attach({ board, sheet, stage }))
	createEffect(() => site.open(), scene.show, { defer: true })
	createEffect(() => scene.phase() !== 'closed', open => { if (open) board.focus({ preventScroll: true }) })

	const onKeyDown = (event: KeyboardEvent) => {
		if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
		if (scrolls.has(event.key) && !(event.target as Element).closest('a')) event.preventDefault()
		if (event.key === 'Escape') close()
		if (event.key === 'ArrowLeft') go(site.newer())
		if (event.key === 'ArrowRight') go(site.older())
	}

	let touch: PointerEvent | undefined
	const onPointerUp = (event: PointerEvent) => {
		if (!touch) return
		const [x, y] = [event.clientX - touch.clientX, event.clientY - touch.clientY]
		touch = undefined
		if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.5) go(x < 0 ? site.older() : site.newer())
	}

	return (
		<section
			ref={board}
			class={['board', { ready: scene.phase() === 'ready' }]}
			hidden={scene.phase() === 'closed'}
			role="dialog"
			aria-modal="true"
			aria-label={name()}
			tabindex="-1"
			onKeyDown={onKeyDown}
			onPointerDown={event => { touch = event.isPrimary && event.pointerType === 'touch' ? event : undefined }}
			onPointerUp={onPointerUp}
		>
			<div ref={sheet} class="sheet" />
			<div ref={stage} class="stage">
				{/* Until the drawing starts, or for good without JavaScript. */}
				<Show when={site.first}>{first => <img src={fileOf(first().name)} width={first().width} height={first().height} alt="" />}</Show>
			</div>
			<a class="icon close" href={wallHref(site.tag())} aria-label="Close">
				<svg viewBox="0 0 24 24"><path d="M4 4.6 20 20M19.6 4 4.4 20" /></svg>
			</a>
			<Show when={site.newer()}>
				{newer => <Neighbour item={newer()} side="newer" label="Newer graph" path="M15.6 3.4 7 12.2l8.8 8.6" />}
			</Show>
			<Show when={site.older()}>
				{older => <Neighbour item={older()} side="older" label="Older graph" path="M8.4 3.4 17 12.2l-8.8 8.6" />}
			</Show>
			<p class="credit">
				<Show when={item()?.credit}>
					{credit => (
						<>
							{credit().text}{' '}
							<Show when={credit().source} fallback={credit().author}>
								{source => <a href={source()} target="_blank" rel="noopener">{credit().author}</a>}
							</Show>
						</>
					)}
				</Show>
				<Show when={item()?.name === 'about'}>
					<span>
						<a href="https://github.com/Sheraff/whiteboard-comics/issues" target="_blank" rel="noopener">suggest a graph</a>
						{' or '}
						<a href="/rss">follow along</a>
					</span>
				</Show>
			</p>
		</section>
	)
}

function Neighbour(props: { item: Item, side: string, label: string, path: string }) {
	return (
		<>
			<a class={['icon', props.side]} href={drawingHref(props.item.name)} aria-label={props.label}>
				<svg viewBox="0 0 24 24"><path d={props.path} /></svg>
			</a>
			<link rel="prefetch" href={fileOf(props.item.name)} />
		</>
	)
}
