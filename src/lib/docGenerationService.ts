import {
  supabase,
  isSupabaseConfigured,
  isSupabaseAvailable,
  ensureSupabaseReady,
  formatSupabaseWriteError,
} from './supabase';
import {
  AdminDocGenStats,
  DocCustomizationSettings,
  DocSectionImage,
  GeneratedDocument,
  MemberCreditSummary,
} from '../types/sandrino';

const STORAGE_PREFIX = 'sandrino_generated_docs_';
const UNSAVED_EDIT_PREFIX = 'sandrino_unsaved_doc_edit_';

const isValidUuid = (id?: string | null): boolean =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

function hashString(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function computeGenerationIdempotencyKey(params: {
  userId: string;
  draftId: string;
  templateId: string;
  sourceData: Record<string, any>;
}): string {
  const canonical = stableStringify({
    userId: params.userId,
    draftId: params.draftId,
    templateId: params.templateId,
    sourceData: params.sourceData,
  });
  return `idem_${params.templateId}_${hashString(canonical)}`;
}

function readLocalGeneratedDocs(userId: string): GeneratedDocument[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return (parsed as GeneratedDocument[])
          .filter((d) => d.userId === userId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      }
    }
  } catch {
    // ignore storage read error
  }
  return [];
}

function writeLocalGeneratedDocs(
  userId: string,
  docs: GeneratedDocument[],
  emit = false
): void {
  if (!userId) return;
  const sanitized = docs
    .filter((d) => d.userId === userId)
    .sort((a, b) =>
      (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)
    );
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(sanitized));
    if (emit) {
      window.dispatchEvent(new CustomEvent('sandrino:generated-docs-updated'));
    }
  } catch {
    // En cas de dépassement du quota localStorage (images base64), conserver les images sur le document le plus récent et alléger les plus anciens
    try {
      const compactDocs = sanitized.map((doc, idx) =>
        idx === 0 || !Array.isArray(doc.sectionImages)
          ? doc
          : {
              ...doc,
              sectionImages: doc.sectionImages.map(({ dataUrl: _drop, ...rest }) => rest),
            }
      );
      localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(compactDocs));
      if (emit) {
        window.dispatchEvent(new CustomEvent('sandrino:generated-docs-updated'));
      }
    } catch {
      try {
        const ultraCompactDocs = sanitized.map((doc) =>
          !Array.isArray(doc.sectionImages)
            ? doc
            : {
                ...doc,
                sectionImages: doc.sectionImages.map(({ dataUrl: _drop, ...rest }) => rest),
              }
        );
        localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(ultraCompactDocs));
        if (emit) {
          window.dispatchEvent(new CustomEvent('sandrino:generated-docs-updated'));
        }
      } catch (err) {
        console.warn('Unable to save generated docs locally:', err);
      }
    }
  }
}

function isMissingSchemaError(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find')
  );
}

function buildGeneratedDocUpsertRow(doc: GeneratedDocument, includePageMeta: boolean) {
  const baseRow: Record<string, any> = {
    id: doc.id,
    draft_id: doc.draftId,
    idempotency_key: doc.idempotencyKey,
    user_id: doc.userId,
    user_email: doc.userEmail || null,
    user_name: doc.userName || null,
    template_id: doc.templateId,
    template_name: doc.templateName,
    category_id: doc.categoryId,
    category_name: doc.categoryName,
    title: doc.title,
    source_data: doc.sourceData,
    generated_content: doc.generatedContent,
    disclaimer_note: doc.disclaimerNote || null,
    status: doc.status,
    model_used: doc.modelUsed,
    visual_model_id: doc.visualModelId || null,
    presentation_settings: packPresentationSettings(
      doc.presentationSettings,
      doc.sectionImages,
      doc.pageCount
    ),
    created_at: doc.createdAt,
    updated_at: doc.updatedAt || doc.createdAt,
  };
  if (includePageMeta) {
    if (typeof doc.pageCount === 'number') baseRow.page_count = doc.pageCount;
    if (typeof doc.creditsConsumed === 'number') baseRow.credits_consumed = doc.creditsConsumed;
  }
  return baseRow;
}

