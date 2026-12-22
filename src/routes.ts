import { findDrawing, findTag, type Drawing } from './drawings.ts'

export type Route =
	| { page: 'wall', tag?: string }
	| { page: 'drawing', drawing: Drawing }
	| { page: 'about' }
	| { page: 'missing' }

export function parse({ pathname, searchParams }: URL): Route {
	if (pathname === '/') return { page: 'wall', tag: findTag(searchParams.get('tag')) }
	if (pathname === '/about') return { page: 'about' }
	const drawing = findDrawing(decode(pathname.slice(1)))
	return drawing ? { page: 'drawing', drawing } : { page: 'missing' }
}

export const wallHref = (tag?: string) => tag ? `/?${new URLSearchParams({ tag })}` : '/'
/** encodeURI, not encodeURIComponent: an address bar shows "=" and "," only if they were never encoded. */
export const drawingHref = (name: string) => encodeURI(`/${name}`)

function decode(path: string) {
	try { return decodeURIComponent(path) }
	catch { return '' }
}
