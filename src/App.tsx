import { httpStatus, useHead, type HeadTag } from '@solidjs/web'
import { createMemo, Show } from 'solid-js'
import Bar from './Bar.tsx'
import Board from './Board.tsx'
import { fileOf } from './drawings.ts'
import { metaOf, NAME, shareImage } from './meta.ts'
import { createSite, SiteContext } from './site.ts'
import Wall from './Wall.tsx'

const animations = import.meta.env.SSR ? await import('./animations.ts') : undefined

export default function App() {
	const site = createSite()
	const meta = createMemo(() => metaOf(site.route()))
	// Someone followed a link to a drawing: fetch its strokes along with the script.
	if (site.first) useHead({ tag: 'link', props: { rel: 'preload', as: 'fetch', crossorigin: 'anonymous', href: fileOf(site.first.name) } })
	useHead(() => [
		{ tag: 'title', props: { children: meta().title } },
		{ tag: 'meta', props: { name: 'description', content: meta().description } },
		{ tag: 'link', props: { rel: 'canonical', href: meta().url } },
		{ tag: 'meta', props: { property: 'og:site_name', content: NAME } },
		{ tag: 'meta', props: { property: 'og:type', content: 'website' } },
		{ tag: 'meta', props: { property: 'og:title', content: meta().title } },
		{ tag: 'meta', props: { property: 'og:description', content: meta().description } },
		{ tag: 'meta', props: { property: 'og:url', content: meta().url } },
		{ tag: 'meta', props: { name: 'twitter:card', content: 'summary_large_image' } },
	])
	// Only read by the apps where a link is shared, straight from the server.
	if (import.meta.env.SSR) useHead(() => picture(meta().drawing))
	return (
		<SiteContext value={site}>
			<Show when={site.route().page !== 'missing'} fallback={<Missing />}>
				<div inert={site.scene.phase() !== 'closed'}>
					<Bar />
					<Wall />
				</div>
				<Board />
			</Show>
		</SiteContext>
	)
}

function Missing() {
	httpStatus(404)
	return (
		<>
			<Bar />
			<main class="missing">
				<h1>Nothing has been drawn here</h1>
				<p><a href="/">See all the graphs</a></p>
			</main>
		</>
	)
}

/** A GIF for apps that animate pictures, an MP4 for iMessage, and a still for as long as there are none. */
function picture(name: string): HeadTag[] {
	const property = (property: string, content: string): HeadTag => ({ tag: 'meta', props: { property, content } })
	const animation = animations?.animationOf(name)
	return [
		property('og:image', animation?.gif ?? shareImage(name)),
		property('og:image:type', animation ? 'image/gif' : 'image/png'),
		property('og:image:width', '1200'),
		property('og:image:height', '630'),
		...animation ? [
			property('og:video', animation.mp4),
			property('og:video:type', 'video/mp4'),
			property('og:video:width', '1200'),
			property('og:video:height', '630'),
		] : [],
	]
}