async function upsertGeneratedDocRow(doc: GeneratedDocument) {
  const first = await supabase
    .from('generated_documents')
    .upsert(buildGeneratedDocUpsertRow(doc, true));
  if (first.error && isMissingSchemaError(first.error)) {
    return await supabase
      .from('generated_documents')
      .upsert(buildGeneratedDocUpsertRow(doc, false));
  }
  return first;
}

function mapDocSectionImageRow(row: any): DocSectionImage {
  return {
    id: String(row.id),
    sectionHeading: String(row.section_heading || ''),
    sectionIndex: Number(row.section_index ?? 0),
    caption: String(row.caption || ''),
    mimeType: row.mime_type === 'image/jpeg' ? 'image/jpeg' : 'image/png',
    width: Number(row.width || 1200),
    height: Number(row.height || 675),
    source:
      row.source === 'gemini-image' ||
      row.source === 'gemini-vector' ||
      row.source === 'custom-upload'
        ? row.source
        : 'editorial-render',
    dataUrl: typeof row.data_url === 'string' && row.data_url ? row.data_url : undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

async function syncDocSectionImagesInSupabase(doc: GeneratedDocument): Promise<void> {
  if (!doc?.id || !isValidUuid(doc.userId)) return;
  try {
    const images = Array.isArray(doc.sectionImages) ? doc.sectionImages : [];
    const { data: existingRows, error: selectErr } = await supabase
      .from('doc_section_images')
      .select('id')
      .eq('generated_doc_id', doc.id)
      .eq('user_id', doc.userId);

    if (selectErr) {
      if (!isMissingSchemaError(selectErr)) {
        console.warn('doc_section_images select warning:', selectErr);
      }
      return;
    }

    const desiredIds = new Set(images.map((img) => img.id));
    const staleIds = (existingRows || [])
      .map((r: any) => String(r.id))
      .filter((id) => !desiredIds.has(id));

    if (staleIds.length > 0) {
      await supabase
        .from('doc_section_images')
        .delete()
        .in('id', staleIds)
        .eq('user_id', doc.userId);
    }

    if (images.length > 0) {
      const now = new Date().toISOString();
      const rowsToUpsert = images.map((img) => ({
        id: img.id,
        generated_doc_id: doc.id,
        user_id: doc.userId,
        section_heading: img.sectionHeading,
        section_index: Number(img.sectionIndex ?? 0),
        caption: img.caption || '',
        mime_type: img.mimeType || 'image/png',
        width: img.width || null,
        height: img.height || null,
        source: img.source || 'editorial-render',
        data_url: img.dataUrl || null,
        created_at: img.createdAt || now,
        updated_at: now,
      }));
      const { error: upsertErr } = await supabase
        .from('doc_section_images')
        .upsert(rowsToUpsert, { onConflict: 'id' });
      if (upsertErr && !isMissingSchemaError(upsertErr)) {
        console.warn('doc_section_images upsert warning:', upsertErr);
      }
    }
  } catch {
    // Non-fatal until SQL table is provisioned
  }
}

async function fetchDocSectionImagesMap(
  userId: string,
  docIds: string[]
): Promise<Map<string, DocSectionImage[]>> {
  const result = new Map<string, DocSectionImage[]>();
  if (!isValidUuid(userId) || docIds.length === 0) return result;
  try {
    const { data, error } = await supabase
      .from('doc_section_images')
      .select('*')
      .eq('user_id', userId)
      .in('generated_doc_id', docIds)
      .order('section_index', { ascending: true });
    if (error || !Array.isArray(data)) return result;
    for (const row of data) {
      const docId = String(row.generated_doc_id || '');
      if (!docId) continue;
      const list = result.get(docId) || [];
      list.push(mapDocSectionImageRow(row));
      result.set(docId, list);
    }
  } catch {
    // Non-fatal if doc_section_images table does not exist yet
  }
  return result;
}

function mergeDocWithTableImages(
  doc: GeneratedDocument,
  tableImages?: DocSectionImage[]
): GeneratedDocument {
  if (!Array.isArray(tableImages) || tableImages.length === 0) return doc;
  const embeddedById = new Map<string, DocSectionImage>(
    (doc.sectionImages || []).map((img) => [img.id, img])
  );
  const merged = tableImages.map((img) => {
    const embedded = embeddedById.get(img.id);
    if (!img.dataUrl && embedded?.dataUrl) {
      return { ...img, dataUrl: embedded.dataUrl };
    }
    return img;
  });
  return {
    ...doc,
    sectionImages: merged.sort((a, b) => a.sectionIndex - b.sectionIndex),
  };
}

function packPresentationSettings(
  settings?: DocCustomizationSettings,
  sectionImages?: DocSectionImage[],
  pageCount?: number
): Record<string, any> | null {
  if (
    !settings &&
    (!Array.isArray(sectionImages) || sectionImages.length === 0) &&
    typeof pageCount !== 'number'
  ) {
    return null;
  }
  return {
    ...(settings || {}),
    ...(Array.isArray(sectionImages) ? { __sectionImages: sectionImages } : {}),
    ...(typeof pageCount === 'number' ? { __pageCount: pageCount } : {}),
  };
}

function unpackGeneratedDocRow(row: any): GeneratedDocument {
  const rawSettings =
    row.presentation_settings && typeof row.presentation_settings === 'object'
      ? { ...row.presentation_settings }
      : undefined;
  let sectionImages: DocSectionImage[] | undefined;
  let pageCount: number | undefined =
    typeof row.page_count === 'number' ? row.page_count : undefined;

  if (rawSettings) {
    if (Array.isArray(rawSettings.__sectionImages)) {
      sectionImages = rawSettings.__sectionImages as DocSectionImage[];
    }
    if (typeof pageCount !== 'number' && typeof rawSettings.__pageCount === 'number') {
      pageCount = rawSettings.__pageCount;
    }
    delete rawSettings.__sectionImages;
    delete rawSettings.__pageCount;
  }

  return {
    id: row.id,
    draftId: row.draft_id,
    idempotencyKey: row.idempotency_key,
    userId: row.user_id,
    userEmail: row.user_email || undefined,
    userName: row.user_name || undefined,
    templateId: row.template_id,
    templateName: row.template_name,
    categoryId: row.category_id,
    categoryName: row.category_name,
    title: row.title,
    sourceData: row.source_data || {},
    generatedContent: row.generated_content,
    disclaimerNote: row.disclaimer_note || undefined,
    status: 'generated',
    modelUsed: row.model_used || 'gemini-4-hydrogen',
    visualModelId: row.visual_model_id || undefined,
    presentationSettings: rawSettings as DocCustomizationSettings | undefined,
    sectionImages,
    pageCount,
    creditsConsumed:
      typeof row.credits_consumed === 'number' ? row.credits_consumed : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at || undefined,
  };
}

export class DocGenerationError extends Error {
  code: string;
  creditSummary?: MemberCreditSummary;
  constructor(
    message: string,
    code = 'AI_GENERATION_FAILED',
    creditSummary?: MemberCreditSummary
  ) {
    super(message);
    this.name = 'DocGenerationError';
    this.code = code;
    this.creditSummary = creditSummary;
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (!isSupabaseConfigured) return headers;
  try {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.access_token) {
      headers.Authorization = `Bearer ${data.session.access_token}`;
    }
  } catch {
    // ignore
  }
  return headers;
}

export const docGenerationService = {
  async getAiStatus(): Promise<{ configured: boolean }> {
    try {
      const res = await fetch('/api/docs-ai/status', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        return { configured: Boolean(json?.configured) };
      }
    } catch {
      // ignore network error
    }
    return { configured: false };
  },

  async generateDocument(params: {
    draftId: string;
    userId: string;
    userEmail?: string;
    userName?: string;
    templateId: string;
    templateName: string;
    categoryId: string;
    categoryName: string;
    sourceData: Record<string, any>;
    includeImages?: boolean;
    customCoverDataUrl?: string;
    maxTargetPages?: number;
  }): Promise<{
    document: GeneratedDocument;
    deduplicated: boolean;
    pageCount?: number;
    creditsDeducted?: number;
    creditSummary?: MemberCreditSummary;
  }> {
    if (!params.userId) {
      throw new DocGenerationError(
        'Connecte-toi à ton compte membre SANDRINO pour générer un document.',
        'AUTH_REQUIRED'
      );
    }

    const idempotencyKey = computeGenerationIdempotencyKey({
      userId: params.userId,
      draftId: params.draftId,
      templateId: params.templateId,
      sourceData: params.sourceData,
    });

    let res: Response;
    try {
      const headers = await getAuthHeaders();
      res = await fetch('/api/docs-ai/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...params,
          idempotencyKey,
        }),
      });
    } catch {
      throw new DocGenerationError(
        'Connexion au serveur impossible pour le moment. Vérifie ta connexion et réessaie.',
        'NETWORK_ERROR'
      );
    }

    let json: any = null;
    try {
      json = await res.json();
    } catch {
      // non-JSON fallback
    }

    if (!res.ok || !json?.ok || !json?.document) {
      if (json?.creditSummary) {
        window.dispatchEvent(new CustomEvent('sandrino:credits-updated'));
      }
      throw new DocGenerationError(
        json?.error ||
          "Une erreur s'est produite lors de la génération automatique du document. Veuillez réessayer.",
        json?.errorCode || 'AI_GENERATION_FAILED',
        json?.creditSummary as MemberCreditSummary | undefined
      );
    }

    const doc = json.document as GeneratedDocument;
    const current = readLocalGeneratedDocs(params.userId);
    const exists = current.some((d) => d.id === doc.id);
    const updated = exists ? current.map((d) => (d.id === doc.id ? doc : d)) : [doc, ...current];
    writeLocalGeneratedDocs(params.userId, updated, true);
    window.dispatchEvent(new CustomEvent('sandrino:credits-updated'));

    const ready = await ensureSupabaseReady(true);
    if (ready && isSupabaseAvailable() && isValidUuid(params.userId)) {
      const { error } = await upsertGeneratedDocRow(doc);
      if (error) {
        console.error('Supabase upsert generated_documents failed:', error);
      } else {
        await syncDocSectionImagesInSupabase(doc);
      }
    }

    window.dispatchEvent(new CustomEvent('sandrino:doc-activities-updated'));

    return {
      document: doc,
      deduplicated: Boolean(json.deduplicated),
      pageCount: typeof json.pageCount === 'number' ? json.pageCount : doc.pageCount,
      creditsDeducted:
        typeof json.creditsDeducted === 'number' ? json.creditsDeducted : doc.creditsConsumed,
      creditSummary: json.creditSummary as MemberCreditSummary | undefined,
    };
  },

  async updateGeneratedDoc(params: {
    docId: string;
    userId: string;
    title: string;
    generatedContent: string;
    visualModelId: string;
    presentationSettings: DocCustomizationSettings;
    documentSnapshot?: GeneratedDocument;
  }): Promise<GeneratedDocument> {
    if (!params.userId) {
      throw new DocGenerationError(
        'Connecte-toi à ton compte membre SANDRINO pour enregistrer tes modifications.',
        'AUTH_REQUIRED'
      );
    }

    const now = new Date().toISOString();
    const localList = readLocalGeneratedDocs(params.userId);
    const localMatch = localList.find((d) => d.id === params.docId);
    const baseSnapshot = params.documentSnapshot || localMatch;

    let updatedDoc: GeneratedDocument | null = null;

    try {
      const res = await fetch(`/api/generated-docs/${encodeURIComponent(params.docId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: params.userId,
          title: params.title,
          generatedContent: params.generatedContent,
          visualModelId: params.visualModelId,
          presentationSettings: params.presentationSettings,
          documentSnapshot: baseSnapshot,
        }),
      });

      if (res.status === 403) {
        throw new DocGenerationError(
          'Accès refusé : tu ne peux modifier que tes propres documents.',
          'FORBIDDEN'
        );
      }
      if (res.ok) {
        const json = await res.json();
        if (json?.document) {
          updatedDoc = json.document as GeneratedDocument;
        }
      }
    } catch (err: any) {
      if (err instanceof DocGenerationError) throw err;
    }

    if (!updatedDoc && baseSnapshot && baseSnapshot.userId === params.userId) {
      updatedDoc = {
        ...baseSnapshot,
        title: params.title.trim() || baseSnapshot.title,
        generatedContent: params.generatedContent,
        visualModelId: params.visualModelId,
        presentationSettings: params.presentationSettings,
        updatedAt: now,
      };
    }

    if (!updatedDoc) {
      throw new DocGenerationError(
        "Impossible d'enregistrer les modifications de ce document.",
        'SAVE_FAILED'
      );
    }

    const exists = localList.some((d) => d.id === updatedDoc!.id);
    const nextList = exists
      ? localList.map((d) => (d.id === updatedDoc!.id ? updatedDoc! : d))
      : [updatedDoc, ...localList];
    writeLocalGeneratedDocs(params.userId, nextList, true);

    this.clearUnsavedDocEdit(params.userId, params.docId);

    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && isValidUuid(params.userId) && (!ready || !isSupabaseAvailable())) {
      throw new DocGenerationError(
        formatSupabaseWriteError(new Error('Failed to fetch'), 'ce document'),
        'SUPABASE_UNAVAILABLE'
      );
    }

    if (ready && isSupabaseAvailable() && isValidUuid(params.userId)) {
      const { error } = await supabase
        .from('generated_documents')
        .update({
          title: updatedDoc.title,
          generated_content: updatedDoc.generatedContent,
          visual_model_id: updatedDoc.visualModelId || null,
          presentation_settings: packPresentationSettings(
            updatedDoc.presentationSettings,
            updatedDoc.sectionImages,
            updatedDoc.pageCount
          ),
          updated_at: updatedDoc.updatedAt || now,
        })
        .eq('id', params.docId)
        .eq('user_id', params.userId);
      if (error) {
        throw new DocGenerationError(
          formatSupabaseWriteError(error, 'les modifications de ce document'),
          'SAVE_FAILED'
        );
      }
    }

    window.dispatchEvent(new CustomEvent('sandrino:doc-activities-updated'));
    return updatedDoc;
  },

  async syncGeneratedDocSnapshot(doc: GeneratedDocument): Promise<void> {
    if (!doc?.id || !doc?.userId) return;
    const localList = readLocalGeneratedDocs(doc.userId);
    const exists = localList.some((d) => d.id === doc.id);
    const nextList = exists
      ? localList.map((d) => (d.id === doc.id ? doc : d))
      : [doc, ...localList];
    writeLocalGeneratedDocs(doc.userId, nextList, true);

    const ready = await ensureSupabaseReady(true);
    if (ready && isSupabaseAvailable() && isValidUuid(doc.userId)) {
      const { error } = await upsertGeneratedDocRow(doc);
      if (error) {
        console.error('Supabase syncGeneratedDocSnapshot failed:', error);
      } else {
        await syncDocSectionImagesInSupabase(doc);
      }
    }
  },

  async renameGeneratedDoc(params: {
    docId: string;
    userId: string;
    newTitle: string;
  }): Promise<GeneratedDocument> {
    const cleanTitle = params.newTitle.trim();
    if (!params.userId) {
      throw new DocGenerationError('Connexion requise.', 'AUTH_REQUIRED');
    }
    if (!cleanTitle) {
      throw new DocGenerationError('Le nom du document ne peut pas être vide.', 'INVALID_TITLE');
    }

    const localMatch = readLocalGeneratedDocs(params.userId).find((d) => d.id === params.docId);
    let updatedDoc: GeneratedDocument | null = null;

    try {
      const res = await fetch(`/api/generated-docs/${encodeURIComponent(params.docId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: params.userId,
          title: cleanTitle,
          action: 'rename',
          documentSnapshot: localMatch,
        }),
      });
      if (res.status === 403) {
        throw new DocGenerationError('Accès refusé sur ce document privé.', 'FORBIDDEN');
      }
      const json = await res.json().catch(() => null);
      if (res.ok && json?.document) {
        updatedDoc = json.document as GeneratedDocument;
      }
    } catch (err: any) {
      if (err instanceof DocGenerationError) throw err;
    }

    if (!updatedDoc && localMatch) {
      updatedDoc = {
        ...localMatch,
        title: cleanTitle,
        updatedAt: new Date().toISOString(),
      };
    }

    if (!updatedDoc) {
      throw new DocGenerationError('Impossible de renommer ce document.', 'RENAME_FAILED');
    }
    const localList = readLocalGeneratedDocs(params.userId);
    const exists = localList.some((d) => d.id === updatedDoc.id);
    const nextList = exists
      ? localList.map((d) => (d.id === updatedDoc.id ? updatedDoc : d))
      : [updatedDoc, ...localList];
    writeLocalGeneratedDocs(params.userId, nextList, true);

    // Sync local PDF export display name cache if present
    try {
      const pdfKey = `sandrino_pdf_exports_${params.userId}`;
      const rawPdfs = localStorage.getItem(pdfKey);
      if (rawPdfs) {
        const parsedPdfs = JSON.parse(rawPdfs);
        if (Array.isArray(parsedPdfs)) {
          const nextPdfs = parsedPdfs.map((r: any) =>
            r.generatedDocId === updatedDoc.id
              ? { ...r, documentName: cleanTitle, docUpdatedAt: updatedDoc.updatedAt }
              : r
          );
          localStorage.setItem(pdfKey, JSON.stringify(nextPdfs));
          window.dispatchEvent(new CustomEvent('sandrino:pdf-exports-updated'));
        }
      }
    } catch {
      // ignore
    }

    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && isValidUuid(params.userId) && (!ready || !isSupabaseAvailable())) {
      throw new DocGenerationError(
        formatSupabaseWriteError(new Error('Failed to fetch'), 'le renommage de ce document'),
        'SUPABASE_UNAVAILABLE'
      );
    }

    if (ready && isSupabaseAvailable() && isValidUuid(params.userId)) {
      const { error } = await supabase
        .from('generated_documents')
        .update({
          title: updatedDoc.title,
          updated_at: updatedDoc.updatedAt || new Date().toISOString(),
        })
        .eq('id', params.docId)
        .eq('user_id', params.userId);
      if (error) {
        throw new DocGenerationError(
          formatSupabaseWriteError(error, 'le renommage de ce document'),
          'RENAME_FAILED'
        );
      }
    }

    window.dispatchEvent(new CustomEvent('sandrino:doc-activities-updated'));
    return updatedDoc;
  },

  stashUnsavedDocEdit(
    userId: string,
    docId: string,
    payload: {
      title: string;
      generatedContent: string;
      presentationSettings: DocCustomizationSettings;
      savedAt: string;
    }
  ): void {
    if (!userId || !docId) return;
    try {
      localStorage.setItem(
        `${UNSAVED_EDIT_PREFIX}${userId}_${docId}`,
        JSON.stringify(payload)
      );
    } catch {
      // ignore storage quota error
    }
  },

  readUnsavedDocEdit(
    userId: string,
    docId: string
  ): {
    title: string;
    generatedContent: string;
    presentationSettings: DocCustomizationSettings;
    savedAt: string;
  } | null {
    if (!userId || !docId) return null;
    try {
      const raw = localStorage.getItem(`${UNSAVED_EDIT_PREFIX}${userId}_${docId}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed.generatedContent === 'string' ? parsed : null;
    } catch {
      return null;
    }
  },

  clearUnsavedDocEdit(userId: string, docId: string): void {
    if (!userId || !docId) return;
    try {
      localStorage.removeItem(`${UNSAVED_EDIT_PREFIX}${userId}_${docId}`);
    } catch {
      // ignore
    }
  },

  async listUserGeneratedDocs(userId: string): Promise<GeneratedDocument[]> {
    if (!userId) return [];
    const localDocs = readLocalGeneratedDocs(userId);
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      try {
        const { data, error } = await supabase
          .from('generated_documents')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          const baseMapped = data.map(unpackGeneratedDocRow);
          const tableImagesMap = await fetchDocSectionImagesMap(
            userId,
            baseMapped.map((d) => d.id)
          );
          const mapped = baseMapped.map((d) =>
            mergeDocWithTableImages(d, tableImagesMap.get(d.id))
          );
          writeLocalGeneratedDocs(userId, mapped);
          return mapped;
        }
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch(`/api/generated-docs?userId=${encodeURIComponent(userId)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          const serverItems = (json.items as GeneratedDocument[]).filter(
            (d) => d.userId === userId
          );
          const mergedMap = new Map<string, GeneratedDocument>();
          [...serverItems, ...localDocs].forEach((d) => {
            if (!mergedMap.has(d.id)) {
              mergedMap.set(d.id, d);
            }
          });
          const merged = Array.from(mergedMap.values()).sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt)
          );
          writeLocalGeneratedDocs(userId, merged);
          return merged;
        }
      }
    } catch {
      // ignore offline
    }

    return localDocs;
  },

  async getGeneratedDoc(docId: string, userId: string): Promise<GeneratedDocument | null> {
    if (!docId || !userId) return null;
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      try {
        const { data, error } = await supabase
          .from('generated_documents')
          .select('*')
          .eq('id', docId)
          .eq('user_id', userId)
          .maybeSingle();

        if (!error && data && data.user_id === userId) {
          const baseDoc = unpackGeneratedDocRow(data);
          const tableImagesMap = await fetchDocSectionImagesMap(userId, [baseDoc.id]);
          const doc = mergeDocWithTableImages(baseDoc, tableImagesMap.get(baseDoc.id));
          const localList = readLocalGeneratedDocs(userId);
          const exists = localList.some((d) => d.id === doc.id);
          const nextList = exists
            ? localList.map((d) => (d.id === doc.id ? doc : d))
            : [doc, ...localList];
          writeLocalGeneratedDocs(userId, nextList);
          return doc;
        }
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch(
        `/api/generated-docs/${encodeURIComponent(docId)}?userId=${encodeURIComponent(userId)}`,
        { cache: 'no-store' }
      );
      if (res.status === 403) {
        return null;
      }
      if (res.ok) {
        const json = await res.json();
        if (json?.document && json.document.userId === userId) {
          return json.document as GeneratedDocument;
        }
      }
    } catch {
      // fallback below
    }

    const local = readLocalGeneratedDocs(userId).find((d) => d.id === docId);
    if (local && local.userId === userId) {
      return local;
    }

    return null;
  },

  async deleteGeneratedDoc(docId: string, userId: string): Promise<void> {
    if (!docId || !userId) return;
    const filtered = readLocalGeneratedDocs(userId).filter((d) => d.id !== docId);
    writeLocalGeneratedDocs(userId, filtered, true);

    // Nettoyer le cache local des PDFs liés à ce document
    try {
      const pdfKey = `sandrino_pdf_exports_${userId}`;
      const rawPdfs = localStorage.getItem(pdfKey);
      if (rawPdfs) {
        const parsedPdfs = JSON.parse(rawPdfs);
        if (Array.isArray(parsedPdfs)) {
          const remainingPdfs = parsedPdfs.filter((r: any) => r.generatedDocId !== docId);
          localStorage.setItem(pdfKey, JSON.stringify(remainingPdfs));
          window.dispatchEvent(new CustomEvent('sandrino:pdf-exports-updated'));
        }
      }
    } catch {
      // ignore
    }

    let deletedStoragePaths: string[] = [];
    try {
      const res = await fetch(
        `/api/generated-docs/${encodeURIComponent(docId)}?userId=${encodeURIComponent(userId)}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (Array.isArray(json?.deletedStoragePaths)) {
          deletedStoragePaths = json.deletedStoragePaths;
        }
      }
    } catch {
      // ignore
    }

    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && isValidUuid(userId) && (!ready || !isSupabaseAvailable())) {
      throw new DocGenerationError(
        formatSupabaseWriteError(new Error('Failed to fetch'), 'la suppression de ce document'),
        'SUPABASE_UNAVAILABLE'
      );
    }

    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      if (deletedStoragePaths.length > 0) {
        await supabase.storage.from('private_member_pdfs').remove(deletedStoragePaths);
      }
      const { error: pdfErr } = await supabase
        .from('pdf_exports')
        .delete()
        .eq('generated_doc_id', docId)
        .eq('user_id', userId);
      if (pdfErr) {
        throw new DocGenerationError(
          formatSupabaseWriteError(pdfErr, 'les exports PDF liés à ce document'),
          'DELETE_FAILED'
        );
      }
      await supabase
        .from('doc_section_images')
        .delete()
        .eq('generated_doc_id', docId)
        .eq('user_id', userId)
        .then(() => {}, () => {});

      const { error: docErr } = await supabase
        .from('generated_documents')
        .delete()
        .eq('id', docId)
        .eq('user_id', userId);
      if (docErr) {
        throw new DocGenerationError(
          formatSupabaseWriteError(docErr, 'la suppression de ce document'),
          'DELETE_FAILED'
        );
      }
    }

    window.dispatchEvent(new CustomEvent('sandrino:doc-activities-updated'));
  },

  async getAdminGenerationStats(adminEmail: string): Promise<AdminDocGenStats | null> {
    if (!adminEmail) return null;
    try {
      const res = await fetch(
        `/api/admin/doc-generations?adminEmail=${encodeURIComponent(adminEmail)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        return (await res.json()) as AdminDocGenStats;
      }
    } catch {
      // ignore
    }
    return null;
  },
};
