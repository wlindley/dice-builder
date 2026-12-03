import type { IndexedMesh } from '../geometry';
import type { Vec3 } from '../math';
import { assertExportableMesh, readTriangle } from './meshHelpers';
import type { ExportFormatId, MeshExporter, MeshExportOptions } from './types';

const STL_HEADER_BYTES = 80;
const STL_HEADER_PREFIX_BYTES = 84;
const STL_TRIANGLE_BYTES = 50;
const STL_HEADER_TEXT = 'Dice Builder Binary STL (mm)';

function writeHeader(bytes: Uint8Array): void {
  const encoded = new TextEncoder().encode(STL_HEADER_TEXT);
  bytes.set(encoded.subarray(0, STL_HEADER_BYTES), 0);
}

function writeVec3(view: DataView, offset: number, v: Vec3): void {
  view.setFloat32(offset, v.x, true);
  view.setFloat32(offset + 4, v.y, true);
  view.setFloat32(offset + 8, v.z, true);
}

/** Serializes an IndexedMesh (in mm) to IEEE-754 little-endian Binary STL. */
export class BinaryStlExporter implements MeshExporter {
  public readonly formatId: ExportFormatId = 'stl';
  public readonly extension = '.stl';
  public readonly mimeType = 'model/stl';

  public export(mesh: IndexedMesh, _options: MeshExportOptions): Uint8Array {
    assertExportableMesh(mesh);

    const bytes = new Uint8Array(STL_HEADER_PREFIX_BYTES + STL_TRIANGLE_BYTES * mesh.triangleCount);
    const view = new DataView(bytes.buffer);
    writeHeader(bytes);
    view.setUint32(STL_HEADER_BYTES, mesh.triangleCount, true);

    for (let t = 0; t < mesh.triangleCount; t++) {
      const tri = readTriangle(mesh, t);
      const offset = STL_HEADER_PREFIX_BYTES + t * STL_TRIANGLE_BYTES;
      writeVec3(view, offset, tri.normal);
      writeVec3(view, offset + 12, tri.v0);
      writeVec3(view, offset + 24, tri.v1);
      writeVec3(view, offset + 36, tri.v2);
      view.setUint16(offset + 48, 0, true);
    }

    return bytes;
  }
}
