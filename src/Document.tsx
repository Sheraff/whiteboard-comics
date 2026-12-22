import { HydrationScript, type JSX } from '@solidjs/web'
import '@fontsource/permanent-marker/latin-400.css'
import font from '@fontsource/permanent-marker/files/permanent-marker-latin-400-normal.woff2?url'
import './styles.css'

export default function Document(props: { children: JSX.Element }) {
	return (
		<html lang="en">
			<head>
				<meta charset="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<link rel="icon" href="/favicon.ico" />
				<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
				<link rel="alternate" type="application/rss+xml" title="Whiteboard Comics" href="/rss" />
				<link rel="preload" href={font} as="font" type="font/woff2" crossorigin="anonymous" />
				<HydrationScript />
			</head>
			<body>{props.children}</body>
		</html>
	)
}
