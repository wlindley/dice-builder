import * as THREE from 'three';
import { Vec2, type Vec3 } from '../../math';
import type { FaceSpec } from '../../shapes';

const GUIDE_NORMAL_OFFSET_MM = 0.04;
const CIRCLE_SEGMENTS = 64;
const CROSSHAIR_RATIO = 0.32;

const BOUNDARY_COLOR = 0x38bdf8;
const CIRCLE_COLOR = 0xfbbf24;
const CROSSHAIR_COLOR = 0x94a3b8;

function toThreeVec3(v: Vec3): THREE.Vector3 {
  return new THREE.Vector3(v.x, v.y, v.z);
}

function buildLineLoop(
  points: readonly THREE.Vector3[],
  color: number,
  opacity: number,
): THREE.LineLoop {
  const geometry = new THREE.BufferGeometry().setFromPoints([...points]);
  const material = new THREE.LineBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    depthTest: true,
  });
  return new THREE.LineLoop(geometry, material);
}

function buildBoundaryLoop(face: FaceSpec): THREE.LineLoop {
  const points = face.boundary2D.map((pt) =>
    toThreeVec3(face.frame.toWorld(pt, GUIDE_NORMAL_OFFSET_MM)),
  );
  const loop = buildLineLoop(points, BOUNDARY_COLOR, 0.95);
  loop.name = 'face-boundary-guide';
  return loop;
}

function buildInscribedCircle(face: FaceSpec): THREE.LineLoop {
  const r = face.inscribedRadiusMm;
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < CIRCLE_SEGMENTS; i++) {
    const angle = (i / CIRCLE_SEGMENTS) * Math.PI * 2;
    const local = new Vec2(r * Math.cos(angle), r * Math.sin(angle));
    points.push(toThreeVec3(face.frame.toWorld(local, GUIDE_NORMAL_OFFSET_MM)));
  }
  const circle = buildLineLoop(points, CIRCLE_COLOR, 0.78);
  circle.name = 'inscribed-circle-guide';
  return circle;
}

function buildCrosshair(face: FaceSpec): THREE.LineSegments {
  const arm = face.inscribedRadiusMm * CROSSHAIR_RATIO;
  const pts = [
    face.frame.toWorld(new Vec2(-arm, 0), GUIDE_NORMAL_OFFSET_MM),
    face.frame.toWorld(new Vec2(arm, 0), GUIDE_NORMAL_OFFSET_MM),
    face.frame.toWorld(new Vec2(0, -arm), GUIDE_NORMAL_OFFSET_MM),
    face.frame.toWorld(new Vec2(0, arm), GUIDE_NORMAL_OFFSET_MM),
  ].map(toThreeVec3);

  const geometry = new THREE.BufferGeometry().setFromPoints(pts);
  const material = new THREE.LineBasicMaterial({
    color: CROSSHAIR_COLOR,
    transparent: true,
    opacity: 0.72,
    depthTest: true,
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.name = 'face-crosshair-guide';
  return lines;
}

/**
 * Builds a Three.js Group containing Face-Normal alignment guides for `face`,
 * offset `+0.04 mm` along `face.frame.normal` to prevent z-fighting.
 */
export function buildFaceGuideGroup(face: FaceSpec): THREE.Group {
  const group = new THREE.Group();
  group.name = `face-guide-${face.faceIndex}`;
  group.add(buildBoundaryLoop(face));
  group.add(buildInscribedCircle(face));
  group.add(buildCrosshair(face));
  return group;
}

/** Disposes all BufferGeometries and Materials owned by a guide group. */
export function disposeGuideGroup(group: THREE.Group): void {
  group.traverse((child) => {
    if (child instanceof THREE.Line) {
      child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of materials) {
        mat.dispose();
      }
    }
  });
  group.clear();
}
