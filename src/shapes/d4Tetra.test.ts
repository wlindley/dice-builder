import { describe, expect, it } from 'vitest';
import { Vec2, Vec3, signedArea2D } from '../math';
import { D4TetraShape } from './d4Tetra';

describe('D4TetraShape', () => {
  const shape = new D4TetraShape();

  it('exposes expected metadata and layout presets', () => {
    expect(shape.id).toBe('d4-tetra');
    expect(shape.faceCount).toBe(4);
    expect(shape.defaultSizeMm).toBe(20);
    expect(shape.hasSixAndNine).toBe(false);
    expect(shape.parameterSpecs).toHaveLength(0);
    expect(shape.layoutPresets.map((p) => p.id)).toEqual(['top-read', 'bottom-read']);
  });

  it('builds exact regular tetrahedron geometry matching vertex-to-face height', () => {
    const height = 20;
    const spec = shape.build(height);

    expect(spec.faces).toHaveLength(4);
    expect(spec.halfSpaces).toHaveLength(4);
    expect(spec.vertices).toHaveLength(4);

    // Every vertex is an acute tip (60 deg face corner / ~70.5 deg apex).
    expect(spec.allowPointCut).toBe(true);
    for (const v of spec.vertices) {
      expect(v.isAcuteTip).toBe(true);
      expect(v.group).toBe('tip');
      expect(v.minEdgeAngleDeg).toBeCloseTo(60, 5);
      for (const plane of spec.halfSpaces) {
        expect(plane.signedDistanceTo(v.position)).toBeLessThanOrEqual(1e-7);
      }
    }

    // Distance from each vertex to its opposite face plane equals height.
    for (let i = 0; i < 4; i++) {
      const oppositePlane = spec.halfSpaces[i]!;
      const vertex = spec.vertices[i]!.position;
      expect(Math.abs(oppositePlane.signedDistanceTo(vertex))).toBeCloseTo(height, 4);
    }

    for (const face of spec.faces) {
      expect(signedArea2D(face.boundary2D)).toBeGreaterThan(0);
      expect(face.frame.normal.length).toBeCloseTo(1, 7);
      for (const localPt of face.boundary2D) {
        const worldPt = face.frame.toWorld(localPt);
        expect(spec.halfSpaces[face.faceIndex]!.signedDistanceTo(worldPt)).toBeCloseTo(
          0,
          7,
        );
      }
    }
  });

  it('places matching numbers around each vertex in top-read mode', () => {
    const spec = shape.build(20, undefined, 'top-read');

    for (let vIdx = 0; vIdx < 4; vIdx++) {
      const vPos = spec.vertices[vIdx]!.position;
      const expectedLabel = String(vIdx + 1);
      let matchCount = 0;

      for (const face of spec.faces) {
        expect(face.slots).toHaveLength(3);
        for (const slot of face.slots) {
          if (slot.defaultValue !== expectedLabel) continue;
          matchCount++;
          const worldAnchor = face.frame.toWorld(slot.anchor2D);
          // Slot anchor must be closer to its vertex than to the other vertices on this face.
          const distToTarget = worldAnchor.distanceTo(vPos);
          for (let other = 0; other < 4; other++) {
            if (other !== vIdx) {
              expect(distToTarget).toBeLessThan(
                worldAnchor.distanceTo(spec.vertices[other]!.position),
              );
            }
          }
          // Glyph +Y (up) points toward the vertex corner.
          const glyphUp2D = new Vec2(0, 1).rotate((slot.rotationDeg * Math.PI) / 180);
          const toVertex2D = face.frame
            .toLocal(vPos)
            .sub(slot.anchor2D)
            .normalized();
          expect(glyphUp2D.dot(toVertex2D)).toBeCloseTo(1, 5);
        }
      }
      // Exactly 3 faces meet at each vertex.
      expect(matchCount).toBe(3);
    }
  });

  it('places matching numbers along opposite base edges in bottom-read mode', () => {
    const spec = shape.build(20, undefined, 'bottom-read');

    // When resting on face k (opposite vertex k), all 3 visible faces share an edge with face k
    // and display vertex k's number along that bottom edge, upright toward vertex k.
    for (let vIdx = 0; vIdx < 4; vIdx++) {
      const vPos = spec.vertices[vIdx]!.position;
      const expectedLabel = String(vIdx + 1);
      const restingPlane = spec.halfSpaces[vIdx]!;
      let matchCount = 0;

      for (const face of spec.faces) {
        if (face.faceIndex === vIdx) continue;
        const matchingSlots = face.slots.filter(
          (s) => s.defaultValue === expectedLabel,
        );
        expect(matchingSlots).toHaveLength(1);
        const slot = matchingSlots[0]!;
        matchCount++;

        const worldAnchor = face.frame.toWorld(slot.anchor2D);
        // Must sit near the resting plane (opposite vPos), not near vPos.
        expect(Math.abs(restingPlane.signedDistanceTo(worldAnchor))).toBeLessThan(
          worldAnchor.distanceTo(vPos) * 0.5,
        );
        // Glyph +Y points toward apex vPos (upright when resting on face vIdx).
        const glyphUp2D = new Vec2(0, 1).rotate((slot.rotationDeg * Math.PI) / 180);
        const toApex2D = face.frame
          .toLocal(vPos)
          .sub(slot.anchor2D)
          .normalized();
        expect(glyphUp2D.dot(toApex2D)).toBeCloseTo(1, 5);
      }
      expect(matchCount).toBe(3);
    }
  });

  it('rejects invalid sizeMm and unknown layoutPresetId', () => {
    expect(() => shape.build(-1)).toThrow(/sizeMm/i);
    expect(() => shape.build(20, undefined, 'invalid-preset')).toThrow(/preset/i);
  });

  it('rotates lowest sharp tip downward in printOrientation', () => {
    const spec = shape.build(20);
    const tip = spec.vertices.find((v) =>
      spec.printOrientation.rotateVec3(v.outwardNormal).equals(new Vec3(0, 0, -1), 1e-6),
    );
    expect(tip).toBeDefined();
    expect(spec.finEdges).toHaveLength(3);
  });
});
