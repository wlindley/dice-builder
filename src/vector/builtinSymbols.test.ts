import { describe, expect, it } from 'vitest';
import { signedArea2D } from '../math';
import {
  BUILTIN_SYMBOLS,
  buildBuiltinSymbolArtwork,
  findBuiltinSymbol,
} from './builtinSymbols';

const EXPECTED_ICONS = [
  'star',
  'diamond',
  'heart',
  'crescent',
  'crown',
  'sword',
  'skull',
  'crit-d20',
] as const;

const EXPECTED_PIPS = [
  'pips-1',
  'pips-2',
  'pips-3',
  'pips-4',
  'pips-5',
  'pips-6',
] as const;

describe('BUILTIN_SYMBOLS & findBuiltinSymbol', () => {
  it('exposes exactly 14 symbols (8 icons and 6 dice pips)', () => {
    expect(BUILTIN_SYMBOLS).toHaveLength(14);
    const icons = BUILTIN_SYMBOLS.filter((s) => s.category === 'icon').map((s) => s.id);
    const pips = BUILTIN_SYMBOLS.filter((s) => s.category === 'pips').map((s) => s.id);
    expect(icons).toEqual([...EXPECTED_ICONS]);
    expect(pips).toEqual([...EXPECTED_PIPS]);
  });

  it('finds metadata by id and throws on unknown symbol id', () => {
    const skull = findBuiltinSymbol('skull');
    expect(skull).toEqual({ id: 'skull', displayName: 'Skull', category: 'icon' });
    expect(() => findBuiltinSymbol('non-existent')).toThrow(/unknown built-in symbol/i);
  });
});

describe('buildBuiltinSymbolArtwork', () => {
  it('throws clear errors for unknown symbolId or non-positive targetHeightMm', () => {
    expect(() => buildBuiltinSymbolArtwork('bogus', 10, 'preview')).toThrow(/unknown/i);
    expect(() => buildBuiltinSymbolArtwork('star', 0, 'preview')).toThrow(/positive/i);
    expect(() => buildBuiltinSymbolArtwork('star', -5, 'preview')).toThrow(/positive/i);
    expect(() => buildBuiltinSymbolArtwork('star', Number.NaN, 'preview')).toThrow(/positive/i);
  });

  it('builds valid centered artwork with CCW outers and CW holes for all 14 symbols', () => {
    for (const meta of BUILTIN_SYMBOLS) {
      const art = buildBuiltinSymbolArtwork(meta.id, 10, 'preview');
      expect(art.polygons.length).toBeGreaterThanOrEqual(1);
      expect(art.bounds.height).toBeCloseTo(10, 4);
      expect(art.bounds.center.x).toBeCloseTo(0, 5);
      expect(art.bounds.center.y).toBeCloseTo(0, 5);
      for (const poly of art.polygons) {
        expect(signedArea2D(poly.outer)).toBeGreaterThan(0);
        for (const hole of poly.holes) {
          expect(signedArea2D(hole)).toBeLessThan(0);
        }
      }
    }
  });

  it('creates skull with 2 eye-hole cutouts and crit-d20 with facet cutouts', () => {
    const skull = buildBuiltinSymbolArtwork('skull', 12, 'preview');
    expect(skull.polygons).toHaveLength(1);
    expect(skull.polygons[0]!.holes).toHaveLength(2);

    const d20 = buildBuiltinSymbolArtwork('crit-d20', 12, 'preview');
    expect(d20.polygons).toHaveLength(1);
    expect(d20.polygons[0]!.holes.length).toBeGreaterThanOrEqual(3);
  });

  it('creates classic pip counts 1..6 with matching polygon counts and circular smoothness', () => {
    for (let count = 1; count <= 6; count++) {
      const preview = buildBuiltinSymbolArtwork(`pips-${count}`, 10, 'preview');
      const exp = buildBuiltinSymbolArtwork(`pips-${count}`, 10, 'export');
      expect(preview.polygons).toHaveLength(count);
      expect(exp.polygons).toHaveLength(count);
      expect(exp.polygons[0]!.outer.length).toBeGreaterThan(preview.polygons[0]!.outer.length);
    }
  });

  it('produces higher curve detail in export quality than preview for curved icons', () => {
    const preview = buildBuiltinSymbolArtwork('heart', 10, 'preview');
    const exp = buildBuiltinSymbolArtwork('heart', 10, 'export');
    expect(exp.polygons[0]!.outer.length).toBeGreaterThan(preview.polygons[0]!.outer.length);
  });
});
