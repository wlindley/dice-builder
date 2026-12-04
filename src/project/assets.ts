import type { DiceProject, DieConfig, EmbeddedFontAsset, EmbeddedSvgAsset } from './types';

const BASE64_CHUNK_SIZE = 0x8000;

export interface AddAssetResult {
  readonly project: DiceProject;
  readonly assetId: string;
}

function ensureUniqueId(baseId: string, existingIds: readonly string[]): string {
  const used = new Set(existingIds);
  if (!used.has(baseId)) return baseId;
  let suffix = 2;
  while (used.has(`${baseId}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseId}-${suffix}`;
}

function assertNonEmpty(value: string, fieldName: string): string {
  if (value.trim().length === 0) {
    throw new Error(`${fieldName} must be a non-empty string`);
  }
  return value;
}

function resolvePreferredOrSlugId(
  prefix: 'font' | 'svg',
  name: string,
  existingIds: readonly string[],
  preferredId?: string,
): string {
  if (preferredId !== undefined) {
    const trimmed = assertNonEmpty(preferredId, 'preferredId').trim();
    return ensureUniqueId(trimmed, existingIds);
  }
  return createAssetId(prefix, name, existingIds);
}

function stripSvgAssetRefsFromDie(die: DieConfig, assetId: string): DieConfig {
  let changed = false;
  const nextFaces: Record<string, typeof die.faces[string]> = {};
  for (const [key, override] of Object.entries(die.faces)) {
    if (override.content?.kind === 'svg' && override.content.assetId === assetId) {
      changed = true;
      const { content: _removed, ...rest } = override;
      if (Object.keys(rest).length > 0) {
        nextFaces[key] = rest;
      }
    } else {
      nextFaces[key] = override;
    }
  }
  return changed ? { ...die, faces: nextFaces } : die;
}

/** Encodes a binary ArrayBuffer to standard base64 in both Node and browser runtimes. */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes.length === 0) return '';
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK_SIZE) {
    const slice = bytes.subarray(offset, offset + BASE64_CHUNK_SIZE);
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(''));
}

/** Generates a deterministic, collision-free asset id from a prefix and human-readable name. */
export function createAssetId(
  prefix: 'font' | 'svg',
  name: string,
  existingIds: readonly string[],
): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const baseId = `${prefix}-${slug || 'asset'}`;
  return ensureUniqueId(baseId, existingIds);
}

/** Immutably adds an embedded font asset, deduplicating by sha256 if already present. */
export function addEmbeddedFontAsset(
  project: DiceProject,
  asset: EmbeddedFontAsset,
  preferredId?: string,
): AddAssetResult {
  assertNonEmpty(asset.familyName, 'asset.familyName');
  assertNonEmpty(asset.base64, 'asset.base64');
  assertNonEmpty(asset.sha256, 'asset.sha256');

  for (const existingId of Object.keys(project.assets.fonts).sort()) {
    if (project.assets.fonts[existingId]!.sha256 === asset.sha256) {
      return { project, assetId: existingId };
    }
  }
  const existingIds = Object.keys(project.assets.fonts);
  const assetId = resolvePreferredOrSlugId('font', asset.familyName, existingIds, preferredId);
  return {
    assetId,
    project: {
      ...project,
      assets: {
        ...project.assets,
        fonts: { ...project.assets.fonts, [assetId]: asset },
      },
    },
  };
}

/** Immutably adds an embedded SVG asset, deduplicating by exact sourceXml if already present. */
export function addEmbeddedSvgAsset(
  project: DiceProject,
  asset: EmbeddedSvgAsset,
  preferredId?: string,
): AddAssetResult {
  assertNonEmpty(asset.name, 'asset.name');
  assertNonEmpty(asset.sourceXml, 'asset.sourceXml');

  for (const existingId of Object.keys(project.assets.svgs).sort()) {
    if (project.assets.svgs[existingId]!.sourceXml === asset.sourceXml) {
      return { project, assetId: existingId };
    }
  }
  const existingIds = Object.keys(project.assets.svgs);
  const assetId = resolvePreferredOrSlugId('svg', asset.name, existingIds, preferredId);
  return {
    assetId,
    project: {
      ...project,
      assets: {
        ...project.assets,
        svgs: { ...project.assets.svgs, [assetId]: asset },
      },
    },
  };
}

/** Immutably removes an embedded SVG asset and clears any face overrides referencing it. */
export function removeEmbeddedSvgAsset(project: DiceProject, assetId: string): DiceProject {
  if (!Object.prototype.hasOwnProperty.call(project.assets.svgs, assetId)) {
    return project;
  }
  const { [assetId]: _removed, ...remainingSvgs } = project.assets.svgs;
  return {
    ...project,
    assets: { ...project.assets, svgs: remainingSvgs },
    dice: project.dice.map((die) => stripSvgAssetRefsFromDie(die, assetId)),
  };
}
