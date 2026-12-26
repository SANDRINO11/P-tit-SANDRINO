import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AiModuleConfig, DocGenerationLog } from '../src/types/sandrino.js';
import { getServerPaymentSettings, listAllDocsPaymentsAdmin } from './docsPaymentsEngine.js';
import {
  DATA_ROOT_DIR as ROOT_DIR,
  resolveDataDirPath,
  resolveDataFilePath,
} from './runtimePaths.js';

const SYSTEM_ERRORS_FILE = resolveDataFilePath('.sandrino-system-errors.json');
const SYSTEM_META_FILE = resolveDataFilePath('.sandrino-system-meta.json');
const BACKUPS_DIR = resolveDataDirPath('.sandrino-backups');
const PRIVATE_PDF_DIR = resolveDataDirPath('.sandrino-private-pdfs');
const PRIVATE_EXTRA_EXPORTS_DIR = resolveDataDirPath('.sandrino-private-doc-exports');
const PRIVATE_IMAGES_DIR = resolveDataDirPath('.sandrino-private-doc-images');
const PRIVATE_RECEIPTS_DIR = resolveDataDirPath('.sandrino-private-receipts');

export const ALLOWED_BACKUP_STORE_FILES = [
  '.sandrino-catalog.json',
  '.sandrino-doc-drafts.json',
  '.sandrino-generated-docs.json',
  '.sandrino-doc-gen-logs.json',
  '.sandrino-doc-presentations.json',
  '.sandrino-pdf-exports.json',
  '.sandrino-doc-exports-extra.json',
  '.sandrino-doc-images-meta.json',
  '.sandrino-doc-activities.json',
  '.sandrino-ai-config.json',
  '.sandrino-ai-history.json',
  '.sandrino-docs-credits.json',
  '.sandrino-subscription-plans.json',
  '.sandrino-docs-payments.json',
  '.sandrino-payment-settings.json',
  '.sandrino-member-notifications.json',
  '.sandrino-admin-notifications.json',
  '.sandrino-notification-settings.json',
  '.sandrino-members-registry.json',
  '.sandrino-support-mirror.json',
  '.sandrino-docs-admin-actions.json',
  '.sandrino-docs-admin-consultations.json',
  '.sandrino-support-tickets.json',
  '.sandrino-support-messages.json',
  '.sandrino-support-internal-notes.json',
  '.sandrino-support-faqs.json',
  '.sandrino-comm-settings.json',
  '.sandrino-referral-config.json',
  '.sandrino-loyalty-config.json',
  '.sandrino-referral-codes.json',
  '.sandrino-referrals.json',
  '.sandrino-rewards-history.json',
  '.sandrino-loyalty-state.json',
  '.sandrino-affiliations.json',
  '.sandrino-affiliate-links.json',
  '.sandrino-affiliate-clicks.json',
  '.sandrino-affiliate-attributions.json',
  '.sandrino-affiliate-config.json',
  '.sandrino-affiliate-rules.json',
  '.sandrino-affiliate-commissions.json',
  '.sandrino-affiliate-rule-history.json',
  '.sandrino-affiliate-adjustments.json',
  '.sandrino-affiliate-goals.json',
  '.sandrino-affiliate-withdrawals.json',
  '.sandrino-affiliate-announcements.json',
  '.sandrino-affiliate-admin-audit.json',
  '.sandrino-orders.json',
  '.sandrino-payment-declarations.json',
] as const;

export type SystemErrorCategory =
  | 'ai'
  | 'pdf'
  | 'docx'
  | 'payment'
  | 'database'
  | 'email'
  | 'security'
  | 'server';

export interface SystemErrorEntry {
  id: string;
  category: SystemErrorCategory;
  severity: 'warning' | 'error' | 'critical';
  source: string;
  errorCode?: string;
  message: string;
  userId?: string;
  details?: string;
  createdAt: string;
}

interface SystemMetaStore {
  lastBackupAt?: string;
  lastBackupFile?: string;
  lastRestoreAt?: string;
}

