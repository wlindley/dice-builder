import { describe, expect, it } from 'vitest';
import {
  createSingleDieProject,
  deserializeProject,
  resolveDieConfig,
  serializeProject,
  updateDie,
  updateProjectDefaults,
} from './index';

function buildLegacyProjectJson(): string {
  const raw = JSON.parse(serializeProject(createSingleDieProject('d20-icosa'))) as Record<string, unknown>;
  const defaults = raw['defaults'] as Record<string, unknown>;
  delete defaults['blankFitMode'];
  delete defaults['blankClearanceMm'];
  defaults['blankWallThicknessMm'] = 1.25;
  const fins = defaults['finSupports'] as Record<string, unknown>;
  delete fins['bottomTipSupport'];
  delete fins['tipContactDiameterMm'];
  delete fins['tipBaseDiameterMm'];
  delete fins['baseRaftEnabled'];
  delete fins['baseRaftThicknessMm'];
  delete fins['baseRaftMarginMm'];
  return JSON.stringify(raw);
}

describe('serialize & deserialize backwards compatibility and new fields', () => {
  it('deserializes legacy project JSON omitting blankFitMode and new finSupports fields', () => {
    const legacy = deserializeProject(buildLegacyProjectJson());
    expect(legacy.defaults.blankFitMode).toBe('custom');
    expect(legacy.defaults.blankClearanceMm).toBe(0.2);
    expect(legacy.defaults.blankWallThicknessMm).toBe(1.25);
    expect(legacy.defaults.finSupports).toEqual({
      enabled: false,
      finDepthMm: 2.0,
      finThicknessMm: 0.45,
      tipClearanceMm: 0.5,
      bottomTipSupport: 'tapered-pin',
      tipContactDiameterMm: 0.45,
      tipBaseDiameterMm: 1.6,
      baseRaftEnabled: false,
      baseRaftThicknessMm: 0.5,
      baseRaftMarginMm: 1.2,
    });
    expect(resolveDieConfig(legacy, 'd20-icosa').effectiveBlankWallThicknessMm).toBe(1.25);
  });

  it('round-trips new blankFitMode, finSupports pin/raft defaults, and die-level overrides', () => {
    let project = updateProjectDefaults(createSingleDieProject('d20-icosa'), {
      blankFitMode: 'snug',
      blankClearanceMm: 0.3,
      finSupports: {
        enabled: true,
        finDepthMm: 2.2,
        finThicknessMm: 0.5,
        tipClearanceMm: 0.4,
        bottomTipSupport: 'none',
        tipContactDiameterMm: 0.6,
        tipBaseDiameterMm: 1.8,
        baseRaftEnabled: true,
        baseRaftThicknessMm: 0.7,
        baseRaftMarginMm: 1.5,
      },
    });
    project = updateDie(project, 'd20-icosa', {
      styleOverrides: {
        finSupports: {
          bottomTipSupport: 'tapered-pin',
          baseRaftEnabled: false,
          baseRaftThicknessMm: 0.4,
          baseRaftMarginMm: 0.8,
        },
      },
    });
    const roundTripped = deserializeProject(serializeProject(project));
    expect(roundTripped).toEqual(project);
  });

  it('rejects invalid blankFitMode, blankClearanceMm, and new finSupports fields', () => {
    const mutateDefaults = (fn: (d: Record<string, unknown>) => void) => {
      const raw = JSON.parse(serializeProject(createSingleDieProject('d6-cube'))) as Record<string, unknown>;
      fn(raw['defaults'] as Record<string, unknown>);
      return JSON.stringify(raw);
    };
    expect(() => deserializeProject(mutateDefaults((d) => { d['blankFitMode'] = 'invalid'; }))).toThrow(/blankFitMode/);
    expect(() => deserializeProject(mutateDefaults((d) => { d['blankClearanceMm'] = -0.1; }))).toThrow(/blankClearanceMm/);
    expect(() => deserializeProject(mutateDefaults((d) => {
      (d['finSupports'] as Record<string, unknown>)['bottomTipSupport'] = 'cone';
    }))).toThrow(/bottomTipSupport/);
    expect(() => deserializeProject(mutateDefaults((d) => {
      (d['finSupports'] as Record<string, unknown>)['tipContactDiameterMm'] = 0;
    }))).toThrow(/tipContactDiameterMm/);
    expect(() => deserializeProject(mutateDefaults((d) => {
      (d['finSupports'] as Record<string, unknown>)['baseRaftThicknessMm'] = -1;
    }))).toThrow(/baseRaftThicknessMm/);
  });
});
