import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import {
  DEFAULT_DOC_PRESENTATION_MODELS,
  DocCustomizationSettings,
  DocFontChoice,
  DocPdfFormat,
  DocPresentationModel,
  DocSectionImage,
  GeneratedDocument,
  getDefaultCustomizationForDoc,
  inferDocVisualFamily,
  isCoverSectionImage,
  isDarkHexColor,
  resolveReadableDocTextColor,
  selectCoverSectionImage,
  shouldUseCoverPage,
  shouldUseSectionPageBreaks,
} from '../src/types/sandrino.js';
import { decodeDataUrlImage, getSectionImageBuffer } from './docImagesEngine.js';

type PdfDocInstance = InstanceType<typeof PDFDocument>;

type PdfBlock =
  | { kind: 'pagebreak' }
  | { kind: 'h1'; text: string }
  | { kind: 'h2'; text: string }
  | { kind: 'h3'; text: string }
  | { kind: 'hr' }
  | { kind: 'quote'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'p'; text: string };

interface FontFamilyPaths {
  regular: string;
  bold: string;
  italic: string;
  boldItalic: string;
  isBuiltin?: boolean;
}

const FONT_CANDIDATES: Record<DocFontChoice, FontFamilyPaths[]> = {
  sans: [
    {
      regular: '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
      bold: '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
      italic: '/usr/share/fonts/truetype/noto/NotoSans-Italic.ttf',
      boldItalic: '/usr/share/fonts/truetype/noto/NotoSans-BoldItalic.ttf',
    },
    {
      regular: '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
      bold: '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
      italic: '/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf',
      boldItalic: '/usr/share/fonts/truetype/liberation/LiberationSans-BoldItalic.ttf',
    },
  ],
  clean: [
    {
      regular: '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
      bold: '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
      italic: '/usr/share/fonts/truetype/liberation/LiberationSans-Italic.ttf',
      boldItalic: '/usr/share/fonts/truetype/liberation/LiberationSans-BoldItalic.ttf',
    },
    {
      regular: '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
      bold: '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
      italic: '/usr/share/fonts/truetype/noto/NotoSans-Italic.ttf',
      boldItalic: '/usr/share/fonts/truetype/noto/NotoSans-BoldItalic.ttf',
    },
  ],
  serif: [
    {
      regular: '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf',
      bold: '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf',
      italic: '/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf',
      boldItalic: '/usr/share/fonts/truetype/liberation/LiberationSerif-BoldItalic.ttf',
    },
    {
      regular: '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf',
      bold: '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',
      italic: '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf',
      boldItalic: '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',
    },
  ],
  editorial: [
    {
      regular: '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf',
      bold: '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',
      italic: '/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf',
      boldItalic: '/usr/share/fonts/truetype/liberation/LiberationSerif-BoldItalic.ttf',
    },
    {
      regular: '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf',
      bold: '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf',
      italic: '/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf',
      boldItalic: '/usr/share/fonts/truetype/liberation/LiberationSerif-BoldItalic.ttf',
    },
  ],
};

function resolveFontPaths(choice: DocFontChoice): FontFamilyPaths {
  const candidates = FONT_CANDIDATES[choice] || FONT_CANDIDATES.sans;
  for (const c of candidates) {
    if (fs.existsSync(c.regular) && fs.existsSync(c.bold)) {
      return {
        regular: c.regular,
        bold: c.bold,
        italic: fs.existsSync(c.italic) ? c.italic : c.regular,
        boldItalic: fs.existsSync(c.boldItalic) ? c.boldItalic : c.bold,
      };
    }
  }
  const isSerif = choice === 'serif' || choice === 'editorial';
  return {
    regular: isSerif ? 'Times-Roman' : 'Helvetica',
    bold: isSerif ? 'Times-Bold' : 'Helvetica-Bold',
    italic: isSerif ? 'Times-Italic' : 'Helvetica-Oblique',
    boldItalic: isSerif ? 'Times-BoldItalic' : 'Helvetica-BoldOblique',
    isBuiltin: true,
  };
}

function registerFonts(pdf: PdfDocInstance, choice: DocFontChoice): {
  regular: string;
  bold: string;
  italic: string;
  boldItalic: string;
} {
  const resolved = resolveFontPaths(choice);
  if (resolved.isBuiltin) {
    return {
      regular: resolved.regular,
      bold: resolved.bold,
      italic: resolved.italic,
      boldItalic: resolved.boldItalic,
    };
  }
  pdf.registerFont('SandrinoRegular', resolved.regular);
  pdf.registerFont('SandrinoBold', resolved.bold);
  pdf.registerFont('SandrinoItalic', resolved.italic);
  pdf.registerFont('SandrinoBoldItalic', resolved.boldItalic);
  return {
    regular: 'SandrinoRegular',
    bold: 'SandrinoBold',
    italic: 'SandrinoItalic',
    boldItalic: 'SandrinoBoldItalic',
  };
}

function sanitizePdfText(text: string): string {
  return (text || '')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/[\u2713\u2714\u2705]/g, '[OK]')
    .replace(/\u26A0\uFE0F?/g, '(!)')
    .replace(/[\uFE00-\uFE0F\u200D]/g, '')
    .replace(/[\u{1F000}-\u{1FAFF}]/gu, '')
    .replace(/[\u2600-\u27BF]/g, '');
}

function isTableDividerLine(line: string): boolean {
  return /^\|?(\s*:?-+:?\s*\|)+\s*$/.test(line.trim());
}

function parseTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function isExplicitPageBreakLine(line: string): boolean {
  return /^(<!--\s*PAGEBREAK\s*-->|---PAGE---)$/i.test(line.trim());
}

