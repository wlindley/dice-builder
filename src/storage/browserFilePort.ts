import type { FileHandleToken, OpenedProjectFile, ProjectFilePort } from './ports';

interface NativeWritableStream {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

interface NativeFileHandle {
  readonly name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<NativeWritableStream>;
}

interface PickerAcceptType {
  readonly description: string;
  readonly accept: Readonly<Record<string, readonly string[]>>;
}

interface FilePickerWindow {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: readonly PickerAcceptType[];
  }) => Promise<NativeFileHandle[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: readonly PickerAcceptType[];
  }) => Promise<NativeFileHandle>;
}

const DICE_FILE_TYPES: readonly PickerAcceptType[] = [
  { description: 'Dice Builder Project', accept: { 'application/json': ['.dice.json', '.json'] } },
];

class BrowserFileHandleToken implements FileHandleToken {
  constructor(readonly nativeHandle: NativeFileHandle) {}
  get fileName(): string {
    return this.nativeHandle.name;
  }
}

function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError';
}

function getPickerWindow(): FilePickerWindow | null {
  return typeof window === 'undefined' ? null : (window as unknown as FilePickerWindow);
}

async function openViaPicker(
  picker: NonNullable<FilePickerWindow['showOpenFilePicker']>,
): Promise<OpenedProjectFile | null> {
  try {
    const [handle] = await picker({ multiple: false, types: DICE_FILE_TYPES });
    if (!handle) return null;
    const file = await handle.getFile();
    return {
      handle: new BrowserFileHandleToken(handle),
      fileName: file.name,
      jsonText: await file.text(),
    };
  } catch (error) {
    if (isAbortError(error)) return null;
    throw error;
  }
}

function openViaFileInput(): Promise<OpenedProjectFile | null> {
  if (typeof document === 'undefined') {
    throw new Error('Browser document is required to open a project file.');
  }
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,.dice.json';
    input.style.display = 'none';

    const onCancel = (): void => {
      input.remove();
      resolve(null);
    };
    const onChange = (): void => {
      const file = input.files?.[0];
      input.remove();
      if (!file) {
        resolve(null);
        return;
      }
      file.text().then(
        (jsonText) => resolve({ handle: null, fileName: file.name, jsonText }),
        reject,
      );
    };

    input.addEventListener('cancel', onCancel, { once: true });
    input.addEventListener('change', onChange, { once: true });
    document.body.appendChild(input);
    input.click();
  });
}

async function saveViaPicker(
  picker: NonNullable<FilePickerWindow['showSaveFilePicker']>,
  jsonText: string,
  suggestedName: string,
  existingHandle?: FileHandleToken | null,
): Promise<FileHandleToken | null> {
  try {
    const handle =
      existingHandle instanceof BrowserFileHandleToken
        ? existingHandle.nativeHandle
        : await picker({ suggestedName, types: DICE_FILE_TYPES });
    const writable = await handle.createWritable();
    await writable.write(jsonText);
    await writable.close();
    return new BrowserFileHandleToken(handle);
  } catch (error) {
    if (isAbortError(error)) return null;
    throw error;
  }
}

function saveViaDownload(jsonText: string, suggestedName: string): null {
  if (typeof document === 'undefined') {
    throw new Error('Browser document is required to download a project file.');
  }
  const url = URL.createObjectURL(new Blob([jsonText], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = suggestedName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Defer revocation so Safari/Firefox finish initiating the download stream.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return null;
}

/** Browser `ProjectFilePort` using File System Access API with `<input>` / `<a download>` fallback. */
export class BrowserProjectFilePort implements ProjectFilePort {
  get supportsInPlaceSave(): boolean {
    const win = getPickerWindow();
    return (
      win !== null &&
      typeof win.showOpenFilePicker === 'function' &&
      typeof win.showSaveFilePicker === 'function'
    );
  }

  async open(): Promise<OpenedProjectFile | null> {
    const win = getPickerWindow();
    if (win?.showOpenFilePicker && win.showSaveFilePicker) {
      return openViaPicker(win.showOpenFilePicker.bind(win));
    }
    return openViaFileInput();
  }

  async save(
    jsonText: string,
    suggestedName: string,
    existingHandle?: FileHandleToken | null,
  ): Promise<FileHandleToken | null> {
    const win = getPickerWindow();
    if (win?.showOpenFilePicker && win.showSaveFilePicker) {
      return saveViaPicker(win.showSaveFilePicker.bind(win), jsonText, suggestedName, existingHandle);
    }
    return saveViaDownload(jsonText, suggestedName);
  }
}
