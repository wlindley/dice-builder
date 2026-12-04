import { type ChangeEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { EmbeddedSvgAsset } from '../../project';
import { parseSvgToArtwork, traceRgbaToSvg } from '../../vector';
import { scaleRasterDimensions, stripFileExtension } from '../assetImporters';
import { CheckboxField, SliderField } from './FieldControls';

export interface RasterImportDialogProps {
  readonly open: boolean;
  readonly onImportSvg: (asset: EmbeddedSvgAsset) => void;
  readonly onClose: () => void;
}

interface LoadedRaster {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8ClampedArray;
  readonly originalDataUrl: string;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode selected image file.'));
    img.src = src;
  });
}

async function readScaledRaster(file: File): Promise<LoadedRaster> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const { width, height } = scaleRasterDimensions(img.naturalWidth, img.naturalHeight, 240);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable.');
    ctx.drawImage(img, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    return {
      name: stripFileExtension(file.name, 'traced-image'),
      width,
      height,
      rgba: data,
      originalDataUrl: canvas.toDataURL('image/png'),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function RasterImportDialog({ open, onImportSvg, onClose }: RasterImportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [raster, setRaster] = useState<LoadedRaster | null>(null);
  const [threshold, setThreshold] = useState(128);
  const [invert, setInvert] = useState(false);
  const [simplifyTolerance, setSimplifyTolerance] = useState(1.2);
  const [smoothingPasses, setSmoothingPasses] = useState(1);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setErrorText(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const tracedSvg = useMemo(() => {
    if (!raster) return '';
    return traceRgbaToSvg(raster.rgba, raster.width, raster.height, {
      threshold,
      invert,
      simplifyTolerance,
      smoothingPasses,
    });
  }, [raster, threshold, invert, simplifyTolerance, smoothingPasses]);

  const svgDataUrl = useMemo(
    () => (tracedSvg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(tracedSvg)}` : ''),
    [tracedSvg],
  );

  const handleNativeClose = () => {
    if (dialogRef.current) dialogRef.current.returnValue = '';
    onClose();
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setErrorText(null);
    try {
      setRaster(await readScaledRaster(file));
    } catch (err: unknown) {
      setRaster(null);
      setErrorText(err instanceof Error ? err.message : String(err));
    }
  };

  const handleImport = () => {
    if (!raster || !tracedSvg) return;
    try {
      parseSvgToArtwork(tracedSvg, 10, 'preview');
      onImportSvg({ name: raster.name, sourceXml: tracedSvg });
      onClose();
    } catch (err: unknown) {
      setErrorText(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <dialog ref={dialogRef} className="export-dialog raster-dialog" aria-labelledby={titleId} onClose={handleNativeClose}>
      <h1 id={titleId} className="dialog-title">Trace Raster Image to Vector SVG</h1>

      <div className="field">
        <label className="field-head" htmlFor="raster-file-input">Image File (PNG, JPG, WebP, GIF)</label>
        <input id="raster-file-input" className="input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => void handleFileChange(e)} />
      </div>

      <SliderField id="trace-threshold" label="Threshold" value={threshold} min={10} max={245} step={1} onChange={(v) => { setErrorText(null); setThreshold(v); }} />
      <SliderField id="trace-simplify" label="Simplify" value={simplifyTolerance} min={0.4} max={4.0} step={0.1} onChange={(v) => { setErrorText(null); setSimplifyTolerance(v); }} />
      <SliderField id="trace-smooth" label="Smoothing" value={smoothingPasses} min={0} max={2} step={1} onChange={(v) => { setErrorText(null); setSmoothingPasses(Math.round(v)); }} />
      <CheckboxField id="trace-invert" label="Invert foreground / background" checked={invert} onChange={(v) => { setErrorText(null); setInvert(v); }} />

      {raster && (
        <div className="raster-preview-grid">
          <div className="raster-preview-card">
            <span className="raster-preview-label">Original ({raster.width}×{raster.height})</span>
            <div className="raster-preview-box">
              <img src={raster.originalDataUrl} alt="Original raster preview" />
            </div>
          </div>
          <div className="raster-preview-card">
            <span className="raster-preview-label">Traced Vector SVG</span>
            <div className="raster-preview-box">
              <img src={svgDataUrl} alt="Traced vector SVG preview" />
            </div>
          </div>
        </div>
      )}

      {errorText && <div className="status-box error" role="alert">{errorText}</div>}

      <div className="dialog-actions">
        <form method="dialog">
          <button type="submit" value="cancel" className="btn" autoFocus>Cancel</button>
        </form>
        <button type="button" className="btn btn-primary" disabled={!raster || !tracedSvg} onClick={handleImport}>
          Import Traced SVG
        </button>
      </div>
    </dialog>
  );
}
