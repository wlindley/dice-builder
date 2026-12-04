import { describe, expect, it } from 'vitest';
import {
  addEmbeddedFontAsset,
  addEmbeddedSvgAsset,
  arrayBufferToBase64,
  createAssetId,
  createSingleDieProject,
  removeEmbeddedSvgAsset,
  updateFaceOverride,
  type EmbeddedFontAsset,
  type EmbeddedSvgAsset,
} from './index';

const SAMPLE_FONT: EmbeddedFontAsset = {
  familyName: 'Arcane Serif',
  format: 'ttf',
  base64: 'AAEAAA==',
  sha256: 'hash-arcane-1',
};

const SAMPLE_SVG: EmbeddedSvgAsset = {
  name: 'Dragon Crest',
  sourceXml: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>',
};

describe('arrayBufferToBase64', () => {
  it('encodes empty, binary, and multi-chunk buffers identically to standard base64', () => {
    expect(arrayBufferToBase64(new ArrayBuffer(0))).toBe('');

    const small = new Uint8Array([0, 1, 127, 128, 255, 42]);
    const decodedSmall = Uint8Array.from(atob(arrayBufferToBase64(small.buffer)), (c) => c.charCodeAt(0));
    expect(Array.from(decodedSmall)).toEqual(Array.from(small));

    const large = new Uint8Array(70_000);
    for (let i = 0; i < large.length; i++) large[i] = i & 0xff;
    const decodedLarge = Uint8Array.from(atob(arrayBufferToBase64(large.buffer)), (c) => c.charCodeAt(0));
    expect(decodedLarge.length).toBe(large.length);
    expect(decodedLarge[0]).toBe(0);
    expect(decodedLarge[65_535]).toBe(255);
    expect(decodedLarge[69_999]).toBe(69_999 & 0xff);
  });
});

describe('createAssetId', () => {
  it('slugifies names, handles empty fallbacks, and deduplicates against existingIds', () => {
    expect(createAssetId('font', 'Open Sans Bold!', [])).toBe('font-open-sans-bold');
    expect(createAssetId('svg', '  ---  ', [])).toBe('svg-asset');
    expect(createAssetId('svg', 'Crest', ['svg-crest', 'svg-crest-2'])).toBe('svg-crest-3');
  });
});

describe('addEmbeddedFontAsset', () => {
  it('adds a new font asset, deduplicates by sha256, and disambiguates colliding preferredId', () => {
    const base = createSingleDieProject('d6-cube');
    const first = addEmbeddedFontAsset(base, SAMPLE_FONT);
    expect(first.assetId).toBe('font-arcane-serif');
    expect(first.project.assets.fonts['font-arcane-serif']).toEqual(SAMPLE_FONT);
    expect(base.assets.fonts).toEqual({});

    const dup = addEmbeddedFontAsset(first.project, { ...SAMPLE_FONT, familyName: 'Renamed' }, 'other-id');
    expect(dup.assetId).toBe('font-arcane-serif');
    expect(dup.project).toBe(first.project);

    const diffWithPreferred = addEmbeddedFontAsset(
      first.project,
      { ...SAMPLE_FONT, sha256: 'hash-arcane-2', base64: 'BBBB' },
      'font-arcane-serif',
    );
    expect(diffWithPreferred.assetId).toBe('font-arcane-serif-2');
    expect(Object.keys(diffWithPreferred.project.assets.fonts)).toHaveLength(2);
  });

  it('rejects empty font metadata or whitespace preferredId', () => {
    const base = createSingleDieProject('d6-cube');
    expect(() => addEmbeddedFontAsset(base, { ...SAMPLE_FONT, familyName: '  ' })).toThrow(/familyName/i);
    expect(() => addEmbeddedFontAsset(base, { ...SAMPLE_FONT, base64: '' })).toThrow(/base64/i);
    expect(() => addEmbeddedFontAsset(base, { ...SAMPLE_FONT, sha256: ' ' })).toThrow(/sha256/i);
    expect(() => addEmbeddedFontAsset(base, SAMPLE_FONT, '   ')).toThrow(/preferredId/i);
  });
});

describe('addEmbeddedSvgAsset & removeEmbeddedSvgAsset', () => {
  it('adds SVG assets, deduplicates by exact sourceXml, and supports preferredId', () => {
    const base = createSingleDieProject('d6-cube');
    const first = addEmbeddedSvgAsset(base, SAMPLE_SVG, 'crest');
    expect(first.assetId).toBe('crest');
    expect(first.project.assets.svgs['crest']).toEqual(SAMPLE_SVG);

    const dup = addEmbeddedSvgAsset(first.project, { name: 'Other Name', sourceXml: SAMPLE_SVG.sourceXml });
    expect(dup.assetId).toBe('crest');
    expect(dup.project).toBe(first.project);

    const second = addEmbeddedSvgAsset(
      first.project,
      { name: 'Shield', sourceXml: '<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>' },
      'crest',
    );
    expect(second.assetId).toBe('crest-2');
  });

  it('rejects empty SVG name, sourceXml, or whitespace preferredId', () => {
    const base = createSingleDieProject('d6-cube');
    expect(() => addEmbeddedSvgAsset(base, { ...SAMPLE_SVG, name: ' ' })).toThrow(/name/i);
    expect(() => addEmbeddedSvgAsset(base, { ...SAMPLE_SVG, sourceXml: '' })).toThrow(/sourceXml/i);
    expect(() => addEmbeddedSvgAsset(base, SAMPLE_SVG, '')).toThrow(/preferredId/i);
  });

  it('removes an SVG asset and clears referencing face content without dangling refs', () => {
    const added = addEmbeddedSvgAsset(createSingleDieProject('d6-cube'), SAMPLE_SVG, 'crest');
    const addedOther = addEmbeddedSvgAsset(
      added.project,
      { name: 'Rune', sourceXml: '<svg viewBox="0 0 10 10"><rect width="8" height="8"/></svg>' },
      'rune',
    );
    let project = updateFaceOverride(addedOther.project, 'd6-cube', 0, {
      content: { kind: 'svg', assetId: 'crest' },
    });
    project = updateFaceOverride(project, 'd6-cube', 1, {
      content: { kind: 'svg', assetId: 'crest' },
      depthMm: 1.1,
    });
    project = updateFaceOverride(project, 'd6-cube', 2, {
      content: { kind: 'svg', assetId: 'rune' },
    });

    const cleaned = removeEmbeddedSvgAsset(project, 'crest');
    expect(cleaned.assets.svgs['crest']).toBeUndefined();
    expect(cleaned.assets.svgs['rune']).toBeDefined();
    expect(cleaned.dice[0]?.faces['0']).toBeUndefined();
    expect(cleaned.dice[0]?.faces['1']).toEqual({ depthMm: 1.1 });
    expect(cleaned.dice[0]?.faces['2']).toEqual({ content: { kind: 'svg', assetId: 'rune' } });
    expect(removeEmbeddedSvgAsset(cleaned, 'missing')).toBe(cleaned);
  });
});
