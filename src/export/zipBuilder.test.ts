import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { IndexedMesh, MeshValidationReport } from '../geometry';
import { BoundingBox3D, Vec3 } from '../math';
import { BinaryStlExporter } from './stlExporter';
import { ObjExporter } from './objExporter';
import type { ExportFormatId, NamedMeshEntry } from './types';
import {
  ExporterRegistry,
  buildSetZipArchive,
  defaultExporterRegistry,
  sanitizeFilename,
} from './zipBuilder';

function makeTriMesh(): IndexedMesh {
  return {
    positions: new Float32Array([0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2]),
    indices: new Uint32Array([0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3]),
    triangleCount: 4,
    volumeMm3: 4 / 3,
    bounds: new BoundingBox3D(new Vec3(0, 0, 0), new Vec3(2, 2, 2)),
  };
}

const VALID_REPORT: MeshValidationReport = {
  isManifold: true,
  statusCode: 0,
  triangleCount: 4,
  volumeMm3: 4 / 3,
  errors: [],
};

const INVALID_REPORT: MeshValidationReport = {
  isManifold: false,
  statusCode: 2,
  triangleCount: 4,
  volumeMm3: 0,
  errors: ['Manifold status error: NotManifold'],
};

describe('sanitizeFilename', () => {
  it('produces lowercase ASCII slugs preserving underscores, hyphens, and safe dots', () => {
    expect(sanitizeFilename('Obsidian Masters_d20.stl')).toBe('obsidian-masters_d20.stl');
    expect(sanitizeFilename('  Café Dice!! (v2)  ')).toBe('cafe-dice-v2');
    expect(sanitizeFilename('../secret/my..d6.obj')).toBe('secret-my-d6.obj');
    expect(sanitizeFilename('___...   ')).toBe('dice');
  });
});

describe('ExporterRegistry', () => {
  it('resolves registered STL and OBJ exporters and lists all exporters', () => {
    expect(defaultExporterRegistry.byFormat('stl')).toBeInstanceOf(BinaryStlExporter);
    expect(defaultExporterRegistry.byFormat('obj')).toBeInstanceOf(ObjExporter);
    expect(defaultExporterRegistry.all.map((e) => e.formatId)).toEqual(['stl', 'obj']);
  });

  it('throws on unknown format ids and duplicate registrations', () => {
    const emptyRegistry = new ExporterRegistry([]);
    expect(() => emptyRegistry.byFormat('stl' as ExportFormatId)).toThrow(/unknown export format/i);

    expect(
      () => new ExporterRegistry([new BinaryStlExporter(), new BinaryStlExporter()]),
    ).toThrow(/duplicate export format/i);
  });
});

describe('buildSetZipArchive', () => {
  const mesh = makeTriMesh();

  it('builds a valid ZIP archive of STL payloads that unzips with exact sanitized filenames', () => {
    const entries: NamedMeshEntry[] = [
      {
        fileName: 'Obsidian Masters_d4',
        objectName: 'd4',
        mesh,
        validation: VALID_REPORT,
      },
      {
        fileName: 'Obsidian Masters_d6.stl',
        objectName: 'd6',
        mesh,
      },
    ];

    const zipBytes = buildSetZipArchive(entries, defaultExporterRegistry.byFormat('stl'));
    const unzipped = unzipSync(zipBytes);

    expect(Object.keys(unzipped).sort()).toEqual([
      'obsidian-masters_d4.stl',
      'obsidian-masters_d6.stl',
    ]);
    expect(unzipped['obsidian-masters_d4.stl']!.byteLength).toBe(84 + 50 * 4);
    expect(unzipped['obsidian-masters_d6.stl']!.byteLength).toBe(84 + 50 * 4);
  });

  it('builds a valid ZIP archive of OBJ payloads', () => {
    const entries: NamedMeshEntry[] = [
      { fileName: 'Ruby_D20', objectName: 'Ruby D20', mesh, validation: VALID_REPORT },
    ];
    const zipBytes = buildSetZipArchive(entries, defaultExporterRegistry.byFormat('obj'));
    const unzipped = unzipSync(zipBytes);
    const objText = new TextDecoder().decode(unzipped['ruby_d20.obj']);
    expect(objText).toContain('o ruby-d20\n');
    expect(objText).toContain('f ');
  });

  it('rejects entries with non-manifold validation reports', () => {
    const entries: NamedMeshEntry[] = [
      { fileName: 'broken_d20', objectName: 'broken', mesh, validation: INVALID_REPORT },
    ];
    expect(() =>
      buildSetZipArchive(entries, defaultExporterRegistry.byFormat('stl')),
    ).toThrow(/non-manifold.*broken_d20.*NotManifold/i);

    const noErrorsReport: MeshValidationReport = {
      isManifold: false,
      statusCode: 2,
      triangleCount: 4,
      volumeMm3: 0,
      errors: [],
    };
    expect(() =>
      buildSetZipArchive(
        [{ fileName: 'silent_bad', objectName: 'bad', mesh, validation: noErrorsReport }],
        defaultExporterRegistry.byFormat('stl'),
      ),
    ).toThrow(/non-manifold.*silent_bad/i);
  });

  it('rejects empty entry lists and duplicate archive filenames', () => {
    const stl = defaultExporterRegistry.byFormat('stl');
    expect(() => buildSetZipArchive([], stl)).toThrow(/empty/i);

    expect(() =>
      buildSetZipArchive(
        [
          { fileName: 'My Die', objectName: 'a', mesh },
          { fileName: 'my-die.stl', objectName: 'b', mesh },
        ],
        stl,
      ),
    ).toThrow(/duplicate archive filename/i);
  });
});
