// What `pnpm drawings` leaves in drawings/ready, besides the finished SVGs: index.json and page.json.
import type { Entry } from './list.ts'

/** What the site knows about a drawing without opening its file. */
export type Drawing = Entry & Facts
export type Index = { drawings: Drawing[], about: Facts }
/** What the server puts inside the page, so that the first cards need no request of their own. */
export type InPage = {
	/** The shape of every letter, shared by all cards. */
	alphabet: string
	/** Each drawing without its masks, timing and text. */
	cards: Record<string, string>
	/** The complete file of each drawing that can greet a visitor: the latest one, and the latest of each tag. */
	greetings: Record<string, string>
}
type Facts = {
	width: number
	height: number
	/** The first colour that isn't black, for the logo's arrow. */
	pen: string
}
