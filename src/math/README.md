# `src/math`

Layer 0 foundational geometric primitives, coordinate frames, and 2D polygon utilities with zero external dependencies.

## User / Consumer

Import all public primitives from `./math`:

- **Vectors (`vec.ts`)**: `Vec2`, `Vec3` — immutable 2D/3D vector value objects (`length`, `lengthSquared`, `add`, `sub`, `scale`, `dot`, `cross`, `normalized`, `distanceTo`, `equals`, `Vec2.rotate`, `Vec3.negate`).
- **Frames & Spatial Primitives (`frame.ts`)**:
  - `Plane` — unit-normal half-space (`normal.dot(p) <= distance`), `Plane.fromPointAndNormal`, `signedDistanceTo`.
  - `FaceFrame` — right-handed orthonormal 2D-in-3D basis (`uAxis.cross(vAxis) == normal`), `fromNormalAndHintUp`, `toWorld`, `toLocal`, `toMat4ColumnMajor` (16-element column-major matrix compatible with `manifold-3d` and Three.js).
  - `Quaternion` — unit rotation quaternion (`identity`, `fromAxisAngle`, `fromUnitVectors`, `rotateVec3`, `inverse`, `multiply`, `toMat4ColumnMajor`).
- **Bounds & Polygons (`polygon.ts`)**:
  - `BoundingBox2D`, `BoundingBox3D` — axis-aligned bounds with `fromPoints`, `center`, `width`/`height` or `size`.
  - `Polygon2D` — immutable polygon with CCW `outer` ring and CW `holes`.
  - Pure utilities: `signedArea2D`, `ensureCcw`, `ensureCw`, `polygonCentroid2D`, `inscribedRadius2D`, `pointToSegmentDistance2D`.

## Developer / Maintainer

- **DAG Rule**: Layer 0 module — must never import from higher domain layers, UI, React, Three.js, or `manifold-3d`.
- **Invariants**:
  - All value objects are immutable; `Polygon2D` freezes normalized ring copies so caller mutations cannot violate winding (`outer` CCW, `holes` CW).
  - `Plane` always normalizes its `normal` vector; `FaceFrame` falls back deterministically when `hintUp` is collinear with `normal` or zero.
  - `Quaternion` factories and `multiply` maintain unit length; `fromUnitVectors` handles parallel and anti-parallel vectors without NaN.
- **Testing**: Run `npm test` and `npm run typecheck`.