function parseMarkdownToBlocks(content: string): PdfBlock[] {
  const lines = (content || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: PdfBlock[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    if (isExplicitPageBreakLine(line)) {
      blocks.push({ kind: 'pagebreak' });
      i++;
      continue;
    }

    if (/^---+$/.test(line) || /^\*\*\*+$/.test(line)) {
      blocks.push({ kind: 'hr' });
      i++;
      continue;
    }

    if (line.startsWith('# ')) {
      blocks.push({ kind: 'h1', text: line.slice(2).trim() });
      i++;
      continue;
    }

    if (line.startsWith('## ')) {
      blocks.push({ kind: 'h2', text: line.slice(3).trim() });
      i++;
      continue;
    }

    if (line.startsWith('### ')) {
      blocks.push({ kind: 'h3', text: line.slice(4).trim() });
      i++;
      continue;
    }

    if (line.startsWith('>')) {
      const qLines: string[] = [];
      let j = i;
      while (j < lines.length && lines[j].trim().startsWith('>')) {
        qLines.push(lines[j].trim().replace(/^>\s?/, ''));
        j++;
      }
      blocks.push({ kind: 'quote', text: qLines.join('\n').trim() });
      i = j;
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && isTableDividerLine(lines[i + 1])) {
      const headers = parseTableCells(line);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && lines[j].trim().includes('|') && lines[j].trim() !== '') {
        rows.push(parseTableCells(lines[j]));
        j++;
      }
      blocks.push({ kind: 'table', headers, rows });
      i = j;
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      let j = i;
      while (j < lines.length && /^[-*]\s+/.test(lines[j].trim())) {
        items.push(lines[j].trim().replace(/^[-*]\s+/, ''));
        j++;
      }
      blocks.push({ kind: 'ul', items });
      i = j;
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      let j = i;
      while (j < lines.length && /^\d+\.\s+/.test(lines[j].trim())) {
        items.push(lines[j].trim().replace(/^\d+\.\s+/, ''));
        j++;
      }
      blocks.push({ kind: 'ol', items });
      i = j;
      continue;
    }

    const paraLines: string[] = [line];
    let j = i + 1;
    while (
      j < lines.length &&
      lines[j].trim() !== '' &&
      !isExplicitPageBreakLine(lines[j]) &&
      !lines[j].trim().startsWith('#') &&
      !lines[j].trim().startsWith('>') &&
      !/^[-*]\s+/.test(lines[j].trim()) &&
      !/^\d+\.\s+/.test(lines[j].trim()) &&
      !/^---+$/.test(lines[j].trim()) &&
      !(lines[j].trim().includes('|') && j + 1 < lines.length && isTableDividerLine(lines[j + 1]))
    ) {
      paraLines.push(lines[j].trim());
      j++;
    }
    blocks.push({ kind: 'p', text: paraLines.join('\n') });
    i = j;
  }

  return blocks;
}

function stripInlineMarkdown(text: string): string {
  const cleaned = (text || '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1');
  return sanitizePdfText(cleaned);
}

function tokenizeInline(
  text: string
): Array<{ text: string; bold: boolean; italic: boolean }> {
  const normalized = (text || '').replace(/`([^`]+)`/g, '$1');
  const parts = normalized.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  const tokens: Array<{ text: string; bold: boolean; italic: boolean }> = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      tokens.push({
        text: sanitizePdfText(part.slice(2, -2)),
        bold: true,
        italic: false,
      });
    } else if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      tokens.push({
        text: sanitizePdfText(part.slice(1, -1)),
        bold: false,
        italic: true,
      });
    } else {
      tokens.push({
        text: sanitizePdfText(part),
        bold: false,
        italic: false,
      });
    }
  }
  return tokens.length > 0 ? tokens : [{ text: '', bold: false, italic: false }];
}

function normalizeHeadingMatch(s: string): string {
  return stripInlineMarkdown(s)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const SIDEBAR_SECTION_KEYWORDS = [
  'coordonnées',
  'contact',
  'compétences',
  'langues',
  'centres d',
  'loisirs',
  'atouts',
  'outils',
];

function isCvSidebarHeading(headingText: string): boolean {
  const low = headingText.toLowerCase();
  return SIDEBAR_SECTION_KEYWORDS.some((kw) => low.includes(kw));
}

function getSafeAccentHex(hex?: string): string {
  if (hex && /^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return hex.trim();
  }
  return '#0B1730';
}

function hexToTint(hex: string, ratio = 0.08): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const mix = (channel: number) => Math.round(255 - (255 - channel) * ratio);
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(mix(r))}${toHex(mix(g))}${toHex(mix(b))}`;
}

function sanitizeFilenameSegment(input: string, maxLen = 44): string {
  const normalized = (input || 'Document')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  if (!normalized) return 'Document';
  return normalized.slice(0, maxLen);
}

export function buildPdfFileName(doc: Pick<GeneratedDocument, 'templateId' | 'templateName' | 'title' | 'sourceData'>): string {
  const source = doc.sourceData || {};
  const candidatePerson =
    source.nomComplet ||
    source.fullName ||
    source.auteur ||
    source.emetteur ||
    source.clientNom ||
    source.entreprise ||
    '';

  let basePrefix = sanitizeFilenameSegment(doc.templateName || 'Document', 26);
  if (doc.templateId === 'cv-professionnel') basePrefix = 'CV';
  else if (doc.templateId === 'facture') basePrefix = 'Facture';
  else if (doc.templateId === 'devis') basePrefix = 'Devis';
  else if (doc.templateId === 'recu-paiement') basePrefix = 'Recu';

  const detailRaw = candidatePerson || doc.title || doc.templateName;
  const detail = sanitizeFilenameSegment(detailRaw, 38);

  if (detail.toLowerCase() === basePrefix.toLowerCase() || detail.toLowerCase().startsWith(`${basePrefix.toLowerCase()}_`)) {
    return `${detail}.pdf`;
  }
  return `${basePrefix}_${detail}.pdf`;
}

export async function generateDocumentPdfBuffer(params: {
  doc: GeneratedDocument;
  presentationModel?: DocPresentationModel | null;
  pageFormat?: DocPdfFormat;
}): Promise<Buffer> {
  const { buffer } = await generateDocumentPdfBufferWithMeta(params);
  return buffer;
}

