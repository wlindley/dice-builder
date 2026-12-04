import { type DiceProject, resolveDieConfig } from '../../project';
import { type GeometryClient, RequestCancelledError } from '../../worker';
import type { DiePreviewMode } from '../viewport/types';
import type { PlatterDieEntry, SetPlatterRuntime } from './setPlatterRuntime';

export interface SequentialBuildParams {
  readonly project: DiceProject;
  readonly geometryClient: GeometryClient;
  readonly runtime: Pick<SetPlatterRuntime, 'syncPlatter'>;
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
  const orientation = showPrintPose ? 'print' : 'canonical';
  const isXray = previewMode === 'xray';

  for (let i = 0; i < total; i++) {
    if (isCancelled()) return;
    const die = project.dice[i]!;
    params.onStep(i + 1);
    try {
      const resolvedDie = resolveDieConfig(project, die.id);
      const primaryMode = previewMode === 'blank' ? 'blank' : 'master';
      const result = await geometryClient.buildDie(project, die.id, {
        quality: 'preview',
        mode: primaryMode,
        orientation,
        includeFinSupports: resolvedDie.finSupports.enabled,
      });
      if (isCancelled()) return;
      const blankResult = isXray
        ? await geometryClient.buildDie(project, die.id, {
            quality: 'preview',
            mode: 'blank',
            orientation,
            includeFinSupports: false,
          })
        : null;
      if (isCancelled()) return;
      built.push({
        dieId: die.id,
        result,
        blankResult,
        pointCut: resolvedDie.pointCut,
        useCavityShading: previewMode !== 'blank' && !showPrintPose,
        showPrintPose,
        isXray,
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
