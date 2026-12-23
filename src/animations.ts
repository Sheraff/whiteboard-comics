import { existsSync, openAsBlob } from 'node:fs'
import { basename, join } from 'node:path'
import { fileOf } from './drawings.ts'
import { ORIGIN } from './meta.ts'

// Server only. The folder is filled by Bloodink, see server/start.ts, and may be emptied at any time.
const folder = process.env.ANIMATIONS
const types: Record<string, string> = { gif: 'image/gif', mp4: 'video/mp4' }

/**
 * The addresses of a drawing's animations, if they exist yet. They are named like
 * its finished file, after its content, so a corrected drawing gets new addresses.
 */
export function animationOf(name: string) {
	const id = basename(fileOf(name), '.svg')
	if (!folder || !existsSync(join(folder, `${id}.gif`))) return
	return { gif: `${ORIGIN}/animated/${id}.gif`, mp4: `${ORIGIN}/animated/${id}.mp4` }
}

export async function serveAnimation(path: string, range: string | null) {
	const [, file, type = ''] = path.match(/^\/animated\/([\w-]+\.(gif|mp4))$/) ?? []
	if (!folder || !file || !existsSync(join(folder, file))) return new Response('Not found', { status: 404 })
	const blob = await openAsBlob(join(folder, file), { type: types[type] })
	const headers = { 'content-type': types[type]!, 'cache-control': 'public, max-age=31536000, immutable', 'accept-ranges': 'bytes' }

	// Video players ask for a part first.
	const [, first, last] = range?.match(/^bytes=(\d+)-(\d*)$/) ?? []
	if (first === undefined) return new Response(blob, { headers: { ...headers, 'content-length': String(blob.size) } })
	const [start, end] = [Number(first), last ? Math.min(Number(last), blob.size - 1) : blob.size - 1]
	if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${blob.size}` } })
	return new Response(blob.slice(start, end + 1), {
		status: 206,
		headers: { ...headers, 'content-length': String(end - start + 1), 'content-range': `bytes ${start}-${end}/${blob.size}` },
	})
}
