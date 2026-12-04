import { type EmbeddedFontAsset, type EmbeddedSvgAsset, arrayBufferToBase64 } from '../project';
import { ParsedFont, parseSvgToArtwork } from '../vector';

const SHA256_INIT = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
] as const;

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
] as const;

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

function padSha256(bytes: Uint8Array): Uint8Array {
  const bitLen = bytes.length * 8;
  const totalLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(totalLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(totalLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(totalLen - 4, bitLen >>> 0, false);
  return padded;
}

function compressSha256Block(
  view: DataView,
  offset: number,
  state: Uint32Array,
  w: Uint32Array,
): void {
  for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
  for (let i = 16; i < 64; i++) {
    const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
    const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
    w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) | 0;
  }
  let [a, b, c, d, e, f, g, h] = state as unknown as number[];
  for (let i = 0; i < 64; i++) {
    const t1 = (h! + (rotr(e!, 6) ^ rotr(e!, 11) ^ rotr(e!, 25)) + ((e! & f!) ^ (~e! & g!)) + SHA256_K[i]! + w[i]!) | 0;
    const t2 = ((rotr(a!, 2) ^ rotr(a!, 13) ^ rotr(a!, 22)) + ((a! & b!) ^ (a! & c!) ^ (b! & c!))) | 0;
    h = g!; g = f!; f = e!; e = (d! + t1) | 0; d = c!; c = b!; b = a!; a = (t1 + t2) | 0;
  }
  const next = [a!, b!, c!, d!, e!, f!, g!, h!];
  for (let i = 0; i < 8; i++) state[i] = (state[i]! + next[i]!) | 0;
}

/** Pure TypeScript SHA-256 fallback for environments without `crypto.subtle`. */
export function pureSha256Hex(bytes: Uint8Array): string {
  const padded = padSha256(bytes);
  const view = new DataView(padded.buffer);
  const state = new Uint32Array(SHA256_INIT);
  const w = new Uint32Array(64);
  for (let offset = 0; offset < padded.length; offset += 64) {
    compressSha256Block(view, offset, state, w);
  }
  return Array.from(state, (word) => (word >>> 0).toString(16).padStart(8, '0')).join('');
}

/** Computes lowercase SHA-256 hex digest using WebCrypto when available, else pure fallback. */
export async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const digest = await subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return pureSha256Hex(new Uint8Array(buffer));
}

/** Validates and extracts the font format from a filename extension. */
export function inferFontFormat(fileName: string): 'ttf' | 'otf' | 'woff' {
  const dotIdx = fileName.lastIndexOf('.');
  const ext = dotIdx > 0 ? fileName.slice(dotIdx + 1).toLowerCase() : '';
  if (ext === 'ttf' || ext === 'otf' || ext === 'woff') {
    return ext;
  }
  throw new Error('Unsupported font format. Please choose a .ttf, .otf, or .woff file.');
}

/** Strips a single trailing file extension while preserving leading dotfiles. */
export function stripFileExtension(fileName: string, fallback: string): string {
  const trimmed = fileName.trim();
  if (!trimmed) return fallback;
  const dotIdx = trimmed.lastIndexOf('.');
  const stem = dotIdx > 0 ? trimmed.slice(0, dotIdx).trim() : trimmed;
  return stem || fallback;
}

/** Validates a font ArrayBuffer via `ParsedFont` and constructs an `EmbeddedFontAsset`. */
export async function importFontBuffer(fileName: string, buffer: ArrayBuffer): Promise<EmbeddedFontAsset> {
  const format = inferFontFormat(fileName);
  const parsed = ParsedFont.fromArrayBuffer(buffer);
  const sha256 = await computeSha256Hex(buffer);
  return {
    familyName: parsed.familyName,
    format,
    base64: arrayBufferToBase64(buffer),
    sha256,
  };
}

/** Validates SVG XML via `parseSvgToArtwork` and builds an `EmbeddedSvgAsset`. */
export function validateSvgUpload(fileName: string, sourceXml: string): EmbeddedSvgAsset {
  parseSvgToArtwork(sourceXml, 10, 'preview');
  return {
    name: stripFileExtension(fileName, 'custom-svg'),
    sourceXml,
  };
}

/** Scales raster dimensions down so the longest side is at most `maxSide` pixels. */
export function scaleRasterDimensions(
  width: number,
  height: number,
  maxSide = 240,
): { readonly width: number; readonly height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error(`Image dimensions must be positive, got ${width}x${height}`);
  }
  const longest = Math.max(width, height);
  const scale = longest > maxSide ? maxSide / longest : 1;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
