import { createEffect, For, Show, useContext } from 'solid-js'
import { drawings, tags } from './drawings.ts'
import Logo from './Logo.tsx'
import { wallHref } from './routes.ts'
import { SiteContext } from './site.ts'

export default function Bar() {
	const site = useContext(SiteContext)
	let menu!: HTMLElement
	// Together with the cards, not before them: see "Cards slide" in styles.css.
	createEffect(() => site.tag(), () => menu.hidePopover(), { defer: true })
	return (
		<header class="bar">
			<a href="/" aria-label="Whiteboard Comics, all graphs"><Logo pen={site.pen()} /></a>
			<div class="filter">
				<button popovertarget="tags">
					<Show when={site.tag()} fallback="all graphs">{tag => <>{tag()} {site.listed().length}</>}</Show>
				</button>
				<Show when={site.tag()}>
					<a class="clear" href="/" aria-label="Clear the filter">✕</a>
				</Show>
			</div>
			<nav ref={menu} id="tags" popover="auto" aria-label="Filter by tag" onClick={event => event.target.closest('a[aria-current]') && menu.hidePopover()}>
				<div>
					<Tag count={drawings.length} />
					<For each={tags}>{({ tag, count }) => <Tag tag={tag} count={count} />}</For>
				</div>
			</nav>
		</header>
	)
}

function Tag(props: { tag?: string, count: number }) {
	const site = useContext(SiteContext)
	return (
		<a class="tag" href={wallHref(props.tag)} aria-current={site.tag() === props.tag ? 'true' : undefined}>
			{props.tag ?? 'all'} <small>{props.count}</small>
		</a>
	)
}
