# Whiteboard Comics

Hand-drawn graphs about life that draw themselves. [comics.sheraff.dev](https://comics.sheraff.dev)

## Add a drawing

1. Export it from Illustrator as `drawings/source/<equation>.svg`. Its first path is the white eraser stroke, and the order of the layers is the order of drawing.
2. Add a line to `drawings/list.tsv`: date, equation, tags, and a credit if the idea came from someone.
3. Run `pnpm drawings`, then `pnpm test`.
4. Push to `main`. That publishes it.

## Work on the site

```
pnpm dev            # http://localhost:5173
pnpm test           # the drawings and the data
pnpm test:browser   # the site, in Chrome
```

`pnpm drawings` runs [Ductus](https://github.com/Sheraff/ductus), which it downloads the first time (Linux on x86-64 only). The tests need Chrome. The animations for shared links are made by the running site, and need [`bloodink`](https://github.com/Sheraff/bloodink/releases) on the `PATH`. The design and its reasons are in [PLAN.md](PLAN.md).

The original site and its Illustrator files are on the `master` branch.
