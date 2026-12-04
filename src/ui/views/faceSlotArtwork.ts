import type { FontResolver } from '../../geometry';
import {
  type DiceProject,
  type FaceContent,
  type ResolvedFaceConfig,
  resolveFaceConfig,
} from '../../project';
import type { FaceSlotSpec, FaceSpec, ShapeRegistry } from '../../shapes';
import {
  type VectorArtwork2D,
  buildBuiltinSymbolArtwork,
  parseSvgToArtwork,
  polygonsToSvgPathD,
} from '../../vector';

const TRANSFORM_EPSILON = 1e-6;

export interface FaceSlotSvgLayer {
  readonly slotIndex: number;
  readonly pathD: string;
  readonly transform: string;
}

interface SlotArtworkContext {
  readonly project: DiceProject;
  readonly faceConfig: ResolvedFaceConfig;
  readonly targetHeightMm: number;
  readonly resolveFont: FontResolver | null;
}

type SlotArtworkBuilder = (ctx: SlotArtworkContext) => VectorArtwork2D | null;

export function formatSvgCoord(value: number): string {
  const rounded = Number(value.toFixed(4));
  return rounded === 0 ? '0' : String(rounded);
}

/**
 * Converts Y-up slot translation & CCW rotation into an SVG Y-down transform string.
 * Negates both Y translation and rotation angle because SVG Y points downward.
 */
export function formatSlotSvgTransform(
  txMm: number,
  tyMm: number,
  rotationDeg: number,
): string {
  const parts: string[] = [];
  if (Math.abs(txMm) > TRANSFORM_EPSILON || Math.abs(tyMm) > TRANSFORM_EPSILON) {
    parts.push(`translate(${formatSvgCoord(txMm)} ${formatSvgCoord(-tyMm)})`);
  }
  if (Math.abs(rotationDeg) > TRANSFORM_EPSILON) {
    parts.push(`rotate(${formatSvgCoord(-rotationDeg)})`);
  }
  return parts.join(' ');
}

function buildTextSlotArtwork(ctx: SlotArtworkContext): VectorArtwork2D | null {
  if (!ctx.resolveFont) return null;
  const font = ctx.resolveFont(ctx.faceConfig.fontRef);
  return font.buildTextArtwork({
    text: ctx.faceConfig.text,
    targetHeightMm: ctx.targetHeightMm,
    letterSpacingEm: ctx.faceConfig.letterSpacingEm,
    twoDigitScale: ctx.faceConfig.twoDigitScale,
    indicator: ctx.faceConfig.indicator69,
    showIndicator: ctx.faceConfig.showIndicator69,
    quality: 'preview',
  });
}

function buildSymbolSlotArtwork(ctx: SlotArtworkContext): VectorArtwork2D {
  const { content } = ctx.faceConfig;
  if (content.kind !== 'symbol') {
    throw new Error(`Expected symbol content, got "${content.kind}"`);
  }
  return buildBuiltinSymbolArtwork(content.symbolId, ctx.targetHeightMm, 'preview');
}

function buildSvgSlotArtwork(ctx: SlotArtworkContext): VectorArtwork2D {
  const { content } = ctx.faceConfig;
  if (content.kind !== 'svg') {
    throw new Error(`Expected svg content, got "${content.kind}"`);
  }
  const asset = ctx.project.assets.svgs[content.assetId];
  if (!asset) {
    throw new Error(`Missing embedded SVG asset "${content.assetId}"`);
  }
  return parseSvgToArtwork(asset.sourceXml, ctx.targetHeightMm, 'preview');
}

const ARTWORK_BUILDERS: Readonly<Record<FaceContent['kind'], SlotArtworkBuilder>> = {
  blank: () => null,
  number: buildTextSlotArtwork,
  text: buildTextSlotArtwork,
  symbol: buildSymbolSlotArtwork,
  svg: buildSvgSlotArtwork,
};

/** Resolves and serializes a single face slot's vector artwork into an SVG path & transform. */
export function buildSlotSvgLayer(
  project: DiceProject,
  dieId: string,
  face: FaceSpec,
  slot: FaceSlotSpec,
  resolveFont: FontResolver | null,
  registry: ShapeRegistry,
): FaceSlotSvgLayer | null {
  const faceConfig = resolveFaceConfig(project, dieId, face.faceIndex, slot.defaultValue, registry);
  const targetHeightMm = slot.maxRadiusMm * 2 * faceConfig.scale;
  try {
    const artwork = ARTWORK_BUILDERS[faceConfig.content.kind]({
      project,
      faceConfig,
      targetHeightMm,
      resolveFont,
    });
    if (!artwork || artwork.polygons.length === 0) return null;
    const pathD = polygonsToSvgPathD(artwork.polygons);
    if (!pathD) return null;
    return {
      slotIndex: slot.slotIndex,
      pathD,
      transform: formatSlotSvgTransform(
        slot.anchor2D.x + faceConfig.offsetXMm,
        slot.anchor2D.y + faceConfig.offsetYMm,
        slot.rotationDeg + faceConfig.rotationDeg,
      ),
    };
  } catch {
    // Keep rendering remaining cards cleanly if an individual asset or font is unavailable.
    return null;
  }
}
