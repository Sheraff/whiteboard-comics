import { renderAsync } from '@resvg/resvg-js'

/** The size chat apps and social sites expect next to a link. */
export const [WIDTH, HEIGHT] = [1200, 630]
const [MARGIN_X, MARGIN_Y] = [60, 45]

// Browsers take every stroke to be 1 long (pathLength), but the renderer here needs real lengths.
const readLength = (tag: string) => Number(tag.match(/ data-l="([\d.]+)"/)?.[1])

const readTime = (line: string) => line.match(/ data-t="(\d+) (\d+)"/)?.slice(1).map(Number) as [start: number, length: number] | undefined

/**
 * Turns a finished drawing into pictures of itself, at any moment of its timeline. The site only needs the
 * last one, for its share images. Bloodink, which makes the animations, is tested against the others.
 */
export function framesOf(svg: string) {
	const pens = new Map([...svg.matchAll(/<path id="([^"]+)"[^>]*>/g)].map(([tag, id]) => [id!, readLength(tag)]))
	const lines = svg
		.replace(/<g class="text"[\s\S]*?<\/g>/, '')
		.replace(/<path class="eraser"[^>]*>/, '')
		.replace(/ width="[^"]*" height="[^"]*"/, ` x="${MARGIN_X}" y="${MARGIN_Y}" width="${WIDTH - MARGIN_X * 2}" height="${HEIGHT - MARGIN_Y * 2}"`)
		.split('\n')
		.map(line => {
			const time = readTime(line)
			const pen = line.match(/ href="#([^"]+)"/)?.[1]
			const length = pen ? pens.get(pen)! : readLength(line)
			if (time && !line.includes('data-fill') && !(length >= 0)) throw new Error(`a stroke has no length: ${line.slice(0, 80)}`)
			return { line, time, length }
		})

	return {
		duration: Math.max(...lines.map(({ time }) => time ? time[0] + time[1] : 0)),

		/** Mirrors Ink.seek in src/ink.ts. So does Bloodink. */
		at(now = Infinity) {
			const drawn = lines.map(({ line, time, length }) => {
				if (!time || now >= time[0] + time[1]) return line
				if (now < time[0]) return ''
				const part = 1 - (1 - (now - time[0]) / time[1]) ** 2
				return line.replace(' data-t', line.includes('data-fill') ? ` opacity="${part}" data-t` : ` stroke-dasharray="${part * length} ${length * 2 + 20}" data-t`)
			})
			return renderAsync(
				`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}"><rect width="100%" height="100%" fill="#fff"/>${drawn.join('\n')}</svg>`,
				{ font: { loadSystemFonts: false } },
			)
		},
	}
}
