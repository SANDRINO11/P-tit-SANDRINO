import fs from 'node:fs';
import path from 'node:path';
import { resolveDataDirPath, resolveDataFilePath } from './runtimePaths.js';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  DEFAULT_DOC_PRESENTATION_MODELS,
  DocCustomizationSettings,
  DocExportFormat,
  DocFileExportRecord,
  DocPdfFormat,
  DocPresentationModel,
  DocSectionImage,
  GeneratedDocument,
  getDefaultCustomizationForDoc,
  inferDocVisualFamily,
  resolveReadableDocTextColor,
  shouldUseCoverPage,
  shouldUseSectionPageBreaks,
} from '../src/types/sandrino.js';
import {
  buildCompositeCoverPngBuffer,
  decodeDataUrlImage,
  getSectionImageBinary,
  getSectionImageBuffer,
} from './docImagesEngine.js';

const EXTRA_EXPORTS_META_FILE = resolveDataFilePath('.sandrino-doc-exports-extra.json');
const PRIVATE_EXTRA_EXPORTS_DIR = resolveDataDirPath('.sandrino-private-doc-exports');

function ensurePrivateDir(): void {
  if (!fs.existsSync(PRIVATE_EXTRA_EXPORTS_DIR)) {
    fs.mkdirSync(PRIVATE_EXTRA_EXPORTS_DIR, { recursive: true, mode: 0o700 });
  }
}

function resolvePrivateExportPath(relativeStoragePath: string): string | null {
  if (!relativeStoragePath) return null;
  const resolved = path.resolve(PRIVATE_EXTRA_EXPORTS_DIR, relativeStoragePath);
  if (!resolved.startsWith(`${PRIVATE_EXTRA_EXPORTS_DIR}${path.sep}`)) {
    return null;
  }
  return resolved;
}

