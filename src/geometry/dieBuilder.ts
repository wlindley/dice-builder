import type { Manifold, ManifoldToplevel, Mat4 } from 'manifold-3d';
import { type DiceProject, type FontRef, resolveDieConfig } from '../project';
import { type PolyhedronSpec, type ShapeRegistry, defaultShapeRegistry } from '../shapes';
import type { ParsedFont } from '../vector';
import { buildPolyhedronBody } from './bodyBuilder';
import { buildAllCutters } from './cutterTransform';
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
    if (cached) {
      return cached;
    }
    const loaded = resolveFont(ref);
    cache.set(key, loaded);
    return loaded;
  };
}

function subtractCutters(wasm: ManifoldToplevel, body: Manifold, cutters: readonly Manifold[]): Manifold {
  if (cutters.length === 0) {
    return body;
  }
  const combined = cutters.length === 1 ? cutters[0]! : wasm.Manifold.union(cutters);
  try {
    return body.subtract(combined);
  } finally {
    body.delete();
    if (cutters.length > 1) {
      combined.delete();
    }
    for (const c of cutters) {
      if (c !== combined) {
        c.delete();
      }
    }
  }
}

function applyOrientation(manifold: Manifold, spec: PolyhedronSpec, orientation: 'canonical' | 'print'): Manifold {
  if (orientation !== 'print') {
    return manifold;
  }
  try {
    return manifold.transform(spec.printOrientation.toMat4ColumnMajor() as Mat4);
  } finally {
    manifold.delete();
  }
}

/** Builds a complete engraved, oriented, and validated die mesh from a DiceProject. */
export function buildDieMesh(
  wasm: ManifoldToplevel,
  project: DiceProject,
  dieId: string,
  resolveFont: FontResolver,
  options: DieBuildOptions,
  registry: ShapeRegistry = defaultShapeRegistry,
): DieBuildResult {
  const resolvedDie = resolveDieConfig(project, dieId, registry);
  const shape = registry.byId(resolvedDie.shapeId);
  const spec = shape.build(resolvedDie.effectiveSizeMm, resolvedDie.shapeParams, resolvedDie.layoutPresetId);
  const memoizedFont = createMemoizedFontLookup(resolveFont);

  const body = buildPolyhedronBody(wasm, spec, resolvedDie.pointCut);
  let cutters: Manifold[];
  try {
    cutters = buildAllCutters(wasm, project, dieId, spec, memoizedFont, options, registry);
  } catch (err) {
    body.delete();
    throw err;
  }

  const engraved = subtractCutters(wasm, body, cutters);
  const finalManifold = applyOrientation(engraved, spec, options.orientation ?? 'canonical');
  try {
    const mesh = extractIndexedMesh(finalManifold);
    const validation = validateManifold(finalManifold, mesh);
    return { dieId, mesh, spec, validation };
  } finally {
    finalManifold.delete();
  }
}
