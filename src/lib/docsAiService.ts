import {
  AdminAiStatsPayload,
  AiAssistantActionId,
  AiAssistantTone,
  AiModelId,
  AiModuleConfig,
  AiRequestHistoryEntry,
  AiThinkingChoice,
  DEFAULT_AI_MODULE_CONFIG,
  DocCustomizationSettings,
  DocFileExportRecord,
  DocPdfFormat,
  DocSectionImage,
  GeneratedDocument,
  MemberCreditSummary,
  isCoverSectionImage,
} from '../types/sandrino';
import { docGenerationService } from './docGenerationService';
import {
  supabase,
  isSupabaseConfigured,
  isSupabaseAvailable,
  ensureSupabaseReady,
  hasActiveSupabaseSession,
  formatSupabaseWriteError,
} from './supabase';

const isValidUuid = (id?: string | null): boolean =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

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

function mapAiHistoryRow(row: any): AiRequestHistoryEntry {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    userEmail: row.user_email || undefined,
    userName: row.user_name || undefined,
    mode: row.mode,
    actionId: row.action_id,
    actionLabel: row.action_label,
    templateId: row.template_id || undefined,
    templateName: row.template_name || undefined,
    categoryName: row.category_name || undefined,
    promptSummary: String(row.prompt_summary || ''),
    responsePreview: row.response_preview || undefined,
    generatedDocId: row.generated_doc_id || undefined,
    creditsConsumed: Number(row.credits_consumed || 0),
    status: row.status === 'error' ? 'error' : 'success',
    errorCode: row.error_code || undefined,
    errorMessage: row.error_message || undefined,
    modelUsed: String(row.model_used || 'gemini'),
    inputTokens: row.input_tokens ?? undefined,
    outputTokens: row.output_tokens ?? undefined,
    totalTokens: row.total_tokens ?? undefined,
    estimatedCostUsd: row.estimated_cost_usd ?? undefined,
    durationMs: Number(row.duration_ms || 0),
    createdAt: String(row.created_at),
  };
}

function mapDocFileExportRow(row: any): DocFileExportRecord {
  return {
    id: String(row.id),
    generatedDocId: String(row.generated_doc_id),
    userId: String(row.user_id),
    userEmail: row.user_email || undefined,
    userName: row.user_name || undefined,
    templateId: String(row.template_id),
    templateName: String(row.template_name),
    categoryName: String(row.category_name),
    documentName: String(row.document_name),
    format: row.format,
    fileName: String(row.file_name),
    mimeType: String(row.mime_type),
    pageFormat: row.page_format || undefined,
    fileSize: Number(row.file_size || 0),
    storagePath: String(row.storage_path || ''),
    docCreatedAt: String(row.doc_created_at),
    docUpdatedAt: row.doc_updated_at || undefined,
    exportedAt: String(row.exported_at),
  };
}

export interface PublicAiStatus {
  configured: boolean;
  provider: 'gemini';
  activeModel: AiModelId;
  thinkingLevel: AiThinkingChoice;
  defaultTone: AiAssistantTone;
  defaultLanguage: string;
  enableLegalDisclaimer: boolean;
  creditsPerPage: number;
  enableSectionImages: boolean;
  maxImagesPerDocument: number;
  maxInputChars: number;
  maxFileBytes: number;
  enabledFeatures: AiModuleConfig['enabledFeatures'];
  featureCreditCosts: Record<AiAssistantActionId, number>;
  templateCreditCosts: Record<string, number>;
}

export class DocsAiError extends Error {
  code: string;
  status: number;
  creditSummary?: MemberCreditSummary;
  constructor(
    message: string,
    code = 'AI_REQUEST_FAILED',
    status = 500,
    creditSummary?: MemberCreditSummary
  ) {
    super(message);
    this.name = 'DocsAiError';
    this.code = code;
    this.status = status;
    this.creditSummary = creditSummary;
  }
}

export interface ReferenceAttachmentPayload {
  name: string;
  mimeType: string;
  base64: string;
}

function triggerBrowserFileDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 1500);
}

