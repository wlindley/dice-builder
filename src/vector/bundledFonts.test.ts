import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUNDLED_FONTS, findBundledFont } from './bundledFonts';

function bundledFontUrl(fileName: string): URL {
  return new URL(`../../public/fonts/${fileName}`, import.meta.url);
}

describe('BUNDLED_FONTS', () => {
  it('contains all 17 verified bundled fonts with unique ids and existing files', () => {
    expect(BUNDLED_FONTS).toHaveLength(17);

    const ids = new Set(BUNDLED_FONTS.map((f) => f.id));
    const fileNames = new Set(BUNDLED_FONTS.map((f) => f.fileName));
    expect(ids.size).toBe(17);
    expect(fileNames.size).toBe(17);

    for (const font of BUNDLED_FONTS) {
      expect(existsSync(bundledFontUrl(font.fileName))).toBe(true);
    }
  });

  it('lists open-sans-bold as the first default entry', () => {
    expect(BUNDLED_FONTS[0]?.id).toBe('open-sans-bold');
    expect(BUNDLED_FONTS[0]?.fileName).toBe('OpenSans-Bold.ttf');
    expect(BUNDLED_FONTS[0]?.license).toBe('Apache-2.0');
  });
});

describe('findBundledFont', () => {
  it('returns the matching font metadata for known ids', () => {
    const pirata = findBundledFont('pirata-one');
    expect(pirata.fileName).toBe('PirataOne-Regular.ttf');
    expect(pirata.license).toBe('SIL-OFL-1.1');
    expect(pirata.category).toBe('fantasy');

    const redressed = findBundledFont('redressed');
    expect(redressed.license).toBe('Apache-2.0');
  });

  it('throws a clear error for an unknown font id', () => {
    expect(() => findBundledFont('non-existent-font')).toThrow(/non-existent-font/);
  });
});
