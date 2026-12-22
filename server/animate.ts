// Makes the animations shown next to shared links: every drawing that has none
// yet gets a GIF, and an MP4 for iMessage. Runs in the background of the server.
//   node server/animate.ts <folder with finished drawings> <folder for animations>
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { framesOf, HEIGHT, WIDTH } from './frame.ts'

const FPS = 20
const HOLD = 3 // seconds on the finished drawing
const AT_ONCE = 4 // frames

const [from, to] = process.argv.slice(2)
if (!from || !to) throw new Error('usage: animate.ts <drawings> <animations>')

const missing = readdirSync(from).filter(file => file.endsWith('.svg') && !existsSync(join(to, file.replace('.svg', '.gif'))))
if (missing.length) {
	console.log(`animations: ${missing.length} to make`)
	const start = performance.now()
	const work = await mkdtemp(join(tmpdir(), 'animate-'))
	for (const file of missing) await animate(file, work)
	await rm(work, { recursive: true })
	console.log(`animations: done in ${Math.round((performance.now() - start) / 1000)} s`)
}

async function animate(file: string, work: string) {
	const name = basename(file, '.svg')
	const { duration, at } = framesOf(readFileSync(join(from!, file), 'utf8'))
	const finished = await at()
	await writeFile(join(work, 'finished.png'), finished.asPng())

	const encoder = spawn('ffmpeg', [
		'-loglevel', 'error', '-y',
		'-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', `${WIDTH}x${HEIGHT}`, '-framerate', String(FPS), '-i', 'pipe:0',
		'-i', join(work, 'finished.png'),
		// All colours are in the finished drawing, so it alone gives the palette.
		'-filter_complex', `[0]tpad=stop_mode=clone:stop_duration=${HOLD},split[a][b];[1]palettegen=max_colors=32:reserve_transparent=0[p];[a][p]paletteuse=dither=none:diff_mode=rectangle[gif];[b]format=yuv420p[mp4]`,
		'-map', '[gif]', '-loop', '0', join(work, 'out.gif'),
		'-map', '[mp4]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-tune', 'animation', '-movflags', '+faststart', join(work, 'out.mp4'),
	], { stdio: ['pipe', 'inherit', 'inherit'] })
	const closed = once(encoder, 'close')
	encoder.stdin.on('error', () => {}) // the exit code tells

	// The finished drawing comes first, for apps that show a single frame.
	const moments = [Infinity, ...Array.from({ length: Math.ceil(duration / 1000 * FPS) + 1 }, (_, i) => i * 1000 / FPS)]
	for (let i = 0; i < moments.length; i += AT_ONCE) {
		for (const { pixels } of await Promise.all(moments.slice(i, i + AT_ONCE).map(at)))
			if (!encoder.stdin.write(pixels)) await Promise.race([once(encoder.stdin, 'drain'), closed])
	}
	encoder.stdin.end()
	const [code] = await closed
	if (code !== 0) throw new Error(`ffmpeg failed on ${file}`)

	// The GIF last: once it is there, both are.
	for (const type of ['mp4', 'gif']) {
		await writeFile(join(to!, `${name}.${type}.part`), readFileSync(join(work, `out.${type}`)))
		await rename(join(to!, `${name}.${type}.part`), join(to!, `${name}.${type}`))
	}
}
