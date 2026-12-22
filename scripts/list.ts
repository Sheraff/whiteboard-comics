import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const drawings = join(import.meta.dirname, '../drawings')

export type Entry = {
	/** The equation, which is also the file name and the URL. */
	name: string
	/** YYYY-MM-DD */
	release: string
	tags: string[]
	/** Who the idea came from: "Inspired by" + "Indexed", usually with a link. */
	credit?: { text: string, author: string, source?: string }
	/** Gets a larger card on the wall. */
	featured: boolean
}

/** Reads drawings/list.tsv, newest first. */
export function readList(): Entry[] {
	const [head = '', ...lines] = readFileSync(join(drawings, 'list.tsv'), 'utf8').trimEnd().split('\n')
	const columns = head.split('\t')
	return lines.map((line, index) => {
		const cells = line.split('\t')
		const cell = (column: string) => cells[columns.indexOf(column)]?.trim() ?? ''
		const [name, release, author, source] = [cell('name'), cell('release'), cell('author'), cell('source')]
		if (!name || !/^\d{4}-\d\d-\d\d$/.test(release)) throw new Error(`list.tsv line ${index + 2}: a drawing needs a name and a date`)
		return {
			name,
			release,
			tags: cell('tags').split(',').map(tag => tag.trim()).filter(Boolean),
			...(author && { credit: { text: cell('credit'), author, ...(source && { source }) } }),
			featured: cell('featured') === 'yes',
		}
	}).sort((a, b) => b.release.localeCompare(a.release))
}
