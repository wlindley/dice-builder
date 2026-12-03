import opentype from 'opentype.js';
import {
  BoundingBox2D,
  Polygon2D,
  Vec2,
  polygonCentroid2D,
  signedArea2D,
} from '../math';
import { buildIndicatorPolygons } from './indicator';
import { commandsToPolygons } from './pathFlatten';
import type { TextLayoutRequest, VectorArtwork2D } from './types';

const REFERENCE_FONT_SIZE = 1000;
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

function emptyArtwork(): VectorArtwork2D {
  return {
    polygons: Object.freeze([]),
    bounds: new BoundingBox2D(0, 0, 0, 0),
    opticalCenter: new Vec2(0, 0),
  };
}

function validateRequest(request: TextLayoutRequest): void {
  if (!Number.isFinite(request.targetHeightMm) || request.targetHeightMm <= 0) {
    throw new Error(`targetHeightMm must be positive finite, got ${request.targetHeightMm}`);
  }
  if (!Number.isFinite(request.twoDigitScale) || request.twoDigitScale <= 0) {
    throw new Error(`twoDigitScale must be positive finite, got ${request.twoDigitScale}`);
  }
  if (!Number.isFinite(request.letterSpacingEm)) {
    throw new Error(`letterSpacingEm must be finite, got ${request.letterSpacingEm}`);
  }
}

function measureGlyphHeight(font: opentype.Font, text: string): number {
  const box = font.getPath(text, 0, 0, REFERENCE_FONT_SIZE).getBoundingBox();
  return box.isEmpty() ? 0 : box.y2 - box.y1;
}

function computeReferenceHeight(font: opentype.Font): number {
  let maxDigitHeight = 0;
  for (const digit of DIGITS) {
    const h = measureGlyphHeight(font, digit);
    if (h > maxDigitHeight) {
      maxDigitHeight = h;
    }
  }
  if (maxDigitHeight > 0) {
    return maxDigitHeight;
  }
  const capHeight = measureGlyphHeight(font, 'H');
  if (capHeight > 0) {
    return capHeight;
  }
  return font.ascender > font.descender ? font.ascender - font.descender : REFERENCE_FONT_SIZE;
}

function boundsOfPolygons(polygons: readonly Polygon2D[]): BoundingBox2D {
  const points: Vec2[] = [];
  for (const poly of polygons) {
    for (const pt of poly.outer) {
      points.push(pt);
    }
  }
  return BoundingBox2D.fromPoints(points);
}

function translateRing(ring: readonly Vec2[], offset: Vec2): Vec2[] {
  return ring.map((pt) => pt.add(offset));
}

function translatePolygons(polygons: readonly Polygon2D[], offset: Vec2): Polygon2D[] {
  return polygons.map(
    (poly) =>
      new Polygon2D(
        translateRing(poly.outer, offset),
        poly.holes.map((hole) => translateRing(hole, offset)),
      ),
  );
}

function computeOpticalCenter(polygons: readonly Polygon2D[]): Vec2 {
  let totalArea = 0;
  let weightedX = 0;
  let weightedY = 0;
  for (const poly of polygons) {
    const rings = [poly.outer, ...poly.holes];
    for (const ring of rings) {
      // Holes carry negative signed area, cancelling out subtracted mass directly.
      const area = signedArea2D(ring);
      const centroid = polygonCentroid2D(ring);
      totalArea += area;
      weightedX += centroid.x * area;
      weightedY += centroid.y * area;
    }
  }
  if (Math.abs(totalArea) <= 1e-12) {
    return new Vec2(0, 0);
  }
  return new Vec2(weightedX / totalArea, weightedY / totalArea);
}

export class ParsedFont {
  public readonly familyName: string;
  private readonly font: opentype.Font;
  private readonly referenceHeight: number;

  private constructor(font: opentype.Font) {
    this.font = font;
    this.familyName = font.getEnglishName('fontFamily') || 'Unknown';
    this.referenceHeight = computeReferenceHeight(font);
  }

  public static fromArrayBuffer(buffer: ArrayBuffer): ParsedFont {
    if (buffer.byteLength === 0) {
      throw new Error('Cannot parse font from an empty ArrayBuffer');
    }
    const font = opentype.parse(buffer);
    if (!font.supported) {
      throw new Error('Unsupported OpenType/TrueType font');
    }
    return new ParsedFont(font);
  }

  public buildTextArtwork(request: TextLayoutRequest): VectorArtwork2D {
    validateRequest(request);
    const trimmed = request.text.trim();
    if (trimmed.length === 0) {
      return emptyArtwork();
    }

    const scale = trimmed.length >= 2 ? request.twoDigitScale : 1;
    const effectiveHeightMm = request.targetHeightMm * scale;
    const fontSize = (effectiveHeightMm / this.referenceHeight) * REFERENCE_FONT_SIZE;
    const path = this.font.getPath(trimmed, 0, 0, fontSize, {
      kerning: true,
      letterSpacing: request.letterSpacingEm,
    });
    const glyphPolygons = commandsToPolygons(path.commands, request.quality);
    if (glyphPolygons.length === 0) {
      return emptyArtwork();
    }

    const glyphBounds = boundsOfPolygons(glyphPolygons);
    const indicatorPolygons =
      request.showIndicator && request.indicator
        ? buildIndicatorPolygons(glyphBounds, request.indicator, request.quality)
        : [];
    const combined = [...glyphPolygons, ...indicatorPolygons];
    const rawBounds = boundsOfPolygons(combined);
    const centered = Object.freeze(translatePolygons(combined, rawBounds.center.scale(-1)));

    return {
      polygons: centered,
      bounds: boundsOfPolygons(centered),
      opticalCenter: computeOpticalCenter(centered),
    };
  }
}
