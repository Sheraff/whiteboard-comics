import { about, drawings, readable } from './drawings.ts'
import { animationOf } from './animations.ts'
import { addressOf, describe, NAME, ORIGIN, shareImage } from './meta.ts'

const escape = (text: string) => text.replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`)
const DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>'

/** The latest drawings, for feed readers. */
export const rss = () => `${DECLARATION}
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${NAME}</title>
<link>${ORIGIN}/</link>
<description>Insightful and funny, while still being an ironic side project.</description>
<language>en</language>
<atom:link href="${ORIGIN}/rss" rel="self" type="application/rss+xml"/>
${drawings.slice(0, 50).map(drawing => {
	const [title, address] = [escape(readable(drawing.name)), escape(addressOf(drawing))]
	const html = `<p><a href="${address}"><img src="${escape(animationOf(drawing.name)?.gif ?? shareImage(drawing.name))}" width="1200" height="630" alt="${title}"></a></p><p>${escape(describe(drawing))}</p>`
	return `<item>
<title>${title}</title>
<link>${address}</link>
<guid>${address}</guid>
<pubDate>${new Date(`${drawing.release}T12:00:00Z`).toUTCString()}</pubDate>
${drawing.tags.map(tag => `<category>${escape(tag)}</category>`).join('')}
<description>${escape(html)}</description>
</item>`
}).join('\n')}
</channel>
</rss>
`

export const sitemap = () => `${DECLARATION}
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[`${ORIGIN}/`, addressOf(about), ...drawings.map(addressOf)].map(address => `<url><loc>${escape(address)}</loc></url>`).join('\n')}
</urlset>
`
