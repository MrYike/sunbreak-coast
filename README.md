# Sunbreak Island

A third-person walking demo set on a low-poly island. Start at the beach promenade, then explore the coastal road, viaduct, and inland ridges.

[Play on GitHub Pages](https://mryike.github.io/sunbreak-coast/)

- **WASD / arrow keys** to walk
- **Shift** to sprint
- **Drag** to orbit and **scroll** to zoom
- **R** to reset to the promenade

## Run locally

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

## Publish changes

Run `npm run build`. Replace the contents of `docs/` with the contents of `dist/`, including `.nojekyll`. GitHub Pages publishes from `main` and `/docs`.
