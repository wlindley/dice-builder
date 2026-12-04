# Dice Builder

Installable, offline-capable client-side TypeScript PWA for designing watertight, resin-printable **master polyhedral dice** for silicone mold making.

Live App: **https://wlindley.github.io/dice-builder/**

## Features
- **12 Parametric Polyhedral Shapes**: Standard 7 (`d4` tetra top-read & bottom-read, `d6`, `d8`, `d10` with stretch, `d%` vertical & rotated horizontal, `d12`, `d20` standard & spindown) plus 5 variants (`Crystal d4`, `Shard/Teardrop d4`, `Rhombic d12`, `d2 Coin`, `Crystal d3`).
- **Cascading Configuration (`Set → Die → Face`)**: Control font, engraving depth, draft angle, scale, X/Y offset, rotation, 2-digit scale, letter spacing, and 6/9 dot/underline indicators with 1-click overrides and coalesced slider undo/redo.
- **Custom Fonts & Artwork**: 17 bundled open-source fonts (Apache 2.0 & SIL OFL 1.1), custom `.ttf`/`.otf`/`.woff` upload (deduplicated base64), 14 built-in symbols (icons + pips), pure-TS SVG import, and a live PNG/JPG raster auto-tracer.
- **Resin Master Extras (`manifold-3d` WASM)**: Guaranteed-manifold straight & drafted engravings, sharp/chamfered/rounded edges, flat point cutting (`acute-tips-only` or `all`), uniform face-inset **Insert Blank** dice, vertex-down **Print Pose**, and sacrificial **Bumper / Fin Supports**.
- **Inspection & Mold-Safety Suite**: Single-Die matte-resin 3D viewport with **Face-Normal Inspector** (orthographic projection + high-contrast 3D ribbon Face Guides & Safe Margin boundary), **Full-Set Platter** 3D view, **2D Interactive Face Contact Sheet**, and live printability checks (safe margin, thin walls, thin strokes, fragile silicone islands).
- **Version-Control Friendly & Print Ready**: Canonical lexicographically-sorted `*.dice.json` project files, File System Access API Save/Open (+ fallback), IndexedDB auto-save, Binary `.stl` & `.obj` export (single die, `.zip` set with optional blanks/fins, or combined Z-up build plate), and offline PWA precaching.

## Development
```bash
npm install
npm run dev
npm run typecheck
npm test
npm run build
```
