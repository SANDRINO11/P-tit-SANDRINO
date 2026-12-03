import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AdminDocsPaymentsOverview,
  DEFAULT_PAYMENT_SETTINGS,
  DocsPaymentMethod,
  DocsPaymentRequest,
  MemberCreditSummary,
  MemberNotification,
  MemberNotificationCategory,
  PaymentSettings,
  SubscriptionPlan,
} from '../src/types/sandrino';
import {
  activateSubscriptionFromOrder,
  getPlanById,
  markPendingSubscriptionOrderRejected,
  registerPendingSubscriptionOrder,
} from './docsCreditsEngine';
import {
  addAdminNotification,
  isMemberNotificationCategoryEnabled,
  upsertMemberRegistry,
} from './docsNotificationsEngine';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PAYMENTS_STORE_FILE = path.resolve(__dirname, '..', '.sandrino-docs-payments.json');
const PAYMENT_SETTINGS_FILE = path.resolve(__dirname, '..', '.sandrino-payment-settings.json');
const MEMBER_NOTIFS_FILE = path.resolve(__dirname, '..', '.sandrino-member-notifications.json');
const RECEIPTS_DIR = path.resolve(__dirname, '..', '.sandrino-private-receipts');

interface StoredPaymentEntry extends DocsPaymentRequest {
  receiptStoredName?: string;
}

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

function readPaymentSettingsStore(): PaymentSettings {
  try {
    if (fs.existsSync(PAYMENT_SETTINGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PAYMENT_SETTINGS_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        const merged = { ...DEFAULT_PAYMENT_SETTINGS, ...parsed };
        if (String(merged.supportEmail || '').trim().toLowerCase() === 'petitsandrino1@gmail.com') {
          merged.supportEmail = 'contact@sandrino.tg';
          try {
            fs.writeFileSync(PAYMENT_SETTINGS_FILE, JSON.stringify(merged), 'utf-8');
          } catch {
            // non-fatal
          }
        }
        return merged;
      }
    }
  } catch {
    // fallback
  }
  return { ...DEFAULT_PAYMENT_SETTINGS };
}

let paymentsStore: StoredPaymentEntry[] = readJsonArray<StoredPaymentEntry>(PAYMENTS_STORE_FILE);
let paymentSettingsStore: PaymentSettings = readPaymentSettingsStore();
let memberNotifsStore: MemberNotification[] = readJsonArray<MemberNotification>(MEMBER_NOTIFS_FILE);

function ensureReceiptsDir(): void {
  if (!fs.existsSync(RECEIPTS_DIR)) {
    fs.mkdirSync(RECEIPTS_DIR, { recursive: true });
  }
}

function toPublicPayment(entry: StoredPaymentEntry): DocsPaymentRequest {
  const { receiptStoredName: _hidden, ...pub } = entry;
  return {
    ...pub,
    validatedBy:
      pub.validatedBy && pub.validatedBy.trim().toLowerCase() === 'petitsandrino1@gmail.com'
        ? 'Administration SANDRINO'
        : pub.validatedBy,
  };
}

