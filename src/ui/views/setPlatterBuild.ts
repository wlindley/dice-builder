import { type DiceProject, resolveDieConfig } from '../../project';
import { type GeometryClient, RequestCancelledError } from '../../worker';
import type { DiePreviewMode } from '../viewport/types';
import type { PlatterDieEntry, SetPlatterRuntime } from './setPlatterRuntime';

export interface SequentialBuildParams {
  readonly project: DiceProject;
  readonly geometryClient: GeometryClient;
  readonly runtime: SetPlatterRuntime;
  readonly previewMode: DiePreviewMode;
  readonly showPrintPose: boolean;
  readonly shouldReframe: boolean;
  readonly getActiveDieId: () => string;
  readonly isCancelled: () => boolean;
  readonly onStep: (index: number | null) => void;
  readonly onComplete: (total: number) => void;
  readonly onError: (message: string) => void;
}

/** Sequentially builds preview meshes for every die in `project` and syncs the 3D platter. */
export async function runSequentialPlatterBuild(params: SequentialBuildParams): Promise<void> {
  const { project, geometryClient, runtime, previewMode, showPrintPose, shouldReframe, isCancelled } = params;
  const total = project.dice.length;
  const built: PlatterDieEntry[] = [];
  for (let i = 0; i < total; i++) {
    if (isCancelled()) return;
    const die = project.dice[i]!;
    params.onStep(i + 1);
    try {
      const resolvedDie = resolveDieConfig(project, die.id);
      const result = await geometryClient.buildDie(project, die.id, {
        quality: 'preview',
        mode: previewMode,
        orientation: showPrintPose ? 'print' : 'canonical',
        includeFinSupports: resolvedDie.finSupports.enabled,
      });
      if (isCancelled()) return;
      built.push({
        dieId: die.id,
        result,
        pointCut: resolvedDie.pointCut,
        useCavityShading: previewMode !== 'blank' && !showPrintPose,
        showPrintPose,
      });
      runtime.syncPlatter(built, params.getActiveDieId(), shouldReframe && i === total - 1);
    } catch (err: unknown) {
      if (isCancelled() || err instanceof RequestCancelledError) return;
      params.onError(err instanceof Error ? err.message : String(err));
      params.onStep(null);
      return;
    }
  }
  if (!isCancelled()) {
    params.onComplete(total);
    params.onStep(null);
  }
}
