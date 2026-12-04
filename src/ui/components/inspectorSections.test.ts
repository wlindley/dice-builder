import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createStandardSetProject, updateDie, updateProjectDefaults } from '../../project';
import { defaultShapeRegistry } from '../../shapes';
import { BlankControls } from './BlankControls';
import { CollapsibleSection } from './CollapsibleSection';
import { DieInspector } from './DieInspector';
import { FaceInspector } from './FaceInspector';
import { FinSupportControls } from './PrintPrepControls';
import { SetInspector } from './SetInspector';

const noop = () => {};

describe('CollapsibleSection & Inspector UI', () => {
  it('renders native details/summary with optional open state and badge', () => {
    const openHtml = renderToStaticMarkup(
      createElement(CollapsibleSection, { title: 'Typography', defaultOpen: true, badge: 'On', children: 'Body' }),
    );
    expect(openHtml).toContain('<details class="inspector-section" open="">');
    expect(openHtml).toContain('<summary class="inspector-section-summary">');
    expect(openHtml).toContain('inspector-section-badge">On</span>');

    const closedHtml = renderToStaticMarkup(
      createElement(CollapsibleSection, { title: 'Blanks', children: 'Body' }),
    );
    expect(closedHtml).toContain('<details class="inspector-section">');
    expect(closedHtml).not.toContain('inspector-section-badge');
  });

  it('renders BlankControls for snug mode, custom mode, and preview buttons', () => {
    const base = createStandardSetProject();
    const snugHtml = renderToStaticMarkup(
      createElement(BlankControls, {
        defaults: base.defaults,
        maxEngravingDepthMm: 0.7,
        previewMode: 'master',
        onUpdateDefaults: noop,
        onSetPreviewMode: noop,
      }),
    );
    expect(snugHtml).toContain('Clearance Past Numbers');
    expect(snugHtml).toContain('Effective wall: 0.90 mm (+0.20 mm past 0.70 mm numbers)');
    expect(snugHtml).not.toContain('Blank Wall Thickness');
    expect(snugHtml).toContain('>X-Ray<');
    expect(snugHtml).toContain('>Insert Blank<');
    expect(snugHtml).not.toContain('>Back to Master<');

    const customDefaults = updateProjectDefaults(base, {
      blankFitMode: 'custom',
      blankWallThicknessMm: 0.9,
    }).defaults;
    const customHtml = renderToStaticMarkup(
      createElement(BlankControls, {
        defaults: customDefaults,
        maxEngravingDepthMm: 0.7,
        previewMode: 'xray',
        onUpdateDefaults: noop,
        onSetPreviewMode: noop,
      }),
    );
    expect(customHtml).toContain('Blank Wall Thickness');
    expect(customHtml).toContain('Clearance past numbers: +0.20 mm');
    expect(customHtml).toContain('>Switch to Snug Fit<');
    expect(customHtml).toContain('>Back to Master<');
  });

  it('renders PrintPrepControls conditional tip and raft controls and die overrides', () => {
    const baseFin = createStandardSetProject().defaults.finSupports;
    const disabledHtml = renderToStaticMarkup(
      createElement(FinSupportControls, {
        idPrefix: 'set',
        finSupports: { ...baseFin, enabled: false },
        coalescePrefix: 'set',
        onUpdate: noop,
      }),
    );
    expect(disabledHtml).toContain('Enable Print Supports');
    expect(disabledHtml).not.toContain('Bottom Tip Support');

    const taperedHtml = renderToStaticMarkup(
      createElement(FinSupportControls, {
        idPrefix: 'set',
        finSupports: { ...baseFin, enabled: true, bottomTipSupport: 'tapered-pin', baseRaftEnabled: false },
        coalescePrefix: 'set',
        onUpdate: noop,
      }),
    );
    expect(taperedHtml).toContain('Bottom Tip Support');
    expect(taperedHtml).toContain('Tip Contact Ø');
    expect(taperedHtml).toContain('Tip Base Ø');
    expect(taperedHtml).toContain('Base Raft Pad');
    expect(taperedHtml).not.toContain('Raft Thickness');

    const raftOnlyHtml = renderToStaticMarkup(
      createElement(FinSupportControls, {
        idPrefix: 'die',
        finSupports: { ...baseFin, enabled: true, bottomTipSupport: 'none', baseRaftEnabled: true },
        coalescePrefix: 'die:d20',
        overrides: { bottomTipSupport: 'none' },
        onUpdate: noop,
      }),
    );
    expect(raftOnlyHtml).not.toContain('Tip Contact Ø');
    expect(raftOnlyHtml).toContain('Raft Thickness');
    expect(raftOnlyHtml).toContain('Raft Margin');
    expect(raftOnlyHtml).toContain('Override');
    expect(raftOnlyHtml).toContain('>Reset<');
  });

  it('renders 6 collapsible sections in SetInspector with separate Blanks and Print Prep', () => {
    const project = updateProjectDefaults(createStandardSetProject(), {
      finSupports: { enabled: true },
    });
    const html = renderToStaticMarkup(
      createElement(SetInspector, {
        defaults: project.defaults,
        embeddedFonts: project.assets.fonts,
        maxEngravingDepthMm: 0.7,
        onUpdateDefaults: noop,
        onUploadFont: noop,
      }),
    );
    expect(html.match(/<details class="inspector-section"/g)).toHaveLength(6);
    expect(html).toContain('Typography &amp; Engraving');
    expect(html).toContain('6 / 9 Indicator');
    expect(html).toContain('Edges &amp; Point Cutting');
    expect(html).toContain('Insert Blanks');
    expect(html).toContain('Snug · +0.20 mm');
    expect(html).toContain('Print Prep (Supports &amp; Raft)');
    expect(html).toContain('inspector-section-badge">On</span>');
    expect(html).toContain('Printability Thresholds');
  });

  it('renders 4 collapsible sections in DieInspector and 2 in FaceInspector', () => {
    const base = createStandardSetProject();
    const project = updateDie(base, 'd20-icosa', {
      styleOverrides: { finSupports: { enabled: true } },
    });
    const die = project.dice.find((d) => d.id === 'd20-icosa')!;

    const dieHtml = renderToStaticMarkup(
      createElement(DieInspector, { project, die, onUpdateDie: noop }),
    );
    expect(dieHtml.match(/<details class="inspector-section"/g)).toHaveLength(4);
    const expectedGeomTitle = `${defaultShapeRegistry.byId('d20-icosa').displayName} Geometry`;
    expect(dieHtml).toContain(expectedGeomTitle);
    expect(dieHtml).toContain('Typography &amp; Placement');
    expect(dieHtml).toContain('Edges &amp; Point Cutting');
    expect(dieHtml).toContain('Print Prep (Supports &amp; Raft)');

    const faceEmptyHtml = renderToStaticMarkup(
      createElement(FaceInspector, { project, die, faceIndex: null, onUpdateFace: noop, onClearFace: noop, onAddSvgForFace: noop }),
    );
    expect(faceEmptyHtml).toContain('empty-hint');

    const faceHtml = renderToStaticMarkup(
      createElement(FaceInspector, { project, die, faceIndex: 0, onUpdateFace: noop, onClearFace: noop, onAddSvgForFace: noop }),
    );
    expect(faceHtml.match(/<details class="inspector-section"/g)).toHaveLength(2);
    expect(faceHtml).toContain('Face Content');
    expect(faceHtml).toContain('Placement &amp; Depth Overrides');
  });
});
