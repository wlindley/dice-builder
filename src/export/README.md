# `src/export`

Layer 3 module for serializing validated millimeter `IndexedMesh` geometry to 3D printable file formats (Binary STL, Wavefront OBJ) and bundling multi-die sets into downloadable ZIP archives.

## User / Consumer

Import all public APIs from `./export`:

- **Types (`types.ts`)**:
  - `ExportFormatId` (`'stl' | 'obj'`), `MeshExportOptions`, `MeshExporter`, `NamedMeshEntry`.
- **Exporters (`stlExporter.ts`, `objExporter.ts`)**:
  - `BinaryStlExporter` — writes IEEE-754 little-endian Binary STL in millimeters (`84 + 50 * N` bytes, `"Dice Builder Binary STL (mm)"` header, outward unit facet normals).
  - `ObjExporter` — writes UTF-8 Wavefront `.obj` (`o <name>`, 5-decimal `v`, per-face `vn`, and 1-based `f i1//n i2//n i3//n`).
- **Registry & Archive (`zipBuilder.ts`)**:
  - `ExporterRegistry` and `defaultExporterRegistry` — polymorphic lookup via `byFormat(id)` and `.all`.
  - `sanitizeFilename(raw)` — lowercase ASCII-safe slug preserving `_`, `-`, and single `.`.
  - `buildSetZipArchive(entries, exporter)` — rejects non-manifold entries (when `validation` is provided) and synchronously builds a `.zip` archive via `fflate`.
- **Combined Build-Plate (`buildPlate.ts`)**:
  - `BuildPlateOptions` (`gapMm = 4`, `maxPerRow = 5`), `BuildPlateItem`.
  - `computeBuildPlateOffsets(items, options)` — computes per-item XY row-packed translation offsets resting flat on `z = 0` for shared 3D platter preview and export layout.
  - `arrangeBuildPlateMesh(entries, options)` — validates entries, delegates layout to `computeBuildPlateOffsets`, and merges into one `IndexedMesh` ready for STL/OBJ export.

## Developer / Maintainer

- **DAG Rule**: Layer 3 module — depends **only** on `src/geometry` (type-only imports `IndexedMesh` and `MeshValidationReport`), `src/math` (`BoundingBox3D`, `Vec3`), and `fflate`. Never import higher layers, React, Three.js, or DOM download APIs.
- **Internal Structure**:
  - `meshHelpers.ts` centralizes mesh buffer validation (`assertExportableMesh`), manifold entry validation (`assertManifoldEntry`), bounds-checked vertex/triangle unpacking, `computePositionsBounds`, facet normal computation (falling back to `(0, 0, 0)` on zero-area facets), and `sanitizeFilename` so `objExporter.ts`, `zipBuilder.ts`, and `buildPlate.ts` remain acyclic.
- **Invariants**:
  - Binary STL header deliberately avoids starting with `"solid"` so strict STL parsers never misclassify it as ASCII STL.
  - Wavefront OBJ avoids array spreading on large triangle lists to prevent call-stack limits on high-poly engraved dice, and normalizes `-0.00000` to `0.00000`.
  - `buildSetZipArchive` and `arrangeBuildPlateMesh` reject empty entry lists and any entry whose `validation.isManifold` is `false`.
  - `arrangeBuildPlateMesh` normalizes signed `-0` to `+0` and computes `bounds` directly from the merged `Float32Array` positions so `bounds.min.z === 0` holds across all valid inputs.
- **Testing**: Run `npm run typecheck` and `npm test`.
