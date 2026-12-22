let latest: ViewTransition | undefined

export const skipSlide = () => latest?.skipTransition()

/**
 * Applies a change to the wall and slides the cards to their new places.
 * Only cards on screen before or after take part: naming all of them costs Chrome over 100 ms.
 */
export async function slide(change: () => void) {
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) return change()
	const mark = () => {
		for (const card of document.querySelectorAll<HTMLElement>('.card:not([hidden])')) {
			const { top, bottom } = card.getBoundingClientRect()
			if (bottom < 0 || top > innerHeight) continue
			card.dataset.moving = ''
		}
	}
	mark()
	const transition = latest = document.startViewTransition(() => {
		change()
		mark()
	})
	transition.ready.catch(() => {}) // skipped by the next click
	await transition.finished
	if (latest === transition) for (const card of document.querySelectorAll<HTMLElement>('[data-moving]')) delete card.dataset.moving
}
