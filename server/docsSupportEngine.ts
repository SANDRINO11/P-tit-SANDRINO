import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOCS_SUPPORT_CATEGORIES,
  FAQ_CATEGORIES,
  FaqItem,
  SupportAttachment,
  SupportInternalNote,
  SupportTicketPriority,
  SupportTicketStatus,
} from '../src/types/sandrino';
import {
  addAdminNotification,
  mirrorSupportTicketCreated,
  updateSupportMirrorStatus,
} from './docsNotificationsEngine';
import {
  addServerMemberNotification,
  getServerPaymentSettings,
} from './docsPaymentsEngine';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const SUPPORT_TICKETS_FILE = path.resolve(ROOT_DIR, '.sandrino-support-tickets.json');
const SUPPORT_MESSAGES_FILE = path.resolve(ROOT_DIR, '.sandrino-support-messages.json');
const SUPPORT_NOTES_FILE = path.resolve(ROOT_DIR, '.sandrino-support-internal-notes.json');
const SUPPORT_FAQS_FILE = path.resolve(ROOT_DIR, '.sandrino-support-faqs.json');
const SUPPORT_COMM_FILE = path.resolve(ROOT_DIR, '.sandrino-comm-settings.json');
const PRIVATE_SUPPORT_FILES_DIR = path.resolve(ROOT_DIR, '.sandrino-private-support-files');

const OWNER_ADMIN_EMAIL = 'petitsandrino1@gmail.com';
const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024; // 8 Mo

const ALLOWED_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.pdf',
  '.txt',
  '.doc',
  '.docx',
]);

export interface ServerSupportMessage {
  id: string;
  ticketId: string;
  senderId?: string | null;
  senderRole: 'visitor' | 'member' | 'admin';
  senderName: string;
  message: string;
  attachments?: SupportAttachment[];
  createdAt: string;
}

export interface ServerSupportTicket {
  id: string;
  ticketNumber: string;
  userId?: string | null;
  senderName: string;
  senderEmail: string;
  senderPhone?: string;
  category: string;
  subject: string;
  transactionRef?: string;
  orderId?: string;
  status: SupportTicketStatus;
  priority: SupportTicketPriority;
  attachments?: SupportAttachment[];
  createdAt: string;
  updatedAt: string;
  lastReplyAt?: string;
  lastReplyBy?: 'visitor' | 'member' | 'admin';
}

export interface ServerCommunicationSettings {
  whatsappNumber: string;
  whatsappEnabled: boolean;
  supportEmail: string;
  workingHours: string;
  categories: string[];
}

interface StoredAttachmentMeta extends SupportAttachment {
  storedFileName: string;
}

