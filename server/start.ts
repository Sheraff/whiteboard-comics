// The site, and next to it at the lowest priority, the maker of its animations.
import { spawn } from 'node:child_process'
import { constants, setPriority } from 'node:os'
import { join } from 'node:path'

const { serve } = await import(join(import.meta.dirname, '../dist/server/node.js')) as { serve(): void }
serve()

if (process.env.ANIMATIONS) {
	const drawings = join(import.meta.dirname, '../dist/client/assets')
	const maker = spawn(process.execPath, [join(import.meta.dirname, 'animate.ts'), drawings, process.env.ANIMATIONS], { stdio: 'inherit' })
	maker.on('error', error => console.error('animations:', error.message))
	maker.on('exit', code => code && console.error(`animations: stopped with code ${code}, will go on at the next start`))
	if (maker.pid) setPriority(maker.pid, constants.priority.PRIORITY_LOW)
	for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => { maker.kill(); process.exit() })
}