function readExtraExportsStore(): DocFileExportRecord[] {
  try {
    if (fs.existsSync(EXTRA_EXPORTS_META_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(EXTRA_EXPORTS_META_FILE, 'utf-8'));
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // ignore
  }
  return [];
}

function writeExtraExportsStore(items: DocFileExportRecord[]): void {
  try {
    fs.writeFileSync(EXTRA_EXPORTS_META_FILE, JSON.stringify(items), 'utf-8');
  } catch {
    // non-fatal
  }
}

let extraExportsStore: DocFileExportRecord[] = readExtraExportsStore();

function sanitizeFilenameSegment(input: string, maxLen = 44): string {
  const normalized = (input || 'Document')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  return normalized ? normalized.slice(0, maxLen) : 'Document';
}

export function buildExportFileName(
  doc: Pick<GeneratedDocument, 'templateId' | 'templateName' | 'title' | 'sourceData'>,
  format: Exclude<DocExportFormat, 'pdf'>
): string {
  const detail = sanitizeFilenameSegment(doc.title || doc.templateName || 'Document', 48);
  return `${detail}.${format}`;
}

function stripInlineMd(text: string): string {
  return (text || '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1');
}

function isExplicitPageBreakLine(line: string): boolean {
  return /^(<!--\s*PAGEBREAK\s*-->|---PAGE---)$/i.test(line.trim());
}

function normalizeHeadingMatch(s: string): string {
  return stripInlineMd(s)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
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

function parseInlineRuns(
  text: string,
  sizeHalfPt: number,
  fontName: string,
  baseColor = '1E293B',
  forceItalics = false
): TextRun[] {
  const normalized = (text || '').replace(/`([^`]+)`/g, '$1');
  const parts = normalized.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  const runs: TextRun[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      runs.push(
        new TextRun({
          text: part.slice(2, -2),
          bold: true,
          italics: forceItalics || undefined,
          size: sizeHalfPt,
          font: fontName,
          color: baseColor,
        })
      );
    } else if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      runs.push(
        new TextRun({
          text: part.slice(1, -1),
          italics: true,
          size: sizeHalfPt,
          font: fontName,
          color: baseColor,
        })
      );
    } else {
      runs.push(
        new TextRun({
          text: part,
          italics: forceItalics || undefined,
          size: sizeHalfPt,
          font: fontName,
          color: baseColor,
        })
      );
    }
  }
  return runs.length > 0 ? runs : [new TextRun({ text: '', size: sizeHalfPt, font: fontName })];
}

function parseSafeLogoDataUrl(dataUrl?: string): { buffer: Buffer; type: 'png' | 'jpg' } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length === 0 || buf.length > 2 * 1024 * 1024) return null;
  return {
    buffer: buf,
    type: match[1] === 'png' ? 'png' : 'jpg',
  };
}

export function generateDocumentTxtBuffer(doc: GeneratedDocument): Buffer {
  const settings: DocCustomizationSettings = {
    ...getDefaultCustomizationForDoc(doc.templateId, doc.categoryId),
    ...(doc.presentationSettings || {}),
  };

  const lines: string[] = [];
  lines.push((doc.title || doc.templateName).toUpperCase());
  lines.push('='.repeat(Math.min(72, Math.max(24, (doc.title || doc.templateName).length))));

  const authorBits = [
    settings.authorName,
    settings.authorEmail,
    settings.authorPhone,
    settings.authorAddress,
  ]
    .map((x) => (x || '').trim())
    .filter(Boolean);

  if (authorBits.length > 0) {
    lines.push(`Auteur / Émetteur : ${authorBits.join(' · ')}`);
  }
  lines.push(`Type : ${doc.templateName} (${doc.categoryName})`);
  lines.push('');

  const body = (doc.generatedContent || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((rawLine) => {
      const t = rawLine.trim();
      if (isExplicitPageBreakLine(t)) return '\n' + '='.repeat(40) + '\n';
      if (t.startsWith('# ')) return `\n${stripInlineMd(t.slice(2)).toUpperCase()}\n`;
      if (t.startsWith('## ')) return `\n${stripInlineMd(t.slice(3)).toUpperCase()}\n${'-'.repeat(32)}`;
      if (t.startsWith('### ')) return `\n${stripInlineMd(t.slice(4))}`;
      if (t.startsWith('>')) return `  "${stripInlineMd(t.replace(/^>\s?/, ''))}"`;
      if (/^[-*]\s+/.test(t)) return `• ${stripInlineMd(t.replace(/^[-*]\s+/, ''))}`;
      return stripInlineMd(rawLine);
    })
    .join('\n');

  lines.push(body.trim());

  if (doc.disclaimerNote) {
    lines.push('');
    lines.push('---');
    lines.push(`Note : ${doc.disclaimerNote}`);
  }

  return Buffer.from(lines.join('\n'), 'utf-8');
}

export async function generateDocumentDocxBuffer(params: {
  doc: GeneratedDocument;
  presentationModel?: DocPresentationModel | null;
}): Promise<Buffer> {
  const { doc, presentationModel } = params;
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

  const accentHex = (settings.accentColor || resolvedModel.defaultAccentColor || '#0B1730')
    .replace('#', '')
    .toUpperCase();
  const safeAccent = /^[0-9A-F]{6}$/.test(accentHex) ? accentHex : '0B1730';

  const rawPageBg = (settings.pageBackgroundColor || '#FFFFFF').replace('#', '').toUpperCase();
  const safePageBg = /^[0-9A-F]{6}$/.test(rawPageBg) ? rawPageBg : 'FFFFFF';
  const safeText = resolveReadableDocTextColor(`#${safePageBg}`, settings.textColor)
    .replace('#', '')
    .toUpperCase();

  const fontName =
    settings.fontFamily === 'serif' || settings.fontFamily === 'editorial'
      ? 'Georgia'
      : 'Calibri';

  const bodySizeHalfPt =
    settings.fontSize === 'compact' ? 20 : settings.fontSize === 'comfortable' ? 24 : 22;

  const lineTwips =
    settings.lineSpacing === 'compact' ? 250 : settings.lineSpacing === 'relaxed' ? 340 : 288;

  const marginTwips =
    settings.margins === 'narrow' ? 720 : settings.margins === 'wide' ? 1440 : 1080;

  const alignment =
    settings.textAlign === 'justify' ? AlignmentType.JUSTIFIED : AlignmentType.LEFT;

  const children: Array<Paragraph | Table> = [];

  const showSectionImages =
    settings.includeSectionImages !== false &&
    Array.isArray(doc.sectionImages) &&
    doc.sectionImages.length > 0;
  const coverImage = showSectionImages && doc.sectionImages
    ? doc.sectionImages.find(
        (img) => img.sectionHeading === '__COVER__' || img.sectionIndex < 0
      ) || doc.sectionImages[0]
    : null;
  const matchedImgIds = new Set<string>(coverImage ? [coverImage.id] : []);

  if (useCoverPage) {
    const coverBinary = coverImage
      ? getSectionImageBinary(coverImage.id, doc.userId) ||
        decodeDataUrlImage(coverImage.dataUrl)
      : null;
    const coverSubtitle =
      (settings.coverSubtitle || '').trim() ||
      [doc.categoryName, doc.templateName].filter(Boolean).join(' · ');
    const coverAuthor =
      (settings.coverAuthor || '').trim() ||
      (settings.authorName || '').trim() ||
      (doc.userName || '').trim();

    let compositeCoverPng: Buffer | null = null;
    try {
      compositeCoverPng = buildCompositeCoverPngBuffer({
        coverBuf: coverBinary?.buffer || null,
        coverMimeType: coverBinary?.mimeType || 'image/png',
        title: doc.title || doc.templateName,
        subtitle: coverSubtitle,
        author: coverAuthor,
        accentHex: `#${safeAccent}`,
      });
    } catch {
      compositeCoverPng = coverBinary?.buffer || null;
    }

    if (compositeCoverPng && compositeCoverPng.length > 0) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 320, after: 320 },
          children: [
            new ImageRun({
              data: compositeCoverPng,
              type: coverBinary?.mimeType === 'image/jpeg' && compositeCoverPng === coverBinary.buffer ? 'jpg' : 'png',
              transformation: { width: 580, height: 348 },
            }),
          ],
        })
      );
    } else {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 420, after: 140 },
          children: [
            new TextRun({
              text: (doc.title || doc.templateName).toUpperCase(),
              bold: true,
              size: 40,
              color: safeAccent,
              font: fontName,
            }),
          ],
        }),
        ...(coverSubtitle
          ? [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 60, after: 120 },
                children: [
                  new TextRun({
                    text: coverSubtitle,
                    size: 24,
                    color: '475569',
                    font: fontName,
                  }),
                ],
              }),
            ]
          : []),
        ...(coverAuthor
          ? [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 60, after: 280 },
                children: [
                  new TextRun({
                    text: `Préparé par : ${coverAuthor}`,
                    italics: true,
                    size: 22,
                    color: '0F172A',
                    font: fontName,
                  }),
                ],
              }),
            ]
          : [])
      );
    }
  } else {
    // En-tête propre sans sous-titre ni nom d'auteur
    children.push(
      new Paragraph({
        spacing: { before: 0, after: 200 },
        border: {
          bottom: {
            color: safeAccent,
            space: 6,
            style: BorderStyle.SINGLE,
            size: 14,
          },
        },
        children: [
          new TextRun({
            text: doc.title || doc.templateName,
            bold: true,
            size: bodySizeHalfPt + 12,
            font: fontName,
            color: safeAccent,
          }),
        ],
      })
    );
    if (coverImage) {
      const covBuf =
        getSectionImageBuffer(coverImage.id, doc.userId) ||
        decodeDataUrlImage(coverImage.dataUrl)?.buffer ||
        null;
      if (covBuf) {
        const covImgType: 'png' | 'jpg' =
          covBuf[0] === 0x89 && covBuf[1] === 0x50 && covBuf[2] === 0x4e && covBuf[3] === 0x47
            ? 'png'
            : 'jpg';
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 80, after: 200 },
            children: [
              new ImageRun({
                data: covBuf,
                type: covImgType,
                transformation: { width: 480, height: 270 },
              }),
            ],
          })
        );
      }
    }
  }

  const findSectionImage = (headingText: string): DocSectionImage | null => {
    if (!showSectionImages || !doc.sectionImages) return null;
    const norm = normalizeHeadingMatch(headingText);
    const exact = doc.sectionImages.find(
      (img) =>
        img.sectionHeading !== '__COVER__' &&
        img.sectionIndex >= 0 &&
        !matchedImgIds.has(img.id) &&
        normalizeHeadingMatch(img.sectionHeading) === norm
    );
    if (exact) {
      matchedImgIds.add(exact.id);
      return exact;
    }
    const partial = doc.sectionImages.find((img) => {
      if (img.sectionHeading === '__COVER__' || img.sectionIndex < 0) return false;
      if (matchedImgIds.has(img.id)) return false;
      const imgNorm = normalizeHeadingMatch(img.sectionHeading);
      return imgNorm.length > 3 && (norm.includes(imgNorm) || imgNorm.includes(norm));
    });
    if (partial) {
      matchedImgIds.add(partial.id);
      return partial;
    }
    return null;
  };

  // Markdown lines conversion
  const lines = (doc.generatedContent || '').replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  let skippedLeadH1 = false;
  let seenAnySectionOrBodyAfterCover = !useCoverPage;
  let pendingPageBreak = false;
  let h2RenderedCount = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }

    if (isExplicitPageBreakLine(trimmed)) {
      pendingPageBreak = true;
      i++;
      continue;
    }

    if (/^---+$/.test(trimmed) || /^\*\*\*+$/.test(trimmed)) {
      children.push(
        new Paragraph({
          spacing: { before: 120, after: 120 },
          border: {
            bottom: { color: 'CBD5E1', space: 4, style: BorderStyle.SINGLE, size: 4 },
          },
          children: [],
        })
      );
      i++;
      continue;
    }

    if (trimmed.startsWith('# ')) {
      const h1Text = stripInlineMd(trimmed.slice(2).trim());
      if (!skippedLeadH1) {
        skippedLeadH1 = true;
        i++;
        continue;
      }
      const needBreak = pendingPageBreak || !seenAnySectionOrBodyAfterCover || useSectionPageBreaks;
      pendingPageBreak = false;
      seenAnySectionOrBodyAfterCover = true;
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          pageBreakBefore: needBreak,
          spacing: { before: 240, after: 100 },
          children: [
            new TextRun({
              text: h1Text,
              bold: true,
              size: bodySizeHalfPt + 8,
              font: fontName,
              color: safeAccent,
            }),
          ],
        })
      );
      i++;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      const h2Text = stripInlineMd(trimmed.slice(3).trim());
      const needBreak =
        pendingPageBreak ||
        (useCoverPage && !seenAnySectionOrBodyAfterCover) ||
        (useSectionPageBreaks && h2RenderedCount > 0);
      pendingPageBreak = false;
      seenAnySectionOrBodyAfterCover = true;
      h2RenderedCount++;

      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          pageBreakBefore: needBreak,
          spacing: { before: needBreak ? 40 : 220, after: 110 },
          border:
            settings.headingStyle !== 'standard'
              ? {
                  bottom: {
                    color: safeAccent,
                    space: 4,
                    style: BorderStyle.SINGLE,
                    size: 6,
                  },
                }
              : undefined,
          children: [
            new TextRun({
              text: settings.headingStyle === 'uppercase-accent' ? h2Text.toUpperCase() : h2Text,
              bold: true,
              size: bodySizeHalfPt + 5,
              font: fontName,
              color: safeAccent,
            }),
          ],
        })
      );

      const secImg = findSectionImage(h2Text);
      if (secImg) {
        const secBuf =
          getSectionImageBuffer(secImg.id, doc.userId) ||
          decodeDataUrlImage(secImg.dataUrl)?.buffer ||
          null;
        if (secBuf) {
          const secImgType: 'png' | 'jpg' =
            secBuf[0] === 0x89 && secBuf[1] === 0x50 && secBuf[2] === 0x4e && secBuf[3] === 0x47
              ? 'png'
              : 'jpg';
          children.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 80, after: secImg.caption ? 40 : 140 },
              children: [
                new ImageRun({
                  data: secBuf,
                  type: secImgType,
                  transformation: { width: 450, height: 253 },
                }),
              ],
            })
          );
          if (secImg.caption) {
            children.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 160 },
                children: [
                  new TextRun({
                    text: secImg.caption,
                    italics: true,
                    size: Math.max(16, bodySizeHalfPt - 4),
                    font: fontName,
                    color: '475569',
                  }),
                ],
              })
            );
          }
        }
      }

      i++;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      const needBreak = pendingPageBreak;
      pendingPageBreak = false;
      seenAnySectionOrBodyAfterCover = true;
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_3,
          pageBreakBefore: needBreak,
          spacing: { before: 160, after: 60 },
          children: [
            new TextRun({
              text: stripInlineMd(trimmed.slice(4).trim()),
              bold: true,
              size: bodySizeHalfPt + 2,
              font: fontName,
              color: safeText,
            }),
          ],
        })
      );
      i++;
      continue;
    }

    // Blockquote callout
    if (trimmed.startsWith('>')) {
      const qLines: string[] = [];
      let j = i;
      while (j < lines.length && lines[j].trim().startsWith('>')) {
        qLines.push(lines[j].trim().replace(/^>\s?/, ''));
        j++;
      }
      const needBreak = pendingPageBreak;
      pendingPageBreak = false;
      children.push(
        new Paragraph({
          pageBreakBefore: needBreak,
          indent: { left: 260, right: 160 },
          spacing: { before: 80, after: 120, line: lineTwips },
          border: {
            left: {
              color: safeAccent,
              space: 10,
              style: BorderStyle.SINGLE,
              size: 16,
            },
          },
          shading: { fill: 'F8FAFC' },
          children: parseInlineRuns(qLines.join(' '), bodySizeHalfPt, fontName, safeText, true),
        })
      );
      i = j;
      continue;
    }

    // Markdown table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableDividerLine(lines[i + 1])) {
      const headers = parseTableCells(trimmed);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && lines[j].trim().includes('|') && lines[j].trim() !== '') {
        rows.push(parseTableCells(lines[j]));
        j++;
      }

      const headerRow = new TableRow({
        children: headers.map(
          (h) =>
            new TableCell({
              shading: { fill: safeAccent },
              children: [
                new Paragraph({
                  spacing: { before: 60, after: 60 },
                  children: [
                    new TextRun({
                      text: stripInlineMd(h),
                      bold: true,
                      color: 'FFFFFF',
                      size: bodySizeHalfPt - 2,
                      font: fontName,
                    }),
                  ],
                }),
              ],
            })
        ),
      });

      const bodyRows = rows.map(
        (r) =>
          new TableRow({
            children: headers.map(
              (_, cIdx) =>
                new TableCell({
                  children: [
                    new Paragraph({
                      spacing: { before: 50, after: 50 },
                      children: parseInlineRuns(
                        r[cIdx] || '',
                        bodySizeHalfPt - 2,
                        fontName,
                        safeText
                      ),
                    }),
                  ],
                })
            ),
          })
      );

      pendingPageBreak = false;
      seenAnySectionOrBodyAfterCover = true;
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [headerRow, ...bodyRows],
        })
      );
      children.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
      i = j;
      continue;
    }

    // Bullet list
    if (/^[-*]\s+/.test(trimmed)) {
      const itemText = trimmed.replace(/^[-*]\s+/, '');
      const needBreak = pendingPageBreak;
      pendingPageBreak = false;
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          pageBreakBefore: needBreak,
          alignment,
          spacing: { after: 60, line: lineTwips },
          children: parseInlineRuns(itemText, bodySizeHalfPt, fontName, safeText),
        })
      );
      i++;
      continue;
    }

    // Numbered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const needBreak = pendingPageBreak;
      pendingPageBreak = false;
      children.push(
        new Paragraph({
          pageBreakBefore: needBreak,
          alignment,
          spacing: { after: 60, line: lineTwips },
          indent: { left: 360 },
          children: parseInlineRuns(trimmed, bodySizeHalfPt, fontName, safeText),
        })
      );
      i++;
      continue;
    }

    const needBreak = pendingPageBreak;
    pendingPageBreak = false;
    children.push(
      new Paragraph({
        pageBreakBefore: needBreak,
        alignment,
        spacing: { after: 110, line: lineTwips },
        children: parseInlineRuns(trimmed, bodySizeHalfPt, fontName, safeText),
      })
    );
    i++;
  }

  const wordDoc = new Document({
    creator: 'SANDRINO DOCS',
    title: doc.title || doc.templateName,
    description: `${doc.templateName} — ${doc.categoryName}`,
    background: safePageBg !== 'FFFFFF' ? { color: safePageBg } : undefined,
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: marginTwips,
              right: marginTwips,
              bottom: marginTwips,
              left: marginTwips,
            },
          },
        },
        footers:
          settings.showPageNumbers !== false
            ? {
                default: new Footer({
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [
                        new TextRun({
                          text: `${doc.title || doc.templateName}  ·  Page `,
                          size: 16,
                          font: fontName,
                          color: '64748B',
                        }),
                        new TextRun({
                          children: [PageNumber.CURRENT],
                          size: 16,
                          font: fontName,
                          color: '64748B',
                        }),
                        new TextRun({
                          text: ' / ',
                          size: 16,
                          font: fontName,
                          color: '64748B',
                        }),
                        new TextRun({
                          children: [PageNumber.TOTAL_PAGES],
                          size: 16,
                          font: fontName,
                          color: '64748B',
                        }),
                      ],
                    }),
                  ],
                }),
              }
            : undefined,
        children,
      },
    ],
  });

  return await Packer.toBuffer(wordDoc);
}

