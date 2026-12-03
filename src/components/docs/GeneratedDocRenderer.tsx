import React from 'react';

interface GeneratedDocRendererProps {
  content: string;
}

function renderInlineSegments(text: string): React.ReactNode[] {
  // Highlight [À compléter / vérifier : ...] placeholders and **bold** safely in pure JSX
  const tokenRegex = /(\*\*[^*]+\*\*|\[À compléter[^\]]*\])/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-brand-navy">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('[À compléter') && part.endsWith(']')) {
      return (
        <span
          key={idx}
          className="inline-block px-1.5 py-0.5 mx-0.5 rounded bg-amber-100 text-amber-900 font-semibold text-[0.9em] border border-amber-300"
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function isTableDividerLine(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?(\s*:?-+:?\s*\|)+\s*$/.test(trimmed);
}

function parseTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

export const GeneratedDocRenderer = ({ content }: GeneratedDocRendererProps) => {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i++;
      continue;
    }

    if (/^---+$/.test(line) || /^\*\*\*+$/.test(line)) {
      blocks.push(<hr key={`hr-${i}`} className="my-6 border-brand-grey" />);
      i++;
      continue;
    }

    if (line.startsWith('# ')) {
      blocks.push(
        <h1
          key={`h1-${i}`}
          className="text-2xl sm:text-3xl font-black text-brand-navy tracking-tight pb-3 mb-4 border-b-2 border-brand-green/40"
        >
          {renderInlineSegments(line.slice(2).trim())}
        </h1>
      );
      i++;
      continue;
    }

    if (line.startsWith('## ')) {
      blocks.push(
        <h2
          key={`h2-${i}`}
          className="text-lg sm:text-xl font-extrabold text-brand-navy mt-7 mb-3 pb-1.5 border-b border-brand-grey"
        >
          {renderInlineSegments(line.slice(3).trim())}
        </h2>
      );
      i++;
      continue;
    }

    if (line.startsWith('### ')) {
      blocks.push(
        <h3
          key={`h3-${i}`}
          className="text-base font-bold text-brand-navy mt-5 mb-2"
        >
          {renderInlineSegments(line.slice(4).trim())}
        </h3>
      );
      i++;
      continue;
    }

    // Markdown Table block
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isTableDividerLine(lines[i + 1])
    ) {
      const headers = parseTableCells(line);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && lines[j].trim().includes('|') && lines[j].trim() !== '') {
        rows.push(parseTableCells(lines[j]));
        j++;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="my-5 overflow-x-auto rounded-2xl border border-brand-grey">
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead className="bg-brand-navy text-white">
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-4 py-3 font-bold uppercase tracking-wider text-[11px]">
                    {renderInlineSegments(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-grey bg-white">
              {rows.map((r, rIdx) => (
                <tr key={rIdx} className="hover:bg-brand-grey/30">
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-4 py-3 text-brand-navy/90 align-top">
                      {renderInlineSegments(r[cIdx] || '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      i = j;
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      let j = i;
      while (j < lines.length && /^[-*]\s+/.test(lines[j].trim())) {
        items.push(lines[j].trim().replace(/^[-*]\s+/, ''));
        j++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-3 pl-5 space-y-1.5 list-disc text-sm sm:text-base text-brand-navy/90 leading-relaxed">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineSegments(item)}</li>
          ))}
        </ul>
      );
      i = j;
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      let j = i;
      while (j < lines.length && /^\d+\.\s+/.test(lines[j].trim())) {
        items.push(lines[j].trim().replace(/^\d+\.\s+/, ''));
        j++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-3 pl-5 space-y-1.5 list-decimal text-sm sm:text-base text-brand-navy/90 leading-relaxed">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineSegments(item)}</li>
          ))}
        </ol>
      );
      i = j;
      continue;
    }

    // Paragraph (collect consecutive non-special lines)
    const paraLines: string[] = [line];
    let j = i + 1;
    while (
      j < lines.length &&
      lines[j].trim() !== '' &&
      !lines[j].trim().startsWith('#') &&
      !/^[-*]\s+/.test(lines[j].trim()) &&
      !/^\d+\.\s+/.test(lines[j].trim()) &&
      !/^---+$/.test(lines[j].trim())
    ) {
      paraLines.push(lines[j].trim());
      j++;
    }

    blocks.push(
      <p key={`p-${i}`} className="my-3 text-sm sm:text-base text-brand-navy/90 leading-relaxed whitespace-pre-line">
        {renderInlineSegments(paraLines.join('\n'))}
      </p>
    );
    i = j;
  }

  return <div className="font-sans text-brand-navy">{blocks}</div>;
};
