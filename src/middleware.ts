import type { StartMiddleware } from '@solidjs/vite-plugin'
import { rss, sitemap } from './feeds.ts'

const answer = (body: string, type: string) => new Response(body, { headers: { 'content-type': `${type}; charset=utf-8` } })

const middleware: StartMiddleware = (event, next) => {
	switch (new URL(event.request.url).pathname) {
		case '/internal/health': return answer('ok', 'text/plain')
		case '/rss': return answer(rss(), 'application/rss+xml')
		case '/sitemap.xml': return answer(sitemap(), 'application/xml')
		default: return next()
	}
}

export default middleware
