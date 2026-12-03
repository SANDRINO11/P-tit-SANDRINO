export interface EditableDocSection {
  id: string;
  heading: string;
  body: string;
}

export interface ParsedEditableDocument {
  headerTitle: string;
  leadIntro: string;
  sections: EditableDocSection[];
}

export function parseDocumentIntoSections(content: string, fallbackTitle: string): ParsedEditableDocument {
  const lines = (content || '').replace(/\r\n/g, '\n').split('\n');
  let headerTitle = fallbackTitle || '';
  const leadLines: string[] = [];
  const sections: EditableDocSection[] = [];

  let currentHeading: string | null = null;
  let currentBodyLines: string[] = [];
  let foundFirstH1 = false;

  const flushSection = () => {
    if (currentHeading !== null) {
      sections.push({
        id: `sec-${sections.length + 1}`,
        heading: currentHeading,
        body: currentBodyLines.join('\n').trim(),
      });
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!foundFirstH1 && trimmed.startsWith('# ')) {
      headerTitle = trimmed.slice(2).trim();
      foundFirstH1 = true;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      flushSection();
      currentHeading = trimmed.slice(3).trim();
      currentBodyLines = [];
      continue;
    }

    if (currentHeading === null) {
      leadLines.push(rawLine);
    } else {
      currentBodyLines.push(rawLine);
    }
  }

  flushSection();

  // Si aucune section ## n'a été trouvée, on crée une section principale éditable
  if (sections.length === 0 && leadLines.join('\n').trim()) {
    return {
      headerTitle,
      leadIntro: '',
      sections: [
        {
          id: 'sec-1',
          heading: 'Contenu principal',
          body: leadLines.join('\n').trim(),
        },
      ],
    };
  }

  return {
    headerTitle,
    leadIntro: leadLines.join('\n').trim(),
    sections,
  };
}

export function serializeSectionsToMarkdown(parsed: ParsedEditableDocument): string {
  const parts: string[] = [];
  if (parsed.headerTitle.trim()) {
    parts.push(`# ${parsed.headerTitle.trim()}`);
  }
  if (parsed.leadIntro.trim()) {
    parts.push(parsed.leadIntro.trim());
  }
  parsed.sections.forEach((sec) => {
    const h = sec.heading.trim();
    const b = sec.body.trim();
    if (h && b) {
      parts.push(`## ${h}\n${b}`);
    } else if (h) {
      parts.push(`## ${h}`);
    } else if (b) {
      parts.push(b);
    }
  });
  return parts.join('\n\n');
}
