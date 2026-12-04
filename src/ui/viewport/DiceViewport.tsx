import { useCallback, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { computeDefaultOrbitPose, syncCameraForModeSwitch } from './cameraFraming';
import { type FaceCameraPose, computeBoundingRadius, computeFaceNormalPose } from './cameraMath';
import { createCameraTween } from './cameraTween';
import { buildFaceGuideGroup, disposeGuideGroup } from './guideMesh';
import { updateDiePreviewMesh } from './sceneBuilder';
import type { DiceViewportProps } from './types';
import { ViewportHud } from './ViewportHud';
import { ViewportRuntime } from './viewportRuntime';

function tweenToPose(runtime: ViewportRuntime, pose: FaceCameraPose): void {
  runtime.tween = createCameraTween(
    runtime.activeCamera,
    runtime.controls,
    runtime.rig.orthoCamera,
    pose,
    performance.now(),
  );
}

/** Interactive 3D WebGL viewport with face-normal snapping, preview toggles, and alignment guides. */
export function DiceViewport(props: DiceViewportProps) {
  const {
    buildResult,
    projectRevision,
    pointCut,
    analysisReport,
    previewMode = 'master',
    onSetPreviewMode,
    showPrintPose = false,
    onTogglePrintPose,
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
  const latestRef = useRef({ buildResult, selectedFaceIndex, onSelectFace, showPrintPose });
  latestRef.current = { buildResult, selectedFaceIndex, onSelectFace, showPrintPose };

  const dieId = buildResult?.dieId ?? null;
  const shapeId = buildResult?.spec.shapeId ?? null;

  useEffect(() => {
    hasFramedRef.current = false;
  }, [projectRevision]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const runtime = new ViewportRuntime(container, orthographic, {
      getSpec: () =>
        latestRef.current.showPrintPose ? null : (latestRef.current.buildResult?.spec ?? null),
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
    if (!buildResult) {
      runtime.rig.dieMesh.geometry.dispose();
      runtime.rig.dieMesh.geometry = new THREE.BufferGeometry();
      runtime.rig.dieMesh.visible = false;
      return;
    }
    const useCavityShading = previewMode !== 'blank' && !showPrintPose;
    updateDiePreviewMesh(
      runtime.rig.dieMesh,
      buildResult.mesh,
      buildResult.spec,
      pointCut,
      useCavityShading,
    );
    // Rotate Z-up slicer print mesh by -90 deg X into Three.js Y-up so vertex/fins rest on y = 0.
    runtime.rig.dieMesh.rotation.x = showPrintPose ? -Math.PI / 2 : 0;
    runtime.rig.grid.position.y = showPrintPose ? -0.05 : buildResult.mesh.bounds.min.y - 1.5;

    if (!hasFramedRef.current && latestRef.current.selectedFaceIndex === null) {
      hasFramedRef.current = true;
      tweenToPose(runtime, computeDefaultOrbitPose(computeBoundingRadius(buildResult.spec)));
    }
  }, [buildResult, pointCut, previewMode, showPrintPose]);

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
    if (!runtime || !currentBuild || selectedFaceIndex === null || latestRef.current.showPrintPose) {
      return;
    }
    const face = currentBuild.spec.faces.find((f) => f.faceIndex === selectedFaceIndex);
    if (!face) return;
    tweenToPose(runtime, computeFaceNormalPose(face, computeBoundingRadius(currentBuild.spec)));
  }, [selectedFaceIndex, dieId, shapeId]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    disposeGuideGroup(runtime.rig.guideSlot);
    if (!showGuides || showPrintPose || !buildResult || selectedFaceIndex === null) return;
    const face = buildResult.spec.faces.find((f) => f.faceIndex === selectedFaceIndex);
    if (!face) return;
    const matchingReport = analysisReport?.dieId === buildResult.dieId ? analysisReport : null;
    const faceSummary = matchingReport?.faces.find((f) => f.faceIndex === selectedFaceIndex);
    const hasMarginIssue =
      faceSummary?.issues.some((issue) => issue.code === 'SAFE_MARGIN') ?? false;
    runtime.rig.guideSlot.add(
      buildFaceGuideGroup(face, faceSummary?.safeMarginPolygon2D, hasMarginIssue),
    );
  }, [buildResult, analysisReport, selectedFaceIndex, showGuides, showPrintPose]);

  const handleResetOrbit = useCallback(() => {
    onSelectFace(null);
    const runtime = runtimeRef.current;
    if (!runtime) return;
    const radius = buildResult ? computeBoundingRadius(buildResult.spec) : 14;
    tweenToPose(runtime, computeDefaultOrbitPose(radius));
  }, [buildResult, onSelectFace]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      <ViewportHud
        buildResult={buildResult}
        analysisReport={analysisReport}
        previewMode={previewMode}
        onSetPreviewMode={onSetPreviewMode}
        showPrintPose={showPrintPose}
        onTogglePrintPose={onTogglePrintPose}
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
