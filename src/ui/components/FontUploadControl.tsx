import { type ChangeEvent, useRef, useState } from 'react';
import type { EmbeddedFontAsset } from '../../project';
import { importFontBuffer } from '../assetImporters';

export interface FontUploadControlProps {
  readonly onUploadFont: (asset: EmbeddedFontAsset) => void;
}

export function FontUploadControl({ onUploadFont }: FontUploadControlProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBusy(true);
    setErrorText(null);
    try {
      const buffer = await file.arrayBuffer();
      const asset = await importFontBuffer(file.name, buffer);
      onUploadFont(asset);
    } catch (err: unknown) {
      setErrorText(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="field">
      <input
        ref={inputRef}
        type="file"
        accept=".ttf,.otf,.woff"
        hidden
        onChange={(e) => void handleFileChange(e)}
      />
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? 'Loading Font…' : 'Upload Font (.ttf/.otf/.woff)'}
      </button>
      {errorText && (
        <div className="status-box error" role="alert">
          {errorText}
        </div>
      )}
    </div>
  );
}
