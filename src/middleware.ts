import type { StartMiddleware } from '@solidjs/vite-plugin'

const middleware: StartMiddleware = (event, next) => {
	const { pathname } = new URL(event.request.url)
	if (pathname === '/internal/health') return new Response('ok')
	return next()
}

export default middleware
