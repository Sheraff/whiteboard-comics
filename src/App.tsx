import { httpStatus, useHead } from '@solidjs/web'
import { createMemo, Show } from 'solid-js'
import Bar from './Bar.tsx'
import Board from './Board.tsx'
import { fileOf } from './drawings.ts'
import { metaOf, NAME } from './meta.ts'
import { createSite, SiteContext } from './site.ts'
import Wall from './Wall.tsx'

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
		{ tag: 'meta', props: { property: 'og:image', content: meta().image } },
		{ tag: 'meta', props: { property: 'og:image:width', content: '1200' } },
		{ tag: 'meta', props: { property: 'og:image:height', content: '630' } },
		{ tag: 'meta', props: { name: 'twitter:card', content: 'summary_large_image' } },
	])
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
