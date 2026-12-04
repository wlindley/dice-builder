import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Plane } from '../../math';
import { D6CubeShape } from '../../shapes';
import { buildFaceGuideGroup, disposeGuideGroup } from './guideMesh';

describe('buildFaceGuideGroup', () => {
  it('builds 3 high-contrast flat ribbon meshes offset +0.06 mm with depthTest disabled', () => {
    const face = new D6CubeShape().build(16).faces[0]!;
    const group = buildFaceGuideGroup(face);

    expect(group.children).toHaveLength(3);
    expect(group.children.map((c) => c.name)).toEqual([
      'face-boundary-guide',
      'inscribed-circle-guide',
      'face-crosshair-guide',
    ]);

    const expectedColors = [0x0066ff, 0xea580c, 0x0f766e];
    const plane = Plane.fromPointAndNormal(face.frame.origin, face.frame.normal);

    group.children.forEach((child, idx) => {
      expect(child).toBeInstanceOf(THREE.Mesh);
      const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
      expect(mesh.renderOrder).toBe(10);
      expect(mesh.material).toBeInstanceOf(THREE.MeshBasicMaterial);
      expect(mesh.material.color.getHex()).toBe(expectedColors[idx]);
      expect(mesh.material.side).toBe(THREE.DoubleSide);
      expect(mesh.material.depthTest).toBe(false);
      expect(mesh.material.depthWrite).toBe(false);
      expect(mesh.geometry.getIndex()?.count).toBeGreaterThan(0);

      const attr = mesh.geometry.getAttribute('position');
      for (let i = 0; i < attr.count; i++) {
        const signedDist =
          face.frame.normal.x * attr.getX(i) +
          face.frame.normal.y * attr.getY(i) +
          face.frame.normal.z * attr.getZ(i) -
          plane.distance;
        expect(signedDist).toBeCloseTo(0.06, 5);
      }
    });

    // Crosshair consists of 2 bars -> 8 vertices, 4 triangles (12 indices).
    const crosshair = group.children[2] as THREE.Mesh;
    expect(crosshair.geometry.getAttribute('position').count).toBe(8);
    expect(crosshair.geometry.getIndex()?.count).toBe(12);

    disposeGuideGroup(group);
    expect(group.children).toHaveLength(0);
  });

  it('handles degenerate boundaries with fewer than 3 vertices cleanly', () => {
    const base = new D6CubeShape().build(16).faces[0]!;
    const degenerate = { ...base, boundary2D: base.boundary2D.slice(0, 2) };
    const group = buildFaceGuideGroup(degenerate);
    const boundary = group.children[0] as THREE.Mesh;
    expect(boundary.geometry.getAttribute('position').count).toBe(0);
    disposeGuideGroup(group);
  });

  it('disposeGuideGroup cleanly disposes both Mesh and Line children', () => {
    const face = new D6CubeShape().build(16).faces[0]!;
    const group = buildFaceGuideGroup(face);
    const legacyLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]),
      new THREE.LineBasicMaterial({ color: 0xffffff }),
    );
    group.add(legacyLine);

    expect(group.children).toHaveLength(4);
    disposeGuideGroup(group);
    expect(group.children).toHaveLength(0);
  });
});
