export {
  SCHEMA_VERSION,
  type BlankFitMode,
  type BottomTipSupportKind,
  type FontRef,
  type FaceContent,
  type FinSupportConfig,
  type PrintabilityThresholds,
  type StyleConfig,
  type PartialStyleOverrides,
  type FaceOverride,
  type DieConfig,
  type EmbeddedFontAsset,
  type EmbeddedSvgAsset,
  type ProjectAssets,
  type ProjectMetadata,
  type DiceProject,
  type ResolvedDieConfig,
  type ResolvedFaceConfig,
} from './types';
export {
  STANDARD_SET_SHAPE_IDS,
  EXTENDED_SET_SHAPE_IDS,
  createDefaultStyleConfig,
  createDieConfig,
  createStandardSetProject,
  createExtendedMasterSetProject,
  createSingleDieProject,
} from './templates';
export {
  type AddAssetResult,
  arrayBufferToBase64,
  createAssetId,
  addEmbeddedFontAsset,
  addEmbeddedSvgAsset,
  removeEmbeddedSvgAsset,
} from './assets';
export {
  type DefaultsPatch,
  type DiePatch,
  resolveDieConfig,
  resolveFaceConfig,
  updateProjectDefaults,
  updateDie,
  updateFaceOverride,
  clearFaceOverride,
  addDieToProject,
  removeDieFromProject,
} from './resolve';
export { serializeProject, deserializeProject } from './serialize';
export { ProjectHistory } from './history';
