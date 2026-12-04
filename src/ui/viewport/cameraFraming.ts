import * as THREE from 'three';
import { Vec3 } from '../../math';
import type { FaceCameraPose } from './cameraMath';
import type { ViewportSceneRig } from './sceneBuilder';

export const PERSPECTIVE_FOV_DEG = 38;

/** Updates camera frustums when the viewport container resizes. */
export function resizeCameras(rig: ViewportSceneRig, width: number, height: number): void {
  const aspect = Math.max(width, 1) / Math.max(height, 1);
  rig.perspCamera.aspect = aspect;
  rig.perspCamera.updateProjectionMatrix();

  const halfH = Math.abs(rig.orthoCamera.top);
  rig.orthoCamera.left = -halfH * aspect;
  rig.orthoCamera.right = halfH * aspect;
  rig.orthoCamera.updateProjectionMatrix();
}

function syncToOrthographic(
  rig: ViewportSceneRig,
  target: THREE.Vector3,
  tanHalfFov: number,
): THREE.OrthographicCamera {
  const aspect = rig.perspCamera.aspect;
  const dist = Math.max(rig.perspCamera.position.distanceTo(target), 1);
  const halfH = dist * tanHalfFov;
  rig.orthoCamera.position.copy(rig.perspCamera.position);
  rig.orthoCamera.up.copy(rig.perspCamera.up);
  rig.orthoCamera.top = halfH;
  rig.orthoCamera.bottom = -halfH;
  rig.orthoCamera.left = -halfH * aspect;
  rig.orthoCamera.right = halfH * aspect;
  rig.orthoCamera.zoom = 1;
  rig.orthoCamera.lookAt(target);
  rig.orthoCamera.updateProjectionMatrix();
  return rig.orthoCamera;
}

function syncToPerspective(
  rig: ViewportSceneRig,
  target: THREE.Vector3,
  tanHalfFov: number,
): THREE.PerspectiveCamera {
  const visibleHalfH = Math.abs(rig.orthoCamera.top) / Math.max(rig.orthoCamera.zoom, 0.05);
  const dist = visibleHalfH / tanHalfFov;
  const dir = rig.orthoCamera.position.clone().sub(target);
  if (dir.lengthSq() < 1e-8) {
    dir.set(0, 0, 1);
  }
  rig.perspCamera.position.copy(target).add(dir.normalize().multiplyScalar(dist));
  rig.perspCamera.up.copy(rig.orthoCamera.up);
  rig.perspCamera.lookAt(target);
  rig.perspCamera.updateProjectionMatrix();
  return rig.perspCamera;
}

/** Synchronizes the target camera to match the currently active camera's framing. */
export function syncCameraForModeSwitch(
  rig: ViewportSceneRig,
  target: THREE.Vector3,
  toOrthographic: boolean,
): THREE.PerspectiveCamera | THREE.OrthographicCamera {
  const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(PERSPECTIVE_FOV_DEG * 0.5));
  return toOrthographic
    ? syncToOrthographic(rig, target, tanHalfFov)
    : syncToPerspective(rig, target, tanHalfFov);
}

/** Returns the default three-quarter studio orbit pose for a die of `radiusMm`. */
export function computeDefaultOrbitPose(radiusMm: number): FaceCameraPose {
  const r = Math.max(radiusMm, 8);
  return {
    position: new Vec3(r * 2.1, r * 1.7, r * 2.4),
    target: new Vec3(0, 0, 0),
    up: new Vec3(0, 1, 0),
    orthoHalfExtent: r * 1.45,
  };
}
