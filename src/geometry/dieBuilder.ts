import type { Manifold, ManifoldToplevel, Mat4 } from 'manifold-3d';
import { type DiceProject, type FinSupportConfig, type FontRef, resolveDieConfig } from '../project';
import { type PolyhedronSpec, type ShapeRegistry, defaultShapeRegistry } from '../shapes';
import type { ParsedFont } from '../vector';
import { buildPolyhedronBody } from './bodyBuilder';
import { buildAllCutters } from './cutterTransform';
import { buildFinSupports } from './finSupports';
import { extractIndexedMesh, validateManifold } from './meshValidation';
import type { DieBuildOptions, DieBuildResult, FontResolver } from './types';

export { validateManifold } from './meshValidation';

function fontCacheKey(ref: FontRef): string {
  return ref.kind === 'bundled' ? `bundled:${ref.id}` : `embedded:${ref.assetId}`;
}

function createMemoizedFontLookup(resolveFont: FontResolver): FontResolver {
  const cache = new Map<string, ParsedFont>();
  return (ref: FontRef) => {
    const key = fontCacheKey(ref);
    const cached = cache.get(key);
    if (cached) return cached;
    const loaded = resolveFont(ref);
    cache.set(key, loaded);
    return loaded;
  };
}

function subtractCutters(wasm: ManifoldToplevel, body: Manifold, cutters: readonly Manifold[]): Manifold {
  if (cutters.length === 0) return body;
  const combined = cutters.length === 1 ? cutters[0]! : wasm.Manifold.union(cutters);
  try {
    return body.subtract(combined);
  } finally {
    body.delete();
    if (cutters.length > 1) combined.delete();
    for (const c of cutters) {
      if (c !== combined) c.delete();
    }
  }
}

function applyOrientation(manifold: Manifold, spec: PolyhedronSpec, orientation: 'canonical' | 'print'): Manifold {
  if (orientation !== 'print') return manifold;
  try {
    return manifold.transform(spec.printOrientation.toMat4ColumnMajor() as Mat4);
  } finally {
    manifold.delete();
  }
}

function orientFinSupports(
  rawFins: Manifold,
  spec: PolyhedronSpec,
  orientation: 'canonical' | 'print',
): Manifold {
  if (orientation === 'print') return rawFins;
  try {
    return rawFins.transform(spec.printOrientation.inverse().toMat4ColumnMajor() as Mat4);
  } finally {
    rawFins.delete();
  }
}

function attachFinSupports(
  wasm: ManifoldToplevel,
  orientedBody: Manifold,
  spec: PolyhedronSpec,
  finConfig: FinSupportConfig,
  orientation: 'canonical' | 'print',
): Manifold {
  let fins: Manifold | null = null;
  let keepBody = false;
  try {
    const minDieZ = orientation === 'print' ? orientedBody.boundingBox().min[2] : undefined;
    const rawFins = buildFinSupports(wasm, spec, finConfig, minDieZ);
    if (!rawFins) {
      keepBody = true;
      return orientedBody;
    }
    fins = orientFinSupports(rawFins, spec, orientation);
    return wasm.Manifold.union([orientedBody, fins]);
  } finally {
    fins?.delete();
    if (!keepBody) orientedBody.delete();
  }
}

function snapToBuildPlate(manifold: Manifold): Manifold {
  const minZ = manifold.boundingBox().min[2];
  if (Math.abs(minZ) <= 1e-9) return manifold;
  try {
    return manifold.translate([0, 0, -minZ]);
  } finally {
    manifold.delete();
  }
}

/** Builds a complete engraved/blank, oriented, supported, and validated die mesh from a DiceProject. */
export function buildDieMesh(
  wasm: ManifoldToplevel,
  project: DiceProject,
  dieId: string,
  resolveFont: FontResolver,
  options: DieBuildOptions,
  registry: ShapeRegistry = defaultShapeRegistry,
): DieBuildResult {
  const resolvedDie = resolveDieConfig(project, dieId, registry);
  const spec = registry.byId(resolvedDie.shapeId).build(
    resolvedDie.effectiveSizeMm,
    resolvedDie.shapeParams,
    resolvedDie.layoutPresetId,
  );
  const isBlank = options.mode === 'blank';
  const body = buildPolyhedronBody(
    wasm, spec, resolvedDie.pointCut, resolvedDie.edgeProfile,
    isBlank ? resolvedDie.effectiveBlankWallThicknessMm : 0,
  );

  let engraved: Manifold;
  if (isBlank) {
    engraved = body;
  } else {
    let cutters: Manifold[];
    try {
      cutters = buildAllCutters(wasm, project, dieId, spec, createMemoizedFontLookup(resolveFont), options, registry);
    } catch (err) {
      body.delete();
      throw err;
    }
    engraved = subtractCutters(wasm, body, cutters);
  }

  const includeFins = options.includeFinSupports === true;
  const orientation = options.orientation ?? 'canonical';
  const oriented = applyOrientation(engraved, spec, orientation);
  const supported = includeFins
    ? attachFinSupports(wasm, oriented, spec, resolvedDie.finSupports, orientation)
    : oriented;
  const finalManifold = orientation === 'print' ? snapToBuildPlate(supported) : supported;
  try {
    const mesh = extractIndexedMesh(finalManifold);
    return { dieId, mesh, spec, validation: validateManifold(finalManifold, mesh) };
  } finally {
    finalManifold.delete();
  }
}
