import { httpStatus } from '@solidjs/web'
import { Show } from 'solid-js'
import Bar from './Bar.tsx'
import { createSite, SiteContext } from './site.ts'
import Wall from './Wall.tsx'

export default function App() {
	const site = createSite()
	return (
		<SiteContext value={site}>
			<Bar />
			<Show when={site.route().page !== 'missing'} fallback={<Missing />}>
				<Wall />
			</Show>
		</SiteContext>
	)
}

function Missing() {
	httpStatus(404)
	return (
		<main class="missing">
			<h1>Nothing has been drawn here</h1>
			<p><a href="/">See all the graphs</a></p>
		</main>
	)
}