export interface ServiceProbeStatus {
  id: string;
  label: string;
  status: 'operational' | 'needs_config' | 'degraded' | 'unavailable';
  summary: string;
  details: string;
}

export interface SystemHealthAuditPayload {
  checkedAt: string;
  environmentMode: 'production' | 'development';
  appUrl: string;
  services: ServiceProbeStatus[];
  operationalFeatures: string[];
  needsConfiguration: string[];
  backupStatus: {
    hasLocalBackups: boolean;
    localBackupCount: number;
    lastBackupAt: string | null;
    lastRestoreAt: string | null;
    recentBackups: Array<{ fileName: string; sizeBytes: number; createdAt: string }>;
    storeFilesPresent: number;
    storeFilesTotal: number;
  };
  recentErrors: SystemErrorEntry[];
  metrics: {
    generatedDocsCount: number;
    totalPaymentsCount: number;
    pendingPaymentsCount: number;
    validatedPaymentsCount: number;
    recentAiErrorsCount: number;
  };
}

function redactSecrets(text: string): string {
  return String(text || '')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]')
    .replace(/gsk_[0-9A-Za-z\-_]{16,}/g, '[REDACTED_KEY]')
    .replace(/sk-[0-9A-Za-z\-_]{16,}/g, '[REDACTED_KEY]')
    .replace(/re_[0-9A-Za-z\-_]{16,}/g, '[REDACTED_KEY]')
    .replace(/SG\.[0-9A-Za-z\-_.]{16,}/g, '[REDACTED_KEY]')
    .replace(/eyJ[0-9A-Za-z\-_]+\.[0-9A-Za-z\-_]+\.[0-9A-Za-z\-_]+/g, '[REDACTED_JWT]');
}

function readErrorsStore(): SystemErrorEntry[] {
  try {
    if (fs.existsSync(SYSTEM_ERRORS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SYSTEM_ERRORS_FILE, 'utf-8'));
      if (Array.isArray(parsed)) return parsed as SystemErrorEntry[];
    }
  } catch {
    // ignore
  }
  return [];
}

function writeErrorsStore(items: SystemErrorEntry[]): void {
  try {
    fs.writeFileSync(SYSTEM_ERRORS_FILE, JSON.stringify(items.slice(0, 250)), 'utf-8');
  } catch {
    // non-fatal
  }
}

