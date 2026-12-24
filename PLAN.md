# Whiteboard Comics: build plan

The layout is settled in `prototype/`. This plan turns it into the real site: Solid 2, TypeScript and Node, running in Hive on bee.

Checked on 22 December 2026.

## Decisions

| Topic | Choice | Why |
|---|---|---|
| App | `solid-js` 2.0, `@solidjs/web` 2.0, `@solidjs/vite-plugin` 3.0, Vite 8, TypeScript 7 | All stable releases. `@solidjs/start` 2.2 still requires Solid 1.9, so SolidStart is out. The Vite plugin's own start mode replaces it. |
| Server | The plugin's `start: { nodeServer: true }` with `ssr: true` | It generates a dependency-free Node server with hashed, precompressed files. Middleware adds the health check, feed and sitemap. |
| Routing | The browser's Navigation API, no router package | There is one scene with three kinds of URL. |
| Data | Files in the repo, no database | Nothing changes between deployments. |
| Browsers | Current versions only, no fallbacks, tested in Chrome | As agreed. |

## The main idea: one finished SVG per drawing

The prototype sends all 191 drawings at once, then rewrites their text into pen strokes in the browser. The real site does that work once, on the development machine.

`pnpm drawings` runs [Ductus](https://github.com/Sheraff/ductus) on all Illustrator exports. For each it writes one SVG holding:

- the drawing, with every letter already made of positioned, masked pen strokes
- the length of every stroke and the start and end time of its animation
- the eraser stroke
- the original text, transparent, so it can be selected and read by screen readers

The same file serves both places:

- **On the wall** it is a lazy-loaded `<img>`.
- **On the board** the same cached file is placed in the page and animated.

The card and the board can no longer disagree about a letter, the browser measures nothing, and the wall stays light. The estimated size is 11 KB per drawing (median, Brotli), 22 KB for the largest, and 2.2 MB for someone who scrolls past every drawing.

The results are committed, so the Docker build does not need Ductus. `minifolio` treats its images and PDF the same way.

## URLs

| URL | Shows |
|---|---|
| `/` | The wall |
| `/?tag=money` | The wall, filtered |
| `/pizzas_eaten=f(exercise,sitting)` | A board. Same address as the original site. |
| `/about` | The about board |
| `/rss`, `/sitemap.xml` | Feed and sitemap |
| `/internal/health` | Health check for Hive |


`/rss` and `/sitemap.xml` are answered by the server. Share images are made during the build, from the finished drawings.

Unknown names return a 404 with a link to the wall.

## Files

```
drawings/
  source/        Illustrator exports (today's graphs/)
  alphabet/      pen-drawn characters
  list.tsv       dates, tags, credits (today's data/graph_list.tsv)
  ready/         generated: finished SVGs, light versions for the page, index
scripts/
  drawings.ts    the types of what Ductus writes to ready
  page.ts        the drawings' font in Chrome, for the tests
  share.ts  frame.ts  the still share images, part of the build
src/
  App.tsx        wall and board, always mounted together
  InPage.tsx     the first cards' drawings, rendered by the server only
  Wall.tsx  Bar.tsx  Logo.tsx  Board.tsx
  site.ts        the address bar as state: route, filter, listed drawings
  routes.ts      URL <-> route
  drawings.ts    the drawings, their tags and files
  slide.ts       moves the cards when the filter changes
  scene.ts       zoom, wipe, draw, interruptions
  ink.ts         plays one SVG's timeline
  middleware.ts  health, feed, sitemap
server/
  start.ts       the site, with the maker of animations beside it
tests/           browser tests
```

Read `node_modules/solid-js/skills/solid-2.0/SKILL.md` before writing components: Solid 2 is neither React nor Solid 1.

Solid owns the page and its state. `scene.ts` and `ink.ts` are plain TypeScript carried over from the prototype: they run every frame and have to be interruptible, so they stay outside the component tree.

## Steps

Each step ends with something that can be checked.

1. **Clean start (done).** Create `main` from `v2` for its history, remove all of the old app's code and move the drawings, alphabet and list into place. Set up Solid, Vite, TypeScript and Vitest.
   *Done when* an empty server-rendered page builds, type-checks and runs.
2. **Drawings (done).** `pnpm drawings` writes the finished files, in less than a second since Ductus replaced Chrome.
   *Checked by* a test that compares every finished drawing with its original and fails if a single pen stroke is missing or misplaced.
   The nine drawings with an ampersand are skipped: the alphabet has a real one, the font has a looped plus sign.
3. **Wall (done).** Grid, permanent bar, filter, and the latest drawing drawing itself.
   *Checked by* `pnpm test:browser`, which builds the site and drives it in Chrome, including without JavaScript and with reduced motion.
4. **Board (done).** Opening, closing, previous/next, swipe, keyboard, back button and direct links.
   *Checked by* browser tests for each of these, including closing while opening, drawing and wiping, and by looking for jumps frame by frame.
5. **Being found (done).** Page titles, share images, feed and sitemap.
   *Checked by* opening every address in the sitemap and its share image.
6. **Going live (done).** Dockerfile, the shared Hive deployment workflow and the Hive app.
   Live at https://comics.sheraff.dev since 22 December 2026.

## Hosting

This follows `tiny-clock` and `minifolio`:

- A push to `main` runs Hive's shared `deploy.yml`, which builds the image, tests it under Hive's constraints and publishes `ghcr.io/sheraff/whiteboard-comics:main`.
- Hive picks it up automatically.
- The container runs as UID 1000 with a read-only filesystem, no secrets, and one volume for the animations. That volume is a cache: it is left out of backups and can be emptied.
- The app is added on bee with `hive new`, previewed with `--dry-run` before anything is applied. Its zone is `shared`, next to the other two small public apps.

Adding a drawing later means: export the SVG, add a line to `list.tsv`, run `pnpm drawings`, push.

## Left out on purpose

- Dark mode, sidebar, speed control, replay button, AMP pages
- Error reports, visit logs, and GIFs made by visitors' browsers
- Scheduled releases. Pushing a drawing publishes it.
- The service worker and v2's idle-time loading. Small, cached files make them unnecessary.

## Loose ends

- [x] **Address:** `comics.sheraff.dev`, which already resolves to bee.
- [x] **Revoke the CloudConvert key.** It is in the public history of `master`.
- [x] **`main` is the default branch on GitHub.** Keep `master`: it holds the only complete set of Illustrator files in this repo.
- [ ] **Write the About text.** The prototype's is a placeholder.

## After going live

- [x] **Loading.** The first 40 cards come inside the page: their letters refer to one shared alphabet, and `<NoHydration>` keeps them out of the script. The first paint has no empty cards. The complete files of those cards are fetched once the page is idle, so that opening one stays instant.
- [x] **Animated share images.** While the site runs, [Bloodink](https://github.com/Sheraff/bloodink) makes a GIF and an MP4 for every drawing that has none, at the lowest priority. It draws only the ink that is new in each frame, so all of them take seconds and a few MB of memory. They are named after the content of the drawing, so only new or corrected drawings need work, and chat apps never show an outdated one. GIF beats WebP and AVIF on these flat colours. Its first frame is the finished drawing, for apps that do not animate. The MP4 is for iMessage. Until an animation exists, links show a still.
- [x] **Frames.** Almost all main-thread time was painting, not script. Cards are isolated from each other (`contain: strict`), the drawings inside the page become single images once it is quiet (5,200 elements down to under 500), the ink on the board is a layer that moves without being redrawn, with the eraser on a layer of its own, and nothing locks the page's scroll, because that repaints the whole wall.
- [ ] **Contact.** The About board links to GitHub issues, since `contact@whiteboard-comics.com` stopped working with its domain.
