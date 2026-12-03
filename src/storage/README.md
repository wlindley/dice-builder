# `src/storage`

Layer 3 persistence module providing clean I/O ports (`ProjectFilePort`, `AutoSavePort`), browser adapters (File System Access API + download/upload fallback, IndexedDB auto-save), deterministic in-memory fakes, and the `ProjectSession` coordinator.

## User / Consumer

Import all public APIs from `./storage`:

- **Ports (`ports.ts`)**:
  - `FileHandleToken`, `OpenedProjectFile`, `ProjectFilePort`, `AutoSavePort` — abstract persistence contracts decoupling domain state from browser APIs.
- **Session Coordinator (`projectSession.ts`)**:
  - `ProjectSession` — manages `openProject()`, `saveProject(project, saveAs?)`, `autoSave(project)`, `restoreAutoSave()`, `clearAutoSave()`, `currentFileName`, `hasFileHandle`, and `isDirty(project)`.
  - Every load and save passes through `serializeProject` / `deserializeProject` from `src/project` for schema validation and canonical formatting.
- **Browser Adapters (`browserFilePort.ts`, `indexedDbAutoSave.ts`)**:
  - `BrowserProjectFilePort` — uses `showOpenFilePicker` / `showSaveFilePicker` (`.dice.json`, `.json`) when available (`supportsInPlaceSave`), transparently falling back to `<input type="file">` and Blob `<a download>` on Safari/Firefox, and returning `null` on `AbortError`.
  - `IndexedDbAutoSavePort` — stores the latest canonical `*.dice.json` string in IndexedDB (`dice-builder-autosave` / `projects`) to avoid `localStorage` 5 MB quota limits when embedded fonts are present.
- **Test Fakes (`inMemoryPorts.ts`)**:
  - `InMemoryProjectFilePort`, `InMemoryAutoSavePort` — hand-written in-memory fakes with canned open queues, cancel/error simulation, handle reuse tracking, and operation counters.

## Developer / Maintainer

- **DAG Rule**: Layer 3 module — depends **only** on `src/project` (plus browser DOM/IndexedDB globals in the adapter files). Never import `src/shapes`, `src/vector`, `src/geometry`, `src/ui`, React, Three.js, or `manifold-3d`.
- **Invariants**:
  - `isDirty(project)` compares canonical `serializeProject(project)` against the last saved canonical snapshot as a single source of truth; `autoSave()` never mutates dirty state or file handles.
  - When `supportsInPlaceSave` is `false` (download fallback), `ProjectFilePort.save()` returns `null` on success, whereas when `supportsInPlaceSave` is `true`, `null` strictly indicates user cancellation.
  - `restoreAutoSave()` catches corrupt or incompatible auto-save payloads, clears the corrupt entry, and returns `null`.
- **Testing**: Run `npm test` and `npm run typecheck`.
