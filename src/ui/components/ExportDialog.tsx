import { useEffect, useId, useRef, useState } from 'react';
import type { ExportFormatId } from '../../export';
import type { DiceProject } from '../../project';
import type { CurveQuality } from '../../vector';
import type { GeometryClient } from '../../worker';
import {
  type ExportOrientation,
  type ExportScope,
  downloadExportFile,
  exportProjectMesh,
} from '../exportRunner';
import { SelectField } from './FieldControls';

export interface ExportDialogProps {
  readonly open: boolean;
  readonly project: DiceProject;
  readonly activeDieId: string;
  readonly geometryClient: GeometryClient;
  readonly onClose: () => void;
}

const FORMAT_OPTIONS = [
  { value: 'stl', label: 'Binary STL (.stl)' },
  { value: 'obj', label: 'Wavefront OBJ (.obj)' },
] as const;

const SCOPE_OPTIONS = [
  { value: 'active-die', label: 'Active Die' },
  { value: 'full-set', label: 'Full Set (.zip)' },
] as const;

const ORIENTATION_OPTIONS = [
  { value: 'print', label: 'Vertex-Down Print Pose' },
  { value: 'canonical', label: 'Canonical' },
] as const;

const QUALITY_OPTIONS = [
  { value: 'export', label: 'Export (High-Res)' },
  { value: 'preview', label: 'Preview (Fast)' },
] as const;

export function ExportDialog(props: ExportDialogProps) {
  const { open, project, activeDieId, geometryClient, onClose } = props;
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [format, setFormat] = useState<ExportFormatId>('stl');
  const [scope, setScope] = useState<ExportScope>('active-die');
  const [orientation, setOrientation] = useState<ExportOrientation>('print');
  const [quality, setQuality] = useState<CurveQuality>('export');
  const [isExporting, setIsExporting] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setErrorText(null);
      setStatusText(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleNativeClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    onClose();
  };

  const handleExport = async () => {
    setIsExporting(true);
    setErrorText(null);
    setStatusText('Building manifold mesh…');
    try {
      const file = await exportProjectMesh({
        project,
        activeDieId,
        format,
        scope,
        orientation,
        quality,
        geometryClient,
        onProgress: (done, total, label) => {
          setStatusText(`Built ${done}/${total}: ${label}`);
        },
      });
      downloadExportFile(file);
      setStatusText(`Downloaded ${file.fileName} (${(file.bytes.byteLength / 1024).toFixed(1)} KB)`);
    } catch (err: unknown) {
      setStatusText(null);
      setErrorText(err instanceof Error ? err.message : String(err));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="export-dialog"
      aria-labelledby={titleId}
      onClose={handleNativeClose}
    >
      <h1 id={titleId} className="dialog-title">Export 3D Mesh</h1>

      <SelectField id="export-format" label="Format" value={format} options={FORMAT_OPTIONS} onChange={(v) => setFormat(v as ExportFormatId)} />
      <SelectField id="export-scope" label="Scope" value={scope} options={SCOPE_OPTIONS} onChange={(v) => setScope(v as ExportScope)} />
      <SelectField id="export-orient" label="Orientation" value={orientation} options={ORIENTATION_OPTIONS} onChange={(v) => setOrientation(v as ExportOrientation)} />
      <SelectField id="export-quality" label="Mesh Quality" value={quality} options={QUALITY_OPTIONS} onChange={(v) => setQuality(v as CurveQuality)} />

      {statusText && <div className="status-box ok" role="status">{statusText}</div>}
      {errorText && <div className="status-box error" role="alert">{errorText}</div>}

      <div className="dialog-actions">
        <form method="dialog">
          <button type="submit" value="cancel" className="btn" autoFocus disabled={isExporting}>
            Cancel
          </button>
        </form>
        <button
          type="button"
          className="btn btn-primary"
          disabled={isExporting}
          onClick={handleExport}
        >
          {isExporting ? 'Exporting…' : 'Download 3D File'}
        </button>
      </div>
    </dialog>
  );
}
