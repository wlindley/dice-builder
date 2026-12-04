/** Self-contained embedded font binary payload. */
export interface EmbeddedFontAsset {
  readonly familyName: string;
  readonly format: 'ttf' | 'otf' | 'woff';
  readonly base64: string;
  readonly sha256: string;
}

/** Self-contained embedded SVG artwork payload. */
export interface EmbeddedSvgAsset {
  readonly name: string;
  readonly sourceXml: string;
}

/** Embedded binary and vector assets stored in the project file. */
export interface ProjectAssets {
  readonly fonts: Readonly<Record<string, EmbeddedFontAsset>>;
  readonly svgs: Readonly<Record<string, EmbeddedSvgAsset>>;
}

/** Human-readable project metadata. */
export interface ProjectMetadata {
  readonly name: string;
  readonly description: string;
}
