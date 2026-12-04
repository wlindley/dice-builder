import { describe, expect, it } from 'vitest';
import { Quaternion, Vec2, Vec3, signedArea2D } from '../math';
import { buildPolyhedronSpec } from './polyhedronBuilder';

function cubeVertices(half: number): readonly Vec3[] {
  return [
    new Vec3(-half, -half, -half),
    new Vec3(half, -half, -half),
    new Vec3(half, half, -half),
    new Vec3(-half, half, -half),
    new Vec3(-half, -half, half),
    new Vec3(half, -half, half),
    new Vec3(half, half, half),
    new Vec3(-half, half, half),
  ];
}

describe('buildPolyhedronSpec', () => {
  it('constructs exact faces, half-spaces, vertices, bounds, orientation, and finEdges', () => {
    const verts = cubeVertices(8);
    const spec = buildPolyhedronSpec({
      shapeId: 'd6-cube',
      sizeMm: 16,
      vertices: verts,
      faces: [
        { vertexIndices: [4, 5, 6, 7], defaultValue: '1' },
        { vertexIndices: [3, 2, 6, 7].reverse(), defaultValue: '2' }, // [7,6,2,3] wait: +Y is 3,2,6,7? Wait: 2=(8,8,-8), 6=(8,8,8), 7=(-8,8,8), 3=(-8,8,-8)
        { vertexIndices: [5, 1, 2, 6], defaultValue: '3' },
        { vertexIndices: [0, 4, 7, 3], defaultValue: '4' },
        { vertexIndices: [0, 1, 5, 4], defaultValue: '5' },
        { vertexIndices: [3, 2, 1, 0], defaultValue: '6' },
      ],
    });

    expect(spec.shapeId).toBe('d6-cube');
    expect(spec.faces).toHaveLength(6);
    expect(spec.halfSpaces).toHaveLength(6);
    expect(spec.vertices).toHaveLength(8);
    expect(spec.bounds3D.min.equals(new Vec3(-8, -8, -8))).toBe(true);
    expect(spec.bounds3D.max.equals(new Vec3(8, 8, 8))).toBe(true);

    for (const face of spec.faces) {
      expect(signedArea2D(face.boundary2D)).toBeGreaterThan(0);
      expect(face.inscribedRadiusMm).toBeCloseTo(8, 7);
      expect(face.slots).toHaveLength(1);
      expect(face.slots[0]!.anchor2D.equals(new Vec2(0, 0))).toBe(true);
    }

    for (const vertex of spec.vertices) {
      expect(vertex.outwardNormal.length).toBeCloseTo(1, 7);
      expect(vertex.isAcuteTip).toBe(false);
      expect(vertex.minEdgeAngleDeg).toBeCloseTo(90, 6);
      expect(vertex.group).toBe('corner');
    }
    expect(spec.allowPointCut).toBe(true);

    const rotatedTipNormal = spec.printOrientation.rotateVec3(
      spec.vertices[0]!.outwardNormal,
    );
    expect(rotatedTipNormal.equals(new Vec3(0, 0, -1), 1e-6)).toBe(true);
    expect(spec.finEdges).toHaveLength(3);
  });

  it('rejects invalid sizeMm, non-planar faces, and inward face winding', () => {
    const verts = cubeVertices(8);
    const badVerts = [...verts];
    badVerts[7] = new Vec3(-8, 8, 9);
    expect(() => buildPolyhedronSpec({ shapeId: 'd6-cube', sizeMm: 0, vertices: verts, faces: [{ vertexIndices: [4, 5, 6, 7], defaultValue: '1' }] })).toThrow(/sizeMm/i);
    expect(() => buildPolyhedronSpec({ shapeId: 'd6-cube', sizeMm: 16, vertices: badVerts, faces: [{ vertexIndices: [4, 5, 6, 7], defaultValue: '1' }] })).toThrow(/planar/i);
    expect(() => buildPolyhedronSpec({ shapeId: 'd6-cube', sizeMm: 16, vertices: verts, faces: [{ vertexIndices: [7, 6, 5, 4], defaultValue: '1' }] })).toThrow(/outward/i);
    expect(() => buildPolyhedronSpec({ shapeId: 'd6-cube', sizeMm: 16, vertices: verts, faces: [{ vertexIndices: [4, 5], defaultValue: '1' }] })).toThrow(/at least 3 vertices/i);
    expect(() => buildPolyhedronSpec({ shapeId: 'd6-cube', sizeMm: 16, vertices: verts, faces: [{ vertexIndices: [4, 5, 99], defaultValue: '1' }] })).toThrow(/invalid vertex index/i);
  });

  it('supports custom slots, frameOrigin, and explicit printOrientation tip selection', () => {
    const verts = cubeVertices(5);
    const spec = buildPolyhedronSpec({
      shapeId: 'd6-cube',
      sizeMm: 10,
      vertices: verts,
      printTipVertexIndex: 6,
      faces: [
        {
          vertexIndices: [4, 5, 6, 7],
          hintUp: new Vec3(0, 1, 0),
          slots: [
            {
              slotIndex: 0,
              anchor2D: new Vec2(1, 1),
              rotationDeg: 45,
              maxRadiusMm: 2,
              defaultValue: 'A',
            },
          ],
        },
        { vertexIndices: [7, 6, 2, 3], defaultValue: '2', defaultRotationDeg: 90 },
        { vertexIndices: [5, 1, 2, 6], defaultValue: '3' },
        { vertexIndices: [0, 4, 7, 3], defaultValue: '4' },
        { vertexIndices: [0, 1, 5, 4], defaultValue: '5' },
        { vertexIndices: [3, 2, 1, 0], defaultValue: '6' },
      ],
    });
    expect(spec.faces[0]!.slots[0]!.defaultValue).toBe('A');
    expect(spec.faces[1]!.slots[0]!.rotationDeg).toBe(90);
    expect(spec.faces[2]!.slots[0]!.rotationDeg).toBe(0);
    const rotated = spec.printOrientation.rotateVec3(spec.vertices[6]!.outwardNormal);
    expect(rotated.equals(new Vec3(0, 0, -1), 1e-6)).toBe(true);
    expect(spec.printOrientation).toBeInstanceOf(Quaternion);
  });

  it('excludes playable: false faces from spec.faces while keeping them in halfSpaces and topology', () => {
    const verts = cubeVertices(5);
    const spec = buildPolyhedronSpec({
      shapeId: 'd6-cube',
      sizeMm: 10,
      vertices: verts,
      faces: [
        { vertexIndices: [4, 5, 6, 7], defaultValue: '1' },
        { vertexIndices: [7, 6, 2, 3], playable: false },
        { vertexIndices: [5, 1, 2, 6], defaultValue: '2' },
        { vertexIndices: [0, 4, 7, 3], playable: false },
        { vertexIndices: [0, 1, 5, 4], defaultValue: '3' },
        { vertexIndices: [3, 2, 1, 0], defaultValue: '4' },
      ],
    });
    expect(spec.halfSpaces).toHaveLength(6);
    expect(spec.faces).toHaveLength(4);
    expect(spec.faces.map((f) => f.faceIndex)).toEqual([0, 1, 2, 3]);
    expect(spec.faces.map((f) => f.slots[0]!.defaultValue)).toEqual(['1', '2', '3', '4']);
    expect(spec.vertices).toHaveLength(8);
  });

  it('supports allowPointCut and vertexGroups with length/empty validation', () => {
    const verts = cubeVertices(5);
    const faces = [
      { vertexIndices: [4, 5, 6, 7], defaultValue: '1' },
      { vertexIndices: [7, 6, 2, 3], defaultValue: '2' },
      { vertexIndices: [5, 1, 2, 6], defaultValue: '3' },
      { vertexIndices: [0, 4, 7, 3], defaultValue: '4' },
      { vertexIndices: [0, 1, 5, 4], defaultValue: '5' },
      { vertexIndices: [3, 2, 1, 0], defaultValue: '6' },
    ];
    const groups = ['a', 'a', 'a', 'a', 'b', 'b', 'b', 'b'];
    const spec = buildPolyhedronSpec({ shapeId: 'd6-cube', sizeMm: 10, vertices: verts, faces, allowPointCut: false, vertexGroups: groups });
    expect(spec.allowPointCut).toBe(false);
    expect(spec.vertices.map((v) => v.group)).toEqual(groups);
    expect(() => buildPolyhedronSpec({ shapeId: 'd6-cube', sizeMm: 10, vertices: verts, faces, vertexGroups: ['a'] })).toThrow(/vertexGroups/i);
    expect(() => buildPolyhedronSpec({ shapeId: 'd6-cube', sizeMm: 10, vertices: verts, faces, vertexGroups: [...groups.slice(0, 7), ' '] })).toThrow(/group/i);
  });
});