function readSystemMeta(): SystemMetaStore {
  try {
    if (fs.existsSync(SYSTEM_META_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SYSTEM_META_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') return parsed as SystemMetaStore;
    }
  } catch {
    // ignore
  }
  return {};
}

function writeSystemMeta(meta: SystemMetaStore): void {
  try {
    fs.writeFileSync(SYSTEM_META_FILE, JSON.stringify(meta, null, 2), 'utf-8');
  } catch {
    // non-fatal
  }
}

let systemErrorsStore: SystemErrorEntry[] = readErrorsStore();

export function recordSystemError(params: {
  category: SystemErrorCategory;
  severity?: 'warning' | 'error' | 'critical';
  source: string;
  errorCode?: string;
  message: string;
  userId?: string;
  details?: string;
}): SystemErrorEntry {
  const entry: SystemErrorEntry = {
    id: `syserr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    category: params.category,
    severity: params.severity || 'error',
    source: redactSecrets(params.source).slice(0, 120),
    errorCode: params.errorCode ? String(params.errorCode).slice(0, 64) : undefined,
    message: redactSecrets(params.message).slice(0, 400),
    userId: params.userId ? String(params.userId).slice(0, 80) : undefined,
    details: params.details ? redactSecrets(params.details).slice(0, 600) : undefined,
    createdAt: new Date().toISOString(),
  };
  systemErrorsStore = [entry, ...systemErrorsStore].slice(0, 250);
  writeErrorsStore(systemErrorsStore);
  return entry;
}

export function listSystemErrors(limit = 60): SystemErrorEntry[] {
  return systemErrorsStore.slice(0, Math.max(1, Math.min(250, limit)));
}

export function clearSystemErrors(): void {
  systemErrorsStore = [];
  writeErrorsStore([]);
}

function checkDirectoryWritable(dirPath: string): boolean {
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true, mode: 0o700 });
    }
    const probe = path.join(dirPath, `.probe-${Date.now()}`);
    fs.writeFileSync(probe, 'ok', 'utf-8');
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

async function probePdfEngine(): Promise<{ ok: boolean; details: string }> {
  const dirOk = checkDirectoryWritable(PRIVATE_PDF_DIR);
  try {
    const { default: PDFDocument } = await import('pdfkit');
    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 36 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      doc.fontSize(12).text('Verification moteur PDF SANDRINO DOCS');
      doc.end();
    });
    const valid = buffer.length > 100 && dirOk;
    return {
      ok: valid,
      details: valid
        ? `Moteur PDFKit opérationnel et stockage privé accessible (${PRIVATE_PDF_DIR.split(path.sep).pop()}).`
        : 'Stockage PDF privé non accessible en écriture.',
    };
  } catch (err: any) {
    return { ok: false, details: redactSecrets(err?.message || 'Échec du test PDFKit.') };
  }
}

async function probeDocxEngine(): Promise<{ ok: boolean; details: string }> {
  const dirOk = checkDirectoryWritable(PRIVATE_EXTRA_EXPORTS_DIR);
  try {
    const { Document: DocxDocument, Packer, Paragraph, TextRun } = await import('docx');
    const doc = new DocxDocument({
      sections: [
        {
          children: [new Paragraph({ children: [new TextRun('Verification moteur DOCX SANDRINO')] })],
        },
      ],
    });
    const buffer = await Packer.toBuffer(doc);
    const valid = buffer.length > 100 && dirOk;
    return {
      ok: valid,
      details: valid
        ? 'Moteur DOCX opérationnel et dossier d’export privé accessible en écriture.'
        : 'Stockage DOCX privé non accessible en écriture.',
    };
  } catch (err: any) {
    return { ok: false, details: redactSecrets(err?.message || 'Échec du test DOCX.') };
  }
}

export async function runLiveSystemHealthAudit(params: {
  generatedDocsCount: number;
  genLogs: DocGenerationLog[];
  aiConfigured: boolean;
  aiConfig: AiModuleConfig;
  supabaseStatus: { configured: boolean; reachable: boolean };
  resolvedAppUrl?: string;
}): Promise<SystemHealthAuditPayload> {
  const [pdfProbe, docxProbe] = await Promise.all([probePdfEngine(), probeDocxEngine()]);

  const imagesDirOk = checkDirectoryWritable(PRIVATE_IMAGES_DIR);
  const receiptsDirOk = checkDirectoryWritable(PRIVATE_RECEIPTS_DIR);

  let storeFilesPresent = 0;
  for (const name of ALLOWED_BACKUP_STORE_FILES) {
    if (fs.existsSync(path.resolve(ROOT_DIR, name))) {
      storeFilesPresent++;
    }
  }

  const paymentSettings = getServerPaymentSettings();
  const paymentsOverview = listAllDocsPaymentsAdmin();
  const pendingPaymentsCount = paymentsOverview.items.filter((p) => p.status === 'pending').length;
  const validatedPaymentsCount = paymentsOverview.items.filter((p) => p.status === 'validated').length;

  const hasTmoney = Boolean(
    paymentSettings.tmoneyEnabled &&
      paymentSettings.tmoneyNumber.trim().length >= 8 &&
      !paymentSettings.tmoneyNumber.includes('XXXX')
  );
  const hasMoov = Boolean(
    paymentSettings.moovEnabled &&
      paymentSettings.moovNumber.trim().length >= 8 &&
      !paymentSettings.moovNumber.includes('XXXX')
  );
  const mobileMoneyReady = (hasTmoney || hasMoov) && receiptsDirOk;

  const resendKey = process.env.RESEND_API_KEY?.trim();
  const sendgridKey = process.env.SENDGRID_API_KEY?.trim();
  const emailConfigured = Boolean(resendKey || sendgridKey);

  const recentAiErrorsCount = params.genLogs.filter((l) => l.status === 'error').length;

  const services: ServiceProbeStatus[] = [
    {
      id: 'database',
      label: 'Base de données & persistance',
      status:
        params.supabaseStatus.configured && params.supabaseStatus.reachable
          ? 'operational'
          : params.supabaseStatus.configured
          ? 'degraded'
          : 'needs_config',
      summary:
        params.supabaseStatus.configured && params.supabaseStatus.reachable
          ? 'Supabase connecté + stockage serveur persistant actif'
          : params.supabaseStatus.configured
          ? 'Supabase configuré mais injoignable — persistance serveur active'
          : 'Persistance serveur active (Supabase Cloud non configuré)',
      details: `${storeFilesPresent}/${ALLOWED_BACKUP_STORE_FILES.length} modules cache initialisés sur ce serveur (les autres se créent automatiquement dès la 1ère utilisation). ${
        params.supabaseStatus.configured
          ? params.supabaseStatus.reachable
            ? 'Connexion Supabase Auth/DB vérifiée.'
            : 'Vérifiez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY.'
          : 'Renseignez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY pour activer la synchronisation Supabase Cloud.'
      }`,
    },
    {
      id: 'ai',
      label: 'Service Intelligence Artificielle (Gemini & Groq)',
      status: params.aiConfigured ? 'operational' : 'needs_config',
      summary: params.aiConfigured
        ? `Actif (${params.aiConfig.activeModel})`
        : 'Clés serveur GEMINI_API_KEY_1 / GEMINI_API_KEY_2 / GROQ_API_KEY à configurer',
      details: params.aiConfigured
        ? `Fournisseurs IA configurés côté serveur (pool partagé Gemini/Groq) · Niveau de réflexion : ${params.aiConfig.thinkingLevel} · ${recentAiErrorsCount} erreur(s) récente(s) enregistrée(s).`
        : 'Définissez GEMINI_API_KEY_1, GEMINI_API_KEY_2, GEMINI_API_KEY ou GROQ_API_KEY dans les variables serveur (Production). Aucune génération IA fictive n’est activée.',
    },
    {
      id: 'pdf',
      label: 'Système de génération PDF (Documents & Reçus)',
      status: pdfProbe.ok ? 'operational' : 'unavailable',
      summary: pdfProbe.ok ? 'Opérationnel (A4 / A5 / Letter & Reçus)' : 'Anomalie détectée',
      details: pdfProbe.details,
    },
    {
      id: 'docx',
      label: 'Système de génération DOCX & TXT',
      status: docxProbe.ok ? 'operational' : 'unavailable',
      summary: docxProbe.ok ? 'Opérationnel (Word .docx & .txt)' : 'Anomalie détectée',
      details: docxProbe.details,
    },
    {
      id: 'mobile_money',
      label: 'Paiement manuel Mobile Money',
      status: mobileMoneyReady ? 'operational' : 'needs_config',
      summary: mobileMoneyReady
        ? `${[hasTmoney ? 'Mixx by Yas Togo' : '', hasMoov ? 'Moov Money Flooz' : ''].filter(Boolean).join(' + ')} actif(s)`
        : 'Numéro Mobile Money réel requis',
      details: mobileMoneyReady
        ? `${pendingPaymentsCount} paiement(s) en attente · ${validatedPaymentsCount} confirmé(s) · Justificatifs privés : ${receiptsDirOk ? 'OK' : 'erreur'}.`
        : 'Configurez au moins un numéro Mixx by Yas Togo ou Moov Money dans « Config. Mobile Money ».',
    },
    {
      id: 'email',
      label: 'Envoi automatique d’e-mails',
      status: emailConfigured ? 'operational' : 'needs_config',
      summary: emailConfigured ? 'Fournisseur e-mail configuré' : 'Optionnel · Clé Resend/SendGrid absente',
      details: emailConfigured
        ? `Expéditeur : ${process.env.EMAIL_FROM || 'SANDRINO'} · Fournisseur prêt.`
        : 'Ajoutez RESEND_API_KEY ou SENDGRID_API_KEY dans les secrets serveur pour envoyer des e-mails automatiques lors de la validation des paiements.',
    },
  ];

  const operationalFeatures: string[] = [
    'Compte membre unique, connexion, inscription et contrôle de rôle administrateur',
    'Catalogue SANDRINO DOCS, brouillons isolés par membre et personnalisation visuelle',
    'Système centralisé d’abonnements, crédits achetés et crédits bonus séparés',
    'Validation manuelle Mobile Money avec reçus PDF générés uniquement après confirmation',
    'Assistance, tickets support, FAQ dynamique et centre de notifications unifié',
    'Programme de parrainage, fidélité, anti-fraude et classement configurable',
  ];

  if (pdfProbe.ok) operationalFeatures.push('Exportation PDF privée (documents et reçus officiels)');
  if (docxProbe.ok) operationalFeatures.push('Exportation Word (.docx) et Texte (.txt) privée');
  if (imagesDirOk) operationalFeatures.push('Stockage sécurisé des illustrations de documents');
  if (params.aiConfigured) {
    operationalFeatures.push(`Génération et assistance IA (${params.aiConfig.activeModel})`);
  }

  const needsConfiguration: string[] = [];
  if (!params.supabaseStatus.configured) {
    needsConfiguration.push(
      'Configurer VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY puis exécuter supabase-schema.sql pour la base Cloud Supabase'
    );
  } else if (!params.supabaseStatus.reachable) {
    needsConfiguration.push('Vérifier la joignabilité du projet Supabase configuré');
  }
  if (!params.aiConfigured) {
    needsConfiguration.push('Renseigner GEMINI_API_KEY ou GROQ_API_KEY côté serveur pour activer les générations IA');
  }
  if (!emailConfigured) {
    needsConfiguration.push(
      'Configurer RESEND_API_KEY ou SENDGRID_API_KEY + EMAIL_FROM pour l’envoi automatique d’e-mails'
    );
  }
  if (!mobileMoneyReady) {
    needsConfiguration.push('Activer et vérifier vos numéros Mobile Money définitifs dans « Config. Mobile Money »');
  }
  const rawEnvAppUrl = (process.env.APP_URL || '').trim();
  const cleanEnvAppUrl =
    rawEnvAppUrl && rawEnvAppUrl !== 'MY_APP_URL' ? rawEnvAppUrl.replace(/\/+$/, '') : '';
  const vercelHost = (
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_BRANCH_URL ||
    process.env.VERCEL_URL ||
    ''
  ).trim();
  const vercelAppUrl = vercelHost
    ? /^https?:\/\//i.test(vercelHost)
      ? vercelHost.replace(/\/+$/, '')
      : `https://${vercelHost.replace(/\/+$/, '')}`
    : '';
  const appUrl =
    cleanEnvAppUrl ||
    params.resolvedAppUrl?.trim().replace(/\/+$/, '') ||
    vercelAppUrl;

  if (!appUrl) {
    needsConfiguration.push('Définir APP_URL avec le nom de domaine public final en HTTPS');
  }

  // Backup metadata & recent backups list
  let recentBackups: Array<{ fileName: string; sizeBytes: number; createdAt: string }> = [];
  if (fs.existsSync(BACKUPS_DIR)) {
    recentBackups = fs
      .readdirSync(BACKUPS_DIR)
      .filter((f) => f.endsWith('.json'))
      .map((fileName) => {
        const st = fs.statSync(path.join(BACKUPS_DIR, fileName));
        return {
          fileName,
          sizeBytes: st.size,
          createdAt: st.mtime.toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 10);
  }

  const meta = readSystemMeta();

  return {
    checkedAt: new Date().toISOString(),
    environmentMode: process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL || process.env.VERCEL_ENV) ? 'production' : 'development',
    appUrl: appUrl || 'Non défini (mode aperçu)',
    services,
    operationalFeatures,
    needsConfiguration,
    backupStatus: {
      hasLocalBackups: recentBackups.length > 0,
      localBackupCount: recentBackups.length,
      lastBackupAt: meta.lastBackupAt || null,
      lastRestoreAt: meta.lastRestoreAt || null,
      recentBackups,
      storeFilesPresent,
      storeFilesTotal: ALLOWED_BACKUP_STORE_FILES.length,
    },
    recentErrors: listSystemErrors(40),
    metrics: {
      generatedDocsCount: params.generatedDocsCount,
      totalPaymentsCount: paymentsOverview.items.length,
      pendingPaymentsCount,
      validatedPaymentsCount,
      recentAiErrorsCount,
    },
  };
}

export interface BackupSnapshotPayload {
  schemaVersion: 'sandrino-backup-v1';
  createdAt: string;
  createdBy: string;
  checksumSha256: string;
  files: Record<string, unknown>;
}

export function buildFullSystemBackupSnapshot(adminEmail: string): BackupSnapshotPayload {
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true, mode: 0o700 });
  }

  const files: Record<string, unknown> = {};
  for (const fileName of ALLOWED_BACKUP_STORE_FILES) {
    const abs = path.resolve(ROOT_DIR, fileName);
    if (!abs.startsWith(`${ROOT_DIR}${path.sep}`)) continue;
    if (!fs.existsSync(abs)) continue;
    try {
      const raw = fs.readFileSync(abs, 'utf-8');
      files[fileName] = JSON.parse(raw);
    } catch {
      // skip unreadable file
    }
  }

  const serializedFiles = JSON.stringify(files);
  const checksumSha256 = crypto.createHash('sha256').update(serializedFiles).digest('hex');
  const createdAt = new Date().toISOString();
  const payload: BackupSnapshotPayload = {
    schemaVersion: 'sandrino-backup-v1',
    createdAt,
    createdBy: adminEmail,
    checksumSha256,
    files,
  };

  const backupFileName = `sandrino-backup-${createdAt.replace(/[:.]/g, '-')}.json`;
  const backupPath = path.resolve(BACKUPS_DIR, backupFileName);
  fs.writeFileSync(backupPath, JSON.stringify(payload, null, 2), 'utf-8');

  const meta = readSystemMeta();
  writeSystemMeta({
    ...meta,
    lastBackupAt: createdAt,
    lastBackupFile: backupFileName,
  });

  return payload;
}

