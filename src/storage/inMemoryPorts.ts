import type {
  AutoSavePort,
  FileHandleToken,
  OpenedProjectFile,
  ProjectFilePort,
} from './ports';

/** Recorded save operation captured by `InMemoryProjectFilePort`. */
export interface InMemorySavedFile {
  readonly fileName: string;
  readonly jsonText: string;
  readonly reusedHandle: boolean;
}

class InMemoryFileHandleToken implements FileHandleToken {
  readonly fileName: string;

  constructor(fileName: string) {
    this.fileName = fileName;
  }
}

type SaveOutcome = 'ok' | 'cancel' | Error;

/** Hand-written in-memory `ProjectFilePort` fake for deterministic unit tests. */
export class InMemoryProjectFilePort implements ProjectFilePort {
  supportsInPlaceSave: boolean;
  private readonly openQueue: Array<() => Promise<OpenedProjectFile | null>> = [];
  private readonly saveQueue: SaveOutcome[] = [];
  private readonly saveRecords: InMemorySavedFile[] = [];
  private readonly files = new Map<string, string>();

  constructor(supportsInPlaceSave = true) {
    this.supportsInPlaceSave = supportsInPlaceSave;
  }

  get saves(): readonly InMemorySavedFile[] {
    return this.saveRecords;
  }

  readFile(fileName: string): string | undefined {
    return this.files.get(fileName);
  }

  queueOpen(
    fileName: string,
    jsonText: string,
    handle?: FileHandleToken | null,
  ): void {
    this.openQueue.push(async () => {
      this.files.set(fileName, jsonText);
      const resolvedHandle =
        handle !== undefined
          ? handle
          : this.supportsInPlaceSave
            ? new InMemoryFileHandleToken(fileName)
            : null;
      return { handle: resolvedHandle, fileName, jsonText };
    });
  }

  queueOpenCancel(): void {
    this.openQueue.push(async () => null);
  }

  queueOpenError(error: Error): void {
    this.openQueue.push(async () => {
      throw error;
    });
  }

  queueSaveCancel(): void {
    this.saveQueue.push('cancel');
  }

  queueSaveError(error: Error): void {
    this.saveQueue.push(error);
  }

  async open(): Promise<OpenedProjectFile | null> {
    const next = this.openQueue.shift();
    return next ? next() : null;
  }

  async save(
    jsonText: string,
    suggestedName: string,
    existingHandle?: FileHandleToken | null,
  ): Promise<FileHandleToken | null> {
    const outcome = this.saveQueue.shift() ?? 'ok';
    if (outcome === 'cancel') return null;
    if (outcome instanceof Error) throw outcome;

    const canReuse =
      this.supportsInPlaceSave && existingHandle instanceof InMemoryFileHandleToken;
    const fileName = canReuse ? existingHandle.fileName : suggestedName;
    const nextHandle = canReuse
      ? existingHandle
      : this.supportsInPlaceSave
        ? new InMemoryFileHandleToken(fileName)
        : null;

    this.files.set(fileName, jsonText);
    this.saveRecords.push({ fileName, jsonText, reusedHandle: canReuse });
    return nextHandle;
  }
}

/** Hand-written in-memory `AutoSavePort` fake with operation counters. */
export class InMemoryAutoSavePort implements AutoSavePort {
  private storedJson: string | null = null;
  private saves = 0;
  private clears = 0;
  private loads = 0;

  get currentJson(): string | null {
    return this.storedJson;
  }

  get saveCount(): number {
    return this.saves;
  }

  get clearCount(): number {
    return this.clears;
  }

  get loadCount(): number {
    return this.loads;
  }

  /** Seeds raw data (including corrupt strings) without incrementing `saveCount`. */
  seed(rawJson: string | null): void {
    this.storedJson = rawJson;
  }

  async load(): Promise<string | null> {
    this.loads += 1;
    return this.storedJson;
  }

  async save(jsonText: string): Promise<void> {
    this.saves += 1;
    this.storedJson = jsonText;
  }

  async clear(): Promise<void> {
    this.clears += 1;
    this.storedJson = null;
  }
}
