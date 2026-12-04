import * as THREE from 'three';
import { PERSPECTIVE_FOV_DEG } from './cameraFraming';
import { createBlankXrayMaterial } from './previewMeshes';

export {
  buildCrispBufferGeometry,
  createBlankXrayMaterial,
  updateDiePreviewMesh,
  updateXrayPreviewMeshes,
} from './previewMeshes';

const CAMERA_NEAR_MM = 0.1;
const CAMERA_FAR_MM = 500;
const SCENE_BG_COLOR = 0x0f172a;

/** Studio cameras, lighting, grid, and mesh containers managed by DiceViewport. */
export interface ViewportSceneRig {
  readonly scene: THREE.Scene;
  readonly perspCamera: THREE.PerspectiveCamera;
  readonly orthoCamera: THREE.OrthographicCamera;
  readonly cameraKeyLight: THREE.DirectionalLight;
  readonly grid: THREE.GridHelper;
  readonly dieMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  readonly blankMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  readonly guideSlot: THREE.Group;
}

/** Creates the Three.js scene with camera-linked studio lighting, ground grid, and preview meshes. */
export function createViewportSceneRig(aspect: number): ViewportSceneRig {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SCENE_BG_COLOR);
  const cameraKeyLight = addStudioLights(scene);
  const grid = createGroundGrid();
  scene.add(grid);

  const dieMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.0,
  });
  const dieMesh = new THREE.Mesh(new THREE.BufferGeometry(), dieMat);
  dieMesh.name = 'die-preview-mesh';
  dieMesh.castShadow = true;
  dieMesh.receiveShadow = true;
  scene.add(dieMesh);

  const blankMesh = new THREE.Mesh(new THREE.BufferGeometry(), createBlankXrayMaterial());
  blankMesh.name = 'blank-xray-mesh';
  blankMesh.visible = false;
  blankMesh.castShadow = false;
  blankMesh.receiveShadow = true;
  blankMesh.renderOrder = 1;
  scene.add(blankMesh);

  const guideSlot = new THREE.Group();
  guideSlot.name = 'face-guide-slot';
  scene.add(guideSlot);

  const perspCamera = new THREE.PerspectiveCamera(
    PERSPECTIVE_FOV_DEG, aspect, CAMERA_NEAR_MM, CAMERA_FAR_MM,
  );
  const halfH = 18;
  const orthoCamera = new THREE.OrthographicCamera(
    -halfH * aspect, halfH * aspect, halfH, -halfH, CAMERA_NEAR_MM, CAMERA_FAR_MM,
  );
  return { scene, perspCamera, orthoCamera, cameraKeyLight, grid, dieMesh, blankMesh, guideSlot };
}

function addStudioLights(scene: THREE.Scene): THREE.DirectionalLight {
  scene.add(new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.85));
  const cameraKeyLight = new THREE.DirectionalLight(0xfffaf0, 1.35);
  cameraKeyLight.position.set(28, 36, 32);
  configureKeyLightShadow(cameraKeyLight);
  scene.add(cameraKeyLight);
  scene.add(cameraKeyLight.target);

  const fill = new THREE.DirectionalLight(0x93c5fd, 0.38);
  fill.position.set(-32, 14, 18);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xe2e8f0, 0.40);
  rim.position.set(-14, -22, -34);
  scene.add(rim);
  return cameraKeyLight;
}

function configureKeyLightShadow(light: THREE.DirectionalLight): void {
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.bias = -0.0002;
  light.shadow.normalBias = 0.008;
  // Tight ±18 mm frustum maximizes texel density across standard dice for crisp cavity shadows.
  const halfExtent = 18;
  Object.assign(light.shadow.camera, {
    left: -halfExtent, right: halfExtent, top: halfExtent, bottom: -halfExtent,
  });
  light.shadow.camera.updateProjectionMatrix();
}

/** Updates the raking key light relative to `camera` so any inspected face casts crisp cavity shadows. */
export function updateCameraKeyLight(
  rig: ViewportSceneRig,
  camera: THREE.Camera,
  target: THREE.Vector3,
): void {
  const distance = Math.max(camera.position.distanceTo(target), 20);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const viewDir = new THREE.Vector3(0, 0, 1).applyQuaternion(camera.quaternion);
  // Soft raking offset casts crisp cavity rim shadows without glaring sidewall highlights.
  const offset = new THREE.Vector3()
    .addScaledVector(right, 0.45)
    .addScaledVector(up, 0.50)
    .addScaledVector(viewDir, 0.85)
    .normalize()
    .multiplyScalar(distance);
  rig.cameraKeyLight.position.copy(target).add(offset);
  rig.cameraKeyLight.target.position.copy(target);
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
