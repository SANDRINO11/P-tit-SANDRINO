import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { DocSectionImage } from '../src/types/sandrino.js';
import { resolveDataDirPath, resolveDataFilePath } from './runtimePaths.js';

const requireFromHere = createRequire(import.meta.url);
function loadResvgClass(): any {
  try {
    const modName = ['@resvg', 'resvg-js'].join('/');
    const mod = requireFromHere(modName);
    return mod?.Resvg || null;
  } catch {
    return null;
  }
}

const IMAGES_META_FILE = resolveDataFilePath('.sandrino-doc-images-meta.json');
const PRIVATE_IMAGES_DIR = resolveDataDirPath('.sandrino-private-doc-images');

interface StoredDocImageRecord {
  id: string;
  userId: string;
  generatedDocId: string;
  sectionHeading: string;
  sectionIndex: number;
  caption: string;
  mimeType: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
  source: 'gemini-image' | 'gemini-vector' | 'editorial-render' | 'custom-upload';
  storagePath: string;
  createdAt: string;
}

function ensureImagesDir(): void {
  if (!fs.existsSync(PRIVATE_IMAGES_DIR)) {
    fs.mkdirSync(PRIVATE_IMAGES_DIR, { recursive: true, mode: 0o700 });
  }
}

function resolvePrivateImagePath(relativeStoragePath: string): string | null {
  if (!relativeStoragePath) return null;
  const resolved = path.resolve(PRIVATE_IMAGES_DIR, relativeStoragePath);
  if (!resolved.startsWith(`${PRIVATE_IMAGES_DIR}${path.sep}`)) {
    return null;
  }
  return resolved;
}

