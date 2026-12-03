import {
  type DiceProject,
  deserializeProject,
  serializeProject,
} from '../project';
import type { AutoSavePort, FileHandleToken, ProjectFilePort } from './ports';

const DICE_PROJECT_EXT = '.dice.json';

function formatSuggestedFileName(projectName: string): string {
  const sanitized = projectName
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = sanitized.length > 0 ? sanitized : 'dice-project';
  if (base.endsWith(DICE_PROJECT_EXT)) return base;
  if (base.endsWith('.json')) return `${base.slice(0, -5)}${DICE_PROJECT_EXT}`;
  return `${base}${DICE_PROJECT_EXT}`;
}

/** Coordinates project open/save, dirty detection, and auto-save recovery. */
export class ProjectSession {
  private readonly filePort: ProjectFilePort;
  private readonly autoSavePort: AutoSavePort;
  private currentHandle: FileHandleToken | null = null;
  private fileName: string | null = null;
  private lastSavedJson: string | null;

  constructor(
    filePort: ProjectFilePort,
    autoSavePort: AutoSavePort,
    initialProject?: DiceProject,
  ) {
    this.filePort = filePort;
    this.autoSavePort = autoSavePort;
    this.lastSavedJson = initialProject ? serializeProject(initialProject) : null;
  }

  get currentFileName(): string | null {
    return this.fileName;
  }

  get hasFileHandle(): boolean {
    return this.currentHandle !== null;
  }

  /** Compares canonical JSON against the last saved snapshot as single source of truth. */
  isDirty(project: DiceProject): boolean {
    if (this.lastSavedJson === null) return true;
    return serializeProject(project) !== this.lastSavedJson;
  }

  /** Opens and validates a project file; returns `null` if the user cancels. */
  async openProject(): Promise<DiceProject | null> {
    const opened = await this.filePort.open();
    if (opened === null) return null;

    const project = deserializeProject(opened.jsonText);
    this.currentHandle = opened.handle;
    this.fileName = opened.fileName;
    // Store canonical form so reformatting differences do not mark an opened file dirty.
    this.lastSavedJson = serializeProject(project);
    return project;
  }

  /** Validates and saves the project; returns `false` when an in-place picker is cancelled. */
  async saveProject(project: DiceProject, saveAs = false): Promise<boolean> {
    const jsonText = serializeProject(project);
    deserializeProject(jsonText);

    const suggestedName = this.fileName ?? formatSuggestedFileName(project.metadata.name);
    const existingHandle = saveAs ? null : this.currentHandle;
    const savedHandle = await this.filePort.save(
      jsonText,
      suggestedName,
      existingHandle,
    );

    // Download fallbacks yield `null` handles on success, whereas in-place pickers yield `null` only on cancel.
    if (this.filePort.supportsInPlaceSave && savedHandle === null) {
      return false;
    }

    this.currentHandle = savedHandle;
    this.fileName = savedHandle?.fileName ?? suggestedName;
    this.lastSavedJson = jsonText;
    return true;
  }

  /** Persists a validated canonical snapshot to auto-save without clearing dirty state. */
  async autoSave(project: DiceProject): Promise<void> {
    const jsonText = serializeProject(project);
    deserializeProject(jsonText);
    await this.autoSavePort.save(jsonText);
  }

  /** Restores auto-saved work, clearing corrupt or incompatible payloads gracefully. */
  async restoreAutoSave(): Promise<DiceProject | null> {
    const raw = await this.autoSavePort.load();
    if (raw === null) return null;

    try {
      const project = deserializeProject(raw);
      this.currentHandle = null;
      this.fileName = null;
      this.lastSavedJson = null;
      return project;
    } catch {
      await this.autoSavePort.clear();
      return null;
    }
  }

  /** Clears any stored auto-save snapshot. */
  async clearAutoSave(): Promise<void> {
    await this.autoSavePort.clear();
  }
}