export async function generateDocumentPdfBufferWithMeta(params: {
  doc: GeneratedDocument;
  presentationModel?: DocPresentationModel | null;
  pageFormat?: DocPdfFormat;
}): Promise<{ buffer: Buffer; pageCount: number }> {
  const { doc, presentationModel } = params;
  const pageFormat: DocPdfFormat =
    params.pageFormat === 'A5' || params.pageFormat === 'Letter' ? params.pageFormat : 'A4';

  const family = inferDocVisualFamily(doc.templateId, doc.categoryId);
  const defaults = getDefaultCustomizationForDoc(
    doc.templateId,
    doc.categoryId,
    DEFAULT_DOC_PRESENTATION_MODELS,
    doc.generatedContent
  );
  const settings: DocCustomizationSettings = {
    ...defaults,
    ...(doc.presentationSettings || {}),
  };

  const useCoverPage = shouldUseCoverPage({
    templateId: doc.templateId,
    categoryId: doc.categoryId,
    content: doc.generatedContent,
    settings,
  });
  const useSectionPageBreaks = shouldUseSectionPageBreaks({
    templateId: doc.templateId,
    categoryId: doc.categoryId,
    content: doc.generatedContent,
    settings,
  });

  const resolvedModel =
    presentationModel ||
    DEFAULT_DOC_PRESENTATION_MODELS.find((m) => m.id === settings.visualModelId) ||
    DEFAULT_DOC_PRESENTATION_MODELS.find((m) => m.family === family) ||
    DEFAULT_DOC_PRESENTATION_MODELS[0];

  const variant = resolvedModel.layoutVariant;
  const accentHex = getSafeAccentHex(settings.accentColor || resolvedModel.defaultAccentColor);
  const pageBgHex = getSafeAccentHex(settings.pageBackgroundColor || '#FFFFFF');
  const textHex = resolveReadableDocTextColor(pageBgHex, settings.textColor);
  const isDarkPage = isDarkHexColor(pageBgHex);
  const mutedHex = isDarkPage ? '#CBD5E1' : '#64748B';
  const borderHex = isDarkPage ? '#475569' : '#CBD5E1';
  const cardSurfaceHex = isDarkPage ? '#1E293B' : '#F8FAFC';
  const tintBg = isDarkPage ? '#1E293B' : hexToTint(accentHex, 0.08);
  const tintBorder = isDarkPage ? '#334155' : hexToTint(accentHex, 0.28);

  const marginPt =
    pageFormat === 'A5'
      ? settings.margins === 'narrow'
        ? 26
        : settings.margins === 'wide'
        ? 44
        : 34
      : settings.margins === 'narrow'
      ? 36
      : settings.margins === 'wide'
      ? 64
      : 48;

  const baseFontSize =
    (pageFormat === 'A5' ? 0.88 : 1) *
    (settings.fontSize === 'compact' ? 9.5 : settings.fontSize === 'comfortable' ? 11.4 : 10.4);

  const lineGap =
    settings.lineSpacing === 'compact' ? 2.5 : settings.lineSpacing === 'relaxed' ? 6 : 4;

  const pdfSize: 'A4' | 'A5' | 'LETTER' =
    pageFormat === 'Letter' ? 'LETTER' : pageFormat;

  const pdf = new PDFDocument({
    size: pdfSize,
    margins: {
      top: marginPt,
      bottom: marginPt + 14,
      left: marginPt,
      right: marginPt,
    },
    bufferPages: true,
    info: {
      Title: sanitizePdfText(doc.title || doc.templateName),
      Author: sanitizePdfText(doc.userName || 'Membre SANDRINO'),
      Subject: sanitizePdfText(`${doc.templateName} — ${doc.categoryName}`),
      Creator: 'SANDRINO DOCS',
    },
  });

  const chunks: Buffer[] = [];
  pdf.on('data', (chunk: Buffer) => chunks.push(chunk));

  const fonts = registerFonts(pdf, settings.fontFamily);
  const pageWidth = pdf.page.width;
  const pageHeight = pdf.page.height;
  const contentWidth = pageWidth - marginPt * 2;
  const maxY = pageHeight - marginPt - 32;

  const parsedBlocks = parseMarkdownToBlocks(doc.generatedContent);
  const firstH1 = parsedBlocks.find((b) => b.kind === 'h1');
  const displayTitle =
    (firstH1 && firstH1.kind === 'h1' ? stripInlineMarkdown(firstH1.text) : '') ||
    sanitizePdfText(doc.title || doc.templateName);

  const bodyBlocks = firstH1
    ? parsedBlocks.filter((_, idx) => idx !== parsedBlocks.indexOf(firstH1))
    : parsedBlocks;

  const showSectionImages =
    settings.includeSectionImages !== false &&
    Array.isArray(doc.sectionImages) &&
    doc.sectionImages.length > 0;

  const coverSectionImage = showSectionImages && doc.sectionImages
    ? selectCoverSectionImage(doc.sectionImages)
    : null;

  const matchedImageIdsUsed = new Set<string>(coverSectionImage ? [coverSectionImage.id] : []);
  const findSectionImageForHeading = (headingText: string): DocSectionImage | null => {
    if (!showSectionImages || !doc.sectionImages) return null;
    const norm = normalizeHeadingMatch(headingText);
    const exact = doc.sectionImages.find(
      (img) =>
        !isCoverSectionImage(img) &&
        !matchedImageIdsUsed.has(img.id) &&
        normalizeHeadingMatch(img.sectionHeading) === norm
    );
    if (exact) {
      matchedImageIdsUsed.add(exact.id);
      return exact;
    }
    const partial = doc.sectionImages.find((img) => {
      if (isCoverSectionImage(img)) return false;
      if (matchedImageIdsUsed.has(img.id)) return false;
      const imgNorm = normalizeHeadingMatch(img.sectionHeading);
      return imgNorm.length > 3 && (norm.includes(imgNorm) || imgNorm.includes(norm));
    });
    if (partial) {
      matchedImageIdsUsed.add(partial.id);
      return partial;
    }
    return null;
  };

  // Remplissage du fond de page choisi par le membre
  const drawPageBackground = () => {
    if (pageBgHex !== '#FFFFFF') {
      pdf.save();
      pdf.rect(0, 0, pageWidth, pageHeight).fill(pageBgHex);
      pdf.restore();
    }
  };

  // Liseré supérieur discret sur les modèles concernés
  const drawPageTopStripe = () => {
    if (variant === 'lettre-pro' || variant === 'rapport-structured' || useCoverPage) {
      pdf.save();
      pdf.rect(0, 0, pageWidth, 6).fill(accentHex);
      pdf.restore();
    }
  };
  drawPageBackground();
  drawPageTopStripe();

  const startNewPage = (x = marginPt) => {
    pdf.addPage();
    drawPageBackground();
    drawPageTopStripe();
    pdf.x = x;
    pdf.y = marginPt;
  };

  const ensureSpace = (neededPt: number, curX = marginPt, curWidth = contentWidth): number => {
    if (pdf.y + neededPt > maxY) {
      startNewPage(curX);
    }
    return curWidth;
  };

  const renderInlineText = (
    text: string,
    x: number,
    width: number,
    options: {
      fontSize: number;
      color?: string;
      align?: 'left' | 'justify' | 'center' | 'right';
      forceBold?: boolean;
      forceItalic?: boolean;
    }
  ) => {
    const tokens = tokenizeInline(text);
    const align = options.align || 'left';
    const color = options.color || textHex;

    pdf.fontSize(options.fontSize).fillColor(color);

    const pickFont = (b: boolean, it: boolean) => {
      const isB = options.forceBold || b;
      const isI = options.forceItalic || it;
      if (isB && isI) return fonts.boldItalic;
      if (isB) return fonts.bold;
      if (isI) return fonts.italic;
      return fonts.regular;
    };

    if (tokens.length === 1) {
      pdf
        .font(pickFont(tokens[0].bold, tokens[0].italic))
        .text(tokens[0].text, x, pdf.y, {
          width,
          align,
          lineGap,
        });
      return;
    }

    tokens.forEach((tok, idx) => {
      const isLast = idx === tokens.length - 1;
      pdf
        .font(pickFont(tok.bold, tok.italic))
        .text(tok.text, idx === 0 ? x : undefined, idx === 0 ? pdf.y : undefined, {
          width,
          align,
          lineGap,
          continued: !isLast,
        });
    });
  };

  const parseSafeLogoBuffer = (): Buffer | null => {
    const raw = settings.logoDataUrl;
    if (!raw || typeof raw !== 'string') return null;
    const match = /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/.exec(raw.trim());
    if (!match) return null;
    try {
      const buf = Buffer.from(match[2], 'base64');
      if (buf.length > 0 && buf.length <= 2 * 1024 * 1024) return buf;
    } catch {
      return null;
    }
    return null;
  };

  const drawAuthorAndLogoStrip = () => {
    const logoBuf = parseSafeLogoBuffer();
    const authorBits = [
      settings.authorName,
      settings.authorEmail,
      settings.authorPhone,
      settings.authorAddress,
    ]
      .map((s) => (s || '').trim())
      .filter(Boolean);

    if (!logoBuf && authorBits.length === 0) return;

    const stripStartY = pdf.y;
    let textX = marginPt;
    let textW = contentWidth;
    let logoBottomY = stripStartY;

    if (logoBuf) {
      try {
        pdf.image(logoBuf, marginPt, stripStartY, { fit: [64, 34] });
        textX = marginPt + 74;
        textW = Math.max(120, contentWidth - 74);
        logoBottomY = stripStartY + 36;
      } catch {
        // ignore invalid image stream safely
      }
    }

    if (authorBits.length > 0) {
      const line1 = settings.authorName?.trim() || '';
      const otherLines = [
        [settings.authorEmail?.trim(), settings.authorPhone?.trim()].filter(Boolean).join(' · '),
        settings.authorAddress?.trim() || '',
      ].filter(Boolean);

      let curY = stripStartY;
      if (line1) {
        pdf
          .font(fonts.bold)
          .fontSize(baseFontSize * 0.9)
          .fillColor('#0F172A')
          .text(line1, textX, curY, { width: textW });
        curY = pdf.y + 1;
      }
      if (otherLines.length > 0) {
        pdf
          .font(fonts.regular)
          .fontSize(baseFontSize * 0.78)
          .fillColor('#475569')
          .text(otherLines.join('\n'), textX, curY, { width: textW });
      }
    }

    pdf.y = Math.max(pdf.y, logoBottomY) + 10;
  };

  const drawHeader = () => {
    pdf.y = marginPt;
    const startY = pdf.y;
    const headerTitleColor = isDarkPage ? '#FFFFFF' : '#0F172A';
    const headerAccentTitleColor = isDarkPage ? '#FFFFFF' : accentHex;

    if (variant === 'cv-classic') {
      pdf
        .font(fonts.bold)
        .fontSize(baseFontSize * 1.65)
        .fillColor(headerAccentTitleColor)
        .text(displayTitle, marginPt, pdf.y, { width: contentWidth, align: 'center' });
      const lineY = pdf.y + 10;
      pdf.moveTo(marginPt, lineY).lineTo(marginPt + contentWidth, lineY).lineWidth(1.6).strokeColor(accentHex).stroke();
      pdf.y = lineY + 14;
      return;
    }

    if (variant === 'cv-modern' || variant === 'facture-commercial' || variant === 'rapport-pro') {
      const boxPadding = 14;
      pdf.font(fonts.bold).fontSize(baseFontSize * 1.55);
      const titleH = pdf.heightOfString(displayTitle, { width: contentWidth - boxPadding * 2 });
      const boxH = titleH + 24;

      pdf.save();
      pdf.roundedRect(marginPt, startY, contentWidth, boxH, 6).fill(accentHex);
      pdf
        .font(fonts.bold)
        .fontSize(baseFontSize * 1.55)
        .fillColor('#FFFFFF')
        .text(displayTitle, marginPt + boxPadding, startY + 12, {
          width: contentWidth - boxPadding * 2,
        });
      pdf.restore();
      pdf.y = startY + boxH + 14;
      return;
    }

    if (variant === 'rapport-academic') {
      const topLine = startY;
      pdf.moveTo(marginPt, topLine).lineTo(marginPt + contentWidth, topLine).lineWidth(1.5).strokeColor(accentHex).stroke();
      pdf.y = topLine + 12;
      pdf
        .font(fonts.bold)
        .fontSize(baseFontSize * 1.55)
        .fillColor(headerAccentTitleColor)
        .text(displayTitle, marginPt, pdf.y, { width: contentWidth, align: 'center' });
      const bottomLine = pdf.y + 10;
      pdf.moveTo(marginPt, bottomLine).lineTo(marginPt + contentWidth, bottomLine).lineWidth(1.5).strokeColor(accentHex).stroke();
      pdf.y = bottomLine + 14;
      return;
    }

    if (variant === 'rapport-structured') {
      const boxPadding = 14;
      pdf.font(fonts.bold).fontSize(baseFontSize * 1.5);
      const titleH = pdf.heightOfString(displayTitle, { width: contentWidth - boxPadding * 2 });
      const boxH = titleH + 24;

      pdf.save();
      pdf.roundedRect(marginPt, startY, contentWidth, boxH, 6).fillAndStroke(tintBg, tintBorder);
      pdf
        .font(fonts.bold)
        .fontSize(baseFontSize * 1.5)
        .fillColor(headerTitleColor)
        .text(displayTitle, marginPt + boxPadding, startY + 12, {
          width: contentWidth - boxPadding * 2,
        });
      pdf.restore();
      pdf.y = startY + boxH + 14;
      return;
    }

    pdf
      .font(fonts.bold)
      .fontSize(baseFontSize * 1.52)
      .fillColor(headerTitleColor)
      .text(displayTitle, marginPt, startY, { width: contentWidth });
    const lineY = pdf.y + 8;
    pdf
      .moveTo(marginPt, lineY)
      .lineTo(marginPt + contentWidth, lineY)
      .lineWidth(variant === 'cv-minimal' || variant === 'lettre-elegant' ? 0.8 : 1.5)
      .strokeColor(variant === 'cv-minimal' || variant === 'lettre-elegant' ? borderHex : accentHex)
      .stroke();
    pdf.y = lineY + 14;
  };

  const drawCoverPage = (leadBlocks: PdfBlock[]) => {
    pdf.y = marginPt;
    const usableH = pageHeight - marginPt * 2;
    const heroX = marginPt;
    const heroW = contentWidth;
    const heroH = Math.min(440, Math.max(320, Math.round(usableH * (leadBlocks.length > 0 ? 0.64 : 0.78))));
    const heroY = Math.max(marginPt + 12, marginPt + Math.round((usableH - heroH - (leadBlocks.length > 0 ? 90 : 0)) * 0.35));

    const coverBuf = coverSectionImage
      ? getSectionImageBuffer(coverSectionImage.id, doc.userId) ||
        decodeDataUrlImage(coverSectionImage.dataUrl)?.buffer ||
        null
      : null;
    const coverSubtitle =
      (settings.coverSubtitle || '').trim() ||
      [doc.categoryName, doc.templateName].filter(Boolean).join(' · ');
    const coverAuthor =
      (settings.coverAuthor || '').trim() ||
      (settings.authorName || '').trim() ||
      (doc.userName || '').trim();

    pdf.save();
    pdf.roundedRect(heroX, heroY, heroW, heroH, 12).clip();
    pdf.rect(heroX, heroY, heroW, heroH).fill('#071024');

    if (coverBuf) {
      try {
        pdf.image(coverBuf, heroX, heroY, {
          cover: [heroW, heroH],
          align: 'center',
          valign: 'center',
        });
      } catch {
        try {
          pdf.image(coverBuf, heroX, heroY, {
            fit: [heroW, heroH],
            align: 'center',
            valign: 'center',
          });
        } catch {
          // ignore invalid image buffer safely
        }
      }
    } else {
      pdf.save();
      pdf.fillOpacity(0.28).circle(heroX + heroW - 40, heroY + 60, 140).fill(accentHex);
      pdf.fillOpacity(0.18).circle(heroX + 60, heroY + heroH - 40, 120).fill('#10B981');
      pdf.restore();
    }

    // Voile sombre progressif sur la moitié inférieure pour garantir la lisibilité du texte SUR l'image
    pdf.save();
    pdf.fillOpacity(0.42).rect(heroX, heroY + heroH * 0.34, heroW, heroH * 0.28).fill('#071024');
    pdf.fillOpacity(0.88).rect(heroX, heroY + heroH * 0.56, heroW, heroH * 0.44).fill('#071024');
    pdf.restore();

    const textPadX = 28;
    const textW = heroW - textPadX * 2;
    const titleFontSize = 23;
    const subFontSize = 9.5;
    const authorFontSize = 11;

    const subH = coverSubtitle
      ? pdf.font(fonts.bold).fontSize(subFontSize).heightOfString(coverSubtitle.toUpperCase(), { width: textW }) + 8
      : 0;
    const titleH = pdf.font(fonts.bold).fontSize(titleFontSize).heightOfString(displayTitle, { width: textW });
    const authorH = coverAuthor ? 28 : 0;

    let textY = heroY + heroH - 26 - authorH - titleH - subH - 18;
    textY = Math.max(heroY + 28, textY);

    pdf.roundedRect(heroX + textPadX, textY, 52, 4, 2).fill('#10B981');
    textY += 14;

    if (coverSubtitle) {
      pdf
        .font(fonts.bold)
        .fontSize(subFontSize)
        .fillColor('#6EE7B7')
        .text(sanitizePdfText(coverSubtitle.toUpperCase()), heroX + textPadX, textY, {
          width: textW,
        });
      textY = pdf.y + 6;
    }

    pdf
      .font(fonts.bold)
      .fontSize(titleFontSize)
      .fillColor('#FFFFFF')
      .text(sanitizePdfText(displayTitle), heroX + textPadX, textY, {
        width: textW,
      });

    if (coverAuthor) {
      const ruleY = pdf.y + 10;
      pdf.save();
      pdf.strokeOpacity(0.28).moveTo(heroX + textPadX, ruleY).lineTo(heroX + textPadX + Math.min(200, textW), ruleY).lineWidth(0.8).strokeColor('#FFFFFF').stroke();
      pdf.restore();
      pdf
        .font(fonts.regular)
        .fontSize(authorFontSize)
        .fillColor('#E2E8F0')
        .text(`Préparé par : ${sanitizePdfText(coverAuthor)}`, heroX + textPadX, ruleY + 8, {
          width: textW,
        });
    }

    pdf.restore();

    pdf.y = heroY + heroH + 22;

    if (leadBlocks.length > 0) {
      for (const blk of leadBlocks) {
        if (blk.kind === 'p') {
          renderInlineText(blk.text, marginPt, contentWidth, {
            fontSize: baseFontSize * 0.96,
            color: textHex,
            align: 'left',
          });
          pdf.y += 6;
        } else if (blk.kind === 'quote') {
          renderInlineText(blk.text, marginPt + 12, contentWidth - 24, {
            fontSize: baseFontSize * 0.96,
            color: textHex,
            forceItalic: true,
          });
          pdf.y += 6;
        }
      }
    }
  };

  const drawSectionImageCard = (
    img: DocSectionImage,
    x: number,
    width: number,
    maxHeightPt = 132
  ) => {
    const pngBuf =
      getSectionImageBuffer(img.id, doc.userId) ||
      decodeDataUrlImage(img.dataUrl)?.buffer ||
      null;
    if (!pngBuf) return;

    const cardWidth = Math.min(width, Math.round(width * 0.78));
    const cardX = x + Math.round((width - cardWidth) / 2);
    const imgW = Math.max(120, cardWidth - 16);
    const imgH = Math.min(maxHeightPt, Math.round(imgW * 0.5625));
    const cardH = imgH + (img.caption ? 22 : 12);

    ensureSpace(cardH + 10, x, width);
    const cardY = pdf.y + 4;
    const imgX = cardX + Math.round((cardWidth - imgW) / 2);

    pdf.save();
    pdf.roundedRect(cardX, cardY, cardWidth, cardH, 6).fillAndStroke(cardSurfaceHex, borderHex);
    pdf.image(pngBuf, imgX, cardY + 6, {
      fit: [imgW, imgH],
      align: 'center',
      valign: 'center',
    });
    if (img.caption) {
      pdf
        .font(fonts.italic)
        .fontSize(baseFontSize * 0.76)
        .fillColor(mutedHex)
        .text(sanitizePdfText(img.caption), cardX + 8, cardY + imgH + 9, {
          width: cardWidth - 16,
          align: 'center',
          lineBreak: false,
          ellipsis: true,
        });
    }
    pdf.restore();
    pdf.y = cardY + cardH + 10;
  };

  const drawHeading2 = (
    text: string,
    x: number,
    width: number,
    inSidebar = false
  ): DocSectionImage | null => {
    const clean = stripInlineMarkdown(text);
    const hSize = inSidebar ? baseFontSize * 0.88 : baseFontSize * 1.15;
    const sectionImg = !inSidebar ? findSectionImageForHeading(text) : null;

    if (!inSidebar) {
      // Éviter d'isoler un titre ## seul en bas de page sans forcer un grand saut vide
      ensureSpace(58, x, width);
    }

    pdf.y += inSidebar ? 7 : 6;

    if (!inSidebar && settings.headingStyle === 'uppercase-accent') {
      pdf.font(fonts.bold).fontSize(hSize);
      const txtH = pdf.heightOfString(clean.toUpperCase(), { width: width - 14 });
      const boxH = txtH + 10;
      pdf.save();
      pdf.roundedRect(x, pdf.y, width, boxH, 3).fill(tintBg);
      pdf
        .font(fonts.bold)
        .fontSize(hSize)
        .fillColor(accentHex)
        .text(clean.toUpperCase(), x + 8, pdf.y + 5, { width: width - 16 });
      pdf.restore();
      pdf.y += 8;
    } else {
      pdf
        .font(fonts.bold)
        .fontSize(hSize)
        .fillColor(accentHex)
        .text(inSidebar ? clean.toUpperCase() : clean, x, pdf.y, { width });

      const borderThickness = !inSidebar && settings.headingStyle === 'bordered' ? 1.5 : 0.8;
      const borderColor = !inSidebar && settings.headingStyle === 'bordered' ? accentHex : '#CBD5E1';
      const ruleY = pdf.y + 3;
      pdf.moveTo(x, ruleY).lineTo(x + width, ruleY).lineWidth(borderThickness).strokeColor(borderColor).stroke();
      pdf.y = ruleY + 8;
    }

    return sectionImg;
  };

  const drawTableBlock = (headers: string[], rows: string[][], x: number, width: number) => {
    const colCount = Math.max(1, headers.length);
    const colWidth = width / colCount;
    const cellPadX = 6;
    const cellPadY = 5;
    const tblFontSize = baseFontSize * 0.88;

    const measureRowHeight = (cells: string[], isHeader: boolean) => {
      pdf.font(isHeader ? fonts.bold : fonts.regular).fontSize(tblFontSize);
      let maxH = 14;
      for (let c = 0; c < colCount; c++) {
        const val = stripInlineMarkdown(cells[c] || '');
        const h = pdf.heightOfString(val, { width: Math.max(20, colWidth - cellPadX * 2) });
        if (h > maxH) maxH = h;
      }
      return maxH + cellPadY * 2;
    };

    const drawHeaderRow = () => {
      const hHeight = measureRowHeight(headers, true);
      const rowY = pdf.y;
      const isMinimal = variant === 'facture-minimal';

      pdf.save();
      if (isMinimal) {
        pdf.rect(x, rowY, width, hHeight).fill(cardSurfaceHex);
        pdf.moveTo(x, rowY + hHeight).lineTo(x + width, rowY + hHeight).lineWidth(1.4).strokeColor(accentHex).stroke();
      } else {
        pdf.rect(x, rowY, width, hHeight).fill(accentHex);
      }

      pdf.font(fonts.bold).fontSize(tblFontSize).fillColor(isMinimal ? textHex : '#FFFFFF');
      headers.forEach((h, idx) => {
        pdf.text(
          stripInlineMarkdown(h).toUpperCase(),
          x + idx * colWidth + cellPadX,
          rowY + cellPadY,
          { width: Math.max(20, colWidth - cellPadX * 2), align: 'left' }
        );
      });
      pdf.restore();
      pdf.y = rowY + hHeight;
    };

    ensureSpace(measureRowHeight(headers, true) + 28, x, width);
    pdf.y += 4;
    drawHeaderRow();

    rows.forEach((row, rIdx) => {
      const rHeight = measureRowHeight(row, false);
      if (pdf.y + rHeight > maxY) {
        startNewPage(x);
        drawHeaderRow();
      }

      const rowY = pdf.y;
      const zebra = variant === 'facture-commercial' && rIdx % 2 === 1;
      pdf.save();
      pdf.rect(x, rowY, width, rHeight).fill(zebra ? cardSurfaceHex : pageBgHex);
      pdf.rect(x, rowY, width, rHeight).lineWidth(0.5).strokeColor(borderHex).stroke();

      pdf.font(fonts.regular).fontSize(tblFontSize).fillColor(textHex);
      for (let c = 0; c < colCount; c++) {
        pdf.text(
          stripInlineMarkdown(row[c] || ''),
          x + c * colWidth + cellPadX,
          rowY + cellPadY,
          { width: Math.max(20, colWidth - cellPadX * 2), align: 'left' }
        );
      }
      pdf.restore();
      pdf.y = rowY + rHeight;
    });

    pdf.y += 8;
  };

  const renderBlocksIntoColumn = (
    blocks: PdfBlock[],
    colX: number,
    colWidth: number,
    options: {
      inSidebar?: boolean;
      allowPageBreak?: boolean;
      startWithPageContent?: boolean;
    } = {}
  ) => {
    const inSidebar = Boolean(options.inSidebar);
    const allowPageBreak = options.allowPageBreak !== false;
    const textAlign = inSidebar ? 'left' : settings.textAlign;
    const fSize = inSidebar ? baseFontSize * 0.9 : baseFontSize;
    let hasPageContent = Boolean(options.startWithPageContent);
    let pendingSectionImg: DocSectionImage | null = null;
    const flushPendingSectionImg = () => {
      if (pendingSectionImg && !inSidebar) {
        drawSectionImageCard(pendingSectionImg, colX, colWidth, 132);
        pendingSectionImg = null;
        hasPageContent = true;
      }
    };

    for (const blk of blocks) {
      if (blk.kind === 'pagebreak') {
        flushPendingSectionImg();
        if (allowPageBreak && hasPageContent) {
          startNewPage(colX);
          hasPageContent = false;
        }
        continue;
      }

      if (blk.kind === 'hr') {
        flushPendingSectionImg();
        if (allowPageBreak) ensureSpace(16, colX, colWidth);
        pdf.y += 4;
        pdf.moveTo(colX, pdf.y).lineTo(colX + colWidth, pdf.y).lineWidth(0.7).strokeColor('#CBD5E1').stroke();
        pdf.y += 8;
        hasPageContent = true;
        continue;
      }

      if (blk.kind === 'h1') {
        flushPendingSectionImg();
        if (allowPageBreak && useSectionPageBreaks && hasPageContent) {
          startNewPage(colX);
        } else if (allowPageBreak) {
          ensureSpace(38, colX, colWidth);
        }
        pdf
          .font(fonts.bold)
          .fontSize(baseFontSize * 1.32)
          .fillColor(accentHex)
          .text(stripInlineMarkdown(blk.text), colX, pdf.y, { width: colWidth });
        pdf.y += 6;
        hasPageContent = true;
        continue;
      }

      if (blk.kind === 'h2') {
        flushPendingSectionImg();
        if (allowPageBreak && useSectionPageBreaks && hasPageContent) {
          startNewPage(colX);
        }
        pendingSectionImg = drawHeading2(blk.text, colX, colWidth, inSidebar);
        hasPageContent = true;
        continue;
      }

      if (blk.kind === 'h3') {
        if (allowPageBreak) ensureSpace(28, colX, colWidth);
        pdf.y += 4;
        pdf
          .font(fonts.bold)
          .fontSize(fSize * 1.04)
          .fillColor(textHex)
          .text(stripInlineMarkdown(blk.text), colX, pdf.y, { width: colWidth });
        pdf.y += 3;
        hasPageContent = true;
        continue;
      }

      if (blk.kind === 'quote') {
        const cleanQ = stripInlineMarkdown(blk.text);
        const qH = pdf.font(fonts.italic).fontSize(fSize).heightOfString(cleanQ, {
          width: colWidth - 20,
        });
        const boxH = qH + 14;
        if (allowPageBreak) ensureSpace(Math.min(boxH + 8, 120), colX, colWidth);
        const qY = pdf.y + 2;
        pdf.save();
        pdf.roundedRect(colX, qY, colWidth, boxH, 4).fill(tintBg);
        pdf.rect(colX, qY, 3.5, boxH).fill(accentHex);
        pdf.restore();
        pdf.y = qY + 7;
        renderInlineText(blk.text, colX + 12, colWidth - 20, {
          fontSize: fSize,
          color: textHex,
          align: 'left',
          forceItalic: true,
        });
        pdf.y = Math.max(pdf.y + 4, qY + boxH + 6);
        hasPageContent = true;
        continue;
      }

      if (blk.kind === 'table') {
        drawTableBlock(blk.headers, blk.rows, colX, colWidth);
        hasPageContent = true;
        continue;
      }

      if (blk.kind === 'ul' || blk.kind === 'ol') {
        blk.items.forEach((item, idx) => {
          const cleanHeight = pdf
            .font(fonts.regular)
            .fontSize(fSize)
            .heightOfString(stripInlineMarkdown(item), { width: colWidth - 14 });
          if (allowPageBreak) ensureSpace(Math.min(cleanHeight + 10, 80), colX, colWidth);
          const prefix = blk.kind === 'ol' ? `${idx + 1}.` : '•';
          const itemY = pdf.y;
          pdf
            .font(fonts.bold)
            .fontSize(fSize)
            .fillColor(accentHex)
            .text(prefix, colX + 2, itemY, { width: 12 });
          pdf.y = itemY;
          renderInlineText(item, colX + 14, colWidth - 14, {
            fontSize: fSize,
            color: textHex,
            align: textAlign,
          });
          pdf.y += 2;
        });
        pdf.y += 4;
        hasPageContent = true;
        continue;
      }

      if (blk.kind === 'p') {
        const cleanHeight = pdf
          .font(fonts.regular)
          .fontSize(fSize)
          .heightOfString(stripInlineMarkdown(blk.text), { width: colWidth });
        if (allowPageBreak) ensureSpace(Math.min(cleanHeight + 8, 90), colX, colWidth);
        renderInlineText(blk.text, colX, colWidth, {
          fontSize: fSize,
          color: textHex,
          align: textAlign,
        });
        pdf.y += 6;
        hasPageContent = true;
        flushPendingSectionImg();
      }
    }
    flushPendingSectionImg();
  };

  // CV Moderne : deux colonnes sur la première page (hors page de couverture dédiée)
  let renderedTwoColumnCv = false;
  if (variant === 'cv-modern' && !useCoverPage) {
    drawHeader();
    const sidebarBlocks: PdfBlock[] = [];
    const mainBlocks: PdfBlock[] = [];
    let target: 'sidebar' | 'main' = 'main';
    bodyBlocks.forEach((blk) => {
      if (blk.kind === 'h2') {
        target = isCvSidebarHeading(blk.text) ? 'sidebar' : 'main';
      }
      if (target === 'sidebar') sidebarBlocks.push(blk);
      else mainBlocks.push(blk);
    });

    if (sidebarBlocks.length > 0) {
      renderedTwoColumnCv = true;
      const colStartY = pdf.y;
      const sidebarWidth = Math.round(contentWidth * 0.34);
      const gap = 16;
      const mainX = marginPt + sidebarWidth + gap;
      const mainWidth = contentWidth - sidebarWidth - gap;

      const sidebarMaxH = Math.min(maxY - colStartY, 460);
      pdf.save();
      pdf.roundedRect(marginPt, colStartY, sidebarWidth, sidebarMaxH, 6).fillAndStroke(tintBg, tintBorder);
      pdf.restore();

      pdf.y = colStartY + 8;
      renderBlocksIntoColumn(sidebarBlocks, marginPt + 10, sidebarWidth - 20, {
        inSidebar: true,
        allowPageBreak: false,
      });

      pdf.switchToPage(0);
      pdf.y = colStartY;
      renderBlocksIntoColumn(mainBlocks, mainX, mainWidth, {
        inSidebar: false,
        allowPageBreak: true,
        startWithPageContent: false,
      });
    }
  }

  if (!renderedTwoColumnCv) {
    if (useCoverPage && bodyBlocks.length > 0) {
      const firstSectionIdx = bodyBlocks.findIndex(
        (b) => b.kind === 'h2' || b.kind === 'h1' || b.kind === 'pagebreak'
      );
      const leadBlocks = firstSectionIdx === -1 ? [] : bodyBlocks.slice(0, firstSectionIdx);
      const remainingBlocks = firstSectionIdx === -1 ? bodyBlocks : bodyBlocks.slice(firstSectionIdx);

      drawCoverPage(leadBlocks);
      if (remainingBlocks.length > 0) {
        startNewPage(marginPt);
        renderBlocksIntoColumn(remainingBlocks, marginPt, contentWidth, {
          inSidebar: false,
          allowPageBreak: true,
          startWithPageContent: false,
        });
      }
    } else {
      drawHeader();
      if (coverSectionImage) {
        drawSectionImageCard(coverSectionImage, marginPt, contentWidth, 120);
      }
      renderBlocksIntoColumn(bodyBlocks, marginPt, contentWidth, {
        inSidebar: false,
        allowPageBreak: true,
        startWithPageContent: false,
      });
    }
  }

  // Pied de page & numérotation sur toutes les pages générées
  const range = pdf.bufferedPageRange();
  const totalPages = range.count;
  const showNumbers = settings.showPageNumbers !== false;

  for (let p = 0; p < totalPages; p++) {
    pdf.switchToPage(range.start + p);
    const savedTop = pdf.page.margins.top;
    const savedBottom = pdf.page.margins.bottom;
    pdf.page.margins.top = 0;
    pdf.page.margins.bottom = 0;

    const footerY = pageHeight - Math.max(22, marginPt - 18);
    const isCoverPageNum = useCoverPage && p === 0;

    pdf.save();
    pdf
      .moveTo(marginPt, footerY - 6)
      .lineTo(marginPt + contentWidth, footerY - 6)
      .lineWidth(0.5)
      .strokeColor(borderHex)
      .stroke();

    if (!isCoverPageNum) {
      pdf
        .font(fonts.regular)
        .fontSize(7.8)
        .fillColor(mutedHex)
        .text(displayTitle, marginPt, footerY, {
          width: contentWidth * 0.68,
          lineBreak: false,
          ellipsis: true,
        });
    }

    if (showNumbers) {
      pdf
        .font(fonts.bold)
        .fontSize(7.8)
        .fillColor(mutedHex)
        .text(`Page ${p + 1} / ${totalPages}`, marginPt, footerY, {
          width: contentWidth,
          align: 'right',
          lineBreak: false,
        });
    }
    pdf.restore();

    pdf.page.margins.top = savedTop;
    pdf.page.margins.bottom = savedBottom;
  }

  const buffer = await new Promise<Buffer>((resolve, reject) => {
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', (err) => reject(err));
    pdf.end();
  });

  return { buffer, pageCount: totalPages };
}
