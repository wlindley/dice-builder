import type { IndexedMesh } from '../geometry';
import type { Vec3 } from '../math';
import { assertExportableMesh, readTriangle, readVertex, sanitizeFilename } from './meshHelpers';
import type { ExportFormatId, MeshExporter, MeshExportOptions } from './types';

function formatCoord(value: number): string {
  const fixed = value.toFixed(5);
  return fixed === '-0.00000' ? '0.00000' : fixed;
}

function formatVecLine(prefix: string, v: Vec3): string {
  return `${prefix} ${formatCoord(v.x)} ${formatCoord(v.y)} ${formatCoord(v.z)}`;
}

/** Serializes an IndexedMesh (in mm) to Wavefront OBJ UTF-8 bytes. */
export class ObjExporter implements MeshExporter {
  public readonly formatId: ExportFormatId = 'obj';
  public readonly extension = '.obj';
  public readonly mimeType = 'model/obj';

  public export(mesh: IndexedMesh, options: MeshExportOptions): Uint8Array {
    assertExportableMesh(mesh);

    const lines: string[] = [`o ${sanitizeFilename(options.objectName)}`];
    const vertCount = mesh.positions.length / 3;
    for (let i = 0; i < vertCount; i++) {
      lines.push(formatVecLine('v', readVertex(mesh.positions, i)));
    }

    const faceLines: string[] = [];
    for (let t = 0; t < mesh.triangleCount; t++) {
      const tri = readTriangle(mesh, t);
      lines.push(formatVecLine('vn', tri.normal));
      const nIdx = t + 1;
      faceLines.push(`f ${tri.i0 + 1}//${nIdx} ${tri.i1 + 1}//${nIdx} ${tri.i2 + 1}//${nIdx}`);
    }
    for (const faceLine of faceLines) {
      lines.push(faceLine);
    }

    return new TextEncoder().encode(`${lines.join('\n')}\n`);
  }
}
