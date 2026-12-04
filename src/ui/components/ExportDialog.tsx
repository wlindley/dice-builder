import { useEffect, useId, useRef, useState } from 'react';
import type { ExportFormatId } from '../../export';
import type { DiceProject } from '../../project';
import type { CurveQuality } from '../../vector';
import type { GeometryClient } from '../../worker';
import {
  type ExportContentMode,
  type ExportOrientation,
  type ExportScope,
  downloadExportFile,
  exportProjectMesh,
} from '../exportRunner';
import { resolveActiveDieFinSupportDefault } from '../blankClearance';
import { CheckboxField, SelectField, SliderField } from './FieldControls';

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
  { value: 'active', label: 'Active Die' },
  { value: 'set-zip', label: 'Full Set (.zip)' },
  { value: 'build-plate', label: 'Combined Build Plate' },
] as const;

const MODE_OPTIONS_SINGLE = [
  { value: 'master', label: 'Master (Engraved)' },
  { value: 'blank', label: 'Insert Blank' },
] as const;

const MODE_OPTIONS_SET = [
  ...MODE_OPTIONS_SINGLE,
  { value: 'both', label: 'Masters + Blanks' },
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
  const [scope, setScope] = useState<ExportScope>('active');
  const [mode, setMode] = useState<ExportContentMode>('master');
  const [orientation, setOrientation] = useState<ExportOrientation>('print');
  const [includeFinSupports, setIncludeFinSupports] = useState(false);
  const [plateGapMm, setPlateGapMm] = useState(4);
  const [quality, setQuality] = useState<CurveQuality>('export');
  const [isExporting, setIsExporting] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const finsEnabled = resolveActiveDieFinSupportDefault(project, activeDieId);
      setIncludeFinSupports(finsEnabled);
      if (finsEnabled) setOrientation('print');
      setErrorText(null);
      setStatusText(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, project, activeDieId]);

  const handleScopeChange = (next: ExportScope) => {
    setScope(next);
    if (next === 'active' && mode === 'both') setMode('master');
    if (next === 'build-plate') setOrientation('print');
  };

  const handleToggleFins = (checked: boolean) => {
    setIncludeFinSupports(checked);
    if (checked) setOrientation('print');
  };

  const handleNativeClose = () => {
    if (dialogRef.current) dialogRef.current.returnValue = '';
    onClose();
  };

  const handleExport = async () => {
    setIsExporting(true);
    setErrorText(null);
    setStatusText('Building manifold mesh…');
    try {
      const file = await exportProjectMesh({
        project, activeDieId, format, scope, mode,
        orientation: includeFinSupports ? 'print' : orientation,
        quality, includeFinSupports,
        plateGapMm: scope === 'build-plate' ? plateGapMm : undefined,
        geometryClient,
        onProgress: (done, total, label) => setStatusText(`Built ${done}/${total}: ${label}`),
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
    <dialog ref={dialogRef} className="export-dialog" aria-labelledby={titleId} onClose={handleNativeClose}>
      <h1 id={titleId} className="dialog-title">Export 3D Mesh</h1>
      <SelectField id="export-format" label="Format" value={format} options={FORMAT_OPTIONS} onChange={(v) => setFormat(v as ExportFormatId)} />
      <SelectField id="export-scope" label="Scope" value={scope} options={SCOPE_OPTIONS} onChange={(v) => handleScopeChange(v as ExportScope)} />
      <SelectField id="export-mode" label="Content" value={mode} options={scope === 'active' ? MODE_OPTIONS_SINGLE : MODE_OPTIONS_SET} onChange={(v) => setMode(v as ExportContentMode)} />
      <SelectField
        id="export-orient"
        label="Orientation"
        value={includeFinSupports ? 'print' : orientation}
        options={ORIENTATION_OPTIONS}
        onChange={(v) => {
          const next = v as ExportOrientation;
          setOrientation(next);
          if (next !== 'print') setIncludeFinSupports(false);
        }}
      />
      <CheckboxField id="export-fins" label="Include Bumper / Fin Supports (forces print pose)" checked={includeFinSupports} onChange={handleToggleFins} />
      {scope === 'build-plate' && (
        <SliderField id="export-gap" label="Plate Gap" unit="mm" value={plateGapMm} min={0} max={20} step={0.5} onChange={setPlateGapMm} />
      )}
      <SelectField id="export-quality" label="Mesh Quality" value={quality} options={QUALITY_OPTIONS} onChange={(v) => setQuality(v as CurveQuality)} />

      {statusText && <div className="status-box ok" role="status">{statusText}</div>}
      {errorText && <div className="status-box error" role="alert">{errorText}</div>}

      <div className="dialog-actions">
        <form method="dialog">
          <button type="submit" value="cancel" className="btn" autoFocus disabled={isExporting}>Cancel</button>
        </form>
        <button type="button" className="btn btn-primary" disabled={isExporting} onClick={handleExport}>
          {isExporting ? 'Exporting…' : 'Download 3D File'}
        </button>
      </div>
    </dialog>
  );
}
