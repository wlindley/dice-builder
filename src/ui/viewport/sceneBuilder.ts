import * as THREE from 'three';
import type { IndexedMesh } from '../../geometry';
import type { PointCutConfig, PolyhedronSpec } from '../../shapes';
import { PERSPECTIVE_FOV_DEG } from './cameraFraming';
import { buildCavityVertexColors } from './cavityShading';

const CAMERA_NEAR_MM = 0.1;
const CAMERA_FAR_MM = 500;
const SCENE_BG_COLOR = 0x0f172a;
const UNIFORM_RESIN_RGB: readonly [number, number, number] = [0.84, 0.81, 0.76];

/** Studio cameras, lighting, grid, and mesh container managed by DiceViewport. */
export interface ViewportSceneRig {
  readonly scene: THREE.Scene;
  readonly perspCamera: THREE.PerspectiveCamera;
  readonly orthoCamera: THREE.OrthographicCamera;
  readonly cameraKeyLight: THREE.DirectionalLight;
  readonly grid: THREE.GridHelper;
  readonly dieMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  readonly guideSlot: THREE.Group;
}

/** Creates the Three.js scene with camera-linked studio lighting and ground mm grid. */
export function createViewportSceneRig(aspect: number): ViewportSceneRig {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SCENE_BG_COLOR);
  const cameraKeyLight = addStudioLights(scene);

  const grid = createGroundGrid();
  scene.add(grid);

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.0,
  });
  const dieMesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  dieMesh.name = 'die-preview-mesh';
  dieMesh.castShadow = true;
  dieMesh.receiveShadow = true;
  scene.add(dieMesh);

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

  return { scene, perspCamera, orthoCamera, cameraKeyLight, grid, dieMesh, guideSlot };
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
  light.shadow.camera.left = -halfExtent;
  light.shadow.camera.right = halfExtent;
  light.shadow.camera.top = halfExtent;
  light.shadow.camera.bottom = -halfExtent;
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

/**
 * Converts an indexed Manifold mesh into a non-indexed BufferGeometry with
 * per-triangle flat normals and optional recessed-cavity AO vertex colors.
 */
export function buildCrispBufferGeometry(
  mesh: IndexedMesh,
  spec?: PolyhedronSpec,
  pointCut?: PointCutConfig,
): THREE.BufferGeometry {
  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
  indexed.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
  const crisp = indexed.toNonIndexed();
  indexed.dispose();
  crisp.computeVertexNormals();
  if (spec) {
    const posArr = crisp.getAttribute('position').array;
    const normArr = crisp.getAttribute('normal').array;
    const pos = posArr instanceof Float32Array ? posArr : new Float32Array(posArr);
    const norm = normArr instanceof Float32Array ? normArr : new Float32Array(normArr);
    const colors = buildCavityVertexColors(pos, norm, spec, pointCut);
    crisp.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  crisp.computeBoundingSphere();
  return crisp;
}

/** Updates `dieMesh` geometry and material for cavity-shaded master or uniform resin preview. */
export function updateDiePreviewMesh(
  dieMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>,
  mesh: IndexedMesh,
  spec: PolyhedronSpec,
  pointCut: PointCutConfig | undefined,
  useCavityShading: boolean,
): void {
  dieMesh.geometry.dispose();
  dieMesh.geometry = buildCrispBufferGeometry(
    mesh,
    useCavityShading ? spec : undefined,
    useCavityShading ? pointCut : undefined,
  );
  if (dieMesh.material.vertexColors !== useCavityShading) {
    dieMesh.material.vertexColors = useCavityShading;
    dieMesh.material.needsUpdate = true;
  }
  if (useCavityShading) {
    dieMesh.material.color.setHex(0xffffff);
  } else {
    dieMesh.material.color.setRGB(...UNIFORM_RESIN_RGB);
  }
  dieMesh.visible = true;
}
