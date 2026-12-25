# Interactive 3D Interior Design Portfolio

**Live demo:** https://interactive-3d-interior-portfolio.vercel.app

An interactive portfolio concept for interior designer Youmna Mohamed: a full
building rebuilt in Blender (ground-floor exhibition booths, five furnished
floors, roof terrace), presented as an interactive 3D viewer with floor
navigation and rendered stills of every floor.

Built by Abdalrahman Mohamed (SiteCraft) as a client-facing concept demo.

## What's new

- The building model now comes from the Blender scene itself, optimized for
  the web (91 MB → 13.6 MB: meshopt geometry compression, WebP textures
  capped at 512px, mesh simplification) and loaded on demand.
- Floor buttons move the 3D camera and show that floor's render.
- Arabic RTL layout in the project's beige / ivory / sage / gold palette.

Textures and furniture models in the Blender scene are from Poly Haven (CC0).

## Run locally

```bash
node build.js   # decodes assets/ into dist/
npx serve dist  # or any static server
```

Binary assets (the GLB model and WebP renders) are stored base64-encoded
under `assets/` and decoded by `build.js` at deploy time.

## Tech

- HTML, CSS, JavaScript (Arabic RTL, mobile-first)
- `<model-viewer>` (self-hosted) with a self-hosted Meshopt decoder
- Blender + glTF-Transform for model optimization
