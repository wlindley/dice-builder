import { describe, expect, it } from 'vitest';
import {
  D100TrapShape,
  D10TrapShape,
  D12DodecaShape,
  D20IcosaShape,
  D2CoinShape,
  D4ShardShape,
  D4TetraShape,
  D6CubeShape,
  D8OctaShape,
  type DieShape,
  type PointCutConfig,
  type PolyhedronSpec,
} from '../shapes';
import { buildPolyhedronBody } from './bodyBuilder';
import { loadManifold } from './manifoldLoader';

const ALL_SHAPES: readonly DieShape[] = [
  new D4TetraShape(),
  new D6CubeShape(),
  new D8OctaShape(),
  new D10TrapShape(),
  new D100TrapShape(),
  new D12DodecaShape(),
  new D20IcosaShape(),
];

describe('buildPolyhedronBody', () => {
  it('builds valid watertight manifold bodies for all Standard 7 dice shapes', async () => {
    const wasm = await loadManifold();

    for (const shape of ALL_SHAPES) {
      const spec = shape.build(shape.defaultSizeMm);
      const body = buildPolyhedronBody(wasm, spec);
      try {
        expect(body.status()).toBe('NoError');
        expect(body.isEmpty()).toBe(false);
        expect(body.genus()).toBe(0);
        expect(body.volume()).toBeGreaterThan(0);

        const bb = body.boundingBox();
        expect(bb.min[0]).toBeCloseTo(spec.bounds3D.min.x, 3);
        expect(bb.max[0]).toBeCloseTo(spec.bounds3D.max.x, 3);
        expect(bb.min[2]).toBeCloseTo(spec.bounds3D.min.z, 3);
        expect(bb.max[2]).toBeCloseTo(spec.bounds3D.max.z, 3);
      } finally {
        body.delete();
      }
    }
  });

  it('matches exact analytical volumes for d4, d6, and d8', async () => {
    const wasm = await loadManifold();

    const d4 = buildPolyhedronBody(wasm, new D4TetraShape().build(20));
    const d6 = buildPolyhedronBody(wasm, new D6CubeShape().build(16));
    const d8 = buildPolyhedronBody(wasm, new D8OctaShape().build(16));
    try {
      expect(d4.volume()).toBeCloseTo(1000 * Math.sqrt(3), 2);
      expect(d6.volume()).toBeCloseTo(4096, 2);
      expect(d8.volume()).toBeCloseTo(2048 * Math.sqrt(3), 2);
    } finally {
      d4.delete();
      d6.delete();
      d8.delete();
    }
  });

  it('applies flat pointCut to all vertices and removes exact corner volume', async () => {
    const wasm = await loadManifold();
    const spec = new D6CubeShape().build(16);
    const cutDepthMm = 1.5;

    const uncut = buildPolyhedronBody(wasm, spec, { kind: 'none' });
    const cut = buildPolyhedronBody(wasm, spec, {
      kind: 'flat',
      cutDepthMm,
      scope: 'all',
    });
    try {
      const expectedCornerCut = 4 * Math.sqrt(3) * cutDepthMm ** 3;
      expect(uncut.volume() - cut.volume()).toBeCloseTo(expectedCornerCut, 2);
      expect(cut.status()).toBe('NoError');
      expect(cut.genus()).toBe(0);
    } finally {
      uncut.delete();
      cut.delete();
    }
  });

  it('applies acute-tips-only pointCut selectively to acute tips', async () => {
    const wasm = await loadManifold();
    const d6Spec = new D6CubeShape().build(16);
    const d4Spec = new D4TetraShape().build(20);

    const d6Cut = buildPolyhedronBody(wasm, d6Spec, {
      kind: 'flat',
      cutDepthMm: 1.5,
      scope: 'acute-tips-only',
    });
    const d4Uncut = buildPolyhedronBody(wasm, d4Spec);
    const d4Cut = buildPolyhedronBody(wasm, d4Spec, {
      kind: 'flat',
      cutDepthMm: 1.5,
      scope: 'acute-tips-only',
    });
    try {
      // Cube has no acute tips, so volume is unchanged.
      expect(d6Cut.volume()).toBeCloseTo(4096, 2);
      // Tetrahedron apex at z = 15 is truncated to z = 13.5.
      expect(d4Cut.volume()).toBeLessThan(d4Uncut.volume());
      expect(d4Cut.boundingBox().max[2]).toBeCloseTo(13.5, 3);
      expect(d4Cut.status()).toBe('NoError');
    } finally {
      d6Cut.delete();
      d4Uncut.delete();
      d4Cut.delete();
    }
  });

  it('throws on invalid vertices or over-deep pointCut and supports by-angle / by-group / allowPointCut: false', async () => {
    const wasm = await loadManifold();
    const d4Spec = new D4TetraShape().build(20);
    expect(() => buildPolyhedronBody(wasm, { ...d4Spec, vertices: d4Spec.vertices.slice(0, 3) })).toThrow(/at least 4/i);
    expect(() => buildPolyhedronBody(wasm, d4Spec, { kind: 'flat', cutDepthMm: 0, scope: 'all' })).toThrow(/cutDepthMm/i);
    expect(() => buildPolyhedronBody(wasm, d4Spec, { kind: 'flat', cutDepthMm: 50, scope: 'all' })).toThrow(/volume|empty|status/i);

    const cutVol = (spec: PolyhedronSpec, pc: PointCutConfig) => {
      const m = buildPolyhedronBody(wasm, spec, pc);
      try {
        expect(m.status()).toBe('NoError');
        expect(m.genus()).toBe(0);
        return { vol: m.volume(), bb: m.boundingBox() };
      } finally {
        m.delete();
      }
    };

    // Cube minEdgeAngleDeg is 90: by-angle 80 skips all, by-angle 90 cuts all, by-angle default (undefined) uses 90.
    expect(cutVol(new D6CubeShape().build(16), { kind: 'flat', cutDepthMm: 1.5, scope: 'by-angle', maxApexAngleDeg: 80 }).vol).toBeCloseTo(4096, 2);
    expect(cutVol(new D6CubeShape().build(16), { kind: 'flat', cutDepthMm: 1.5, scope: 'by-angle' }).vol).toBeLessThan(4096);

    // d2-coin has allowPointCut: false so even scope: 'all' at 3.0mm leaves volume unchanged.
    const coinSpec = new D2CoinShape().build(24);
    const coinUncut = cutVol(coinSpec, { kind: 'none' }).vol;
    expect(cutVol(coinSpec, { kind: 'flat', cutDepthMm: 3.0, scope: 'all' }).vol).toBeCloseTo(coinUncut, 3);

    // d4-shard selective by-group cuts (bottom-tip vs top-tip vs shoulder) and deep 4.0mm cut.
    const shard = new D4ShardShape().build(16);
    const shardBase = cutVol(shard, { kind: 'none' });
    const botCut = cutVol(shard, { kind: 'flat', cutDepthMm: 4.0, scope: 'by-group', groups: ['bottom-tip'] });
    const topCut = cutVol(shard, { kind: 'flat', cutDepthMm: 4.0, scope: 'by-group', groups: ['top-tip'] });
    const shCut = cutVol(shard, { kind: 'flat', cutDepthMm: 2.0, scope: 'by-group', groups: ['shoulder'] });
    expect(botCut.bb.min[2]).toBeCloseTo(shardBase.bb.min[2] + 4.0, 2);
    expect(botCut.bb.max[2]).toBeCloseTo(shardBase.bb.max[2], 2);
    expect(topCut.bb.max[2]).toBeCloseTo(shardBase.bb.max[2] - 4.0, 2);
    expect(topCut.bb.min[2]).toBeCloseTo(shardBase.bb.min[2], 2);
    expect(shCut.vol).toBeLessThan(shardBase.vol);
    expect(shCut.bb.min[2]).toBeCloseTo(shardBase.bb.min[2], 2);

    // d10-trap selective by-group cuts (pole vs equator) and deep 4.0mm pole cut.
    const d10 = new D10TrapShape().build(16);
    const d10Base = cutVol(d10, { kind: 'none' });
    const poleCut = cutVol(d10, { kind: 'flat', cutDepthMm: 4.0, scope: 'by-group', groups: ['pole'] });
    const eqCut = cutVol(d10, { kind: 'flat', cutDepthMm: 1.5, scope: 'by-group', groups: ['equator'] });
    expect(poleCut.bb.max[2]).toBeCloseTo(d10Base.bb.max[2] - 4.0, 2);
    expect(eqCut.vol).toBeLessThan(d10Base.vol);
    expect(eqCut.bb.max[2]).toBeCloseTo(d10Base.bb.max[2], 2);
  });
});