export function restoreSystemFromBackupSnapshot(params: {
  adminEmail: string;
  snapshot: unknown;
}): {
  restoredCount: number;
  restoredFiles: string[];
  preRestoreBackupCreatedAt: string;
} {
  const snap = params.snapshot as Partial<BackupSnapshotPayload> | null;
  if (
    !snap ||
    snap.schemaVersion !== 'sandrino-backup-v1' ||
    !snap.files ||
    typeof snap.files !== 'object' ||
    typeof snap.checksumSha256 !== 'string'
  ) {
    throw new Error('Fichier de sauvegarde invalide ou format non reconnu.');
  }

  const expectedChecksum = crypto
    .createHash('sha256')
    .update(JSON.stringify(snap.files))
    .digest('hex');
  if (expectedChecksum !== snap.checksumSha256) {
    throw new Error(
      'Contrôle d’intégrité échoué : la sauvegarde a été altérée ou est corrompue.'
    );
  }

  // Automatic safety backup before restoring
  const preRestore = buildFullSystemBackupSnapshot(params.adminEmail);

  const allowedSet = new Set<string>(ALLOWED_BACKUP_STORE_FILES);
  const restoredFiles: string[] = [];

  for (const [fileName, content] of Object.entries(snap.files)) {
    if (!allowedSet.has(fileName)) continue;
    const abs = path.resolve(ROOT_DIR, fileName);
    if (!abs.startsWith(`${ROOT_DIR}${path.sep}`)) continue;
    fs.writeFileSync(abs, JSON.stringify(content), 'utf-8');
    restoredFiles.push(fileName);
  }

  const meta = readSystemMeta();
  writeSystemMeta({
    ...meta,
    lastRestoreAt: new Date().toISOString(),
  });

  return {
    restoredCount: restoredFiles.length,
    restoredFiles,
    preRestoreBackupCreatedAt: preRestore.createdAt,
  };
}
