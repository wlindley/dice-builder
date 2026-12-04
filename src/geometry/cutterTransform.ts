import type { Manifold, ManifoldToplevel, Mat4 } from 'manifold-3d';
import type { FaceFrame } from '../math';
import {
  type DiceProject,
  type FaceContent,
  type ResolvedFaceConfig,
  resolveFaceConfig,
} from '../project';
import type {
  FaceSlotSpec,
  FaceSpec,
  PolyhedronSpec,
  ShapeRegistry,
} from '../shapes';
import {
  type VectorArtwork2D,
  buildBuiltinSymbolArtwork,
  parseSvgToArtwork,
} from '../vector';
import { buildEngravingCutter } from './engravingBuilder';
import type { DieBuildOptions, FontResolver } from './types';

const DEG_TO_RAD = Math.PI / 180;

/** Composes local slot rotation/anchor + face offset/rotation into a 3D face-frame Mat4. */
export function composeSlotTransform(
  frame: FaceFrame,
  slot: FaceSlotSpec,
  faceConfig: ResolvedFaceConfig,
): Mat4 {
  const rad = (slot.rotationDeg + faceConfig.rotationDeg) * DEG_TO_RAD;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const tx = slot.anchor2D.x + faceConfig.offsetXMm;
  const ty = slot.anchor2D.y + faceConfig.offsetYMm;

  const u = frame.uAxis;
  const v = frame.vAxis;
  const n = frame.normal;
  const col0 = u.scale(c).add(v.scale(s));
  const col1 = u.scale(-s).add(v.scale(c));
  const col3 = frame.origin.add(u.scale(tx)).add(v.scale(ty));

  return [
    col0.x, col0.y, col0.z, 0,
    col1.x, col1.y, col1.z, 0,
    n.x, n.y, n.z, 0,
    col3.x, col3.y, col3.z, 1,
  ];
}

interface ArtworkContext {
  readonly project: DiceProject;
  readonly faceConfig: ResolvedFaceConfig;
  readonly targetHeightMm: number;
  readonly resolveFont: FontResolver;
  readonly options: DieBuildOptions;
}

type FaceArtworkBuilder = (ctx: ArtworkContext) => VectorArtwork2D | null;

function buildTextArtwork(ctx: ArtworkContext): VectorArtwork2D {
  const { faceConfig, targetHeightMm, resolveFont, options } = ctx;
  const font = resolveFont(faceConfig.fontRef);
  return font.buildTextArtwork({
    text: faceConfig.text,
    targetHeightMm,
    letterSpacingEm: faceConfig.letterSpacingEm,
    twoDigitScale: faceConfig.twoDigitScale,
    indicator: faceConfig.indicator69,
    showIndicator: faceConfig.showIndicator69,
    quality: options.quality,
  });
}

function buildSymbolArtwork(ctx: ArtworkContext): VectorArtwork2D {
  const { content } = ctx.faceConfig;
  if (content.kind !== 'symbol') {
    throw new Error(`Expected symbol content, got "${content.kind}"`);
  }
  return buildBuiltinSymbolArtwork(content.symbolId, ctx.targetHeightMm, ctx.options.quality);
}

function buildSvgArtwork(ctx: ArtworkContext): VectorArtwork2D {
  const { content, faceIndex } = ctx.faceConfig;
  if (content.kind !== 'svg') {
    throw new Error(`Expected svg content, got "${content.kind}"`);
  }
  const asset = ctx.project.assets.svgs[content.assetId];
  if (!asset) {
    throw new Error(`Missing embedded SVG asset "${content.assetId}" for face ${faceIndex}`);
  }
  return parseSvgToArtwork(asset.sourceXml, ctx.targetHeightMm, ctx.options.quality);
}

const ARTWORK_BUILDERS: Readonly<Record<FaceContent['kind'], FaceArtworkBuilder>> = {
  blank: () => null,
  number: buildTextArtwork,
  text: buildTextArtwork,
  symbol: buildSymbolArtwork,
  svg: buildSvgArtwork,
};

function buildSlotCutter(
  wasm: ManifoldToplevel,
  project: DiceProject,
  dieId: string,
  faceSpec: FaceSpec,
  slot: FaceSlotSpec,
  resolveFont: FontResolver,
  options: DieBuildOptions,
  registry: ShapeRegistry,
): Manifold | null {
  const faceConfig = resolveFaceConfig(project, dieId, faceSpec.faceIndex, slot.defaultValue, registry);
  const targetHeightMm = slot.maxRadiusMm * 2 * faceConfig.scale;
  const artwork = ARTWORK_BUILDERS[faceConfig.content.kind]({
    project,
    faceConfig,
    targetHeightMm,
    resolveFont,
    options,
  });
  if (!artwork) {
    return null;
  }
  const localCutter = buildEngravingCutter(
    wasm,
    artwork,
    faceConfig.depthMm,
    faceConfig.draftAngleDeg,
    options.quality,
  );
  if (!localCutter) {
    return null;
  }
  try {
    return localCutter.transform(composeSlotTransform(faceSpec.frame, slot, faceConfig));
  } finally {
    localCutter.delete();
  }
}

/** Builds and transforms engraving cutters for every non-blank slot of a die. */
export function buildAllCutters(
  wasm: ManifoldToplevel,
  project: DiceProject,
  dieId: string,
  spec: PolyhedronSpec,
  resolveFont: FontResolver,
  options: DieBuildOptions,
  registry: ShapeRegistry,
): Manifold[] {
  const cutters: Manifold[] = [];
  try {
    for (const faceSpec of spec.faces) {
      for (const slot of faceSpec.slots) {
        const cutter = buildSlotCutter(
          wasm, project, dieId, faceSpec, slot, resolveFont, options, registry,
        );
        if (cutter) {
          cutters.push(cutter);
        }
      }
    }
    return cutters;
  } catch (err) {
    for (const c of cutters) {
      c.delete();
    }
    throw err;
  }
}
