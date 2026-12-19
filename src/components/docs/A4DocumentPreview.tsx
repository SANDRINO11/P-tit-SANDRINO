import React, { useMemo, useState } from 'react';
import {
  DEFAULT_DOC_PRESENTATION_MODELS,
  DocCustomizationSettings,
  DocPresentationModel,
  DocSectionImage,
  inferDocVisualFamily,
  isCoverSectionImage,
  isDarkHexColor,
  resolveReadableDocTextColor,
  selectCoverSectionImage,
  shouldUseCoverPage,
  shouldUseSectionPageBreaks,
} from '../../types/sandrino';
import { Maximize2, Minimize2 } from 'lucide-react';

interface A4DocumentPreviewProps {
  title: string;
  content: string;
  templateId: string;
  templateName: string;
  categoryId?: string;
  categoryName: string;
  presentationModel?: DocPresentationModel | null;
  settings: DocCustomizationSettings;
  sectionImages?: DocSectionImage[];
  userId?: string;
  createdAt?: string;
}

type DocBlock =
  | { kind: 'pagebreak' }
  | { kind: 'h1'; text: string; weight: number }
  | { kind: 'h2'; text: string; weight: number }
  | { kind: 'h3'; text: string; weight: number }
  | { kind: 'hr'; weight: number }
  | { kind: 'quote'; text: string; weight: number }
  | { kind: 'ul'; items: string[]; weight: number }
  | { kind: 'ol'; items: string[]; weight: number }
  | { kind: 'table'; headers: string[]; rows: string[][]; weight: number }
  | { kind: 'section-image'; image: DocSectionImage; weight: number }
  | { kind: 'p'; text: string; weight: number };

