import * as THREE from 'three';
import type { DieBuildResult, IndexedMesh } from '../../geometry';
import type { PointCutConfig, PolyhedronSpec } from '../../shapes';
import { buildCavityVertexColors } from './cavityShading';
import type { ViewportSceneRig } from './sceneBuilder';
import type { DiePreviewMode } from './types';

const UNIFORM_RESIN_RGB: readonly [number, number, number] = [0.84, 0.81, 0.76];
const XRAY_SHELL_OPACITY = 0.3;

/** Creates the warm amber-gold matte resin material used for inner insert blanks in X-Ray mode. */
export function createBlankXrayMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.72, metalness: 0.0 });
}

/** Converts an indexed Manifold mesh into a non-indexed BufferGeometry with flat normals and cavity AO colors. */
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
    crisp.setAttribute('color', new THREE.BufferAttribute(buildCavityVertexColors(pos, norm, spec, pointCut), 3));
  }
  crisp.computeBoundingSphere();
  return crisp;
}

/** Updates `dieMesh` geometry and material for cavity-shaded master, uniform resin, or X-Ray shell preview. */
export function updateDiePreviewMesh(
  dieMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>,
  mesh: IndexedMesh,
  spec: PolyhedronSpec,
  pointCut: PointCutConfig | undefined,
  useCavityShading: boolean,
  translucent = false,
): void {
  dieMesh.geometry.dispose();
  dieMesh.geometry = buildCrispBufferGeometry(
    mesh,
    useCavityShading ? spec : undefined,
    useCavityShading ? pointCut : undefined,
  );
  const mat = dieMesh.material;
  if (mat.vertexColors !== useCavityShading || mat.transparent !== translucent) {
    mat.vertexColors = useCavityShading;
    mat.transparent = translucent;
    mat.needsUpdate = true;
  }
  if (useCavityShading) mat.color.setHex(0xffffff);
  else mat.color.setRGB(...UNIFORM_RESIN_RGB);
  mat.opacity = translucent ? XRAY_SHELL_OPACITY : 1;
  mat.depthWrite = !translucent;
  dieMesh.renderOrder = translucent ? 2 : 0;
  dieMesh.visible = true;
}

/** Updates master shell and inner blank meshes for Master, Insert Blank, and X-Ray preview modes. */
export function updateXrayPreviewMeshes(
  rig: ViewportSceneRig,
  buildResult: DieBuildResult | null,
  blankBuildResult: DieBuildResult | null,
  pointCut: PointCutConfig | undefined,
  previewMode: DiePreviewMode,
  showPrintPose: boolean,
): void {
  if (!buildResult) {
    rig.dieMesh.geometry.dispose();
    rig.dieMesh.geometry = new THREE.BufferGeometry();
    rig.dieMesh.visible = false;
    rig.blankMesh.geometry.dispose();
    rig.blankMesh.geometry = new THREE.BufferGeometry();
    rig.blankMesh.visible = false;
    return;
  }
  const isXray = previewMode === 'xray';
  const rotX = showPrintPose ? -Math.PI / 2 : 0;
  updateDiePreviewMesh(
    rig.dieMesh,
    buildResult.mesh,
    buildResult.spec,
    pointCut,
    previewMode !== 'blank' && !showPrintPose,
    isXray,
  );
  rig.dieMesh.rotation.x = rotX;

  rig.blankMesh.geometry.dispose();
  if (isXray && blankBuildResult) {
    rig.blankMesh.geometry = buildCrispBufferGeometry(blankBuildResult.mesh);
    rig.blankMesh.position.copy(rig.dieMesh.position);
    rig.blankMesh.rotation.x = rotX;
    rig.blankMesh.renderOrder = 1;
    rig.blankMesh.visible = true;
  } else {
    rig.blankMesh.geometry = new THREE.BufferGeometry();
    rig.blankMesh.visible = false;
  }
}
