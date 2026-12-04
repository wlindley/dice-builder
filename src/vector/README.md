# `src/vector`

Layer 1 module converting typography, built-in vector symbols, SVG artwork, and traced raster images into clean, centered 2D vector polygons (`VectorArtwork2D`) for both 3D CSG extrusion and 2D SVG preview.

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
- **Built-in Symbols (`builtinSymbols.ts`)**:
  - `BUILTIN_SYMBOLS` — 14 crisp, resin-printable symbols (8 icons + `pips-1`..`pips-6`).
  - `findBuiltinSymbol(symbolId)` — looks up built-in symbol metadata by id or throws.
  - `buildBuiltinSymbolArtwork(symbolId, targetHeightMm, quality)` — builds centered `VectorArtwork2D` with CCW outers and CW holes.
- **SVG Artwork Pipeline (`svgPathParser.ts`, `svgArtwork.ts`)**:
  - `parseSvgPathD(d)` — pure-TS parser for SVG path `d` strings (`M/m`, `L/l`, `H/h`, `V/v`, `C/c`, `S/s`, `Q/q`, `T/t`, `A/a`, `Z/z`).
  - `parseSvgToArtwork(svgXml, targetSizeMm, quality)` — pure-TS, DOM-free SVG XML parser supporting `<path>`, `<rect>`, `<circle>`, `<ellipse>`, `<polygon>`, `<polyline>`, `<g>` nesting, and `transform` attributes.
- **Raster Tracing (`rasterTracer.ts`)**:
  - `traceRgbaToSvg(rgba, width, height, options)` — pure-TS bitmap-to-SVG tracer using alpha-weighted luminance thresholding, 1px-padded marching squares, Douglas-Peucker simplification, and Chaikin smoothing.
- **2D Face Preview SVG (`facePreviewSvg.ts`)**:
  - `ringToSvgPathD(ring)` / `polygonsToSvgPathD(polygons)` — converts Y-up math polygons into Y-down SVG `d` path strings.
- **Path Flattening (`pathFlatten.ts`)**:
  - `commandsToPolygons(commands, quality)` — flattens `opentype.PathCommand[]` into Y-up `Polygon2D[]` with CCW outers and CW holes.

## Developer / Maintainer

- **DAG Rule**: Layer 1 module — depends **only** on `src/math` and `opentype.js` (`import type` in parsers/flatteners). Never import higher domain layers, UI, React, Three.js, `DOMParser`, Canvas, or `manifold-3d`.
- **Internal Helpers**:
  - `artworkNormalize.ts` — shared bounding box, optical center, and uniform scaling/centering helpers.
  - `svgTransform.ts` — 2D affine transform parsing (`translate`, `scale`, `rotate`, `skewX`, `skewY`, `matrix`) and command transformation.
  - `svgArc.ts` & `svgShapes.ts` — elliptical arc (`A/a`) to cubic Bezier conversion and SVG shape element (`rect`, `circle`, `ellipse`, `polygon`, `polyline`) command converters.
- **Invariants**:
  - SVG and font Y-down coordinates are flipped (`y -> -y`) to math Y-up during `commandsToPolygons` flattening.
  - Elliptical arcs (`A/a`) are converted to cubic Beziers before affine transforms so non-uniform scaling and rotation stay exact.
  - Built-in symbols and SVG paths are pre-scaled into millimeter space prior to `commandsToPolygons` so `preview` (`0.04 mm`) and `export` (`0.008 mm`) curve tolerances operate in consistent physical units.
  - Marching squares pads the binary foreground grid with a 1px background border and disambiguates saddle cells into non-crossing directed loops.
- **Testing**: Run `npx vitest run src/vector` and `npm run typecheck`.