const DEFAULT_FAQS: FaqItem[] = [
  {
    id: 'faq-1',
    category: FAQ_CATEGORIES[0],
    question: 'Comment créer un document sur SANDRINO DOCS ?',
    answer:
      "Connectez-vous à votre Espace Membre puis ouvrez la rubrique « SANDRINO DOCS ». Choisissez le modèle souhaité dans le catalogue (CV, lettre, business plan, facture, e-book, formation...), remplissez les informations demandées dans le formulaire intelligent et cliquez sur « Générer mon document ».",
    sortOrder: 1,
    isPublished: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'faq-2',
    category: FAQ_CATEGORIES[1],
    question: 'Comment fonctionnent les crédits de génération ?',
    answer:
      "Un crédit correspond à une génération réussie de document par l'intelligence artificielle. Vous pouvez modifier librement votre document, personnaliser sa mise en page et l'exporter en PDF autant de fois que nécessaire sans consommer de crédit supplémentaire.",
    sortOrder: 2,
    isPublished: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'faq-3',
    category: FAQ_CATEGORIES[2],
    question: 'Comment acheter ou renouveler un abonnement ?',
    answer:
      "Rendez-vous dans la rubrique « Abonnements & Crédits » de votre Espace Membre, sélectionnez la formule adaptée à vos besoins (Starter, Standard ou Premium), puis suivez les instructions Mobile Money affichées avant de soumettre votre confirmation de paiement.",
    sortOrder: 3,
    isPublished: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'faq-4',
    category: FAQ_CATEGORIES[3],
    question: 'Comment payer par Mobile Money (Flooz Togo / Mixx by Yas Togo) ?',
    answer:
      "Effectuez le transfert vers le numéro officiel affiché lors de votre choix d'abonnement (Flooz Togo ou Mixx by Yas Togo). Renseignez ensuite votre nom, votre numéro expéditeur, le montant exact payé et la référence de transaction reçue par SMS. Votre abonnement est activé dès validation manuelle par l'administrateur.",
    sortOrder: 4,
    isPublished: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'faq-5',
    category: FAQ_CATEGORIES[4],
    question: 'Comment télécharger un document en PDF et mon reçu de paiement ?',
    answer:
      "Depuis « Mes documents » ou directement après la génération dans l'éditeur, choisissez le format (A4, A5 ou Letter) puis cliquez sur « Télécharger en PDF ». Vos reçus de paiement officiels au format PDF deviennent téléchargeables dans « Abonnements & Crédits » dès que votre paiement est validé.",
    sortOrder: 5,
    isPublished: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'faq-6',
    category: FAQ_CATEGORIES[5],
    question: 'Comment consulter mon historique complet et mes documents enregistrés ?',
    answer:
      "Ouvrez la rubrique « Mes documents » pour retrouver tous vos brouillons, documents générés et exports PDF. La rubrique « Mon historique » centralise chronologiquement toutes vos actions (créations, téléchargements, paiements, crédits et notifications) avec filtres par date et catégorie.",
    sortOrder: 6,
    isPublished: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'faq-7',
    category: FAQ_CATEGORIES[6],
    question: 'Que faire si la génération d’un document échoue ?',
    answer:
      "Aucun crédit n'est déduit en cas d'échec de génération. Vérifiez que votre description contient suffisamment d'éléments précis, puis relancez l'opération. Si le problème persiste, ouvrez une demande dans « Assistance et support » en sélectionnant la catégorie « Problème de création de document ».",
    sortOrder: 7,
    isPublished: true,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'faq-8',
    category: FAQ_CATEGORIES[7],
    question: "Comment contacter rapidement l'équipe SANDRINO DOCS ?",
    answer:
      "Vous pouvez soumettre une demande écrite ou une réclamation directement depuis « Assistance et support » dans votre Espace Membre (avec pièce jointe si nécessaire), ou cliquer sur le bouton WhatsApp officiel configuré par l'administration.",
    sortOrder: 8,
    isPublished: true,
    updatedAt: new Date().toISOString(),
  },
];

function ensureSupportDir(): void {
  if (!fs.existsSync(PRIVATE_SUPPORT_FILES_DIR)) {
    fs.mkdirSync(PRIVATE_SUPPORT_FILES_DIR, { recursive: true });
  }
}

function readJsonArray<T>(filePath: string): T[] {
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (Array.isArray(parsed)) return parsed as T[];
    }
  } catch {
    // ignore corrupted file
  }
  return [];
}

function writeJsonArray<T>(filePath: string, items: T[]): void {
  try {
    fs.writeFileSync(filePath, JSON.stringify(items), 'utf-8');
  } catch {
    // non-fatal
  }
}

function readFaqsStore(): FaqItem[] {
  const existing = readJsonArray<FaqItem>(SUPPORT_FAQS_FILE);
  if (existing.length > 0) {
    return existing.sort((a, b) => a.sortOrder - b.sortOrder);
  }
  writeJsonArray(SUPPORT_FAQS_FILE, DEFAULT_FAQS);
  return [...DEFAULT_FAQS];
}

function defaultCommSettings(): ServerCommunicationSettings {
  const paySettings = getServerPaymentSettings();
  const rawEmail = String(paySettings.supportEmail || 'contact@sandrino.tg').trim();
  return {
    whatsappNumber: String(paySettings.whatsappNumber || '').trim(),
    whatsappEnabled: true,
    supportEmail:
      rawEmail.toLowerCase() === OWNER_ADMIN_EMAIL ? 'contact@sandrino.tg' : rawEmail,
    workingHours: 'Lundi au Samedi : 08h00 - 19h00 (GMT)',
    categories: [...DOCS_SUPPORT_CATEGORIES],
  };
}

function ensureSupportJsonInitialized(filePath: string, initialValue: unknown): void {
  try {
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(initialValue), 'utf-8');
    }
  } catch {
    // non-fatal
  }
}

function readSupportCommInitial(): void {
  if (!fs.existsSync(SUPPORT_COMM_FILE)) {
    try {
      fs.writeFileSync(SUPPORT_COMM_FILE, JSON.stringify(defaultCommSettings(), null, 2), 'utf-8');
    } catch {
      // non-fatal
    }
  }
}

ensureSupportJsonInitialized(SUPPORT_TICKETS_FILE, []);
ensureSupportJsonInitialized(SUPPORT_MESSAGES_FILE, []);
ensureSupportJsonInitialized(SUPPORT_NOTES_FILE, []);
readSupportCommInitial();

