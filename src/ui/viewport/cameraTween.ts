import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { FaceCameraPose } from './cameraMath';

const DEFAULT_TWEEN_DURATION_MS = 260;

/** Active eased interpolation state between two camera poses. */
export interface CameraTweenState {
  readonly startMs: number;
  readonly durationMs: number;
  readonly startPos: THREE.Vector3;
  readonly endPos: THREE.Vector3;
  readonly startTarget: THREE.Vector3;
  readonly endTarget: THREE.Vector3;
  readonly startUp: THREE.Vector3;
  readonly endUp: THREE.Vector3;
  readonly startOrthoHalfH: number;
  readonly endOrthoHalfH: number;
}

function easeOutCubic(t: number): number {
  const clamped = Math.min(Math.max(t, 0), 1);
  return 1 - (1 - clamped) ** 3;
}

function interpolateUp(
  startUp: THREE.Vector3,
  endUp: THREE.Vector3,
  viewDir: THREE.Vector3,
  alpha: number,
): THREE.Vector3 {
  const blended = startUp.clone().lerp(endUp, alpha);
  if (blended.lengthSq() > 1e-6) {
    return blended.normalize();
  }
  // Avoid zero-length up vector during exact 180-degree up-axis flips.
  const fallback = viewDir.clone().cross(startUp);
  return fallback.lengthSq() > 1e-6 ? fallback.normalize() : endUp.clone();
}

/** Creates a new camera tween starting at `nowMs` toward `pose`. */
export function createCameraTween(
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera,
  controls: OrbitControls,
  orthoCamera: THREE.OrthographicCamera,
  pose: FaceCameraPose,
  nowMs: number,
  durationMs = DEFAULT_TWEEN_DURATION_MS,
): CameraTweenState {
  const startOrthoHalfH = Math.abs(orthoCamera.top) / Math.max(orthoCamera.zoom, 0.05);
  return {
    startMs: nowMs,
    durationMs,
    startPos: camera.position.clone(),
    endPos: new THREE.Vector3(pose.position.x, pose.position.y, pose.position.z),
    startTarget: controls.target.clone(),
    endTarget: new THREE.Vector3(pose.target.x, pose.target.y, pose.target.z),
    startUp: camera.up.clone().normalize(),
    endUp: new THREE.Vector3(pose.up.x, pose.up.y, pose.up.z).normalize(),
    startOrthoHalfH,
    endOrthoHalfH: pose.orthoHalfExtent,
  };
}

/**
 * Advances `tween` to `nowMs`. Returns `true` while still animating and `false` once finished.
 */
export function stepCameraTween(
  tween: CameraTweenState,
  nowMs: number,
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera,
  controls: OrbitControls,
  orthoCamera: THREE.OrthographicCamera,
  aspect: number,
): boolean {
  const raw = tween.durationMs > 0 ? (nowMs - tween.startMs) / tween.durationMs : 1;
  const alpha = easeOutCubic(raw);

  camera.position.lerpVectors(tween.startPos, tween.endPos, alpha);
  controls.target.lerpVectors(tween.startTarget, tween.endTarget, alpha);

  const viewDir = controls.target.clone().sub(camera.position).normalize();
  camera.up.copy(interpolateUp(tween.startUp, tween.endUp, viewDir, alpha));

  const halfH = THREE.MathUtils.lerp(tween.startOrthoHalfH, tween.endOrthoHalfH, alpha);
  orthoCamera.top = halfH;
  orthoCamera.bottom = -halfH;
  orthoCamera.left = -halfH * aspect;
  orthoCamera.right = halfH * aspect;
  orthoCamera.zoom = 1;
  orthoCamera.updateProjectionMatrix();

  camera.lookAt(controls.target);
  controls.update();
  return raw < 1;
}
