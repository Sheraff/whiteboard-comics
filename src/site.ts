import { getRequestEvent, isServer } from '@solidjs/web'
import { createContext, createMemo, createSignal, flush, onSettled } from 'solid-js'
import { about, drawings, type Item } from './drawings.ts'
import { parse, type Route } from './routes.ts'
import { createScene } from './scene.ts'
import { slide } from './slide.ts'

/** Enough for a 27-inch screen. */
const FIRST_SCREEN = 40

/** The address bar is the state: everything here follows from it. */
export function createSite() {
	const start = new URL(isServer ? getRequestEvent()!.request.url : location.href)
	const [url, setUrl] = createSignal(start)
	const route = createMemo(() => parse(url()))

	/** The drawing on the board, if any. */
	const open = createMemo(() => itemOf(route()))

	/** The colour of the last drawing that was open. */
	const pen = createMemo<string | undefined>(previous => open()?.pen ?? previous)

	/** The filter, which stays in place while one of its drawings is open. */
	const tag = createMemo<string | undefined>(previous => {
		const now = route()
		if (now.page === 'wall') return now.tag
		return previous && open()?.tags?.includes(previous) ? previous : undefined
	})
	const listed = createMemo(() => listedFor(tag()))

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
		/** The cards that came inside the page, because they are likely on the first screen. */
		inPage: new Set<Item>(arrival.page === 'wall' ? listedFor(arrival.tag).slice(0, FIRST_SCREEN) : []),
		route,
		open,
		pen,
		tag,
		listed,
		newer: () => listed()[position() - 1],
		older: () => position() < 0 ? undefined : listed()[position() + 1],
		scene,
		/** The drawing this page was opened on. */
		first,
		/** The drawing that draws itself when someone lands on the wall. */
		greeting: arrival.page === 'wall' ? listedFor(arrival.tag)[0] : undefined,
	}
}

const listedFor = (tag: string | undefined) => tag ? drawings.filter(drawing => drawing.tags.includes(tag)) : drawings

const itemOf = (route: Route): Item | undefined => route.page === 'drawing' ? route.drawing : route.page === 'about' ? about : undefined

export const SiteContext = createContext<ReturnType<typeof createSite>>()
