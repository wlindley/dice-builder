# `src/worker`

Layer 4 off-thread geometry orchestration module wrapping `manifold-3d` WASM builds inside a dedicated Web Worker with font caching, deployment-base-aware font fetching, stale preview cancellation, and an in-process `DirectGeometryClient` for tests and non-worker environments.

## User / Consumer

Import all public APIs from `./worker`:

- **Protocol & Cancellation (`protocol.ts`)**:
  - `GeometryClient` — async service interface (`buildDie(project, dieId, options)`, `dispose()`).
  - `RequestCancelledError` — typed error thrown when an in-flight `'preview'` request for a die is superseded by a newer `'preview'` request for the same die.
  - `BuildDieRequest`, `BuildDieSuccessResponse`, `BuildDieErrorResponse`, `WorkerResponse`, `BundledFontLoader`, `normalizeBaseUrl`.
- **Clients (`workerClient.ts`)**:
  - `WorkerGeometryClient` — spawns `./geometryWorker.ts` (`{ type: 'module' }`), transfers `Float32Array`/`Uint32Array` buffers back zero-copy, reconstructs `PolyhedronSpec` locally via `defaultShapeRegistry` (preserving `FaceSpec`/`FaceFrame` class prototypes), and cancels stale `'preview'` requests per `dieId`.
  - `DirectGeometryClient` — runs `loadManifold()` + `FontCache` + `buildDieMesh()` in-process with an injectable `loadBundledFont` loader for Vitest integration tests or fallback runtimes.
- **Font Caching (`fontCache.ts`)**:
  - `FontCache` — caches `ParsedFont` instances by `bundled:<id>` or `embedded:<assetId>` (with in-flight fetch deduplication and embedded-payload change detection).
  - `base64ToArrayBuffer(base64)`, `createFetchFontLoader(baseUrl)`.

## Developer / Maintainer

- **DAG Rule**: Layer 4 module — imports only from lower layers (`../math`, `../vector`, `../shapes`, `../project`, `../geometry`). Never import `src/ui`, React, Three.js, or sibling higher layers.
- **Invariants**:
  - `baseUrl` is normalized via `normalizeBaseUrl` so bundled font fetches resolve `${baseUrl}fonts/${fileName}` on both `/` and subpath deployments (e.g., `/dice-builder/` on GitHub Pages).
  - Only `'preview'` requests cancel earlier pending `'preview'` requests for the **same** `dieId`; `'export'` builds and distinct `dieId`s are never cancelled by other requests.
  - `geometryWorker.ts` transfers `[positions.buffer, indices.buffer]` as `Transferable`s and attaches `onmessage` only when executing inside a `WorkerGlobalScope`.
- **Testing**: Run `npx vitest run src/worker`, `npm test`, and `npm run typecheck`.