let ticketsStore: ServerSupportTicket[] = readJsonArray<ServerSupportTicket>(SUPPORT_TICKETS_FILE);
let messagesStore: ServerSupportMessage[] = readJsonArray<ServerSupportMessage>(SUPPORT_MESSAGES_FILE);
let notesStore: SupportInternalNote[] = readJsonArray<SupportInternalNote>(SUPPORT_NOTES_FILE);
let faqsStore: FaqItem[] = readFaqsStore();
let attachmentsIndex: Map<string, StoredAttachmentMeta> = new Map();

const supportTicketWindow = new Map<string, number[]>();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizePhoneOrWhatsapp(raw: unknown): string {
  const cleaned = sanitizeText(raw, 24).replace(/[^\d+\s()-]/g, '');
  return cleaned;
}

function checkSupportCooldown(actorKey: string, limit = 6, windowMs = 10 * 60_000): boolean {
  const now = Date.now();
  const prev = (supportTicketWindow.get(actorKey) || []).filter((ts) => now - ts < windowMs);
  if (prev.length >= limit) {
    return false;
  }
  prev.push(now);
  supportTicketWindow.set(actorKey, prev);
  return true;
}

// Hydrate attachments index from persisted tickets & messages
function hydrateAttachmentsIndex(): void {
  attachmentsIndex = new Map();
  for (const t of ticketsStore) {
    for (const att of t.attachments || []) {
      const meta = att as StoredAttachmentMeta;
      if (meta.id && meta.storedFileName) {
        attachmentsIndex.set(meta.id, meta);
      }
    }
  }
  for (const m of messagesStore) {
    for (const att of m.attachments || []) {
      const meta = att as StoredAttachmentMeta;
      if (meta.id && meta.storedFileName) {
        attachmentsIndex.set(meta.id, meta);
      }
    }
  }
}
hydrateAttachmentsIndex();

export function isAdminCaller(adminEmail?: string): boolean {
  return String(adminEmail || '').trim().toLowerCase() === OWNER_ADMIN_EMAIL;
}

export function getStatusLabelFr(status: SupportTicketStatus): string {
  switch (status) {
    case 'new':
      return 'Nouvelle demande';
    case 'pending':
      return 'En attente';
    case 'in_progress':
      return 'En cours de traitement';
    case 'answered':
      return 'Réponse envoyée';
    case 'resolved':
      return 'Résolue';
    case 'closed':
      return 'Fermée';
    default:
      return status;
  }
}

export function getPriorityLabelFr(priority: SupportTicketPriority): string {
  switch (priority) {
    case 'urgent':
      return 'Urgente';
    case 'low':
      return 'Faible';
    default:
      return 'Normale';
  }
}

