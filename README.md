# Interactive 3D Interior Design Portfolio

**Live demo:** https://interactive-3d-interior-portfolio.vercel.app

An interactive portfolio concept for interior designer Youmna Mohamed: a full
building rebuilt in Blender (ground-floor exhibition booths, five furnished
floors, roof terrace).

## Walk inside, floor by floor

- Orbit the building from outside and **click any floor to enter it** in real
  3D — not a picture.
- Inside each floor the camera sits at eye level: drag to look around, and
  use the spot buttons to move piece by piece through the apartment
  (reception, dining, kitchen, kids' room, booths, masters, roof…).
- Each floor is its own web-optimized GLB (Meshopt + WebP textures ≤512px +
  mesh simplification, 1.2–3.4 MB) loaded lazily only when you enter it.
- The ten Blender renders are shown below with short Arabic captions.
- Arabic RTL layout in the project's beige / ivory / sage / gold palette.

Built by Abdalrahman Mohamed (SiteCraft) as a client-facing concept demo.
Textures and furniture models in the Blender scene are from Poly Haven (CC0).
Three.js is self-hosted under `lib/`.

## Run locally

```bash
node build.js   # decodes assets/ into dist/
npx serve dist  # or any static server
```

Binary assets (per-floor GLB models and WebP renders) are stored
base64-encoded under `assets/` and decoded by `build.js` at deploy time.
