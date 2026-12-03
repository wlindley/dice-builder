import * as THREE from 'three';
import type { IndexedMesh } from '../../geometry';
import { Vec3 } from '../../math';
import type { FaceCameraPose } from './cameraMath';

const PERSPECTIVE_FOV_DEG = 38;
const CAMERA_NEAR_MM = 0.1;
const CAMERA_FAR_MM = 500;
const SCENE_BG_COLOR = 0x0f172a;

/** Studio cameras, lighting, grid, and mesh container managed by DiceViewport. */
export interface ViewportSceneRig {
  readonly scene: THREE.Scene;
  readonly perspCamera: THREE.PerspectiveCamera;
  readonly orthoCamera: THREE.OrthographicCamera;
  readonly grid: THREE.GridHelper;
  readonly dieMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  readonly guideSlot: THREE.Group;
}

/** Creates the Three.js scene with 3-point studio lighting and ground mm grid. */
export function createViewportSceneRig(aspect: number): ViewportSceneRig {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SCENE_BG_COLOR);
  addStudioLights(scene);

  const grid = createGroundGrid();
  scene.add(grid);

  const material = new THREE.MeshStandardMaterial({
    color: 0xe6e1d6,
    roughness: 0.36,
    metalness: 0.08,
  });
  const dieMesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  dieMesh.name = 'die-preview-mesh';
  scene.add(dieMesh);

  const guideSlot = new THREE.Group();
  guideSlot.name = 'face-guide-slot';
  scene.add(guideSlot);

  const perspCamera = new THREE.PerspectiveCamera(
    PERSPECTIVE_FOV_DEG,
    aspect,
    CAMERA_NEAR_MM,
    CAMERA_FAR_MM,
  );
  const halfH = 18;
  const orthoCamera = new THREE.OrthographicCamera(
    -halfH * aspect,
    halfH * aspect,
    halfH,
    -halfH,
    CAMERA_NEAR_MM,
    CAMERA_FAR_MM,
  );

  return { scene, perspCamera, orthoCamera, grid, dieMesh, guideSlot };
}

function addStudioLights(scene: THREE.Scene): void {
  scene.add(new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.7));

  const key = new THREE.DirectionalLight(0xfff7ed, 2.1);
  key.position.set(28, 36, 32);
  scene.add(key);

  const fill = new THREE.DirectionalLight(0x93c5fd, 0.95);
  fill.position.set(-32, 14, 18);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xe2e8f0, 1.25);
  rim.position.set(-14, -22, -34);
  scene.add(rim);
}

function createGroundGrid(): THREE.GridHelper {
  const grid = new THREE.GridHelper(60, 60, 0x334155, 0x1e293b);
  grid.position.y = -12;
  const materials = Array.isArray(grid.material) ? grid.material : [grid.material];
  for (const mat of materials) {
    mat.transparent = true;
    mat.opacity = 0.45;
  }
  return grid;
}

/**
 * Converts an indexed Manifold mesh into a non-indexed BufferGeometry with
 * per-triangle flat normals so edges and engraved walls render razor-sharp.
 */
export function buildCrispBufferGeometry(mesh: IndexedMesh): THREE.BufferGeometry {
  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
  indexed.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
  const crisp = indexed.toNonIndexed();
  indexed.dispose();
  crisp.computeVertexNormals();
  crisp.computeBoundingSphere();
  return crisp;
}

/** Updates camera frustums when the viewport container resizes. */
export function resizeCameras(
  rig: ViewportSceneRig,
  width: number,
  height: number,
): void {
  const aspect = Math.max(width, 1) / Math.max(height, 1);
  rig.perspCamera.aspect = aspect;
  rig.perspCamera.updateProjectionMatrix();

  const halfH = Math.abs(rig.orthoCamera.top);
  rig.orthoCamera.left = -halfH * aspect;
  rig.orthoCamera.right = halfH * aspect;
  rig.orthoCamera.updateProjectionMatrix();
}

/** Synchronizes the target camera to match the currently active camera's framing. */
export function syncCameraForModeSwitch(
  rig: ViewportSceneRig,
  target: THREE.Vector3,
  toOrthographic: boolean,
): THREE.PerspectiveCamera | THREE.OrthographicCamera {
  const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(PERSPECTIVE_FOV_DEG * 0.5));
  const aspect = rig.perspCamera.aspect;

  if (toOrthographic) {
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
