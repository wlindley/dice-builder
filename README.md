# Dice Builder

Client-side TypeScript web application for designing watertight, resin-printable **master polyhedral dice** for silicone mold making.

## Features (Milestone 1)
- Standard 7 polyhedral dice (`d4`, `d6`, `d8`, `d10`, `d%`, `d12`, `d20`) with balanced layouts and tetrahedral d4 top-read / bottom-read modes.
- 17 bundled open-source fonts (Apache 2.0 & SIL OFL 1.1) with configurable 6/9 indicators (dot / underline), 2-digit scaling, and cascading `Set → Die → Face` placement overrides.
- Guaranteed-manifold 3D meshes (`manifold-3d` WASM) with recessed straight or drafted engravings.
- Interactive 3D viewport with **Face-Normal Inspector** (orthographic projection, face-click & keyboard stepping).
- Version-control-friendly canonical `*.dice.json` project files, IndexedDB auto-save, and Binary `.stl` / `.obj` / `.zip` export.

## Development
```bash
npm install
npm run dev
npm test
npm run build
```
