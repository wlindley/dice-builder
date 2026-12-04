export type {
  AnalysisFontResolver,
  DieAnalysisReport,
  FaceAnalysisSummary,
  IssueCode,
  IssueSeverity,
  PrintabilityIssue,
} from './types';
export { insetConvexPolygon2D } from './polygonInset';
export {
  type FragileIslandFinding,
  transformArtworkToFace2D,
  computeMinEdgeDistanceMm,
  measureFragileIslands,
  measureMinStrokeWidthMm,
} from './artworkMetrics';
export { analyzeDiePrintability } from './analyzer';