function savePrivateAttachment(params: {
  ticketId: string;
  messageId?: string;
  uploadedBy: string;
  fileName: string;
  mimeType: string;
  base64Data: string;
}): StoredAttachmentMeta {
  ensureSupportDir();
  const rawBaseName = path.basename(String(params.fileName || 'justificatif')).replace(/[^a-zA-Z0-9._-]/g, '_');
  const ext = path.extname(rawBaseName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error('Format de pièce jointe non autorisé (PNG, JPG, WEBP, PDF, TXT ou DOCX requis).');
  }

  const stripped = String(params.base64Data || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (!stripped) {
    throw new Error('Contenu du fichier joint invalide.');
  }
  const buf = Buffer.from(stripped, 'base64');
  if (!buf.length || buf.length > MAX_ATTACHMENT_BYTES) {
    throw new Error('La pièce jointe doit être inférieure à 8 Mo.');
  }

  const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const storedFileName = `${id}${ext}`;
  const targetPath = path.resolve(PRIVATE_SUPPORT_FILES_DIR, storedFileName);
  if (!targetPath.startsWith(PRIVATE_SUPPORT_FILES_DIR + path.sep)) {
    throw new Error('Chemin de stockage invalide.');
  }

  fs.writeFileSync(targetPath, buf);

  const meta: StoredAttachmentMeta = {
    id,
    ticketId: params.ticketId,
    messageId: params.messageId,
    fileName: rawBaseName,
    mimeType: String(params.mimeType || 'application/octet-stream'),
    fileSize: buf.length,
    uploadedBy: params.uploadedBy,
    uploadedAt: new Date().toISOString(),
    storedFileName,
  };
  attachmentsIndex.set(meta.id, meta);
  return meta;
}

function stripAttachmentInternalFields(att: SupportAttachment): SupportAttachment {
  const { id, ticketId, messageId, fileName, mimeType, fileSize, uploadedBy, uploadedAt } = att;
  return { id, ticketId, messageId, fileName, mimeType, fileSize, uploadedBy, uploadedAt };
}

function sanitizeTicketForPublic(t: ServerSupportTicket): ServerSupportTicket {
  return {
    ...t,
    attachments: (t.attachments || []).map(stripAttachmentInternalFields),
  };
}

function sanitizeMessageForPublic(m: ServerSupportMessage): ServerSupportMessage {
  const safeSenderId =
    m.senderId && m.senderId.trim().toLowerCase() === OWNER_ADMIN_EMAIL
      ? 'admin-sandrino'
      : m.senderId;
  return {
    ...m,
    senderId: safeSenderId,
    attachments: (m.attachments || []).map((att) => {
      const clean = stripAttachmentInternalFields(att);
      if (clean.uploadedBy && clean.uploadedBy.trim().toLowerCase() === OWNER_ADMIN_EMAIL) {
        clean.uploadedBy = 'Administration SANDRINO';
      }
      return clean;
    }),
  };
}

export function getSupportCommSettings(): ServerCommunicationSettings {
  try {
    if (fs.existsSync(SUPPORT_COMM_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SUPPORT_COMM_FILE, 'utf-8'));
      const base = defaultCommSettings();
      const parsedEmail =
        typeof parsed.supportEmail === 'string' && parsed.supportEmail.trim()
          ? parsed.supportEmail.trim()
          : base.supportEmail;
      const safeEmail =
        parsedEmail.toLowerCase() === OWNER_ADMIN_EMAIL ? 'contact@sandrino.tg' : parsedEmail;
      if (parsedEmail.toLowerCase() === OWNER_ADMIN_EMAIL) {
        try {
          fs.writeFileSync(
            SUPPORT_COMM_FILE,
            JSON.stringify({ ...parsed, supportEmail: safeEmail }, null, 2),
            'utf-8'
          );
        } catch {
          // non-fatal
        }
      }
      return {
        whatsappNumber:
          typeof parsed.whatsappNumber === 'string' ? parsed.whatsappNumber : base.whatsappNumber,
        whatsappEnabled:
          typeof parsed.whatsappEnabled === 'boolean' ? parsed.whatsappEnabled : base.whatsappEnabled,
        supportEmail: safeEmail,
        workingHours:
          typeof parsed.workingHours === 'string' && parsed.workingHours.trim()
            ? parsed.workingHours.trim()
            : base.workingHours,
        categories:
          Array.isArray(parsed.categories) && parsed.categories.length > 0
            ? parsed.categories
            : base.categories,
      };
    }
  } catch {
    // fallback
  }
  return defaultCommSettings();
}

export function updateSupportCommSettings(
  adminEmail: string,
  next: Partial<ServerCommunicationSettings>
): ServerCommunicationSettings {
  if (!isAdminCaller(adminEmail)) {
    throw new Error('FORBIDDEN');
  }
  const current = getSupportCommSettings();
  const rawWhatsapp =
    typeof next.whatsappNumber === 'string' ? sanitizePhoneOrWhatsapp(next.whatsappNumber) : current.whatsappNumber;
  const whatsappDigits = rawWhatsapp.replace(/\D/g, '');
  if (rawWhatsapp && (whatsappDigits.length < 8 || whatsappDigits.length > 15)) {
    throw new Error('Le numéro WhatsApp doit contenir entre 8 et 15 chiffres valides.');
  }
  const nextEmail =
    typeof next.supportEmail === 'string' && next.supportEmail.trim()
      ? sanitizeText(next.supportEmail, 160).toLowerCase()
      : current.supportEmail;
  if (!EMAIL_REGEX.test(nextEmail)) {
    throw new Error("L'adresse e-mail de support saisie est invalide.");
  }

  const updated: ServerCommunicationSettings = {
    whatsappNumber: rawWhatsapp,
    whatsappEnabled:
      typeof next.whatsappEnabled === 'boolean' ? next.whatsappEnabled : current.whatsappEnabled,
    supportEmail: nextEmail,
    workingHours:
      typeof next.workingHours === 'string' && next.workingHours.trim()
        ? sanitizeText(next.workingHours, 160)
        : current.workingHours,
    categories:
      Array.isArray(next.categories) && next.categories.length > 0
        ? next.categories.map((c) => sanitizeText(c, 80)).filter(Boolean).slice(0, 30)
        : current.categories,
  };
  try {
    fs.writeFileSync(SUPPORT_COMM_FILE, JSON.stringify(updated, null, 2), 'utf-8');
  } catch {
    // non-fatal
  }
  return updated;
}

function generateSupportTicketNumber(): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(10000 + Math.random() * 90000);
  return `TK-${year}-${rand}`;
}