interface RenderedPage {
  kind: 'cover' | 'content';
  blocks: DocBlock[];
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

function normalizeHeadingMatch(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/\*\*|__|\*|_|`/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function estimateLines(text: string, charsPerLine = 74): number {
  return text.split('\n').reduce((acc, part) => {
    const len = part.trim().length;
    return acc + Math.max(1, Math.ceil(len / charsPerLine));
  }, 0);
}

function parseMarkdownToBlocks(content: string): DocBlock[] {
  const lines = (content || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: DocBlock[] = [];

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
      blocks.push({ kind: 'hr', weight: 14 });
      i++;
      continue;
    }

    if (line.startsWith('# ')) {
      const text = line.slice(2).trim();
      blocks.push({ kind: 'h1', text, weight: 46 + estimateLines(text, 44) * 18 });
      i++;
      continue;
    }

    if (line.startsWith('## ')) {
      const text = line.slice(3).trim();
      blocks.push({ kind: 'h2', text, weight: 38 + estimateLines(text, 55) * 15 });
      i++;
      continue;
    }

    if (line.startsWith('### ')) {
      const text = line.slice(4).trim();
      blocks.push({ kind: 'h3', text, weight: 28 + estimateLines(text, 62) * 14 });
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
      const text = qLines.join('\n').trim();
      blocks.push({ kind: 'quote', text, weight: 26 + estimateLines(text, 66) * 19 });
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
      blocks.push({
        kind: 'table',
        headers,
        rows,
        weight: 46 + rows.length * 32,
      });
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
      const weight = items.reduce((s, item) => s + estimateLines(item, 68) * 18 + 6, 12);
      blocks.push({ kind: 'ul', items, weight });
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
      const weight = items.reduce((s, item) => s + estimateLines(item, 68) * 18 + 6, 12);
      blocks.push({ kind: 'ol', items, weight });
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
      !(lines[j].includes('|') && j + 1 < lines.length && isTableDividerLine(lines[j + 1]))
    ) {
      paraLines.push(lines[j].trim());
      j++;
    }
    const text = paraLines.join('\n');
    blocks.push({ kind: 'p', text, weight: 14 + estimateLines(text, 74) * 19 });
    i = j;
  }

  return blocks;
}

function renderInlineSegments(text: string): React.ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\[À compléter[^\]]*\])/g;
  const parts = (text || '').split(tokenRegex);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <span key={idx} className="font-semibold text-slate-900">
          {part.slice(1, -1)}
        </span>
      );
    }
    if (part.startsWith('[À compléter') && part.endsWith(']')) {
      return (
        <span
          key={idx}
          className="inline-block px-1.5 py-0.5 mx-0.5 rounded bg-amber-100 text-amber-900 font-semibold text-[0.88em] border border-amber-300"
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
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

function getBlockWeight(blk: DocBlock): number {
  return blk.kind === 'pagebreak' ? 0 : blk.weight;
}

function paginateBlocks(blocks: DocBlock[], capacityPerPage: number): DocBlock[][] {
  const clean = blocks.filter((b) => b.kind !== 'pagebreak');
  if (clean.length === 0) return [];
  const pages: DocBlock[][] = [];
  let current: DocBlock[] = [];
  let used = 0;

  clean.forEach((blk, idx) => {
    const blkWeight = getBlockWeight(blk);
    const nextBlk = clean[idx + 1];
    const nextWeight = nextBlk ? getBlockWeight(nextBlk) : 0;

    // Évite uniquement qu'un titre ## reste orphelin tout seul en bas de page
    const extraLookahead =
      blk.kind === 'h2' && nextBlk
        ? Math.min(nextWeight, nextBlk.kind === 'section-image' ? 140 : 95)
        : 0;

    if (current.length > 0 && used + blkWeight + extraLookahead > capacityPerPage) {
      pages.push(current);
      current = [blk];
      used = blkWeight;
    } else {
      current.push(blk);
      used += blkWeight;
    }
  });

  if (current.length > 0) {
    pages.push(current);
  }
  return pages;
}

function splitAndPaginateSections(
  blocks: DocBlock[],
  pageCapacity: number,
  firstPageCapacity: number,
  useSectionBreaks: boolean
): DocBlock[][] {
  const groups: DocBlock[][] = [];
  let currentGroup: DocBlock[] = [];

  for (const blk of blocks) {
    if (blk.kind === 'pagebreak') {
      if (currentGroup.length > 0) {
        groups.push(currentGroup);
        currentGroup = [];
      }
      continue;
    }
    if (useSectionBreaks && (blk.kind === 'h2' || blk.kind === 'h1') && currentGroup.length > 0) {
      groups.push(currentGroup);
      currentGroup = [blk];
      continue;
    }
    currentGroup.push(blk);
  }
  if (currentGroup.length > 0) {
    groups.push(currentGroup);
  }

  if (groups.length === 0) return [];

  const allPages: DocBlock[][] = [];
  groups.forEach((grp, idx) => {
    const cap = idx === 0 ? firstPageCapacity : pageCapacity;
    const grpPages = paginateBlocks(grp, cap);
    grpPages.forEach((p) => {
      if (p.length > 0) allPages.push(p);
    });
  });

  return allPages;
}

export const A4DocumentPreview = ({
  title,
  content,
  templateId,
  templateName,
  categoryId,
  categoryName,
  presentationModel,
  settings,
  sectionImages,
  userId,
  createdAt,
}: A4DocumentPreviewProps) => {
  const [compactFit, setCompactFit] = useState(true);

  const family = useMemo(
    () => inferDocVisualFamily(templateId, categoryId),
    [templateId, categoryId]
  );

  const resolvedModel = useMemo(() => {
    if (presentationModel) return presentationModel;
    return (
      DEFAULT_DOC_PRESENTATION_MODELS.find((m) => m.id === settings.visualModelId) ||
      DEFAULT_DOC_PRESENTATION_MODELS.find((m) => m.family === family) ||
      DEFAULT_DOC_PRESENTATION_MODELS[0]
    );
  }, [presentationModel, settings.visualModelId, family]);

  const variant = resolvedModel.layoutVariant;
  const accentColor = settings.accentColor || '#0B1730';
  const pageBgColor = /^#[0-9a-fA-F]{6}$/.test(settings.pageBackgroundColor || '')
    ? settings.pageBackgroundColor!
    : '#FFFFFF';
  const bodyTextColor = resolveReadableDocTextColor(pageBgColor, settings.textColor);
  const isDarkPage = isDarkHexColor(pageBgColor);
  const mutedTextColor = isDarkPage ? '#CBD5E1' : '#64748B';
  const subtleBorderColor = isDarkPage ? 'rgba(255,255,255,0.16)' : '#E2E8F0';
  const subtleCardBg = isDarkPage ? 'rgba(255,255,255,0.06)' : '#F8FAFC';

  const fontStack = useMemo(() => {
    switch (settings.fontFamily) {
      case 'serif':
        return "Georgia, 'Times New Roman', Times, serif";
      case 'editorial':
        return "'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif";
      case 'clean':
        return "'Segoe UI', 'Public Sans', system-ui, -apple-system, sans-serif";
      default:
        return "'Plus Jakarta Sans', 'Outfit', system-ui, -apple-system, sans-serif";
    }
  }, [settings.fontFamily]);

  const fontSizeStyle = useMemo(() => {
    switch (settings.fontSize) {
      case 'compact':
        return '12.5px';
      case 'comfortable':
        return '15px';
      default:
        return '13.5px';
    }
  }, [settings.fontSize]);

  const lineHeightStyle = useMemo(() => {
    switch (settings.lineSpacing) {
      case 'compact':
        return 1.42;
      case 'relaxed':
        return 1.78;
      default:
        return 1.58;
    }
  }, [settings.lineSpacing]);

  const marginPaddingClass = useMemo(() => {
    switch (settings.margins) {
      case 'narrow':
        return 'p-6 sm:p-8';
      case 'wide':
        return 'p-9 sm:p-14';
      default:
        return 'p-7 sm:p-11';
    }
  }, [settings.margins]);

  const parsedBlocks = useMemo(() => parseMarkdownToBlocks(content), [content]);

  const firstH1 = parsedBlocks.find((b) => b.kind === 'h1');
  const displayDocTitle =
    (firstH1 && firstH1.kind === 'h1' ? firstH1.text.replace(/\*\*|\*|`/g, '') : '') ||
    title ||
    templateName;

  const bodyBlocksWithoutLeadH1 = useMemo(() => {
    if (firstH1) {
      const idx = parsedBlocks.indexOf(firstH1);
      return parsedBlocks.filter((_, i) => i !== idx);
    }
    return parsedBlocks;
  }, [parsedBlocks, firstH1]);

  const coverImage = useMemo(() => {
    const showImages =
      settings.includeSectionImages !== false &&
      Array.isArray(sectionImages) &&
      sectionImages.length > 0 &&
      Boolean(userId);
    if (!showImages || !sectionImages) return null;
    return selectCoverSectionImage(sectionImages);
  }, [sectionImages, settings.includeSectionImages, userId]);

  // Associe les illustrations après le premier paragraphe d'introduction de chaque section ## (pour ne jamais bloquer la lecture)
  const enrichedBlocks = useMemo(() => {
    const showImages =
      settings.includeSectionImages !== false &&
      Array.isArray(sectionImages) &&
      sectionImages.length > 0 &&
      Boolean(userId);
    if (!showImages || !sectionImages) return bodyBlocksWithoutLeadH1;

    const usedIds = new Set<string>(coverImage ? [coverImage.id] : []);
    const result: DocBlock[] = [];
    let pendingImg: DocSectionImage | null = null;

    const flushPending = () => {
      if (pendingImg) {
        result.push({ kind: 'section-image', image: pendingImg, weight: 175 });
        pendingImg = null;
      }
    };

    for (const blk of bodyBlocksWithoutLeadH1) {
      if (blk.kind === 'h2' || blk.kind === 'h1' || blk.kind === 'pagebreak') {
        flushPending();
      }
      result.push(blk);

      if (pendingImg && blk.kind === 'p') {
        flushPending();
      }

      if (blk.kind === 'h2') {
        const norm = normalizeHeadingMatch(blk.text);
        let matched = sectionImages.find(
          (img) =>
            !isCoverSectionImage(img) &&
            !usedIds.has(img.id) &&
            normalizeHeadingMatch(img.sectionHeading) === norm
        );
        if (!matched) {
          matched = sectionImages.find((img) => {
            if (isCoverSectionImage(img)) return false;
            if (usedIds.has(img.id)) return false;
            const imgNorm = normalizeHeadingMatch(img.sectionHeading);
            return imgNorm.length > 3 && (norm.includes(imgNorm) || imgNorm.includes(norm));
          });
        }
        if (matched) {
          usedIds.add(matched.id);
          pendingImg = matched;
        }
      }
    }
    flushPending();
    return result;
  }, [bodyBlocksWithoutLeadH1, sectionImages, settings.includeSectionImages, userId, coverImage]);

  const pageCapacity = useMemo(() => {
    let cap = 780;
    if (settings.fontSize === 'compact') cap += 100;
    if (settings.fontSize === 'comfortable') cap -= 95;
    if (settings.lineSpacing === 'compact') cap += 70;
    if (settings.lineSpacing === 'relaxed') cap -= 85;
    if (settings.margins === 'narrow') cap += 70;
    if (settings.margins === 'wide') cap -= 75;
    return cap;
  }, [settings]);

  const useSectionPageBreaks = useMemo(
    () =>
      shouldUseSectionPageBreaks({
        templateId,
        categoryId,
        content,
        settings,
      }),
    [templateId, categoryId, content, settings]
  );

  const useCoverPage = useMemo(
    () =>
      shouldUseCoverPage({
        templateId,
        categoryId,
        content,
        settings,
      }),
    [templateId, categoryId, content, settings]
  );

  const cvModernSplit = useMemo(() => {
    if (variant !== 'cv-modern') return null;
    const sidebarBlocks: DocBlock[] = [];
    const mainBlocks: DocBlock[] = [];

    let target: 'sidebar' | 'main' = 'main';
    enrichedBlocks.forEach((blk) => {
      if (blk.kind === 'h2') {
        target = isCvSidebarHeading(blk.text) ? 'sidebar' : 'main';
      }
      if (target === 'sidebar') {
        sidebarBlocks.push(blk);
      } else {
        mainBlocks.push(blk);
      }
    });

    if (sidebarBlocks.length === 0) return null;
    return { sidebarBlocks, mainBlocks };
  }, [variant, enrichedBlocks]);

  const pages: RenderedPage[] = useMemo(() => {
    if (cvModernSplit) {
      const pagedMain = paginateBlocks(
        cvModernSplit.mainBlocks,
        Math.max(580, pageCapacity - 120)
      );
      if (pagedMain.length === 0) return [{ kind: 'content', blocks: [] }];
      return pagedMain.map((blocks) => ({ kind: 'content', blocks }));
    }

    if (useCoverPage) {
      const firstSplitIdx = enrichedBlocks.findIndex(
        (b) => b.kind === 'h2' || b.kind === 'pagebreak'
      );
      let leadBlocks: DocBlock[] = [];
      let contentBlocks: DocBlock[] = [];

      if (firstSplitIdx > 0) {
        leadBlocks = enrichedBlocks
          .slice(0, firstSplitIdx)
          .filter((b) => b.kind !== 'hr');
        contentBlocks = enrichedBlocks.slice(firstSplitIdx);
      } else if (firstSplitIdx === 0) {
        contentBlocks =
          enrichedBlocks[0]?.kind === 'pagebreak'
            ? enrichedBlocks.slice(1)
            : enrichedBlocks;
      } else {
        contentBlocks = enrichedBlocks;
      }

      const contentPages = splitAndPaginateSections(
        contentBlocks,
        pageCapacity,
        pageCapacity,
        useSectionPageBreaks
      );

      return [
        { kind: 'cover', blocks: leadBlocks },
        ...contentPages.map((blocks) => ({ kind: 'content' as const, blocks })),
      ];
    }

    const firstCap = Math.max(520, pageCapacity - 125);
    const contentPages = splitAndPaginateSections(
      enrichedBlocks,
      pageCapacity,
      firstCap,
      useSectionPageBreaks
    );

    if (contentPages.length === 0) {
      return [{ kind: 'content', blocks: [] }];
    }
    return contentPages.map((blocks) => ({ kind: 'content', blocks }));
  }, [cvModernSplit, enrichedBlocks, pageCapacity, useCoverPage, useSectionPageBreaks]);

  const renderHeading2 = (text: string, key: string, inSidebar = false) => {
    if (inSidebar) {
      return (
        <h2
          key={key}
          className="text-[0.82em] font-extrabold uppercase tracking-wider mt-4 mb-2 pb-1 border-b"
          style={{ color: accentColor, borderColor: `${accentColor}35` }}
        >
          {renderInlineSegments(text)}
        </h2>
      );
    }

    if (settings.headingStyle === 'uppercase-accent') {
      return (
        <h2
          key={key}
          className="text-[1.02em] font-black uppercase tracking-wider mt-2 mb-3 px-3 py-1.5 rounded"
          style={{
            backgroundColor: `${accentColor}12`,
            color: accentColor,
          }}
        >
          {renderInlineSegments(text)}
        </h2>
      );
    }

    if (settings.headingStyle === 'bordered') {
      return (
        <h2
          key={key}
          className="text-[1.16em] font-extrabold mt-2 mb-3 pb-1.5 border-b-2"
          style={{
            color: accentColor,
            borderColor: accentColor,
          }}
        >
          {renderInlineSegments(text)}
        </h2>
      );
    }

    return (
      <h2
        key={key}
        className="text-[1.18em] font-bold mt-2 mb-3 pb-1.5 border-b border-slate-200"
        style={{ color: accentColor }}
      >
        {renderInlineSegments(text)}
      </h2>
    );
  };

  const renderBlock = (blk: DocBlock, idx: number, inSidebar = false) => {
    const key = `blk-${idx}`;
    const textAlign = inSidebar ? 'left' : settings.textAlign;

    switch (blk.kind) {
      case 'pagebreak':
        return null;
      case 'hr':
        return <hr key={key} className="my-4" style={{ borderColor: subtleBorderColor }} />;
      case 'h1':
        return (
          <h1
            key={key}
            className="text-[1.45em] font-black tracking-tight mt-2 mb-3"
            style={{ color: isDarkPage ? '#FFFFFF' : accentColor }}
          >
            {renderInlineSegments(blk.text)}
          </h1>
        );
      case 'h2':
        return renderHeading2(blk.text, key, inSidebar);
      case 'h3':
        return (
          <h3
            key={key}
            className="text-[1.02em] font-bold mt-3.5 mb-1.5"
            style={{ color: bodyTextColor }}
          >
            {renderInlineSegments(blk.text)}
          </h3>
        );
      case 'quote':
        return (
          <blockquote
            key={key}
            className="my-3 px-4 py-2.5 rounded-r-xl border-l-4 italic whitespace-pre-line"
            style={{
              color: bodyTextColor,
              borderColor: accentColor,
              backgroundColor: isDarkPage ? 'rgba(255,255,255,0.08)' : `${accentColor}0A`,
            }}
          >
            {renderInlineSegments(blk.text)}
          </blockquote>
        );
      case 'section-image':
        if (!userId) return null;
        return (
          <figure
            key={key}
            className="my-3.5 p-2 rounded-xl border text-center break-inside-avoid"
            style={{
              backgroundColor: subtleCardBg,
              borderColor: subtleBorderColor,
            }}
          >
            <img
              src={
                blk.image.dataUrl ||
                `/api/doc-images/${encodeURIComponent(blk.image.id)}?userId=${encodeURIComponent(
                  userId
                )}`
              }
              alt={blk.image.caption || blk.image.sectionHeading}
              className="mx-auto w-auto max-w-full max-h-[210px] rounded-lg object-contain bg-white"
            />
            {blk.image.caption && (
              <figcaption className="mt-1.5 text-[0.76em] italic" style={{ color: mutedTextColor }}>
                {blk.image.caption}
              </figcaption>
            )}
          </figure>
        );
      case 'ul':
        return (
          <ul
            key={key}
            className="my-2 pl-4 space-y-1 list-disc"
            style={{ textAlign, color: bodyTextColor }}
          >
            {blk.items.map((item, k) => (
              <li key={k}>{renderInlineSegments(item)}</li>
            ))}
          </ul>
        );
      case 'ol':
        return (
          <ol
            key={key}
            className="my-2 pl-4 space-y-1 list-decimal"
            style={{ textAlign, color: bodyTextColor }}
          >
            {blk.items.map((item, k) => (
              <li key={k}>{renderInlineSegments(item)}</li>
            ))}
          </ol>
        );
      case 'table':
        return (
          <div
            key={key}
            className="my-3.5 overflow-x-auto rounded-lg border"
            style={{ borderColor: subtleBorderColor }}
          >
            <table className="w-full text-left text-[0.9em] border-collapse">
              <thead
                style={
                  variant === 'facture-minimal'
                    ? {
                        backgroundColor: subtleCardBg,
                        color: bodyTextColor,
                        borderBottom: `2px solid ${accentColor}`,
                      }
                    : { backgroundColor: accentColor, color: '#FFFFFF' }
                }
              >
                <tr>
                  {blk.headers.map((h, hIdx) => (
                    <th key={hIdx} className="px-3 py-2 font-bold uppercase tracking-wider text-[0.82em]">
                      {renderInlineSegments(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {blk.rows.map((r, rIdx) => (
                  <tr
                    key={rIdx}
                    style={{
                      backgroundColor:
                        variant === 'facture-commercial' && rIdx % 2 === 1
                          ? subtleCardBg
                          : pageBgColor,
                      borderTop: `1px solid ${subtleBorderColor}`,
                    }}
                  >
                    {blk.headers.map((_, cIdx) => (
                      <td
                        key={cIdx}
                        className="px-3 py-2 align-top tabular-nums"
                        style={{ color: bodyTextColor }}
                      >
                        {renderInlineSegments(r[cIdx] || '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case 'p':
        return (
          <p
            key={key}
            className="my-2 whitespace-pre-line"
            style={{ textAlign, color: bodyTextColor }}
          >
            {renderInlineSegments(blk.text)}
          </p>
        );
    }
  };

  const renderCoverBody = (leadBlocks: DocBlock[]) => {
    const resolvedSubtitle =
      (settings.coverSubtitle || '').trim() ||
      [categoryName, templateName].filter(Boolean).join(' · ') ||
      'DOCUMENT PROFESSIONNEL';
    const resolvedAuthor =
      (settings.coverAuthor || '').trim() ||
      (() => {
        for (const blk of leadBlocks) {
          if (blk.kind === 'p') {
            const m = /pr[ée]par[ée]\s+par\s*[:\-]\s*(.+)/i.exec(blk.text);
            if (m) return m[1].trim();
          }
        }
        return 'Rédaction SANDRINO DOCS';
      })();
    const filteredLeadBlocks = leadBlocks.filter((blk) => {
      if (blk.kind !== 'p') return true;
      const t = blk.text.trim();
      return !/^(pr[ée]par[ée]\s+par|[ée]dition\s+du)/i.test(t);
    });

    return (
      <div className="flex-1 flex flex-col justify-center py-4 sm:py-6 space-y-6">
        <div
          className="relative rounded-2xl overflow-hidden shadow-lg border min-h-[360px] sm:min-h-[460px] flex flex-col justify-end"
          style={{
            backgroundColor: '#071024',
            borderColor: isDarkPage ? 'rgba(255,255,255,0.2)' : `${accentColor}35`,
          }}
        >
          {coverImage && userId ? (
            <img
              key={coverImage.id}
              src={
                coverImage.dataUrl ||
                `/api/doc-images/${encodeURIComponent(coverImage.id)}?userId=${encodeURIComponent(
                  userId
                )}`
              }
              alt={displayDocTitle}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(135deg, #071024 0%, ${accentColor} 58%, #0F2347 100%)`,
              }}
            >
              <div
                className="absolute -top-16 -right-16 h-64 w-64 rounded-full opacity-20"
                style={{ backgroundColor: '#16A36A' }}
              />
              <div
                className="absolute bottom-12 -left-10 h-44 w-44 rounded-full opacity-15"
                style={{ backgroundColor: '#FFFFFF' }}
              />
            </div>
          )}

          {/* Scrim sombre progressif pour une lisibilité parfaite du texte sur l'image */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(7,16,36,0.18) 0%, rgba(7,16,36,0.52) 45%, rgba(7,16,36,0.94) 100%)',
            }}
          />

          <div className="relative z-10 p-6 sm:p-10 space-y-4 text-left">
            <div className="flex items-center gap-2">
              <div className="h-1.5 w-16 rounded-full bg-emerald-400" />
              <div className="h-1.5 w-6 rounded-full bg-white/60" />
            </div>

            <p className="text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.18em] text-emerald-300">
              {resolvedSubtitle}
            </p>

            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white leading-[1.15]">
              {displayDocTitle}
            </h1>

            <div className="pt-3 border-t border-white/20 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <span className="font-bold text-slate-100">
                Préparé par : <strong className="text-white">{resolvedAuthor}</strong>
              </span>
              {createdAt && (
                <span className="text-slate-300 text-xs">
                  {new Date(createdAt).toLocaleDateString('fr-FR', {
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
              )}
            </div>
          </div>
        </div>

        {filteredLeadBlocks.length > 0 && (
          <div className="space-y-2 px-1">
            {filteredLeadBlocks.map((b, i) => renderBlock(b, i, false))}
          </div>
        )}
      </div>
    );
  };

  const renderPageHeader = () => {
    const titleInk = isDarkPage ? '#FFFFFF' : '#0F172A';
    const accentTitleInk = isDarkPage ? '#FFFFFF' : accentColor;

    if (variant === 'cv-classic') {
      return (
        <header className="text-center pb-5 mb-5 border-b-2" style={{ borderColor: accentColor }}>
          <h1 className="text-[1.75em] font-black tracking-tight" style={{ color: accentTitleInk }}>
            {displayDocTitle}
          </h1>
        </header>
      );
    }

    if (variant === 'cv-modern' || variant === 'facture-commercial' || variant === 'rapport-pro') {
      return (
        <header
          className="px-6 py-5 rounded-xl text-white mb-6"
          style={{ backgroundColor: accentColor }}
        >
          <h1 className="text-[1.7em] font-black tracking-tight text-white">
            {displayDocTitle}
          </h1>
        </header>
      );
    }

    if (variant === 'cv-professional') {
      return (
        <header
          className="pb-4 mb-5 border-b flex flex-col sm:flex-row sm:items-end justify-between gap-2"
          style={{ borderColor: subtleBorderColor }}
        >
          <h1 className="text-[1.75em] font-black tracking-tight" style={{ color: titleInk }}>
            {displayDocTitle}
          </h1>
          <div className="h-1.5 w-20 rounded-full shrink-0" style={{ backgroundColor: accentColor }} />
        </header>
      );
    }

    if (variant === 'cv-minimal' || variant === 'lettre-elegant' || variant === 'facture-minimal') {
      return (
        <header className="pb-4 mb-5 border-b" style={{ borderColor: subtleBorderColor }}>
          <h1 className="text-[1.6em] font-bold tracking-tight" style={{ color: titleInk }}>
            {displayDocTitle}
          </h1>
        </header>
      );
    }

    if (variant === 'facture-pro') {
      return (
        <header className="pb-4 mb-5 border-b-2" style={{ borderColor: accentColor }}>
          <h1 className="text-[1.65em] font-black uppercase tracking-tight" style={{ color: accentTitleInk }}>
            {displayDocTitle}
          </h1>
        </header>
      );
    }

    if (variant === 'rapport-academic') {
      return (
        <header className="text-center py-4 mb-6 border-y-2" style={{ borderColor: accentColor }}>
          <h1 className="text-[1.7em] font-black tracking-tight" style={{ color: accentTitleInk }}>
            {displayDocTitle}
          </h1>
        </header>
      );
    }

    if (variant === 'rapport-structured') {
      return (
        <header
          className="p-5 rounded-xl mb-6 border"
          style={{
            backgroundColor: isDarkPage ? 'rgba(255,255,255,0.08)' : `${accentColor}0A`,
            borderColor: isDarkPage ? 'rgba(255,255,255,0.2)' : `${accentColor}30`,
          }}
        >
          <h1 className="text-[1.65em] font-black tracking-tight" style={{ color: titleInk }}>
            {displayDocTitle}
          </h1>
        </header>
      );
    }

    return (
      <header className="pb-4 mb-5 border-b-2" style={{ borderColor: accentColor }}>
        <h1 className="text-[1.5em] font-extrabold tracking-tight" style={{ color: titleInk }}>
          {displayDocTitle}
        </h1>
      </header>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="text-xs font-semibold text-brand-navy/70 tabular-nums">
          Aperçu A4 · <strong className="text-brand-navy">{pages.length}</strong> page
          {pages.length > 1 ? 's' : ''} ·{' '}
          <span className="text-brand-green font-bold">{resolvedModel.name}</span>
          {useSectionPageBreaks && (
            <span className="text-brand-navy/55"> · 1 partie par page</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setCompactFit(!compactFit)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-brand-grey text-xs font-bold text-brand-navy hover:border-brand-green transition-colors"
        >
          {compactFit ? (
            <>
              <Maximize2 size={13} />
              Vue grand format
            </>
          ) : (
            <>
              <Minimize2 size={13} />
              Ajuster à l&apos;écran
            </>
          )}
        </button>
      </div>

      <div className="space-y-6">
        {pages.map((page, pageIdx) => {
          const isFirstPage = pageIdx === 0;
          const isCover = page.kind === 'cover';
          const isCvModernFirst = isFirstPage && !isCover && Boolean(cvModernSplit);

          return (
            <div
              key={`page-${pageIdx}`}
              className={`mx-auto rounded-2xl sm:rounded-none shadow-md border overflow-hidden transition-all ${
                compactFit ? 'w-full max-w-[794px]' : 'w-full max-w-[920px]'
              }`}
              style={{
                minHeight: 'auto',
                backgroundColor: pageBgColor,
                color: bodyTextColor,
                borderColor: subtleBorderColor,
                fontFamily: fontStack,
                fontSize: fontSizeStyle,
                lineHeight: lineHeightStyle,
              }}
            >
              {(variant === 'lettre-pro' || variant === 'rapport-structured' || isCover) && (
                <div className="h-2 w-full" style={{ backgroundColor: accentColor }} />
              )}

              <div className={`${marginPaddingClass} min-h-[520px] sm:min-h-[960px] flex flex-col justify-between`}>
                {isCover ? (
                  renderCoverBody(page.blocks)
                ) : (
                  <div>
                    {isFirstPage && !useCoverPage && renderPageHeader()}
                    {isFirstPage && !useCoverPage && !isCvModernFirst && coverImage && userId && (
                      <figure
                        className="my-3.5 p-2.5 rounded-xl border text-center"
                        style={{
                          backgroundColor: subtleCardBg,
                          borderColor: subtleBorderColor,
                        }}
                      >
                        <img
                          key={coverImage.id}
                          src={
                            coverImage.dataUrl ||
                            `/api/doc-images/${encodeURIComponent(coverImage.id)}?userId=${encodeURIComponent(
                              userId
                            )}`
                          }
                          alt="Illustration principale"
                          className="mx-auto w-auto max-w-full max-h-[180px] rounded-lg object-contain bg-white"
                        />
                      </figure>
                    )}

                    {isCvModernFirst && cvModernSplit ? (
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                        <aside
                          className="md:col-span-4 p-4 rounded-xl border"
                          style={{
                            backgroundColor: isDarkPage ? 'rgba(255,255,255,0.06)' : `${accentColor}08`,
                            borderColor: isDarkPage ? 'rgba(255,255,255,0.2)' : `${accentColor}25`,
                          }}
                        >
                          {cvModernSplit.sidebarBlocks.map((b, bIdx) =>
                            renderBlock(b, bIdx, true)
                          )}
                        </aside>
                        <div className="md:col-span-8 min-w-0">
                          {page.blocks.map((b, bIdx) => renderBlock(b, bIdx, false))}
                        </div>
                      </div>
                    ) : (
                      <div>
                        {page.blocks.map((b, bIdx) => renderBlock(b, bIdx, false))}
                      </div>
                    )}
                  </div>
                )}

                <footer
                  className="mt-8 pt-3 border-t flex items-center justify-between text-[11px]"
                  style={{ borderColor: subtleBorderColor, color: mutedTextColor }}
                >
                  <span className="truncate max-w-[65%]">{isCover ? '' : displayDocTitle}</span>
                  {settings.showPageNumbers !== false && (
                    <span className="tabular-nums font-semibold shrink-0">
                      Page {pageIdx + 1} / {pages.length}
                    </span>
                  )}
                </footer>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
