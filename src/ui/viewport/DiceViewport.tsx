import { useCallback, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { computeDefaultOrbitPose, syncCameraForModeSwitch } from './cameraFraming';
import { computeBoundingRadius, computeFaceNormalPose } from './cameraMath';
import { createCameraTween } from './cameraTween';
import { buildFaceGuideGroup, disposeGuideGroup } from './guideMesh';
import { buildCrispBufferGeometry } from './sceneBuilder';
import type { DiceViewportProps } from './types';
import { ViewportHud } from './ViewportHud';
import { ViewportRuntime } from './viewportRuntime';

/** Interactive 3D WebGL viewport with face-normal snapping and alignment guides. */
export function DiceViewport(props: DiceViewportProps) {
  const {
    buildResult,
    pointCut,
    isBuilding,
    buildError,
    selectedFaceIndex,
    selectedFaceLabel,
    onSelectFace,
    orthographic,
    onSetOrthographic,
    showGuides,
    onToggleGuides,
  } = props;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const runtimeRef = useRef<ViewportRuntime | null>(null);
  const hasFramedRef = useRef(false);
  const latestRef = useRef({ buildResult, selectedFaceIndex, onSelectFace });
  latestRef.current = { buildResult, selectedFaceIndex, onSelectFace };

  const dieId = buildResult?.dieId ?? null;
  const shapeId = buildResult?.spec.shapeId ?? null;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const runtime = new ViewportRuntime(container, orthographic, {
      getSpec: () => latestRef.current.buildResult?.spec ?? null,
      onSelectFace: (idx) => latestRef.current.onSelectFace(idx),
    });
    runtimeRef.current = runtime;
    return () => {
      runtime.dispose();
      runtimeRef.current = null;
    };
  }, []);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    runtime.rig.dieMesh.geometry.dispose();
    if (!buildResult) {
      runtime.rig.dieMesh.geometry = new THREE.BufferGeometry();
      runtime.rig.dieMesh.visible = false;
      return;
    }
    runtime.rig.dieMesh.geometry = buildCrispBufferGeometry(
      buildResult.mesh,
      buildResult.spec,
      pointCut,
    );
    runtime.rig.dieMesh.visible = true;
    runtime.rig.grid.position.y = buildResult.mesh.bounds.min.y - 1.5;

    if (!hasFramedRef.current && latestRef.current.selectedFaceIndex === null) {
      hasFramedRef.current = true;
      const pose = computeDefaultOrbitPose(computeBoundingRadius(buildResult.spec));
      runtime.tween = createCameraTween(
        runtime.activeCamera,
        runtime.controls,
        runtime.rig.orthoCamera,
        pose,
        performance.now(),
      );
    }
  }, [buildResult, pointCut]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    const nextCam = syncCameraForModeSwitch(
      runtime.rig,
      runtime.controls.target,
      orthographic,
    );
    runtime.activeCamera = nextCam;
    runtime.controls.object = nextCam;
    runtime.controls.update();
  }, [orthographic]);

  // Snap only when selection or active die identity changes so slider drags keep camera steady.
  useEffect(() => {
    const runtime = runtimeRef.current;
    const currentBuild = latestRef.current.buildResult;
    if (!runtime || !currentBuild || selectedFaceIndex === null) return;
    const face = currentBuild.spec.faces.find((f) => f.faceIndex === selectedFaceIndex);
    if (!face) return;
    const pose = computeFaceNormalPose(face, computeBoundingRadius(currentBuild.spec));
    runtime.tween = createCameraTween(
      runtime.activeCamera,
      runtime.controls,
      runtime.rig.orthoCamera,
      pose,
      performance.now(),
    );
  }, [selectedFaceIndex, dieId, shapeId]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    disposeGuideGroup(runtime.rig.guideSlot);
    if (!showGuides || !buildResult || selectedFaceIndex === null) return;
    const face = buildResult.spec.faces.find((f) => f.faceIndex === selectedFaceIndex);
    if (face) {
      runtime.rig.guideSlot.add(buildFaceGuideGroup(face));
    }
  }, [buildResult, selectedFaceIndex, showGuides]);

  const handleResetOrbit = useCallback(() => {
    onSelectFace(null);
    const runtime = runtimeRef.current;
    if (!runtime) return;
    const radius = buildResult ? computeBoundingRadius(buildResult.spec) : 14;
    const pose = computeDefaultOrbitPose(radius);
    runtime.tween = createCameraTween(
      runtime.activeCamera,
      runtime.controls,
      runtime.rig.orthoCamera,
      pose,
      performance.now(),
    );
  }, [buildResult, onSelectFace]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      <ViewportHud
        buildResult={buildResult}
        isBuilding={isBuilding}
        buildError={buildError}
        selectedFaceIndex={selectedFaceIndex}
        selectedFaceLabel={selectedFaceLabel}
        orthographic={orthographic}
        showGuides={showGuides}
        onResetOrbit={handleResetOrbit}
        onClearFaceSnap={() => onSelectFace(null)}
        onSetOrthographic={onSetOrthographic}
        onToggleGuides={onToggleGuides}
      />
    </div>
  );
}
