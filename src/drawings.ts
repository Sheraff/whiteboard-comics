import type { Drawing, Index } from '../scripts/drawings.ts'
import index from '../drawings/ready/index.json'

const files = import.meta.glob<string>('../drawings/ready/*.svg', { query: '?url', import: 'default', eager: true })

export type { Drawing }

/** Every drawing, newest first. */
export const { drawings, about } = index as Index

/** The address of a drawing's finished file. */
export const fileOf = (name: string) => files[`../drawings/ready/${name}.svg`]!

const byName = new Map(drawings.map(drawing => [drawing.name, drawing]))
export const findDrawing = (name: string) => byName.get(name)

export const readable = (name: string) => {
	const spaced = name.replaceAll('_', ' ').replaceAll(',', ', ').replace(/\s*([≠=⋂∩∪→><×])\s*/g, ' $1 ').trim()
	return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

/** Tags with their number of drawings, most used first. "miscellaneous" says nothing, so it is not offered. */
export const tags = [...Map.groupBy(drawings.flatMap(drawing => drawing.tags), tag => tag)]
	.map(([tag, uses]) => ({ tag, count: uses.length }))
	.filter(({ tag }) => tag !== 'miscellaneous')
	.sort((a, b) => b.count - a.count)

const knownTags = new Set(tags.map(({ tag }) => tag))
export const findTag = (tag: string | null) => tag !== null && knownTags.has(tag) ? tag : undefined
