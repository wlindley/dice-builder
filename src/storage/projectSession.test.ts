import { describe, expect, it } from 'vitest';
import {
  createSingleDieProject,
  deserializeProject,
  serializeProject,
  updateProjectDefaults,
} from '../project';
import { InMemoryAutoSavePort, InMemoryProjectFilePort, ProjectSession } from './index';

describe('ProjectSession', () => {
  it('starts with no file handle, no file name, and tracks baseline cleanliness', () => {
    const filePort = new InMemoryProjectFilePort();
    const autoSavePort = new InMemoryAutoSavePort();
    const baseline = createSingleDieProject('d6-cube', 'Baseline');

    const emptySession = new ProjectSession(filePort, autoSavePort);
    expect(emptySession.currentFileName).toBeNull();
    expect(emptySession.hasFileHandle).toBe(false);
    expect(emptySession.isDirty(baseline)).toBe(true);

    const seededSession = new ProjectSession(filePort, autoSavePort, baseline);
    expect(seededSession.isDirty(baseline)).toBe(false);
  });

  it('opens a project, marks clean, detects edits, saves in-place, and clears dirty state', async () => {
    const filePort = new InMemoryProjectFilePort(true);
    const session = new ProjectSession(filePort, new InMemoryAutoSavePort());
    const initial = createSingleDieProject('d6-cube', 'My Set');
    filePort.queueOpen('my-set.dice.json', serializeProject(initial));

    const opened = await session.openProject();
    expect(opened).not.toBeNull();
    expect(session.currentFileName).toBe('my-set.dice.json');
    expect(session.hasFileHandle).toBe(true);
    expect(session.isDirty(opened!)).toBe(false);

    const modified = updateProjectDefaults(opened!, { engravingDepthMm: 1.1 });
    expect(session.isDirty(modified)).toBe(true);

    expect(await session.saveProject(modified)).toBe(true);
    expect(session.isDirty(modified)).toBe(false);
    expect(filePort.saves).toHaveLength(1);
    expect(filePort.saves[0]?.reusedHandle).toBe(true);
    expect(filePort.saves[0]?.fileName).toBe('my-set.dice.json');
    expect(deserializeProject(filePort.saves[0]!.jsonText)).toEqual(modified);
  });

  it('treats non-canonical key order in opened files as clean once parsed', async () => {
    const filePort = new InMemoryProjectFilePort(true);
    const session = new ProjectSession(filePort, new InMemoryAutoSavePort());
    const p = createSingleDieProject('d6-cube', 'Unsorted');
    const unsorted = JSON.stringify({
      dice: p.dice,
      defaults: p.defaults,
      assets: p.assets,
      metadata: p.metadata,
      schemaVersion: p.schemaVersion,
    });
    filePort.queueOpen('unsorted.dice.json', unsorted);
    const opened = await session.openProject();
    expect(session.isDirty(opened!)).toBe(false);
  });

  it('supports saveAs by ignoring the existing handle', async () => {
    const filePort = new InMemoryProjectFilePort(true);
    const session = new ProjectSession(filePort, new InMemoryAutoSavePort());
    const project = createSingleDieProject('d20-icosa', 'Arena D20');
    filePort.queueOpen('original.dice.json', serializeProject(project));
    const opened = await session.openProject();

    const edited = updateProjectDefaults(opened!, { fontScale: 0.72 });
    expect(await session.saveProject(edited, true)).toBe(true);
    expect(filePort.saves[0]?.reusedHandle).toBe(false);
    expect(session.isDirty(edited)).toBe(false);
    expect(session.hasFileHandle).toBe(true);
  });

  it('preserves session state when open or save is cancelled', async () => {
    const filePort = new InMemoryProjectFilePort(true);
    const session = new ProjectSession(filePort, new InMemoryAutoSavePort());

    filePort.queueOpenCancel();
    expect(await session.openProject()).toBeNull();
    expect(session.currentFileName).toBeNull();

    const project = createSingleDieProject('d6-cube', 'Keep State');
    filePort.queueOpen('keep.dice.json', serializeProject(project));
    const opened = await session.openProject();
    const edited = updateProjectDefaults(opened!, { engravingDepthMm: 1.2 });

    filePort.queueSaveCancel();
    expect(await session.saveProject(edited, true)).toBe(false);
    expect(session.currentFileName).toBe('keep.dice.json');
    expect(session.hasFileHandle).toBe(true);
    expect(session.isDirty(edited)).toBe(true);
  });

  it('handles download fallback browsers without file handles', async () => {
    const filePort = new InMemoryProjectFilePort(false);
    const session = new ProjectSession(filePort, new InMemoryAutoSavePort());
    const project = createSingleDieProject('d12-dodeca', 'My D12 Set!');

    expect(await session.saveProject(project)).toBe(true);
    expect(session.hasFileHandle).toBe(false);
    expect(session.currentFileName).toBe('My-D12-Set.dice.json');
    expect(session.isDirty(project)).toBe(false);
    expect(filePort.saves[0]?.reusedHandle).toBe(false);
  });

  it('rejects invalid opened project files without corrupting session state', async () => {
    const filePort = new InMemoryProjectFilePort(true);
    const valid = createSingleDieProject('d6-cube', 'Valid');
    const session = new ProjectSession(filePort, new InMemoryAutoSavePort(), valid);

    filePort.queueOpen('broken.dice.json', '{not valid json');
    await expect(session.openProject()).rejects.toThrow(/Invalid JSON/);
    expect(session.currentFileName).toBeNull();
    expect(session.isDirty(valid)).toBe(false);
  });

  it('auto-saves without clearing dirty state, restores, and clears auto-save', async () => {
    const filePort = new InMemoryProjectFilePort(true);
    const autoSavePort = new InMemoryAutoSavePort();
    const session = new ProjectSession(filePort, autoSavePort);

    expect(await session.restoreAutoSave()).toBeNull();
    const project = createSingleDieProject('d8-octa', 'Recovered Set');
    await session.autoSave(project);
    expect(autoSavePort.saveCount).toBe(1);
    expect(session.isDirty(project)).toBe(true);
    expect(await session.restoreAutoSave()).toEqual(project);
    await session.clearAutoSave();
    expect(autoSavePort.clearCount).toBe(1);
    expect(await session.restoreAutoSave()).toBeNull();
  });

  it('recovers from corrupt auto-save payloads and resets handle on restore', async () => {
    const filePort = new InMemoryProjectFilePort(true);
    const autoSavePort = new InMemoryAutoSavePort();
    const session = new ProjectSession(filePort, autoSavePort);
    autoSavePort.seed('{"schemaVersion": 999}');
    expect(await session.restoreAutoSave()).toBeNull();
    expect(autoSavePort.clearCount).toBe(1);
    expect(autoSavePort.currentJson).toBeNull();
    autoSavePort.seed('truncated-json{');
    expect(await session.restoreAutoSave()).toBeNull();
    expect(autoSavePort.clearCount).toBe(2);
    expect(autoSavePort.loadCount).toBe(2);
    const p = createSingleDieProject('d4-tetra', '!!!');
    await session.saveProject(p);
    expect(session.currentFileName).toBe('dice-project.dice.json');
    expect(filePort.readFile('dice-project.dice.json')).toBe(serializeProject(p));
    const recovered = createSingleDieProject('d6-cube', 'Recovered');
    await session.autoSave(recovered);
    expect(await session.restoreAutoSave()).toEqual(recovered);
    expect(session.currentFileName).toBeNull();
    expect(session.hasFileHandle).toBe(false);
    expect(session.isDirty(recovered)).toBe(true);
  });

  it('propagates I/O errors and rejects invalid projects before persisting', async () => {
    const filePort = new InMemoryProjectFilePort(true);
    const autoSavePort = new InMemoryAutoSavePort();
    const session = new ProjectSession(filePort, autoSavePort);
    filePort.queueOpenError(new Error('Permission denied'));
    await expect(session.openProject()).rejects.toThrow('Permission denied');
    const valid = createSingleDieProject('d6-cube', 'Valid');
    filePort.queueSaveError(new Error('Disk full'));
    await expect(session.saveProject(valid)).rejects.toThrow('Disk full');
    const invalid = { ...valid, schemaVersion: 99 as 1 };
    await expect(session.saveProject(invalid)).rejects.toThrow(/schemaVersion/);
    await expect(session.autoSave(invalid)).rejects.toThrow(/schemaVersion/);
    expect(autoSavePort.saveCount).toBe(0);
  });
});
