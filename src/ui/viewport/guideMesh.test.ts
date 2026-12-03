import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Plane } from '../../math';
import { D6CubeShape } from '../../shapes';
import { buildFaceGuideGroup, disposeGuideGroup } from './guideMesh';

describe('buildFaceGuideGroup', () => {
  it('builds boundary LineLoop, inscribed circle LineLoop, and crosshair LineSegments', () => {
    const face = new D6CubeShape().build(16).faces[0]!;
    const group = buildFaceGuideGroup(face);

    expect(group.children).toHaveLength(3);
    expect(group.children[0]).toBeInstanceOf(THREE.LineLoop);
    expect(group.children[1]).toBeInstanceOf(THREE.LineLoop);
    expect(group.children[2]).toBeInstanceOf(THREE.LineSegments);

    const boundary = group.children[0] as THREE.LineLoop;
    const pos = boundary.geometry.getAttribute('position');
    expect(pos.count).toBe(face.boundary2D.length);

    // Every guide vertex must sit +0.04 mm off the face plane along face normal.
    const plane = Plane.fromPointAndNormal(face.frame.origin, face.frame.normal);
    for (const child of group.children) {
      const line = child as THREE.Line;
      const attr = line.geometry.getAttribute('position');
      for (let i = 0; i < attr.count; i++) {
        const signedDist =
          face.frame.normal.x * attr.getX(i) +
          face.frame.normal.y * attr.getY(i) +
          face.frame.normal.z * attr.getZ(i) -
          plane.distance;
        expect(signedDist).toBeCloseTo(0.04, 5);
      }
    }

    disposeGuideGroup(group);
    expect(group.children).toHaveLength(0);
  });
});
