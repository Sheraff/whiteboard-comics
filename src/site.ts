import { getRequestEvent, isServer } from '@solidjs/web'
import { createContext, createMemo, createSignal, flush, onSettled } from 'solid-js'
import { about, drawings, type Item } from './drawings.ts'
import { parse, type Route } from './routes.ts'
import { createScene } from './scene.ts'
import { slide } from './slide.ts'

/** The address bar is the state: everything here follows from it. */
export function createSite() {
	const start = new URL(isServer ? getRequestEvent()!.request.url : location.href)
	const [url, setUrl] = createSignal(start)
	const route = createMemo(() => parse(url()))

	/** The drawing on the board, if any. */
	const open = createMemo(() => itemOf(route()))

	/** The filter, which stays in place while one of its drawings is open. */
	const tag = createMemo<string | undefined>(previous => {
		const now = route()
		if (now.page === 'wall') return now.tag
		return previous && open()?.tags?.includes(previous) ? previous : undefined
	})
	const listed = createMemo(() => {
		const wanted = tag()
		return wanted ? drawings.filter(drawing => drawing.tags.includes(wanted)) : drawings
	})

	const position = createMemo(() => listed().findIndex(drawing => drawing === open()))
	const first = itemOf(parse(start))
	const scene = createScene(first)

	onSettled(() => {
		const controller = new AbortController()
		navigation.addEventListener('navigate', event => {
			const next = new URL(event.destination.url)
			if (!event.canIntercept || event.hashChange || event.downloadRequest !== null || event.formData) return
			if (parse(next).page === 'missing' || route().page === 'missing') return
			if (parse(next).page !== 'wall' || route().page !== 'wall') {
				event.intercept({ scroll: 'manual', focusReset: 'manual', handler: async () => { setUrl(next) } })
				return
			}
			const same = next.href === url().href
			event.intercept({
				scroll: 'manual',
				async handler() {
					if (same) return scrollTo({ top: 0, behavior: 'smooth' })
					await slide(() => {
						setUrl(next)
						flush()
						event.scroll()
					})
				},
			})
		}, { signal: controller.signal })
		return () => controller.abort()
	})

	const arrival = parse(start)
	return {
		route,
		open,
		tag,
		listed,
		newer: () => listed()[position() - 1],
		older: () => position() < 0 ? undefined : listed()[position() + 1],
		scene,
		/** The drawing this page was opened on. */
		first,
		/** The drawing that draws itself when someone lands on the wall. */
		greeting: arrival.page === 'wall' ? drawings.find(drawing => !arrival.tag || drawing.tags.includes(arrival.tag)) : undefined,
	}
}

const itemOf = (route: Route): Item | undefined => route.page === 'drawing' ? route.drawing : route.page === 'about' ? about : undefined

export const SiteContext = createContext<ReturnType<typeof createSite>>()
