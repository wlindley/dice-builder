import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Vec3 } from '../../math';
import type { PolyhedronSpec } from '../../shapes';
import { computeDefaultOrbitPose, resizeCameras } from './cameraFraming';
import { matchPointToFaceIndex } from './cameraMath';
import { type CameraTweenState, stepCameraTween } from './cameraTween';
import { disposeGuideGroup } from './guideMesh';
import {
  type ViewportSceneRig,
  createViewportSceneRig,
  updateCameraKeyLight,
} from './sceneBuilder';

const DRAG_THRESHOLD_PX = 5;

export interface ViewportCallbacks {
  readonly getSpec: () => PolyhedronSpec | null;
  readonly onSelectFace: (faceIndex: number) => void;
}

/** Mutable runtime controller owning the WebGLRenderer, OrbitControls, and RAF loop. */
export class ViewportRuntime {
  public readonly rig: ViewportSceneRig;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly controls: OrbitControls;
  public activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  public tween: CameraTweenState | null = null;

  private readonly observer: ResizeObserver;
  private readonly callbacks: ViewportCallbacks;
  private rafId = 0;
  private downPt: { readonly x: number; readonly y: number } | null = null;

  public constructor(
    container: HTMLElement,
    orthographic: boolean,
    callbacks: ViewportCallbacks,
  ) {
    this.callbacks = callbacks;
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    this.renderer = createRenderer(width, height);
    container.appendChild(this.renderer.domElement);

    this.rig = createViewportSceneRig(width / height);
    const pose = computeDefaultOrbitPose(14);
    this.rig.perspCamera.position.set(pose.position.x, pose.position.y, pose.position.z);
    this.rig.orthoCamera.position.copy(this.rig.perspCamera.position);

    this.activeCamera = orthographic ? this.rig.orthoCamera : this.rig.perspCamera;
    this.controls = createControls(this.activeCamera, this.renderer.domElement, this.handleControlStart);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.observer = new ResizeObserver(this.handleResize);
    this.observer.observe(container);
    this.rafId = requestAnimationFrame(this.tick);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.observer.disconnect();
    this.controls.removeEventListener('start', this.handleControlStart);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.controls.dispose();
    disposeGuideGroup(this.rig.guideSlot);
    this.rig.dieMesh.geometry.dispose();
    this.rig.dieMesh.material.dispose();
    this.rig.blankMesh.geometry.dispose();
    this.rig.blankMesh.material.dispose();
    this.rig.grid.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private readonly handleControlStart = (): void => {
    this.tween = null;
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    this.downPt = { x: event.clientX, y: event.clientY };
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    const start = this.downPt;
    this.downPt = null;
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > DRAG_THRESHOLD_PX) {
      return;
    }
    const spec = this.callbacks.getSpec();
    if (!spec) return;
    const faceIdx = raycastDieFace(
      event,
      this.renderer.domElement,
      this.activeCamera,
      this.rig.dieMesh,
      spec,
    );
    if (faceIdx !== null) {
      this.callbacks.onSelectFace(faceIdx);
    }
  };

  private readonly handleResize = (entries: readonly ResizeObserverEntry[]): void => {
    const entry = entries[0];
    if (!entry) return;
    const width = Math.max(Math.round(entry.contentRect.width), 1);
    const height = Math.max(Math.round(entry.contentRect.height), 1);
    this.renderer.setSize(width, height, false);
    resizeCameras(this.rig, width, height);
  };

  private readonly tick = (nowMs: number): void => {
    this.rafId = requestAnimationFrame(this.tick);
    if (this.tween) {
      const active = stepCameraTween(
        this.tween, nowMs, this.activeCamera, this.controls, this.rig.orthoCamera, this.rig.perspCamera.aspect,
      );
      if (!active) this.tween = null;
    } else {
      this.controls.update();
    }
    updateCameraKeyLight(this.rig, this.activeCamera, this.controls.target);
    this.renderer.render(this.rig.scene, this.activeCamera);
  };
}

function createControls(
  camera: THREE.Camera,
  domElement: HTMLElement,
  onStart: () => void,
): OrbitControls {
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.addEventListener('start', onStart);
  return controls;
}

function createRenderer(width: number, height: number): THREE.WebGLRenderer {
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

function raycastDieFace(
  event: PointerEvent,
  canvas: HTMLCanvasElement,
  camera: THREE.Camera,
  dieMesh: THREE.Mesh,
  spec: PolyhedronSpec,
): number | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const ndc = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  );
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObject(dieMesh, false)[0];
  if (!hit) return null;
  const point = new Vec3(hit.point.x, hit.point.y, hit.point.z);
  const worldNorm = hit.face?.normal.clone().transformDirection(dieMesh.matrixWorld);
  const normal = worldNorm ? new Vec3(worldNorm.x, worldNorm.y, worldNorm.z) : undefined;
  return matchPointToFaceIndex(spec, point, normal);
}
