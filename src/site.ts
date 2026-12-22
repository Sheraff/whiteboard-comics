import { getRequestEvent, isServer } from '@solidjs/web'
import { createContext, createMemo, createSignal, flush, onSettled } from 'solid-js'
import { drawings } from './drawings.ts'
import { parse } from './routes.ts'
import { slide } from './slide.ts'

/** The address bar is the state: everything here follows from it. */
export function createSite() {
	const start = new URL(isServer ? getRequestEvent()!.request.url : location.href)
	const [url, setUrl] = createSignal(start)
	const route = createMemo(() => parse(url()))

	/** The filter, which stays in place while a drawing is open. */
	const tag = createMemo<string | undefined>(previous => {
		const now = route()
		return now.page === 'wall' ? now.tag : previous
	})
	const listed = createMemo(() => {
		const wanted = tag()
		return wanted ? drawings.filter(drawing => drawing.tags.includes(wanted)) : drawings
	})

	onSettled(() => {
		const controller = new AbortController()
		navigation.addEventListener('navigate', event => {
			const next = new URL(event.destination.url)
			if (!event.canIntercept || event.hashChange || event.downloadRequest !== null || event.formData) return
			if (parse(next).page !== 'wall' || route().page !== 'wall') return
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

	const first = parse(start)
	return {
		route,
		tag,
		listed,
		/** The drawing that draws itself when someone lands on the wall. */
		greeting: first.page === 'wall' ? drawings.find(drawing => !first.tag || drawing.tags.includes(first.tag)) : undefined,
	}
}

export const SiteContext = createContext<ReturnType<typeof createSite>>()
