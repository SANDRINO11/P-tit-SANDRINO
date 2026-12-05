import fs from 'node:fs';
import { resolveDataFilePath } from './runtimePaths.js';
import {
  AdminNotification,
  AdminNotificationType,
  DEFAULT_NOTIFICATION_SETTINGS,
  DocsPaymentRequest,
  MemberCreditAccount,
  MemberNotification,
  MemberNotificationCategory,
  MemberRegistryRecord,
  NotificationSettings,
  SupportTicketMirror,
} from '../src/types/sandrino.js';

const ADMIN_NOTIFS_FILE = resolveDataFilePath('.sandrino-admin-notifications.json');
const NOTIF_SETTINGS_FILE = resolveDataFilePath('.sandrino-notification-settings.json');
const MEMBERS_REGISTRY_FILE = resolveDataFilePath('.sandrino-members-registry.json');
const SUPPORT_MIRROR_FILE = resolveDataFilePath('.sandrino-support-mirror.json');

function readJsonArray<T>(filePath: string): T[] {
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    }
  } catch {
    // fallback
  }
  return [];
}

function writeJsonArray<T>(filePath: string, data: T[]): void {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data), 'utf-8');
  } catch {
    // non-fatal
  }
}

function readSettingsFile(): NotificationSettings {
  try {
    if (fs.existsSync(NOTIF_SETTINGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(NOTIF_SETTINGS_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        return {
          ...DEFAULT_NOTIFICATION_SETTINGS,
          ...parsed,
          externalPaidSmsOrEmailEnabled: false,
        };
      }
    }
  } catch {
    // fallback
  }
  const initialSettings = { ...DEFAULT_NOTIFICATION_SETTINGS };
  try {
    fs.writeFileSync(NOTIF_SETTINGS_FILE, JSON.stringify(initialSettings, null, 2), 'utf-8');
  } catch {
    // non-fatal
  }
  return initialSettings;
}

let adminNotifsStore: AdminNotification[] = readJsonArray<AdminNotification>(ADMIN_NOTIFS_FILE);
let notifSettingsStore: NotificationSettings = readSettingsFile();
let membersRegistryStore: MemberRegistryRecord[] =
  readJsonArray<MemberRegistryRecord>(MEMBERS_REGISTRY_FILE);
let supportMirrorStore: SupportTicketMirror[] =
  readJsonArray<SupportTicketMirror>(SUPPORT_MIRROR_FILE);

export function getNotificationSettings(): NotificationSettings {
  return {
    ...notifSettingsStore,
    externalPaidSmsOrEmailEnabled: false,
  };
}

export function updateNotificationSettings(
  next: Partial<NotificationSettings>,
  adminEmail: string
): NotificationSettings {
  const updated: NotificationSettings = {
    memberPaymentsEnabled:
      typeof next.memberPaymentsEnabled === 'boolean'
        ? next.memberPaymentsEnabled
        : notifSettingsStore.memberPaymentsEnabled,
    memberSubscriptionsEnabled:
      typeof next.memberSubscriptionsEnabled === 'boolean'
        ? next.memberSubscriptionsEnabled
        : notifSettingsStore.memberSubscriptionsEnabled,
    memberCreditsEnabled:
      typeof next.memberCreditsEnabled === 'boolean'
        ? next.memberCreditsEnabled
        : notifSettingsStore.memberCreditsEnabled,
    memberDocumentsEnabled:
      typeof next.memberDocumentsEnabled === 'boolean'
        ? next.memberDocumentsEnabled
        : notifSettingsStore.memberDocumentsEnabled,
    memberAnnouncementsEnabled:
      typeof next.memberAnnouncementsEnabled === 'boolean'
        ? next.memberAnnouncementsEnabled
        : notifSettingsStore.memberAnnouncementsEnabled,
    adminPaymentsEnabled:
      typeof next.adminPaymentsEnabled === 'boolean'
        ? next.adminPaymentsEnabled
        : notifSettingsStore.adminPaymentsEnabled,
    adminRegistrationsEnabled:
      typeof next.adminRegistrationsEnabled === 'boolean'
        ? next.adminRegistrationsEnabled
        : notifSettingsStore.adminRegistrationsEnabled,
    adminRenewalsEnabled:
      typeof next.adminRenewalsEnabled === 'boolean'
        ? next.adminRenewalsEnabled
        : notifSettingsStore.adminRenewalsEnabled,
    adminExpirationsEnabled:
      typeof next.adminExpirationsEnabled === 'boolean'
        ? next.adminExpirationsEnabled
        : notifSettingsStore.adminExpirationsEnabled,
    adminGenerationErrorsEnabled:
      typeof next.adminGenerationErrorsEnabled === 'boolean'
        ? next.adminGenerationErrorsEnabled
        : notifSettingsStore.adminGenerationErrorsEnabled,
    adminSupportEnabled:
      typeof next.adminSupportEnabled === 'boolean'
        ? next.adminSupportEnabled
        : notifSettingsStore.adminSupportEnabled,
    expiryAlert7Days:
      typeof next.expiryAlert7Days === 'boolean'
        ? next.expiryAlert7Days
        : notifSettingsStore.expiryAlert7Days,
    expiryAlert3Days:
      typeof next.expiryAlert3Days === 'boolean'
        ? next.expiryAlert3Days
        : notifSettingsStore.expiryAlert3Days,
    expiryAlertSameDay:
      typeof next.expiryAlertSameDay === 'boolean'
        ? next.expiryAlertSameDay
        : notifSettingsStore.expiryAlertSameDay,
    exhaustedCreditsAlert:
      typeof next.exhaustedCreditsAlert === 'boolean'
        ? next.exhaustedCreditsAlert
        : notifSettingsStore.exhaustedCreditsAlert,
    externalPaidSmsOrEmailEnabled: false,
    updatedAt: new Date().toISOString(),
    updatedBy: adminEmail,
  };
  notifSettingsStore = updated;
  try {
    fs.writeFileSync(NOTIF_SETTINGS_FILE, JSON.stringify(updated), 'utf-8');
  } catch {
    // non-fatal
  }
  return getNotificationSettings();
}

export function isMemberNotificationCategoryEnabled(
  category?: MemberNotificationCategory
): boolean {
  const s = notifSettingsStore;
  switch (category) {
    case 'paiements':
      return s.memberPaymentsEnabled;
    case 'abonnements':
      return s.memberSubscriptionsEnabled;
    case 'credits':
      return s.memberCreditsEnabled;
    case 'documents':
      return s.memberDocumentsEnabled;
    case 'nouveautes':
      return s.memberAnnouncementsEnabled;
    default:
      return true;
  }
}

export function isAdminNotificationTypeEnabled(type: AdminNotificationType): boolean {
  const s = notifSettingsStore;
  switch (type) {
    case 'payment_submitted':
    case 'payment_rejected':
      return s.adminPaymentsEnabled;
    case 'member_registered':
      return s.adminRegistrationsEnabled;
    case 'renewal_requested':
      return s.adminRenewalsEnabled;
    case 'subscription_expiring':
      return s.adminExpirationsEnabled;
    case 'doc_generation_error':
      return s.adminGenerationErrorsEnabled;
    case 'support_ticket':
      return s.adminSupportEnabled;
    default:
      return true;
  }
}

export function addAdminNotification(params: {
  type: AdminNotificationType;
  title: string;
  message: string;
  targetUserId?: string;
  targetUserName?: string;
  targetUserEmail?: string;
  referenceId?: string;
  dedupeKey?: string;
}): AdminNotification | null {
  if (!isAdminNotificationTypeEnabled(params.type)) {
    return null;
  }

  if (params.dedupeKey) {
    const existing = adminNotifsStore.find((n) => n.dedupeKey === params.dedupeKey);
    if (existing) {
      return existing;
    }
  }

  const notif: AdminNotification = {
    id: `anotif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type: params.type,
    title: params.title,
    message: params.message,
    targetUserId: params.targetUserId,
    targetUserName: params.targetUserName,
    targetUserEmail: params.targetUserEmail,
    referenceId: params.referenceId,
    isRead: false,
    dedupeKey: params.dedupeKey,
    createdAt: new Date().toISOString(),
  };

  adminNotifsStore = [notif, ...adminNotifsStore].slice(0, 1000);
  writeJsonArray(ADMIN_NOTIFS_FILE, adminNotifsStore);
  return notif;
}

export function listAdminNotifications(): AdminNotification[] {
  return [...adminNotifsStore].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getUnreadAdminNotificationsCount(): number {
  return adminNotifsStore.filter((n) => !n.isRead).length;
}

export function toggleAdminNotificationRead(
  notificationId: string,
  isRead?: boolean
): AdminNotification | null {
  const idx = adminNotifsStore.findIndex((n) => n.id === notificationId);
  if (idx === -1) return null;
  const nextRead = typeof isRead === 'boolean' ? isRead : !adminNotifsStore[idx].isRead;
  adminNotifsStore[idx] = { ...adminNotifsStore[idx], isRead: nextRead };
  writeJsonArray(ADMIN_NOTIFS_FILE, adminNotifsStore);
  return adminNotifsStore[idx];
}

export function markAllAdminNotificationsRead(): void {
  let changed = false;
  adminNotifsStore = adminNotifsStore.map((n) => {
    if (!n.isRead) {
      changed = true;
      return { ...n, isRead: true };
    }
    return n;
  });
  if (changed) {
    writeJsonArray(ADMIN_NOTIFS_FILE, adminNotifsStore);
  }
}

export function deleteReadAdminNotifications(): {
  deletedCount: number;
  remaining: AdminNotification[];
} {
  const beforeCount = adminNotifsStore.length;
  adminNotifsStore = adminNotifsStore.filter((n) => !n.isRead);
  const deletedCount = beforeCount - adminNotifsStore.length;
  if (deletedCount > 0) {
    writeJsonArray(ADMIN_NOTIFS_FILE, adminNotifsStore);
  }
  return {
    deletedCount,
    remaining: listAdminNotifications(),
  };
}

export function deleteReadAdminNotificationById(
  notificationId: string
): { deleted: boolean } {
  const idx = adminNotifsStore.findIndex((n) => n.id === notificationId);
  if (idx === -1) return { deleted: false };
  if (!adminNotifsStore[idx].isRead) {
    throw new Error('ONLY_READ_DELETABLE');
  }
  adminNotifsStore = adminNotifsStore.filter((_, i) => i !== idx);
  writeJsonArray(ADMIN_NOTIFS_FILE, adminNotifsStore);
  return { deleted: true };
}

export function clearAllAdminNotifications(): { deletedCount: number } {
  const deletedCount = adminNotifsStore.length;
  adminNotifsStore = [];
  writeJsonArray(ADMIN_NOTIFS_FILE, []);
  return { deletedCount };
}

export function upsertMemberRegistry(params: {
  userId: string;
  fullName?: string;
  email?: string;
  phone?: string;
  role?: 'member' | 'admin';
  status?: 'active' | 'suspended';
  isRegistration?: boolean;
}): { record: MemberRegistryRecord; createdNow: boolean } {
  const cleanId = String(params.userId || '').trim();
  const nowIso = new Date().toISOString();
  const idx = membersRegistryStore.findIndex((m) => m.userId === cleanId);

  if (idx !== -1) {
    const prev = membersRegistryStore[idx];
    const updated: MemberRegistryRecord = {
      ...prev,
      fullName: params.fullName?.trim() || prev.fullName,
      email: params.email?.trim().toLowerCase() || prev.email,
      phone: params.phone?.trim() || prev.phone,
      role: params.role || prev.role,
      status: params.status || prev.status,
      lastAccessAt: nowIso,
    };
    membersRegistryStore[idx] = updated;
    writeJsonArray(MEMBERS_REGISTRY_FILE, membersRegistryStore);
    return { record: updated, createdNow: false };
  }

  const emailLower = (params.email || '').trim().toLowerCase();
  const isOwner = emailLower === 'petitsandrino1@gmail.com';
  const record: MemberRegistryRecord = {
    userId: cleanId,
    fullName:
      params.fullName?.trim() ||
      (isOwner ? 'Pétit SANDRINO' : emailLower.split('@')[0] || 'Membre SANDRINO'),
    email: emailLower,
    phone: params.phone?.trim() || undefined,
    role: isOwner ? 'admin' : params.role || 'member',
    status: params.status || 'active',
    registeredAt: nowIso,
    lastAccessAt: nowIso,
  };
  membersRegistryStore = [record, ...membersRegistryStore].slice(0, 5000);
  writeJsonArray(MEMBERS_REGISTRY_FILE, membersRegistryStore);

  if (params.isRegistration && !isOwner) {
    addAdminNotification({
      type: 'member_registered',
      title: `Nouveau membre inscrit : ${record.fullName}`,
      message: `${record.fullName} (${record.email || record.userId}) vient de créer son compte membre sur SANDRINO.`,
      targetUserId: record.userId,
      targetUserName: record.fullName,
      targetUserEmail: record.email,
      referenceId: record.userId,
      dedupeKey: `admin:member-reg:${record.userId}`,
    });
  }

  return { record, createdNow: true };
}

export function listMembersRegistry(): MemberRegistryRecord[] {
  return [...membersRegistryStore].sort((a, b) =>
    b.lastAccessAt.localeCompare(a.lastAccessAt)
  );
}

export function getMemberRegistryRecord(userId: string): MemberRegistryRecord | null {
  return membersRegistryStore.find((m) => m.userId === userId) || null;
}

export function deleteMemberFromRegistry(userId: string): boolean {
  const cleanId = String(userId || '').trim();
  if (!cleanId) return false;
  const before = membersRegistryStore.length;
  membersRegistryStore = membersRegistryStore.filter((m) => m.userId !== cleanId);
  if (membersRegistryStore.length !== before) {
    writeJsonArray(MEMBERS_REGISTRY_FILE, membersRegistryStore);
    return true;
  }
  return false;
}

export function mirrorSupportTicketCreated(ticket: SupportTicketMirror): void {
  const cleanId = String(ticket.id || ticket.ticketNumber || '').trim();
  if (!cleanId) return;
  const idx = supportMirrorStore.findIndex(
    (t) => t.id === ticket.id || t.ticketNumber === ticket.ticketNumber
  );
  if (idx !== -1) {
    supportMirrorStore[idx] = { ...supportMirrorStore[idx], ...ticket };
  } else {
    supportMirrorStore = [ticket, ...supportMirrorStore].slice(0, 2000);
    addAdminNotification({
      type: 'support_ticket',
      title: `Nouvelle demande d'assistance (${ticket.ticketNumber})`,
      message: `${ticket.senderName} (${ticket.senderEmail}) · [${ticket.category}] ${ticket.subject}`,
      targetUserId: ticket.userId || undefined,
      targetUserName: ticket.senderName,
      targetUserEmail: ticket.senderEmail,
      referenceId: ticket.ticketNumber,
      dedupeKey: `admin:support:${ticket.ticketNumber}`,
    });
  }
  writeJsonArray(SUPPORT_MIRROR_FILE, supportMirrorStore);
}

