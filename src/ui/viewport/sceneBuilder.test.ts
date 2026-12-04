import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BoundingBox3D, Vec3 } from '../../math';
import { D6CubeShape } from '../../shapes';
import {
  buildCrispBufferGeometry,
  createViewportSceneRig,
  updateCameraKeyLight,
} from './sceneBuilder';

describe('sceneBuilder', () => {
  it('configures vertexColors material and cameraKeyLight in scene rig', () => {
    const rig = createViewportSceneRig(1.5);
    expect(rig.dieMesh.material.vertexColors).toBe(true);
    expect(rig.dieMesh.material.color.getHex()).toBe(0xffffff);
    expect(rig.dieMesh.material.roughness).toBeCloseTo(0.42, 5);
    expect(rig.dieMesh.material.metalness).toBeCloseTo(0.04, 5);
    expect(rig.cameraKeyLight.parent).toBe(rig.scene);
    expect(rig.cameraKeyLight.target.parent).toBe(rig.scene);
  });

  it('attaches cavity vertex color attribute when PolyhedronSpec is supplied', () => {
    const spec = new D6CubeShape().build(16);
    const mesh = {
      positions: new Float32Array([-1, -1, 8, 1, -1, 8, 0, 1, 8]),
      indices: new Uint32Array([0, 1, 2]),
      triangleCount: 1,
      volumeMm3: 1,
      bounds: new BoundingBox3D(new Vec3(-1, -1, 8), new Vec3(1, 1, 8)),
    };

    const plain = buildCrispBufferGeometry(mesh);
    expect(plain.getAttribute('color')).toBeUndefined();
    plain.dispose();

    const shaded = buildCrispBufferGeometry(mesh, spec);
    const colorAttr = shaded.getAttribute('color');
    expect(colorAttr).toBeDefined();
    expect(colorAttr.count).toBe(3);
    expect(colorAttr.getX(0)).toBeCloseTo(0.80, 5);
    expect(colorAttr.getY(0)).toBeCloseTo(0.77, 5);
    expect(colorAttr.getZ(0)).toBeCloseTo(0.71, 5);
    shaded.dispose();
  });

  it('positions cameraKeyLight relative to activeCamera even when inspecting bottom face', () => {
    const rig = createViewportSceneRig(1);
    const target = new THREE.Vector3(0, -8, 0);
    rig.orthoCamera.position.set(0, -38, 0);
    rig.orthoCamera.up.set(0, 0, -1);
    rig.orthoCamera.lookAt(target);

    updateCameraKeyLight(rig, rig.orthoCamera, target);

    // Light must sit behind camera (-Y beyond -38) so bottom face receives direct raking light.
    expect(rig.cameraKeyLight.position.y).toBeLessThan(-38);
    expect(rig.cameraKeyLight.target.position.equals(target)).toBe(true);
  });
});
