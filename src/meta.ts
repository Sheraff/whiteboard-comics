import { about, drawings, readable, type Item } from './drawings.ts'
import { drawingHref, wallHref, type Route } from './routes.ts'

export const ORIGIN = 'https://comics.sheraff.dev'
export const NAME = 'Whiteboard Comics'
const DESCRIPTION = 'Animated graphs about life, depression, relationships, existential crises and being human'

export type Meta = { title: string, description: string, url: string, /** The drawing to show with a link. */ drawing: string }

export const shareImage = (name: string) => `${ORIGIN}/share${drawingHref(name)}.png`
export const addressOf = (item: Item) => ORIGIN + drawingHref(item.name)

/** "A graph about morality and work life. Inspired by Indexed." */
export function describe({ tags = [], credit }: Item) {
	const topics = tags.filter(tag => tag !== 'miscellaneous')
	const about = topics.length ? ` about ${new Intl.ListFormat('en-GB').format(topics)}` : ''
	return `A graph${about}, drawn on a whiteboard.${credit ? ` ${credit.text} ${credit.author}.` : ''}`
}

/** What a page says about itself to browsers, search engines and chat apps. */
export function metaOf(route: Route): Meta {
	switch (route.page) {
		case 'drawing': return {
			title: `${readable(route.drawing.name)} · ${NAME}`,
			description: describe(route.drawing),
			url: addressOf(route.drawing),
			drawing: route.drawing.name,
		}
		case 'about': return { title: `About · ${NAME}`, description: DESCRIPTION, url: addressOf(about), drawing: 'about' }
		case 'missing': return { title: `Nothing here · ${NAME}`, description: DESCRIPTION, url: ORIGIN, drawing: drawings[0]!.name }
		case 'wall': return {
			title: route.tag ? `Graphs about ${route.tag} · ${NAME}` : NAME,
			description: DESCRIPTION,
			url: ORIGIN + wallHref(route.tag),
			drawing: drawings.find(({ tags }) => !route.tag || tags.includes(route.tag))!.name,
		}
	}
}
