import fs from 'node:fs';
import { resolveDataFilePath } from './runtimePaths.js';
import {
  AdminDocsActionCategory,
  AdminDocsActionLog,
  AdminDocsConsultationLog,
  DocActivityAction,
  DocActivityEvent,
} from '../src/types/sandrino.js';

const ACTIVITIES_FILE = resolveDataFilePath('.sandrino-doc-activities.json');
const ADMIN_CONSULT_FILE = resolveDataFilePath('.sandrino-docs-admin-consultations.json');
const LEGACY_ADMIN_CONSULT_FILE = resolveDataFilePath('.sandrino-docs-admin-audit.json');
const ADMIN_ACTIONS_FILE = resolveDataFilePath('.sandrino-docs-admin-actions.json');

const ACTIVITY_TTL_MS = 24 * 60 * 60 * 1000;

function pruneRecent24h<T extends { createdAt: string }>(events: T[]): T[] {
  const cutoff = Date.now() - ACTIVITY_TTL_MS;
  return events.filter((e) => {
    const t = Date.parse(e.createdAt);
    return Number.isFinite(t) && t >= cutoff;
  });
}

function pruneExpiredActivities(events: DocActivityEvent[]): DocActivityEvent[] {
  return pruneRecent24h(events);
}

function readActivitiesStore(): DocActivityEvent[] {
  try {
    if (fs.existsSync(ACTIVITIES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ACTIVITIES_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        const raw = parsed as DocActivityEvent[];
        const pruned = pruneExpiredActivities(raw);
        if (pruned.length !== raw.length) {
          writeActivitiesStore(pruned);
        }
        return pruned;
      }
    }
  } catch {
    // ignore corrupted cache
  }
  return [];
}

function writeActivitiesStore(events: DocActivityEvent[]): void {
  try {
    fs.writeFileSync(ACTIVITIES_FILE, JSON.stringify(events), 'utf-8');
  } catch {
    // non-fatal
  }
}

function readConsultationStore(): AdminDocsConsultationLog[] {
  try {
    if (fs.existsSync(ADMIN_CONSULT_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ADMIN_CONSULT_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        const raw = parsed as AdminDocsConsultationLog[];
        const pruned = pruneRecent24h(raw);
        if (pruned.length !== raw.length) writeConsultationStore(pruned);
        return pruned;
      }
    } else if (fs.existsSync(LEGACY_ADMIN_CONSULT_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LEGACY_ADMIN_CONSULT_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        const pruned = pruneRecent24h(parsed as AdminDocsConsultationLog[]);
        writeConsultationStore(pruned);
        return pruned;
      }
    }
  } catch {
    // ignore corrupted cache
  }
  writeConsultationStore([]);
  return [];
}

function writeConsultationStore(logs: AdminDocsConsultationLog[]): void {
  try {
    fs.writeFileSync(ADMIN_CONSULT_FILE, JSON.stringify(logs), 'utf-8');
  } catch {
    // non-fatal
  }
}

function readAdminActionsStore(): AdminDocsActionLog[] {
  try {
    if (fs.existsSync(ADMIN_ACTIONS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ADMIN_ACTIONS_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        const raw = parsed as AdminDocsActionLog[];
        const pruned = pruneRecent24h(raw);
        if (pruned.length !== raw.length) writeAdminActionsStore(pruned);
        return pruned;
      }
    }
  } catch {
    // ignore
  }
  return [];
}

function writeAdminActionsStore(logs: AdminDocsActionLog[]): void {
  try {
    fs.writeFileSync(ADMIN_ACTIONS_FILE, JSON.stringify(logs), 'utf-8');
  } catch {
    // non-fatal
  }
}

let activitiesStore: DocActivityEvent[] = readActivitiesStore();
let consultationStore: AdminDocsConsultationLog[] = readConsultationStore();
let adminActionsStore: AdminDocsActionLog[] = readAdminActionsStore();

export function recordDocActivity(params: {
  userId: string;
  userEmail?: string;
  userName?: string;
  action: DocActivityAction;
  targetType: DocActivityEvent['targetType'];
  targetId: string;
  documentName: string;
  templateId?: string;
  templateName?: string;
  categoryName?: string;
  details?: string;
}): DocActivityEvent | null {
  const cleanUserId = String(params.userId || '').trim();
  if (!cleanUserId) return null;

  const now = new Date().toISOString();
  const event: DocActivityEvent = {
    id: `dact-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId: cleanUserId,
    userEmail: params.userEmail,
    userName: params.userName,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    documentName: params.documentName || params.templateName || 'Document SANDRINO DOCS',
    templateId: params.templateId,
    templateName: params.templateName,
    categoryName: params.categoryName,
    details: params.details,
    createdAt: now,
  };

  activitiesStore = pruneExpiredActivities([event, ...activitiesStore]).slice(0, 5000);
  writeActivitiesStore(activitiesStore);
  return event;
}

export function listUserDocActivities(userId: string): DocActivityEvent[] {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) return [];
  const pruned = pruneExpiredActivities(activitiesStore);
  if (pruned.length !== activitiesStore.length) {
    activitiesStore = pruned;
    writeActivitiesStore(activitiesStore);
  }
  return activitiesStore
    .filter((a) => a.userId === cleanUserId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function countAllDownloadEvents(): number {
  return activitiesStore.filter((a) => a.action === 'download_pdf').length;
}

export function recordAdminDocsConsultation(params: {
  adminEmail: string;
  action: string;
  query?: string;
  resultsCount: number;
}): AdminDocsConsultationLog {
  const log: AdminDocsConsultationLog = {
    id: `admc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    adminEmail: params.adminEmail,
    action: params.action,
    query: params.query ? String(params.query).trim() : undefined,
    resultsCount: Math.max(0, Number(params.resultsCount) || 0),
    createdAt: new Date().toISOString(),
  };
  consultationStore = pruneRecent24h([log, ...consultationStore]).slice(0, 1000);
  writeConsultationStore(consultationStore);
  return log;
}

export function listAdminDocsConsultations(): AdminDocsConsultationLog[] {
  const pruned = pruneRecent24h(consultationStore);
  if (pruned.length !== consultationStore.length) {
    consultationStore = pruned;
    writeConsultationStore(consultationStore);
  }
  return [...consultationStore].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function recordAdminDocsAction(params: {
  adminEmail: string;
  category: AdminDocsActionCategory;
  action: string;
  targetId?: string;
  targetLabel?: string;
  reason?: string;
  details?: string;
}): AdminDocsActionLog {
  const entry: AdminDocsActionLog = {
    id: `admact-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    adminEmail: String(params.adminEmail || '').trim(),
    category: params.category,
    action: String(params.action || '').trim(),
    targetId: params.targetId ? String(params.targetId).trim() : undefined,
    targetLabel: params.targetLabel ? String(params.targetLabel).trim() : undefined,
    reason: params.reason ? String(params.reason).trim() : undefined,
    details: params.details ? String(params.details).trim() : undefined,
    createdAt: new Date().toISOString(),
  };
  adminActionsStore = pruneRecent24h([entry, ...adminActionsStore]).slice(0, 2000);
  writeAdminActionsStore(adminActionsStore);
  return entry;
}

export function listAdminDocsActions(): AdminDocsActionLog[] {
  const pruned = pruneRecent24h(adminActionsStore);
  if (pruned.length !== adminActionsStore.length) {
    adminActionsStore = pruned;
    writeAdminActionsStore(adminActionsStore);
  }
  return [...adminActionsStore].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
