import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  computeSha256Hex,
  importFontBuffer,
  inferFontFormat,
  pureSha256Hex,
  scaleRasterDimensions,
  stripFileExtension,
  validateSvgUpload,
} from './assetImporters';

function loadRealFontBytes(fileName = 'OpenSans-Regular.ttf'): ArrayBuffer {
  const buf = readFileSync(new URL(`../../public/fonts/${fileName}`, import.meta.url));
  return new Uint8Array(buf).buffer;
}

describe('assetImporters', () => {
  it('infers supported font formats case-insensitively and rejects others', () => {
    expect(inferFontFormat('MyFont.ttf')).toBe('ttf');
    expect(inferFontFormat('MyFont.OTF')).toBe('otf');
    expect(inferFontFormat('web.font.woff')).toBe('woff');
    expect(() => inferFontFormat('font.woff2')).toThrow(/Unsupported font format/i);
    expect(() => inferFontFormat('noext')).toThrow(/Unsupported font format/i);
  });

  it('matches FIPS 180-4 SHA-256 vectors in both pure fallback and WebCrypto', async () => {
    const vectors: ReadonlyArray<readonly [Uint8Array, string]> = [
      [new Uint8Array(0), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
      [new TextEncoder().encode('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
      [
        new TextEncoder().encode('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'),
        '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
      ],
    ];

    for (const [bytes, expected] of vectors) {
      expect(pureSha256Hex(bytes)).toBe(expected);
      expect(await computeSha256Hex(bytes.slice().buffer)).toBe(expected);
    }
  });

  it('validates and imports a real TTF font buffer', async () => {
    const arrayBuf = loadRealFontBytes('OpenSans-Regular.ttf');
    const asset = await importFontBuffer('OpenSans-Regular.ttf', arrayBuf);

    expect(asset.familyName).toBe('Open Sans');
    expect(asset.format).toBe('ttf');
    expect(asset.sha256).toBe(pureSha256Hex(new Uint8Array(arrayBuf)));
    expect(asset.base64.length).toBeGreaterThan(1000);
  });

  it('rejects corrupt or empty font buffers', async () => {
    await expect(importFontBuffer('broken.ttf', new ArrayBuffer(0))).rejects.toThrow();
    const junk = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]).buffer;
    await expect(importFontBuffer('broken.ttf', junk)).rejects.toThrow();
  });

  it('validates SVG uploads via parseSvgToArtwork and derives asset name', () => {
    const validSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>';
    const asset = validateSvgUpload('Dragon.Crest.svg', validSvg);
    expect(asset).toEqual({ name: 'Dragon.Crest', sourceXml: validSvg });

    expect(() => validateSvgUpload('empty.svg', '')).toThrow();
    expect(() => validateSvgUpload('nopaths.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>')).toThrow();
    expect(stripFileExtension('.hidden', 'fallback')).toBe('.hidden');
    expect(stripFileExtension('  ', 'fallback')).toBe('fallback');
  });

  it('scales raster dimensions to maxSide while preserving aspect ratio', () => {
    expect(scaleRasterDimensions(120, 80, 240)).toEqual({ width: 120, height: 80 });
    expect(scaleRasterDimensions(480, 240, 240)).toEqual({ width: 240, height: 120 });
    expect(scaleRasterDimensions(100, 1000, 240)).toEqual({ width: 24, height: 240 });
    expect(scaleRasterDimensions(1, 5000, 240)).toEqual({ width: 1, height: 240 });
    expect(() => scaleRasterDimensions(0, 100, 240)).toThrow();
    expect(() => scaleRasterDimensions(100, -5, 240)).toThrow();
  });
});