export function createSupportTicketServer(params: {
  userId?: string | null;
  senderName: string;
  senderEmail: string;
  senderPhone?: string;
  category: string;
  subject: string;
  message: string;
  transactionRef?: string;
  orderId?: string;
  attachment?: { fileName: string; mimeType: string; base64Data: string } | null;
}): { ticket: ServerSupportTicket; message: ServerSupportMessage } {
  const senderName = sanitizeText(params.senderName, 120);
  const senderEmail = sanitizeText(params.senderEmail, 160).toLowerCase();
  const subject = sanitizeText(params.subject, 200);
  const messageText = sanitizeText(params.message, 8000);
  const category = sanitizeText(params.category || "Demande d'information", 80) || "Demande d'information";
  const senderPhone = params.senderPhone ? sanitizePhoneOrWhatsapp(params.senderPhone) : undefined;

  if (!senderName || senderName.length < 2) {
    throw new Error('Veuillez renseigner votre nom complet.');
  }
  if (!EMAIL_REGEX.test(senderEmail)) {
    throw new Error('Veuillez renseigner une adresse e-mail valide.');
  }
  if (!subject || subject.length < 3) {
    throw new Error('Veuillez préciser le sujet de votre demande.');
  }
  if (messageText.length < 5) {
    throw new Error('Veuillez détailler votre message (au moins 5 caractères).');
  }
  if (!checkSupportCooldown(`ticket:${senderEmail}`)) {
    throw new Error('Trop de demandes envoyées récemment avec cet e-mail. Merci de patienter quelques minutes.');
  }

  const nowIso = new Date().toISOString();
  const ticketId = `ticket-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const ticketNumber = generateSupportTicketNumber();
  const senderRole: 'member' | 'visitor' = params.userId ? 'member' : 'visitor';

  const savedAttachments: StoredAttachmentMeta[] = [];
  if (params.attachment?.base64Data && params.attachment?.fileName) {
    const meta = savePrivateAttachment({
      ticketId,
      messageId,
      uploadedBy: params.userId || senderEmail,
      fileName: params.attachment.fileName,
      mimeType: params.attachment.mimeType,
      base64Data: params.attachment.base64Data,
    });
    savedAttachments.push(meta);
  }

  const ticket: ServerSupportTicket = {
    id: ticketId,
    ticketNumber,
    userId: params.userId ? String(params.userId) : null,
    senderName,
    senderEmail,
    senderPhone: senderPhone || undefined,
    category,
    subject,
    transactionRef: params.transactionRef ? sanitizeText(params.transactionRef, 80) : undefined,
    orderId: params.orderId ? sanitizeText(params.orderId, 80) : undefined,
    status: 'new',
    priority: 'normal',
    attachments: savedAttachments,
    createdAt: nowIso,
    updatedAt: nowIso,
    lastReplyAt: nowIso,
    lastReplyBy: senderRole,
  };

  const firstMessage: ServerSupportMessage = {
    id: messageId,
    ticketId,
    senderId: params.userId ? String(params.userId) : null,
    senderRole,
    senderName,
    message: messageText,
    attachments: savedAttachments,
    createdAt: nowIso,
  };

  ticketsStore = [ticket, ...ticketsStore].slice(0, 3000);
  messagesStore = [...messagesStore, firstMessage].slice(-8000);
  writeJsonArray(SUPPORT_TICKETS_FILE, ticketsStore);
  writeJsonArray(SUPPORT_MESSAGES_FILE, messagesStore);

  mirrorSupportTicketCreated({
    id: ticket.id,
    ticketNumber: ticket.ticketNumber,
    userId: ticket.userId,
    senderName: ticket.senderName,
    senderEmail: ticket.senderEmail,
    senderPhone: ticket.senderPhone,
    category: ticket.category,
    subject: ticket.subject,
    status: 'new',
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
  });

  return {
    ticket: sanitizeTicketForPublic(ticket),
    message: sanitizeMessageForPublic(firstMessage),
  };
}

export function listMemberSupportTickets(userId: string): ServerSupportTicket[] {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) return [];
  return ticketsStore
    .filter((t) => t.userId === cleanUserId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(sanitizeTicketForPublic);
}

export function listAllAdminSupportTickets(adminEmail: string): {
  tickets: Array<ServerSupportTicket & { internalNotes: SupportInternalNote[] }>;
  untreatedCount: number;
  urgentCount: number;
} {
  if (!isAdminCaller(adminEmail)) {
    throw new Error('FORBIDDEN');
  }
  const sorted = [...ticketsStore].sort((a, b) => {
    // Urgent non-closed first, then most recently updated
    const aUrg = a.priority === 'urgent' && a.status !== 'closed' && a.status !== 'resolved' ? 1 : 0;
    const bUrg = b.priority === 'urgent' && b.status !== 'closed' && b.status !== 'resolved' ? 1 : 0;
    if (aUrg !== bUrg) return bUrg - aUrg;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  const enriched = sorted.map((t) => ({
    ...sanitizeTicketForPublic(t),
    internalNotes: notesStore
      .filter((n) => n.ticketId === t.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  }));

  const untreatedCount = sorted.filter(
    (t) => t.status === 'new' || t.status === 'pending' || t.status === 'in_progress'
  ).length;
  const urgentCount = sorted.filter(
    (t) => t.priority === 'urgent' && t.status !== 'closed' && t.status !== 'resolved'
  ).length;

  return { tickets: enriched, untreatedCount, urgentCount };
}

export function getTicketByIdOrNumber(ticketId: string): ServerSupportTicket | undefined {
  return ticketsStore.find((t) => t.id === ticketId || t.ticketNumber === ticketId);
}

export function listSupportMessagesForCaller(params: {
  ticketId: string;
  callerUserId?: string;
  callerAdminEmail?: string;
}): ServerSupportMessage[] {
  const ticket = getTicketByIdOrNumber(params.ticketId);
  if (!ticket) {
    throw new Error('NOT_FOUND');
  }

  const isAdmin = isAdminCaller(params.callerAdminEmail);
  const isOwner = Boolean(params.callerUserId && ticket.userId && params.callerUserId === ticket.userId);
  if (!isAdmin && !isOwner) {
    throw new Error('FORBIDDEN');
  }

  return messagesStore
    .filter((m) => m.ticketId === ticket.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map(sanitizeMessageForPublic);
}

export function replyToSupportTicketServer(params: {
  ticketId: string;
  callerUserId?: string;
  callerAdminEmail?: string;
  senderName: string;
  message: string;
  attachment?: { fileName: string; mimeType: string; base64Data: string } | null;
}): { ticket: ServerSupportTicket; message: ServerSupportMessage } {
  const idx = ticketsStore.findIndex(
    (t) => t.id === params.ticketId || t.ticketNumber === params.ticketId
  );
  if (idx === -1) {
    throw new Error('NOT_FOUND');
  }

  const ticket = ticketsStore[idx];
  const isAdmin = isAdminCaller(params.callerAdminEmail);
  const isOwner = Boolean(params.callerUserId && ticket.userId && params.callerUserId === ticket.userId);

  if (!isAdmin && !isOwner) {
    throw new Error('FORBIDDEN');
  }

  const messageText = String(params.message || '').trim();
  if (!messageText && !params.attachment?.base64Data) {
    throw new Error('Le message ne peut pas être vide.');
  }

  if (ticket.status === 'closed' && !isAdmin) {
    throw new Error('Cette demande est clôturée. Veuillez ouvrir une nouvelle demande.');
  }

  const nowIso = new Date().toISOString();
  const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const senderRole: 'admin' | 'member' = isAdmin ? 'admin' : 'member';

  const savedAttachments: StoredAttachmentMeta[] = [];
  if (params.attachment?.base64Data && params.attachment?.fileName) {
    const meta = savePrivateAttachment({
      ticketId: ticket.id,
      messageId,
      uploadedBy: isAdmin ? 'Administration SANDRINO' : String(params.callerUserId || ticket.senderEmail),
      fileName: params.attachment.fileName,
      mimeType: params.attachment.mimeType,
      base64Data: params.attachment.base64Data,
    });
    savedAttachments.push(meta);
  }

  const nextMsg: ServerSupportMessage = {
    id: messageId,
    ticketId: ticket.id,
    senderId: isAdmin ? 'admin-sandrino' : params.callerUserId || null,
    senderRole,
    senderName: String(params.senderName || (isAdmin ? 'Administration SANDRINO' : ticket.senderName)).trim(),
    message: messageText || '(Pièce jointe envoyée)',
    attachments: savedAttachments,
    createdAt: nowIso,
  };

  const nextStatus: SupportTicketStatus = isAdmin ? 'answered' : 'in_progress';
  const updatedTicket: ServerSupportTicket = {
    ...ticket,
    status: nextStatus,
    updatedAt: nowIso,
    lastReplyAt: nowIso,
    lastReplyBy: senderRole,
  };

  ticketsStore[idx] = updatedTicket;
  messagesStore = [...messagesStore, nextMsg].slice(-8000);
  writeJsonArray(SUPPORT_TICKETS_FILE, ticketsStore);
  writeJsonArray(SUPPORT_MESSAGES_FILE, messagesStore);

  updateSupportMirrorStatus(ticket.id, nextStatus);

  // Notifications PARTIE 11
  if (isAdmin && ticket.userId) {
    addServerMemberNotification({
      userId: ticket.userId,
      type: 'support_reply',
      category: 'support',
      title: `Réponse du support (${ticket.ticketNumber})`,
      message: `L'équipe SANDRINO DOCS a répondu à votre demande « ${ticket.subject} ».`,
    });
  } else if (!isAdmin) {
    addAdminNotification({
      type: 'support_ticket',
      title: `Nouveau message membre (${ticket.ticketNumber})`,
      message: `${ticket.senderName} a répondu sur « ${ticket.subject} ».`,
      targetUserId: ticket.userId || undefined,
      targetUserName: ticket.senderName,
      targetUserEmail: ticket.senderEmail,
      referenceId: ticket.ticketNumber,
    });
  }

  return {
    ticket: sanitizeTicketForPublic(updatedTicket),
    message: sanitizeMessageForPublic(nextMsg),
  };
}

