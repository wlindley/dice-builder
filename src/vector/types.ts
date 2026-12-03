import type { BoundingBox2D, Polygon2D, Vec2 } from '../math';

export type CurveQuality = 'preview' | 'export';

export type IndicatorStyle = 'none' | 'dot' | 'underline';

export type IndicatorPlacement = 'below' | 'bottom-right';

export interface Indicator69Config {
  readonly style: IndicatorStyle;
  readonly placement: IndicatorPlacement;
  readonly sizeMm: number;
  readonly widthMm: number;
  readonly offsetMm: number;
  readonly applyToD6D8: boolean;
}

export interface BundledFontMeta {
  readonly id: string;
  readonly displayName: string;
  readonly fileName: string;
  readonly license: 'Apache-2.0' | 'SIL-OFL-1.1';
  readonly category: 'sans' | 'serif' | 'fantasy' | 'display';
}

export interface VectorArtwork2D {
  readonly polygons: readonly Polygon2D[];
  readonly bounds: BoundingBox2D;
  readonly opticalCenter: Vec2;
}

export interface TextLayoutRequest {
  readonly text: string;
  readonly targetHeightMm: number;
  readonly letterSpacingEm: number;
  readonly twoDigitScale: number;
  readonly indicator?: Indicator69Config;
  readonly showIndicator: boolean;
  readonly quality: CurveQuality;
}
