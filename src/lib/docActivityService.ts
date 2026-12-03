import { supabase, isSupabaseAvailable } from './supabase';
import {
  AdminDocsActionCategory,
  AdminDocsActionLog,
  AdminDocsDashboardPayload,
  AdminDocsLibraryOverview,
  DocActivityAction,
  DocActivityEvent,
} from '../types/sandrino';

const ACTIVITY_PREFIX = 'sandrino_doc_activities_';

const isValidUuid = (id?: string | null): boolean =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

function readLocalActivities(userId: string): DocActivityEvent[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(`${ACTIVITY_PREFIX}${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return (parsed as DocActivityEvent[])
          .filter((e) => e.userId === userId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      }
    }
  } catch {
    // ignore
  }
  return [];
}

function writeLocalActivities(userId: string, events: DocActivityEvent[]): void {
  if (!userId) return;
  try {
    const sanitized = events
      .filter((e) => e.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 300);
    localStorage.setItem(`${ACTIVITY_PREFIX}${userId}`, JSON.stringify(sanitized));
  } catch {
    // ignore
  }
}

export function emitActivitiesUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sandrino:doc-activities-updated'));
  }
}

export const docActivityService = {
  async listUserActivities(userId: string): Promise<DocActivityEvent[]> {
    if (!userId) return [];
    const local = readLocalActivities(userId);

    try {
      const res = await fetch(
        `/api/doc-activities?userId=${encodeURIComponent(userId)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          const serverItems = (json.items as DocActivityEvent[]).filter(
            (e) => e.userId === userId
          );
          writeLocalActivities(userId, serverItems);
          return serverItems;
        }
      }
    } catch {
      // fallback below
    }

    if (isSupabaseAvailable() && isValidUuid(userId)) {
      try {
        const { data, error } = await supabase
          .from('doc_activity_logs')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(200);

        if (!error && Array.isArray(data)) {
          const mapped: DocActivityEvent[] = data.map((row: any) => ({
            id: row.id,
            userId: row.user_id,
            userEmail: row.user_email || undefined,
            userName: row.user_name || undefined,
            action: row.action as DocActivityAction,
            targetType: row.target_type,
            targetId: row.target_id,
            documentName: row.document_name,
            templateId: row.template_id || undefined,
            templateName: row.template_name || undefined,
            categoryName: row.category_name || undefined,
            details: row.details || undefined,
            createdAt: row.created_at,
          }));
          if (mapped.length > 0) {
            writeLocalActivities(userId, mapped);
            return mapped;
          }
        }
      } catch {
        // fallback local
      }
    }

    return local;
  },

  async getAdminDocsLibraryOverview(
    adminEmail: string,
    search = ''
  ): Promise<AdminDocsLibraryOverview | null> {
    if (!adminEmail) return null;
    try {
      const params = new URLSearchParams({ adminEmail });
      if (search.trim()) params.set('search', search.trim());
      const res = await fetch(`/api/admin/docs-library-overview?${params.toString()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json?.overview) {
          return json.overview as AdminDocsLibraryOverview;
        }
      }
    } catch {
      // ignore
    }
    return null;
  },

  async getAdminDocsFullDashboard(
    adminEmail: string
  ): Promise<AdminDocsDashboardPayload | null> {
    if (!adminEmail) return null;
    try {
      const res = await fetch(
        `/api/admin/docs-full-dashboard?adminEmail=${encodeURIComponent(adminEmail)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json?.dashboard) {
          return json.dashboard as AdminDocsDashboardPayload;
        }
      }
    } catch {
      // ignore
    }
    return null;
  },

  async listAdminDocsActions(adminEmail: string): Promise<AdminDocsActionLog[]> {
    if (!adminEmail) return [];
    try {
      const res = await fetch(
        `/api/admin/docs-actions?adminEmail=${encodeURIComponent(adminEmail)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && Array.isArray(json?.items)) {
          return json.items as AdminDocsActionLog[];
        }
      }
    } catch {
      // ignore
    }
    return [];
  },

  async logAdminDocsAction(params: {
    adminEmail: string;
    category: AdminDocsActionCategory;
    action: string;
    targetId?: string;
    targetLabel?: string;
    reason?: string;
    details?: string;
  }): Promise<void> {
    try {
      await fetch('/api/admin/docs-actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
    } catch {
      // non-fatal
    }
  },
};
