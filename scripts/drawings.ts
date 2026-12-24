// Turns every Illustrator export into one finished SVG, used by both the wall and the board.
// pnpm drawings
//
// Ductus does the work: https://github.com/Sheraff/ductus. Its results are committed, so everyone uses the same version.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { drawings, type Entry } from './list.ts'

const VERSION = '0.1.0'
const SHA256 = 'e9695629160dfa5f8f19ea83a9bc1b7d1be5e88801e645ef621d9fbfc6a9bb0a'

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

/** The program, downloaded once. */
async function ductus() {
	const folder = join(import.meta.dirname, '../node_modules/.cache/ductus')
	const program = join(folder, `ductus-${VERSION}`)
	if (existsSync(program)) return program
	if (process.platform !== 'linux' || process.arch !== 'x64') throw new Error('Ductus is only released for Linux on x86-64')
	const response = await fetch(`https://github.com/Sheraff/ductus/releases/download/v${VERSION}/ductus-linux-x86_64`)
	if (!response.ok) throw new Error(`Ductus ${VERSION} could not be downloaded: ${response.status}`)
	const data = Buffer.from(await response.arrayBuffer())
	if (createHash('sha256').update(data).digest('hex') !== SHA256) throw new Error(`Ductus ${VERSION} is not the file it should be`)
	mkdirSync(folder, { recursive: true })
	// In two steps, so that a download that was cut off is never taken for the program.
	writeFileSync(`${program}.new`, data, { mode: 0o755 })
	renameSync(`${program}.new`, program)
	return program
}

if (import.meta.main) {
	const { status, error } = spawnSync(await ductus(), [drawings], { stdio: 'inherit' })
	if (error) throw error
	process.exitCode = status ?? 1
}
