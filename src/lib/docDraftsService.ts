import {
  supabase,
  isSupabaseConfigured,
  isSupabaseAvailable,
  ensureSupabaseReady,
  formatSupabaseWriteError,
} from './supabase';
import { DocDraft, DocDraftStatus } from '../types/sandrino';

const STORAGE_PREFIX = 'sandrino_doc_drafts_';
const PENDING_DRAFT_PREFIX = 'sandrino_pending_doc_form_';

const isValidUuid = (id?: string | null): boolean =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

function readLocalUserDrafts(userId: string): DocDraft[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return (parsed as DocDraft[])
          .filter((d) => d.userId === userId)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      }
    }
  } catch {
    // ignore storage read error
  }
  return [];
}

function writeLocalUserDrafts(userId: string, drafts: DocDraft[], emit = false): void {
  if (!userId) return;
  try {
    const sanitized = drafts
      .filter((d) => d.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(sanitized));
    if (emit) {
      window.dispatchEvent(new CustomEvent('sandrino:doc-drafts-updated'));
    }
  } catch (err) {
    console.warn('Unable to save doc drafts locally:', err);
  }
}

export const docDraftsService = {
  async listUserDrafts(userId: string): Promise<DocDraft[]> {
    if (!userId) return [];
    const localDrafts = readLocalUserDrafts(userId);
    const ready = await ensureSupabaseReady();

    // 1. Supabase (authoritative across devices/Vercel lambdas, filtered by user_id + RLS)
    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      try {
        const { data, error } = await supabase
          .from('doc_drafts')
          .select('*')
          .eq('user_id', userId)
          .order('updated_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          const mapped: DocDraft[] = data.map((row: any) => ({
            id: row.id,
            userId: row.user_id,
            userEmail: row.user_email || undefined,
            templateId: row.template_id,
            templateName: row.template_name,
            customTitle: row.custom_title || undefined,
            categoryId: row.category_id,
            categoryName: row.category_name,
            status: (row.status as DocDraftStatus) || 'brouillon',
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            data: row.data || {},
          }));
          writeLocalUserDrafts(userId, mapped);
          return mapped;
        }
      } catch {
        // fallback below
      }
    }

    // 2. Server store fallback (non-UUID or offline Supabase)
    try {
      const res = await fetch(`/api/doc-drafts?userId=${encodeURIComponent(userId)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          const serverItems = (json.items as DocDraft[]).filter((d) => d.userId === userId);
          const mergedMap = new Map<string, DocDraft>();
          [...serverItems, ...localDrafts].forEach((d) => {
            const existing = mergedMap.get(d.id);
            if (!existing || d.updatedAt > existing.updatedAt) {
              mergedMap.set(d.id, d);
            }
          });
          const merged = Array.from(mergedMap.values()).sort((a, b) =>
            b.updatedAt.localeCompare(a.updatedAt)
          );
          writeLocalUserDrafts(userId, merged);
          return merged;
        }
      }
    } catch {
      // ignore offline
    }

    return localDrafts;
  },

  async getUserDraft(draftId: string, userId: string): Promise<DocDraft | null> {
    if (!draftId || !userId) return null;
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      try {
        const { data, error } = await supabase
          .from('doc_drafts')
          .select('*')
          .eq('id', draftId)
          .eq('user_id', userId)
          .maybeSingle();

        if (!error && data && data.user_id === userId) {
          return {
            id: data.id,
            userId: data.user_id,
            userEmail: data.user_email || undefined,
            templateId: data.template_id,
            templateName: data.template_name,
            customTitle: data.custom_title || undefined,
            categoryId: data.category_id,
            categoryName: data.category_name,
            status: (data.status as DocDraftStatus) || 'brouillon',
            createdAt: data.created_at,
            updatedAt: data.updated_at,
            data: data.data || {},
          };
        }
      } catch {
        // ignore
      }
    }

    // Check server with ownership enforcement
    try {
      const res = await fetch(
        `/api/doc-drafts/${encodeURIComponent(draftId)}?userId=${encodeURIComponent(userId)}`,
        { cache: 'no-store' }
      );
      if (res.status === 403) {
        return null;
      }
      if (res.ok) {
        const json = await res.json();
        if (json?.draft && json.draft.userId === userId) {
          return json.draft as DocDraft;
        }
      }
    } catch {
      // fallback below
    }

    const local = readLocalUserDrafts(userId).find((d) => d.id === draftId);
    if (local && local.userId === userId) {
      return local;
    }

    return null;
  },

  async saveUserDraft(draft: DocDraft): Promise<DocDraft> {
    if (!draft.userId) {
      throw new Error('Connexion requise pour sauvegarder ce document.');
    }

    const now = new Date().toISOString();
    const record: DocDraft = {
      ...draft,
      createdAt: draft.createdAt || now,
      updatedAt: now,
    };

    const current = readLocalUserDrafts(record.userId);
    const exists = current.some((d) => d.id === record.id);
    const updated = exists
      ? current.map((d) => (d.id === record.id ? record : d))
      : [record, ...current];
    writeLocalUserDrafts(record.userId, updated, true);

    try {
      const res = await fetch(`/api/doc-drafts/${encodeURIComponent(record.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draft: record }),
      });
      if (res.status === 403) {
        throw new Error('Accès refusé : vous ne pouvez pas modifier le document d’un autre membre.');
      }
    } catch (err: any) {
      if (err?.message?.includes('Accès refusé')) throw err;
    }

    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && isValidUuid(record.userId) && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'ce brouillon'));
    }

    if (ready && isSupabaseAvailable() && isValidUuid(record.userId)) {
      const { error } = await supabase.from('doc_drafts').upsert({
        id: record.id,
        user_id: record.userId,
        user_email: record.userEmail || null,
        template_id: record.templateId,
        template_name: record.templateName,
        custom_title: record.customTitle || null,
        category_id: record.categoryId,
        category_name: record.categoryName,
        status: record.status,
        data: record.data,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
      });
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'ce brouillon'));
      }
    }

    window.dispatchEvent(new CustomEvent('sandrino:doc-activities-updated'));
    return record;
  },

  async renameDraft(draft: DocDraft, newTitle: string): Promise<DocDraft> {
    const cleanTitle = newTitle.trim();
    if (!cleanTitle) {
      throw new Error('Le nom du document ne peut pas être vide.');
    }
    return this.saveUserDraft({
      ...draft,
      customTitle: cleanTitle,
    });
  },

  async deleteUserDraft(draftId: string, userId: string): Promise<void> {
    if (!draftId || !userId) return;
    const filtered = readLocalUserDrafts(userId).filter((d) => d.id !== draftId);
    writeLocalUserDrafts(userId, filtered, true);

    try {
      await fetch(
        `/api/doc-drafts/${encodeURIComponent(draftId)}?userId=${encodeURIComponent(userId)}`,
        { method: 'DELETE' }
      );
    } catch {
      // ignore
    }

    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && isValidUuid(userId) && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la suppression de ce brouillon'));
    }

    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      const { error } = await supabase
        .from('doc_drafts')
        .delete()
        .eq('id', draftId)
        .eq('user_id', userId);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la suppression de ce brouillon'));
      }
    }

    window.dispatchEvent(new CustomEvent('sandrino:doc-activities-updated'));
  },

  stashPendingGuestForm(templateId: string, data: Record<string, any>): void {
    try {
      sessionStorage.setItem(`${PENDING_DRAFT_PREFIX}${templateId}`, JSON.stringify(data));
    } catch {
      // ignore
    }
  },

  popPendingGuestForm(templateId: string): Record<string, any> | null {
    try {
      const key = `${PENDING_DRAFT_PREFIX}${templateId}`;
      const raw = sessionStorage.getItem(key);
      if (!raw) return null;
      sessionStorage.removeItem(key);
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  },
};
