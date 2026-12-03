import { zipSync, type Zippable } from 'fflate';
import { sanitizeFilename } from './meshHelpers';
import { ObjExporter } from './objExporter';
import { BinaryStlExporter } from './stlExporter';
import type { ExportFormatId, MeshExporter, NamedMeshEntry } from './types';

export { sanitizeFilename };

/** Registry mapping ExportFormatId keys to polymorphic MeshExporter instances. */
export class ExporterRegistry {
  private readonly exporters: ReadonlyMap<ExportFormatId, MeshExporter>;

  public constructor(exporters: readonly MeshExporter[]) {
    const map = new Map<ExportFormatId, MeshExporter>();
    for (const exporter of exporters) {
      if (map.has(exporter.formatId)) {
        throw new Error(`Duplicate export format registered: "${exporter.formatId}"`);
      }
      map.set(exporter.formatId, exporter);
    }
    this.exporters = map;
  }

  public byFormat(id: ExportFormatId): MeshExporter {
    const exporter = this.exporters.get(id);
    if (exporter === undefined) {
      throw new Error(`Unknown export format: "${id}"`);
    }
    return exporter;
  }

  public get all(): readonly MeshExporter[] {
    return Array.from(this.exporters.values());
  }
}

/** Default registry pre-populated with Binary STL and Wavefront OBJ exporters. */
export const defaultExporterRegistry = new ExporterRegistry([
  new BinaryStlExporter(),
  new ObjExporter(),
]);

function assertValidEntry(entry: NamedMeshEntry): void {
  if (entry.validation !== undefined && !entry.validation.isManifold) {
    const detail = entry.validation.errors.join('; ');
    throw new Error(
      `Refusing to export non-manifold mesh "${entry.fileName}"${detail ? `: ${detail}` : ''}`,
    );
  }
}

function resolveArchiveFilename(rawName: string, extension: string): string {
  const safe = sanitizeFilename(rawName);
  return safe.endsWith(extension) ? safe : `${safe}${extension}`;
}

/**
 * Validates and exports every entry using `exporter`, packaging the resulting
 * files into a synchronous ZIP archive via `fflate`.
 */
export function buildSetZipArchive(
  entries: readonly NamedMeshEntry[],
  exporter: MeshExporter,
): Uint8Array {
  if (entries.length === 0) {
    throw new Error('Cannot build a ZIP archive from an empty entry list');
  }

  const archive: Zippable = {};
  for (const entry of entries) {
    assertValidEntry(entry);
    const archiveName = resolveArchiveFilename(entry.fileName, exporter.extension);
    if (Object.prototype.hasOwnProperty.call(archive, archiveName)) {
      throw new Error(`Duplicate archive filename: "${archiveName}"`);
    }
    archive[archiveName] = exporter.export(entry.mesh, { objectName: entry.objectName });
  }

  return zipSync(archive);
}
