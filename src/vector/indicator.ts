import { type BoundingBox2D, Polygon2D, Vec2 } from '../math';
import type { CurveQuality, Indicator69Config } from './types';

function assertPositive(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive finite number, got ${value}`);
  }
}

function assertNonNegative(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a non-negative finite number, got ${value}`);
  }
}

function buildCirclePolygon(cx: number, cy: number, radius: number, segments: number): Polygon2D {
  const ring: Vec2[] = [];
  for (let i = 0; i < segments; i++) {
    const angle = (2 * Math.PI * i) / segments;
    ring.push(new Vec2(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)));
  }
  return new Polygon2D(ring);
}

function buildDotPolygons(
  glyphBounds: BoundingBox2D,
  config: Indicator69Config,
  quality: CurveQuality,
): Polygon2D[] {
  const radius = config.sizeMm * 0.5;
  const segments = quality === 'export' ? 32 : 16;
  const cx =
    config.placement === 'bottom-right'
      ? glyphBounds.maxX + config.offsetMm + radius
      : glyphBounds.center.x;
  const cy =
    config.placement === 'bottom-right'
      ? glyphBounds.minY + radius
      : glyphBounds.minY - config.offsetMm - radius;
  return [buildCirclePolygon(cx, cy, radius, segments)];
}

function buildUnderlinePolygons(
  glyphBounds: BoundingBox2D,
  config: Indicator69Config,
): Polygon2D[] {
  assertPositive(config.widthMm, 'widthMm');
  const cx = glyphBounds.center.x;
  const halfWidth = config.widthMm * 0.5;
  const topY = glyphBounds.minY - config.offsetMm;
  const bottomY = topY - config.sizeMm;
  return [
    new Polygon2D([
      new Vec2(cx - halfWidth, bottomY),
      new Vec2(cx + halfWidth, bottomY),
      new Vec2(cx + halfWidth, topY),
      new Vec2(cx - halfWidth, topY),
    ]),
  ];
}

export function shouldShowIndicator69(
  text: string,
  dieHasSixAndNine: boolean,
  config: Indicator69Config,
): boolean {
  if (config.style === 'none') {
    return false;
  }
  if (text !== '6' && text !== '9') {
    return false;
  }
  return dieHasSixAndNine || (config.applyToD6D8 && text === '6');
}

export function buildIndicatorPolygons(
  glyphBounds: BoundingBox2D,
  config: Indicator69Config,
  quality: CurveQuality,
): Polygon2D[] {
  if (config.style === 'none') {
    return [];
  }
  assertPositive(config.sizeMm, 'sizeMm');
  assertNonNegative(config.offsetMm, 'offsetMm');

  if (config.style === 'dot') {
    return buildDotPolygons(glyphBounds, config, quality);
  }
  return buildUnderlinePolygons(glyphBounds, config);
}
