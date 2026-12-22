import type { StartMiddleware } from '@solidjs/vite-plugin'
import { serveAnimation } from './animations.ts'
import { rss, sitemap } from './feeds.ts'

const answer = (body: string, type: string) => new Response(body, { headers: { 'content-type': `${type}; charset=utf-8` } })

const middleware: StartMiddleware = (event, next) => {
	const { pathname } = new URL(event.request.url)
	if (pathname.startsWith('/animated/')) return serveAnimation(pathname, event.request.headers.get('range'))
	switch (pathname) {
		case '/internal/health': return answer('ok', 'text/plain')
		case '/rss': return answer(rss(), 'application/rss+xml')
		case '/sitemap.xml': return answer(sitemap(), 'application/xml')
		default: return next()
	}
}

export default middleware
