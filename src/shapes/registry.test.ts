import { describe, expect, it } from 'vitest';
import { D6CubeShape } from './platonic';
import { ShapeRegistry, defaultShapeRegistry } from './registry';

describe('ShapeRegistry', () => {
  it('registers all 7 standard and 5 variant die shapes in canonical order', () => {
    expect(defaultShapeRegistry.ids).toEqual([
      'd4-tetra',
      'd6-cube',
      'd8-octa',
      'd10-trap',
      'd100-trap',
      'd12-dodeca',
      'd20-icosa',
      'd4-crystal',
      'd3-crystal',
      'd4-shard',
      'd12-rhombic',
      'd2-coin',
    ]);
    expect(defaultShapeRegistry.all).toHaveLength(12);
  });

  it('retrieves each shape by id and builds valid specs at defaultSizeMm', () => {
    for (const id of defaultShapeRegistry.ids) {
      const shape = defaultShapeRegistry.byId(id);
      expect(shape.id).toBe(id);
      const spec = shape.build(shape.defaultSizeMm);
      expect(spec.shapeId).toBe(id);
      expect(spec.faces).toHaveLength(shape.faceCount);
    }
  });

  it('throws a clear error when looking up an unknown shape id', () => {
    expect(() => defaultShapeRegistry.byId('d1000-sphere')).toThrow(
      /unknown die shape/i,
    );
  });

  it('rejects duplicate shape ids when constructing a registry', () => {
    expect(
      () => new ShapeRegistry([new D6CubeShape(), new D6CubeShape()]),
    ).toThrow(/duplicate/i);
  });
});
