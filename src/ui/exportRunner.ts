import {
  type ExportFormatId,
  type ExporterRegistry,
  type NamedMeshEntry,
  buildSetZipArchive,
  defaultExporterRegistry,
  sanitizeFilename,
} from '../export';
import type { DieBuildResult } from '../geometry';
import type { DiceProject } from '../project';
import type { CurveQuality } from '../vector';
import type { GeometryClient } from '../worker';

export type ExportScope = 'active-die' | 'full-set';
export type ExportOrientation = 'canonical' | 'print';

export interface ExportMeshParams {
  readonly project: DiceProject;
  readonly activeDieId: string;
  readonly format: ExportFormatId;
  readonly scope: ExportScope;
  readonly orientation: ExportOrientation;
  readonly quality: CurveQuality;
  readonly geometryClient: GeometryClient;
  readonly exporterRegistry?: ExporterRegistry;
  readonly onProgress?: (completed: number, total: number, label: string) => void;
}

export interface ExportOutputFile {
  readonly bytes: Uint8Array;
  readonly fileName: string;
  readonly mimeType: string;
}

function assertManifold(result: DieBuildResult, label: string): void {
  if (result.validation.isManifold) {
    return;
  }
  const detail = result.validation.errors.join('; ');
  throw new Error(
    `Non-manifold mesh for "${label}"${detail ? `: ${detail}` : ''}`,
  );
}

function uniqueArchiveName(baseName: string, used: Set<string>): string {
  const safe = sanitizeFilename(baseName);
  if (!used.has(safe)) {
    used.add(safe);
    return safe;
  }
  let idx = 2;
  while (used.has(`${safe}-${idx}`)) {
    idx += 1;
  }
  const candidate = `${safe}-${idx}`;
  used.add(candidate);
  return candidate;
}

/** Builds, validates manifoldness, and serializes an active die or full-set ZIP archive. */
export async function exportProjectMesh(params: ExportMeshParams): Promise<ExportOutputFile> {
  const registry = params.exporterRegistry ?? defaultExporterRegistry;
  const exporter = registry.byFormat(params.format);
  const options = { quality: params.quality, orientation: params.orientation } as const;

  if (params.scope === 'active-die') {
    const die = params.project.dice.find((entry) => entry.id === params.activeDieId);
    if (!die) {
      throw new Error(`Active die "${params.activeDieId}" not found`);
    }
    params.onProgress?.(0, 1, die.label || die.id);
    const result = await params.geometryClient.buildDie(params.project, die.id, options);
    assertManifold(result, die.label || die.id);
    params.onProgress?.(1, 1, die.label || die.id);
    const objectName = die.label || die.id;
    return {
      bytes: exporter.export(result.mesh, { objectName }),
      fileName: `${sanitizeFilename(objectName)}${exporter.extension}`,
      mimeType: exporter.mimeType,
    };
  }

  const entries: NamedMeshEntry[] = [];
  const usedNames = new Set<string>();
  const total = params.project.dice.length;
  for (let i = 0; i < total; i += 1) {
    const die = params.project.dice[i]!;
    const label = die.label || die.id;
    const result = await params.geometryClient.buildDie(params.project, die.id, options);
    assertManifold(result, label);
    params.onProgress?.(i + 1, total, label);
    entries.push({
      fileName: uniqueArchiveName(label, usedNames),
      objectName: label,
      mesh: result.mesh,
      validation: result.validation,
    });
  }

  return {
    bytes: buildSetZipArchive(entries, exporter),
    fileName: `${sanitizeFilename(params.project.metadata.name)}.zip`,
    mimeType: 'application/zip',
  };
}

/** Triggers a browser Blob download for the generated export file. */
export function downloadExportFile(file: ExportOutputFile): void {
  const copy = new Uint8Array(file.bytes);
  const blob = new Blob([copy], { type: file.mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
