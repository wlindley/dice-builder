import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createBlankXrayMaterial } from '../viewport/sceneBuilder';

const SCENE_BG_COLOR = 0x0f172a;

export interface PlatterSceneRig {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly keyLight: THREE.DirectionalLight;
  readonly grid: THREE.GridHelper;
  readonly shadowPlane: THREE.Mesh<THREE.PlaneGeometry, THREE.ShadowMaterial>;
  readonly selectionRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  readonly dieMaterial: THREE.MeshStandardMaterial;
  readonly blankMaterial: THREE.MeshStandardMaterial;
  readonly diceGroup: THREE.Group;
}

/** Creates the WebGLRenderer configured with ACESFilmic tone mapping and soft shadows. */
export function createPlatterRenderer(width: number, height: number): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;';
  return renderer;
}

function addPlatterLights(scene: THREE.Scene): THREE.DirectionalLight {
  scene.add(new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.55));
  const keyLight = new THREE.DirectionalLight(0xfffaf0, 2.25);
  keyLight.position.set(55, 78, 62);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.035;
  keyLight.shadow.camera.near = 5;
  keyLight.shadow.camera.far = 260;
  scene.add(keyLight);
  scene.add(keyLight.target);

  const fill = new THREE.DirectionalLight(0x93c5fd, 0.45);
  fill.position.set(-55, 24, 34);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xe2e8f0, 0.5);
  rim.position.set(-24, 18, -55);
  scene.add(rim);
  return keyLight;
}

function createPlatterGround(scene: THREE.Scene): {
  readonly grid: THREE.GridHelper;
  readonly shadowPlane: THREE.Mesh<THREE.PlaneGeometry, THREE.ShadowMaterial>;
  readonly selectionRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
} {
  const grid = new THREE.GridHelper(220, 220, 0x334155, 0x1e293b);
  const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
  for (const mat of gridMats) {
    mat.transparent = true;
    mat.opacity = 0.45;
  }
  scene.add(grid);

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.ShadowMaterial({ opacity: 0.34 }),
  );
  shadowPlane.rotation.x = -Math.PI * 0.5;
  shadowPlane.position.y = -0.02;
  shadowPlane.receiveShadow = true;
  scene.add(shadowPlane);

  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.86, 1, 64),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    }),
  );
  selectionRing.rotation.x = -Math.PI * 0.5;
  selectionRing.position.y = 0.04;
  selectionRing.visible = false;
  scene.add(selectionRing);
  return { grid, shadowPlane, selectionRing };
}

/** Creates the platter Three.js scene rig with studio lighting, mm grid, and selection ring. */
export function createPlatterSceneRig(aspect: number): PlatterSceneRig {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SCENE_BG_COLOR);
  const keyLight = addPlatterLights(scene);
  const { grid, shadowPlane, selectionRing } = createPlatterGround(scene);
  const dieMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.04,
  });
  const blankMaterial = createBlankXrayMaterial();
  const diceGroup = new THREE.Group();
  scene.add(diceGroup);
  const camera = new THREE.PerspectiveCamera(38, aspect, 0.1, 1000);
  return { scene, camera, keyLight, grid, shadowPlane, selectionRing, dieMaterial, blankMaterial, diceGroup };
}

/** Frames camera, OrbitControls target, and shadow frustum around all dice on the platter. */
export function framePlatterScene(rig: PlatterSceneRig, controls: OrbitControls): void {
  const box = new THREE.Box3().setFromObject(rig.diceGroup);
  const sphere = box.isEmpty()
    ? new THREE.Sphere(new THREE.Vector3(0, 8, 0), 28)
    : box.getBoundingSphere(new THREE.Sphere());
  const r = Math.max(sphere.radius, 18);
  const half = Math.max(r * 1.25, 36);
  Object.assign(rig.keyLight.shadow.camera, {
    left: -half, right: half, top: half, bottom: -half,
  });
  rig.keyLight.shadow.camera.updateProjectionMatrix();
  rig.keyLight.position.set(sphere.center.x + r * 1.1, sphere.center.y + r * 1.5, sphere.center.z + r * 1.2);
  rig.keyLight.target.position.copy(sphere.center);
  rig.camera.position.set(sphere.center.x + r * 1.35, sphere.center.y + r * 1.25, sphere.center.z + r * 1.9);
  controls.target.copy(sphere.center);
  controls.update();
}

/** Raycasts pointer coordinates against platter die meshes, returning the hit dieId or null. */
export function raycastPlatterDieId(
  event: MouseEvent,
  canvas: HTMLCanvasElement,
  rig: PlatterSceneRig,
): string | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const ndc = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  );
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, rig.camera);
  const hit = raycaster.intersectObjects(rig.diceGroup.children, false)[0];
  const dieId = hit?.object.userData.dieId;
  return typeof dieId === 'string' ? dieId : null;
}

/** Disposes shared scene materials and ground helper resources. */
export function disposePlatterSceneRig(rig: PlatterSceneRig): void {
  rig.dieMaterial.dispose();
  rig.blankMaterial.dispose();
  rig.grid.dispose();
  rig.shadowPlane.geometry.dispose();
  rig.shadowPlane.material.dispose();
  rig.selectionRing.geometry.dispose();
  rig.selectionRing.material.dispose();
}
