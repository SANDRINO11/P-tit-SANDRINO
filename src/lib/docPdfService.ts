import {
  supabase,
  isSupabaseConfigured,
  isSupabaseAvailable,
  ensureSupabaseReady,
  formatSupabaseWriteError,
} from './supabase';
import {
  AdminPdfExportStats,
  DocCustomizationSettings,
  DocPdfFormat,
  ExportedPdfRecord,
  GeneratedDocument,
} from '../types/sandrino';
import { docGenerationService } from './docGenerationService';

const PDF_EXPORTS_STORAGE_PREFIX = 'sandrino_pdf_exports_';

const isValidUuid = (id?: string | null): boolean =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

function readLocalPdfExports(userId: string): ExportedPdfRecord[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(`${PDF_EXPORTS_STORAGE_PREFIX}${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return (parsed as ExportedPdfRecord[])
          .filter((r) => r.userId === userId)
          .sort((a, b) => b.exportedAt.localeCompare(a.exportedAt));
      }
    }
  } catch {
    // ignore storage read error
  }
  return [];
}

function writeLocalPdfExports(
  userId: string,
  records: ExportedPdfRecord[],
  emit = false
): void {
  if (!userId) return;
  try {
    const sanitized = records
      .filter((r) => r.userId === userId)
      .sort((a, b) => b.exportedAt.localeCompare(a.exportedAt));
    localStorage.setItem(`${PDF_EXPORTS_STORAGE_PREFIX}${userId}`, JSON.stringify(sanitized));
    if (emit) {
      window.dispatchEvent(new CustomEvent('sandrino:pdf-exports-updated'));
    }
  } catch (err) {
    console.warn('Unable to store pdf exports locally:', err);
  }
}

function triggerBrowserPdfDownload(blob: Blob, fileName: string): void {
  const safeName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 1500);
}

export class PdfExportError extends Error {
  code: string;
  constructor(message: string, code = 'PDF_EXPORT_FAILED') {
    super(message);
    this.name = 'PdfExportError';
    this.code = code;
  }
}

export function formatFileSizeLabel(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export const docPdfService = {
  async exportAndDownloadPdf(params: {
    docId: string;
    userId: string;
    pageFormat: DocPdfFormat;
    title?: string;
    generatedContent?: string;
    visualModelId?: string;
    presentationSettings?: DocCustomizationSettings;
    documentSnapshot?: GeneratedDocument;
  }): Promise<{ exportRecord: ExportedPdfRecord; document: GeneratedDocument }> {
    if (!params.userId) {
      throw new PdfExportError(
        'Connecte-toi à ton compte membre SANDRINO pour exporter ce document en PDF.',
        'AUTH_REQUIRED'
      );
    }

    let exportRes: Response;
    try {
      exportRes = await fetch(
        `/api/generated-docs/${encodeURIComponent(params.docId)}/export-pdf`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: params.userId,
            pageFormat: params.pageFormat,
            title: params.title,
            generatedContent: params.generatedContent,
            visualModelId: params.visualModelId,
            presentationSettings: params.presentationSettings,
            documentSnapshot: params.documentSnapshot,
          }),
        }
      );
    } catch {
      throw new PdfExportError(
        'Connexion au serveur impossible pour générer le fichier PDF. Vérifie ta connexion et réessaie.',
        'NETWORK_ERROR'
      );
    }

    let json: any = null;
    try {
      json = await exportRes.json();
    } catch {
      // ignore non-json
    }

    if (exportRes.status === 403) {
      throw new PdfExportError(
        'Accès refusé : tu ne peux exporter en PDF que tes propres documents.',
        'FORBIDDEN'
      );
    }

    if (!exportRes.ok || !json?.ok || !json?.exportRecord) {
      throw new PdfExportError(
        json?.error || "Impossible de générer le fichier PDF pour ce document.",
        'PDF_EXPORT_FAILED'
      );
    }

    const exportRecord = json.exportRecord as ExportedPdfRecord;
    const updatedDoc = json.document as GeneratedDocument;
    if (updatedDoc) {
      await docGenerationService.syncGeneratedDocSnapshot(updatedDoc).catch(() => {});
    }

    // Téléchargement réel du fichier binaire PDF
    const downloadUrl = `/api/pdf-exports/${encodeURIComponent(exportRecord.id)}/download?userId=${encodeURIComponent(params.userId)}&fromExport=1`;
    const fileRes = await fetch(downloadUrl, { cache: 'no-store' });
    if (!fileRes.ok) {
      throw new PdfExportError(
        'Le fichier PDF a été généré mais le téléchargement a échoué. Réessaie depuis « Mes documents ».',
        'DOWNLOAD_FAILED'
      );
    }

    const pdfBlob = await fileRes.blob();
    if (!pdfBlob || pdfBlob.size < 100) {
      throw new PdfExportError('Le fichier PDF généré semble vide.', 'EMPTY_PDF');
    }

    triggerBrowserPdfDownload(pdfBlob, exportRecord.fileName);

    // Enregistrement dans la liste locale du membre
    const current = readLocalPdfExports(params.userId);
    const nextList = [exportRecord, ...current.filter((r) => r.id !== exportRecord.id)];
    writeLocalPdfExports(params.userId, nextList, true);

    // Sauvegarde privée Supabase (bucket privé + table pdf_exports) si actif
    const ready = await ensureSupabaseReady(true);
    if (ready && isSupabaseAvailable() && isValidUuid(params.userId)) {
      const storagePath = `${params.userId}/${exportRecord.id}.pdf`;
      const { error: storageErr } = await supabase.storage
        .from('private_member_pdfs')
        .upload(storagePath, pdfBlob, {
          contentType: 'application/pdf',
          upsert: true,
        });
      if (storageErr) {
        console.error('Supabase storage upload PDF error:', storageErr);
      }

      const { error: dbErr } = await supabase.from('pdf_exports').upsert({
        id: exportRecord.id,
        generated_doc_id: exportRecord.generatedDocId,
        user_id: exportRecord.userId,
        user_email: exportRecord.userEmail || null,
        user_name: exportRecord.userName || null,
        template_id: exportRecord.templateId,
        template_name: exportRecord.templateName,
        category_name: exportRecord.categoryName,
        document_name: exportRecord.documentName,
        file_name: exportRecord.fileName,
        page_format: exportRecord.pageFormat,
        file_size: exportRecord.fileSize,
        storage_path: storagePath,
        doc_created_at: exportRecord.docCreatedAt,
        doc_updated_at: exportRecord.docUpdatedAt || exportRecord.docCreatedAt,
        exported_at: exportRecord.exportedAt,
      });
      if (dbErr) {
        console.error('Supabase pdf_exports upsert error:', dbErr);
      }
    }

    window.dispatchEvent(new CustomEvent('sandrino:doc-activities-updated'));
    return { exportRecord, document: updatedDoc };
  },

  async redownloadPdf(record: ExportedPdfRecord, userId: string): Promise<void> {
    if (!userId || record.userId !== userId) {
      throw new PdfExportError('Accès non autorisé à ce fichier PDF privé.', 'FORBIDDEN');
    }

    // 1. Téléchargement via serveur Express avec contrôle strict d'appartenance
    try {
      const res = await fetch(
        `/api/pdf-exports/${encodeURIComponent(record.id)}/download?userId=${encodeURIComponent(userId)}`,
        { cache: 'no-store' }
      );
      if (res.status === 403) {
        throw new PdfExportError('Accès non autorisé à ce fichier PDF privé.', 'FORBIDDEN');
      }
      if (res.ok) {
        const blob = await res.blob();
        if (blob.size > 100) {
          triggerBrowserPdfDownload(blob, record.fileName);
          window.dispatchEvent(new CustomEvent('sandrino:doc-activities-updated'));
          return;
        }
      }
    } catch (err: any) {
      if (err instanceof PdfExportError) throw err;
    }

    // 2. Fallback via bucket privé Supabase si configuré
    if (isSupabaseAvailable() && isValidUuid(userId)) {
      const storagePath = record.storagePath.includes('/')
        ? record.storagePath
        : `${userId}/${record.id}.pdf`;
      const { data, error } = await supabase.storage
        .from('private_member_pdfs')
        .download(storagePath);
      if (!error && data) {
        triggerBrowserPdfDownload(data, record.fileName);
        return;
      }
    }

    throw new PdfExportError(
      'Fichier PDF introuvable sur le serveur. Ouvre le document pour relancer un export PDF.',
      'FILE_NOT_FOUND'
    );
  },

  async listUserPdfExports(userId: string): Promise<ExportedPdfRecord[]> {
    if (!userId) return [];
    const local = readLocalPdfExports(userId);
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      try {
        const { data, error } = await supabase
          .from('pdf_exports')
          .select('*')
          .eq('user_id', userId)
          .order('exported_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          const mapped: ExportedPdfRecord[] = data.map((row: any) => ({
            id: row.id,
            generatedDocId: row.generated_doc_id,
            userId: row.user_id,
            userEmail: row.user_email || undefined,
            userName: row.user_name || undefined,
            templateId: row.template_id,
            templateName: row.template_name,
            categoryName: row.category_name,
            documentName: row.document_name,
            fileName: row.file_name,
            pageFormat: (row.page_format || 'A4') as DocPdfFormat,
            fileSize: Number(row.file_size) || 0,
            storagePath: row.storage_path,
            docCreatedAt: row.doc_created_at,
            docUpdatedAt: row.doc_updated_at || undefined,
            exportedAt: row.exported_at,
          }));
          writeLocalPdfExports(userId, mapped);
          return mapped;
        }
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch(`/api/pdf-exports?userId=${encodeURIComponent(userId)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          const serverItems = (json.items as ExportedPdfRecord[]).filter(
            (r) => r.userId === userId
          );
          const mergedMap = new Map<string, ExportedPdfRecord>();
          [...serverItems, ...local].forEach((r) => {
            if (!mergedMap.has(r.id)) mergedMap.set(r.id, r);
          });
          const merged = Array.from(mergedMap.values()).sort((a, b) =>
            b.exportedAt.localeCompare(a.exportedAt)
          );
          writeLocalPdfExports(userId, merged);
          return merged;
        }
      }
    } catch {
      // fallback below
    }

    return local;
  },

  async deletePdfExport(exportId: string, userId: string): Promise<void> {
    if (!exportId || !userId) return;
    const existing = readLocalPdfExports(userId).find((r) => r.id === exportId);
    const filtered = readLocalPdfExports(userId).filter((r) => r.id !== exportId);
    writeLocalPdfExports(userId, filtered, true);

    try {
      await fetch(
        `/api/pdf-exports/${encodeURIComponent(exportId)}?userId=${encodeURIComponent(userId)}`,
        { method: 'DELETE' }
      );
    } catch {
      // ignore
    }

    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && isValidUuid(userId) && (!ready || !isSupabaseAvailable())) {
      throw new PdfExportError(
        formatSupabaseWriteError(new Error('Failed to fetch'), 'la suppression de ce PDF'),
        'SUPABASE_UNAVAILABLE'
      );
    }

    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      if (existing?.storagePath) {
        await supabase.storage.from('private_member_pdfs').remove([existing.storagePath]);
      }
      const { error } = await supabase
        .from('pdf_exports')
        .delete()
        .eq('id', exportId)
        .eq('user_id', userId);
      if (error) {
        throw new PdfExportError(
          formatSupabaseWriteError(error, 'la suppression de ce PDF'),
          'DELETE_FAILED'
        );
      }
    }
    window.dispatchEvent(new CustomEvent('sandrino:doc-activities-updated'));
  },

  async getAdminPdfExportStats(adminEmail: string): Promise<AdminPdfExportStats | null> {
    if (!adminEmail) return null;
    try {
      const res = await fetch(
        `/api/admin/pdf-exports?adminEmail=${encodeURIComponent(adminEmail)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        return (await res.json()) as AdminPdfExportStats;
      }
    } catch {
      // ignore
    }
    return null;
  },
};
