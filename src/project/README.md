# `src/project`

Layer 1 module defining the serializable `DiceProject` domain model, Set -> Die -> Face cascading style resolution, canonical JSON persistence, and immutable undo/redo history.

## User / Consumer

Import all public APIs from `./project`:

- **Templates (`templates.ts`)**:
  - `createDefaultStyleConfig()` — resin-printable defaults (`open-sans-bold`, `0.8 mm` engraving depth, `0°` draft angle, dot 6/9 indicator, sharp edges, no point cut, `blankFitMode: 'snug'` with `0.2 mm` clearance, `finSupports` at `2.0 mm` depth / `0.45 mm` thickness / `0.5 mm` tip clearance, `'tapered-pin'` tip support `0.45 -> 1.6 mm`, optional base raft).
  - `createDieConfig(shapeId, registry?, customId?)` — instantiates a `DieConfig` from a registered `DieShape`.
  - `createStandardSetProject(name?, registry?)` — creates the standard 7-piece polyhedral dice set (`d4-tetra`, `d6-cube`, `d8-octa`, `d10-trap`, `d100-trap`, `d12-dodeca`, `d20-icosa`).
  - `createExtendedMasterSetProject(name?, registry?)` — creates the 10-piece Extended Master Set (`EXTENDED_SET_SHAPE_IDS`, adding `d4-crystal`, `d4-shard`, `d12-rhombic`).
  - `createSingleDieProject(shapeId, name?, registry?)` — creates a single-die project.
- **Asset Helpers (`assets.ts`)**:
  - `arrayBufferToBase64(buffer)` — pure JS binary-to-base64 encoder for Node and browser.
  - `createAssetId(prefix, name, existingIds)` — deterministic, collision-free asset id generator.
  - `addEmbeddedFontAsset` / `addEmbeddedSvgAsset` / `removeEmbeddedSvgAsset` — immutable asset library helpers with `sha256` / `sourceXml` deduplication and dangling SVG face-ref cleanup.
- **Resolution & Updates (`resolve.ts`, `updates.ts`)**:
  - `resolveDieConfig(project, dieId, registry?)` — computes effective size (`sizeMm * globalScaleFactor`), merges `defaults <- die.styleOverrides`, and derives `effectiveBlankWallThicknessMm` (`maxDieDepthMm + blankClearanceMm` in `'snug'` mode, `blankWallThicknessMm` in `'custom'` mode).
  - `resolveFaceConfig(project, dieId, faceIndex, defaultText, registry?)` — merges `ResolvedDieConfig <- die.faces[faceIndex]`, resolving `FaceContent` (`number`, `text`, `symbol`, `svg`, `blank`) and forcing `text: ''` / `showIndicator69: false` for non-textual faces.
  - `updateProjectDefaults`, `updateDie`, `updateFaceOverride`, `clearFaceOverride`, `addDieToProject`, `removeDieFromProject` — pure immutable project update helpers.
- **Canonical Persistence (`serialize.ts`)**:
  - `serializeProject(project)` — deterministic canonical JSON (lexicographically sorted keys, `undefined` omitted, 2-space indent, trailing `\n`).
  - `deserializeProject(jsonText, registry?)` — parses and validates schema version, metadata, embedded assets, numeric bounds, point-cut scopes (`all`, `acute-tips-only`, `by-angle`, `by-group`) and optional `groups`, shape IDs, unique die IDs, and face overrides.
- **Undo / Redo (`history.ts`)**:
  - `ProjectHistory` — immutable history stack (`push`, `undo`, `redo`, `canUndo`, `canRedo`, `pastCount`, `futureCount`) ignoring canonically identical pushes, coalescing consecutive pushes with matching `coalesceKey` into a single undo step, and capping past depth (`100` by default).

## Developer / Maintainer

- **DAG Rule**: Layer 1 module — depends **only** on `src/shapes` and `src/vector` (plus TypeScript stdlib). Never import higher domain layers, UI, React, Three.js, or `manifold-3d`.
- **Invariants**:
  - `ResolvedDieConfig` and `ResolvedFaceConfig` are never stored in `DiceProject`; they are always computed dynamically from the single source of truth.
  - Canonical JSON sorts all object keys using locale-independent ASCII/UTF-16 code-unit order while preserving array order (`dice`), ensuring minimal deterministic git diffs.
  - Validation lives in `validatePrimitives.ts`, `validateStyle.ts`, and `validateProject.ts` so every source file stays modular (`<= 175` lines).
- **Testing**: Run `npm test` and `npm run typecheck`.
