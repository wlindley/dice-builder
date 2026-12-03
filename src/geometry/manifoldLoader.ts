import Module, { type ManifoldToplevel } from 'manifold-3d';

let cachedPromise: Promise<ManifoldToplevel> | null = null;

async function initializeManifold(): Promise<ManifoldToplevel> {
  const wasm = await Module();
  wasm.setup();
  return wasm;
}

/** Lazily loads, initializes, and caches the singleton manifold-3d WASM instance. */
export function loadManifold(): Promise<ManifoldToplevel> {
  if (cachedPromise === null) {
    cachedPromise = initializeManifold().catch((err: unknown) => {
      cachedPromise = null;
      throw err;
    });
  }
  return cachedPromise;
}
