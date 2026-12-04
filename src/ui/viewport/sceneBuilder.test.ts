import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BoundingBox3D, Vec3 } from '../../math';
import { D6CubeShape } from '../../shapes';
import {
  buildCrispBufferGeometry,
  createViewportSceneRig,
  updateCameraKeyLight,
  updateDiePreviewMesh,
  updateXrayPreviewMeshes,
} from './sceneBuilder';

describe('sceneBuilder', () => {
  it('configures vertexColors material, soft shadow rig, and cameraKeyLight', () => {
    const rig = createViewportSceneRig(1.5);
    expect(rig.dieMesh.material.vertexColors).toBe(true);
    expect(rig.dieMesh.material.color.getHex()).toBe(0xffffff);
    expect(rig.dieMesh.material.roughness).toBeCloseTo(0.82, 5);
    expect(rig.dieMesh.material.metalness).toBeCloseTo(0.0, 5);
    expect(rig.dieMesh.castShadow).toBe(true);
    expect(rig.dieMesh.receiveShadow).toBe(true);
    expect(rig.cameraKeyLight.parent).toBe(rig.scene);
    expect(rig.cameraKeyLight.target.parent).toBe(rig.scene);
    expect(rig.cameraKeyLight.castShadow).toBe(true);
    expect(rig.cameraKeyLight.intensity).toBeCloseTo(1.35, 5);
    expect(rig.cameraKeyLight.shadow.mapSize.x).toBe(2048);
    expect(rig.cameraKeyLight.shadow.mapSize.y).toBe(2048);
    expect(rig.cameraKeyLight.shadow.camera.right).toBe(18);
    expect(rig.cameraKeyLight.shadow.camera.left).toBe(-18);
    expect(rig.cameraKeyLight.shadow.camera.top).toBe(18);
    expect(rig.cameraKeyLight.shadow.camera.bottom).toBe(-18);
    expect(rig.cameraKeyLight.shadow.bias).toBeCloseTo(-0.0002, 6);
    expect(rig.cameraKeyLight.shadow.normalBias).toBeCloseTo(0.008, 6);

    const hemi = rig.scene.children.find(
      (c): c is THREE.HemisphereLight => c instanceof THREE.HemisphereLight,
    );
    expect(hemi?.intensity).toBeCloseTo(0.85, 5);
    const dirIntensities = rig.scene.children
      .filter((c): c is THREE.DirectionalLight => c instanceof THREE.DirectionalLight)
      .map((l) => l.intensity);
    expect(dirIntensities).toEqual([1.35, 0.38, 0.4]);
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

  it('switches dieMesh between cavity vertex colors and uniform matte resin', () => {
    const rig = createViewportSceneRig(1);
    const spec = new D6CubeShape().build(16);
    const mesh = {
      positions: new Float32Array([-1, -1, 8, 1, -1, 8, 0, 1, 8]),
      indices: new Uint32Array([0, 1, 2]),
      triangleCount: 1,
      volumeMm3: 1,
      bounds: new BoundingBox3D(new Vec3(-1, -1, 8), new Vec3(1, 1, 8)),
    };

    updateDiePreviewMesh(rig.dieMesh, mesh, spec, undefined, false);
    expect(rig.dieMesh.visible).toBe(true);
    expect(rig.dieMesh.material.vertexColors).toBe(false);
    expect(rig.dieMesh.material.color.r).toBeCloseTo(0.84, 4);
    expect(rig.dieMesh.material.color.g).toBeCloseTo(0.81, 4);
    expect(rig.dieMesh.material.color.b).toBeCloseTo(0.76, 4);
    expect(rig.dieMesh.geometry.getAttribute('color')).toBeUndefined();

    updateDiePreviewMesh(rig.dieMesh, mesh, spec, undefined, true);
    expect(rig.dieMesh.material.vertexColors).toBe(true);
    expect(rig.dieMesh.material.color.getHex()).toBe(0xffffff);
    expect(rig.dieMesh.geometry.getAttribute('color')).toBeDefined();
    rig.dieMesh.geometry.dispose();
  });

  it('creates hidden warm amber-gold blankMesh and toggles X-Ray shell/blank rendering', () => {
    const rig = createViewportSceneRig(1);
    expect(rig.blankMesh.name).toBe('blank-xray-mesh');
    expect(rig.blankMesh.visible).toBe(false);
    expect(rig.blankMesh.castShadow).toBe(false);
    expect(rig.blankMesh.receiveShadow).toBe(true);
    expect(rig.blankMesh.material.color.getHex()).toBe(0xeab308);
    expect(rig.blankMesh.material.roughness).toBeCloseTo(0.72, 5);
    expect(rig.blankMesh.material.metalness).toBeCloseTo(0.0, 5);

    const spec = new D6CubeShape().build(16);
    const makeResult = (dieId: string, z: number) => ({
      dieId,
      spec,
      mesh: {
        positions: new Float32Array([-1, -1, z, 1, -1, z, 0, 1, z]),
        indices: new Uint32Array([0, 1, 2]),
        triangleCount: 1,
        volumeMm3: 1,
        bounds: new BoundingBox3D(new Vec3(-1, -1, z), new Vec3(1, 1, z)),
      },
      validation: { isManifold: true, statusCode: 0, triangleCount: 1, volumeMm3: 1, errors: [] },
    });
    const master = makeResult('d6', 8);
    const blank = makeResult('d6', 6.5);

    updateXrayPreviewMeshes(rig, master, blank, undefined, 'xray', false);
    expect(rig.dieMesh.visible).toBe(true);
    expect(rig.dieMesh.material.transparent).toBe(true);
    expect(rig.dieMesh.material.opacity).toBeCloseTo(0.3, 5);
    expect(rig.dieMesh.material.depthWrite).toBe(false);
    expect(rig.dieMesh.material.vertexColors).toBe(true);
    expect(rig.dieMesh.renderOrder).toBe(2);
    expect(rig.dieMesh.rotation.x).toBe(0);
    expect(rig.blankMesh.visible).toBe(true);
    expect(rig.blankMesh.renderOrder).toBe(1);
    expect(rig.blankMesh.rotation.x).toBe(0);

    updateXrayPreviewMeshes(rig, master, blank, undefined, 'xray', true);
    expect(rig.dieMesh.rotation.x).toBeCloseTo(-Math.PI / 2, 6);
    expect(rig.blankMesh.rotation.x).toBeCloseTo(-Math.PI / 2, 6);
    expect(rig.dieMesh.material.vertexColors).toBe(false);

    updateXrayPreviewMeshes(rig, master, null, undefined, 'xray', false);
    expect(rig.blankMesh.visible).toBe(false);

    updateXrayPreviewMeshes(rig, master, blank, undefined, 'master', false);
    expect(rig.blankMesh.visible).toBe(false);
    expect(rig.dieMesh.material.transparent).toBe(false);
    expect(rig.dieMesh.material.opacity).toBe(1);
    expect(rig.dieMesh.material.depthWrite).toBe(true);
    expect(rig.dieMesh.renderOrder).toBe(0);

    updateXrayPreviewMeshes(rig, null, blank, undefined, 'xray', false);
    expect(rig.dieMesh.visible).toBe(false);
    expect(rig.blankMesh.visible).toBe(false);

    rig.dieMesh.geometry.dispose();
    rig.blankMesh.geometry.dispose();
  });
});