export function updateSupportTicketAdmin(params: {
  adminEmail: string;
  ticketId: string;
  status?: SupportTicketStatus;
  priority?: SupportTicketPriority;
}): ServerSupportTicket {
  if (!isAdminCaller(params.adminEmail)) {
    throw new Error('FORBIDDEN');
  }

  const idx = ticketsStore.findIndex(
    (t) => t.id === params.ticketId || t.ticketNumber === params.ticketId
  );
  if (idx === -1) {
    throw new Error('NOT_FOUND');
  }

  const existing = ticketsStore[idx];
  const allowedStatuses: SupportTicketStatus[] = [
    'new',
    'pending',
    'in_progress',
    'answered',
    'resolved',
    'closed',
  ];
  const allowedPriorities: SupportTicketPriority[] = ['low', 'normal', 'urgent'];

  const nextStatus =
    params.status && allowedStatuses.includes(params.status) ? params.status : existing.status;
  const nextPriority =
    params.priority && allowedPriorities.includes(params.priority)
      ? params.priority
      : existing.priority;

  const statusChanged = nextStatus !== existing.status;
  const nowIso = new Date().toISOString();

  const updated: ServerSupportTicket = {
    ...existing,
    status: nextStatus,
    priority: nextPriority,
    updatedAt: nowIso,
  };
  ticketsStore[idx] = updated;
  writeJsonArray(SUPPORT_TICKETS_FILE, ticketsStore);

  updateSupportMirrorStatus(
    updated.id,
    nextStatus === 'resolved' ? 'closed' : nextStatus === 'pending' ? 'in_progress' : nextStatus
  );

  if (statusChanged && updated.userId) {
    addServerMemberNotification({
      userId: updated.userId,
      type: 'support_reply',
      category: 'support',
      title: `Statut de votre demande mis à jour (${updated.ticketNumber})`,
      message: `Votre demande « ${updated.subject} » est désormais au statut : ${getStatusLabelFr(nextStatus)}.`,
    });
  }

  return sanitizeTicketForPublic(updated);
}