export async function createAndStoreExtraDocExport(params: {
  doc: GeneratedDocument;
  userId: string;
  format: 'docx' | 'txt';
  pageFormat?: DocPdfFormat;
  presentationModel?: DocPresentationModel | null;
}): Promise<DocFileExportRecord> {
  const { doc, userId, format, pageFormat, presentationModel } = params;
  const buffer =
    format === 'docx'
      ? await generateDocumentDocxBuffer({ doc, presentationModel })
      : generateDocumentTxtBuffer(doc);

  const mimeType =
    format === 'docx'
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : 'text/plain; charset=utf-8';

  const exportId = `docexp-${format}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const fileName = buildExportFileName(doc, format);
  const safeUserFolder = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const relativeStoragePath = `${safeUserFolder}/${exportId}.${format}`;
  const absPath = resolvePrivateExportPath(relativeStoragePath);

  if (!absPath) {
    throw new Error('Chemin de stockage invalide.');
  }

  ensurePrivateDir();
  fs.mkdirSync(path.dirname(absPath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(absPath, buffer, { mode: 0o600 });

  if (!fs.existsSync(absPath) || fs.statSync(absPath).size === 0) {
    throw new Error(`Le fichier ${format.toUpperCase()} généré est introuvable sur le serveur.`);
  }

  const now = new Date().toISOString();
  const record: DocFileExportRecord = {
    id: exportId,
    generatedDocId: doc.id,
    userId,
    userEmail: doc.userEmail,
    userName: doc.userName,
    templateId: doc.templateId,
    templateName: doc.templateName,
    categoryName: doc.categoryName,
    documentName: doc.title || doc.templateName,
    format,
    fileName,
    mimeType,
    pageFormat,
    fileSize: buffer.length,
    storagePath: relativeStoragePath,
    docCreatedAt: doc.createdAt,
    docUpdatedAt: doc.updatedAt || doc.createdAt,
    exportedAt: now,
  };

  extraExportsStore = [record, ...extraExportsStore];
  writeExtraExportsStore(extraExportsStore);
  return record;
}

export function listMemberExtraExports(userId: string): DocFileExportRecord[] {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) return [];
  // Ne jamais renvoyer un fichier inexistant sur le disque
  return extraExportsStore
    .filter((r) => {
      if (r.userId !== cleanUserId) return false;
      const abs = resolvePrivateExportPath(r.storagePath);
      return Boolean(abs && fs.existsSync(abs));
    })
    .sort((a, b) => b.exportedAt.localeCompare(a.exportedAt));
}

export function getAuthorizedExtraExportFile(
  exportId: string,
  userId: string
): {
  status: 200 | 403 | 404;
  error?: string;
  record?: DocFileExportRecord;
  buffer?: Buffer;
} {
  const record = extraExportsStore.find((r) => r.id === exportId);
  if (!record) {
    return { status: 404, error: 'Fichier exporté introuvable.' };
  }
  if (record.userId !== userId) {
    return {
      status: 403,
      error: 'Accès refusé : ce fichier appartient à un autre compte membre.',
    };
  }
  const absPath = resolvePrivateExportPath(record.storagePath);
  if (!absPath || !fs.existsSync(absPath)) {
    return {
      status: 404,
      error: "Ce fichier n'existe plus sur le serveur. Relance une exportation depuis le document.",
    };
  }
  return {
    status: 200,
    record,
    buffer: fs.readFileSync(absPath),
  };
}

export function deleteExtraExportById(exportId: string, userId: string): boolean {
  const record = extraExportsStore.find((r) => r.id === exportId);
  if (!record) return true;
  if (record.userId !== userId) return false;
  const absPath = resolvePrivateExportPath(record.storagePath);
  if (absPath && fs.existsSync(absPath)) {
    try {
      fs.unlinkSync(absPath);
    } catch {
      // non-fatal
    }
  }
  extraExportsStore = extraExportsStore.filter((r) => r.id !== exportId);
  writeExtraExportsStore(extraExportsStore);
  return true;
}

export function deleteExtraExportsForDoc(generatedDocId: string, userId: string): number {
  const linked = extraExportsStore.filter(
    (r) => r.generatedDocId === generatedDocId && r.userId === userId
  );
  for (const rec of linked) {
    const absPath = resolvePrivateExportPath(rec.storagePath);
    if (absPath && fs.existsSync(absPath)) {
      try {
        fs.unlinkSync(absPath);
      } catch {
        // non-fatal
      }
    }
  }
  if (linked.length > 0) {
    extraExportsStore = extraExportsStore.filter(
      (r) => !(r.generatedDocId === generatedDocId && r.userId === userId)
    );
    writeExtraExportsStore(extraExportsStore);
  }
  return linked.length;
}
