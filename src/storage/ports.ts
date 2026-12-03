/** Opaque token representing an underlying browser file handle for in-place saves. */
export interface FileHandleToken {
  readonly fileName: string;
}

/** Result returned when a user opens a serialized project file. */
export interface OpenedProjectFile {
  readonly handle: FileHandleToken | null;
  readonly fileName: string;
  readonly jsonText: string;
}

/** Persistence boundary for opening and saving serialized project files. */
export interface ProjectFilePort {
  readonly supportsInPlaceSave: boolean;
  open(): Promise<OpenedProjectFile | null>;
  save(
    jsonText: string,
    suggestedName: string,
    existingHandle?: FileHandleToken | null,
  ): Promise<FileHandleToken | null>;
}

/** Persistence boundary for durable crash-recovery auto-save storage. */
export interface AutoSavePort {
  load(): Promise<string | null>;
  save(jsonText: string): Promise<void>;
  clear(): Promise<void>;
}
