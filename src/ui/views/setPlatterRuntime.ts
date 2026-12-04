import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { DieBuildResult } from '../../geometry';
import type { PointCutConfig } from '../../shapes';
import { buildCrispBufferGeometry } from '../viewport/sceneBuilder';
import { computePlatterPositions } from './platterLayout';
import {
  type PlatterSceneRig,
  createPlatterRenderer,
  createPlatterSceneRig,
  disposePlatterSceneRig,
  framePlatterScene,
  raycastPlatterDieId,
} from './setPlatterScene';

const DRAG_THRESHOLD_PX = 5;

export interface PlatterDieEntry {
  readonly dieId: string;
  readonly result: DieBuildResult;
  readonly pointCut: PointCutConfig;
}

export interface SetPlatterCallbacks {
  readonly onSelectDie: (dieId: string) => void;
  readonly onOpenSingleDie: (dieId: string) => void;
}

/** Three.js runtime controller rendering all dice on a shared y = 0 platter plane. */
export class SetPlatterRuntime {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly rig: PlatterSceneRig;
  private readonly controls: OrbitControls;
  private readonly entries = new Map<string, PlatterDieEntry>();
  private readonly meshes = new Map<string, THREE.Mesh>();
  private readonly observer: ResizeObserver;
  private rafId = 0;
  private downPt: { readonly x: number; readonly y: number } | null = null;

  public constructor(container: HTMLElement, private readonly callbacks: SetPlatterCallbacks) {
    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    this.renderer = createPlatterRenderer(w, h);
    container.appendChild(this.renderer.domElement);
    this.rig = createPlatterSceneRig(w / h);
    this.controls = new OrbitControls(this.rig.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.framePlatter();

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('dblclick', this.handleDoubleClick);
    this.observer = new ResizeObserver(this.handleResize);
    this.observer.observe(container);
    this.rafId = requestAnimationFrame(this.tick);
  }

  public syncPlatter(ordered: readonly PlatterDieEntry[], activeDieId: string, reframe: boolean): void {
    this.pruneRemovedMeshes(ordered);
    for (const entry of ordered) this.upsertDieMesh(entry);
    const positions = computePlatterPositions(
      ordered.map((e) => ({ id: e.dieId, bounds: e.result.mesh.bounds })),
    );
    for (const [id, pos] of positions) this.meshes.get(id)?.position.set(pos.x, pos.y, pos.z);
    this.updateSelectionRing(activeDieId);
    if (reframe) this.framePlatter();
  }

  public updateSelectionRing(activeDieId: string): void {
    const entry = this.entries.get(activeDieId);
    const mesh = this.meshes.get(activeDieId);
    if (!entry || !mesh) {
      this.rig.selectionRing.visible = false;
      return;
    }
    const bounds = entry.result.mesh.bounds;
    const radius = Math.hypot(bounds.size.x, bounds.size.z) * 0.5 + 2.4;
    this.rig.selectionRing.position.set(mesh.position.x + bounds.center.x, 0.04, mesh.position.z + bounds.center.z);
    this.rig.selectionRing.scale.set(radius, radius, 1);
    this.rig.selectionRing.visible = true;
  }

  public framePlatter(): void {
    framePlatterScene(this.rig, this.controls);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.observer.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('dblclick', this.handleDoubleClick);
    this.controls.dispose();
    for (const mesh of this.meshes.values()) mesh.geometry.dispose();
    this.meshes.clear();
    this.entries.clear();
    disposePlatterSceneRig(this.rig);
    this.renderer.dispose();
    dom.remove();
  }

  private pruneRemovedMeshes(ordered: readonly PlatterDieEntry[]): void {
    const keepIds = new Set(ordered.map((e) => e.dieId));
    for (const [id, mesh] of this.meshes) {
      if (!keepIds.has(id)) {
        this.rig.diceGroup.remove(mesh);
        mesh.geometry.dispose();
        this.meshes.delete(id);
        this.entries.delete(id);
      }
    }
  }

  private upsertDieMesh(entry: PlatterDieEntry): void {
    const prev = this.entries.get(entry.dieId);
    if (prev && prev.result === entry.result && prev.pointCut === entry.pointCut) return;
    let mesh = this.meshes.get(entry.dieId);
    const geom = buildCrispBufferGeometry(entry.result.mesh, entry.result.spec, entry.pointCut);
    if (mesh) {
      mesh.geometry.dispose();
      mesh.geometry = geom;
    } else {
      mesh = new THREE.Mesh(geom, this.rig.dieMaterial);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.dieId = entry.dieId;
      this.meshes.set(entry.dieId, mesh);
      this.rig.diceGroup.add(mesh);
    }
    this.entries.set(entry.dieId, entry);
  }

  private readonly handlePointerDown = (e: PointerEvent): void => {
    this.downPt = { x: e.clientX, y: e.clientY };
  };
  private readonly handlePointerUp = (e: PointerEvent): void => {
    const start = this.downPt;
    this.downPt = null;
    if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > DRAG_THRESHOLD_PX) return;
    const dieId = raycastPlatterDieId(e, this.renderer.domElement, this.rig);
    if (dieId) this.callbacks.onSelectDie(dieId);
  };
  private readonly handleDoubleClick = (e: MouseEvent): void => {
    const dieId = raycastPlatterDieId(e, this.renderer.domElement, this.rig);
    if (dieId) this.callbacks.onOpenSingleDie(dieId);
  };
  private readonly handleResize = (entries: readonly ResizeObserverEntry[]): void => {
    const entry = entries[0];
    if (!entry) return;
    const w = Math.max(Math.round(entry.contentRect.width), 1);
    const h = Math.max(Math.round(entry.contentRect.height), 1);
    this.renderer.setSize(w, h, false);
    this.rig.camera.aspect = w / h;
    this.rig.camera.updateProjectionMatrix();
  };
  private readonly tick = (): void => {
    this.rafId = requestAnimationFrame(this.tick);
    this.controls.update();
    this.renderer.render(this.rig.scene, this.rig.camera);
  };
}