function readImagesMeta(): StoredDocImageRecord[] {
  try {
    if (fs.existsSync(IMAGES_META_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(IMAGES_META_FILE, 'utf-8'));
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // ignore
  }
  return [];
}

function writeImagesMeta(items: StoredDocImageRecord[]): void {
  try {
    fs.writeFileSync(IMAGES_META_FILE, JSON.stringify(items), 'utf-8');
  } catch {
    // non-fatal
  }
}

let docImagesStore: StoredDocImageRecord[] = readImagesMeta();

function escapeXml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeSvgMarkup(rawSvg: string): string | null {
  if (!rawSvg || typeof rawSvg !== 'string') return null;
  let cleaned = rawSvg
    .replace(/```(?:svg|xml)?/gi, '')
    .replace(/```/g, '')
    .trim();

  const svgStart = cleaned.indexOf('<svg');
  const svgEnd = cleaned.lastIndexOf('</svg>');
  if (svgStart === -1 || svgEnd === -1 || svgEnd <= svgStart) {
    return null;
  }
  cleaned = cleaned.slice(svgStart, svgEnd + 6);

  cleaned = cleaned
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '')
    .replace(/(?:href|xlink:href)\s*=\s*["']https?:\/\/[^"']*["']/gi, '')
    .replace(/url\(\s*["']?https?:\/\/[^)]*\)/gi, 'none');

  if (!/viewBox\s*=/.test(cleaned)) {
    cleaned = cleaned.replace('<svg', '<svg viewBox="0 0 1200 675"');
  }
  if (!/xmlns\s*=/.test(cleaned)) {
    cleaned = cleaned.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return cleaned;
}

export function rasterizeSvgToPng(svgMarkup: string, targetWidth = 1200): {
  pngBuffer: Buffer;
  width: number;
  height: number;
} {
  const Resvg = loadResvgClass();
  if (!Resvg) {
    throw new Error('Rendu vectoriel SVG indisponible dans cet environnement.');
  }
  const resvg = new Resvg(svgMarkup, {
    fitTo: {
      mode: 'width',
      value: targetWidth,
    },
    font: {
      loadSystemFonts: true,
      defaultFontFamily: 'Liberation Sans',
    },
  });
  const rendered = resvg.render();
  const pngBuffer = rendered.asPng();
  return {
    pngBuffer,
    width: rendered.width,
    height: rendered.height,
  };
}

function readRasterDimensions(
  buffer: Buffer,
  mimeType: 'image/png' | 'image/jpeg'
): { width: number; height: number } {
  try {
    if (mimeType === 'image/png' && buffer.length > 24 && buffer.toString('ascii', 1, 4) === 'PNG') {
      const w = buffer.readUInt32BE(16);
      const h = buffer.readUInt32BE(20);
      if (w > 0 && h > 0) return { width: w, height: h };
    }
    if (mimeType === 'image/jpeg' && buffer.length > 4) {
      let offset = 2;
      while (offset + 9 < buffer.length) {
        if (buffer[offset] !== 0xff) break;
        const marker = buffer[offset + 1];
        const segLen = buffer.readUInt16BE(offset + 2);
        if (marker >= 0xc0 && marker <= 0xc3) {
          const h = buffer.readUInt16BE(offset + 5);
          const w = buffer.readUInt16BE(offset + 7);
          if (w > 0 && h > 0) return { width: w, height: h };
        }
        if (segLen < 2) break;
        offset += 2 + segLen;
      }
    }
  } catch {
    // fallback
  }
  return { width: 1200, height: 675 };
}

function normalizeHeadingKey(heading: string): string {
  return String(heading || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function wrapLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length >= maxLines) break;
      }
      current = w.length > maxCharsPerLine ? `${w.slice(0, maxCharsPerLine - 1)}…` : w;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    const last = lines[maxLines - 1];
    if (!last.endsWith('…')) {
      lines[maxLines - 1] = `${last.slice(0, Math.max(4, maxCharsPerLine - 1)).trim()}…`;
    }
  }
  return lines;
}

/**
 * Construit une couverture composite haute définition (1200x720 PNG) affichant
 * Titre, Sous-titre et Nom de l'auteur directement SUR l'image de couverture
 * pour les exports Word (.docx) professionnels.
 */
export function buildCompositeCoverPngBuffer(params: {
  coverBuf?: Buffer | null;
  coverMimeType?: 'image/png' | 'image/jpeg';
  title: string;
  subtitle?: string;
  author?: string;
  accentHex?: string;
}): Buffer {
  const accent = /^#[0-9a-fA-F]{6}$/.test(params.accentHex || '')
    ? params.accentHex!
    : '#16A36A';
  const titleLines = wrapLines(params.title || 'Document SANDRINO', 34, 3);
  const subtitleLines = params.subtitle ? wrapLines(params.subtitle, 54, 2) : [];
  const cleanAuthor = (params.author || '').trim();

  const imgTag =
    params.coverBuf && params.coverBuf.length > 0
      ? `<image href="data:${
          params.coverMimeType === 'image/jpeg' ? 'image/jpeg' : 'image/png'
        };base64,${params.coverBuf.toString(
          'base64'
        )}" x="0" y="0" width="1200" height="720" preserveAspectRatio="xMidYMid slice"/>`
      : `<circle cx="1020" cy="140" r="240" fill="${accent}" opacity="0.18"/>
         <circle cx="180" cy="600" r="210" fill="#10B981" opacity="0.14"/>`;

  const authorBlockH = cleanAuthor ? 48 : 0;
  const subBlockH = subtitleLines.length > 0 ? subtitleLines.length * 32 + 16 : 0;
  const titleBlockH = titleLines.length * 56;
  const contentTotalH = 18 + subBlockH + titleBlockH + authorBlockH;
  let curY = Math.max(210, 650 - contentTotalH);

  const barSvg = `<rect x="76" y="${curY}" width="78" height="7" rx="3.5" fill="#10B981"/>`;
  curY += 32;

  const subSvg = subtitleLines
    .map((line, idx) => {
      const y = curY + idx * 32;
      return `<text x="76" y="${y}" font-family="Liberation Sans, sans-serif" font-size="22" font-weight="bold" letter-spacing="2" fill="#6EE7B7">${escapeXml(
        line.toUpperCase()
      )}</text>`;
    })
    .join('\n');
  if (subtitleLines.length > 0) {
    curY += subtitleLines.length * 32 + 18;
  }

  const titleSvg = titleLines
    .map((line, idx) => {
      const y = curY + idx * 54;
      return `<text x="76" y="${y}" font-family="Liberation Sans, sans-serif" font-size="46" font-weight="bold" fill="#FFFFFF">${escapeXml(
        line
      )}</text>`;
    })
    .join('\n');
  curY += titleLines.length * 54 + 24;

  const authorSvg = cleanAuthor
    ? `<line x1="76" y1="${curY - 12}" x2="360" y2="${curY - 12}" stroke="#FFFFFF" stroke-opacity="0.28" stroke-width="1.5"/>
       <text x="76" y="${curY + 18}" font-family="Liberation Sans, sans-serif" font-size="22" fill="#E2E8F0">Préparé par : <tspan font-weight="bold" fill="#FFFFFF">${escapeXml(
         cleanAuthor
       )}</tspan></text>`
    : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" width="1200" height="720">
  <defs>
    <linearGradient id="baseCov" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#071024"/>
      <stop offset="60%" stop-color="#0B1730"/>
      <stop offset="100%" stop-color="${accent}"/>
    </linearGradient>
    <linearGradient id="covScrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#071024" stop-opacity="0.12"/>
      <stop offset="42%" stop-color="#071024" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="#071024" stop-opacity="0.93"/>
    </linearGradient>
    <clipPath id="covFrameClip">
      <rect width="1200" height="720" rx="26"/>
    </clipPath>
  </defs>
  <g clip-path="url(#covFrameClip)">
    <rect width="1200" height="720" fill="url(#baseCov)"/>
    ${imgTag}
    <rect width="1200" height="720" fill="url(#covScrim)"/>
    ${barSvg}
    ${subSvg}
    ${titleSvg}
    ${authorSvg}
  </g>
</svg>`;

  return rasterizeSvgToPng(svg, 1200).pngBuffer;
}

export function saveSectionImageBuffer(params: {
  userId: string;
  generatedDocId: string;
  sectionHeading: string;
  sectionIndex: number;
  caption: string;
  imageBuffer: Buffer;
  mimeType?: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
  source: 'gemini-image' | 'gemini-vector' | 'editorial-render' | 'custom-upload';
}): DocSectionImage {
  ensureImagesDir();
  const mimeType: 'image/png' | 'image/jpeg' =
    params.mimeType === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  const ext = mimeType === 'image/jpeg' ? 'jpg' : 'png';
  const imageId = `docimg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const safeUserFolder = params.userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const relativeStoragePath = `${safeUserFolder}/${imageId}.${ext}`;
  const absPath = resolvePrivateImagePath(relativeStoragePath);
  if (!absPath) {
    throw new Error('Chemin de stockage image invalide.');
  }

  fs.mkdirSync(path.dirname(absPath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(absPath, params.imageBuffer, { mode: 0o600 });

  const now = new Date().toISOString();
  const record: StoredDocImageRecord = {
    id: imageId,
    userId: params.userId,
    generatedDocId: params.generatedDocId,
    sectionHeading: params.sectionHeading,
    sectionIndex: params.sectionIndex,
    caption: params.caption,
    mimeType,
    width: params.width,
    height: params.height,
    source: params.source,
    storagePath: relativeStoragePath,
    createdAt: now,
  };

  docImagesStore = [record, ...docImagesStore];
  writeImagesMeta(docImagesStore);

  const embeddedDataUrl =
    params.imageBuffer.length <= 1_500_000
      ? `data:${record.mimeType};base64,${params.imageBuffer.toString('base64')}`
      : undefined;

  return {
    id: record.id,
    sectionHeading: record.sectionHeading,
    sectionIndex: record.sectionIndex,
    caption: record.caption,
    mimeType: record.mimeType,
    width: record.width,
    height: record.height,
    source: record.source,
    dataUrl: embeddedDataUrl,
    createdAt: record.createdAt,
  };
}

export function decodeDataUrlImage(
  dataUrl?: string
): { buffer: Buffer; mimeType: 'image/png' | 'image/jpeg' } | null {
  const raw = String(dataUrl || '').trim();
  if (!raw) return null;
  const match = raw.match(/^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const b64 = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(b64, 'base64');
  if (!buffer.length) return null;
  const mimeType: 'image/png' | 'image/jpeg' =
    match[1].toLowerCase() === 'png' ? 'image/png' : 'image/jpeg';
  return { buffer, mimeType };
}

export function replaceSlotSectionImageBuffer(params: {
  userId: string;
  generatedDocId: string;
  sectionHeading: string;
  sectionIndex: number;
  caption: string;
  imageBuffer: Buffer;
  mimeType?: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
  source: 'gemini-image' | 'gemini-vector' | 'editorial-render' | 'custom-upload';
}): DocSectionImage {
  const targetKey = normalizeHeadingKey(params.sectionHeading);
  const isCoverTarget =
    params.sectionHeading === '__COVER__' ||
    params.sectionIndex < 0 ||
    targetKey === 'couverture';
  const previousIds = docImagesStore
    .filter((r) => {
      if (r.userId !== params.userId || r.generatedDocId !== params.generatedDocId) {
        return false;
      }
      if (isCoverTarget) {
        const recKey = normalizeHeadingKey(r.sectionHeading);
        return r.sectionHeading === '__COVER__' || r.sectionIndex < 0 || recKey === 'couverture';
      }
      return (
        normalizeHeadingKey(r.sectionHeading) === targetKey ||
        (params.sectionIndex >= 0 && r.sectionIndex === params.sectionIndex)
      );
    })
    .map((r) => r.id);
  if (previousIds.length > 0) {
    deleteImagesByIds(previousIds, params.userId);
  }
  return saveSectionImageBuffer(params);
}

export function upsertCustomSectionImageFromDataUrl(params: {
  userId: string;
  generatedDocId: string;
  sectionHeading: string;
  sectionIndex: number;
  caption?: string;
  imageDataUrl: string;
}): DocSectionImage {
  const raw = String(params.imageDataUrl || '').trim();
  const match = raw.match(/^data:image\/(png|jpeg|jpg|webp|gif|bmp);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    throw new Error('Format d’image non pris en charge (PNG, JPG ou WEBP uniquement).');
  }
  const rawExt = match[1].toLowerCase();
  const cleanBase64 = match[2].replace(/\s+/g, '');
  const rawBuffer = Buffer.from(cleanBase64, 'base64');
  if (!rawBuffer.length || rawBuffer.length > 6 * 1024 * 1024) {
    throw new Error("L'image ne doit pas dépasser 6 Mo.");
  }

  let finalBuffer: Buffer = rawBuffer;
  let mimeType: 'image/png' | 'image/jpeg' =
    rawExt === 'jpeg' || rawExt === 'jpg' ? 'image/jpeg' : 'image/png';

  if (rawExt === 'webp' || rawExt === 'gif' || rawExt === 'bmp') {
    try {
      const svgWrapper = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675"><image href="data:image/${rawExt};base64,${cleanBase64}" width="1200" height="675" preserveAspectRatio="xMidYMid meet"/></svg>`;
      const rendered = rasterizeSvgToPng(svgWrapper, 1200);
      finalBuffer = Buffer.from(rendered.pngBuffer);
      mimeType = 'image/png';
    } catch {
      throw new Error('Impossible de convertir cette image. Utilisez une photo JPG ou PNG.');
    }
  }

  const dims = readRasterDimensions(finalBuffer, mimeType);
  const cleanHeading = String(params.sectionHeading || '').trim() || '__COVER__';
  const cleanCaption =
    cleanHeading === '__COVER__'
      ? ''
      : String(params.caption || `Illustration — ${cleanHeading}`).trim().slice(0, 120);

  return replaceSlotSectionImageBuffer({
    userId: params.userId,
    generatedDocId: params.generatedDocId,
    sectionHeading: cleanHeading,
    sectionIndex: cleanHeading === '__COVER__' ? -1 : Math.max(0, params.sectionIndex),
    caption: cleanCaption,
    imageBuffer: finalBuffer,
    mimeType,
    width: dims.width,
    height: dims.height,
    source: 'custom-upload',
  });
}

export function saveSectionImagePng(params: {
  userId: string;
  generatedDocId: string;
  sectionHeading: string;
  sectionIndex: number;
  caption: string;
  pngBuffer: Buffer;
  width: number;
  height: number;
  source: 'gemini-image' | 'gemini-vector' | 'editorial-render' | 'custom-upload';
}): DocSectionImage {
  return saveSectionImageBuffer({
    userId: params.userId,
    generatedDocId: params.generatedDocId,
    sectionHeading: params.sectionHeading,
    sectionIndex: params.sectionIndex,
    caption: params.caption,
    imageBuffer: params.pngBuffer,
    mimeType: 'image/png',
    width: params.width,
    height: params.height,
    source: params.source,
  });
}

export function updateSectionImagesDocId(
  imageIds: string[],
  userId: string,
  generatedDocId: string
): void {
  if (!imageIds.length) return;
  const idSet = new Set(imageIds);
  let changed = false;
  docImagesStore = docImagesStore.map((rec) => {
    if (rec.userId === userId && idSet.has(rec.id)) {
      changed = true;
      return { ...rec, generatedDocId };
    }
    return rec;
  });
  if (changed) writeImagesMeta(docImagesStore);
}

export function getAuthorizedDocImage(
  imageId: string,
  userId: string
): {
  status: 200 | 403 | 404;
  error?: string;
  record?: StoredDocImageRecord;
  buffer?: Buffer;
} {
  const rec = docImagesStore.find((r) => r.id === imageId);
  if (!rec) {
    return { status: 404, error: 'Illustration introuvable.' };
  }
  if (rec.userId !== userId) {
    return { status: 403, error: 'Accès refusé à cette illustration privée.' };
  }
  const absPath = resolvePrivateImagePath(rec.storagePath);
  if (!absPath || !fs.existsSync(absPath)) {
    return { status: 404, error: 'Fichier image introuvable sur le serveur.' };
  }
  return {
    status: 200,
    record: rec,
    buffer: fs.readFileSync(absPath),
  };
}

export function getSectionImageBuffer(imageId: string, userId: string): Buffer | null {
  const res = getAuthorizedDocImage(imageId, userId);
  return res.status === 200 && res.buffer ? res.buffer : null;
}

export function getSectionImageBinary(
  imageId: string,
  userId: string
): { buffer: Buffer; mimeType: 'image/png' | 'image/jpeg' } | null {
  const res = getAuthorizedDocImage(imageId, userId);
  if (res.status === 200 && res.buffer && res.record) {
    return { buffer: res.buffer, mimeType: res.record.mimeType };
  }
  return null;
}

export function deleteImagesForDoc(generatedDocId: string, userId: string): number {
  const linked = docImagesStore.filter(
    (r) => r.generatedDocId === generatedDocId && r.userId === userId
  );
  for (const rec of linked) {
    const absPath = resolvePrivateImagePath(rec.storagePath);
    if (absPath && fs.existsSync(absPath)) {
      try {
        fs.unlinkSync(absPath);
      } catch {
        // non-fatal
      }
    }
  }
  if (linked.length > 0) {
    docImagesStore = docImagesStore.filter(
      (r) => !(r.generatedDocId === generatedDocId && r.userId === userId)
    );
    writeImagesMeta(docImagesStore);
  }
  return linked.length;
}

export function deleteImagesByIds(imageIds: string[], userId: string): void {
  if (!imageIds.length) return;
  const idSet = new Set(imageIds);
  const linked = docImagesStore.filter((r) => r.userId === userId && idSet.has(r.id));
  for (const rec of linked) {
    const absPath = resolvePrivateImagePath(rec.storagePath);
    if (absPath && fs.existsSync(absPath)) {
      try {
        fs.unlinkSync(absPath);
      } catch {
        // non-fatal
      }
    }
  }
  if (linked.length > 0) {
    docImagesStore = docImagesStore.filter((r) => !(r.userId === userId && idSet.has(r.id)));
    writeImagesMeta(docImagesStore);
  }
}
