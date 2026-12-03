import { describe, expect, it } from 'vitest';
import { loadManifold } from './manifoldLoader';

describe('loadManifold', () => {
  it('initializes and caches the manifold-3d WASM singleton', async () => {
    const first = await loadManifold();
    const second = await loadManifold();

    expect(first).toBe(second);
    expect(typeof first.Manifold.cube).toBe('function');
    expect(typeof first.CrossSection).toBe('function');

    const cube = first.Manifold.cube([2, 2, 2], true);
    try {
      expect(cube.status()).toBe('NoError');
      expect(cube.volume()).toBeCloseTo(8, 5);
    } finally {
      cube.delete();
    }
  });
});
