import type opentype from 'opentype.js';
import { finalizeScaledArtwork } from './artworkNormalize';
import { commandsToPolygons } from './pathFlatten';
import { svgShapeToCommands } from './svgShapes';
import {
  IDENTITY_MATRIX,
  multiplyMatrix,
  parseSvgTransform,
  transformCommands,
  type AffineMatrix2D,
} from './svgTransform';
import type { CurveQuality, VectorArtwork2D } from './types';

const SKIP_CONTAINERS = new Set(['defs', 'clippath', 'mask', 'symbol', 'title', 'desc', 'metadata', 'style']);

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const regex = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match = regex.exec(raw);
  while (match !== null) {
    attrs[match[1]!.toLowerCase()] = match[2] ?? match[3] ?? '';
    match = regex.exec(raw);
  }
  return attrs;
}

function isHiddenOrUnfilled(attrs: Record<string, string>): boolean {
  const style = (attrs['style'] ?? '').toLowerCase().replace(/\s+/g, '');
  const fill = (attrs['fill'] ?? '').trim().toLowerCase();
  const display = (attrs['display'] ?? '').trim().toLowerCase();
  const vis = (attrs['visibility'] ?? '').trim().toLowerCase();
  return (
    fill === 'none' || display === 'none' || vis === 'hidden' ||
    style.includes('fill:none') || style.includes('display:none') || style.includes('visibility:hidden')
  );
}

function estimateScale(cmds: readonly opentype.PathCommand[], viewBox: string | undefined, targetSizeMm: number): number {
  if (viewBox !== undefined) {
    const nums = viewBox.trim().split(/[\s,]+/).map(Number);
    if (nums.length !== 4 || !nums.every(Number.isFinite) || nums[2]! <= 0 || nums[3]! <= 0) {
      throw new Error(`Invalid SVG viewBox '${viewBox}'`);
    }
    return targetSizeMm / Math.max(nums[2]!, nums[3]!);
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of cmds) {
    if (c.type !== 'Z') {
      if (c.x < minX) minX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.x > maxX) maxX = c.x;
      if (c.y > maxY) maxY = c.y;
    }
  }
  const span = Math.max(maxX - minX, maxY - minY);
  return Number.isFinite(span) && span > 0 ? targetSizeMm / span : 1;
}

interface ParseState {
  readonly matrixStack: AffineMatrix2D[];
  readonly openTags: string[];
  readonly commands: opentype.PathCommand[];
  skipDepth: number;
  foundSvg: boolean;
  viewBox?: string;
}

function stepTag(st: ParseState, isClose: boolean, tag: string, rawAttrs: string, selfClose: boolean): void {
  if (isClose) {
    if (st.openTags.pop() !== tag) throw new Error(`Malformed SVG XML: unexpected </${tag}>`);
    if (SKIP_CONTAINERS.has(tag)) st.skipDepth--;
    if (tag === 'g' || tag === 'svg') st.matrixStack.pop();
    return;
  }
  const attrs = parseAttrs(rawAttrs);
  if (tag === 'svg') {
    st.foundSvg = true;
    st.viewBox = attrs['viewbox'];
  }
  const mat = multiplyMatrix(st.matrixStack[st.matrixStack.length - 1]!, parseSvgTransform(attrs['transform']));
  if (st.skipDepth === 0 && !SKIP_CONTAINERS.has(tag) && !isHiddenOrUnfilled(attrs)) {
    const cmds = svgShapeToCommands(tag, attrs);
    if (cmds.length > 0) st.commands.push(...transformCommands(cmds, mat));
  }
  if (!selfClose) {
    st.openTags.push(tag);
    if (SKIP_CONTAINERS.has(tag)) st.skipDepth++;
    if (tag === 'g' || tag === 'svg') st.matrixStack.push(mat);
  }
}

function extractCommandsFromSvg(svgXml: string): { commands: opentype.PathCommand[]; viewBox?: string } {
  const cleaned = svgXml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '');
  const st: ParseState = { matrixStack: [IDENTITY_MATRIX], openTags: [], commands: [], skipDepth: 0, foundSvg: false };
  const tagRegex = /<\s*(\/?)\s*([a-zA-Z_:][\w:.-]*)([^>]*?)\s*(\/?)\s*>/g;
  let match = tagRegex.exec(cleaned);
  while (match !== null) {
    stepTag(st, match[1] === '/', match[2]!.toLowerCase(), match[3]!, match[4] === '/');
    match = tagRegex.exec(cleaned);
  }
  if (!st.foundSvg) throw new Error('Invalid SVG: missing <svg> root element');
  if (st.openTags.length > 0) throw new Error(`Malformed SVG XML: unclosed <${st.openTags[st.openTags.length - 1]}>`);
  return { commands: st.commands, viewBox: st.viewBox };
}

/** Parses SVG XML (no DOM required) into centered, scaled `VectorArtwork2D`. */
export function parseSvgToArtwork(svgXml: string, targetSizeMm: number, quality: CurveQuality): VectorArtwork2D {
  if (!svgXml || svgXml.trim().length === 0) throw new Error('Cannot parse empty SVG input');
  if (!Number.isFinite(targetSizeMm) || targetSizeMm <= 0) {
    throw new Error(`targetSizeMm must be a positive finite number, got ${targetSizeMm}`);
  }
  const { commands, viewBox } = extractCommandsFromSvg(svgXml);
  if (commands.length === 0) throw new Error('SVG contains zero closed fillable paths');
  const preScale = estimateScale(commands, viewBox, targetSizeMm);
  const preScaled = transformCommands(commands, [preScale, 0, 0, preScale, 0, 0]);
  const polygons = commandsToPolygons(preScaled, quality);
  if (polygons.length === 0) throw new Error('SVG contains zero closed fillable paths');
  return finalizeScaledArtwork(polygons, targetSizeMm, 'maxDim');
}