export function normalizeTransactionRef(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function normalizeDocsPaymentMethod(raw: string): DocsPaymentMethod {
  const lower = String(raw || '').trim().toLowerCase();
  if (lower.includes('flooz') || lower.includes('moov')) {
    return 'Flooz Togo';
  }
  if (lower.includes('mixx') || lower.includes('yas') || lower.includes('t-money') || lower.includes('tmoney')) {
    return 'Mixx by Yas Togo';
  }
  throw new Error('Moyen de paiement non reconnu. Choisissez Flooz Togo ou Mixx by Yas Togo.');
}

export function getServerPaymentSettings(): PaymentSettings {
  return { ...paymentSettingsStore };
}

export function updateServerPaymentSettings(next: Partial<PaymentSettings>): PaymentSettings {
  const updated: PaymentSettings = {
    tmoneyEnabled: typeof next.tmoneyEnabled === 'boolean' ? next.tmoneyEnabled : paymentSettingsStore.tmoneyEnabled,
    tmoneyNumber: next.tmoneyNumber !== undefined ? String(next.tmoneyNumber).trim() : paymentSettingsStore.tmoneyNumber,
    tmoneyName: next.tmoneyName !== undefined ? String(next.tmoneyName).trim() : paymentSettingsStore.tmoneyName,
    tmoneyInstructions:
      next.tmoneyInstructions !== undefined
        ? String(next.tmoneyInstructions).trim()
        : paymentSettingsStore.tmoneyInstructions,
    moovEnabled: typeof next.moovEnabled === 'boolean' ? next.moovEnabled : paymentSettingsStore.moovEnabled,
    moovNumber: next.moovNumber !== undefined ? String(next.moovNumber).trim() : paymentSettingsStore.moovNumber,
    moovName: next.moovName !== undefined ? String(next.moovName).trim() : paymentSettingsStore.moovName,
    moovInstructions:
      next.moovInstructions !== undefined
        ? String(next.moovInstructions).trim()
        : paymentSettingsStore.moovInstructions,
    whatsappNumber:
      next.whatsappNumber !== undefined ? String(next.whatsappNumber).trim() : paymentSettingsStore.whatsappNumber,
    smsAlertNumber:
      next.smsAlertNumber !== undefined ? String(next.smsAlertNumber).trim() : paymentSettingsStore.smsAlertNumber,
    supportEmail:
      next.supportEmail !== undefined ? String(next.supportEmail).trim() : paymentSettingsStore.supportEmail,
  };
  paymentSettingsStore = updated;
  try {
    fs.writeFileSync(PAYMENT_SETTINGS_FILE, JSON.stringify(updated), 'utf-8');
  } catch {
    // non-fatal
  }
  return { ...paymentSettingsStore };
}

export function addServerMemberNotification(params: {
  userId: string;
  orderId?: string;
  type: MemberNotification['type'];
  category?: MemberNotificationCategory;
  title: string;
  message: string;
  dedupeKey?: string;
}): MemberNotification | null {
  const cleanUserId = String(params.userId || '').trim();
  if (!cleanUserId) return null;

  const inferredCategory: MemberNotificationCategory =
    params.category ||
    (params.type === 'payment_validated' || params.type === 'payment_rejected'
      ? 'paiements'
      : params.type === 'subscription_activated' ||
        params.type === 'subscription_expiring_soon' ||
        params.type === 'subscription_expired'
      ? 'abonnements'
      : params.type === 'credits_added' ||
        params.type === 'credits_consumed' ||
        params.type === 'credits_exhausted'
      ? 'credits'
      : params.type === 'doc_generated' || params.type === 'doc_failed'
      ? 'documents'
      : params.type === 'feature_announcement'
      ? 'nouveautes'
      : params.type === 'support_reply'
      ? 'support'
      : 'paiements');

  if (!isMemberNotificationCategoryEnabled(inferredCategory)) {
    return null;
  }

  if (params.dedupeKey) {
    const existing = memberNotifsStore.find(
      (n) => n.userId === cleanUserId && n.dedupeKey === params.dedupeKey
    );
    if (existing) return existing;
  }

  const notif: MemberNotification = {
    id: `mnotif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId: cleanUserId,
    orderId: params.orderId,
    type: params.type,
    category: inferredCategory,
    title: params.title,
    message: params.message,
    isRead: false,
    dedupeKey: params.dedupeKey,
    createdAt: new Date().toISOString(),
  };
  memberNotifsStore = [notif, ...memberNotifsStore].slice(0, 2000);
  writeJsonArray(MEMBER_NOTIFS_FILE, memberNotifsStore);
  return notif;
}

export function listServerMemberNotifications(userId: string): MemberNotification[] {
  const clean = String(userId || '').trim();
  if (!clean) return [];
  return memberNotifsStore
    .filter((n) => n.userId === clean)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function markServerMemberNotificationsRead(userId: string): void {
  const clean = String(userId || '').trim();
  if (!clean) return;
  let changed = false;
  memberNotifsStore = memberNotifsStore.map((n) => {
    if (n.userId === clean && !n.isRead) {
      changed = true;
      return { ...n, isRead: true };
    }
    return n;
  });
  if (changed) {
    writeJsonArray(MEMBER_NOTIFS_FILE, memberNotifsStore);
  }
}

export function toggleServerMemberNotificationRead(
  userId: string,
  notificationId: string,
  isRead?: boolean
): MemberNotification | null {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) return null;
  const idx = memberNotifsStore.findIndex((n) => n.id === notificationId);
  if (idx === -1) return null;
  if (memberNotifsStore[idx].userId !== cleanUserId) {
    throw new Error('FORBIDDEN');
  }
  const nextRead = typeof isRead === 'boolean' ? isRead : !memberNotifsStore[idx].isRead;
  memberNotifsStore[idx] = { ...memberNotifsStore[idx], isRead: nextRead };
  writeJsonArray(MEMBER_NOTIFS_FILE, memberNotifsStore);
  return memberNotifsStore[idx];
}

export function deleteReadServerMemberNotifications(userId: string): {
  deletedCount: number;
  remaining: MemberNotification[];
} {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) {
    return { deletedCount: 0, remaining: [] };
  }
  const beforeCount = memberNotifsStore.length;
  memberNotifsStore = memberNotifsStore.filter(
    (n) => !(n.userId === cleanUserId && n.isRead === true)
  );
  const deletedCount = beforeCount - memberNotifsStore.length;
  if (deletedCount > 0) {
    writeJsonArray(MEMBER_NOTIFS_FILE, memberNotifsStore);
  }
  return {
    deletedCount,
    remaining: listServerMemberNotifications(cleanUserId),
  };
}

export function deleteReadServerMemberNotificationById(
  userId: string,
  notificationId: string
): { deleted: boolean } {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) return { deleted: false };
  const idx = memberNotifsStore.findIndex((n) => n.id === notificationId);
  if (idx === -1) return { deleted: false };
  if (memberNotifsStore[idx].userId !== cleanUserId) {
    throw new Error('FORBIDDEN');
  }
  if (!memberNotifsStore[idx].isRead) {
    throw new Error('ONLY_READ_DELETABLE');
  }
  memberNotifsStore = memberNotifsStore.filter((_, i) => i !== idx);
  writeJsonArray(MEMBER_NOTIFS_FILE, memberNotifsStore);
  return { deleted: true };
}

export function broadcastFeatureAnnouncementToMembers(params: {
  title: string;
  message: string;
  userIds: string[];
}): number {
  if (!isMemberNotificationCategoryEnabled('nouveautes')) {
    return 0;
  }
  const uniqueIds = Array.from(new Set(params.userIds.filter(Boolean)));
  const dedupeStamp = `feature:${Date.now()}`;
  let sentCount = 0;
  for (const uid of uniqueIds) {
    const res = addServerMemberNotification({
      userId: uid,
      type: 'feature_announcement',
      category: 'nouveautes',
      title: params.title,
      message: params.message,
      dedupeKey: `${dedupeStamp}:${uid}`,
    });
    if (res) sentCount++;
  }
  return sentCount;
}

const ALLOWED_RECEIPT_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

export class DuplicateReferenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DuplicateReferenceError';
  }
}

export function submitDocsPaymentRequest(params: {
  orderNumber?: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  payerName: string;
  senderPhone: string;
  planId: string;
  amountPaid: number;
  paymentMethod: string;
  transactionRef: string;
  paymentDate?: string;
  receiptBase64?: string;
  receiptFileName?: string;
  receiptMimeType?: string;
  loyaltyDiscountPercent?: number;
  loyaltyDiscountLabel?: string;
}): DocsPaymentRequest {
  const cleanUserId = String(params.userId || '').trim();
  if (!cleanUserId) {
    throw new Error('Compte membre requis pour soumettre un paiement.');
  }

  const cleanPayerName = String(params.payerName || '').trim();
  if (cleanPayerName.length < 2) {
    throw new Error('Veuillez saisir votre nom complet.');
  }

  const cleanPhone = String(params.senderPhone || '').trim();
  const digits = cleanPhone.replace(/\D/g, '');
  if (digits.length < 8) {
    throw new Error('Veuillez saisir un numéro de téléphone Mobile Money valide.');
  }

  const method = normalizeDocsPaymentMethod(params.paymentMethod);

  // Vérifier que l'opérateur est actif et configuré dans l'administration
  if (method === 'Mixx by Yas Togo') {
    if (!paymentSettingsStore.tmoneyEnabled || !paymentSettingsStore.tmoneyNumber.trim()) {
      throw new Error('Le moyen de paiement Mixx by Yas Togo est temporairement indisponible.');
    }
  } else {
    if (!paymentSettingsStore.moovEnabled || !paymentSettingsStore.moovNumber.trim()) {
      throw new Error('Le moyen de paiement Flooz Togo est temporairement indisponible.');
    }
  }

  const plan = getPlanById(String(params.planId || '').trim());
  if (!plan || !plan.isActive || plan.price <= 0) {
    throw new Error("Formule d'abonnement payante invalide ou inactive.");
  }

  const cleanRef = String(params.transactionRef || '').trim();
  const normalizedRef = normalizeTransactionRef(cleanRef);
  if (normalizedRef.length < 3) {
    throw new Error('Veuillez saisir une référence de transaction valide.');
  }

  // Prévention stricte des doublons de référence sur les paiements en attente ou déjà validés
  const duplicate = paymentsStore.find(
    (p) => p.normalizedRef === normalizedRef && (p.status === 'pending' || p.status === 'validated')
  );
  if (duplicate) {
    throw new DuplicateReferenceError(
      `Cette référence de transaction (${cleanRef}) a déjà été utilisée pour la demande ${duplicate.id}.`
    );
  }

  const parsedAmountPaid = Math.round(Number(params.amountPaid) || 0);
  if (parsedAmountPaid <= 0) {
    throw new Error('Veuillez indiquer le montant exact envoyé.');
  }

  const discountPct = Math.min(80, Math.max(0, Math.trunc(Number(params.loyaltyDiscountPercent) || 0)));
  const expectedAmount =
    discountPct > 0
      ? Math.max(0, Math.round(plan.price * (1 - discountPct / 100)))
      : plan.price;

  const nowIso = new Date().toISOString();
  const id = `PAY-DOCS-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const orderNumber =
    String(params.orderNumber || '').trim() ||
    `SND-DOCS-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

  let hasReceipt = false;
  let receiptStoredName: string | undefined;
  let safeOriginalFileName: string | undefined;
  let safeMimeType: string | undefined;

  if (params.receiptBase64 && typeof params.receiptBase64 === 'string') {
    let rawBase64 = params.receiptBase64.trim();
    let detectedMime = String(params.receiptMimeType || '').toLowerCase().trim();

    const dataUriMatch = rawBase64.match(/^data:([^;]+);base64,(.+)$/i);
    if (dataUriMatch) {
      detectedMime = dataUriMatch[1].toLowerCase().trim();
      rawBase64 = dataUriMatch[2];
    }

    const ext = ALLOWED_RECEIPT_MIME[detectedMime];
    if (!ext) {
      throw new Error('Format de justificatif non autorisé (PNG, JPG, WEBP ou PDF uniquement).');
    }

    const buf = Buffer.from(rawBase64, 'base64');
    if (buf.length === 0 || buf.length > 4 * 1024 * 1024) {
      throw new Error('Le justificatif ne doit pas dépasser 4 Mo.');
    }

    ensureReceiptsDir();
    const safeName = `receipt-${id.replace(/[^A-Z0-9-]/gi, '')}.${ext}`;
    const targetPath = path.resolve(RECEIPTS_DIR, safeName);
    if (!targetPath.startsWith(RECEIPTS_DIR + path.sep)) {
      throw new Error('Chemin de stockage invalide.');
    }
    fs.writeFileSync(targetPath, buf);

    hasReceipt = true;
    receiptStoredName = safeName;
    safeOriginalFileName = path.basename(String(params.receiptFileName || safeName)).slice(0, 120);
    safeMimeType = detectedMime;
  }

  const entry: StoredPaymentEntry = {
    id,
    orderNumber,
    userId: cleanUserId,
    userEmail: params.userEmail?.trim() || undefined,
    userName: params.userName?.trim() || cleanPayerName,
    payerName: cleanPayerName,
    senderPhone: cleanPhone,
    planId: plan.id,
    planName: plan.name,
    creditsToGrant: plan.credits,
    validityDays: plan.validityDays,
    amountExpected: expectedAmount,
    originalAmountExpected: discountPct > 0 ? plan.price : undefined,
    loyaltyDiscountPercent: discountPct > 0 ? discountPct : undefined,
    loyaltyDiscountLabel: discountPct > 0 ? params.loyaltyDiscountLabel : undefined,
    amountPaid: parsedAmountPaid,
    paymentMethod: method,
    transactionRef: cleanRef,
    normalizedRef,
    paymentDate: String(params.paymentDate || nowIso.slice(0, 10)),
    hasReceipt,
    receiptFileName: safeOriginalFileName,
    receiptMimeType: safeMimeType,
    receiptStoredName,
    status: 'pending',
    submittedAt: nowIso,
  };

  const hasPreviousPaidOrSubscription = paymentsStore.some(
    (p) => p.userId === entry.userId && p.status === 'validated'
  );

  paymentsStore = [entry, ...paymentsStore].slice(0, 2000);
  writeJsonArray(PAYMENTS_STORE_FILE, paymentsStore);

  upsertMemberRegistry({
    userId: entry.userId,
    fullName: entry.userName || entry.payerName,
    email: entry.userEmail,
    phone: entry.senderPhone,
  });

  // Enregistrer également la commande en attente (0 crédit attribué avant validation admin)
  registerPendingSubscriptionOrder({
    orderId: entry.id,
    orderNumber: entry.orderNumber,
    userId: entry.userId,
    userEmail: entry.userEmail,
    userName: entry.userName,
    planId: plan.id,
    amount: expectedAmount,
    paymentMethod: method,
  });

  addServerMemberNotification({
    userId: entry.userId,
    orderId: entry.id,
    type: 'info',
    category: 'paiements',
    title: `Paiement soumis (${entry.id})`,
    message: `Votre demande pour ${plan.name} (${parsedAmountPaid.toLocaleString('fr-FR')} FCFA via ${method}, réf. ${cleanRef}) est EN ATTENTE de vérification administrative.`,
    dedupeKey: `member:pay-sub:${entry.id}`,
  });

  addAdminNotification({
    type: 'payment_submitted',
    title: `Nouveau paiement soumis (${entry.id})`,
    message: `${entry.payerName} (${entry.senderPhone}) a déclaré ${parsedAmountPaid.toLocaleString('fr-FR')} FCFA via ${method} pour ${plan.name} · Réf. ${cleanRef}.`,
    targetUserId: entry.userId,
    targetUserName: entry.payerName,
    targetUserEmail: entry.userEmail,
    referenceId: entry.id,
    dedupeKey: `admin:pending-pay:${entry.id}`,
  });

  if (hasPreviousPaidOrSubscription) {
    addAdminNotification({
      type: 'renewal_requested',
      title: `Demande de renouvellement (${plan.name})`,
      message: `${entry.payerName} souhaite renouveler/changer son abonnement vers ${plan.name} (${parsedAmountPaid.toLocaleString('fr-FR')} FCFA).`,
      targetUserId: entry.userId,
      targetUserName: entry.payerName,
      targetUserEmail: entry.userEmail,
      referenceId: entry.id,
      dedupeKey: `admin:renewal:${entry.id}`,
    });
  }

  return toPublicPayment(entry);
}

export function listMemberDocsPayments(userId: string): DocsPaymentRequest[] {
  const clean = String(userId || '').trim();
  if (!clean) return [];
  return paymentsStore
    .filter((p) => p.userId === clean)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    .map(toPublicPayment);
}

export function listAllDocsPaymentsAdmin(): AdminDocsPaymentsOverview {
  const sorted = [...paymentsStore]
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    .map(toPublicPayment);

  const pendingCount = sorted.filter((p) => p.status === 'pending').length;
  const validated = sorted.filter((p) => p.status === 'validated');
  const rejectedCount = sorted.filter((p) => p.status === 'rejected').length;
  const confirmedRevenue = validated.reduce((sum, p) => sum + (Number(p.amountExpected) || 0), 0);

  return {
    items: sorted,
    pendingCount,
    validatedCount: validated.length,
    rejectedCount,
    confirmedRevenue,
  };
}

export function getDocsPaymentById(paymentId: string): DocsPaymentRequest | null {
  const found = paymentsStore.find((p) => p.id === paymentId || p.orderNumber === paymentId);
  return found ? toPublicPayment(found) : null;
}

export function getPrivateReceiptForAuthorizedCaller(params: {
  paymentId: string;
  callerAdminEmail?: string;
  callerUserId?: string;
}): { filePath: string; mimeType: string; fileName: string } {
  const found = paymentsStore.find(
    (p) => p.id === params.paymentId || p.orderNumber === params.paymentId
  );
  if (!found || !found.hasReceipt || !found.receiptStoredName) {
    throw new Error('NOT_FOUND');
  }

  const isAdmin =
    String(params.callerAdminEmail || '').trim().toLowerCase() === 'petitsandrino1@gmail.com';
  const isOwner = Boolean(params.callerUserId && params.callerUserId === found.userId);
  if (!isAdmin && !isOwner) {
    throw new Error('FORBIDDEN');
  }

  const safeResolved = path.resolve(RECEIPTS_DIR, path.basename(found.receiptStoredName));
  if (!safeResolved.startsWith(RECEIPTS_DIR + path.sep) || !fs.existsSync(safeResolved)) {
    throw new Error('NOT_FOUND');
  }

  return {
    filePath: safeResolved,
    mimeType: found.receiptMimeType || 'application/octet-stream',
    fileName: found.receiptFileName || found.receiptStoredName,
  };
}

export function validateDocsPaymentByAdmin(params: {
  paymentId: string;
  adminEmail: string;
}): {
  alreadyValidated: boolean;
  payment: DocsPaymentRequest;
  summary: MemberCreditSummary;
  plan: SubscriptionPlan;
} {
  const cleanAdmin = String(params.adminEmail || '').trim().toLowerCase();
  if (cleanAdmin !== 'petitsandrino1@gmail.com') {
    throw new Error('Accès administrateur requis.');
  }

  const idx = paymentsStore.findIndex(
    (p) => p.id === params.paymentId || p.orderNumber === params.paymentId
  );
  if (idx === -1) {
    throw new Error('Demande de paiement introuvable.');
  }

  const entry = paymentsStore[idx];

  if (entry.status === 'rejected') {
    throw new Error('Cette demande de paiement a déjà été refusée et ne peut plus être validée.');
  }

  // Idempotence stricte : empêcher toute double validation / double crédit
  const activation = activateSubscriptionFromOrder({
    adminEmail: cleanAdmin,
    orderId: entry.id,
    orderNumber: entry.orderNumber,
    userId: entry.userId,
    userEmail: entry.userEmail,
    userName: entry.userName || entry.payerName,
    planId: entry.planId,
  });

  if (entry.status === 'validated') {
    return {
      alreadyValidated: true,
      payment: toPublicPayment(entry),
      summary: activation.summary,
      plan: activation.plan,
    };
  }

  const nowIso = new Date().toISOString();
  const generatedReceiptNumber =
    entry.receiptNumber ||
    `REC-DOCS-${new Date().getFullYear()}-${String(paymentsStore.length + 1001).padStart(4, '0')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const updatedEntry: StoredPaymentEntry = {
    ...entry,
    receiptNumber: generatedReceiptNumber,
    status: 'validated',
    validatedAt: nowIso,
    validatedBy: cleanAdmin,
    rejectionReason: undefined,
  };

  paymentsStore[idx] = updatedEntry;
  writeJsonArray(PAYMENTS_STORE_FILE, paymentsStore);

  const expText = activation.summary.account.expiresAt
    ? ` jusqu'au ${new Date(activation.summary.account.expiresAt).toLocaleDateString('fr-FR')}`
    : '';

  addServerMemberNotification({
    userId: entry.userId,
    orderId: entry.id,
    type: 'payment_validated',
    category: 'paiements',
    title: `Paiement confirmé · Reçu ${generatedReceiptNumber}`,
    message: `Votre paiement ${entry.paymentMethod} de ${entry.amountPaid.toLocaleString('fr-FR')} FCFA (Réf. ${entry.transactionRef}) a été validé par l'administration. Votre reçu PDF officiel est prêt.`,
    dedupeKey: `member:pay-val:${entry.id}`,
  });

  addServerMemberNotification({
    userId: entry.userId,
    orderId: entry.id,
    type: 'subscription_activated',
    category: 'abonnements',
    title: `Abonnement activé : ${activation.plan.name}`,
    message: `Votre formule ${activation.plan.name} est désormais active${expText}.`,
    dedupeKey: `member:sub-act:${entry.id}`,
  });

  addServerMemberNotification({
    userId: entry.userId,
    orderId: entry.id,
    type: 'credits_added',
    category: 'credits',
    title: `+${activation.plan.credits} crédits ajoutés`,
    message: `+${activation.plan.credits} crédits de création ont été crédités sur votre compte. Nouveau solde : ${activation.summary.account.creditsAvailable} crédit(s).`,
    dedupeKey: `member:cred-add:${entry.id}`,
  });

  return {
    alreadyValidated: false,
    payment: toPublicPayment(updatedEntry),
    summary: activation.summary,
    plan: activation.plan,
  };
}

export function rejectDocsPaymentByAdmin(params: {
  paymentId: string;
  adminEmail: string;
  rejectionReason: string;
}): DocsPaymentRequest {
  const cleanAdmin = String(params.adminEmail || '').trim().toLowerCase();
  if (cleanAdmin !== 'petitsandrino1@gmail.com') {
    throw new Error('Accès administrateur requis.');
  }

  const cleanReason = String(params.rejectionReason || '').trim();
  if (cleanReason.length < 3) {
    throw new Error('Veuillez saisir un commentaire de refus explicite.');
  }

  const idx = paymentsStore.findIndex(
    (p) => p.id === params.paymentId || p.orderNumber === params.paymentId
  );
  if (idx === -1) {
    throw new Error('Demande de paiement introuvable.');
  }

  const entry = paymentsStore[idx];
  if (entry.status === 'validated') {
    throw new Error('Impossible de refuser un paiement déjà validé.');
  }

  const nowIso = new Date().toISOString();
  const updatedEntry: StoredPaymentEntry = {
    ...entry,
    status: 'rejected',
    validatedAt: nowIso,
    validatedBy: cleanAdmin,
    rejectionReason: cleanReason,
  };

  paymentsStore[idx] = updatedEntry;
  writeJsonArray(PAYMENTS_STORE_FILE, paymentsStore);

  markPendingSubscriptionOrderRejected(entry.orderNumber);

  addServerMemberNotification({
    userId: entry.userId,
    orderId: entry.id,
    type: 'payment_rejected',
    category: 'paiements',
    title: `Paiement refusé (${entry.id})`,
    message: `Votre demande de paiement (${entry.transactionRef}) n'a pas pu être validée : ${cleanReason}`,
    dedupeKey: `member:pay-rej:${entry.id}`,
  });

  addAdminNotification({
    type: 'payment_rejected',
    title: `Paiement refusé (${entry.id})`,
    message: `Le paiement de ${entry.payerName} (${entry.amountPaid.toLocaleString('fr-FR')} FCFA · Réf. ${entry.transactionRef}) a été refusé : ${cleanReason}`,
    targetUserId: entry.userId,
    targetUserName: entry.payerName,
    targetUserEmail: entry.userEmail,
    referenceId: entry.id,
    dedupeKey: `admin:pay-rej:${entry.id}`,
  });

  return toPublicPayment(updatedEntry);
}

/**
 * Permet de synchroniser le statut si un paiement a été validé/refusé depuis l'onglet
 * Finances DOCS ou Commandes & Paiements via orderNumber.
 */
export function syncDocsPaymentStatusByOrderNumber(params: {
  orderNumber: string;
  status: 'validated' | 'rejected';
  adminEmail: string;
  reason?: string;
}): void {
  const idx = paymentsStore.findIndex((p) => p.orderNumber === params.orderNumber);
  if (idx === -1) return;
  const entry = paymentsStore[idx];
  if (entry.status !== 'pending') return;

  const receiptNum =
    params.status === 'validated'
      ? entry.receiptNumber ||
        `REC-DOCS-${new Date().getFullYear()}-${String(paymentsStore.length + 1001).padStart(4, '0')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
      : undefined;

  paymentsStore[idx] = {
    ...entry,
    receiptNumber: receiptNum,
    status: params.status,
    validatedAt: new Date().toISOString(),
    validatedBy: params.adminEmail,
    rejectionReason: params.status === 'rejected' ? params.reason || 'Refusé par administration' : undefined,
  };
  writeJsonArray(PAYMENTS_STORE_FILE, paymentsStore);
}
