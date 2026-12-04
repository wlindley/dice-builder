import {
  type ExportFormatId,
  type ExporterRegistry,
  type NamedMeshEntry,
  arrangeBuildPlateMesh,
  buildSetZipArchive,
  defaultExporterRegistry,
  sanitizeFilename,
} from '../export';
import type { DieBuildOptions, DieBuildResult } from '../geometry';
import type { DiceProject, DieConfig } from '../project';
import type { CurveQuality } from '../vector';
import type { GeometryClient } from '../worker';

export type ExportScope = 'active' | 'set-zip' | 'build-plate';
export type ExportContentMode = 'master' | 'blank' | 'both';
export type ExportOrientation = 'canonical' | 'print';
type SingleBuildMode = 'master' | 'blank';

export interface ExportRequest {
  readonly project: DiceProject;
  readonly activeDieId: string;
  readonly format: ExportFormatId;
  readonly scope: ExportScope;
  readonly mode: ExportContentMode;
  readonly orientation: ExportOrientation;
  readonly quality: CurveQuality;
  readonly includeFinSupports: boolean;
  readonly plateGapMm?: number;
  readonly geometryClient: GeometryClient;
  readonly exporterRegistry?: ExporterRegistry;
  readonly onProgress?: (completed: number, total: number, label: string) => void;
}

export type ExportMeshParams = ExportRequest;

export interface ExportOutputFile {
  readonly bytes: Uint8Array;
  readonly fileName: string;
  readonly mimeType: string;
}

function assertManifold(result: DieBuildResult, label: string): void {
  if (result.validation.isManifold) return;
  const detail = result.validation.errors.join('; ');
  throw new Error(`Non-manifold mesh for "${label}"${detail ? `: ${detail}` : ''}`);
}

function uniqueArchiveName(baseName: string, used: Set<string>): string {
  const safe = sanitizeFilename(baseName);
  if (!used.has(safe)) {
    used.add(safe);
    return safe;
  }
  let idx = 2;
  while (used.has(`${safe}-${idx}`)) idx += 1;
  const candidate = `${safe}-${idx}`;
  used.add(candidate);
  return candidate;
}

function resolveBuildModes(scope: ExportScope, mode: ExportContentMode): readonly SingleBuildMode[] {
  if (scope === 'active' && mode === 'both') {
    throw new Error('Content mode "both" is only supported for set-zip or build-plate export');
  }
  return mode === 'both' ? ['master', 'blank'] : [mode];
}

async function buildSingleDie(
  params: ExportRequest,
  die: DieConfig,
  mode: SingleBuildMode,
  orientation: ExportOrientation,
): Promise<DieBuildResult> {
  const options: DieBuildOptions = {
    quality: params.quality,
    mode,
    orientation,
    includeFinSupports: params.includeFinSupports,
  };
  const result = await params.geometryClient.buildDie(params.project, die.id, options);
  assertManifold(result, die.label || die.id);
  return result;
}

async function collectSetEntries(
  params: ExportRequest,
  modes: readonly SingleBuildMode[],
  orientation: ExportOrientation,
): Promise<NamedMeshEntry[]> {
  const entries: NamedMeshEntry[] = [];
  const usedNames = new Set<string>();
  const setSlug = sanitizeFilename(params.project.metadata.name);
  const finSuffix = params.includeFinSupports ? '_supported' : '';
  const total = params.project.dice.length * modes.length;
  let completed = 0;

  for (const die of params.project.dice) {
    const label = die.label || die.id;
    const dieSlug = sanitizeFilename(label);
    for (const mode of modes) {
      const modeSuffix = mode === 'blank' ? '_blank' : '';
      const result = await buildSingleDie(params, die, mode, orientation);
      completed += 1;
      params.onProgress?.(completed, total, `${label}${modeSuffix}`);
      entries.push({
        fileName: uniqueArchiveName(`${setSlug}_${dieSlug}${modeSuffix}${finSuffix}`, usedNames),
        objectName: `${label}${modeSuffix}${finSuffix}`,
        mesh: result.mesh,
        validation: result.validation,
      });
    }
  }
  return entries;
}

/** Builds, validates manifoldness, and serializes an active die, set ZIP, or combined build plate. */
export async function exportProjectMesh(params: ExportRequest): Promise<ExportOutputFile> {
  const exporter = (params.exporterRegistry ?? defaultExporterRegistry).byFormat(params.format);
  const modes = resolveBuildModes(params.scope, params.mode);
  const orientation: ExportOrientation = params.includeFinSupports ? 'print' : params.orientation;
  const finSuffix = params.includeFinSupports ? '_supported' : '';
  const setSlug = sanitizeFilename(params.project.metadata.name);

  if (params.scope === 'active') {
    const die = params.project.dice.find((entry) => entry.id === params.activeDieId);
    if (!die) throw new Error(`Active die "${params.activeDieId}" not found`);
    const label = die.label || die.id;
    const mode = modes[0]!;
    const modeSuffix = mode === 'blank' ? '_blank' : '';
    params.onProgress?.(0, 1, label);
    const result = await buildSingleDie(params, die, mode, orientation);
    params.onProgress?.(1, 1, label);
    return {
      bytes: exporter.export(result.mesh, { objectName: `${label}${modeSuffix}${finSuffix}` }),
      fileName: `${sanitizeFilename(label)}${modeSuffix}${finSuffix}${exporter.extension}`,
      mimeType: exporter.mimeType,
    };
  }

  const entries = await collectSetEntries(params, modes, orientation);
  if (params.scope === 'set-zip') {
    return {
      bytes: buildSetZipArchive(entries, exporter),
      fileName: `${setSlug}${finSuffix}.zip`,
      mimeType: 'application/zip',
    };
  }

  const plateMesh = arrangeBuildPlateMesh(entries, { gapMm: params.plateGapMm ?? 4 });
  const plateSuffix = params.mode === 'blank' ? '_blank' : params.mode === 'both' ? '_both' : '';
  return {
    bytes: exporter.export(plateMesh, { objectName: `${params.project.metadata.name} Build Plate` }),
    fileName: `${setSlug}_plate${plateSuffix}${finSuffix}${exporter.extension}`,
    mimeType: exporter.mimeType,
  };
}

/** Triggers a browser Blob download for the generated export file. */
export function downloadExportFile(file: ExportOutputFile): void {
  const blob = new Blob([new Uint8Array(file.bytes)], { type: file.mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