export const docsAiService = {
  async getPublicAiStatus(): Promise<PublicAiStatus> {
    try {
      const res = await fetch('/api/docs-ai/status', { cache: 'no-store' });
      if (res.ok) {
        return (await res.json()) as PublicAiStatus;
      }
    } catch {
      // fallback safe defaults
    }
    return {
      configured: false,
      provider: DEFAULT_AI_MODULE_CONFIG.provider,
      activeModel: DEFAULT_AI_MODULE_CONFIG.activeModel,
      thinkingLevel: DEFAULT_AI_MODULE_CONFIG.thinkingLevel,
      defaultTone: DEFAULT_AI_MODULE_CONFIG.defaultTone,
      defaultLanguage: DEFAULT_AI_MODULE_CONFIG.defaultLanguage,
      enableLegalDisclaimer: DEFAULT_AI_MODULE_CONFIG.enableLegalDisclaimer,
      creditsPerPage: DEFAULT_AI_MODULE_CONFIG.creditsPerPage,
      enableSectionImages: DEFAULT_AI_MODULE_CONFIG.enableSectionImages,
      maxImagesPerDocument: DEFAULT_AI_MODULE_CONFIG.maxImagesPerDocument,
      maxInputChars: DEFAULT_AI_MODULE_CONFIG.maxInputChars,
      maxFileBytes: DEFAULT_AI_MODULE_CONFIG.maxFileBytes,
      enabledFeatures: DEFAULT_AI_MODULE_CONFIG.enabledFeatures,
      featureCreditCosts: DEFAULT_AI_MODULE_CONFIG.featureCreditCosts,
      templateCreditCosts: DEFAULT_AI_MODULE_CONFIG.templateCreditCosts,
    };
  },

  async generatePromptDocument(params: {
    idempotencyKey?: string;
    userId: string;
    userEmail?: string;
    userName?: string;
    docTypeId: string;
    templateName?: string;
    categoryId?: string;
    categoryName?: string;
    customTitle?: string;
    prompt: string;
    tone?: AiAssistantTone;
    language?: string;
    referenceText?: string;
    referenceFile?: ReferenceAttachmentPayload | null;
    includeImages?: boolean;
    customCoverDataUrl?: string;
    maxTargetPages?: number;
  }): Promise<{
    document: GeneratedDocument;
    pageCount?: number;
    creditsDeducted: number;
    creditSummary?: MemberCreditSummary;
  }> {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/docs-ai/prompt-document', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });

    let json: any = null;
    try {
      json = await res.json();
    } catch {
      // ignore non-json
    }

    if (!res.ok || !json?.ok || !json?.document) {
      throw new DocsAiError(
        json?.error || "Impossible de créer le document avec l'Assistant IA.",
        json?.errorCode || 'AI_GENERATION_FAILED',
        res.status,
        json?.creditSummary
      );
    }

    const generatedDoc = json.document as GeneratedDocument;
    await docGenerationService.syncGeneratedDocSnapshot(generatedDoc).catch(() => {});

    window.dispatchEvent(new CustomEvent('sandrino:generated-docs-updated'));
    window.dispatchEvent(new CustomEvent('sandrino:credits-updated'));
    window.dispatchEvent(new CustomEvent('sandrino:doc-activities-updated'));
    window.dispatchEvent(new CustomEvent('sandrino:ai-history-updated'));

    return {
      document: json.document as GeneratedDocument,
      pageCount: typeof json.pageCount === 'number' ? json.pageCount : undefined,
      creditsDeducted: Number(json.creditsDeducted ?? 0),
      creditSummary: json.creditSummary as MemberCreditSummary | undefined,
    };
  },

  async runAssistantAction(params: {
    idempotencyKey?: string;
    userId: string;
    userEmail?: string;
    userName?: string;
    actionId: AiAssistantActionId;
    text: string;
    instructions?: string;
    tone?: AiAssistantTone;
    targetLanguage?: string;
    docId?: string;
    docTitle?: string;
  }): Promise<{
    resultText: string;
    modelUsed: string;
    creditsDeducted: number;
    creditSummary?: MemberCreditSummary;
    historyEntry?: AiRequestHistoryEntry;
  }> {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/docs-ai/assist', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });

    let json: any = null;
    try {
      json = await res.json();
    } catch {
      // ignore
    }

    if (!res.ok || !json?.ok || typeof json?.resultText !== 'string') {
      throw new DocsAiError(
        json?.error || "Impossible d'exécuter l'assistant IA pour le moment.",
        json?.errorCode || 'AI_ASSIST_FAILED',
        res.status,
        json?.creditSummary
      );
    }

    const histEntry = json.historyEntry as AiRequestHistoryEntry | undefined;
    if (histEntry && isValidUuid(params.userId)) {
      const ready = await ensureSupabaseReady();
      const hasSession = await hasActiveSupabaseSession();
      if (ready && isSupabaseAvailable() && hasSession) {
        try {
          await supabase.from('ai_request_history').upsert(
            {
              id: histEntry.id,
              user_id: params.userId,
              user_email: histEntry.userEmail || params.userEmail || null,
              user_name: histEntry.userName || params.userName || null,
              mode: histEntry.mode,
              action_id: histEntry.actionId,
              action_label: histEntry.actionLabel,
              template_id: histEntry.templateId || null,
              template_name: histEntry.templateName || null,
              category_name: histEntry.categoryName || null,
              prompt_summary: histEntry.promptSummary,
              response_preview: histEntry.responsePreview || null,
              generated_doc_id: histEntry.generatedDocId || null,
              credits_consumed: Number(histEntry.creditsConsumed || 0),
              status: histEntry.status,
              model_used: histEntry.modelUsed,
              input_tokens: histEntry.inputTokens ?? null,
              output_tokens: histEntry.outputTokens ?? null,
              total_tokens: histEntry.totalTokens ?? null,
              estimated_cost_usd: histEntry.estimatedCostUsd ?? null,
              duration_ms: Number(histEntry.durationMs || 0),
              created_at: histEntry.createdAt,
            },
            { onConflict: 'id' }
          );
        } catch {
          // non-fatal
        }
      }
    }

    window.dispatchEvent(new CustomEvent('sandrino:credits-updated'));
    window.dispatchEvent(new CustomEvent('sandrino:doc-activities-updated'));
    window.dispatchEvent(new CustomEvent('sandrino:ai-history-updated'));

    return {
      resultText: json.resultText,
      modelUsed: json.modelUsed || 'gemini',
      creditsDeducted: Number(json.creditsDeducted ?? 0),
      creditSummary: json.creditSummary as MemberCreditSummary | undefined,
      historyEntry: histEntry,
    };
  },

  async listMemberAiHistory(userId: string): Promise<AiRequestHistoryEntry[]> {
    if (!userId) return [];
    const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
    const cutoffIso = new Date(cutoffMs).toISOString();
    const filterRecent = (rows: AiRequestHistoryEntry[]) =>
      rows.filter((item) => {
        const ts = Date.parse(item.createdAt);
        return Number.isFinite(ts) && ts >= cutoffMs;
      });
    const ready = await ensureSupabaseReady();
    const hasSession = await hasActiveSupabaseSession();
    let supaItems: AiRequestHistoryEntry[] = [];
    if (ready && isSupabaseAvailable() && hasSession && isValidUuid(userId)) {
      try {
        const { data, error } = await supabase
          .from('ai_request_history')
          .select('*')
          .eq('user_id', userId)
          .gte('created_at', cutoffIso)
          .order('created_at', { ascending: false })
          .limit(100);
        if (!error && Array.isArray(data)) {
          supaItems = filterRecent(data.map(mapAiHistoryRow));
        }
      } catch {
        // ignore
      }
    }

    try {
      const res = await fetch(`/api/docs-ai/history?userId=${encodeURIComponent(userId)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          const map = new Map<string, AiRequestHistoryEntry>();
          [...supaItems, ...(json.items as AiRequestHistoryEntry[])].forEach((item) => {
            if (!map.has(item.id)) map.set(item.id, item);
          });
          return filterRecent(Array.from(map.values())).sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt)
          );
        }
      }
    } catch {
      // ignore
    }
    return supaItems;
  },

  async getAdminAiConfig(
    adminEmail: string
  ): Promise<{ aiConfigured: boolean; config: AiModuleConfig } | null> {
    if (!adminEmail) return null;
    const ready = await ensureSupabaseReady();
    let supabaseConfig: AiModuleConfig | null = null;
    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase
          .from('ai_module_config')
          .select('config')
          .eq('id', 'default')
          .maybeSingle();
        if (!error && data?.config) {
          supabaseConfig = { ...DEFAULT_AI_MODULE_CONFIG, ...data.config };
        }
      } catch {
        // ignore
      }
    }
    try {
      const res = await fetch(
        `/api/admin/docs-ai/config?adminEmail=${encodeURIComponent(adminEmail)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json?.config) {
          return {
            aiConfigured: Boolean(json.aiConfigured),
            config: (supabaseConfig || json.config) as AiModuleConfig,
          };
        }
      }
    } catch {
      // ignore
    }
    if (supabaseConfig) {
      return { aiConfigured: false, config: supabaseConfig };
    }
    return null;
  },

  async updateAdminAiConfig(
    adminEmail: string,
    config: Partial<AiModuleConfig>
  ): Promise<{ aiConfigured: boolean; config: AiModuleConfig }> {
    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la configuration IA'));
    }

    const mergedConfig: AiModuleConfig = {
      ...DEFAULT_AI_MODULE_CONFIG,
      ...config,
      updatedAt: new Date().toISOString(),
      updatedBy: adminEmail,
    };

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase.from('ai_module_config').upsert({
        id: 'default',
        config: mergedConfig,
        updated_at: mergedConfig.updatedAt,
        updated_by: adminEmail,
      });
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la configuration IA'));
      }
    }

    try {
      const res = await fetch('/api/admin/docs-ai/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail, config: mergedConfig }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok && json?.config) {
        return {
          aiConfigured: Boolean(json.aiConfigured),
          config: json.config as AiModuleConfig,
        };
      }
    } catch {
      // non-fatal across Vercel lambdas
    }

    return {
      aiConfigured: false,
      config: mergedConfig,
    };
  },

  async getAdminAiStats(adminEmail: string): Promise<AdminAiStatsPayload | null> {
    if (!adminEmail) return null;
    const ready = await ensureSupabaseReady();
    let supabaseConfig: AiModuleConfig | null = null;
    if (ready && isSupabaseAvailable()) {
      try {
        const { data } = await supabase
          .from('ai_module_config')
          .select('config')
          .eq('id', 'default')
          .maybeSingle();
        if (data?.config) {
          supabaseConfig = { ...DEFAULT_AI_MODULE_CONFIG, ...data.config };
        }
      } catch {
        // ignore
      }
    }
    try {
      const res = await fetch(
        `/api/admin/docs-ai/stats?adminEmail=${encodeURIComponent(adminEmail)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok) {
          const payload = json as AdminAiStatsPayload;
          if (supabaseConfig) {
            payload.config = supabaseConfig;
          }
          return payload;
        }
      }
    } catch {
      // ignore
    }
    return null;
  },

  async exportAndDownloadExtraFile(params: {
    docId: string;
    userId: string;
    format: 'docx' | 'txt';
    pageFormat?: DocPdfFormat;
    title?: string;
    generatedContent?: string;
    visualModelId?: string;
    presentationSettings?: DocCustomizationSettings;
    documentSnapshot?: GeneratedDocument;
  }): Promise<{ exportRecord: DocFileExportRecord; document: GeneratedDocument }> {
    if (!params.userId) {
      throw new DocsAiError(
        'Connecte-toi à ton compte membre SANDRINO pour exporter ce document.',
        'AUTH_REQUIRED',
        401
      );
    }

    const res = await fetch(
      `/api/generated-docs/${encodeURIComponent(params.docId)}/export-file`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: params.userId,
          format: params.format,
          pageFormat: params.pageFormat || 'A4',
          title: params.title,
          generatedContent: params.generatedContent,
          visualModelId: params.visualModelId,
          presentationSettings: params.presentationSettings,
          documentSnapshot: params.documentSnapshot,
        }),
      }
    );

    let json: any = null;
    try {
      json = await res.json();
    } catch {
      // ignore
    }

    if (!res.ok || !json?.ok || !json?.exportRecord) {
      throw new DocsAiError(
        json?.error || `Impossible de générer le fichier ${params.format.toUpperCase()}.`,
        'EXPORT_FAILED',
        res.status
      );
    }

    const exportRecord = json.exportRecord as DocFileExportRecord;
    const updatedDoc = json.document as GeneratedDocument;
    if (updatedDoc) {
      await docGenerationService.syncGeneratedDocSnapshot(updatedDoc).catch(() => {});
    }

    if (isValidUuid(params.userId)) {
      const ready = await ensureSupabaseReady();
      const hasSession = await hasActiveSupabaseSession();
      if (ready && isSupabaseAvailable() && hasSession) {
        try {
          await supabase.from('doc_file_exports').upsert(
            {
              id: exportRecord.id,
              generated_doc_id: exportRecord.generatedDocId,
              user_id: params.userId,
              user_email: exportRecord.userEmail || null,
              user_name: exportRecord.userName || null,
              template_id: exportRecord.templateId,
              template_name: exportRecord.templateName,
              category_name: exportRecord.categoryName,
              document_name: exportRecord.documentName,
              format: exportRecord.format,
              file_name: exportRecord.fileName,
              mime_type: exportRecord.mimeType,
              page_format: exportRecord.pageFormat || null,
              file_size: Number(exportRecord.fileSize || 0),
              storage_path: exportRecord.storagePath,
              doc_created_at: exportRecord.docCreatedAt,
              doc_updated_at: exportRecord.docUpdatedAt || null,
              exported_at: exportRecord.exportedAt,
            },
            { onConflict: 'id' }
          );
        } catch {
          // non-fatal
        }
      }
    }

    const downloadUrl = `/api/doc-file-exports/${encodeURIComponent(
      exportRecord.id
    )}/download?userId=${encodeURIComponent(params.userId)}&fromExport=1`;
    const fileRes = await fetch(downloadUrl, { cache: 'no-store' });
    if (!fileRes.ok) {
      throw new DocsAiError(
        `Le fichier ${params.format.toUpperCase()} a été généré mais le téléchargement a échoué.`,
        'DOWNLOAD_FAILED',
        fileRes.status
      );
    }

    const blob = await fileRes.blob();
    if (!blob || blob.size === 0) {
      throw new DocsAiError(
        `Le fichier ${params.format.toUpperCase()} généré est vide.`,
        'EMPTY_FILE',
        500
      );
    }

    triggerBrowserFileDownload(blob, exportRecord.fileName);

    window.dispatchEvent(new CustomEvent('sandrino:extra-exports-updated'));
    window.dispatchEvent(new CustomEvent('sandrino:doc-activities-updated'));

    return { exportRecord, document: updatedDoc };
  },

  async listMemberExtraExports(userId: string): Promise<DocFileExportRecord[]> {
    if (!userId) return [];
    const ready = await ensureSupabaseReady();
    const hasSession = await hasActiveSupabaseSession();
    let supaItems: DocFileExportRecord[] = [];
    if (ready && isSupabaseAvailable() && hasSession && isValidUuid(userId)) {
      try {
        const { data, error } = await supabase
          .from('doc_file_exports')
          .select('*')
          .eq('user_id', userId)
          .order('exported_at', { ascending: false });
        if (!error && Array.isArray(data)) {
          supaItems = data.map(mapDocFileExportRow);
        }
      } catch {
        // ignore
      }
    }

    try {
      const res = await fetch(`/api/doc-file-exports?userId=${encodeURIComponent(userId)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          const map = new Map<string, DocFileExportRecord>();
          [...supaItems, ...(json.items as DocFileExportRecord[]).filter((r) => r.userId === userId)].forEach(
            (r) => {
              if (!map.has(r.id)) map.set(r.id, r);
            }
          );
          return Array.from(map.values()).sort((a, b) => b.exportedAt.localeCompare(a.exportedAt));
        }
      }
    } catch {
      // ignore
    }
    return supaItems;
  },

  async redownloadExtraFile(record: DocFileExportRecord, userId: string): Promise<void> {
    if (!userId || record.userId !== userId) {
      throw new DocsAiError('Accès non autorisé à ce fichier privé.', 'FORBIDDEN', 403);
    }

    const res = await fetch(
      `/api/doc-file-exports/${encodeURIComponent(record.id)}/download?userId=${encodeURIComponent(
        userId
      )}`,
      { cache: 'no-store' }
    );
    if (!res.ok) {
      throw new DocsAiError(
        'Fichier introuvable sur le serveur. Relance un export depuis le document.',
        'FILE_NOT_FOUND',
        res.status
      );
    }

    const blob = await res.blob();
    if (!blob || blob.size === 0) {
      throw new DocsAiError('Le fichier est vide ou endommagé.', 'EMPTY_FILE', 500);
    }

    triggerBrowserFileDownload(blob, record.fileName);
    window.dispatchEvent(new CustomEvent('sandrino:doc-activities-updated'));
  },

  async deleteExtraFile(exportId: string, userId: string): Promise<void> {
    if (!exportId || !userId) return;
    await fetch(
      `/api/doc-file-exports/${encodeURIComponent(exportId)}?userId=${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    ).catch(() => {});
    if (isValidUuid(userId)) {
      const ready = await ensureSupabaseReady();
      const hasSession = await hasActiveSupabaseSession();
      if (ready && isSupabaseAvailable() && hasSession) {
        try {
          await supabase
            .from('doc_file_exports')
            .delete()
            .eq('id', exportId)
            .eq('user_id', userId);
        } catch {
          // non-fatal
        }
      }
    }
    window.dispatchEvent(new CustomEvent('sandrino:extra-exports-updated'));
    window.dispatchEvent(new CustomEvent('sandrino:doc-activities-updated'));
  },

  async readReferenceFileForAi(
    file: File,
    maxBytes: number
  ): Promise<{
    referenceText?: string;
    referenceFile?: ReferenceAttachmentPayload;
    label: string;
  }> {
    if (file.size > maxBytes) {
      const maxMb = (maxBytes / (1024 * 1024)).toFixed(1).replace('.0', '');
      throw new Error(`Le fichier « ${file.name} » dépasse la taille maximale de ${maxMb} Mo.`);
    }

    const lower = file.name.toLowerCase();
    const isText =
      file.type.startsWith('text/') ||
      lower.endsWith('.txt') ||
      lower.endsWith('.md') ||
      lower.endsWith('.csv');

    if (isText) {
      const text = await file.text();
      return {
        referenceText: text.slice(0, 12000),
        label: `${file.name} (texte extrait)`,
      };
    }

    const allowedBinary = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
    if (!allowedBinary.includes(file.type)) {
      throw new Error(
        'Format non supporté. Formats acceptés : TXT, MD, PDF, PNG, JPG, WEBP.'
      );
    }

    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const commaIdx = res.indexOf(',');
        resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
      };
      reader.onerror = () => reject(new Error('Impossible de lire le fichier joint.'));
      reader.readAsDataURL(file);
    });

    return {
      referenceFile: {
        name: file.name,
        mimeType: file.type,
        base64,
      },
      label: file.name,
    };
  },

  async readLogoDataUrlForDoc(file: File): Promise<string> {
    const maxLogoBytes = 4 * 1024 * 1024;
    if (file.size > maxLogoBytes) {
      throw new Error('Le logo doit peser au maximum 4 Mo.');
    }
    const mime = String(file.type || '').toLowerCase();
    const looksLikeLogo =
      !mime ||
      mime.startsWith('image/') ||
      /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name);
    if (!looksLikeLogo) {
      throw new Error('Format de logo accepté : PNG, JPG ou WEBP uniquement.');
    }
    const rawUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Impossible de lire le fichier image du logo.'));
      reader.readAsDataURL(file);
    });
    return await new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 480;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(rawUrl);
        }
      };
      img.onerror = () => reject(new Error('Fichier image du logo invalide ou corrompu.'));
      img.src = rawUrl;
    });
  },

  async readCustomDocImageAsDataUrl(file: File): Promise<string> {
    const maxBytes = 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new Error('L’image dépasse 10 Mo. Choisis une image plus légère.');
    }
    const mime = String(file.type || '').toLowerCase();
    const looksLikeImage =
      !mime ||
      mime.startsWith('image/') ||
      /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);
    if (!looksLikeImage) {
      throw new Error('Format non supporté. Utilise une image PNG, JPG ou WEBP.');
    }

    const rawUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
      reader.readAsDataURL(file);
    });

    // Redimensionne et compresse proprement côté client (gère Android sans type MIME, WEBP, grandes photos > 4 Mo)
    return await new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1200;
        let { width, height } = img;
        if (!width || !height) {
          reject(new Error('Dimensions de l’image invalides.'));
          return;
        }
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        const isPng = mime === 'image/png' || /\.png$/i.test(file.name);
        if (!isPng) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          if (isPng) {
            const pngUrl = canvas.toDataURL('image/png');
            if (pngUrl.length <= 550_000) {
              resolve(pngUrl);
              return;
            }
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.globalCompositeOperation = 'destination-over';
          ctx.fillRect(0, 0, width, height);
          ctx.globalCompositeOperation = 'source-over';
          let jpegUrl = canvas.toDataURL('image/jpeg', 0.84);
          if (jpegUrl.length > 550_000) {
            jpegUrl = canvas.toDataURL('image/jpeg', 0.72);
          }
          resolve(jpegUrl);
        } catch {
          resolve(rawUrl);
        }
      };
      img.onerror = () =>
        reject(new Error('Impossible de décoder cette image. Essayez une photo JPG ou PNG.'));
      img.src = rawUrl;
    });
  },

  async uploadDocSectionImage(params: {
    docId: string;
    userId: string;
    sectionHeading: string;
    sectionIndex: number;
    caption?: string;
    imageDataUrl: string;
    documentSnapshot?: GeneratedDocument;
  }): Promise<GeneratedDocument> {
    const isCoverSlot = isCoverSectionImage({
      sectionHeading: params.sectionHeading,
      sectionIndex: params.sectionIndex,
    });
    const preservedDataUrlById = new Map<string, string>(
      (params.documentSnapshot?.sectionImages || [])
        .filter((img) => Boolean(img.dataUrl))
        .map((img) => [img.id, img.dataUrl!])
    );
    const lightweightSnapshot = params.documentSnapshot
      ? {
          ...params.documentSnapshot,
          sectionImages: (params.documentSnapshot.sectionImages || []).map(
            ({ dataUrl: _drop, ...rest }) => rest
          ),
        }
      : undefined;

    let updatedDoc: GeneratedDocument | null = null;
    try {
      const res = await fetch(
        `/api/generated-docs/${encodeURIComponent(params.docId)}/images/upload`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...params,
            documentSnapshot: lightweightSnapshot,
          }),
        }
      );
      const json = await res.json().catch(() => null);
      if (res.status === 400 || res.status === 403) {
        throw new DocsAiError(
          json?.error || "Impossible d'ajouter cette image au document.",
          'IMAGE_UPLOAD_FAILED',
          res.status
        );
      }
      if (res.ok && json?.ok && json?.document) {
        updatedDoc = json.document as GeneratedDocument;
      }
    } catch (err: any) {
      if (err instanceof DocsAiError) throw err;
    }

    if (updatedDoc) {
      const newImageId =
        updatedDoc.sectionImages?.find((img) =>
          isCoverSlot
            ? isCoverSectionImage(img) && img.source === 'custom-upload'
            : img.sectionHeading.toLowerCase() === params.sectionHeading.toLowerCase() &&
              img.source === 'custom-upload'
        )?.id ||
        updatedDoc.sectionImages?.[updatedDoc.sectionImages.length - 1]?.id;

      const cleanedImages = (updatedDoc.sectionImages || [])
        .filter((img) => {
          if (!isCoverSlot) return true;
          if (!isCoverSectionImage(img)) return true;
          return img.id === newImageId;
        })
        .map((img) =>
          img.dataUrl || !preservedDataUrlById.has(img.id)
            ? img
            : { ...img, dataUrl: preservedDataUrlById.get(img.id) }
        );

      updatedDoc = {
        ...updatedDoc,
        sectionImages: cleanedImages,
      };
    } else if (
      params.documentSnapshot &&
      /^data:image\/(png|jpeg|jpg);base64,/i.test(params.imageDataUrl)
    ) {
      const mimeType: 'image/png' | 'image/jpeg' = /^data:image\/png;/i.test(
        params.imageDataUrl
      )
        ? 'image/png'
        : 'image/jpeg';
      const newImg: DocSectionImage = {
        id: `docimg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        sectionHeading: isCoverSlot ? '__COVER__' : params.sectionHeading,
        sectionIndex: isCoverSlot ? -1 : Math.max(0, params.sectionIndex),
        caption: isCoverSlot
          ? ''
          : String(params.caption || `Illustration — ${params.sectionHeading}`).trim(),
        mimeType,
        width: 1200,
        height: 675,
        source: 'custom-upload',
        dataUrl: params.imageDataUrl,
        createdAt: new Date().toISOString(),
      };
      const remainingImages = (params.documentSnapshot.sectionImages || []).filter((img) =>
        isCoverSlot
          ? !isCoverSectionImage(img)
          : img.sectionHeading.toLowerCase() !== params.sectionHeading.toLowerCase() &&
            img.sectionIndex !== params.sectionIndex
      );
      updatedDoc = {
        ...params.documentSnapshot,
        sectionImages: [...remainingImages, newImg].sort(
          (a, b) => a.sectionIndex - b.sectionIndex
        ),
        presentationSettings: params.documentSnapshot.presentationSettings
          ? { ...params.documentSnapshot.presentationSettings, includeSectionImages: true }
          : params.documentSnapshot.presentationSettings,
        updatedAt: new Date().toISOString(),
      };
    }

    if (!updatedDoc) {
      throw new DocsAiError(
        "Impossible d'ajouter cette image au document.",
        'IMAGE_UPLOAD_FAILED',
        500
      );
    }

    await docGenerationService.syncGeneratedDocSnapshot(updatedDoc).catch(() => {});
    return updatedDoc;
  },

  async regenerateDocSectionImage(params: {
    docId: string;
    userId: string;
    sectionHeading: string;
    sectionIndex: number;
    excerpt?: string;
    bullets?: string[];
    documentSnapshot?: GeneratedDocument;
  }): Promise<GeneratedDocument> {
    const isCoverSlot = isCoverSectionImage({
      sectionHeading: params.sectionHeading,
      sectionIndex: params.sectionIndex,
    });
    const preservedDataUrlById = new Map<string, string>(
      (params.documentSnapshot?.sectionImages || [])
        .filter((img) => Boolean(img.dataUrl))
        .map((img) => [img.id, img.dataUrl!])
    );
    const lightweightSnapshot = params.documentSnapshot
      ? {
          ...params.documentSnapshot,
          sectionImages: (params.documentSnapshot.sectionImages || []).map(
            ({ dataUrl: _drop, ...rest }) => rest
          ),
        }
      : undefined;

    const res = await fetch(
      `/api/generated-docs/${encodeURIComponent(params.docId)}/images/regenerate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...params,
          documentSnapshot: lightweightSnapshot,
        }),
      }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.document) {
      throw new DocsAiError(
        json?.error ||
          "L’IA n’a pas pu générer cette image pour le moment ; importe ou colle ta propre image PNG/JPG.",
        'IMAGE_GEN_FAILED',
        res.status
      );
    }
    const rawDoc = json.document as GeneratedDocument;
    const generatedImgId = (json.image as DocSectionImage | undefined)?.id;
    const updatedDoc: GeneratedDocument = {
      ...rawDoc,
      sectionImages: (rawDoc.sectionImages || [])
        .filter((img) => {
          if (!isCoverSlot || !generatedImgId) return true;
          if (!isCoverSectionImage(img)) return true;
          return img.id === generatedImgId;
        })
        .map((img) =>
          img.dataUrl || !preservedDataUrlById.has(img.id)
            ? img
            : { ...img, dataUrl: preservedDataUrlById.get(img.id) }
        ),
    };
    await docGenerationService.syncGeneratedDocSnapshot(updatedDoc).catch(() => {});
    return updatedDoc;
  },

  async deleteDocSectionImage(params: {
    docId: string;
    imageId: string;
    userId: string;
    documentSnapshot?: GeneratedDocument;
  }): Promise<GeneratedDocument> {
    const preservedDataUrlById = new Map<string, string>(
      (params.documentSnapshot?.sectionImages || [])
        .filter((img) => Boolean(img.dataUrl))
        .map((img) => [img.id, img.dataUrl!])
    );
    const lightweightSnapshot = params.documentSnapshot
      ? {
          ...params.documentSnapshot,
          sectionImages: (params.documentSnapshot.sectionImages || []).map(
            ({ dataUrl: _drop, ...rest }) => rest
          ),
        }
      : undefined;

    const res = await fetch(
      `/api/generated-docs/${encodeURIComponent(params.docId)}/images/${encodeURIComponent(
        params.imageId
      )}?userId=${encodeURIComponent(params.userId)}`,
      {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: params.userId,
          documentSnapshot: lightweightSnapshot,
        }),
      }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.document) {
      throw new DocsAiError(
        json?.error || 'Impossible de supprimer cette illustration.',
        'IMAGE_DELETE_FAILED',
        res.status
      );
    }
    const rawDoc = json.document as GeneratedDocument;
    const updatedDoc: GeneratedDocument = {
      ...rawDoc,
      sectionImages: (rawDoc.sectionImages || [])
        .filter((img) => img.id !== params.imageId)
        .map((img) =>
          img.dataUrl || !preservedDataUrlById.has(img.id)
            ? img
            : { ...img, dataUrl: preservedDataUrlById.get(img.id) }
        ),
    };
    await docGenerationService.syncGeneratedDocSnapshot(updatedDoc).catch(() => {});
    return updatedDoc;
  },
};
