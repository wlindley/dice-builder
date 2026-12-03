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

## Developer / Maintainer

- **DAG Rule**: Layer 3 module — depends **only** on `src/geometry` (type-only imports `IndexedMesh` and `MeshValidationReport`), `src/math` (`Vec3`), and `fflate`. Never import higher layers, React, Three.js, or DOM download APIs.
- **Internal Structure**:
  - `meshHelpers.ts` centralizes mesh buffer validation (`assertExportableMesh`), bounds-checked vertex/triangle unpacking, facet normal computation (falling back to `(0, 0, 0)` on zero-area facets), and `sanitizeFilename` so `objExporter.ts` and `zipBuilder.ts` remain acyclic.
- **Invariants**:
  - Binary STL header deliberately avoids starting with `"solid"` so strict STL parsers never misclassify it as ASCII STL.
  - Wavefront OBJ avoids array spreading on large triangle lists to prevent call-stack limits on high-poly engraved dice, and normalizes `-0.00000` to `0.00000`.
  - `buildSetZipArchive` rejects empty entry lists, duplicate archive filenames after sanitization, and any entry whose `validation.isManifold` is `false`.
- **Testing**: Run `npm run typecheck` and `npm test`.
