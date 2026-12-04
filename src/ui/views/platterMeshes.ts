import * as THREE from 'three';
import type { DieBuildResult } from '../../geometry';
import type { BoundingBox3D } from '../../math';
import type { PointCutConfig } from '../../shapes';
import { buildCrispBufferGeometry, updateDiePreviewMesh } from '../viewport/sceneBuilder';
import { rotateBoundsPrintToYUp } from './platterLayout';
import type { PlatterSceneRig } from './setPlatterScene';

export interface PlatterDieEntry {
  readonly dieId: string;
  readonly result: DieBuildResult;
  readonly blankResult?: DieBuildResult | null;
  readonly pointCut: PointCutConfig;
  readonly useCavityShading: boolean;
  readonly showPrintPose: boolean;
  readonly isXray: boolean;
}

export type PlatterDieMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** Returns platter bounding box in Three.js Y-up space for selection ring and canonical layout. */
export function platterBoundsForEntry(entry: PlatterDieEntry): BoundingBox3D {
  return entry.showPrintPose ? rotateBoundsPrintToYUp(entry.result.mesh.bounds) : entry.result.mesh.bounds;
}

/** Returns true if an entry's mesh inputs and display flags match the previously synced entry. */
export function isPlatterEntryUnchanged(
  prev: PlatterDieEntry | undefined,
  next: PlatterDieEntry,
): boolean {
  return (
    prev !== undefined &&
    prev.result === next.result &&
    prev.blankResult === next.blankResult &&
    prev.pointCut === next.pointCut &&
    prev.useCavityShading === next.useCavityShading &&
    prev.showPrintPose === next.showPrintPose &&
    prev.isXray === next.isXray
  );
}

/** Removes and disposes a mesh entry from `diceGroup` and its tracking map. */
export function removePlatterMesh(
  diceGroup: THREE.Group,
  map: Map<string, PlatterDieMesh>,
  id: string,
): void {
  const mesh = map.get(id);
  if (!mesh) return;
  diceGroup.remove(mesh);
  mesh.geometry.dispose();
  map.delete(id);
}

function upsertBlankMesh(
  rig: PlatterSceneRig,
  blankMeshes: Map<string, PlatterDieMesh>,
  entry: PlatterDieEntry,
): void {
  if (!entry.isXray || !entry.blankResult) {
    removePlatterMesh(rig.diceGroup, blankMeshes, entry.dieId);
    return;
  }
  let blank = blankMeshes.get(entry.dieId);
  if (!blank) {
    blank = new THREE.Mesh(new THREE.BufferGeometry(), rig.blankMaterial);
    blank.castShadow = false;
    blank.receiveShadow = true;
    blank.renderOrder = 1;
    blank.userData.dieId = entry.dieId;
    blankMeshes.set(entry.dieId, blank);
    rig.diceGroup.add(blank);
  }
  blank.geometry.dispose();
  blank.geometry = buildCrispBufferGeometry(entry.blankResult.mesh);
  blank.rotation.x = entry.showPrintPose ? -Math.PI / 2 : 0;
}

/** Creates or updates the master/blank meshes and optional X-Ray inner blank for a platter die. */
export function upsertPlatterEntryMeshes(
  rig: PlatterSceneRig,
  meshes: Map<string, PlatterDieMesh>,
  blankMeshes: Map<string, PlatterDieMesh>,
  entry: PlatterDieEntry,
): void {
  let mesh = meshes.get(entry.dieId);
  if (!mesh) {
    mesh = new THREE.Mesh(new THREE.BufferGeometry(), rig.dieMaterial);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.dieId = entry.dieId;
    meshes.set(entry.dieId, mesh);
    rig.diceGroup.add(mesh);
  }
  updateDiePreviewMesh(
    mesh,
    entry.result.mesh,
    entry.result.spec,
    entry.pointCut,
    entry.useCavityShading,
    entry.isXray,
  );
  mesh.rotation.x = entry.showPrintPose ? -Math.PI / 2 : 0;
  upsertBlankMesh(rig, blankMeshes, entry);
}
