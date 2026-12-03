import type { IndexedMesh, MeshValidationReport } from '../geometry';

/** Supported 3D mesh export format identifiers. */
export type ExportFormatId = 'stl' | 'obj';

/** Format-agnostic options supplied when serializing a single mesh. */
export interface MeshExportOptions {
  readonly objectName: string;
}

/** Polymorphic contract implemented by every 3D mesh format exporter. */
export interface MeshExporter {
  readonly formatId: ExportFormatId;
  readonly extension: string;
  readonly mimeType: string;
  export(mesh: IndexedMesh, options: MeshExportOptions): Uint8Array;
}

/** Named mesh entry bundled into a multi-die ZIP archive. */
export interface NamedMeshEntry {
  readonly fileName: string;
  readonly objectName: string;
  readonly mesh: IndexedMesh;
  readonly validation?: MeshValidationReport;
}
