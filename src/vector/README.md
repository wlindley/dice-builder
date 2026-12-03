# `src/vector`

Layer 1 module converting typography (digits and 6/9 orientation indicators) into clean, centered 2D vector polygons (`VectorArtwork2D`) for both 3D CSG extrusion and 2D SVG preview.

## User / Consumer

Import all public APIs from `./vector`:

- **Font Catalog (`bundledFonts.ts`)**:
  - `BUNDLED_FONTS` — metadata catalog of all 17 verified bundled fonts (`Open Sans Bold` default).
  - `findBundledFont(id)` — looks up font metadata by id or throws.
- **Typography Layout (`textArtwork.ts`)**:
  - `ParsedFont.fromArrayBuffer(buffer)` — parses an OpenType/TrueType font into a reusable `ParsedFont` (`familyName`, `buildTextArtwork(request)`).
  - `buildTextArtwork(request)` — lays out single- or multi-digit strings (applying `twoDigitScale` and `letterSpacingEm`), scales to `targetHeightMm`, optionally appends a 6/9 indicator, and returns centered `VectorArtwork2D` (`polygons`, `bounds`, `opticalCenter`).
- **6/9 Indicators (`indicator.ts`)**:
  - `shouldShowIndicator69(text, dieHasSixAndNine, config)` — determines whether `'6'` or `'9'` requires an orientation mark.
  - `buildIndicatorPolygons(glyphBounds, config, quality)` — creates CCW `dot` or `underline` polygons relative to glyph bounds.
- **Path Flattening (`pathFlatten.ts`)**:
  - `commandsToPolygons(commands, quality)` — flattens `opentype.PathCommand[]` into Y-up `Polygon2D[]` with CCW outers and CW holes.

## Developer / Maintainer

- **DAG Rule**: Layer 1 module — depends **only** on `src/math` and `opentype.js`. Never import higher domain layers, UI, React, Three.js, or `manifold-3d`.
- **Invariants**:
  - Font Y-down coordinates (`opentype.Font.getPath`) are flipped (`y -> -y`) to math Y-up during path flattening.
  - Bezier curves are flattened via adaptive de Casteljau subdivision (`preview`: `0.04 mm` / depth `5`; `export`: `0.008 mm` / depth `8`).
  - Nested contours are grouped by even-odd point-in-ring depth sorted descending by area, ensuring reliable outer/hole pairing regardless of input winding.
  - `buildTextArtwork` scales consistently using the font's reference digit height (`'0'..'9'` max height at `1000 em`) and computes `opticalCenter` via signed-area-weighted ring centroids (holes subtract mass).
- **Testing**: Run `npm test` and `npm run typecheck`.