export function addInternalNoteAdmin(params: {
  adminEmail: string;
  authorName: string;
  ticketId: string;
  content: string;
}): SupportInternalNote {
  if (!isAdminCaller(params.adminEmail)) {
    throw new Error('FORBIDDEN');
  }

  const ticket = getTicketByIdOrNumber(params.ticketId);
  if (!ticket) {
    throw new Error('NOT_FOUND');
  }

  const cleanContent = String(params.content || '').trim();
  if (!cleanContent) {
    throw new Error('Le contenu de la note interne est requis.');
  }

  const note: SupportInternalNote = {
    id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ticketId: ticket.id,
    authorEmail: params.adminEmail.trim().toLowerCase(),
    authorName: String(params.authorName || 'Administration SANDRINO').trim(),
    content: cleanContent,
    createdAt: new Date().toISOString(),
  };

  notesStore = [...notesStore, note].slice(-4000);
  writeJsonArray(SUPPORT_NOTES_FILE, notesStore);
  return note;
}

export function getAuthorizedSupportAttachment(params: {
  attachmentId: string;
  callerUserId?: string;
  callerAdminEmail?: string;
}): { filePath: string; fileName: string; mimeType: string } {
  const meta = attachmentsIndex.get(params.attachmentId);
  if (!meta) {
    throw new Error('NOT_FOUND');
  }

  const ticket = getTicketByIdOrNumber(meta.ticketId);
  if (!ticket) {
    throw new Error('NOT_FOUND');
  }

  const isAdmin = isAdminCaller(params.callerAdminEmail);
  const isOwner = Boolean(params.callerUserId && ticket.userId && params.callerUserId === ticket.userId);
  if (!isAdmin && !isOwner) {
    throw new Error('FORBIDDEN');
  }

  const safePath = path.resolve(PRIVATE_SUPPORT_FILES_DIR, path.basename(meta.storedFileName));
  if (!safePath.startsWith(PRIVATE_SUPPORT_FILES_DIR + path.sep) || !fs.existsSync(safePath)) {
    throw new Error('NOT_FOUND');
  }

  return {
    filePath: safePath,
    fileName: meta.fileName,
    mimeType: meta.mimeType,
  };
}

