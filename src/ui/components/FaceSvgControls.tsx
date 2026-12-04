import { type ChangeEvent, useRef, useState } from 'react';
import type { EmbeddedSvgAsset } from '../../project';
import { validateSvgUpload } from '../assetImporters';
import { FieldHeader } from './FieldControls';
import { RasterImportDialog } from './RasterImportDialog';

export interface FaceSvgControlsProps {
  readonly svgs: Readonly<Record<string, EmbeddedSvgAsset>>;
  readonly selectedAssetId: string | null;
  readonly onSelectAsset: (assetId: string) => void;
  readonly onImportSvg: (asset: EmbeddedSvgAsset) => void;
}

export function FaceSvgControls(props: FaceSvgControlsProps) {
  const { svgs, selectedAssetId, onSelectAsset, onImportSvg } = props;
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [rasterOpen, setRasterOpen] = useState(false);
  const [svgError, setSvgError] = useState<string | null>(null);

  const entries = Object.entries(svgs).sort(([, a], [, b]) => a.name.localeCompare(b.name));

  const handleSvgFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setSvgError(null);
    try {
      const xml = await file.text();
      onImportSvg(validateSvgUpload(file.name, xml));
    } catch (err: unknown) {
      setSvgError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="field">
      <FieldHeader label="SVG Artwork" htmlFor="face-svg-asset" />
      <select
        id="face-svg-asset"
        className="select"
        value={selectedAssetId ?? ''}
        disabled={entries.length === 0}
        onChange={(e) => {
          if (e.target.value) onSelectAsset(e.target.value);
        }}
      >
        {entries.length === 0 && <option value="">No SVG assets in project</option>}
        {entries.map(([assetId, asset]) => (
          <option key={assetId} value={assetId}>
            {asset.name}
          </option>
        ))}
      </select>

      <input ref={fileRef} type="file" accept=".svg,image/svg+xml" hidden onChange={(e) => void handleSvgFile(e)} />
      <div className="inline-actions">
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
          Upload .svg
        </button>
        <button type="button" className="btn" onClick={() => setRasterOpen(true)}>
          Trace Image (PNG/JPG)…
        </button>
      </div>

      {svgError && <div className="status-box error" role="alert">{svgError}</div>}

      <RasterImportDialog
        open={rasterOpen}
        onImportSvg={(asset) => {
          setSvgError(null);
          onImportSvg(asset);
        }}
        onClose={() => setRasterOpen(false)}
      />
    </div>
  );
}