export function updateSupportMirrorStatus(
  ticketId: string,
  status: SupportTicketMirror['status']
): void {
  const idx = supportMirrorStore.findIndex(
    (t) => t.id === ticketId || t.ticketNumber === ticketId
  );
  if (idx === -1) return;
  supportMirrorStore[idx] = {
    ...supportMirrorStore[idx],
    status,
    updatedAt: new Date().toISOString(),
  };
  writeJsonArray(SUPPORT_MIRROR_FILE, supportMirrorStore);
}

export function listMemberSupportMirror(
  userId: string,
  userEmail?: string
): SupportTicketMirror[] {
  const lowerEmail = (userEmail || '').trim().toLowerCase();
  return supportMirrorStore
    .filter(
      (t) =>
        t.userId === userId ||
        (lowerEmail && t.senderEmail.toLowerCase() === lowerEmail)
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function evaluateMemberAlerts(params: {
  account: MemberCreditAccount;
  emitMemberNotification: (notif: {
    userId: string;
    type: MemberNotification['type'];
    category: MemberNotificationCategory;
    title: string;
    message: string;
    dedupeKey: string;
  }) => void;
}): void {
  const { account, emitMemberNotification } = params;
  const settings = notifSettingsStore;

  // 1. Alertes d'expiration d'abonnement (7 jours, 3 jours, jour même, expiré)
  if (account.expiresAt) {
    const expMs = Date.parse(account.expiresAt);
    if (!Number.isNaN(expMs)) {
      const nowMs = Date.now();
      const diffMs = expMs - nowMs;
      const DAY_MS = 24 * 60 * 60 * 1000;
      const daysLeft = Math.ceil(diffMs / DAY_MS);

      if (diffMs <= 0) {
        if (settings.memberSubscriptionsEnabled) {
          emitMemberNotification({
            userId: account.userId,
            type: 'subscription_expired',
            category: 'abonnements',
            title: `Abonnement expiré (${account.planName})`,
            message: `Votre formule ${account.planName} a expiré le ${new Date(
              account.expiresAt
            ).toLocaleDateString('fr-FR')}. Renouvelez votre abonnement pour continuer à générer des documents.`,
            dedupeKey: `member:expired:${account.userId}:${account.expiresAt}`,
          });
        }
      } else if (diffMs <= DAY_MS && settings.expiryAlertSameDay) {
        if (settings.memberSubscriptionsEnabled) {
          emitMemberNotification({
            userId: account.userId,
            type: 'subscription_expiring_soon',
            category: 'abonnements',
            title: `Votre abonnement expire aujourd'hui`,
            message: `Votre formule ${account.planName} arrive à échéance aujourd'hui (${new Date(
              account.expiresAt
            ).toLocaleDateString('fr-FR')}). Pensez à la renouveler dès maintenant.`,
            dedupeKey: `member:expiry:0d:${account.userId}:${account.expiresAt}`,
          });
        }
        addAdminNotification({
          type: 'subscription_expiring',
          title: `Expiration aujourd'hui : ${account.userName || account.userEmail || account.userId}`,
          message: `L'abonnement ${account.planName} de ${account.userName || account.userEmail || account.userId} expire aujourd'hui.`,
          targetUserId: account.userId,
          targetUserName: account.userName,
          targetUserEmail: account.userEmail,
          referenceId: account.planId,
          dedupeKey: `admin:expiry:0d:${account.userId}:${account.expiresAt}`,
        });
      } else if (daysLeft <= 3 && settings.expiryAlert3Days) {
        if (settings.memberSubscriptionsEnabled) {
          emitMemberNotification({
            userId: account.userId,
            type: 'subscription_expiring_soon',
            category: 'abonnements',
            title: `Abonnement : expiration dans ${daysLeft} jour${daysLeft > 1 ? 's' : ''}`,
            message: `Votre formule ${account.planName} expire le ${new Date(
              account.expiresAt
            ).toLocaleDateString('fr-FR')}. Renouvelez avant l'échéance pour éviter toute interruption.`,
            dedupeKey: `member:expiry:3d:${account.userId}:${account.expiresAt}`,
          });
        }
        addAdminNotification({
          type: 'subscription_expiring',
          title: `Abonnement expire dans ${daysLeft} j : ${account.userName || account.userEmail || account.userId}`,
          message: `L'abonnement ${account.planName} expire le ${new Date(account.expiresAt).toLocaleDateString('fr-FR')}.`,
          targetUserId: account.userId,
          targetUserName: account.userName,
          targetUserEmail: account.userEmail,
          referenceId: account.planId,
          dedupeKey: `admin:expiry:3d:${account.userId}:${account.expiresAt}`,
        });
      } else if (daysLeft <= 7 && settings.expiryAlert7Days) {
        if (settings.memberSubscriptionsEnabled) {
          emitMemberNotification({
            userId: account.userId,
            type: 'subscription_expiring_soon',
            category: 'abonnements',
            title: `Abonnement : expiration dans ${daysLeft} jours`,
            message: `Votre formule ${account.planName} arrivera à expiration le ${new Date(
              account.expiresAt
            ).toLocaleDateString('fr-FR')}.`,
            dedupeKey: `member:expiry:7d:${account.userId}:${account.expiresAt}`,
          });
        }
        addAdminNotification({
          type: 'subscription_expiring',
          title: `Abonnement expire dans ${daysLeft} j : ${account.userName || account.userEmail || account.userId}`,
          message: `La formule ${account.planName} de ${account.userName || account.userEmail || account.userId} approche de son échéance (${new Date(account.expiresAt).toLocaleDateString('fr-FR')}).`,
          targetUserId: account.userId,
          targetUserName: account.userName,
          targetUserEmail: account.userEmail,
          referenceId: account.planId,
          dedupeKey: `admin:expiry:7d:${account.userId}:${account.expiresAt}`,
        });
      }
    }
  }

  // 2. Alerte crédits épuisés (1 alerte par cycle d'épuisement)
  if (
    account.creditsAvailable <= 0 &&
    account.status === 'active' &&
    settings.exhaustedCreditsAlert &&
    settings.memberCreditsEnabled
  ) {
    emitMemberNotification({
      userId: account.userId,
      type: 'credits_exhausted',
      category: 'credits',
      title: `Crédits SANDRINO DOCS épuisés`,
      message: `Vous avez utilisé l'ensemble de vos crédits sur la formule ${account.planName}. Souscrivez à un nouveau forfait pour générer de nouveaux documents.`,
      dedupeKey: `member:exhausted:${account.userId}:${account.creditsTotal}:${account.creditsUsed}`,
    });
  }
}

export function evaluateAdminSystemAlerts(params: {
  accounts: MemberCreditAccount[];
  pendingPayments: DocsPaymentRequest[];
  emitMemberNotification: (notif: {
    userId: string;
    type: MemberNotification['type'];
    category: MemberNotificationCategory;
    title: string;
    message: string;
    dedupeKey: string;
  }) => void;
}): void {
  for (const account of params.accounts) {
    evaluateMemberAlerts({
      account,
      emitMemberNotification: params.emitMemberNotification,
    });
  }

  for (const p of params.pendingPayments) {
    if (p.status === 'pending') {
      addAdminNotification({
        type: 'payment_submitted',
        title: `Paiement en attente de validation (${p.id})`,
        message: `${p.payerName} (${p.senderPhone}) a soumis ${p.amountPaid.toLocaleString('fr-FR')} FCFA via ${p.paymentMethod} pour ${p.planName} · Réf. ${p.transactionRef}.`,
        targetUserId: p.userId,
        targetUserName: p.payerName || p.userName,
        targetUserEmail: p.userEmail,
        referenceId: p.id,
        dedupeKey: `admin:pending-pay:${p.id}`,
      });
    }
  }
}