export function listSupportTicketsByUserForOverview(userId: string): ServerSupportTicket[] {
  return listMemberSupportTickets(userId);
}

// ==========================================
// FAQ MANAGEMENT
// ==========================================

export function getPublicFaqs(): FaqItem[] {
  return [...faqsStore]
    .filter((f) => f.isPublished)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function listAdminFaqs(adminEmail: string): FaqItem[] {
  if (!isAdminCaller(adminEmail)) {
    throw new Error('FORBIDDEN');
  }
  return [...faqsStore].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function upsertAdminFaq(
  adminEmail: string,
  input: {
    id?: string;
    category?: string;
    question?: string;
    answer?: string;
    sortOrder?: number;
    isPublished?: boolean;
  }
): FaqItem {
  if (!isAdminCaller(adminEmail)) {
    throw new Error('FORBIDDEN');
  }

  const nowIso = new Date().toISOString();
  if (input.id) {
    const idx = faqsStore.findIndex((f) => f.id === input.id);
    if (idx !== -1) {
      const existing = faqsStore[idx];
      const nextCategory =
        typeof input.category === 'string' && input.category.trim()
          ? input.category.trim()
          : existing.category;
      const nextQuestion =
        typeof input.question === 'string' ? input.question.trim() : existing.question;
      const nextAnswer =
        typeof input.answer === 'string' ? input.answer.trim() : existing.answer;
      if (nextQuestion.length < 4 || nextAnswer.length < 5) {
        throw new Error('La question et la réponse sont obligatoires.');
      }

      faqsStore[idx] = {
        ...existing,
        category: nextCategory,
        question: nextQuestion,
        answer: nextAnswer,
        sortOrder:
          typeof input.sortOrder === 'number' ? input.sortOrder : existing.sortOrder,
        isPublished:
          typeof input.isPublished === 'boolean'
            ? input.isPublished
            : existing.isPublished,
        updatedAt: nowIso,
      };
      writeJsonArray(SUPPORT_FAQS_FILE, faqsStore);
      return faqsStore[idx];
    }
  }

  const category = String(input.category || '').trim() || FAQ_CATEGORIES[0];
  const question = String(input.question || '').trim();
  const answer = String(input.answer || '').trim();
  if (question.length < 4 || answer.length < 5) {
    throw new Error('La question et la réponse sont obligatoires.');
  }

  const maxSort = faqsStore.reduce((m, f) => Math.max(m, f.sortOrder), 0);
  const created: FaqItem = {
    id: `faq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    category,
    question,
    answer,
    sortOrder: typeof input.sortOrder === 'number' ? input.sortOrder : maxSort + 1,
    isPublished: typeof input.isPublished === 'boolean' ? input.isPublished : true,
    updatedAt: nowIso,
  };
  faqsStore.push(created);
  writeJsonArray(SUPPORT_FAQS_FILE, faqsStore);
  return created;
}

export function deleteAdminFaq(adminEmail: string, faqId: string): boolean {
  if (!isAdminCaller(adminEmail)) {
    throw new Error('FORBIDDEN');
  }
  const before = faqsStore.length;
  faqsStore = faqsStore.filter((f) => f.id !== faqId);
  if (faqsStore.length === before) return false;
  writeJsonArray(SUPPORT_FAQS_FILE, faqsStore);
  return true;
}

export function reorderAdminFaqs(adminEmail: string, orderedIds: string[]): FaqItem[] {
  if (!isAdminCaller(adminEmail)) {
    throw new Error('FORBIDDEN');
  }
  const orderMap = new Map<string, number>();
  orderedIds.forEach((id, index) => orderMap.set(id, index + 1));
  faqsStore = faqsStore
    .map((f) => ({
      ...f,
      sortOrder: orderMap.get(f.id) ?? f.sortOrder + 1000,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((f, idx) => ({ ...f, sortOrder: idx + 1 }));
  writeJsonArray(SUPPORT_FAQS_FILE, faqsStore);
  return faqsStore;
}
