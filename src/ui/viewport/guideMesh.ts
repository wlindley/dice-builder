import * as THREE from 'three';
import { Vec2 } from '../../math';
import type { FaceSpec } from '../../shapes';

const GUIDE_NORMAL_OFFSET_MM = 0.06;
const GUIDE_RENDER_ORDER = 10;
const CIRCLE_SEGMENTS = 64;
const CROSSHAIR_RATIO = 0.32;

const BOUNDARY_WIDTH_MM = 0.18;
const CIRCLE_WIDTH_MM = 0.14;
const CROSSHAIR_WIDTH_MM = 0.14;
const SAFE_MARGIN_WIDTH_MM = 0.13;

const BOUNDARY_COLOR = 0x0066ff;
const CIRCLE_COLOR = 0xea580c;
const CROSSHAIR_COLOR = 0x0f766e;
const SAFE_MARGIN_OK_COLOR = 0x16a34a;
const SAFE_MARGIN_ERR_COLOR = 0xdc2626;

function pushFacePoint(positions: number[], face: FaceSpec, point2D: Vec2): void {
  const world = face.frame.toWorld(point2D, GUIDE_NORMAL_OFFSET_MM);
  positions.push(world.x, world.y, world.z);
}

function unitDir2D(from: Vec2, to: Vec2): Vec2 {
  const delta = to.sub(from);
  return delta.lengthSquared > 0 ? delta.normalized() : new Vec2(1, 0);
}

function miterOffset2D(prev: Vec2, curr: Vec2, next: Vec2, halfW: number): Vec2 {
  const dIn = unitDir2D(prev, curr);
  const dOut = unitDir2D(curr, next);
  const nIn = new Vec2(-dIn.y, dIn.x);
  const nOut = new Vec2(-dOut.y, dOut.x);
  const sum = nIn.add(nOut);
  if (sum.lengthSquared < 1e-12) return nOut.scale(halfW);
  const miterDir = sum.normalized();
  const denom = Math.max(miterDir.dot(nOut), 0.25);
  return miterDir.scale(Math.min(halfW / denom, halfW * 3));
}

function createRibbonMesh(
  positions: readonly number[],
  indices: number[],
  color: number,
  name: string,
): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  // depthTest: false prevents polyhedron edge occlusion; double-sided ribbons stay crisp on Retina displays.
  const material = new THREE.MeshBasicMaterial({
    color,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.renderOrder = GUIDE_RENDER_ORDER;
  return mesh;
}

function buildClosedRibbonMesh(
  points2D: readonly Vec2[],
  widthMm: number,
  face: FaceSpec,
  color: number,
  name: string,
): THREE.Mesh {
  const n = points2D.length;
  if (n < 3) return createRibbonMesh([], [], color, name);
  const halfW = widthMm * 0.5;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < n; i++) {
    const offset = miterOffset2D(points2D[(i - 1 + n) % n]!, points2D[i]!, points2D[(i + 1) % n]!, halfW);
    pushFacePoint(positions, face, points2D[i]!.add(offset));
    pushFacePoint(positions, face, points2D[i]!.sub(offset));
    const l0 = 2 * i;
    const l1 = 2 * ((i + 1) % n);
    indices.push(l0, l0 + 1, l1, l0 + 1, l1 + 1, l1);
  }
  return createRibbonMesh(positions, indices, color, name);
}

function buildSegmentRibbonMesh(
  segments: readonly (readonly [Vec2, Vec2])[],
  widthMm: number,
  face: FaceSpec,
  color: number,
  name: string,
): THREE.Mesh {
  const halfW = widthMm * 0.5;
  const positions: number[] = [];
  const indices: number[] = [];
  for (const [a, b] of segments) {
    const dir = unitDir2D(a, b);
    const perp = new Vec2(-dir.y, dir.x).scale(halfW);
    const base = positions.length / 3;
    pushFacePoint(positions, face, a.sub(perp));
    pushFacePoint(positions, face, b.sub(perp));
    pushFacePoint(positions, face, b.add(perp));
    pushFacePoint(positions, face, a.add(perp));
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return createRibbonMesh(positions, indices, color, name);
}

function buildInscribedCircle(face: FaceSpec): THREE.Mesh {
  const r = face.inscribedRadiusMm;
  const points: Vec2[] = [];
  for (let i = 0; i < CIRCLE_SEGMENTS; i++) {
    const angle = (i / CIRCLE_SEGMENTS) * Math.PI * 2;
    points.push(new Vec2(r * Math.cos(angle), r * Math.sin(angle)));
  }
  return buildClosedRibbonMesh(points, CIRCLE_WIDTH_MM, face, CIRCLE_COLOR, 'inscribed-circle-guide');
}

function buildCrosshair(face: FaceSpec): THREE.Mesh {
  const arm = face.inscribedRadiusMm * CROSSHAIR_RATIO;
  const segments: readonly [Vec2, Vec2][] = [
    [new Vec2(-arm, 0), new Vec2(arm, 0)],
    [new Vec2(0, -arm), new Vec2(0, arm)],
  ];
  return buildSegmentRibbonMesh(segments, CROSSHAIR_WIDTH_MM, face, CROSSHAIR_COLOR, 'face-crosshair-guide');
}

/**
 * Builds a Three.js Group containing high-contrast flat ribbon Face-Normal guides for `face`,
 * offset `+0.06 mm` along `face.frame.normal` with depth testing disabled to stay crisp.
 */
export function buildFaceGuideGroup(
  face: FaceSpec,
  safeMarginPolygon2D?: readonly Vec2[],
  hasMarginIssue = false,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `face-guide-${face.faceIndex}`;
  group.add(
    buildClosedRibbonMesh(face.boundary2D, BOUNDARY_WIDTH_MM, face, BOUNDARY_COLOR, 'face-boundary-guide'),
  );
  group.add(buildInscribedCircle(face));
  group.add(buildCrosshair(face));
  if (safeMarginPolygon2D && safeMarginPolygon2D.length >= 3) {
    const color = hasMarginIssue ? SAFE_MARGIN_ERR_COLOR : SAFE_MARGIN_OK_COLOR;
    group.add(
      buildClosedRibbonMesh(
        safeMarginPolygon2D,
        SAFE_MARGIN_WIDTH_MM,
        face,
        color,
        'safe-margin-guide',
      ),
    );
  }
  return group;
}

/** Disposes all BufferGeometries and Materials owned by a guide group. */
export function disposeGuideGroup(group: THREE.Group): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
      child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of materials) {
        mat.dispose();
      }
    }
  });
  group.clear();
}
