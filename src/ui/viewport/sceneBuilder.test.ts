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
  it('configures vertexColors material, soft shadow rig, and cameraKeyLight', () => {
    const rig = createViewportSceneRig(1.5);
    expect(rig.dieMesh.material.vertexColors).toBe(true);
    expect(rig.dieMesh.material.color.getHex()).toBe(0xffffff);
    expect(rig.dieMesh.material.roughness).toBeCloseTo(0.42, 5);
    expect(rig.dieMesh.material.metalness).toBeCloseTo(0.04, 5);
    expect(rig.dieMesh.castShadow).toBe(true);
    expect(rig.dieMesh.receiveShadow).toBe(true);
    expect(rig.cameraKeyLight.parent).toBe(rig.scene);
    expect(rig.cameraKeyLight.target.parent).toBe(rig.scene);
    expect(rig.cameraKeyLight.castShadow).toBe(true);
    expect(rig.cameraKeyLight.intensity).toBeCloseTo(2.3, 5);
    expect(rig.cameraKeyLight.shadow.mapSize.x).toBe(2048);
    expect(rig.cameraKeyLight.shadow.mapSize.y).toBe(2048);
    expect(rig.cameraKeyLight.shadow.camera.right).toBe(26);
    expect(rig.cameraKeyLight.shadow.camera.left).toBe(-26);
    expect(rig.cameraKeyLight.shadow.bias).toBeCloseTo(-0.0004, 6);
    expect(rig.cameraKeyLight.shadow.normalBias).toBeCloseTo(0.035, 6);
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
    expect(colorAttr.getX(0)).toBeCloseTo(0.84, 5);
    expect(colorAttr.getY(0)).toBeCloseTo(0.81, 5);
    expect(colorAttr.getZ(0)).toBeCloseTo(0.76, 5);
    shaded.dispose();
  });

  it('positions cameraKeyLight at raking angle relative to activeCamera even on bottom face', () => {
    const rig = createViewportSceneRig(1);
    const target = new THREE.Vector3(0, -8, 0);
    rig.orthoCamera.position.set(0, -38, 0);
    rig.orthoCamera.up.set(0, 0, -1);
    rig.orthoCamera.lookAt(target);

    updateCameraKeyLight(rig, rig.orthoCamera, target);

    // Light must sit on the camera side of the bottom face at distance ~30mm with raking lateral offset.
    const toLight = rig.cameraKeyLight.position.clone().sub(target);
    const toCam = rig.orthoCamera.position.clone().sub(target);
    expect(rig.cameraKeyLight.position.y).toBeLessThan(target.y);
    expect(toLight.dot(toCam)).toBeGreaterThan(0);
    expect(toLight.length()).toBeCloseTo(30, 4);
    expect(rig.cameraKeyLight.target.position.equals(target)).toBe(true);
  });
});
