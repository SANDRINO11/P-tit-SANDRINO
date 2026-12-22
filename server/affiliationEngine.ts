import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AdminAffiliateActionType,
  AdminAffiliateCommissionRow,
  AdminAffiliateLinksOverview,
  AdminAffiliateOfferCatalogRow,
  AdminAffiliateOverview,
  AdminAffiliatePart4Overview,
  AdminAffiliatePart7IndividualRow,
  AdminAffiliatePart7OverviewPayload,
  AdminAffiliateReportType,
  AdminAffiliateReportsPayload,
  AdminAffiliateSaleRow,
  AdminAffiliateWithdrawalRow,
  AdminAffiliateWithdrawalsOverviewPayload,
  AffiliateActivityHistoryItem,
  AffiliateAdminAuditCategory,
  AffiliateAdminAuditEntry,
  AffiliateAdminCommentRecord,
  AffiliateAnnouncementRecord,
  AffiliateApplicationPayload,
  AffiliateAttributedOrderItem,
  AffiliateClickRecord,
  AffiliateCommissionAuditEntry,
  AffiliateCommissionMode,
  AffiliateCommissionRecord,
  AffiliateCommissionStatus,
  AffiliateDossier,
  AffiliateEligibleCatalogItem,
  AffiliateGoalMetric,
  AffiliateLeaderboardEntry,
  AffiliateLeaderboardSortBy,
  AffiliateLedgerAdjustmentRecord,
  AffiliateLinkRecord,
  AffiliateLinkTargetType,
  AffiliateMemberProgramSettings,
  AffiliateMemberResponse,
  AffiliateOfferPerformanceRow,
  AffiliateOfferRule,
  AffiliateOrderAttributionRecord,
  AffiliateOrderPaymentStatus,
  AffiliatePart7KpiSummary,
  AffiliatePayoutMethod,
  AffiliatePersonalGoalProgress,
  AffiliatePersonalGoalRecord,
  AffiliateProgramConfig,
  AffiliateRuleHistoryRecord,
  AffiliateRuleSnapshotItem,
  AffiliateSaleStatusHistoryEntry,
  AffiliateStatsGranularity,
  AffiliateStatsPeriodPreset,
  AffiliateStatus,
  AffiliateStatusHistoryEntry,
  AffiliateTimeSeriesPoint,
  AffiliateWalletSummary,
  AffiliateWithdrawalEventEntry,
  AffiliateWithdrawalReceiptPayload,
  AffiliateWithdrawalRequestRecord,
  AffiliateWithdrawalStatus,
  MemberAffiliateLinksPayload,
  MemberAffiliatePart4Payload,
  MemberAffiliatePart7DashboardPayload,
  MemberAffiliateSaleSummary,
  MemberAffiliateWithdrawalsPayload,
  Product,
  Service,
  SubscriptionPlan,
} from '../src/types/sandrino.js';
import { resolveDataDirPath, resolveDataFilePath } from './runtimePaths.js';
import { addServerMemberNotification } from './docsPaymentsEngine.js';
import { addAdminNotification, upsertMemberRegistry } from './docsNotificationsEngine.js';
import { recordAdminDocsAction } from './docsActivityEngine.js';

const AFFILIATIONS_FILE = resolveDataFilePath('.sandrino-affiliations.json');
const AFFILIATE_LINKS_FILE = resolveDataFilePath('.sandrino-affiliate-links.json');
const AFFILIATE_CLICKS_FILE = resolveDataFilePath('.sandrino-affiliate-clicks.json');
const AFFILIATE_ATTRIBUTIONS_FILE = resolveDataFilePath('.sandrino-affiliate-attributions.json');
const AFFILIATE_CONFIG_FILE = resolveDataFilePath('.sandrino-affiliate-config.json');
const AFFILIATE_RULES_FILE = resolveDataFilePath('.sandrino-affiliate-rules.json');
const AFFILIATE_COMMISSIONS_FILE = resolveDataFilePath('.sandrino-affiliate-commissions.json');
const AFFILIATE_RULE_HISTORY_FILE = resolveDataFilePath('.sandrino-affiliate-rule-history.json');
const AFFILIATE_ADJUSTMENTS_FILE = resolveDataFilePath('.sandrino-affiliate-adjustments.json');
const AFFILIATE_GOALS_FILE = resolveDataFilePath('.sandrino-affiliate-goals.json');
const AFFILIATE_WITHDRAWALS_FILE = resolveDataFilePath('.sandrino-affiliate-withdrawals.json');
const WITHDRAWAL_PROOFS_DIR = resolveDataDirPath('.sandrino-private-withdrawal-proofs');
const AFFILIATE_ANNOUNCEMENTS_FILE = resolveDataFilePath('.sandrino-affiliate-announcements.json');
const AFFILIATE_ADMIN_AUDIT_FILE = resolveDataFilePath('.sandrino-affiliate-admin-audit.json');
const PART14_REFERRAL_CODES_FILE = resolveDataFilePath('.sandrino-referral-codes.json');

export const AUTHORIZED_ADMIN_EMAIL = 'petitsandrino1@gmail.com';
const CLICK_HASH_SECRET =
  process.env.AFFILIATE_CLICK_SECRET || crypto.randomBytes(32).toString('hex');

export class AffiliationEngineError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export interface AffiliationCatalogSnapshot {
  products: Product[];
  services: Service[];
  plans: SubscriptionPlan[];
}

let catalogProvider: () => AffiliationCatalogSnapshot = () => ({
  products: [],
  services: [],
  plans: [],
});

export function setAffiliationCatalogProvider(
  provider: () => AffiliationCatalogSnapshot
): void {
  catalogProvider = provider;
}

function readJsonArrayStore<T>(filePath: string): T[] {
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (Array.isArray(parsed)) {
        return parsed as T[];
      }
    }
  } catch {
    // ignore corrupted cache and start clean
  }
  return [];
}

function writeJsonStore(filePath: string, data: unknown): void {
  try {
    const tmpFile = `${filePath}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpFile, filePath);
  } catch {
    try {
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    } catch {
      // non-fatal
    }
  }
}

const DEFAULT_AFFILIATE_CONFIG: AffiliateProgramConfig = {
  programEnabled: true,
  registrationsOpen: true,
  acceptanceCriteriaText:
    'Être membre inscrit SANDRINO avec un compte actif, renseigner un numéro Mobile Money valide (T-Money ou Moov Money) et respecter la charte de promotion loyale.',
  programTermsText:
    'Les commissions sont calculées uniquement sur les ventes réelles confirmées et payées. Toute fraude, auto-commande abusive ou usurpation entraîne la suspension immédiate du compte affilié.',
  attributionWindowDays: 30,
  defaultCommissionMode: 'percentage',
  productDefaultRate: 15,
  serviceDefaultRate: 10,
  subscriptionDefaultRate: 15,
  productFixedAmountFcfa: 1000,
  serviceFixedAmountFcfa: 2500,
  subscriptionFixedAmountFcfa: 1000,
  autoValidateOnConfirmedPayment: false,
  commissionSafetyDelayDays: 0,
  minWithdrawalAmountFcfa: 2000,
  withdrawalsEnabled: true,
  enabledWithdrawalMethods: ['T-Money', 'Moov Money'],
  withdrawalTermsText:
    'Les retraits concernent exclusivement les commissions validées et disponibles. Chaque paiement est effectué manuellement par l’administration vers votre numéro T-Money ou Moov Money vérifié après contrôle.',
  withdrawalInfoMessage:
    'Aucun code PIN, mot de passe ou code OTP Mobile Money ne vous sera jamais demandé pour recevoir vos commissions.',
  personalGoalsEnabled: true,
  publicLeaderboardEnabled: true,
};

function sanitizeNonNegNumber(val: unknown, fallback: number, max = 10_000_000): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.min(max, Math.round(num * 100) / 100);
}

function readAffiliateConfigStore(): AffiliateProgramConfig {
  try {
    if (fs.existsSync(AFFILIATE_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(AFFILIATE_CONFIG_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        const windowDays = Number(parsed.attributionWindowDays);
        const safetyDays = Number(parsed.commissionSafetyDelayDays);
        const mode: AffiliateCommissionMode =
          parsed.defaultCommissionMode === 'fixed' ? 'fixed' : 'percentage';
        return {
          programEnabled:
            parsed.programEnabled === undefined ? true : Boolean(parsed.programEnabled),
          registrationsOpen:
            parsed.registrationsOpen === undefined ? true : Boolean(parsed.registrationsOpen),
          acceptanceCriteriaText:
            typeof parsed.acceptanceCriteriaText === 'string' &&
            parsed.acceptanceCriteriaText.trim()
              ? parsed.acceptanceCriteriaText.trim().slice(0, 1500)
              : DEFAULT_AFFILIATE_CONFIG.acceptanceCriteriaText,
          programTermsText:
            typeof parsed.programTermsText === 'string' && parsed.programTermsText.trim()
              ? parsed.programTermsText.trim().slice(0, 3000)
              : DEFAULT_AFFILIATE_CONFIG.programTermsText,
          attributionWindowDays:
            Number.isFinite(windowDays) && windowDays >= 1 && windowDays <= 365
              ? Math.floor(windowDays)
              : DEFAULT_AFFILIATE_CONFIG.attributionWindowDays,
          defaultCommissionMode: mode,
          productDefaultRate: sanitizeNonNegNumber(
            parsed.productDefaultRate,
            DEFAULT_AFFILIATE_CONFIG.productDefaultRate,
            90
          ),
          serviceDefaultRate: sanitizeNonNegNumber(
            parsed.serviceDefaultRate,
            DEFAULT_AFFILIATE_CONFIG.serviceDefaultRate,
            90
          ),
          subscriptionDefaultRate: sanitizeNonNegNumber(
            parsed.subscriptionDefaultRate,
            DEFAULT_AFFILIATE_CONFIG.subscriptionDefaultRate,
            90
          ),
          productFixedAmountFcfa: Math.round(
            sanitizeNonNegNumber(
              parsed.productFixedAmountFcfa,
              DEFAULT_AFFILIATE_CONFIG.productFixedAmountFcfa,
              1_000_000
            )
          ),
          serviceFixedAmountFcfa: Math.round(
            sanitizeNonNegNumber(
              parsed.serviceFixedAmountFcfa,
              DEFAULT_AFFILIATE_CONFIG.serviceFixedAmountFcfa,
              1_000_000
            )
          ),
          subscriptionFixedAmountFcfa: Math.round(
            sanitizeNonNegNumber(
              parsed.subscriptionFixedAmountFcfa,
              DEFAULT_AFFILIATE_CONFIG.subscriptionFixedAmountFcfa,
              1_000_000
            )
          ),
          autoValidateOnConfirmedPayment: Boolean(parsed.autoValidateOnConfirmedPayment),
          commissionSafetyDelayDays:
            Number.isFinite(safetyDays) && safetyDays >= 0 && safetyDays <= 90
              ? Math.floor(safetyDays)
              : DEFAULT_AFFILIATE_CONFIG.commissionSafetyDelayDays,
          minWithdrawalAmountFcfa: Math.max(
            500,
            Math.round(
              sanitizeNonNegNumber(
                parsed.minWithdrawalAmountFcfa,
                DEFAULT_AFFILIATE_CONFIG.minWithdrawalAmountFcfa,
                5_000_000
              )
            )
          ),
          withdrawalsEnabled:
            parsed.withdrawalsEnabled === undefined
              ? true
              : Boolean(parsed.withdrawalsEnabled),
          enabledWithdrawalMethods: Array.isArray(parsed.enabledWithdrawalMethods)
            ? parsed.enabledWithdrawalMethods.filter(
                (m: unknown): m is AffiliatePayoutMethod =>
                  m === 'T-Money' || m === 'Moov Money'
              )
            : ['T-Money', 'Moov Money'],
          withdrawalTermsText:
            typeof parsed.withdrawalTermsText === 'string' && parsed.withdrawalTermsText.trim()
              ? parsed.withdrawalTermsText.trim().slice(0, 1200)
              : DEFAULT_AFFILIATE_CONFIG.withdrawalTermsText,
          withdrawalInfoMessage:
            typeof parsed.withdrawalInfoMessage === 'string' && parsed.withdrawalInfoMessage.trim()
              ? parsed.withdrawalInfoMessage.trim().slice(0, 800)
              : DEFAULT_AFFILIATE_CONFIG.withdrawalInfoMessage,
          personalGoalsEnabled:
            parsed.personalGoalsEnabled === undefined
              ? true
              : Boolean(parsed.personalGoalsEnabled),
          publicLeaderboardEnabled:
            parsed.publicLeaderboardEnabled === undefined
              ? true
              : Boolean(parsed.publicLeaderboardEnabled),
          updatedAt: parsed.updatedAt ? String(parsed.updatedAt) : undefined,
          updatedBy: parsed.updatedBy ? String(parsed.updatedBy) : undefined,
        };
      }
    }
  } catch {
    // fallback default
  }
  return { ...DEFAULT_AFFILIATE_CONFIG };
}

let affiliationsStore: AffiliateDossier[] = readJsonArrayStore<AffiliateDossier>(AFFILIATIONS_FILE);
let affiliateLinksStore: AffiliateLinkRecord[] =
  readJsonArrayStore<AffiliateLinkRecord>(AFFILIATE_LINKS_FILE);
let affiliateClicksStore: AffiliateClickRecord[] =
  readJsonArrayStore<AffiliateClickRecord>(AFFILIATE_CLICKS_FILE);
let affiliateAttributionsStore: AffiliateOrderAttributionRecord[] =
  readJsonArrayStore<AffiliateOrderAttributionRecord>(AFFILIATE_ATTRIBUTIONS_FILE);
let affiliateConfigStore: AffiliateProgramConfig = readAffiliateConfigStore();
let affiliateRulesStore: AffiliateOfferRule[] =
  readJsonArrayStore<AffiliateOfferRule>(AFFILIATE_RULES_FILE);
let affiliateCommissionsStore: AffiliateCommissionRecord[] =
  readJsonArrayStore<AffiliateCommissionRecord>(AFFILIATE_COMMISSIONS_FILE);
let affiliateRuleHistoryStore: AffiliateRuleHistoryRecord[] =
  readJsonArrayStore<AffiliateRuleHistoryRecord>(AFFILIATE_RULE_HISTORY_FILE);
let affiliateAdjustmentsStore: AffiliateLedgerAdjustmentRecord[] =
  readJsonArrayStore<AffiliateLedgerAdjustmentRecord>(AFFILIATE_ADJUSTMENTS_FILE);
let affiliateGoalsStore: AffiliatePersonalGoalRecord[] =
  readJsonArrayStore<AffiliatePersonalGoalRecord>(AFFILIATE_GOALS_FILE);
let affiliateWithdrawalsStore: AffiliateWithdrawalRequestRecord[] =
  readJsonArrayStore<AffiliateWithdrawalRequestRecord>(AFFILIATE_WITHDRAWALS_FILE);
let affiliateAnnouncementsStore: AffiliateAnnouncementRecord[] =
  readJsonArrayStore<AffiliateAnnouncementRecord>(AFFILIATE_ANNOUNCEMENTS_FILE);
let affiliateAdminAuditStore: AffiliateAdminAuditEntry[] =
  readJsonArrayStore<AffiliateAdminAuditEntry>(AFFILIATE_ADMIN_AUDIT_FILE);

if (!fs.existsSync(AFFILIATE_CONFIG_FILE)) {
  writeJsonStore(AFFILIATE_CONFIG_FILE, affiliateConfigStore);
}
if (!fs.existsSync(AFFILIATE_RULES_FILE)) {
  writeJsonStore(AFFILIATE_RULES_FILE, []);
}
if (!fs.existsSync(AFFILIATE_COMMISSIONS_FILE)) {
  writeJsonStore(AFFILIATE_COMMISSIONS_FILE, []);
}
if (!fs.existsSync(AFFILIATE_RULE_HISTORY_FILE)) {
  writeJsonStore(AFFILIATE_RULE_HISTORY_FILE, []);
}
if (!fs.existsSync(AFFILIATE_ADJUSTMENTS_FILE)) {
  writeJsonStore(AFFILIATE_ADJUSTMENTS_FILE, []);
}
if (!fs.existsSync(AFFILIATE_GOALS_FILE)) {
  writeJsonStore(AFFILIATE_GOALS_FILE, []);
}
if (!fs.existsSync(AFFILIATE_WITHDRAWALS_FILE)) {
  writeJsonStore(AFFILIATE_WITHDRAWALS_FILE, []);
}
if (!fs.existsSync(AFFILIATE_ANNOUNCEMENTS_FILE)) {
  writeJsonStore(AFFILIATE_ANNOUNCEMENTS_FILE, []);
}
if (!fs.existsSync(AFFILIATE_ADMIN_AUDIT_FILE)) {
  writeJsonStore(AFFILIATE_ADMIN_AUDIT_FILE, []);
}
if (!fs.existsSync(WITHDRAWAL_PROOFS_DIR)) {
  fs.mkdirSync(WITHDRAWAL_PROOFS_DIR, { recursive: true, mode: 0o700 });
}

function appendAffiliateAdminAuditLog(params: {
  category: AffiliateAdminAuditCategory;
  actionType: string;
  actionLabel: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  previousValue?: string;
  newValue?: string;
  reason?: string;
  adminId?: string;
  adminEmail: string;
  createdAt?: string;
}): AffiliateAdminAuditEntry {
  const entry: AffiliateAdminAuditEntry = {
    id: `affaudit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    category: params.category,
    actionType: params.actionType,
    actionLabel: params.actionLabel,
    targetType: params.targetType,
    targetId: params.targetId,
    targetLabel: params.targetLabel,
    previousValue: params.previousValue,
    newValue: params.newValue,
    reason: params.reason,
    adminId: params.adminId,
    adminEmail: normalizeEmail(params.adminEmail || AUTHORIZED_ADMIN_EMAIL),
    createdAt: params.createdAt || new Date().toISOString(),
  };
  affiliateAdminAuditStore = [entry, ...affiliateAdminAuditStore].slice(0, 3000);
  writeJsonStore(AFFILIATE_ADMIN_AUDIT_FILE, affiliateAdminAuditStore);
  return entry;
}

export function reloadAffiliationsStore(): void {
  affiliationsStore = readJsonArrayStore<AffiliateDossier>(AFFILIATIONS_FILE);
}

export function reloadAffiliateLinksStores(): void {
  affiliationsStore = readJsonArrayStore<AffiliateDossier>(AFFILIATIONS_FILE);
  affiliateLinksStore = readJsonArrayStore<AffiliateLinkRecord>(AFFILIATE_LINKS_FILE);
  affiliateClicksStore = readJsonArrayStore<AffiliateClickRecord>(AFFILIATE_CLICKS_FILE);
  affiliateAttributionsStore = readJsonArrayStore<AffiliateOrderAttributionRecord>(
    AFFILIATE_ATTRIBUTIONS_FILE
  );
  affiliateConfigStore = readAffiliateConfigStore();
  affiliateRulesStore = readJsonArrayStore<AffiliateOfferRule>(AFFILIATE_RULES_FILE);
  affiliateCommissionsStore =
    readJsonArrayStore<AffiliateCommissionRecord>(AFFILIATE_COMMISSIONS_FILE);
  affiliateRuleHistoryStore =
    readJsonArrayStore<AffiliateRuleHistoryRecord>(AFFILIATE_RULE_HISTORY_FILE);
  affiliateAdjustmentsStore =
    readJsonArrayStore<AffiliateLedgerAdjustmentRecord>(AFFILIATE_ADJUSTMENTS_FILE);
  affiliateGoalsStore =
    readJsonArrayStore<AffiliatePersonalGoalRecord>(AFFILIATE_GOALS_FILE);
  affiliateWithdrawalsStore = readJsonArrayStore<AffiliateWithdrawalRequestRecord>(
    AFFILIATE_WITHDRAWALS_FILE
  );
  affiliateAnnouncementsStore = readJsonArrayStore<AffiliateAnnouncementRecord>(
    AFFILIATE_ANNOUNCEMENTS_FILE
  );
  affiliateAdminAuditStore = readJsonArrayStore<AffiliateAdminAuditEntry>(
    AFFILIATE_ADMIN_AUDIT_FILE
  );
}

export function isAuthorizedAdminEmail(email?: string): boolean {
  return String(email || '').trim().toLowerCase() === AUTHORIZED_ADMIN_EMAIL;
}

function normalizeEmail(value: string): string {
  return String(value || '').trim().toLowerCase();
}

function normalizePhone(value: string): string {
  return String(value || '').trim();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(email);
}

function isValidPhoneDigits(phone: string): boolean {
  const digits = phone.replace(/[^0-9]/g, '');
  return digits.length >= 8 && digits.length <= 15;
}

function normalizeComparablePhone(phone?: string): string {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (digits.length < 8) return '';
  return digits.slice(-8);
}

export function normalizePayoutMethod(raw: string): AffiliatePayoutMethod | null {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 't-money' || clean === 'tmoney' || clean.includes('mixx')) {
    return 'T-Money';
  }
  if (clean === 'moov money' || clean === 'moov' || clean.includes('flooz')) {
    return 'Moov Money';
  }
  return null;
}

function slugifyText(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function readPart14ReferralCodeSet(): Set<string> {
  const codes = new Set<string>();
  try {
    if (fs.existsSync(PART14_REFERRAL_CODES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PART14_REFERRAL_CODES_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          const code = String(entry?.code || '').trim().toUpperCase();
          if (code) codes.add(code);
        }
      }
    }
  } catch {
    // ignore read issue
  }
  return codes;
}

function generateUniqueAffiliateIdentifiers(dossier: AffiliateDossier): {
  affiliateCodeId: string;
  referralCode: string;
} {
  const existingIds = new Set<string>();
  const existingCodes = readPart14ReferralCodeSet();

  for (const item of affiliationsStore) {
    if (item.id === dossier.id) continue;
    if (item.affiliateCodeId) existingIds.add(item.affiliateCodeId.trim().toUpperCase());
    if (item.referralCode) existingCodes.add(item.referralCode.trim().toUpperCase());
  }

  let affiliateCodeId = dossier.affiliateCodeId?.trim().toUpperCase() || '';
  if (!affiliateCodeId || existingIds.has(affiliateCodeId)) {
    let seq = 101 + affiliationsStore.length;
    while (existingIds.has(`SANDRINO${seq}`) || existingCodes.has(`SANDRINO${seq}`)) {
      seq += 1;
    }
    affiliateCodeId = `SANDRINO${seq}`;
  }

  let referralCode = dossier.referralCode?.trim().toUpperCase() || '';
  if (!referralCode || existingCodes.has(referralCode)) {
    const cleanName = String(dossier.fullName || 'AFF')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z]/g, ' ')
      .trim()
      .split(/\s+/)[0];
    const prefix = (cleanName || 'SANDRINO').slice(0, 6).padEnd(3, 'A');
    const numericTail = affiliateCodeId.replace(/[^0-9]/g, '') || '101';
    let candidate = `${prefix}${numericTail}`;
    let attempt = 0;
    while (existingCodes.has(candidate) || existingIds.has(candidate)) {
      attempt += 1;
      const num = Number(numericTail) + attempt;
      candidate = `${prefix}${num}`;
    }
    referralCode = candidate;
  }

  return { affiliateCodeId, referralCode };
}

function ensureActiveAffiliateHasCodesAndGeneralLink(
  dossier: AffiliateDossier
): AffiliateDossier {
  if (dossier.status !== 'active') return dossier;

  let current = dossier;
  if (!current.affiliateCodeId || !current.referralCode) {
    const { affiliateCodeId, referralCode } = generateUniqueAffiliateIdentifiers(current);
    const updated: AffiliateDossier = {
      ...current,
      affiliateCodeId,
      referralCode,
      updatedAt: new Date().toISOString(),
    };
    const idx = affiliationsStore.findIndex((item) => item.id === current.id);
    if (idx >= 0) {
      affiliationsStore[idx] = updated;
      writeJsonStore(AFFILIATIONS_FILE, affiliationsStore);
    }
    current = updated;
  }

  const hasGeneralLink = affiliateLinksStore.some(
    (l) => l.userId === current.userId && l.targetType === 'general'
  );
  if (!hasGeneralLink && current.affiliateCodeId && current.referralCode) {
    const nowIso = new Date().toISOString();
    const generalLink: AffiliateLinkRecord = {
      id: `afflink-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      affiliateId: current.id,
      userId: current.userId,
      affiliateCodeId: current.affiliateCodeId,
      referralCode: current.referralCode,
      targetType: 'general',
      targetId: 'home',
      targetName: 'Lien général SANDRINO',
      targetCategory: 'Accueil & Catalogue',
      targetPath: '/',
      productAvailable: 'available',
      isActive: true,
      suspiciousFlag: false,
      clicksCount: 0,
      validClicksCount: 0,
      blockedClicksCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    affiliateLinksStore = [generalLink, ...affiliateLinksStore];
    writeJsonStore(AFFILIATE_LINKS_FILE, affiliateLinksStore);
  }

  return current;
}

function computeProductAvailability(
  link: AffiliateLinkRecord,
  snapshot: AffiliationCatalogSnapshot
): 'available' | 'unavailable' {
  if (link.targetType === 'general') return 'available';
  if (link.targetType === 'product') {
    return snapshot.products.some((p) => p.id === link.targetId) ? 'available' : 'unavailable';
  }
  if (link.targetType === 'service') {
    return snapshot.services.some((s) => s.id === link.targetId) ? 'available' : 'unavailable';
  }
  if (link.targetType === 'subscription') {
    return snapshot.plans.some(
      (pl) => pl.id === link.targetId && pl.isActive && pl.price > 0
    )
      ? 'available'
      : 'unavailable';
  }
  return 'unavailable';
}

function makeOfferRuleKey(
  targetType: Exclude<AffiliateLinkTargetType, 'general'>,
  targetId: string
): string {
  return `${targetType}:${targetId}`;
}

export function resolveOfferCommissionRule(
  targetType: Exclude<AffiliateLinkTargetType, 'general'>,
  targetId: string,
  unitPrice: number,
  quantity = 1
): {
  eligible: boolean;
  useCustomCommission: boolean;
  commissionMode: AffiliateCommissionMode;
  commissionValue: number;
  estimatedCommissionFcfa: number;
  commissionLabel: string;
  ruleUpdatedAt?: string;
} {
  const key = makeOfferRuleKey(targetType, targetId);
  const customRule = affiliateRulesStore.find((r) => r.key === key);
  const eligible = customRule ? customRule.eligible : true;
  const safePrice = Math.max(0, Number(unitPrice) || 0);
  const safeQty = Math.max(1, Math.floor(Number(quantity) || 1));

  let commissionMode: AffiliateCommissionMode = affiliateConfigStore.defaultCommissionMode;
  let commissionValue =
    commissionMode === 'fixed'
      ? targetType === 'product'
        ? affiliateConfigStore.productFixedAmountFcfa
        : targetType === 'service'
          ? affiliateConfigStore.serviceFixedAmountFcfa
          : affiliateConfigStore.subscriptionFixedAmountFcfa
      : targetType === 'product'
        ? affiliateConfigStore.productDefaultRate
        : targetType === 'service'
          ? affiliateConfigStore.serviceDefaultRate
          : affiliateConfigStore.subscriptionDefaultRate;

  const useCustomCommission = Boolean(customRule?.useCustomCommission);
  if (useCustomCommission && customRule) {
    commissionMode = customRule.commissionMode === 'fixed' ? 'fixed' : 'percentage';
    commissionValue = sanitizeNonNegNumber(
      customRule.commissionValue,
      commissionValue,
      commissionMode === 'percentage' ? 90 : 1_000_000
    );
  }

  let estimatedCommissionFcfa = 0;
  if (eligible && safePrice > 0) {
    if (commissionMode === 'percentage') {
      estimatedCommissionFcfa = Math.max(
        0,
        Math.round((safePrice * safeQty * commissionValue) / 100)
      );
    } else {
      estimatedCommissionFcfa = Math.max(0, Math.round(commissionValue * safeQty));
    }
  }

  const commissionLabel = !eligible
    ? 'Non éligible'
    : commissionMode === 'percentage'
      ? `${commissionValue}% (${estimatedCommissionFcfa.toLocaleString('fr-FR')} FCFA)`
      : `${Math.round(commissionValue).toLocaleString('fr-FR')} FCFA fixe`;

  return {
    eligible,
    useCustomCommission,
    commissionMode,
    commissionValue,
    estimatedCommissionFcfa,
    commissionLabel,
    ruleUpdatedAt: customRule?.updatedAt || affiliateConfigStore.updatedAt,
  };
}

function computeCommissionAmountFcfa(
  baseAmount: number,
  quantity: number,
  mode: AffiliateCommissionMode,
  rateOrFixed: number
): number {
  const safeBase = Math.max(0, Math.round(Number(baseAmount) || 0));
  if (safeBase <= 0) return 0;
  const safeQty = Math.max(1, Math.floor(Number(quantity) || 1));
  if (mode === 'percentage') {
    return Math.max(0, Math.min(safeBase, Math.round((safeBase * rateOrFixed) / 100)));
  }
  return Math.max(0, Math.min(safeBase, Math.round(rateOrFixed * safeQty)));
}

function buildRuleSnapshotsForItems(
  resolvedItems: AffiliateAttributedOrderItem[],
  discountRatio: number,
  capturedAt: string
): AffiliateRuleSnapshotItem[] {
  return resolvedItems.map((item) => {
    const rule = resolveOfferCommissionRule(item.type, item.id, item.price, item.quantity);
    const eligibleBaseAmount = Math.max(0, Math.round(item.price * item.quantity * discountRatio));
    return {
      targetType: item.type,
      targetId: item.id,
      targetName: item.title,
      quantity: item.quantity,
      unitPrice: item.price,
      eligibleBaseAmount,
      eligible: rule.eligible,
      useCustomCommission: rule.useCustomCommission,
      commissionMode: rule.commissionMode,
      commissionValue: rule.commissionValue,
      capturedAt,
      ruleUpdatedAt: rule.ruleUpdatedAt,
    };
  });
}

function appendCommissionAudit(
  comm: AffiliateCommissionRecord,
  entry: Omit<AffiliateCommissionAuditEntry, 'id'>
): AffiliateCommissionAuditEntry[] {
  const current = Array.isArray(comm.auditHistory) ? [...comm.auditHistory] : [];
  current.push({
    id: `affcaud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...entry,
  });
  return current;
}

export function promoteMatureValidatedCommissions(): number {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let promoted = 0;
  const next = affiliateCommissionsStore.map((comm) => {
    if (comm.status !== 'validated') return comm;
    const availMs = comm.availableAt ? Date.parse(comm.availableAt) : 0;
    if (!Number.isFinite(availMs) || availMs > nowMs) {
      return comm;
    }
    promoted += 1;
    return {
      ...comm,
      status: 'available' as AffiliateCommissionStatus,
      auditHistory: appendCommissionAudit(comm, {
        action: 'available',
        previousStatus: 'validated',
        newStatus: 'available',
        previousAmountFcfa: comm.commissionAmount,
        newAmountFcfa: comm.commissionAmount,
        reason: 'Délai de sécurité écoulé — commission disponible pour retrait',
        actorRole: 'system',
        createdAt: nowIso,
      }),
      updatedAt: nowIso,
    };
  });
  if (promoted > 0) {
    affiliateCommissionsStore = next;
    writeJsonStore(AFFILIATE_COMMISSIONS_FILE, affiliateCommissionsStore);
  }
  return promoted;
}

function isOpenWithdrawalStatus(status: AffiliateWithdrawalStatus): boolean {
  return status === 'pending' || status === 'processing' || status === 'approved';
}

function computeWalletSummary(
  commissions: AffiliateCommissionRecord[],
  adjustments: AffiliateLedgerAdjustmentRecord[],
  scopeWithdrawals?: AffiliateWithdrawalRequestRecord[]
): AffiliateWalletSummary {
  const awaitingValidationFcfa = commissions
    .filter((c) => c.status === 'awaiting_validation' || c.status === 'pending_payment')
    .reduce((s, c) => s + c.commissionAmount, 0);
  const validatedFcfa = commissions
    .filter((c) => c.status === 'validated')
    .reduce((s, c) => s + c.commissionAmount, 0);

  let availableUnpaidFcfa = 0;
  let partialPaidFromAvailableFcfa = 0;
  for (const c of commissions) {
    if (c.status === 'available') {
      const paidPortion = Math.min(
        c.commissionAmount,
        Math.max(0, Math.round(Number(c.withdrawnPaidFcfa) || 0))
      );
      partialPaidFromAvailableFcfa += paidPortion;
      availableUnpaidFcfa += Math.max(0, c.commissionAmount - paidPortion);
    }
  }

  const legacyWithdrawingFcfa = commissions
    .filter((c) => c.status === 'withdrawing')
    .reduce((s, c) => s + c.commissionAmount, 0);

  let effectiveWithdrawals: AffiliateWithdrawalRequestRecord[];
  if (scopeWithdrawals !== undefined) {
    effectiveWithdrawals = scopeWithdrawals;
  } else if (commissions === affiliateCommissionsStore) {
    effectiveWithdrawals = affiliateWithdrawalsStore;
  } else {
    const userIds = new Set(commissions.map((c) => c.affiliateUserId));
    effectiveWithdrawals = affiliateWithdrawalsStore.filter((w) =>
      userIds.has(w.affiliateUserId)
    );
  }

  const openWithdrawalsReservedFcfa = effectiveWithdrawals
    .filter((w) => isOpenWithdrawalStatus(w.status))
    .reduce(
      (s, w) => s + Math.max(0, Math.round(Number(w.reservedAmountFcfa ?? w.amountRequestedFcfa) || 0)),
      0
    );

  const reservedWithdrawingFcfa = openWithdrawalsReservedFcfa + legacyWithdrawingFcfa;

  const paidFromPaidStatusFcfa = commissions
    .filter((c) => c.status === 'paid')
    .reduce((s, c) => s + c.commissionAmount, 0);
  const paidFcfa = paidFromPaidStatusFcfa + partialPaidFromAvailableFcfa;

  const cancelledFcfa = commissions
    .filter(
      (c) =>
        c.status === 'cancelled' ||
        c.status === 'cancelled_refund' ||
        c.status === 'rejected'
    )
    .reduce((s, c) => s + (c.originalCommissionAmount ?? c.commissionAmount), 0);

  const negativeAdjustmentsFcfa = adjustments.reduce(
    (s, adj) => s + (Number(adj.adjustmentAmountFcfa) || 0),
    0
  );

  const totalGeneratedFcfa =
    awaitingValidationFcfa +
    validatedFcfa +
    availableUnpaidFcfa +
    legacyWithdrawingFcfa +
    paidFcfa;

  const netWithdrawableFcfa = Math.max(
    0,
    availableUnpaidFcfa + negativeAdjustmentsFcfa - openWithdrawalsReservedFcfa
  );

  return {
    totalGeneratedFcfa,
    awaitingValidationFcfa,
    validatedFcfa,
    availableFcfa: availableUnpaidFcfa,
    reservedWithdrawingFcfa,
    paidFcfa,
    cancelledFcfa,
    negativeAdjustmentsFcfa,
    netWithdrawableFcfa,
  };
}

function buildEligibleCatalog(
  userId: string,
  snapshot: AffiliationCatalogSnapshot
): AffiliateEligibleCatalogItem[] {
  const memberLinks = affiliateLinksStore.filter((l) => l.userId === userId);
  const findExisting = (
    targetType: Exclude<AffiliateLinkTargetType, 'general'>,
    targetId: string
  ): AffiliateLinkRecord | null =>
    memberLinks.find((l) => l.targetType === targetType && l.targetId === targetId) || null;

  const productItems: AffiliateEligibleCatalogItem[] = snapshot.products.map((p) => {
    const price = Number(p.price) || 0;
    const rule = resolveOfferCommissionRule('product', p.id, price, 1);
    return {
      targetType: 'product',
      targetId: p.id,
      targetName: p.name,
      category: p.category || 'Produit numérique',
      price,
      targetPath: `/shop/${encodeURIComponent(p.id)}`,
      productAvailable: rule.eligible ? 'available' : 'unavailable',
      existingLink: findExisting('product', p.id),
      eligible: rule.eligible,
      commissionMode: rule.commissionMode,
      commissionValue: rule.commissionValue,
      estimatedCommissionFcfa: rule.estimatedCommissionFcfa,
      commissionLabel: rule.commissionLabel,
    };
  });

  const serviceItems: AffiliateEligibleCatalogItem[] = snapshot.services.map((s) => {
    const price = Number(s.price) || 0;
    const rule = resolveOfferCommissionRule('service', s.id, price, 1);
    return {
      targetType: 'service',
      targetId: s.id,
      targetName: s.title,
      category: s.category || 'Service',
      price,
      targetPath: `/services/${encodeURIComponent(s.id)}`,
      productAvailable: rule.eligible ? 'available' : 'unavailable',
      existingLink: findExisting('service', s.id),
      eligible: rule.eligible,
      commissionMode: rule.commissionMode,
      commissionValue: rule.commissionValue,
      estimatedCommissionFcfa: rule.estimatedCommissionFcfa,
      commissionLabel: rule.commissionLabel,
    };
  });

  const planItems: AffiliateEligibleCatalogItem[] = snapshot.plans
    .filter((pl) => pl.isActive && pl.price > 0)
    .map((pl) => {
      const price = Number(pl.price) || 0;
      const rule = resolveOfferCommissionRule('subscription', pl.id, price, 1);
      return {
        targetType: 'subscription',
        targetId: pl.id,
        targetName: `Abonnement ${pl.name}`,
        category: 'Abonnement SANDRINO DOCS',
        price,
        targetPath: `/checkout?type=subscription&id=${encodeURIComponent(pl.id)}`,
        productAvailable: rule.eligible ? 'available' : 'unavailable',
        existingLink: findExisting('subscription', pl.id),
        eligible: rule.eligible,
        commissionMode: rule.commissionMode,
        commissionValue: rule.commissionValue,
        estimatedCommissionFcfa: rule.estimatedCommissionFcfa,
        commissionLabel: rule.commissionLabel,
      };
    });

  return [...productItems, ...serviceItems, ...planItems];
}

function buildSafeMemberProgramSettings(): AffiliateMemberProgramSettings {
  return {
    programEnabled: affiliateConfigStore.programEnabled !== false,
    registrationsOpen: affiliateConfigStore.registrationsOpen !== false,
    acceptanceCriteriaText:
      affiliateConfigStore.acceptanceCriteriaText ||
      DEFAULT_AFFILIATE_CONFIG.acceptanceCriteriaText ||
      '',
    programTermsText:
      affiliateConfigStore.programTermsText || DEFAULT_AFFILIATE_CONFIG.programTermsText || '',
    attributionWindowDays: affiliateConfigStore.attributionWindowDays || 30,
    minWithdrawalAmountFcfa: affiliateConfigStore.minWithdrawalAmountFcfa || 2000,
    withdrawalsEnabled: affiliateConfigStore.withdrawalsEnabled !== false,
  };
}

export function getAffiliateDossierForMember(userId: string): AffiliateMemberResponse {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) {
    throw new AffiliationEngineError('Identifiant membre requis.', 400);
  }

  const programSettings = buildSafeMemberProgramSettings();
  let dossier = affiliationsStore.find((item) => item.userId === cleanUserId) || null;
  if (!dossier) {
    return {
      status: 'not_registered',
      dossier: null,
      programSettings,
      announcements: [],
    };
  }

  if (dossier.status === 'active') {
    dossier = ensureActiveAffiliateHasCodesAndGeneralLink(dossier);
  }

  return {
    status: dossier.status,
    dossier,
    programSettings,
    announcements:
      dossier.status === 'active' ? affiliateAnnouncementsStore.slice(0, 12) : [],
  };
}

export function submitAffiliateApplication(
  rawBody: Record<string, unknown>
): AffiliateMemberResponse {
  if (affiliateConfigStore.programEnabled === false) {
    throw new AffiliationEngineError(
      'Le programme SANDRINO AFFILIATION est actuellement désactivé par l’administration.',
      403
    );
  }
  if (affiliateConfigStore.registrationsOpen === false) {
    throw new AffiliationEngineError(
      'Les inscriptions au programme SANDRINO AFFILIATION sont actuellement fermées par l’administration.',
      403
    );
  }

  const forbiddenCredentialKeys = ['password', 'motDePasse', 'pin', 'codePin', 'otp', 'codeOtp'];
  for (const key of forbiddenCredentialKeys) {
    if (
      rawBody &&
      Object.prototype.hasOwnProperty.call(rawBody, key) &&
      String(rawBody[key] ?? '').trim() !== ''
    ) {
      throw new AffiliationEngineError(
        'Aucun mot de passe, code PIN ou code OTP ne doit jamais être transmis pour l’affiliation.',
        400
      );
    }
  }

  const requestedStatus = String(rawBody?.status || '').trim().toLowerCase();
  if (requestedStatus && requestedStatus !== 'pending') {
    throw new AffiliationEngineError(
      'Action non autorisée : seul un administrateur peut activer ou modifier le statut d’un affilié.',
      403
    );
  }

  if (
    rawBody?.adminId ||
    rawBody?.adminEmail ||
    rawBody?.activatedAt ||
    rawBody?.allowResubmission === true ||
    rawBody?.affiliateCodeId ||
    rawBody?.referralCode
  ) {
    throw new AffiliationEngineError(
      'Champs réservés à l’administration interdits dans une demande membre.',
      403
    );
  }

  const payload: AffiliateApplicationPayload = {
    userId: String(rawBody?.userId || '').trim(),
    fullName: String(rawBody?.fullName || '').trim(),
    email: normalizeEmail(String(rawBody?.email || '')),
    phone: normalizePhone(String(rawBody?.phone || '')),
    country: String(rawBody?.country || '').trim(),
    city: String(rawBody?.city || '').trim(),
    payoutMethod: normalizePayoutMethod(String(rawBody?.payoutMethod || '')) as AffiliatePayoutMethod,
    mobileMoneyNumber: normalizePhone(String(rawBody?.mobileMoneyNumber || '')),
    acceptTerms: rawBody?.acceptTerms === true,
  };

  if (!payload.userId) {
    throw new AffiliationEngineError('Compte membre requis pour rejoindre SANDRINO AFFILIATION.', 401);
  }
  if (!payload.fullName || payload.fullName.length < 2) {
    throw new AffiliationEngineError('Veuillez renseigner votre nom et prénom complets.', 400);
  }
  if (!isValidEmail(payload.email)) {
    throw new AffiliationEngineError('Adresse e-mail invalide.', 400);
  }
  if (!isValidPhoneDigits(payload.phone)) {
    throw new AffiliationEngineError(
      'Veuillez renseigner un numéro de téléphone valide (au moins 8 chiffres).',
      400
    );
  }
  if (!payload.country || payload.country.length < 2) {
    throw new AffiliationEngineError('Veuillez indiquer votre pays de résidence.', 400);
  }
  if (!payload.city || payload.city.length < 2) {
    throw new AffiliationEngineError('Veuillez indiquer votre ville de résidence.', 400);
  }
  if (payload.payoutMethod !== 'T-Money' && payload.payoutMethod !== 'Moov Money') {
    throw new AffiliationEngineError(
      'Moyen de réception des commissions invalide (T-Money ou Moov Money requis).',
      400
    );
  }
  if (!isValidPhoneDigits(payload.mobileMoneyNumber)) {
    throw new AffiliationEngineError(
      'Veuillez renseigner un numéro Mobile Money valide pour vos futurs retraits.',
      400
    );
  }
  if (!payload.acceptTerms) {
    throw new AffiliationEngineError(
      'Vous devez accepter les conditions du programme SANDRINO AFFILIATION.',
      400
    );
  }

  const existingIdx = affiliationsStore.findIndex((item) => item.userId === payload.userId);
  const existing = existingIdx >= 0 ? affiliationsStore[existingIdx] : null;

  if (existing) {
    if (existing.status === 'pending') {
      throw new AffiliationEngineError(
        'Votre demande d’affiliation est déjà en cours d’examen par notre équipe.',
        400
      );
    }
    if (existing.status === 'active') {
      throw new AffiliationEngineError(
        'Votre compte affilié SANDRINO est déjà actif.',
        400
      );
    }
    if (existing.status === 'suspended') {
      throw new AffiliationEngineError(
        'Votre compte affilié est actuellement suspendu. Veuillez contacter l’assistance.',
        403
      );
    }
    if (existing.status === 'rejected' && !existing.allowResubmission) {
      throw new AffiliationEngineError(
        'Votre précédente demande a été refusée. Une nouvelle soumission nécessite l’autorisation de l’administration.',
        403
      );
    }
  }

  const nowIso = new Date().toISOString();
  const dossierId =
    existing?.id || `aff-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const previousStatus: AffiliateStatus = existing ? existing.status : 'not_registered';
  const historyEntry: AffiliateStatusHistoryEntry = {
    id: `affhist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    affiliateId: dossierId,
    userId: payload.userId,
    previousStatus,
    newStatus: 'pending',
    note: existing
      ? 'Nouvelle soumission autorisée du dossier d’affiliation.'
      : 'Soumission initiale de la demande d’affiliation.',
    actorRole: 'member',
    actorId: payload.userId,
    actorEmail: payload.email,
    createdAt: nowIso,
  };

  const nextDossier: AffiliateDossier = {
    id: dossierId,
    userId: payload.userId,
    fullName: payload.fullName,
    email: payload.email,
    phone: payload.phone,
    country: payload.country,
    city: payload.city,
    payoutMethod: payload.payoutMethod,
    mobileMoneyNumber: payload.mobileMoneyNumber,
    acceptedTerms: true,
    acceptedTermsAt: nowIso,
    status: 'pending',
    allowResubmission: false,
    appliedAt: nowIso,
    activatedAt: existing?.activatedAt,
    affiliateCodeId: existing?.affiliateCodeId,
    referralCode: existing?.referralCode,
    rejectionReason: undefined,
    suspensionReason: undefined,
    adminNote: undefined,
    adminId: undefined,
    adminEmail: undefined,
    statusHistory: [historyEntry, ...(existing?.statusHistory || [])],
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  if (existingIdx >= 0) {
    affiliationsStore[existingIdx] = nextDossier;
  } else {
    affiliationsStore = [nextDossier, ...affiliationsStore];
  }
  writeJsonStore(AFFILIATIONS_FILE, affiliationsStore);

  upsertMemberRegistry({
    userId: payload.userId,
    fullName: payload.fullName,
    email: payload.email,
    phone: payload.phone,
    isRegistration: false,
  });

  addAdminNotification({
    type: 'affiliate_application',
    title: `Nouvelle demande SANDRINO AFFILIATION (${nextDossier.fullName})`,
    message: `${nextDossier.fullName} (${nextDossier.email}) · ${nextDossier.city}, ${nextDossier.country} · Retrait prévu via ${nextDossier.payoutMethod} (${nextDossier.mobileMoneyNumber}).`,
    targetUserId: nextDossier.userId,
    targetUserName: nextDossier.fullName,
    targetUserEmail: nextDossier.email,
    referenceId: nextDossier.id,
    dedupeKey: `admin:affiliate-apply:${nextDossier.id}:${nowIso}`,
  });

  addServerMemberNotification({
    userId: nextDossier.userId,
    type: 'affiliate_applied',
    category: 'affiliation',
    title: 'Demande SANDRINO AFFILIATION reçue',
    message:
      'Ta demande d’affiliation a bien été reçue. Elle sera examinée par notre équipe.',
    dedupeKey: `member:affiliate-apply:${nextDossier.id}:${nowIso}`,
  });

  return {
    status: nextDossier.status,
    dossier: nextDossier,
  };
}

export function listAffiliateDossiersForAdmin(
  adminEmail: string,
  filters?: { search?: string; status?: string }
): AdminAffiliateOverview {
  if (!isAuthorizedAdminEmail(adminEmail)) {
    throw new AffiliationEngineError('Accès administrateur requis.', 403);
  }

  // Idempotent backfill for active dossiers missing Part 3 identifiers
  for (let i = 0; i < affiliationsStore.length; i++) {
    if (
      affiliationsStore[i].status === 'active' &&
      (!affiliationsStore[i].affiliateCodeId || !affiliationsStore[i].referralCode)
    ) {
      affiliationsStore[i] = ensureActiveAffiliateHasCodesAndGeneralLink(affiliationsStore[i]);
    }
  }

  const counts = {
    total: affiliationsStore.length,
    pending: affiliationsStore.filter((d) => d.status === 'pending').length,
    active: affiliationsStore.filter((d) => d.status === 'active').length,
    rejected: affiliationsStore.filter((d) => d.status === 'rejected').length,
    suspended: affiliationsStore.filter((d) => d.status === 'suspended').length,
  };

  const q = String(filters?.search || '').trim().toLowerCase();
  const statusFilter = String(filters?.status || 'all').trim().toLowerCase();

  const statusPriority: Record<AffiliateDossier['status'], number> = {
    pending: 0,
    active: 1,
    suspended: 2,
    rejected: 3,
  };

  const dossiers = affiliationsStore
    .filter((d) => {
      if (statusFilter && statusFilter !== 'all' && d.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        d.fullName.toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q) ||
        d.phone.toLowerCase().includes(q) ||
        d.userId.toLowerCase().includes(q) ||
        d.id.toLowerCase().includes(q) ||
        d.city.toLowerCase().includes(q) ||
        d.country.toLowerCase().includes(q) ||
        d.mobileMoneyNumber.toLowerCase().includes(q) ||
        String(d.affiliateCodeId || '').toLowerCase().includes(q) ||
        String(d.referralCode || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const pDiff = statusPriority[a.status] - statusPriority[b.status];
      if (pDiff !== 0) return pDiff;
      return b.updatedAt.localeCompare(a.updatedAt);
    });

  return { counts, dossiers };
}

export function reviewAffiliateDossierByAdmin(params: {
  dossierId: string;
  action: AdminAffiliateActionType;
  adminId?: string;
  adminEmail: string;
  reason?: string;
  adminNote?: string;
  allowResubmission?: boolean;
}): AffiliateDossier {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError(
      'Action interdite : seul un administrateur autorisé peut modifier le statut d’un affilié.',
      403
    );
  }

  const cleanId = String(params.dossierId || '').trim();
  const idx = affiliationsStore.findIndex(
    (item) => item.id === cleanId || item.userId === cleanId
  );
  if (idx === -1) {
    throw new AffiliationEngineError('Dossier affilié introuvable.', 404);
  }

  const existing = affiliationsStore[idx];
  const previousStatus = existing.status;
  const reason = String(params.reason || '').trim();
  const adminNote = String(params.adminNote || '').trim() || undefined;
  const nowIso = new Date().toISOString();
  const cleanAdminEmail = normalizeEmail(params.adminEmail);
  const cleanAdminId = String(params.adminId || cleanAdminEmail).trim();

  let nextStatus: AffiliateDossier['status'] = existing.status;
  let nextActivatedAt = existing.activatedAt;
  let nextRejectionReason = existing.rejectionReason;
  let nextSuspensionReason = existing.suspensionReason;
  let nextAllowResubmission = existing.allowResubmission;
  let nextAffiliateCodeId = existing.affiliateCodeId;
  let nextReferralCode = existing.referralCode;
  let actionLabel = '';
  let notifType:
    | 'affiliate_approved'
    | 'affiliate_rejected'
    | 'affiliate_suspended'
    | 'affiliate_reactivated' = 'affiliate_approved';
  let notifTitle = '';
  let notifMessage = '';

  if (params.action === 'approve') {
    if (existing.status === 'active') {
      throw new AffiliationEngineError('Ce compte affilié est déjà actif.', 400);
    }
    if (existing.status === 'suspended') {
      throw new AffiliationEngineError(
        'Ce compte est suspendu : utilisez l’action « Réactiver ».',
        400
      );
    }
    const generated = generateUniqueAffiliateIdentifiers(existing);
    nextAffiliateCodeId = generated.affiliateCodeId;
    nextReferralCode = generated.referralCode;
    nextStatus = 'active';
    nextActivatedAt = nowIso;
    nextRejectionReason = undefined;
    nextSuspensionReason = undefined;
    nextAllowResubmission = false;
    actionLabel = 'Demande d’affiliation acceptée et compte affilié activé';
    notifType = 'affiliate_approved';
    notifTitle = 'Compte affilié SANDRINO activé';
    notifMessage = `Félicitations ! Ton compte affilié SANDRINO est maintenant actif (Identifiant : ${nextAffiliateCodeId} · Code personnel : ${nextReferralCode}). Tu peux dès maintenant générer et partager tes liens depuis ton espace « Mes liens d’affiliation ».`;
  } else if (params.action === 'reject') {
    if (existing.status !== 'pending') {
      throw new AffiliationEngineError(
        'Seule une demande en attente peut être refusée.',
        400
      );
    }
    if (reason.length < 3) {
      throw new AffiliationEngineError(
        'Un motif précis est obligatoire pour refuser une demande d’affiliation.',
        400
      );
    }
    nextStatus = 'rejected';
    nextRejectionReason = reason;
    nextSuspensionReason = undefined;
    nextAllowResubmission = Boolean(params.allowResubmission);
    actionLabel = 'Demande d’affiliation refusée';
    notifType = 'affiliate_rejected';
    notifTitle = 'Demande SANDRINO AFFILIATION refusée';
    notifMessage = `Votre demande d’affiliation n’a pas été retenue. Motif : ${reason}.${
      nextAllowResubmission
        ? ' Vous êtes autorisé à corriger vos informations et soumettre une nouvelle demande.'
        : ''
    }`;
  } else if (params.action === 'suspend') {
    if (existing.status !== 'active') {
      throw new AffiliationEngineError(
        'Seul un compte affilié actif peut être suspendu.',
        400
      );
    }
    if (reason.length < 3) {
      throw new AffiliationEngineError(
        'Un motif précis est obligatoire pour suspendre un compte affilié.',
        400
      );
    }
    nextStatus = 'suspended';
    nextSuspensionReason = reason;
    nextAllowResubmission = false;
    actionLabel = 'Compte affilié suspendu';
    notifType = 'affiliate_suspended';
    notifTitle = 'Compte affilié SANDRINO suspendu';
    notifMessage = `Votre compte affilié SANDRINO a été temporairement suspendu. Motif : ${reason}. Vos liens d’affiliation sont temporairement désactivés.`;
  } else if (params.action === 'reactivate') {
    if (existing.status !== 'suspended') {
      throw new AffiliationEngineError(
        'Seul un compte affilié suspendu peut être réactivé.',
        400
      );
    }
    const generated = generateUniqueAffiliateIdentifiers(existing);
    nextAffiliateCodeId = generated.affiliateCodeId;
    nextReferralCode = generated.referralCode;
    nextStatus = 'active';
    nextActivatedAt = existing.activatedAt || nowIso;
    nextSuspensionReason = undefined;
    nextRejectionReason = undefined;
    actionLabel = 'Compte affilié réactivé';
    notifType = 'affiliate_reactivated';
    notifTitle = 'Compte affilié SANDRINO réactivé';
    notifMessage = `Bonne nouvelle ! Votre compte affilié SANDRINO a été réactivé (Code : ${nextReferralCode}).`;
  } else {
    throw new AffiliationEngineError('Action administrative invalide.', 400);
  }

  const historyEntry: AffiliateStatusHistoryEntry = {
    id: `affhist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    affiliateId: existing.id,
    userId: existing.userId,
    previousStatus,
    newStatus: nextStatus,
    reason: reason || undefined,
    note: adminNote,
    actorRole: 'admin',
    actorId: cleanAdminId,
    actorEmail: cleanAdminEmail,
    createdAt: nowIso,
  };

  const updated: AffiliateDossier = {
    ...existing,
    status: nextStatus,
    allowResubmission: nextAllowResubmission,
    activatedAt: nextActivatedAt,
    affiliateCodeId: nextAffiliateCodeId,
    referralCode: nextReferralCode,
    rejectionReason: nextRejectionReason,
    suspensionReason: nextSuspensionReason,
    adminNote: adminNote ?? existing.adminNote,
    adminId: cleanAdminId,
    adminEmail: cleanAdminEmail,
    statusHistory: [historyEntry, ...(existing.statusHistory || [])],
    updatedAt: nowIso,
  };

  affiliationsStore[idx] = updated;
  writeJsonStore(AFFILIATIONS_FILE, affiliationsStore);

  if (updated.status === 'active') {
    ensureActiveAffiliateHasCodesAndGeneralLink(updated);
  }

  addServerMemberNotification({
    userId: updated.userId,
    type: notifType,
    category: 'affiliation',
    title: notifTitle,
    message: notifMessage,
    dedupeKey: `member:affiliate-review:${updated.id}:${params.action}:${nowIso}`,
  });

  recordAdminDocsAction({
    adminEmail: cleanAdminEmail,
    category: 'member',
    action: `${actionLabel} (${updated.fullName})`,
    targetId: updated.id,
    targetLabel: `${updated.fullName} · ${updated.email}`,
    reason: reason || undefined,
    details: `Statut: ${previousStatus} -> ${nextStatus} · Code: ${
      updated.referralCode || 'N/A'
    } · Retrait: ${updated.payoutMethod}`,
  });

  appendAffiliateAdminAuditLog({
    category: 'affiliate',
    actionType: `dossier_${params.action}`,
    actionLabel,
    targetType: 'affiliate',
    targetId: updated.id,
    targetLabel: `${updated.fullName} (${updated.referralCode || updated.email})`,
    previousValue: previousStatus,
    newValue: `${nextStatus}${updated.referralCode ? ` · Code ${updated.referralCode}` : ''}`,
    reason: reason || adminNote,
    adminId: cleanAdminId,
    adminEmail: cleanAdminEmail,
    createdAt: nowIso,
  });

  return updated;
}

// ==========================================
// PARTIE 3 : LIENS PERSONNELS, CLICS & PRÉPARATION ATTRIBUTION
// ==========================================

export function getAffiliateLinksForMember(userId: string): MemberAffiliateLinksPayload {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) {
    throw new AffiliationEngineError('Connexion requise.', 401);
  }

  let dossier = affiliationsStore.find((item) => item.userId === cleanUserId) || null;
  if (!dossier) {
    return {
      status: 'not_registered',
      dossier: null,
      attributionWindowDays: affiliateConfigStore.attributionWindowDays,
      generalLink: null,
      productLinks: [],
      eligibleCatalog: [],
    };
  }

  if (dossier.status !== 'active') {
    return {
      status: dossier.status,
      dossier,
      affiliateCodeId: dossier.affiliateCodeId,
      referralCode: dossier.referralCode,
      attributionWindowDays: affiliateConfigStore.attributionWindowDays,
      generalLink: null,
      productLinks: [],
      eligibleCatalog: [],
    };
  }

  dossier = ensureActiveAffiliateHasCodesAndGeneralLink(dossier);
  const snapshot = catalogProvider();

  let linksDirty = false;
  const memberLinks = affiliateLinksStore
    .filter((l) => l.userId === cleanUserId)
    .map((l) => {
      const availability = computeProductAvailability(l, snapshot);
      if (l.productAvailable !== availability) {
        linksDirty = true;
        return { ...l, productAvailable: availability };
      }
      return l;
    });

  if (linksDirty) {
    affiliateLinksStore = affiliateLinksStore.map((orig) => {
      const updated = memberLinks.find((m) => m.id === orig.id);
      return updated || orig;
    });
    writeJsonStore(AFFILIATE_LINKS_FILE, affiliateLinksStore);
  }

  const generalLink = memberLinks.find((l) => l.targetType === 'general') || null;
  const productLinks = memberLinks
    .filter((l) => l.targetType !== 'general')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    status: dossier.status,
    dossier,
    affiliateCodeId: dossier.affiliateCodeId,
    referralCode: dossier.referralCode,
    attributionWindowDays: affiliateConfigStore.attributionWindowDays,
    generalLink,
    productLinks,
    eligibleCatalog: buildEligibleCatalog(cleanUserId, snapshot),
  };
}

export function generateAffiliateLinkForMember(params: {
  userId: string;
  targetType: AffiliateLinkTargetType;
  targetId: string;
}): AffiliateLinkRecord {
  const cleanUserId = String(params.userId || '').trim();
  const cleanTargetId = String(params.targetId || '').trim();
  const targetType = params.targetType;

  if (!cleanUserId) {
    throw new AffiliationEngineError('Connexion requise.', 401);
  }
  if (affiliateConfigStore.programEnabled === false) {
    throw new AffiliationEngineError(
      'Le programme SANDRINO AFFILIATION est actuellement suspendu par l’administration.',
      403
    );
  }
  if (!['general', 'product', 'service', 'subscription'].includes(targetType)) {
    throw new AffiliationEngineError('Type de ressource invalide.', 400);
  }
  if (!cleanTargetId) {
    throw new AffiliationEngineError('Identifiant de produit ou service requis.', 400);
  }

  let dossier = affiliationsStore.find((item) => item.userId === cleanUserId) || null;
  if (!dossier) {
    throw new AffiliationEngineError(
      'Vous devez rejoindre SANDRINO AFFILIATION et être activé par un administrateur pour générer un lien.',
      403
    );
  }
  if (dossier.status !== 'active') {
    const reasonMsg =
      dossier.status === 'suspended'
        ? 'Votre compte affilié est suspendu : la génération de liens est bloquée.'
        : dossier.status === 'pending'
          ? 'Votre demande est encore en attente de validation administrative.'
          : 'Seuls les affiliés actifs peuvent générer des liens de recommandation.';
    throw new AffiliationEngineError(reasonMsg, 403);
  }

  dossier = ensureActiveAffiliateHasCodesAndGeneralLink(dossier);

  const existing = affiliateLinksStore.find(
    (l) =>
      l.userId === cleanUserId &&
      l.targetType === targetType &&
      l.targetId === cleanTargetId
  );
  if (existing) {
    return existing;
  }

  const snapshot = catalogProvider();
  let targetName = '';
  let targetCategory = '';
  let targetPath = '/';

  if (targetType === 'general') {
    targetName = 'Lien général SANDRINO';
    targetCategory = 'Accueil & Catalogue';
    targetPath = '/';
  } else if (targetType === 'product') {
    const prod = snapshot.products.find((p) => p.id === cleanTargetId);
    if (!prod) {
      throw new AffiliationEngineError(
        'Produit introuvable ou non éligible à la promotion.',
        404
      );
    }
    const rule = resolveOfferCommissionRule('product', prod.id, Number(prod.price) || 0);
    if (!rule.eligible) {
      throw new AffiliationEngineError(
        'Ce produit est actuellement exclu du programme d’affiliation par l’administration.',
        403
      );
    }
    targetName = prod.name;
    targetCategory = prod.category || 'Produit numérique';
    targetPath = `/shop/${encodeURIComponent(prod.id)}`;
  } else if (targetType === 'service') {
    const serv = snapshot.services.find((s) => s.id === cleanTargetId);
    if (!serv) {
      throw new AffiliationEngineError(
        'Service introuvable ou non éligible à la promotion.',
        404
      );
    }
    const rule = resolveOfferCommissionRule('service', serv.id, Number(serv.price) || 0);
    if (!rule.eligible) {
      throw new AffiliationEngineError(
        'Ce service est actuellement exclu du programme d’affiliation par l’administration.',
        403
      );
    }
    targetName = serv.title;
    targetCategory = serv.category || 'Service';
    targetPath = `/services/${encodeURIComponent(serv.id)}`;
  } else if (targetType === 'subscription') {
    const plan = snapshot.plans.find(
      (pl) => pl.id === cleanTargetId && pl.isActive && pl.price > 0
    );
    if (!plan) {
      throw new AffiliationEngineError(
        'Abonnement introuvable ou non éligible à la promotion.',
        404
      );
    }
    const rule = resolveOfferCommissionRule('subscription', plan.id, Number(plan.price) || 0);
    if (!rule.eligible) {
      throw new AffiliationEngineError(
        'Cet abonnement est actuellement exclu du programme d’affiliation par l’administration.',
        403
      );
    }
    targetName = `Abonnement ${plan.name}`;
    targetCategory = 'Abonnement SANDRINO DOCS';
    targetPath = `/checkout?type=subscription&id=${encodeURIComponent(plan.id)}`;
  }

  const nowIso = new Date().toISOString();
  const created: AffiliateLinkRecord = {
    id: `afflink-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    affiliateId: dossier.id,
    userId: dossier.userId,
    affiliateCodeId: dossier.affiliateCodeId || '',
    referralCode: dossier.referralCode || '',
    targetType,
    targetId: cleanTargetId,
    targetName,
    targetCategory,
    targetPath,
    productAvailable: 'available',
    isActive: true,
    suspiciousFlag: false,
    clicksCount: 0,
    validClicksCount: 0,
    blockedClicksCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  affiliateLinksStore = [created, ...affiliateLinksStore];
  writeJsonStore(AFFILIATE_LINKS_FILE, affiliateLinksStore);
  return created;
}

function buildTechnicalHash(ip?: string, userAgent?: string): string {
  const raw = `${String(ip || 'unknown').trim()}|${String(userAgent || 'unknown').trim()}`;
  return crypto.createHmac('sha256', CLICK_HASH_SECRET).update(raw).digest('hex').slice(0, 24);
}

function resolveMatchedLinkForVisit(
  dossier: AffiliateDossier,
  pathname?: string,
  targetTypeHint?: string,
  targetIdHint?: string
): AffiliateLinkRecord | null {
  const userLinks = affiliateLinksStore.filter((l) => l.userId === dossier.userId);
  const snapshot = catalogProvider();

  if (targetTypeHint && targetIdHint) {
    const direct = userLinks.find(
      (l) => l.targetType === targetTypeHint && l.targetId === targetIdHint
    );
    if (direct) return direct;
  }

  const cleanPath = String(pathname || '/').trim();
  if (cleanPath.startsWith('/shop/') || cleanPath.startsWith('/produit/')) {
    const rawSegment = decodeURIComponent(
      cleanPath.replace(/^\/(shop|produit)\//, '').split('/')[0] || ''
    );
    const matchedProd = snapshot.products.find(
      (p) => p.id === rawSegment || slugifyText(p.name) === slugifyText(rawSegment)
    );
    const lookupId = matchedProd?.id || rawSegment;
    const prodLink = userLinks.find(
      (l) => l.targetType === 'product' && l.targetId === lookupId
    );
    if (prodLink) return prodLink;
  }

  if (cleanPath.startsWith('/services/')) {
    const rawSegment = decodeURIComponent(
      cleanPath.replace(/^\/services\//, '').split('/')[0] || ''
    );
    const servLink = userLinks.find(
      (l) => l.targetType === 'service' && l.targetId === rawSegment
    );
    if (servLink) return servLink;
  }

  if (targetTypeHint === 'subscription' && targetIdHint) {
    const subLink = userLinks.find(
      (l) => l.targetType === 'subscription' && l.targetId === targetIdHint
    );
    if (subLink) return subLink;
  }

  return userLinks.find((l) => l.targetType === 'general') || null;
}

export function trackAffiliateClick(params: {
  code: string;
  pathname?: string;
  targetType?: string;
  targetId?: string;
  visitorToken?: string;
  viewerUserId?: string;
  ip?: string;
  userAgent?: string;
  dnt?: string;
}): {
  ok: true;
  matchedAffiliate: boolean;
  valid: boolean;
  dntRespected?: boolean;
  reason?: string;
  linkId?: string;
  referralCode?: string;
  attributionWindowDays?: number;
} {
  if (String(params.dnt || '').trim() === '1') {
    return {
      ok: true,
      matchedAffiliate: false,
      valid: false,
      dntRespected: true,
      reason: 'DO_NOT_TRACK',
    };
  }

  if (affiliateConfigStore.programEnabled === false) {
    return {
      ok: true,
      matchedAffiliate: false,
      valid: false,
      reason: 'PROGRAM_DISABLED',
    };
  }

  const cleanCode = String(params.code || '').trim().toUpperCase();
  if (!cleanCode) {
    return { ok: true, matchedAffiliate: false, valid: false };
  }

  let dossier =
    affiliationsStore.find(
      (d) =>
        String(d.referralCode || '').trim().toUpperCase() === cleanCode ||
        String(d.affiliateCodeId || '').trim().toUpperCase() === cleanCode
    ) || null;

  if (!dossier) {
    return { ok: true, matchedAffiliate: false, valid: false };
  }

  if (dossier.status === 'active') {
    dossier = ensureActiveAffiliateHasCodesAndGeneralLink(dossier);
  }

  const link = resolveMatchedLinkForVisit(
    dossier,
    params.pathname,
    params.targetType,
    params.targetId
  );

  const linkId = link?.id || `unlinked-${dossier.id}`;
  const targetType: AffiliateLinkTargetType = link?.targetType || 'general';
  const targetId = link?.targetId || 'home';
  const targetName = link?.targetName || 'Lien général SANDRINO';

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const technicalHash = buildTechnicalHash(params.ip, params.userAgent);
  const cleanVisitorToken = params.visitorToken
    ? String(params.visitorToken).slice(0, 64)
    : undefined;
  const uaSummary = params.userAgent ? String(params.userAgent).slice(0, 120) : undefined;

  let isValidAttribution = true;
  let preserveForCheckout = true;
  let isSuspicious = false;
  let suspiciousReason: string | undefined;
  let returnReason: string | undefined;

  if (dossier.status !== 'active') {
    isValidAttribution = false;
    preserveForCheckout = false;
    isSuspicious = dossier.status === 'suspended';
    suspiciousReason =
      dossier.status === 'suspended'
        ? 'Tentative d’utilisation d’un lien affilié suspendu'
        : 'Compte affilié non actif';
    returnReason = dossier.status === 'suspended' ? 'AFFILIATE_SUSPENDED' : 'AFFILIATE_INACTIVE';
  } else if (link && !link.isActive) {
    isValidAttribution = false;
    preserveForCheckout = false;
    suspiciousReason = 'Lien désactivé par l’administration';
    returnReason = 'LINK_DISABLED';
  } else if (
    params.viewerUserId &&
    String(params.viewerUserId).trim() === dossier.userId
  ) {
    isValidAttribution = false;
    preserveForCheckout = false;
    isSuspicious = true;
    suspiciousReason = 'Auto-clic détecté (propriétaire du lien)';
    returnReason = 'SELF_CLICK_BLOCKED';
  } else {
    const tenMinAgo = nowMs - 10 * 60_000;
    const recentBurstCount = affiliateClicksStore.filter(
      (c) =>
        c.affiliateId === dossier!.id &&
        c.technicalHash === technicalHash &&
        Date.parse(c.createdAt) >= tenMinAgo
    ).length;

    if (recentBurstCount >= 6) {
      isValidAttribution = false;
      preserveForCheckout = false;
      isSuspicious = true;
      suspiciousReason = 'Rafale anormale de clics répétitifs détectée';
      returnReason = 'SPAM_BURST_BLOCKED';
    } else {
      const sixtyMinAgo = nowMs - 60 * 60_000;
      const duplicateHit = affiliateClicksStore.some(
        (c) =>
          c.linkId === linkId &&
          Date.parse(c.createdAt) >= sixtyMinAgo &&
          (c.technicalHash === technicalHash ||
            (cleanVisitorToken && c.visitorToken === cleanVisitorToken))
      );
      if (duplicateHit) {
        isValidAttribution = false;
        preserveForCheckout = true;
        suspiciousReason = 'Clic répété (dédupliqué dans la fenêtre de 60 min)';
      }
    }
  }

  const clickRecord: AffiliateClickRecord = {
    id: `affclk-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    linkId,
    affiliateId: dossier.id,
    affiliateUserId: dossier.userId,
    affiliateCodeId: dossier.affiliateCodeId || '',
    referralCode: dossier.referralCode || cleanCode,
    targetType,
    targetId,
    targetName,
    technicalHash,
    visitorToken: cleanVisitorToken,
    userAgentSummary: uaSummary,
    isValidAttribution,
    isSuspicious,
    suspiciousReason,
    createdAt: nowIso,
  };

  affiliateClicksStore = [clickRecord, ...affiliateClicksStore].slice(0, 5000);
  writeJsonStore(AFFILIATE_CLICKS_FILE, affiliateClicksStore);

  if (link) {
    const linkIdx = affiliateLinksStore.findIndex((l) => l.id === link.id);
    if (linkIdx >= 0) {
      const currentLink = affiliateLinksStore[linkIdx];
      const nextClicks = currentLink.clicksCount + 1;
      const nextValid = currentLink.validClicksCount + (isValidAttribution ? 1 : 0);
      const nextBlocked = currentLink.blockedClicksCount + (!isValidAttribution ? 1 : 0);
      affiliateLinksStore[linkIdx] = {
        ...currentLink,
        clicksCount: nextClicks,
        validClicksCount: nextValid,
        blockedClicksCount: nextBlocked,
        suspiciousFlag:
          currentLink.suspiciousFlag || (isSuspicious && returnReason === 'SPAM_BURST_BLOCKED'),
        suspiciousReason:
          currentLink.suspiciousFlag || (isSuspicious && returnReason === 'SPAM_BURST_BLOCKED')
            ? suspiciousReason || currentLink.suspiciousReason
            : currentLink.suspiciousReason,
        updatedAt: nowIso,
      };
      writeJsonStore(AFFILIATE_LINKS_FILE, affiliateLinksStore);
    }
  }

  return {
    ok: true,
    matchedAffiliate: true,
    valid: preserveForCheckout,
    reason: returnReason,
    linkId: link?.id,
    referralCode: dossier.referralCode || cleanCode,
    attributionWindowDays: affiliateConfigStore.attributionWindowDays,
  };
}

function resolveServerCatalogOrderItems(
  rawItems: unknown,
  snapshot: AffiliationCatalogSnapshot
): AffiliateAttributedOrderItem[] {
  if (!Array.isArray(rawItems)) return [];
  const resolved: AffiliateAttributedOrderItem[] = [];
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    const itemType = String((raw as any).type || '').trim();
    const itemId = String((raw as any).id || '').trim();
    const quantity = Math.max(1, Math.min(50, Math.floor(Number((raw as any).quantity) || 1)));
    if (!itemId) continue;

    if (itemType === 'product') {
      const prod = snapshot.products.find((p) => p.id === itemId);
      if (prod && prod.price > 0) {
        resolved.push({
          id: prod.id,
          title: prod.name,
          type: 'product',
          price: Number(prod.price) || 0,
          quantity,
        });
      }
    } else if (itemType === 'service') {
      const serv = snapshot.services.find((s) => s.id === itemId);
      if (serv && serv.price > 0) {
        resolved.push({
          id: serv.id,
          title: serv.title,
          type: 'service',
          price: Number(serv.price) || 0,
          quantity,
        });
      }
    } else if (itemType === 'subscription') {
      const plan = snapshot.plans.find((pl) => pl.id === itemId && pl.isActive && pl.price > 0);
      if (plan) {
        resolved.push({
          id: plan.id,
          title: `Abonnement ${plan.name}`,
          type: 'subscription',
          price: Number(plan.price) || 0,
          quantity,
        });
      }
    }
  }
  return resolved;
}

export function attributeOrderToAffiliate(params: {
  orderId: string;
  orderNumber: string;
  buyerUserId: string;
  buyerEmail?: string;
  buyerPhone?: string;
  affiliateCode: string;
  linkId?: string;
  visitorToken?: string;
  attributedAtHint?: string;
  initialPaymentStatus?: 'pending_payment' | 'payment_declared';
  paymentMethod?: string;
  transactionRef?: string;
  items?: Array<{ id?: string; title?: string; type?: string; price?: number; quantity?: number }>;
  totalAmount?: number;
}): AffiliateOrderAttributionRecord {
  const cleanOrderId = String(params.orderId || '').trim();
  const cleanOrderNumber = String(params.orderNumber || '').trim();
  const cleanBuyerId = String(params.buyerUserId || '').trim();
  const cleanBuyerEmail = normalizeEmail(params.buyerEmail || '');
  const cleanBuyerPhone = normalizeComparablePhone(params.buyerPhone);
  const cleanVisitorToken = params.visitorToken
    ? String(params.visitorToken).trim().slice(0, 64)
    : undefined;
  let cleanCode = String(params.affiliateCode || '').trim().toUpperCase();

  if (!cleanOrderId || !cleanOrderNumber || !cleanBuyerId) {
    throw new AffiliationEngineError(
      'Informations insuffisantes pour préparer l’attribution de commande.',
      400
    );
  }
  if (affiliateConfigStore.programEnabled === false) {
    throw new AffiliationEngineError(
      'Le programme SANDRINO AFFILIATION est actuellement désactivé par l’administration.',
      403
    );
  }

  const nowMs = Date.now();
  const windowDays = affiliateConfigStore.attributionWindowDays || 30;

  // Vérification serveur du dernier clic valide via visitorToken si présent
  let resolvedClickRecord: AffiliateClickRecord | null = null;
  if (cleanVisitorToken) {
    const tokenClicks = affiliateClicksStore
      .filter((c) => c.visitorToken === cleanVisitorToken)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const eligibleTokenClicks = tokenClicks.filter(
      (c) =>
        !c.isSuspicious &&
        (c.isValidAttribution || String(c.suspiciousReason || '').includes('dédupliqué'))
    );

    if (eligibleTokenClicks.length > 0) {
      resolvedClickRecord = eligibleTokenClicks[0];
      const clickAgeMs = nowMs - Date.parse(resolvedClickRecord.createdAt);
      if (Number.isFinite(clickAgeMs) && clickAgeMs > windowDays * 86_400_000) {
        throw new AffiliationEngineError(
          `La fenêtre d’attribution de ${windowDays} jours pour ce lien a expiré.`,
          400
        );
      }
      if (resolvedClickRecord.referralCode) {
        cleanCode = resolvedClickRecord.referralCode.trim().toUpperCase();
      }
    } else if (tokenClicks.length > 0) {
      throw new AffiliationEngineError(
        'Le dernier lien d’affiliation visité est invalide, désactivé ou bloqué.',
        403
      );
    }
  }

  if (!cleanCode) {
    throw new AffiliationEngineError('Code affilié manquant pour cette attribution.', 400);
  }

  const dossier =
    affiliationsStore.find(
      (d) =>
        String(d.referralCode || '').trim().toUpperCase() === cleanCode ||
        String(d.affiliateCodeId || '').trim().toUpperCase() === cleanCode
    ) || null;

  if (!dossier) {
    throw new AffiliationEngineError('Code affilié introuvable.', 404);
  }
  if (dossier.status !== 'active') {
    throw new AffiliationEngineError(
      'Ce compte affilié n’est pas actif et ne peut recevoir aucune attribution.',
      403
    );
  }

  // Protection anti-auto-parrainage (identifiant, e-mail et numéros de téléphone)
  const dossierEmail = normalizeEmail(dossier.email);
  const dossierPhone = normalizeComparablePhone(dossier.phone);
  const dossierMomo = normalizeComparablePhone(dossier.mobileMoneyNumber);
  const isSelfReferral =
    dossier.userId === cleanBuyerId ||
    (cleanBuyerEmail && dossierEmail && cleanBuyerEmail === dossierEmail) ||
    (cleanBuyerPhone &&
      ((dossierPhone && cleanBuyerPhone === dossierPhone) ||
        (dossierMomo && cleanBuyerPhone === dossierMomo)));

  if (isSelfReferral) {
    throw new AffiliationEngineError(
      'Auto-achat interdit : un affilié ne peut pas attribuer sa propre commande à son lien.',
      403
    );
  }

  // Attribution unique et définitive par commande (idempotente si même affilié)
  const existingAttr = affiliateAttributionsStore.find(
    (a) => a.orderNumber === cleanOrderNumber || a.orderId === cleanOrderId
  );
  if (existingAttr) {
    if (existingAttr.affiliateUserId === dossier.userId) {
      return existingAttr;
    }
    throw new AffiliationEngineError(
      'Cette commande possède déjà une attribution affiliée définitive.',
      409
    );
  }

  const parsedHint = resolvedClickRecord
    ? Date.parse(resolvedClickRecord.createdAt)
    : params.attributedAtHint
      ? Date.parse(params.attributedAtHint)
      : nowMs;
  const attributedMs = Number.isFinite(parsedHint) ? parsedHint : nowMs;

  if (attributedMs > nowMs + 5 * 60_000) {
    throw new AffiliationEngineError('Horodatage d’attribution invalide.', 400);
  }
  if (nowMs - attributedMs > windowDays * 86_400_000) {
    throw new AffiliationEngineError(
      `La fenêtre d’attribution de ${windowDays} jours pour ce lien a expiré.`,
      400
    );
  }

  const targetLinkId = resolvedClickRecord?.linkId || params.linkId;
  let matchedLink =
    (targetLinkId
      ? affiliateLinksStore.find(
          (l) => l.id === targetLinkId && l.userId === dossier.userId
        )
      : null) ||
    affiliateLinksStore.find(
      (l) => l.userId === dossier.userId && l.targetType === 'general'
    ) ||
    null;

  if (matchedLink && !matchedLink.isActive) {
    throw new AffiliationEngineError(
      'Ce lien d’affiliation a été désactivé par l’administration.',
      403
    );
  }

  const ensured = ensureActiveAffiliateHasCodesAndGeneralLink(dossier);
  if (!matchedLink) {
    matchedLink =
      affiliateLinksStore.find(
        (l) => l.userId === ensured.userId && l.targetType === 'general'
      ) || null;
  }

  const snapshot = catalogProvider();
  const resolvedItems = resolveServerCatalogOrderItems(params.items, snapshot);
  const catalogTotal = resolvedItems.reduce((sum, it) => sum + it.price * it.quantity, 0);
  const declaredTotal = Math.max(0, Math.round(Number(params.totalAmount) || 0));
  const authoritativeTotal =
    catalogTotal > 0
      ? declaredTotal > 0 && declaredTotal < catalogTotal
        ? declaredTotal
        : catalogTotal
      : declaredTotal;
  const discountRatio =
    catalogTotal > 0 && authoritativeTotal < catalogTotal ? authoritativeTotal / catalogTotal : 1;

  const itemsSummary =
    resolvedItems.length > 0
      ? resolvedItems.map((it) => `${it.title}${it.quantity > 1 ? ` ×${it.quantity}` : ''}`).join(', ')
      : matchedLink?.targetName || 'Commande SANDRINO';

  const nowIso = new Date(nowMs).toISOString();
  const frozenSnapshots = buildRuleSnapshotsForItems(resolvedItems, discountRatio, nowIso);
  const initialStatus: AffiliateOrderPaymentStatus =
    params.initialPaymentStatus === 'pending_payment' ? 'pending_payment' : 'payment_declared';
  const cleanPayMethod = params.paymentMethod ? String(params.paymentMethod).trim() : undefined;
  const cleanTxRef = params.transactionRef ? String(params.transactionRef).trim() : undefined;

  const initialHistoryEntry: AffiliateSaleStatusHistoryEntry = {
    id: `affhist-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    newStatus: initialStatus,
    actorRole: 'system',
    note:
      initialStatus === 'pending_payment'
        ? `Commande créée en attente de paiement · Règle figée pour ${ensured.referralCode || cleanCode}`
        : `Paiement client déclaré (${cleanPayMethod || 'Mobile Money'}) · Règle figée pour ${ensured.referralCode || cleanCode}`,
    createdAt: nowIso,
  };

  const record: AffiliateOrderAttributionRecord = {
    id: `affattr-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    orderId: cleanOrderId,
    orderNumber: cleanOrderNumber,
    buyerUserId: cleanBuyerId,
    affiliateId: ensured.id,
    affiliateUserId: ensured.userId,
    affiliateCodeId: ensured.affiliateCodeId || '',
    referralCode: ensured.referralCode || cleanCode,
    linkId: matchedLink?.id || `general-${ensured.id}`,
    attributionWindowDays: windowDays,
    initialClickAt: new Date(attributedMs).toISOString(),
    visitorToken: cleanVisitorToken,
    itemsSummary,
    items: resolvedItems,
    ruleSnapshots: frozenSnapshots,
    totalAmount: authoritativeTotal,
    refundedAmount: 0,
    paymentStatus: initialStatus,
    paymentMethod: cleanPayMethod,
    transactionRef: cleanTxRef,
    statusHistory: [initialHistoryEntry],
    attributedAt: new Date(attributedMs).toISOString(),
    createdAt: nowIso,
  };

  affiliateAttributionsStore = [record, ...affiliateAttributionsStore].slice(0, 5000);
  writeJsonStore(AFFILIATE_ATTRIBUTIONS_FILE, affiliateAttributionsStore);

  // Partie 6 : aucune commission n'est créée avant confirmation réelle du paiement par l'administration.
  addServerMemberNotification({
    userId: ensured.userId,
    type: 'affiliate_sale_attributed',
    category: 'affiliation',
    title: `Nouvelle commande attribuée (${cleanOrderNumber})`,
    message: `Une commande portant sur « ${itemsSummary} » a été attribuée à votre code ${record.referralCode} (${
      initialStatus === 'pending_payment'
        ? 'en attente de paiement client'
        : 'paiement déclaré par le client'
    }). La commission sera calculée et enregistrée uniquement après confirmation réelle du paiement par l’administration.`,
    dedupeKey: `member:affiliate-sale:${cleanOrderNumber}`,
  });

  return record;
}

export function declareOrderPaymentForAttribution(params: {
  orderNumber: string;
  buyerUserId: string;
  paymentMethod?: string;
  transactionRef?: string;
}): AffiliateOrderAttributionRecord | null {
  const cleanOrderNumber = String(params.orderNumber || '').trim();
  const cleanBuyerId = String(params.buyerUserId || '').trim();
  if (!cleanOrderNumber || !cleanBuyerId) {
    throw new AffiliationEngineError('Numéro de commande et acheteur requis.', 400);
  }

  const idx = affiliateAttributionsStore.findIndex(
    (a) => a.orderNumber === cleanOrderNumber || a.orderId === cleanOrderNumber
  );
  if (idx === -1) {
    return null;
  }

  const current = affiliateAttributionsStore[idx];
  if (current.buyerUserId !== cleanBuyerId) {
    throw new AffiliationEngineError(
      'Action interdite : vous ne pouvez déclarer un paiement que pour votre propre commande.',
      403
    );
  }

  if (
    current.paymentStatus === 'paid' ||
    current.paymentStatus === 'cancelled' ||
    current.paymentStatus === 'refunded'
  ) {
    return current;
  }

  const nowIso = new Date().toISOString();
  const cleanPayMethod = params.paymentMethod ? String(params.paymentMethod).trim() : current.paymentMethod;
  const cleanTxRef = params.transactionRef ? String(params.transactionRef).trim() : current.transactionRef;

  const history = Array.isArray(current.statusHistory) ? [...current.statusHistory] : [];
  if (current.paymentStatus !== 'payment_declared') {
    history.push({
      id: `affhist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      previousStatus: current.paymentStatus,
      newStatus: 'payment_declared',
      actorRole: 'member',
      note: `Paiement déclaré par le client (${cleanPayMethod || 'Mobile Money'}${
        cleanTxRef ? ` · Réf ${cleanTxRef}` : ''
      })`,
      createdAt: nowIso,
    });
  }

  // Préserve strictement l'attribution affiliée d'origine sans la remplacer
  const updated: AffiliateOrderAttributionRecord = {
    ...current,
    paymentStatus: 'payment_declared',
    paymentMethod: cleanPayMethod,
    transactionRef: cleanTxRef,
    paymentUpdatedAt: nowIso,
    statusHistory: history,
  };

  affiliateAttributionsStore[idx] = updated;
  writeJsonStore(AFFILIATE_ATTRIBUTIONS_FILE, affiliateAttributionsStore);
  return updated;
}

export function listAffiliateLinksForAdmin(
  adminEmail: string,
  filters?: { search?: string; status?: string }
): AdminAffiliateLinksOverview {
  if (!isAuthorizedAdminEmail(adminEmail)) {
    throw new AffiliationEngineError('Accès administrateur requis.', 403);
  }

  for (let i = 0; i < affiliationsStore.length; i++) {
    if (
      affiliationsStore[i].status === 'active' &&
      (!affiliationsStore[i].affiliateCodeId || !affiliationsStore[i].referralCode)
    ) {
      affiliationsStore[i] = ensureActiveAffiliateHasCodesAndGeneralLink(affiliationsStore[i]);
    }
  }

  const snapshot = catalogProvider();
  let linksDirty = false;
  affiliateLinksStore = affiliateLinksStore.map((l) => {
    const avail = computeProductAvailability(l, snapshot);
    if (l.productAvailable !== avail) {
      linksDirty = true;
      return { ...l, productAvailable: avail };
    }
    return l;
  });
  if (linksDirty) {
    writeJsonStore(AFFILIATE_LINKS_FILE, affiliateLinksStore);
  }

  const q = String(filters?.search || '').trim().toLowerCase();
  const statusFilter = String(filters?.status || 'all').trim().toLowerCase();

  const dossierById = new Map(affiliationsStore.map((d) => [d.id, d]));

  const filteredLinks = affiliateLinksStore
    .filter((l) => {
      if (statusFilter === 'active' && !l.isActive) return false;
      if (statusFilter === 'disabled' && l.isActive) return false;
      if (statusFilter === 'suspicious' && !l.suspiciousFlag) return false;
      if (!q) return true;
      const owner = dossierById.get(l.affiliateId);
      return (
        l.targetName.toLowerCase().includes(q) ||
        l.referralCode.toLowerCase().includes(q) ||
        l.affiliateCodeId.toLowerCase().includes(q) ||
        String(owner?.fullName || '').toLowerCase().includes(q) ||
        String(owner?.email || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const affiliatesSummary = affiliationsStore
    .filter((d) => d.affiliateCodeId || d.referralCode || d.status === 'active')
    .filter((d) => {
      if (!q) return true;
      return (
        d.fullName.toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q) ||
        String(d.affiliateCodeId || '').toLowerCase().includes(q) ||
        String(d.referralCode || '').toLowerCase().includes(q)
      );
    })
    .map((d) => {
      const ownedLinks = affiliateLinksStore.filter((l) => l.affiliateId === d.id);
      return {
        affiliateId: d.id,
        userId: d.userId,
        fullName: d.fullName,
        email: d.email,
        status: d.status,
        affiliateCodeId: d.affiliateCodeId,
        referralCode: d.referralCode,
        linksCount: ownedLinks.length,
        clicksCount: ownedLinks.reduce((sum, item) => sum + item.clicksCount, 0),
        activatedAt: d.activatedAt,
      };
    });

  return {
    config: affiliateConfigStore,
    stats: {
      totalActiveAffiliatesWithCodes: affiliationsStore.filter(
        (d) => d.status === 'active' && Boolean(d.referralCode)
      ).length,
      totalLinks: affiliateLinksStore.length,
      activeLinks: affiliateLinksStore.filter((l) => l.isActive).length,
      disabledLinks: affiliateLinksStore.filter((l) => !l.isActive).length,
      suspiciousLinks: affiliateLinksStore.filter((l) => l.suspiciousFlag).length,
      totalClicks: affiliateClicksStore.length,
      validClicks: affiliateClicksStore.filter((c) => c.isValidAttribution).length,
      suspiciousClicks: affiliateClicksStore.filter((c) => c.isSuspicious).length,
      preparedAttributions: affiliateAttributionsStore.length,
    },
    affiliates: affiliatesSummary,
    links: filteredLinks,
    recentClicks: affiliateClicksStore.slice(0, 60),
    recentAttributions: affiliateAttributionsStore.slice(0, 40),
  };
}

export function toggleAffiliateLinkByAdmin(params: {
  linkId: string;
  isActive: boolean;
  reason?: string;
  adminEmail: string;
}): AffiliateLinkRecord {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError('Accès administrateur requis.', 403);
  }

  const cleanLinkId = String(params.linkId || '').trim();
  const idx = affiliateLinksStore.findIndex((l) => l.id === cleanLinkId);
  if (idx === -1) {
    throw new AffiliationEngineError('Lien d’affiliation introuvable.', 404);
  }

  const current = affiliateLinksStore[idx];
  const nowIso = new Date().toISOString();
  const cleanAdminEmail = normalizeEmail(params.adminEmail);
  const cleanReason = String(params.reason || '').trim() || undefined;

  const updated: AffiliateLinkRecord = {
    ...current,
    isActive: Boolean(params.isActive),
    disabledReason: params.isActive ? undefined : cleanReason || 'Désactivé par l’administration',
    disabledAt: params.isActive ? undefined : nowIso,
    disabledBy: params.isActive ? undefined : cleanAdminEmail,
    suspiciousFlag: params.isActive ? false : current.suspiciousFlag,
    updatedAt: nowIso,
  };

  affiliateLinksStore[idx] = updated;
  writeJsonStore(AFFILIATE_LINKS_FILE, affiliateLinksStore);

  addServerMemberNotification({
    userId: updated.userId,
    type: updated.isActive ? 'affiliate_link_enabled' : 'affiliate_link_disabled',
    category: 'affiliation',
    title: updated.isActive
      ? `Lien d’affiliation réactivé (${updated.targetName})`
      : `Lien d’affiliation désactivé (${updated.targetName})`,
    message: updated.isActive
      ? `Votre lien de recommandation pour « ${updated.targetName} » a été réactivé par l’administration.`
      : `Votre lien de recommandation pour « ${updated.targetName} » a été désactivé par l’administration.${
          cleanReason ? ` Motif : ${cleanReason}` : ''
        }`,
    dedupeKey: `member:affiliate-link-toggle:${updated.id}:${updated.isActive}:${nowIso}`,
  });

  recordAdminDocsAction({
    adminEmail: cleanAdminEmail,
    category: 'member',
    action: updated.isActive
      ? `Lien d’affiliation réactivé (${updated.referralCode})`
      : `Lien d’affiliation désactivé (${updated.referralCode})`,
    targetId: updated.id,
    targetLabel: `${updated.targetName} · ${updated.referralCode}`,
    reason: cleanReason,
  });

  appendAffiliateAdminAuditLog({
    category: 'link',
    actionType: updated.isActive ? 'link_enabled' : 'link_disabled',
    actionLabel: updated.isActive
      ? 'Lien d’affiliation réactivé'
      : 'Lien d’affiliation désactivé',
    targetType: 'affiliate_link',
    targetId: updated.id,
    targetLabel: `${updated.referralCode} · ${updated.targetName}`,
    previousValue: current.isActive ? 'Actif' : 'Désactivé',
    newValue: updated.isActive ? 'Actif' : 'Désactivé',
    reason: cleanReason,
    adminEmail: cleanAdminEmail,
    createdAt: nowIso,
  });

  return updated;
}

// ==========================================
// PARTIE 4 : PRODUITS ÉLIGIBLES, CONFIGURATION, VENTES ATTRIBUÉES & COMMISSIONS
// ==========================================

export function syncAffiliateCommissionOnPaymentStatus(params: {
  orderNumber: string;
  paymentStatus: 'payment_verifying' | 'paid' | 'rejected' | 'cancelled' | 'refunded';
  amountPaid?: number;
  note?: string;
  adminEmail: string;
}): {
  matched: boolean;
  paymentStatus: AffiliateOrderPaymentStatus;
  updatedCommissions: number;
} {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError(
      'Accès administrateur requis pour synchroniser un paiement affilié.',
      403
    );
  }

  const cleanOrderNumber = String(params.orderNumber || '').trim();
  if (!cleanOrderNumber) {
    throw new AffiliationEngineError('Numéro de commande requis.', 400);
  }

  const cleanNote = params.note ? String(params.note).trim() : undefined;
  const allowedStatuses: AffiliateOrderPaymentStatus[] = [
    'payment_verifying',
    'paid',
    'rejected',
    'cancelled',
    'refunded',
  ];
  const nextOrderStatus: AffiliateOrderPaymentStatus = allowedStatuses.includes(
    params.paymentStatus
  )
    ? params.paymentStatus
    : 'rejected';

  const attrIdx = affiliateAttributionsStore.findIndex(
    (a) => a.orderNumber === cleanOrderNumber
  );
  if (attrIdx === -1) {
    return {
      matched: false,
      paymentStatus: nextOrderStatus,
      updatedCommissions: 0,
    };
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cleanAdminEmail = normalizeEmail(params.adminEmail);
  const currentAttr = affiliateAttributionsStore[attrIdx];
  const history = Array.isArray(currentAttr.statusHistory)
    ? [...currentAttr.statusHistory]
    : [];

  history.push({
    id: `affhist-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    previousStatus: currentAttr.paymentStatus,
    newStatus: nextOrderStatus,
    actorRole: 'admin',
    actorEmail: cleanAdminEmail,
    note:
      cleanNote ||
      (nextOrderStatus === 'paid'
        ? 'Paiement Mobile Money vérifié et confirmé par l’administration'
        : nextOrderStatus === 'payment_verifying'
          ? 'Vérification manuelle Mobile Money en cours'
          : nextOrderStatus === 'refunded'
            ? 'Commande remboursée — exclue des commissions'
            : 'Commande annulée ou paiement refusé — exclue des commissions'),
    createdAt: nowIso,
  });

  // Figer les règles si ancienne attribution sans ruleSnapshots
  let snapshots = Array.isArray(currentAttr.ruleSnapshots) ? currentAttr.ruleSnapshots : [];
  if (snapshots.length === 0 && Array.isArray(currentAttr.items) && currentAttr.items.length > 0) {
    const rawItemsTotal = currentAttr.items.reduce((s, it) => s + it.price * it.quantity, 0);
    const attrTotal = Number(currentAttr.totalAmount) || rawItemsTotal;
    const ratio = rawItemsTotal > 0 && attrTotal < rawItemsTotal ? attrTotal / rawItemsTotal : 1;
    snapshots = buildRuleSnapshotsForItems(currentAttr.items, ratio, nowIso);
  }

  affiliateAttributionsStore[attrIdx] = {
    ...currentAttr,
    ruleSnapshots: snapshots,
    paymentStatus: nextOrderStatus,
    paymentConfirmedAt:
      nextOrderStatus === 'paid'
        ? currentAttr.paymentConfirmedAt || nowIso
        : currentAttr.paymentConfirmedAt,
    paymentUpdatedAt: nowIso,
    paymentUpdatedBy: cleanAdminEmail,
    statusHistory: history,
  };
  writeJsonStore(AFFILIATE_ATTRIBUTIONS_FILE, affiliateAttributionsStore);

  let updatedCount = 0;

  if (nextOrderStatus === 'payment_verifying') {
    // Aucune commission générée lors d'une simple vérification
    recordAdminDocsAction({
      adminEmail: cleanAdminEmail,
      category: 'finance',
      action: `Statut vente affiliée mis à jour (${nextOrderStatus})`,
      targetId: currentAttr.id,
      targetLabel: `${cleanOrderNumber} · ${currentAttr.referralCode}`,
      reason: cleanNote,
    });
    return {
      matched: true,
      paymentStatus: nextOrderStatus,
      updatedCommissions: 0,
    };
  }

  if (nextOrderStatus === 'paid') {
    const ownerDossier = affiliationsStore.find((d) => d.id === currentAttr.affiliateId);
    const isActiveAffiliate = Boolean(ownerDossier && ownerDossier.status === 'active');

    if (isActiveAffiliate) {
      const shouldAutoValidate = Boolean(affiliateConfigStore.autoValidateOnConfirmedPayment);
      const safetyDays = Math.max(
        0,
        Math.floor(Number(affiliateConfigStore.commissionSafetyDelayDays) || 0)
      );

      // 1) Créer les commissions manquantes à partir des règles figées au moment de la vente
      const createdComms: AffiliateCommissionRecord[] = [];
      for (const snap of snapshots) {
        if (!snap.eligible || snap.eligibleBaseAmount <= 0) continue;
        const alreadyExists = affiliateCommissionsStore.some(
          (c) =>
            c.orderNumber === cleanOrderNumber &&
            c.targetType === snap.targetType &&
            c.targetId === snap.targetId
        );
        if (alreadyExists) continue;

        const commissionAmount = computeCommissionAmountFcfa(
          snap.eligibleBaseAmount,
          snap.quantity,
          snap.commissionMode,
          snap.commissionValue
        );
        if (commissionAmount <= 0) continue;

        const initialCommStatus: AffiliateCommissionStatus = shouldAutoValidate
          ? safetyDays > 0
            ? 'validated'
            : 'available'
          : 'awaiting_validation';
        const availAtIso = shouldAutoValidate
          ? new Date(nowMs + safetyDays * 86_400_000).toISOString()
          : undefined;

        const auditEntries: AffiliateCommissionAuditEntry[] = [
          {
            id: `affcaud-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
            action: shouldAutoValidate
              ? safetyDays > 0
                ? 'validated'
                : 'available'
              : 'created',
            newStatus: initialCommStatus,
            newAmountFcfa: commissionAmount,
            reason: shouldAutoValidate
              ? `Paiement confirmé · Commission calculée et validée automatiquement (règle figée : ${
                  snap.commissionMode === 'percentage'
                    ? `${snap.commissionValue}%`
                    : `${snap.commissionValue} FCFA`
                })`
              : `Paiement réel confirmé · Commission calculée côté serveur (règle figée : ${
                  snap.commissionMode === 'percentage'
                    ? `${snap.commissionValue}%`
                    : `${snap.commissionValue} FCFA`
                })`,
            actorRole: 'admin',
            actorEmail: cleanAdminEmail,
            createdAt: nowIso,
          },
        ];

        const newRec: AffiliateCommissionRecord = {
          id: `affcomm-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
          attributionId: currentAttr.id,
          orderId: currentAttr.orderId,
          orderNumber: cleanOrderNumber,
          affiliateId: currentAttr.affiliateId,
          affiliateUserId: currentAttr.affiliateUserId,
          affiliateCodeId: currentAttr.affiliateCodeId,
          referralCode: currentAttr.referralCode,
          targetType: snap.targetType,
          targetId: snap.targetId,
          targetName: snap.targetName,
          orderAmount: snap.eligibleBaseAmount,
          refundedOrderAmount: 0,
          quantity: snap.quantity,
          commissionMode: snap.commissionMode,
          commissionRateOrFixed: snap.commissionValue,
          originalCommissionAmount: commissionAmount,
          commissionAmount,
          status: initialCommStatus,
          paymentConfirmed: true,
          paymentConfirmedAt: nowIso,
          validatedAt: shouldAutoValidate ? nowIso : undefined,
          validatedBy: shouldAutoValidate ? cleanAdminEmail : undefined,
          availableAt: availAtIso,
          auditHistory: auditEntries,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        createdComms.push(newRec);
        updatedCount += 1;

        addServerMemberNotification({
          userId: newRec.affiliateUserId,
          type:
            initialCommStatus === 'available' || initialCommStatus === 'validated'
              ? 'affiliate_commission_validated'
              : 'affiliate_sale_attributed',
          category: 'affiliation',
          title:
            initialCommStatus === 'available'
              ? `Commission disponible (+${newRec.commissionAmount.toLocaleString('fr-FR')} FCFA)`
              : initialCommStatus === 'validated'
                ? `Commission validée (+${newRec.commissionAmount.toLocaleString('fr-FR')} FCFA)`
                : `Nouvelle commission calculée (+${newRec.commissionAmount.toLocaleString('fr-FR')} FCFA)`,
          message:
            initialCommStatus === 'available' || initialCommStatus === 'validated'
              ? `Votre commission de ${newRec.commissionAmount.toLocaleString('fr-FR')} FCFA sur « ${newRec.targetName} » (${newRec.orderNumber}) a été validée après confirmation du paiement.`
              : `Le paiement de la commande ${newRec.orderNumber} (« ${newRec.targetName} ») a été confirmé. Une commission de ${newRec.commissionAmount.toLocaleString('fr-FR')} FCFA est en attente de validation administrative.`,
          dedupeKey: `member:affiliate-comm-gen:${newRec.id}`,
        });
      }

      // 2) Rétro-compatibilité éventuelle si une ancienne commission pending_payment existait avant Partie 6
      const migratedComms = affiliateCommissionsStore.map((comm) => {
        if (comm.orderNumber !== cleanOrderNumber) return comm;
        if (comm.status !== 'pending_payment') return comm;

        const nextStatus: AffiliateCommissionStatus = shouldAutoValidate
          ? safetyDays > 0
            ? 'validated'
            : 'available'
          : 'awaiting_validation';
        const availAtIso = shouldAutoValidate
          ? new Date(nowMs + safetyDays * 86_400_000).toISOString()
          : undefined;
        updatedCount += 1;
        return {
          ...comm,
          originalCommissionAmount: comm.originalCommissionAmount ?? comm.commissionAmount,
          paymentConfirmed: true,
          paymentConfirmedAt: comm.paymentConfirmedAt || nowIso,
          status: nextStatus,
          validatedAt: shouldAutoValidate ? nowIso : undefined,
          validatedBy: shouldAutoValidate ? cleanAdminEmail : undefined,
          availableAt: availAtIso,
          auditHistory: appendCommissionAudit(comm, {
            action: shouldAutoValidate
              ? safetyDays > 0
                ? 'validated'
                : 'available'
              : 'created',
            previousStatus: comm.status,
            newStatus: nextStatus,
            previousAmountFcfa: comm.commissionAmount,
            newAmountFcfa: comm.commissionAmount,
            reason: 'Paiement client confirmé par l’administration',
            actorRole: 'admin',
            actorEmail: cleanAdminEmail,
            createdAt: nowIso,
          }),
          updatedAt: nowIso,
        };
      });

      if (createdComms.length > 0 || updatedCount > 0) {
        affiliateCommissionsStore = [...createdComms, ...migratedComms].slice(0, 8000);
        writeJsonStore(AFFILIATE_COMMISSIONS_FILE, affiliateCommissionsStore);
      }
    }
  } else {
    // Commande annulée, refusée ou remboursée intégralement
    const isRefund = nextOrderStatus === 'refunded';
    const targetCancelStatus: AffiliateCommissionStatus = isRefund
      ? 'cancelled_refund'
      : 'cancelled';
    const cancelReason =
      cleanNote ||
      (isRefund
        ? 'Commande remboursée intégralement — commission annulée.'
        : 'Paiement client refusé ou commande annulée par l’administration.');

    const newAdjustments: AffiliateLedgerAdjustmentRecord[] = [];
    const nextCommissions: AffiliateCommissionRecord[] = affiliateCommissionsStore.map((comm) => {
      if (comm.orderNumber !== cleanOrderNumber) return comm;

      // Si déjà payée, on ne supprime JAMAIS l'historique de paiement : on enregistre un ajustement négatif (dette)
      if (comm.status === 'paid') {
        const alreadyClawed = affiliateAdjustmentsStore.some(
          (adj) => adj.commissionId === comm.id && adj.type === 'refund_clawback'
        );
        if (!alreadyClawed && comm.commissionAmount > 0) {
          const adj: AffiliateLedgerAdjustmentRecord = {
            id: `affadj-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
            commissionId: comm.id,
            orderNumber: comm.orderNumber,
            affiliateId: comm.affiliateId,
            affiliateUserId: comm.affiliateUserId,
            targetName: comm.targetName,
            adjustmentAmountFcfa: -Math.round(comm.commissionAmount),
            reason: cancelReason,
            type: 'refund_clawback',
            adminEmail: cleanAdminEmail,
            createdAt: nowIso,
          };
          newAdjustments.push(adj);
          updatedCount += 1;
          return {
            ...comm,
            refundedOrderAmount: comm.orderAmount,
            auditHistory: appendCommissionAudit(comm, {
              action: 'cancelled_refund',
              previousStatus: 'paid',
              newStatus: 'paid',
              previousAmountFcfa: comm.commissionAmount,
              newAmountFcfa: comm.commissionAmount,
              reason: `Remboursement après paiement : ajustement négatif de -${comm.commissionAmount.toLocaleString('fr-FR')} FCFA enregistré (${cancelReason})`,
              actorRole: 'admin',
              actorEmail: cleanAdminEmail,
              createdAt: nowIso,
            }),
            updatedAt: nowIso,
          };
        }
        return comm;
      }

      if (comm.status === 'cancelled' || comm.status === 'cancelled_refund') {
        return comm;
      }

      const partialAlreadyPaid = Math.min(
        comm.commissionAmount,
        Math.max(0, Math.round(Number(comm.withdrawnPaidFcfa) || 0))
      );
      if (partialAlreadyPaid > 0) {
        const alreadyClawed = affiliateAdjustmentsStore.some(
          (adj) => adj.commissionId === comm.id && adj.type === 'refund_clawback'
        );
        if (!alreadyClawed) {
          newAdjustments.push({
            id: `affadj-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
            commissionId: comm.id,
            orderNumber: comm.orderNumber,
            affiliateId: comm.affiliateId,
            affiliateUserId: comm.affiliateUserId,
            targetName: comm.targetName,
            adjustmentAmountFcfa: -partialAlreadyPaid,
            reason: `Annulation/remboursement après retrait partiel (${partialAlreadyPaid.toLocaleString('fr-FR')} FCFA déjà versés) : ${cancelReason}`,
            type: 'refund_clawback',
            adminEmail: cleanAdminEmail,
            createdAt: nowIso,
          });
        }
      }

      updatedCount += 1;
      return {
        ...comm,
        paymentConfirmed: false,
        originalCommissionAmount: comm.originalCommissionAmount ?? comm.commissionAmount,
        refundedOrderAmount: isRefund ? comm.orderAmount : comm.refundedOrderAmount,
        status: targetCancelStatus,
        rejectionReason: cancelReason,
        auditHistory: appendCommissionAudit(comm, {
          action: isRefund ? 'cancelled_refund' : 'cancelled',
          previousStatus: comm.status,
          newStatus: targetCancelStatus,
          previousAmountFcfa: comm.commissionAmount,
          newAmountFcfa: comm.commissionAmount,
          reason: cancelReason,
          actorRole: 'admin',
          actorEmail: cleanAdminEmail,
          createdAt: nowIso,
        }),
        updatedAt: nowIso,
      };
    });

    if (newAdjustments.length > 0) {
      affiliateAdjustmentsStore = [...newAdjustments, ...affiliateAdjustmentsStore].slice(0, 5000);
      writeJsonStore(AFFILIATE_ADJUSTMENTS_FILE, affiliateAdjustmentsStore);
    }
    if (updatedCount > 0) {
      affiliateCommissionsStore = nextCommissions;
      writeJsonStore(AFFILIATE_COMMISSIONS_FILE, affiliateCommissionsStore);
    }
  }

  recordAdminDocsAction({
    adminEmail: cleanAdminEmail,
    category: 'finance',
    action: `Statut vente affiliée mis à jour (${nextOrderStatus})`,
    targetId: currentAttr.id,
    targetLabel: `${cleanOrderNumber} · ${currentAttr.referralCode}`,
    reason: cleanNote,
  });

  appendAffiliateAdminAuditLog({
    category: 'sale',
    actionType: `order_payment_${nextOrderStatus}`,
    actionLabel: `Paiement commande affiliée : ${nextOrderStatus}`,
    targetType: 'order',
    targetId: currentAttr.id,
    targetLabel: `${cleanOrderNumber} (${currentAttr.referralCode})`,
    previousValue: currentAttr.paymentStatus,
    newValue: `${nextOrderStatus} (${updatedCount} commission(s) MAJ)`,
    reason: cleanNote,
    adminEmail: cleanAdminEmail,
    createdAt: nowIso,
  });

  return {
    matched: true,
    paymentStatus: nextOrderStatus,
    updatedCommissions: updatedCount,
  };
}

export function applyPartialRefundOnOrderByAdmin(params: {
  orderNumber: string;
  refundedAmountFcfa: number;
  reason: string;
  adminEmail: string;
}): {
  matched: boolean;
  orderNumber: string;
  totalRefundedFcfa: number;
  updatedCommissions: number;
  adjustmentsCreated: number;
} {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError(
      'Accès administrateur requis pour enregistrer un remboursement partiel.',
      403
    );
  }

  const cleanOrderNumber = String(params.orderNumber || '').trim();
  const cleanReason = String(params.reason || '').trim();
  const deltaRefund = Math.round(Number(params.refundedAmountFcfa) || 0);

  if (!cleanOrderNumber) {
    throw new AffiliationEngineError('Numéro de commande requis.', 400);
  }
  if (!Number.isFinite(deltaRefund) || deltaRefund <= 0) {
    throw new AffiliationEngineError('Le montant remboursé doit être supérieur à 0 FCFA.', 400);
  }
  if (cleanReason.length < 3) {
    throw new AffiliationEngineError(
      'Un motif précis (au moins 3 caractères) est obligatoire pour un remboursement partiel.',
      400
    );
  }

  const attrIdx = affiliateAttributionsStore.findIndex(
    (a) => a.orderNumber === cleanOrderNumber
  );
  if (attrIdx === -1) {
    throw new AffiliationEngineError('Vente affiliée introuvable.', 404);
  }

  const attr = affiliateAttributionsStore[attrIdx];
  const orderTotal = Math.max(0, Math.round(Number(attr.totalAmount) || 0));
  if (orderTotal <= 0) {
    throw new AffiliationEngineError('Montant de commande invalide pour un remboursement.', 400);
  }

  const prevRefunded = Math.max(0, Math.round(Number(attr.refundedAmount) || 0));
  const nextTotalRefunded = Math.min(orderTotal, prevRefunded + deltaRefund);
  if (nextTotalRefunded <= prevRefunded) {
    throw new AffiliationEngineError('Cette commande a déjà été intégralement remboursée.', 400);
  }

  // Si le remboursement atteint 100%, basculer en remboursement intégral
  if (nextTotalRefunded >= orderTotal) {
    const fullRes = syncAffiliateCommissionOnPaymentStatus({
      orderNumber: cleanOrderNumber,
      paymentStatus: 'refunded',
      note: cleanReason,
      adminEmail: params.adminEmail,
    });
    const updatedIdx = affiliateAttributionsStore.findIndex(
      (a) => a.orderNumber === cleanOrderNumber
    );
    if (updatedIdx >= 0) {
      affiliateAttributionsStore[updatedIdx] = {
        ...affiliateAttributionsStore[updatedIdx],
        refundedAmount: orderTotal,
      };
      writeJsonStore(AFFILIATE_ATTRIBUTIONS_FILE, affiliateAttributionsStore);
    }
    return {
      matched: true,
      orderNumber: cleanOrderNumber,
      totalRefundedFcfa: orderTotal,
      updatedCommissions: fullRes.updatedCommissions,
      adjustmentsCreated: 0,
    };
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cleanAdminEmail = normalizeEmail(params.adminEmail);
  const remainingRatio = Math.max(0, (orderTotal - nextTotalRefunded) / orderTotal);

  const history = Array.isArray(attr.statusHistory) ? [...attr.statusHistory] : [];
  history.push({
    id: `affhist-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    previousStatus: attr.paymentStatus,
    newStatus: attr.paymentStatus || 'paid',
    actorRole: 'admin',
    actorEmail: cleanAdminEmail,
    note: `Remboursement partiel de ${deltaRefund.toLocaleString('fr-FR')} FCFA (cumul remboursé : ${nextTotalRefunded.toLocaleString('fr-FR')} / ${orderTotal.toLocaleString('fr-FR')} FCFA) — Motif : ${cleanReason}`,
    createdAt: nowIso,
  });

  affiliateAttributionsStore[attrIdx] = {
    ...attr,
    refundedAmount: nextTotalRefunded,
    paymentUpdatedAt: nowIso,
    paymentUpdatedBy: cleanAdminEmail,
    statusHistory: history,
  };
  writeJsonStore(AFFILIATE_ATTRIBUTIONS_FILE, affiliateAttributionsStore);

  let updatedCommissions = 0;
  const newAdjustments: AffiliateLedgerAdjustmentRecord[] = [];
  affiliateCommissionsStore = affiliateCommissionsStore.map((comm) => {
    if (comm.orderNumber !== cleanOrderNumber) return comm;
    if (comm.status === 'cancelled' || comm.status === 'cancelled_refund' || comm.status === 'rejected') {
      return comm;
    }

    const origComm = comm.originalCommissionAmount ?? comm.commissionAmount;
    const prevComm = comm.commissionAmount;
    const adjustedComm = Math.max(0, Math.round(origComm * remainingRatio));
    const diff = prevComm - adjustedComm;
    updatedCommissions += 1;

    if (comm.status === 'paid' && diff > 0) {
      newAdjustments.push({
        id: `affadj-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
        commissionId: comm.id,
        orderNumber: comm.orderNumber,
        affiliateId: comm.affiliateId,
        affiliateUserId: comm.affiliateUserId,
        targetName: comm.targetName,
        adjustmentAmountFcfa: -diff,
        reason: `Remboursement partiel (${deltaRefund.toLocaleString('fr-FR')} FCFA) : ${cleanReason}`,
        type: 'partial_refund_clawback',
        adminEmail: cleanAdminEmail,
        createdAt: nowIso,
      });
      return {
        ...comm,
        originalCommissionAmount: origComm,
        refundedOrderAmount: Math.round(comm.orderAmount * (nextTotalRefunded / orderTotal)),
        auditHistory: appendCommissionAudit(comm, {
          action: 'partial_refund',
          previousStatus: 'paid',
          newStatus: 'paid',
          previousAmountFcfa: prevComm,
          newAmountFcfa: prevComm,
          reason: `Remboursement partiel sur commission déjà payée : retenue de -${diff.toLocaleString('fr-FR')} FCFA ajoutée au grand livre (${cleanReason})`,
          actorRole: 'admin',
          actorEmail: cleanAdminEmail,
          createdAt: nowIso,
        }),
        updatedAt: nowIso,
      };
    }

    return {
      ...comm,
      originalCommissionAmount: origComm,
      refundedOrderAmount: Math.round(comm.orderAmount * (nextTotalRefunded / orderTotal)),
      commissionAmount: adjustedComm,
      auditHistory: appendCommissionAudit(comm, {
        action: 'partial_refund',
        previousStatus: comm.status,
        newStatus: comm.status,
        previousAmountFcfa: prevComm,
        newAmountFcfa: adjustedComm,
        reason: `Remboursement partiel (${Math.round(remainingRatio * 100)}% conservé) : ${cleanReason}`,
        actorRole: 'admin',
        actorEmail: cleanAdminEmail,
        createdAt: nowIso,
      }),
      updatedAt: nowIso,
    };
  });

  if (newAdjustments.length > 0) {
    affiliateAdjustmentsStore = [...newAdjustments, ...affiliateAdjustmentsStore].slice(0, 5000);
    writeJsonStore(AFFILIATE_ADJUSTMENTS_FILE, affiliateAdjustmentsStore);
  }
  if (updatedCommissions > 0) {
    writeJsonStore(AFFILIATE_COMMISSIONS_FILE, affiliateCommissionsStore);
  }

  recordAdminDocsAction({
    adminEmail: cleanAdminEmail,
    category: 'finance',
    action: `Remboursement partiel appliqué sur commande affiliée (${cleanOrderNumber})`,
    targetId: attr.id,
    targetLabel: `${cleanOrderNumber} · -${deltaRefund.toLocaleString('fr-FR')} FCFA`,
    reason: cleanReason,
  });

  appendAffiliateAdminAuditLog({
    category: 'sale',
    actionType: 'partial_refund',
    actionLabel: 'Remboursement partiel appliqué sur vente affiliée',
    targetType: 'order',
    targetId: attr.id,
    targetLabel: cleanOrderNumber,
    previousValue: `${(Number(attr.refundedAmount) || 0).toLocaleString('fr-FR')} FCFA remboursés`,
    newValue: `${nextTotalRefunded.toLocaleString('fr-FR')} FCFA remboursés (${updatedCommissions} comm.)`,
    reason: cleanReason,
    adminEmail: cleanAdminEmail,
    createdAt: nowIso,
  });

  return {
    matched: true,
    orderNumber: cleanOrderNumber,
    totalRefundedFcfa: nextTotalRefunded,
    updatedCommissions,
    adjustmentsCreated: newAdjustments.length,
  };
}

export function updateAffiliateConfigByAdmin(params: {
  adminEmail: string;
  config: Partial<AffiliateProgramConfig>;
}): AffiliateProgramConfig {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError('Accès administrateur requis.', 403);
  }

  const raw = params.config || {};
  const nowIso = new Date().toISOString();
  const cleanAdminEmail = normalizeEmail(params.adminEmail);
  const prevConfig = { ...affiliateConfigStore };

  const windowDays = Number(
    raw.attributionWindowDays ?? affiliateConfigStore.attributionWindowDays
  );
  if (!Number.isFinite(windowDays) || windowDays < 1 || windowDays > 365) {
    throw new AffiliationEngineError(
      'La fenêtre d’attribution doit être comprise entre 1 et 365 jours.',
      400
    );
  }

  const safetyDays =
    raw.commissionSafetyDelayDays === undefined
      ? affiliateConfigStore.commissionSafetyDelayDays
      : Number(raw.commissionSafetyDelayDays);
  if (!Number.isFinite(safetyDays) || safetyDays < 0 || safetyDays > 90) {
    throw new AffiliationEngineError(
      'Le délai de sécurité avant disponibilité des commissions doit être compris entre 0 et 90 jours.',
      400
    );
  }

  const nextMode: AffiliateCommissionMode =
    raw.defaultCommissionMode === 'fixed'
      ? 'fixed'
      : raw.defaultCommissionMode === 'percentage'
        ? 'percentage'
        : affiliateConfigStore.defaultCommissionMode;

  const validateRate = (val: unknown, fallback: number, label: string): number => {
    const n = val === undefined ? fallback : Number(val);
    if (!Number.isFinite(n) || n < 0 || n > 90) {
      throw new AffiliationEngineError(
        `Le taux de commission (${label}) doit être compris entre 0% et 90%.`,
        400
      );
    }
    return Math.round(n * 100) / 100;
  };

  const validateFixed = (val: unknown, fallback: number, label: string): number => {
    const n = val === undefined ? fallback : Number(val);
    if (!Number.isFinite(n) || n < 0 || n > 1_000_000) {
      throw new AffiliationEngineError(
        `Le montant fixe (${label}) doit être compris entre 0 et 1 000 000 FCFA.`,
        400
      );
    }
    return Math.round(n);
  };

  const minWithdraw =
    raw.minWithdrawalAmountFcfa === undefined
      ? affiliateConfigStore.minWithdrawalAmountFcfa
      : Number(raw.minWithdrawalAmountFcfa);
  if (!Number.isFinite(minWithdraw) || minWithdraw < 500 || minWithdraw > 5_000_000) {
    throw new AffiliationEngineError(
      'Le seuil minimum de retrait doit être compris entre 500 et 5 000 000 FCFA.',
      400
    );
  }

  let nextEnabledMethods: AffiliatePayoutMethod[] =
    affiliateConfigStore.enabledWithdrawalMethods &&
    affiliateConfigStore.enabledWithdrawalMethods.length > 0
      ? [...affiliateConfigStore.enabledWithdrawalMethods]
      : ['T-Money', 'Moov Money'];
  if (Array.isArray(raw.enabledWithdrawalMethods)) {
    nextEnabledMethods = Array.from(
      new Set(
        raw.enabledWithdrawalMethods.filter(
          (m): m is AffiliatePayoutMethod => m === 'T-Money' || m === 'Moov Money'
        )
      )
    );
  }
  const nextWithdrawalsEnabled =
    raw.withdrawalsEnabled === undefined
      ? affiliateConfigStore.withdrawalsEnabled !== false
      : Boolean(raw.withdrawalsEnabled);
  if (nextWithdrawalsEnabled && nextEnabledMethods.length === 0) {
    throw new AffiliationEngineError(
      'Activez au moins un mode de paiement (T-Money ou Moov Money) lorsque les retraits sont ouverts.',
      400
    );
  }

  const nextWithdrawalTermsText =
    raw.withdrawalTermsText === undefined
      ? affiliateConfigStore.withdrawalTermsText || DEFAULT_AFFILIATE_CONFIG.withdrawalTermsText
      : String(raw.withdrawalTermsText || '').trim().slice(0, 1200);
  const nextWithdrawalInfoMessage =
    raw.withdrawalInfoMessage === undefined
      ? affiliateConfigStore.withdrawalInfoMessage || DEFAULT_AFFILIATE_CONFIG.withdrawalInfoMessage
      : String(raw.withdrawalInfoMessage || '').trim().slice(0, 800);

  const nextProgramEnabled =
    raw.programEnabled === undefined
      ? affiliateConfigStore.programEnabled !== false
      : Boolean(raw.programEnabled);
  const nextRegistrationsOpen =
    raw.registrationsOpen === undefined
      ? affiliateConfigStore.registrationsOpen !== false
      : Boolean(raw.registrationsOpen);
  const nextAcceptanceCriteriaText =
    raw.acceptanceCriteriaText === undefined
      ? affiliateConfigStore.acceptanceCriteriaText ||
        DEFAULT_AFFILIATE_CONFIG.acceptanceCriteriaText
      : String(raw.acceptanceCriteriaText || '').trim().slice(0, 1500);
  const nextProgramTermsText =
    raw.programTermsText === undefined
      ? affiliateConfigStore.programTermsText || DEFAULT_AFFILIATE_CONFIG.programTermsText
      : String(raw.programTermsText || '').trim().slice(0, 3000);

  const nextConfig: AffiliateProgramConfig = {
    programEnabled: nextProgramEnabled,
    registrationsOpen: nextRegistrationsOpen,
    acceptanceCriteriaText: nextAcceptanceCriteriaText,
    programTermsText: nextProgramTermsText,
    attributionWindowDays: Math.floor(windowDays),
    defaultCommissionMode: nextMode,
    productDefaultRate: validateRate(
      raw.productDefaultRate,
      affiliateConfigStore.productDefaultRate,
      'produits'
    ),
    serviceDefaultRate: validateRate(
      raw.serviceDefaultRate,
      affiliateConfigStore.serviceDefaultRate,
      'services'
    ),
    subscriptionDefaultRate: validateRate(
      raw.subscriptionDefaultRate,
      affiliateConfigStore.subscriptionDefaultRate,
      'abonnements'
    ),
    productFixedAmountFcfa: validateFixed(
      raw.productFixedAmountFcfa,
      affiliateConfigStore.productFixedAmountFcfa,
      'produits'
    ),
    serviceFixedAmountFcfa: validateFixed(
      raw.serviceFixedAmountFcfa,
      affiliateConfigStore.serviceFixedAmountFcfa,
      'services'
    ),
    subscriptionFixedAmountFcfa: validateFixed(
      raw.subscriptionFixedAmountFcfa,
      affiliateConfigStore.subscriptionFixedAmountFcfa,
      'abonnements'
    ),
    autoValidateOnConfirmedPayment:
      raw.autoValidateOnConfirmedPayment === undefined
        ? affiliateConfigStore.autoValidateOnConfirmedPayment
        : Boolean(raw.autoValidateOnConfirmedPayment),
    commissionSafetyDelayDays: Math.floor(safetyDays),
    minWithdrawalAmountFcfa: Math.round(minWithdraw),
    withdrawalsEnabled: nextWithdrawalsEnabled,
    enabledWithdrawalMethods: nextEnabledMethods,
    withdrawalTermsText: nextWithdrawalTermsText,
    withdrawalInfoMessage: nextWithdrawalInfoMessage,
    personalGoalsEnabled:
      raw.personalGoalsEnabled === undefined
        ? affiliateConfigStore.personalGoalsEnabled !== false
        : Boolean(raw.personalGoalsEnabled),
    publicLeaderboardEnabled:
      raw.publicLeaderboardEnabled === undefined
        ? affiliateConfigStore.publicLeaderboardEnabled !== false
        : Boolean(raw.publicLeaderboardEnabled),
    updatedAt: nowIso,
    updatedBy: cleanAdminEmail,
  };

  affiliateConfigStore = nextConfig;
  writeJsonStore(AFFILIATE_CONFIG_FILE, affiliateConfigStore);

  const summarizeCfg = (c: AffiliateProgramConfig) =>
    `Programme ${c.programEnabled !== false ? 'ACTIF' : 'EN PAUSE'} · Inscriptions ${c.registrationsOpen !== false ? 'OUVERTES' : 'FERMÉES'} · Mode ${c.defaultCommissionMode} · Prod ${c.productDefaultRate}% / ${c.productFixedAmountFcfa} FCFA · Serv ${c.serviceDefaultRate}% / ${c.serviceFixedAmountFcfa} FCFA · Abon ${c.subscriptionDefaultRate}% / ${c.subscriptionFixedAmountFcfa} FCFA · Délai ${c.commissionSafetyDelayDays}j · Fenêtre ${c.attributionWindowDays}j · Seuil retrait ${c.minWithdrawalAmountFcfa} FCFA · Retraits ${c.withdrawalsEnabled !== false ? 'ON' : 'OFF'} (${(c.enabledWithdrawalMethods || ['T-Money', 'Moov Money']).join(', ') || 'Aucun'}) · Objectifs ${c.personalGoalsEnabled !== false ? 'ON' : 'OFF'} · Classement ${c.publicLeaderboardEnabled !== false ? 'ON' : 'OFF'}`;

  const historyRec: AffiliateRuleHistoryRecord = {
    id: `affrhist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    scope: 'program_config',
    targetKey: 'affiliate_program_config',
    targetLabel: 'Paramètres globaux SANDRINO AFFILIATION',
    previousSummary: summarizeCfg(prevConfig),
    newSummary: summarizeCfg(nextConfig),
    adminEmail: cleanAdminEmail,
    createdAt: nowIso,
  };
  affiliateRuleHistoryStore = [historyRec, ...affiliateRuleHistoryStore].slice(0, 1000);
  writeJsonStore(AFFILIATE_RULE_HISTORY_FILE, affiliateRuleHistoryStore);

  recordAdminDocsAction({
    adminEmail: cleanAdminEmail,
    category: 'finance',
    action: 'Configuration du programme SANDRINO AFFILIATION mise à jour',
    targetId: 'affiliate_program_config',
    targetLabel: `Programme ${nextConfig.programEnabled ? 'ACTIF' : 'PAUSE'} · Seuil ${nextConfig.minWithdrawalAmountFcfa} FCFA`,
    details: summarizeCfg(nextConfig),
  });

  appendAffiliateAdminAuditLog({
    category: 'config',
    actionType: 'program_settings_updated',
    actionLabel: 'Paramètres du programme SANDRINO AFFILIATION modifiés',
    targetType: 'program_config',
    targetId: 'affiliate_program_config',
    targetLabel: 'Paramètres du programme affiliation',
    previousValue: summarizeCfg(prevConfig),
    newValue: summarizeCfg(nextConfig),
    adminEmail: cleanAdminEmail,
    createdAt: nowIso,
  });

  return nextConfig;
}

export function upsertAffiliateOfferRuleByAdmin(params: {
  adminEmail: string;
  targetType: Exclude<AffiliateLinkTargetType, 'general'>;
  targetId: string;
  eligible: boolean;
  useCustomCommission?: boolean;
  commissionMode?: AffiliateCommissionMode;
  commissionValue?: number;
  promotionConditions?: string;
}): AffiliateOfferRule {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError('Accès administrateur requis.', 403);
  }

  const targetType = params.targetType;
  const cleanTargetId = String(params.targetId || '').trim();
  if (!['product', 'service', 'subscription'].includes(targetType) || !cleanTargetId) {
    throw new AffiliationEngineError('Offre cible invalide.', 400);
  }

  const snapshot = catalogProvider();
  const offerLabel =
    targetType === 'product'
      ? snapshot.products.find((p) => p.id === cleanTargetId)?.name
      : targetType === 'service'
        ? snapshot.services.find((s) => s.id === cleanTargetId)?.title
        : snapshot.plans.find((pl) => pl.id === cleanTargetId)?.name;

  if (!offerLabel) {
    throw new AffiliationEngineError('Offre introuvable dans le catalogue SANDRINO.', 404);
  }

  const useCustom = Boolean(params.useCustomCommission);
  const mode: AffiliateCommissionMode =
    params.commissionMode === 'fixed' ? 'fixed' : 'percentage';
  let value: number | undefined;
  if (useCustom) {
    const n = Number(params.commissionValue);
    if (!Number.isFinite(n) || n < 0 || (mode === 'percentage' && n > 90) || n > 1_000_000) {
      throw new AffiliationEngineError(
        mode === 'percentage'
          ? 'Le taux personnalisé doit être compris entre 0% et 90%.'
          : 'Le montant fixe personnalisé doit être positif (max 1 000 000 FCFA).',
        400
      );
    }
    value = mode === 'percentage' ? Math.round(n * 100) / 100 : Math.round(n);
  }

  const nowIso = new Date().toISOString();
  const cleanAdminEmail = normalizeEmail(params.adminEmail);
  const key = makeOfferRuleKey(targetType, cleanTargetId);
  const prevRule = affiliateRulesStore.find((r) => r.key === key);

  const nextPromotionConditions =
    params.promotionConditions !== undefined
      ? String(params.promotionConditions || '').trim().slice(0, 600) || undefined
      : prevRule?.promotionConditions;

  const rule: AffiliateOfferRule = {
    key,
    targetType,
    targetId: cleanTargetId,
    eligible: Boolean(params.eligible),
    useCustomCommission: useCustom,
    commissionMode: useCustom ? mode : undefined,
    commissionValue: useCustom ? value : undefined,
    promotionConditions: nextPromotionConditions,
    updatedAt: nowIso,
    updatedBy: cleanAdminEmail,
  };

  const idx = affiliateRulesStore.findIndex((r) => r.key === key);
  if (idx >= 0) {
    affiliateRulesStore[idx] = rule;
  } else {
    affiliateRulesStore = [rule, ...affiliateRulesStore];
  }
  writeJsonStore(AFFILIATE_RULES_FILE, affiliateRulesStore);

  const summarizeRule = (r?: AffiliateOfferRule) => {
    if (!r) return 'Barème global par défaut (éligible)';
    const elig = r.eligible ? 'Éligible' : 'Exclu';
    const rate = r.useCustomCommission
      ? `${r.commissionValue ?? 0} (${r.commissionMode === 'fixed' ? 'FCFA fixe' : '%'})`
      : 'Barème global';
    const cond = r.promotionConditions ? ` · Cond: ${r.promotionConditions}` : '';
    return `${elig} · ${rate}${cond}`;
  };

  const historyRec: AffiliateRuleHistoryRecord = {
    id: `affrhist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    scope: 'offer_rule',
    targetKey: key,
    targetLabel: offerLabel,
    previousSummary: summarizeRule(prevRule),
    newSummary: summarizeRule(rule),
    adminEmail: cleanAdminEmail,
    createdAt: nowIso,
  };
  affiliateRuleHistoryStore = [historyRec, ...affiliateRuleHistoryStore].slice(0, 1000);
  writeJsonStore(AFFILIATE_RULE_HISTORY_FILE, affiliateRuleHistoryStore);

  recordAdminDocsAction({
    adminEmail: cleanAdminEmail,
    category: 'finance',
    action: rule.eligible
      ? `Offre activée pour l’affiliation (${key})`
      : `Offre exclue de l’affiliation (${key})`,
    targetId: cleanTargetId,
    targetLabel: offerLabel,
    details: summarizeRule(rule),
  });

  appendAffiliateAdminAuditLog({
    category: 'offer',
    actionType: 'offer_rule_updated',
    actionLabel: rule.eligible
      ? `Règle d’offre mise à jour : ${offerLabel}`
      : `Offre exclue de l’affiliation : ${offerLabel}`,
    targetType: 'offer',
    targetId: key,
    targetLabel: offerLabel,
    previousValue: summarizeRule(prevRule),
    newValue: summarizeRule(rule),
    adminEmail: cleanAdminEmail,
    createdAt: nowIso,
  });

  return rule;
}

export function reviewAffiliateCommissionByAdmin(params: {
  commissionId: string;
  action: 'approve' | 'reject' | 'cancel' | 'release';
  reason?: string;
  adminEmail: string;
}): AffiliateCommissionRecord {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError(
      'Action interdite : seul un administrateur autorisé peut valider ou annuler une commission.',
      403
    );
  }

  const cleanId = String(params.commissionId || '').trim();
  const idx = affiliateCommissionsStore.findIndex((c) => c.id === cleanId);
  if (idx === -1) {
    throw new AffiliationEngineError('Commission introuvable.', 404);
  }

  const current = affiliateCommissionsStore[idx];
  const attribution = affiliateAttributionsStore.find(
    (a) => a.orderNumber === current.orderNumber
  );
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cleanAdminEmail = normalizeEmail(params.adminEmail);
  const cleanReason = String(params.reason || '').trim();

  if (params.action === 'approve') {
    if (
      current.status === 'validated' ||
      current.status === 'available' ||
      current.status === 'withdrawing' ||
      current.status === 'paid'
    ) {
      throw new AffiliationEngineError(
        'Cette commission a déjà été validée (double validation bloquée).',
        400
      );
    }
    if (
      current.status === 'cancelled' ||
      current.status === 'cancelled_refund' ||
      current.status === 'rejected'
    ) {
      throw new AffiliationEngineError(
        'Impossible de valider une commission annulée ou refusée.',
        400
      );
    }
    if (
      !current.paymentConfirmed ||
      attribution?.paymentStatus !== 'paid'
    ) {
      throw new AffiliationEngineError(
        'Validation bloquée : le paiement client de cette commande n’a pas encore été confirmé par l’administration.',
        400
      );
    }

    const safetyDays = Math.max(
      0,
      Math.floor(Number(affiliateConfigStore.commissionSafetyDelayDays) || 0)
    );
    const nextStatus: AffiliateCommissionStatus =
      safetyDays > 0 ? 'validated' : 'available';
    const availableAt = new Date(nowMs + safetyDays * 86_400_000).toISOString();

    const updated: AffiliateCommissionRecord = {
      ...current,
      status: nextStatus,
      validatedAt: nowIso,
      validatedBy: cleanAdminEmail,
      availableAt,
      rejectionReason: undefined,
      auditHistory: appendCommissionAudit(current, {
        action: nextStatus === 'validated' ? 'validated' : 'available',
        previousStatus: current.status,
        newStatus: nextStatus,
        previousAmountFcfa: current.commissionAmount,
        newAmountFcfa: current.commissionAmount,
        reason:
          safetyDays > 0
            ? `Commission validée · Disponible après délai de sécurité (${safetyDays} jour(s))`
            : 'Commission validée et immédiatement disponible pour retrait',
        actorRole: 'admin',
        actorEmail: cleanAdminEmail,
        createdAt: nowIso,
      }),
      updatedAt: nowIso,
    };

    affiliateCommissionsStore[idx] = updated;
    writeJsonStore(AFFILIATE_COMMISSIONS_FILE, affiliateCommissionsStore);

    addServerMemberNotification({
      userId: updated.affiliateUserId,
      type: 'affiliate_commission_validated',
      category: 'affiliation',
      title:
        nextStatus === 'available'
          ? `Commission disponible (+${updated.commissionAmount.toLocaleString('fr-FR')} FCFA)`
          : `Commission validée (+${updated.commissionAmount.toLocaleString('fr-FR')} FCFA)`,
      message:
        nextStatus === 'available'
          ? `Bonne nouvelle ! Votre commission de ${updated.commissionAmount.toLocaleString('fr-FR')} FCFA pour « ${updated.targetName} » (${updated.orderNumber}) est validée et disponible.`
          : `Votre commission de ${updated.commissionAmount.toLocaleString('fr-FR')} FCFA pour « ${updated.targetName} » (${updated.orderNumber}) a été validée et sera disponible après le délai de sécurité (${safetyDays} j).`,
      dedupeKey: `member:affiliate-comm-val:${updated.id}`,
    });

    recordAdminDocsAction({
      adminEmail: cleanAdminEmail,
      category: 'finance',
      action: `Commission affilié validée (${updated.commissionAmount.toLocaleString('fr-FR')} FCFA → ${nextStatus})`,
      targetId: updated.id,
      targetLabel: `${updated.referralCode} · ${updated.targetName} (${updated.orderNumber})`,
    });

    appendAffiliateAdminAuditLog({
      category: 'commission',
      actionType: 'commission_validated',
      actionLabel: `Commission validée (${nextStatus})`,
      targetType: 'commission',
      targetId: updated.id,
      targetLabel: `${updated.orderNumber} · ${updated.targetName} (${updated.referralCode})`,
      previousValue: `${current.status} (${current.commissionAmount.toLocaleString('fr-FR')} FCFA)`,
      newValue: `${nextStatus} (${updated.commissionAmount.toLocaleString('fr-FR')} FCFA)`,
      adminEmail: cleanAdminEmail,
      createdAt: nowIso,
    });

    return updated;
  }

  if (params.action === 'release') {
    if (current.status !== 'validated') {
      throw new AffiliationEngineError(
        'Seule une commission au statut « Validée » (en délai de sécurité) peut être débloquée.',
        400
      );
    }
    const updated: AffiliateCommissionRecord = {
      ...current,
      status: 'available',
      availableAt: nowIso,
      auditHistory: appendCommissionAudit(current, {
        action: 'available',
        previousStatus: 'validated',
        newStatus: 'available',
        previousAmountFcfa: current.commissionAmount,
        newAmountFcfa: current.commissionAmount,
        reason: cleanReason || 'Déblocage anticipé par l’administration',
        actorRole: 'admin',
        actorEmail: cleanAdminEmail,
        createdAt: nowIso,
      }),
      updatedAt: nowIso,
    };
    affiliateCommissionsStore[idx] = updated;
    writeJsonStore(AFFILIATE_COMMISSIONS_FILE, affiliateCommissionsStore);
    appendAffiliateAdminAuditLog({
      category: 'commission',
      actionType: 'commission_released',
      actionLabel: 'Commission débloquée (disponible)',
      targetType: 'commission',
      targetId: updated.id,
      targetLabel: `${updated.orderNumber} · ${updated.targetName} (${updated.referralCode})`,
      previousValue: 'validated',
      newValue: 'available',
      reason: cleanReason || undefined,
      adminEmail: cleanAdminEmail,
      createdAt: nowIso,
    });
    return updated;
  }

  if (params.action === 'reject' || params.action === 'cancel') {
    if (current.status === 'paid') {
      throw new AffiliationEngineError(
        'Une commission déjà payée ne peut pas être simplement annulée ; utilisez un remboursement ou une correction avec régularisation.',
        400
      );
    }
    if (current.status === 'cancelled' || current.status === 'cancelled_refund') {
      throw new AffiliationEngineError('Cette commission est déjà annulée.', 400);
    }
    if (cleanReason.length < 3) {
      throw new AffiliationEngineError(
        'Un motif précis (au moins 3 caractères) est obligatoire pour refuser ou annuler une commission.',
        400
      );
    }

    const updated: AffiliateCommissionRecord = {
      ...current,
      originalCommissionAmount: current.originalCommissionAmount ?? current.commissionAmount,
      status: 'cancelled',
      validatedAt: nowIso,
      validatedBy: cleanAdminEmail,
      rejectionReason: cleanReason,
      auditHistory: appendCommissionAudit(current, {
        action: 'cancelled',
        previousStatus: current.status,
        newStatus: 'cancelled',
        previousAmountFcfa: current.commissionAmount,
        newAmountFcfa: current.commissionAmount,
        reason: cleanReason,
        actorRole: 'admin',
        actorEmail: cleanAdminEmail,
        createdAt: nowIso,
      }),
      updatedAt: nowIso,
    };

    affiliateCommissionsStore[idx] = updated;
    writeJsonStore(AFFILIATE_COMMISSIONS_FILE, affiliateCommissionsStore);

    addServerMemberNotification({
      userId: updated.affiliateUserId,
      type: 'affiliate_commission_rejected',
      category: 'affiliation',
      title: `Commission annulée (${updated.orderNumber})`,
      message: `La commission liée à « ${updated.targetName} » (${updated.orderNumber}) a été annulée. Motif : ${cleanReason}.`,
      dedupeKey: `member:affiliate-comm-rej:${updated.id}:${nowIso}`,
    });

    recordAdminDocsAction({
      adminEmail: cleanAdminEmail,
      category: 'finance',
      action: `Commission affilié annulée (${updated.orderNumber})`,
      targetId: updated.id,
      targetLabel: `${updated.referralCode} · ${updated.targetName}`,
      reason: cleanReason,
    });

    appendAffiliateAdminAuditLog({
      category: 'commission',
      actionType: params.action === 'reject' ? 'commission_rejected' : 'commission_cancelled',
      actionLabel:
        params.action === 'reject' ? 'Commission refusée' : 'Commission annulée',
      targetType: 'commission',
      targetId: updated.id,
      targetLabel: `${updated.orderNumber} · ${updated.targetName} (${updated.referralCode})`,
      previousValue: `${current.status} (${current.commissionAmount.toLocaleString('fr-FR')} FCFA)`,
      newValue: 'cancelled',
      reason: cleanReason,
      adminEmail: cleanAdminEmail,
      createdAt: nowIso,
    });

    return updated;
  }

  throw new AffiliationEngineError('Action invalide sur commission.', 400);
}

export function correctAffiliateCommissionByAdmin(params: {
  commissionId: string;
  newCommissionAmountFcfa: number;
  reason: string;
  adminEmail: string;
}): {
  commission: AffiliateCommissionRecord;
  adjustment?: AffiliateLedgerAdjustmentRecord;
} {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError(
      'Action interdite : seul un administrateur autorisé peut corriger une commission.',
      403
    );
  }

  const cleanId = String(params.commissionId || '').trim();
  const idx = affiliateCommissionsStore.findIndex((c) => c.id === cleanId);
  if (idx === -1) {
    throw new AffiliationEngineError('Commission introuvable.', 404);
  }

  const cleanReason = String(params.reason || '').trim();
  if (cleanReason.length < 3) {
    throw new AffiliationEngineError(
      'Un motif précis (au moins 3 caractères) est obligatoire pour corriger une commission.',
      400
    );
  }

  const nextAmount = Math.round(Number(params.newCommissionAmountFcfa));
  if (!Number.isFinite(nextAmount) || nextAmount < 0 || nextAmount > 50_000_000) {
    throw new AffiliationEngineError(
      'Le nouveau montant de commission doit être un entier FCFA positif ou nul.',
      400
    );
  }

  const current = affiliateCommissionsStore[idx];
  const prevAmount = current.commissionAmount;
  const origAmount = current.originalCommissionAmount ?? prevAmount;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cleanAdminEmail = normalizeEmail(params.adminEmail);

  let adjustment: AffiliateLedgerAdjustmentRecord | undefined;
  if (current.status === 'paid') {
    if (nextAmount < prevAmount) {
      const diff = prevAmount - nextAmount;
      adjustment = {
        id: `affadj-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
        commissionId: current.id,
        orderNumber: current.orderNumber,
        affiliateId: current.affiliateId,
        affiliateUserId: current.affiliateUserId,
        targetName: current.targetName,
        adjustmentAmountFcfa: -diff,
        reason: `Correction manuelle sur commission payée (${prevAmount.toLocaleString('fr-FR')} → ${nextAmount.toLocaleString('fr-FR')} FCFA) : ${cleanReason}`,
        type: 'admin_correction_clawback',
        adminEmail: cleanAdminEmail,
        createdAt: nowIso,
      };
      affiliateAdjustmentsStore = [adjustment, ...affiliateAdjustmentsStore].slice(0, 5000);
      writeJsonStore(AFFILIATE_ADJUSTMENTS_FILE, affiliateAdjustmentsStore);
    }

    const updatedPaid: AffiliateCommissionRecord = {
      ...current,
      originalCommissionAmount: origAmount,
      auditHistory: appendCommissionAudit(current, {
        action: 'corrected',
        previousStatus: 'paid',
        newStatus: 'paid',
        previousAmountFcfa: prevAmount,
        newAmountFcfa: nextAmount,
        reason: `Historique de paiement préservé · ${cleanReason}`,
        actorRole: 'admin',
        actorEmail: cleanAdminEmail,
        createdAt: nowIso,
      }),
      updatedAt: nowIso,
    };
    affiliateCommissionsStore[idx] = updatedPaid;
    writeJsonStore(AFFILIATE_COMMISSIONS_FILE, affiliateCommissionsStore);
    return { commission: updatedPaid, adjustment };
  }

  const updated: AffiliateCommissionRecord = {
    ...current,
    originalCommissionAmount: origAmount,
    commissionAmount: nextAmount,
    auditHistory: appendCommissionAudit(current, {
      action: 'corrected',
      previousStatus: current.status,
      newStatus: current.status,
      previousAmountFcfa: prevAmount,
      newAmountFcfa: nextAmount,
      reason: cleanReason,
      actorRole: 'admin',
      actorEmail: cleanAdminEmail,
      createdAt: nowIso,
    }),
    updatedAt: nowIso,
  };

  affiliateCommissionsStore[idx] = updated;
  writeJsonStore(AFFILIATE_COMMISSIONS_FILE, affiliateCommissionsStore);

  recordAdminDocsAction({
    adminEmail: cleanAdminEmail,
    category: 'finance',
    action: `Commission corrigée (${prevAmount.toLocaleString('fr-FR')} → ${nextAmount.toLocaleString('fr-FR')} FCFA)`,
    targetId: updated.id,
    targetLabel: `${updated.referralCode} · ${updated.orderNumber}`,
    reason: cleanReason,
  });

  appendAffiliateAdminAuditLog({
    category: 'commission',
    actionType: 'commission_corrected',
    actionLabel: 'Montant de commission corrigé',
    targetType: 'commission',
    targetId: updated.id,
    targetLabel: `${updated.orderNumber} · ${updated.targetName} (${updated.referralCode})`,
    previousValue: `${prevAmount.toLocaleString('fr-FR')} FCFA`,
    newValue: `${nextAmount.toLocaleString('fr-FR')} FCFA`,
    reason: cleanReason,
    adminEmail: cleanAdminEmail,
    createdAt: nowIso,
  });

  return { commission: updated };
}

export function getMemberAffiliationPart4Data(userId: string): MemberAffiliatePart4Payload {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) {
    throw new AffiliationEngineError('Connexion requise.', 401);
  }

  promoteMatureValidatedCommissions();

  const dossier = affiliationsStore.find((d) => d.userId === cleanUserId) || null;
  const status: AffiliateStatus = dossier ? dossier.status : 'not_registered';

  const myLinks = affiliateLinksStore.filter((l) => l.userId === cleanUserId);
  const totalClicks = myLinks.reduce((sum, l) => sum + l.clicksCount, 0);
  const validClicks = myLinks.reduce((sum, l) => sum + l.validClicksCount, 0);

  const myCommissions = affiliateCommissionsStore
    .filter((c) => c.affiliateUserId === cleanUserId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const myAdjustments = affiliateAdjustmentsStore
    .filter((a) => a.affiliateUserId === cleanUserId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const myAttributions = affiliateAttributionsStore
    .filter((a) => a.affiliateUserId === cleanUserId)
    .sort((a, b) => b.attributedAt.localeCompare(a.attributedAt));

  const myWithdrawals = affiliateWithdrawalsStore.filter(
    (w) => w.affiliateUserId === cleanUserId
  );
  const walletSummary = computeWalletSummary(myCommissions, myAdjustments, myWithdrawals);

  // Vue "Mes ventes" strictement anonymisée (ZÉRO email/téléphone/nom acheteur)
  const sales: MemberAffiliateSaleSummary[] = myAttributions.map((attr) => {
    const orderComms = myCommissions.filter((c) => c.orderNumber === attr.orderNumber);
    const commissionTotalAmount = orderComms.reduce((s, c) => s + c.commissionAmount, 0);
    const paymentStatus: AffiliateOrderPaymentStatus = attr.paymentStatus || 'payment_declared';

    let commissionStatusSummary: AffiliateCommissionStatus | 'ineligible' = 'ineligible';
    if (orderComms.length > 0) {
      if (orderComms.some((c) => c.status === 'paid')) {
        commissionStatusSummary = 'paid';
      } else if (orderComms.some((c) => c.status === 'withdrawing')) {
        commissionStatusSummary = 'withdrawing';
      } else if (orderComms.some((c) => c.status === 'available')) {
        commissionStatusSummary = 'available';
      } else if (orderComms.some((c) => c.status === 'validated')) {
        commissionStatusSummary = 'validated';
      } else if (orderComms.some((c) => c.status === 'awaiting_validation')) {
        commissionStatusSummary = 'awaiting_validation';
      } else if (orderComms.some((c) => c.status === 'pending_payment')) {
        commissionStatusSummary = 'pending_payment';
      } else if (orderComms.some((c) => c.status === 'cancelled_refund')) {
        commissionStatusSummary = 'cancelled_refund';
      } else if (orderComms.some((c) => c.status === 'rejected')) {
        commissionStatusSummary = 'rejected';
      } else {
        commissionStatusSummary = 'cancelled';
      }
    }

    return {
      attributionId: attr.id,
      orderNumber: attr.orderNumber,
      referralCode: attr.referralCode,
      linkId: attr.linkId,
      itemsSummary: attr.itemsSummary || 'Commande SANDRINO',
      totalAmount: Number(attr.totalAmount) || 0,
      paymentStatus,
      commissionTotalAmount,
      commissionStatusSummary,
      initialClickAt: attr.initialClickAt,
      attributedAt: attr.attributedAt,
      paymentConfirmedAt: attr.paymentConfirmedAt,
    };
  });

  const pendingPaymentSalesCount = sales.filter((s) => s.paymentStatus === 'pending_payment').length;
  const verifyingSalesCount = sales.filter(
    (s) => s.paymentStatus === 'payment_declared' || s.paymentStatus === 'payment_verifying'
  ).length;
  const paidSalesCount = sales.filter((s) => s.paymentStatus === 'paid').length;
  const cancelledRefundedSalesCount = sales.filter(
    (s) =>
      s.paymentStatus === 'rejected' ||
      s.paymentStatus === 'cancelled' ||
      s.paymentStatus === 'refunded'
  ).length;
  const pendingSalesCount = pendingPaymentSalesCount + verifyingSalesCount;
  const rejectedSalesCount = cancelledRefundedSalesCount;

  const pendingPaymentCommissionFcfa = myCommissions
    .filter((c) => c.status === 'pending_payment')
    .reduce((s, c) => s + c.commissionAmount, 0);
  const awaitingValidationCommissionFcfa = walletSummary.awaitingValidationFcfa;
  const validatedCommissionFcfa = walletSummary.validatedFcfa;
  const availableCommissionFcfa = walletSummary.availableFcfa;
  const paidCommissionFcfa = walletSummary.paidFcfa;
  const rejectedCommissionFcfa = walletSummary.cancelledFcfa;

  const conversionRate =
    validClicks > 0 ? Math.round((paidSalesCount / validClicks) * 1000) / 10 : 0;

  const isEarnedStatus = (st: AffiliateCommissionStatus) =>
    st === 'validated' || st === 'available' || st === 'withdrawing' || st === 'paid';

  const offerAgg = new Map<
    string,
    {
      targetType: Exclude<AffiliateLinkTargetType, 'general'>;
      targetId: string;
      targetName: string;
      salesCount: number;
      commissionFcfa: number;
    }
  >();
  for (const comm of myCommissions) {
    const key = `${comm.targetType}:${comm.targetId}`;
    const prev = offerAgg.get(key) || {
      targetType: comm.targetType,
      targetId: comm.targetId,
      targetName: comm.targetName,
      salesCount: 0,
      commissionFcfa: 0,
    };
    prev.salesCount += 1;
    if (isEarnedStatus(comm.status)) {
      prev.commissionFcfa += comm.commissionAmount;
    }
    offerAgg.set(key, prev);
  }

  return {
    status,
    config: affiliateConfigStore,
    stats: {
      totalClicks,
      validClicks,
      attributedSalesCount: sales.length,
      paidSalesCount,
      pendingSalesCount,
      pendingPaymentSalesCount,
      verifyingSalesCount,
      rejectedSalesCount,
      cancelledRefundedSalesCount,
      conversionRate,
      pendingPaymentCommissionFcfa,
      awaitingValidationCommissionFcfa,
      validatedCommissionFcfa,
      availableCommissionFcfa,
      paidCommissionFcfa,
      rejectedCommissionFcfa,
    },
    walletSummary,
    sales,
    commissions: myCommissions,
    adjustments: myAdjustments,
    topOffers: Array.from(offerAgg.values()).sort(
      (a, b) => b.commissionFcfa - a.commissionFcfa || b.salesCount - a.salesCount
    ),
  };
}

export function getAdminAffiliatePart4Overview(adminEmail: string): AdminAffiliatePart4Overview {
  if (!isAuthorizedAdminEmail(adminEmail)) {
    throw new AffiliationEngineError('Accès administrateur requis.', 403);
  }

  promoteMatureValidatedCommissions();

  const snapshot = catalogProvider();
  const dossierById = new Map(affiliationsStore.map((d) => [d.id, d]));
  const attrByOrderNumber = new Map(
    affiliateAttributionsStore.map((a) => [a.orderNumber, a])
  );
  const isEarnedStatus = (st: AffiliateCommissionStatus) =>
    st === 'validated' || st === 'available' || st === 'withdrawing' || st === 'paid';

  const offerCatalog: AdminAffiliateOfferCatalogRow[] = [];

  const pushCatalogRow = (
    targetType: Exclude<AffiliateLinkTargetType, 'general'>,
    targetId: string,
    targetName: string,
    category: string,
    price: number
  ) => {
    const key = makeOfferRuleKey(targetType, targetId);
    const customRule = affiliateRulesStore.find((r) => r.key === key);
    const rule = resolveOfferCommissionRule(targetType, targetId, price, 1);
    const matchingComms = affiliateCommissionsStore.filter(
      (c) => c.targetType === targetType && c.targetId === targetId
    );
    const matchingLinks = affiliateLinksStore.filter(
      (l) => l.targetType === targetType && l.targetId === targetId
    );
    const promoterMap = new Map<
      string,
      {
        affiliateId: string;
        fullName: string;
        referralCode: string;
        linksCount: number;
        clicksCount: number;
        salesCount: number;
      }
    >();
    for (const lnk of matchingLinks) {
      const owner = dossierById.get(lnk.affiliateId);
      const clickCount = affiliateClicksStore.filter(
        (cl) => cl.linkId === lnk.id && !cl.isSuspicious
      ).length;
      const cur = promoterMap.get(lnk.affiliateId) || {
        affiliateId: lnk.affiliateId,
        fullName: owner?.fullName || lnk.referralCode,
        referralCode: lnk.referralCode,
        linksCount: 0,
        clicksCount: 0,
        salesCount: 0,
      };
      cur.linksCount += 1;
      cur.clicksCount += clickCount;
      promoterMap.set(lnk.affiliateId, cur);
    }
    for (const c of matchingComms) {
      const owner = dossierById.get(c.affiliateId);
      const cur = promoterMap.get(c.affiliateId) || {
        affiliateId: c.affiliateId,
        fullName: owner?.fullName || c.referralCode,
        referralCode: c.referralCode,
        linksCount: 0,
        clicksCount: 0,
        salesCount: 0,
      };
      cur.salesCount += 1;
      promoterMap.set(c.affiliateId, cur);
    }

    offerCatalog.push({
      key,
      targetType,
      targetId,
      targetName,
      category,
      price,
      eligible: rule.eligible,
      useCustomCommission: rule.useCustomCommission,
      commissionMode: rule.commissionMode,
      commissionValue: rule.commissionValue,
      estimatedCommissionFcfa: rule.estimatedCommissionFcfa,
      commissionLabel: rule.commissionLabel,
      promotionConditions: customRule?.promotionConditions,
      promotingAffiliates: Array.from(promoterMap.values()).sort(
        (a, b) => b.salesCount - a.salesCount || b.clicksCount - a.clicksCount
      ),
      salesCount: matchingComms.length,
      validatedCommissionFcfa: matchingComms
        .filter((c) => isEarnedStatus(c.status))
        .reduce((s, c) => s + c.commissionAmount, 0),
    });
  };

  for (const p of snapshot.products) {
    pushCatalogRow('product', p.id, p.name, p.category || 'Boutique', Number(p.price) || 0);
  }
  for (const s of snapshot.services) {
    pushCatalogRow('service', s.id, s.title, s.category || 'Service', Number(s.price) || 0);
  }
  for (const pl of snapshot.plans.filter((pl) => pl.isActive && pl.price > 0)) {
    pushCatalogRow(
      'subscription',
      pl.id,
      `Abonnement ${pl.name}`,
      'SANDRINO DOCS',
      Number(pl.price) || 0
    );
  }

  const attributedSales: AdminAffiliateSaleRow[] = affiliateAttributionsStore
    .map((attr) => {
      const owner = dossierById.get(attr.affiliateId);
      const comms = affiliateCommissionsStore.filter((c) => c.orderNumber === attr.orderNumber);
      return {
        ...attr,
        paymentStatus: attr.paymentStatus || 'payment_declared',
        affiliateName: owner?.fullName || 'Affilié SANDRINO',
        affiliateEmail: owner?.email || '',
        commissionsCount: comms.length,
        commissionTotalFcfa: comms.reduce((s, c) => s + c.commissionAmount, 0),
        commissionStatuses: comms.map((c) => c.status),
      };
    })
    .sort((a, b) => b.attributedAt.localeCompare(a.attributedAt));

  const commissions: AdminAffiliateCommissionRow[] = affiliateCommissionsStore
    .map((comm) => {
      const owner = dossierById.get(comm.affiliateId);
      const attr = attrByOrderNumber.get(comm.orderNumber);
      return {
        ...comm,
        affiliateName: owner?.fullName || 'Affilié SANDRINO',
        affiliateEmail: owner?.email || '',
        orderPaymentStatus: attr?.paymentStatus,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const walletSummary = computeWalletSummary(
    affiliateCommissionsStore,
    affiliateAdjustmentsStore,
    affiliateWithdrawalsStore
  );

  const paidAttributedSales = attributedSales.filter((s) => s.paymentStatus === 'paid').length;
  const rejectedAttributedSales = attributedSales.filter(
    (s) =>
      s.paymentStatus === 'rejected' ||
      s.paymentStatus === 'cancelled' ||
      s.paymentStatus === 'refunded'
  ).length;
  const pendingAttributedSales = Math.max(
    0,
    attributedSales.length - paidAttributedSales - rejectedAttributedSales
  );
  const totalValidClicks = affiliateLinksStore.reduce((s, l) => s + l.validClicksCount, 0);

  const affAgg = new Map<
    string,
    {
      affiliateId: string;
      fullName: string;
      referralCode: string;
      salesCount: number;
      paidSalesCount: number;
      validatedCommissionFcfa: number;
    }
  >();
  for (const sale of attributedSales) {
    const prev = affAgg.get(sale.affiliateId) || {
      affiliateId: sale.affiliateId,
      fullName: sale.affiliateName,
      referralCode: sale.referralCode,
      salesCount: 0,
      paidSalesCount: 0,
      validatedCommissionFcfa: 0,
    };
    prev.salesCount += 1;
    if (sale.paymentStatus === 'paid') prev.paidSalesCount += 1;
    affAgg.set(sale.affiliateId, prev);
  }
  for (const comm of commissions) {
    if (isEarnedStatus(comm.status)) {
      const prev = affAgg.get(comm.affiliateId);
      if (prev) prev.validatedCommissionFcfa += comm.commissionAmount;
    }
  }

  const offerAgg = new Map<
    string,
    {
      targetType: Exclude<AffiliateLinkTargetType, 'general'>;
      targetId: string;
      targetName: string;
      salesCount: number;
      volumeFcfa: number;
      validatedCommissionFcfa: number;
    }
  >();
  for (const comm of commissions) {
    const key = `${comm.targetType}:${comm.targetId}`;
    const prev = offerAgg.get(key) || {
      targetType: comm.targetType,
      targetId: comm.targetId,
      targetName: comm.targetName,
      salesCount: 0,
      volumeFcfa: 0,
      validatedCommissionFcfa: 0,
    };
    prev.salesCount += 1;
    prev.volumeFcfa += comm.orderAmount;
    if (isEarnedStatus(comm.status)) {
      prev.validatedCommissionFcfa += comm.commissionAmount;
    }
    offerAgg.set(key, prev);
  }

  return {
    config: affiliateConfigStore,
    offerCatalog,
    attributedSales,
    commissions,
    adjustments: [...affiliateAdjustmentsStore].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    ruleHistory: [...affiliateRuleHistoryStore].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    walletSummary,
    stats: {
      totalOfferCount: offerCatalog.length,
      eligibleOfferCount: offerCatalog.filter((o) => o.eligible).length,
      totalAttributedSales: attributedSales.length,
      paidAttributedSales,
      pendingAttributedSales,
      rejectedAttributedSales,
      attributedSalesVolumeFcfa: attributedSales.reduce(
        (s, a) => s + (Number(a.totalAmount) || 0),
        0
      ),
      paidSalesVolumeFcfa: attributedSales
        .filter((a) => a.paymentStatus === 'paid')
        .reduce((s, a) => s + (Number(a.totalAmount) || 0), 0),
      pendingPaymentCommissionsFcfa: commissions
        .filter((c) => c.status === 'pending_payment')
        .reduce((s, c) => s + c.commissionAmount, 0),
      awaitingValidationCommissionsFcfa: walletSummary.awaitingValidationFcfa,
      validatedCommissionsFcfa: walletSummary.validatedFcfa,
      availableCommissionsFcfa: walletSummary.availableFcfa,
      withdrawingCommissionsFcfa: walletSummary.reservedWithdrawingFcfa,
      paidCommissionsFcfa: walletSummary.paidFcfa,
      rejectedCommissionsFcfa: walletSummary.cancelledFcfa,
      negativeAdjustmentsFcfa: walletSummary.negativeAdjustmentsFcfa,
      totalCommissionsCount: commissions.length,
      awaitingValidationCount: commissions.filter((c) => c.status === 'awaiting_validation')
        .length,
      validatedCount: commissions.filter((c) => c.status === 'validated').length,
      availableCount: commissions.filter((c) => c.status === 'available').length,
      conversionRatePercent:
        totalValidClicks > 0
          ? Math.round((paidAttributedSales / totalValidClicks) * 1000) / 10
          : 0,
    },
    topAffiliates: Array.from(affAgg.values())
      .sort(
        (a, b) => b.validatedCommissionFcfa - a.validatedCommissionFcfa || b.salesCount - a.salesCount
      )
      .slice(0, 10),
    topOffers: Array.from(offerAgg.values())
      .sort(
        (a, b) => b.validatedCommissionFcfa - a.validatedCommissionFcfa || b.salesCount - a.salesCount
      )
      .slice(0, 10),
  };
}

// ==========================================
// PARTIE 7 : TABLEAU DE BORD, STATISTIQUES, OBJECTIFS & CLASSEMENT
// ==========================================

function normalizePart7Period(raw?: string): AffiliateStatsPeriodPreset {
  const clean = String(raw || '30d').trim().toLowerCase();
  if (
    clean === 'today' ||
    clean === '7d' ||
    clean === '30d' ||
    clean === 'this_month' ||
    clean === 'last_month' ||
    clean === 'custom' ||
    clean === 'all'
  ) {
    return clean;
  }
  return '30d';
}

function normalizePart7Granularity(raw?: string): AffiliateStatsGranularity {
  const clean = String(raw || 'day').trim().toLowerCase();
  if (clean === 'week' || clean === 'month') return clean;
  return 'day';
}

function normalizeLeaderboardSortBy(raw?: string): AffiliateLeaderboardSortBy {
  const clean = String(raw || 'confirmed_sales_amount').trim().toLowerCase();
  if (
    clean === 'confirmed_sales_count' ||
    clean === 'confirmed_sales_amount' ||
    clean === 'commissions_generated'
  ) {
    return clean;
  }
  return 'confirmed_sales_amount';
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
}

function endOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999)
  );
}

function resolvePart7PeriodRange(
  period: AffiliateStatsPeriodPreset,
  startDate?: string,
  endDate?: string
): {
  rangeStartMs: number | null;
  rangeEndMs: number | null;
  rangeStartIso?: string;
  rangeEndIso?: string;
} {
  const now = new Date();
  if (period === 'all') {
    return { rangeStartMs: null, rangeEndMs: null };
  }
  if (period === 'today') {
    const start = startOfUtcDay(now);
    const end = endOfUtcDay(now);
    return {
      rangeStartMs: start.getTime(),
      rangeEndMs: end.getTime(),
      rangeStartIso: start.toISOString(),
      rangeEndIso: end.toISOString(),
    };
  }
  if (period === '7d') {
    const startBase = new Date(now.getTime() - 6 * 86_400_000);
    const start = startOfUtcDay(startBase);
    const end = endOfUtcDay(now);
    return {
      rangeStartMs: start.getTime(),
      rangeEndMs: end.getTime(),
      rangeStartIso: start.toISOString(),
      rangeEndIso: end.toISOString(),
    };
  }
  if (period === '30d') {
    const startBase = new Date(now.getTime() - 29 * 86_400_000);
    const start = startOfUtcDay(startBase);
    const end = endOfUtcDay(now);
    return {
      rangeStartMs: start.getTime(),
      rangeEndMs: end.getTime(),
      rangeStartIso: start.toISOString(),
      rangeEndIso: end.toISOString(),
    };
  }
  if (period === 'this_month') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
    const end = endOfUtcDay(now);
    return {
      rangeStartMs: start.getTime(),
      rangeEndMs: end.getTime(),
      rangeStartIso: start.toISOString(),
      rangeEndIso: end.toISOString(),
    };
  }
  if (period === 'last_month') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0, 23, 59, 59, 999));
    return {
      rangeStartMs: start.getTime(),
      rangeEndMs: end.getTime(),
      rangeStartIso: start.toISOString(),
      rangeEndIso: end.toISOString(),
    };
  }

  // custom
  const rawStart = String(startDate || '').trim();
  const rawEnd = String(endDate || '').trim();
  if (!rawStart || !rawEnd) {
    throw new AffiliationEngineError(
      'Veuillez sélectionner une date de début et une date de fin pour la période personnalisée.',
      400
    );
  }
  const parsedStart = Date.parse(rawStart.length === 10 ? `${rawStart}T00:00:00.000Z` : rawStart);
  const parsedEnd = Date.parse(rawEnd.length === 10 ? `${rawEnd}T23:59:59.999Z` : rawEnd);
  if (!Number.isFinite(parsedStart) || !Number.isFinite(parsedEnd) || parsedStart > parsedEnd) {
    throw new AffiliationEngineError(
      'Période personnalisée invalide : la date de début doit précéder la date de fin.',
      400
    );
  }
  return {
    rangeStartMs: parsedStart,
    rangeEndMs: parsedEnd,
    rangeStartIso: new Date(parsedStart).toISOString(),
    rangeEndIso: new Date(parsedEnd).toISOString(),
  };
}

function isIsoInRange(
  iso: string | undefined,
  rangeStartMs: number | null,
  rangeEndMs: number | null
): boolean {
  if (!iso) return false;
  if (rangeStartMs === null && rangeEndMs === null) return true;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return false;
  if (rangeStartMs !== null && ts < rangeStartMs) return false;
  if (rangeEndMs !== null && ts > rangeEndMs) return false;
  return true;
}

function getBucketInfo(
  tsMs: number,
  granularity: AffiliateStatsGranularity
): {
  bucketKey: string;
  label: string;
  rangeStartIso: string;
  rangeEndIso: string;
  nextBucketStartMs: number;
} {
  const d = new Date(tsMs);
  if (granularity === 'month') {
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    const start = new Date(Date.UTC(y, m, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
    const nextStart = new Date(Date.UTC(y, m + 1, 1, 0, 0, 0, 0));
    const bucketKey = `${y}-${String(m + 1).padStart(2, '0')}`;
    const monthsFr = [
      'janv.',
      'févr.',
      'mars',
      'avr.',
      'mai',
      'juin',
      'juil.',
      'août',
      'sept.',
      'oct.',
      'nov.',
      'déc.',
    ];
    return {
      bucketKey,
      label: `${monthsFr[m]} ${y}`,
      rangeStartIso: start.toISOString(),
      rangeEndIso: end.toISOString(),
      nextBucketStartMs: nextStart.getTime(),
    };
  }

  if (granularity === 'week') {
    const dayStart = startOfUtcDay(d);
    const utcDay = dayStart.getUTCDay(); // 0=Sun..6=Sat
    const diffToMonday = (utcDay + 6) % 7;
    const monday = new Date(dayStart.getTime() - diffToMonday * 86_400_000);
    const sundayEnd = new Date(monday.getTime() + 6 * 86_400_000 + 86_399_999);
    const nextMonday = new Date(monday.getTime() + 7 * 86_400_000);
    const yyyy = monday.getUTCFullYear();
    const mm = String(monday.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(monday.getUTCDate()).padStart(2, '0');
    return {
      bucketKey: `${yyyy}-${mm}-${dd}`,
      label: `Sem. ${dd}/${mm}`,
      rangeStartIso: monday.toISOString(),
      rangeEndIso: sundayEnd.toISOString(),
      nextBucketStartMs: nextMonday.getTime(),
    };
  }

  // day
  const start = startOfUtcDay(d);
  const end = endOfUtcDay(d);
  const yyyy = start.getUTCFullYear();
  const mm = String(start.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(start.getUTCDate()).padStart(2, '0');
  return {
    bucketKey: `${yyyy}-${mm}-${dd}`,
    label: `${dd}/${mm}`,
    rangeStartIso: start.toISOString(),
    rangeEndIso: end.toISOString(),
    nextBucketStartMs: start.getTime() + 86_400_000,
  };
}

function isCommissionEligibleForTotalGenerated(status: AffiliateCommissionStatus): boolean {
  return (
    status !== 'cancelled' &&
    status !== 'cancelled_refund' &&
    status !== 'rejected' &&
    status !== 'pending_payment'
  );
}

function dedupeAttributionsByOrder(
  attrs: AffiliateOrderAttributionRecord[]
): AffiliateOrderAttributionRecord[] {
  const seen = new Set<string>();
  const result: AffiliateOrderAttributionRecord[] = [];
  for (const attr of attrs) {
    const key = attr.orderNumber || attr.orderId || attr.id;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(attr);
  }
  return result;
}

function computeNetOrderConfirmedAmountFcfa(attr: AffiliateOrderAttributionRecord): number {
  if (attr.paymentStatus !== 'paid') return 0;
  const total = Math.max(0, Math.round(Number(attr.totalAmount) || 0));
  const refunded = Math.max(0, Math.round(Number(attr.refundedAmount) || 0));
  return Math.max(0, total - refunded);
}

function computePart7KpisForSubset(
  clicks: AffiliateClickRecord[],
  attributionsRaw: AffiliateOrderAttributionRecord[],
  commissions: AffiliateCommissionRecord[],
  adjustments: AffiliateLedgerAdjustmentRecord[],
  scopeWithdrawals?: AffiliateWithdrawalRequestRecord[]
): AffiliatePart7KpiSummary {
  const attributions = dedupeAttributionsByOrder(attributionsRaw);
  const totalClicks = clicks.length;
  const validClicks = clicks.filter((c) => Boolean(c.isValidAttribution)).length;

  const visitorIds = new Set<string>();
  for (const clk of clicks) {
    if (clk.visitorToken && String(clk.visitorToken).trim()) {
      visitorIds.add(`vt:${String(clk.visitorToken).trim()}`);
    } else if (clk.technicalHash && String(clk.technicalHash).trim()) {
      visitorIds.add(`th:${String(clk.technicalHash).trim()}`);
    }
  }
  const uniqueVisitorsCount = visitorIds.size;
  const visitorsDataAvailable = totalClicks === 0 || uniqueVisitorsCount > 0;

  const attributedOrdersCount = attributions.length;
  const confirmedOrders = attributions.filter((a) => a.paymentStatus === 'paid');
  const confirmedSalesCount = confirmedOrders.length;
  const pendingPaymentOrdersCount = attributions.filter(
    (a) =>
      !a.paymentStatus ||
      a.paymentStatus === 'pending_payment' ||
      a.paymentStatus === 'payment_declared' ||
      a.paymentStatus === 'payment_verifying'
  ).length;
  const cancelledOrdersCount = attributions.filter(
    (a) =>
      a.paymentStatus === 'rejected' ||
      a.paymentStatus === 'cancelled' ||
      a.paymentStatus === 'refunded'
  ).length;

  const confirmedSalesVolumeFcfa = confirmedOrders.reduce(
    (sum, attr) => sum + computeNetOrderConfirmedAmountFcfa(attr),
    0
  );

  const conversionRatePercent =
    validClicks > 0
      ? Math.round((confirmedSalesCount / validClicks) * 1000) / 10
      : 0;

  const wallet = computeWalletSummary(commissions, adjustments, scopeWithdrawals);

  return {
    totalClicks,
    validClicks,
    uniqueVisitorsCount,
    visitorsDataAvailable,
    attributedOrdersCount,
    confirmedSalesCount,
    pendingPaymentOrdersCount,
    cancelledOrdersCount,
    conversionRatePercent,
    confirmedSalesVolumeFcfa,
    totalCommissionsGeneratedFcfa: wallet.totalGeneratedFcfa,
    awaitingValidationFcfa: wallet.awaitingValidationFcfa,
    validatedFcfa: wallet.validatedFcfa,
    availableFcfa: wallet.availableFcfa,
    netWithdrawableFcfa: wallet.netWithdrawableFcfa,
    paidFcfa: wallet.paidFcfa,
    cancelledCommissionsFcfa: wallet.cancelledFcfa,
    negativeAdjustmentsFcfa: wallet.negativeAdjustmentsFcfa,
  };
}

function buildPart7TimeSeries(params: {
  clicks: AffiliateClickRecord[];
  attributions: AffiliateOrderAttributionRecord[];
  commissions: AffiliateCommissionRecord[];
  granularity: AffiliateStatsGranularity;
  rangeStartMs: number | null;
  rangeEndMs: number | null;
}): { hasAnyActivityInRange: boolean; timeSeries: AffiliateTimeSeriesPoint[] } {
  const dedupedAttrs = dedupeAttributionsByOrder(params.attributions);
  const hasAnyActivityInRange =
    params.clicks.length > 0 || dedupedAttrs.length > 0 || params.commissions.length > 0;

  if (!hasAnyActivityInRange) {
    return { hasAnyActivityInRange: false, timeSeries: [] };
  }

  const bucketMap = new Map<string, AffiliateTimeSeriesPoint>();

  const ensureBucket = (tsMs: number) => {
    const info = getBucketInfo(tsMs, params.granularity);
    let existing = bucketMap.get(info.bucketKey);
    if (!existing) {
      existing = {
        bucketKey: info.bucketKey,
        label: info.label,
        rangeStartIso: info.rangeStartIso,
        rangeEndIso: info.rangeEndIso,
        clicks: 0,
        validClicks: 0,
        attributedOrders: 0,
        confirmedSales: 0,
        confirmedSalesVolumeFcfa: 0,
        commissionsGeneratedFcfa: 0,
      };
      bucketMap.set(info.bucketKey, existing);
    }
    return existing;
  };

  // Pré-remplir les intervalles bornés raisonnables pour une courbe continue (zéro réel)
  if (params.rangeStartMs !== null && params.rangeEndMs !== null) {
    const spanDays = Math.ceil((params.rangeEndMs - params.rangeStartMs) / 86_400_000);
    if (
      (params.granularity === 'day' && spanDays <= 95) ||
      (params.granularity === 'week' && spanDays <= 366) ||
      (params.granularity === 'month' && spanDays <= 1100)
    ) {
      let cursor = params.rangeStartMs;
      let guard = 0;
      while (cursor <= params.rangeEndMs && guard < 120) {
        ensureBucket(cursor);
        const info = getBucketInfo(cursor, params.granularity);
        cursor = info.nextBucketStartMs;
        guard += 1;
      }
    }
  }

  for (const clk of params.clicks) {
    const ts = Date.parse(clk.createdAt);
    if (!Number.isFinite(ts)) continue;
    const b = ensureBucket(ts);
    b.clicks += 1;
    if (clk.isValidAttribution) b.validClicks += 1;
  }

  for (const attr of dedupedAttrs) {
    const attrTs = Date.parse(attr.attributedAt || attr.createdAt);
    if (Number.isFinite(attrTs)) {
      const b = ensureBucket(attrTs);
      b.attributedOrders += 1;
    }
    if (attr.paymentStatus === 'paid') {
      const paidTs = Date.parse(attr.paymentConfirmedAt || attr.attributedAt || attr.createdAt);
      if (Number.isFinite(paidTs)) {
        const bPaid = ensureBucket(paidTs);
        bPaid.confirmedSales += 1;
        bPaid.confirmedSalesVolumeFcfa += computeNetOrderConfirmedAmountFcfa(attr);
      }
    }
  }

  for (const comm of params.commissions) {
    if (!isCommissionEligibleForTotalGenerated(comm.status)) continue;
    const ts = Date.parse(comm.paymentConfirmedAt || comm.createdAt);
    if (!Number.isFinite(ts)) continue;
    const b = ensureBucket(ts);
    b.commissionsGeneratedFcfa += Math.max(0, Math.round(Number(comm.commissionAmount) || 0));
  }

  const timeSeries = Array.from(bucketMap.values()).sort((a, b) =>
    a.bucketKey.localeCompare(b.bucketKey)
  );
  return { hasAnyActivityInRange: true, timeSeries };
}

function buildBestOffersBreakdown(
  clicks: AffiliateClickRecord[],
  attributionsRaw: AffiliateOrderAttributionRecord[],
  commissions: AffiliateCommissionRecord[]
): AffiliateOfferPerformanceRow[] {
  const attributions = dedupeAttributionsByOrder(attributionsRaw);
  const linkById = new Map(affiliateLinksStore.map((l) => [l.id, l]));
  const map = new Map<string, AffiliateOfferPerformanceRow>();

  const getOrCreate = (
    targetType: AffiliateOfferPerformanceRow['targetType'],
    targetId: string,
    targetName: string
  ) => {
    const key = `${targetType}:${targetId}`;
    let row = map.get(key);
    if (!row) {
      row = {
        targetType,
        targetId,
        targetName,
        clicksCount: 0,
        validClicksCount: 0,
        attributedOrdersCount: 0,
        confirmedSalesCount: 0,
        confirmedSalesVolumeFcfa: 0,
        commissionsGeneratedFcfa: 0,
      };
      map.set(key, row);
    }
    return row;
  };

  for (const clk of clicks) {
    const row = getOrCreate(
      clk.targetType || 'general',
      clk.targetId || 'home',
      clk.targetName || 'Lien général SANDRINO'
    );
    row.clicksCount += 1;
    if (clk.isValidAttribution) row.validClicksCount += 1;
  }

  for (const attr of attributions) {
    const isPaid = attr.paymentStatus === 'paid';
    const netOrderTotal = computeNetOrderConfirmedAmountFcfa(attr);
    const items = Array.isArray(attr.items) ? attr.items : [];

    if (items.length > 0) {
      const seenItemsInOrder = new Set<string>();
      const grossItemsSum = items.reduce(
        (s, it) => s + Math.max(0, Number(it.price) || 0) * Math.max(1, Number(it.quantity) || 1),
        0
      );
      for (const item of items) {
        const key = `${item.type}:${item.id}`;
        const row = getOrCreate(item.type, item.id, item.title || 'Offre SANDRINO');
        if (!seenItemsInOrder.has(key)) {
          row.attributedOrdersCount += 1;
          if (isPaid) row.confirmedSalesCount += 1;
          seenItemsInOrder.add(key);
        }
        if (isPaid) {
          const lineGross =
            Math.max(0, Number(item.price) || 0) * Math.max(1, Number(item.quantity) || 1);
          const ratio = grossItemsSum > 0 ? lineGross / grossItemsSum : 1 / items.length;
          row.confirmedSalesVolumeFcfa += Math.round(netOrderTotal * ratio);
        }
      }
    } else {
      const linked = linkById.get(attr.linkId);
      const tType = linked?.targetType || 'general';
      const tId = linked?.targetId || 'home';
      const tName = linked?.targetName || attr.itemsSummary || 'Offre SANDRINO';
      const row = getOrCreate(tType, tId, tName);
      row.attributedOrdersCount += 1;
      if (isPaid) {
        row.confirmedSalesCount += 1;
        row.confirmedSalesVolumeFcfa += netOrderTotal;
      }
    }
  }

  for (const comm of commissions) {
    if (!isCommissionEligibleForTotalGenerated(comm.status)) continue;
    const row = getOrCreate(comm.targetType, comm.targetId, comm.targetName);
    row.commissionsGeneratedFcfa += Math.max(0, Math.round(Number(comm.commissionAmount) || 0));
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      b.confirmedSalesVolumeFcfa - a.confirmedSalesVolumeFcfa ||
      b.commissionsGeneratedFcfa - a.commissionsGeneratedFcfa ||
      b.confirmedSalesCount - a.confirmedSalesCount ||
      b.clicksCount - a.clicksCount
  );
}

function buildMemberActivityHistory(
  clicks: AffiliateClickRecord[],
  attributionsRaw: AffiliateOrderAttributionRecord[],
  commissions: AffiliateCommissionRecord[],
  adjustments: AffiliateLedgerAdjustmentRecord[]
): AffiliateActivityHistoryItem[] {
  const events: AffiliateActivityHistoryItem[] = [];
  const attributions = dedupeAttributionsByOrder(attributionsRaw);

  for (const clk of clicks) {
    events.push({
      id: `act-clk-${clk.id}`,
      type: 'click',
      typeLabel: 'Clic enregistré',
      occurredAt: clk.createdAt,
      title: clk.targetName || 'Lien personnel SANDRINO',
      detail: clk.suspiciousReason
        ? `${clk.referralCode} · ${clk.suspiciousReason}`
        : `Code ${clk.referralCode}`,
      statusLabel: clk.isValidAttribution ? 'Clic valide' : 'Non comptabilisé',
      statusTone: clk.isValidAttribution ? 'neutral' : 'amber',
      referenceCode: clk.referralCode,
    });
  }

  for (const attr of attributions) {
    const netAmount =
      attr.paymentStatus === 'paid'
        ? computeNetOrderConfirmedAmountFcfa(attr)
        : Math.max(0, Math.round(Number(attr.totalAmount) || 0));

    if (attr.paymentStatus === 'paid') {
      events.push({
        id: `act-sale-paid-${attr.id}`,
        type: 'sale_confirmed',
        typeLabel: 'Vente confirmée',
        occurredAt: attr.paymentConfirmedAt || attr.attributedAt,
        title: attr.itemsSummary || 'Commande confirmée',
        detail: `Commande ${attr.orderNumber} · Paiement validé`,
        amountFcfa: netAmount,
        statusLabel: 'Confirmée',
        statusTone: 'emerald',
        referenceCode: attr.orderNumber,
      });
    } else {
      const isCancelled =
        attr.paymentStatus === 'rejected' ||
        attr.paymentStatus === 'cancelled' ||
        attr.paymentStatus === 'refunded';
      events.push({
        id: `act-sale-attr-${attr.id}`,
        type: 'order_attributed',
        typeLabel: 'Commande attribuée',
        occurredAt: attr.attributedAt,
        title: attr.itemsSummary || 'Commande attribuée',
        detail: `Commande ${attr.orderNumber} · Code ${attr.referralCode}`,
        amountFcfa: netAmount,
        statusLabel:
          attr.paymentStatus === 'refunded'
            ? 'Remboursée'
            : attr.paymentStatus === 'rejected' || attr.paymentStatus === 'cancelled'
              ? 'Annulée'
              : attr.paymentStatus === 'payment_verifying'
                ? 'Vérification paiement'
                : attr.paymentStatus === 'payment_declared'
                  ? 'Paiement déclaré'
                  : 'En attente paiement',
        statusTone: isCancelled ? 'red' : 'amber',
        referenceCode: attr.orderNumber,
      });
    }
  }

  for (const comm of commissions) {
    let type: AffiliateActivityHistoryItem['type'] = 'commission_created';
    let typeLabel = 'Commission générée';
    let statusLabel = 'En attente validation';
    let statusTone: AffiliateActivityHistoryItem['statusTone'] = 'blue';
    let occurredAt = comm.createdAt;

    if (comm.status === 'validated') {
      type = 'commission_validated';
      typeLabel = 'Commission validée';
      statusLabel = 'Délai de sécurité';
      statusTone = 'blue';
      occurredAt = comm.validatedAt || comm.updatedAt;
    } else if (comm.status === 'available' || comm.status === 'withdrawing') {
      type = 'commission_available';
      typeLabel = 'Commission disponible';
      statusLabel = comm.status === 'withdrawing' ? 'En cours de retrait' : 'Disponible retrait';
      statusTone = 'emerald';
      occurredAt = comm.availableAt || comm.validatedAt || comm.updatedAt;
    } else if (comm.status === 'paid') {
      type = 'commission_paid';
      typeLabel = 'Commission payée';
      statusLabel = 'Payée';
      statusTone = 'emerald';
      occurredAt = comm.paidAt || comm.updatedAt;
    } else if (comm.status === 'cancelled_refund') {
      type = 'commission_refunded';
      typeLabel = 'Commission annulée (remb.)';
      statusLabel = 'Remboursée';
      statusTone = 'purple';
      occurredAt = comm.updatedAt;
    } else if (comm.status === 'cancelled' || comm.status === 'rejected') {
      type = 'commission_cancelled';
      typeLabel = 'Commission annulée';
      statusLabel = 'Annulée';
      statusTone = 'red';
      occurredAt = comm.updatedAt;
    }

    events.push({
      id: `act-comm-${comm.id}`,
      type,
      typeLabel,
      occurredAt,
      title: comm.targetName,
      detail: `${comm.orderNumber} · ${
        comm.commissionMode === 'percentage'
          ? `${comm.commissionRateOrFixed}%`
          : 'Montant fixe'
      }`,
      amountFcfa: comm.commissionAmount,
      statusLabel,
      statusTone,
      referenceCode: comm.orderNumber,
    });

    const correctionEntries = (comm.auditHistory || []).filter(
      (a) => a.action === 'corrected' || a.action === 'partial_refund'
    );
    for (const corr of correctionEntries) {
      events.push({
        id: `act-comm-corr-${comm.id}-${corr.id}`,
        type: corr.action === 'partial_refund' ? 'commission_refunded' : 'commission_corrected',
        typeLabel:
          corr.action === 'partial_refund' ? 'Ajustement remboursement' : 'Commission ajustée',
        occurredAt: corr.createdAt,
        title: comm.targetName,
        detail: `${comm.orderNumber} · ${corr.reason || 'Mise à jour administrative'}`,
        amountFcfa: corr.newAmountFcfa,
        statusLabel: corr.action === 'partial_refund' ? 'Remboursement partiel' : 'Corrigée',
        statusTone: 'purple',
        referenceCode: comm.orderNumber,
      });
    }
  }

  for (const adj of adjustments) {
    events.push({
      id: `act-adj-${adj.id}`,
      type: 'adjustment',
      typeLabel: 'Ajustement grand livre',
      occurredAt: adj.createdAt,
      title: adj.targetName,
      detail: `${adj.orderNumber} · ${adj.reason}`,
      amountFcfa: adj.adjustmentAmountFcfa,
      statusLabel: 'Retenue appliquée',
      statusTone: 'red',
      referenceCode: adj.orderNumber,
    });
  }

  return events
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
    .slice(0, 300);
}

function formatPublicAffiliateDisplayName(dossier: AffiliateDossier): string {
  const custom = String(dossier.publicDisplayName || '').trim();
  if (custom) return custom.slice(0, 32);

  const parts = String(dossier.fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    const first = parts[0].slice(0, 14);
    const secondInitial = parts[1].charAt(0).toUpperCase();
    return `${first} ${secondInitial}.`;
  }
  if (parts.length === 1 && parts[0].length >= 2) {
    return parts[0].slice(0, 16);
  }
  return `Affilié ${dossier.referralCode || dossier.affiliateCodeId || 'SANDRINO'}`;
}

function buildAffiliateLeaderboard(params: {
  sortBy: AffiliateLeaderboardSortBy;
  rangeStartMs: number | null;
  rangeEndMs: number | null;
  viewerUserId?: string;
  includeAdminFields: boolean;
}): AffiliateLeaderboardEntry[] {
  const activeAffiliates = affiliationsStore.filter((d) =>
    params.includeAdminFields ? d.status !== 'pending' && d.status !== 'rejected' : d.status === 'active'
  );

  const rawRows: AffiliateLeaderboardEntry[] = [];
  for (const aff of activeAffiliates) {
    const affAttrs = dedupeAttributionsByOrder(
      affiliateAttributionsStore.filter(
        (a) =>
          a.affiliateId === aff.id &&
          a.paymentStatus === 'paid' &&
          isIsoInRange(a.paymentConfirmedAt || a.attributedAt, params.rangeStartMs, params.rangeEndMs)
      )
    );
    const affComms = affiliateCommissionsStore.filter(
      (c) =>
        c.affiliateId === aff.id &&
        isCommissionEligibleForTotalGenerated(c.status) &&
        isIsoInRange(c.paymentConfirmedAt || c.createdAt, params.rangeStartMs, params.rangeEndMs)
    );

    const confirmedSalesCount = affAttrs.length;
    const confirmedSalesVolumeFcfa = affAttrs.reduce(
      (s, a) => s + computeNetOrderConfirmedAmountFcfa(a),
      0
    );
    const commissionsGeneratedFcfa = affComms.reduce(
      (s, c) => s + Math.max(0, Math.round(Number(c.commissionAmount) || 0)),
      0
    );

    if (confirmedSalesCount === 0 && commissionsGeneratedFcfa === 0) {
      continue;
    }

    rawRows.push({
      rank: 0,
      displayName: params.includeAdminFields
        ? aff.fullName
        : formatPublicAffiliateDisplayName(aff),
      referralCode: aff.referralCode || aff.affiliateCodeId || 'SANDRINO',
      confirmedSalesCount,
      confirmedSalesVolumeFcfa,
      commissionsGeneratedFcfa,
      isSelf: params.viewerUserId ? aff.userId === params.viewerUserId : undefined,
      ...(params.includeAdminFields
        ? { affiliateId: aff.id, status: aff.status }
        : {}),
    });
  }

  rawRows.sort((a, b) => {
    if (params.sortBy === 'confirmed_sales_count') {
      return (
        b.confirmedSalesCount - a.confirmedSalesCount ||
        b.confirmedSalesVolumeFcfa - a.confirmedSalesVolumeFcfa ||
        b.commissionsGeneratedFcfa - a.commissionsGeneratedFcfa ||
        a.referralCode.localeCompare(b.referralCode)
      );
    }
    if (params.sortBy === 'commissions_generated') {
      return (
        b.commissionsGeneratedFcfa - a.commissionsGeneratedFcfa ||
        b.confirmedSalesVolumeFcfa - a.confirmedSalesVolumeFcfa ||
        b.confirmedSalesCount - a.confirmedSalesCount ||
        a.referralCode.localeCompare(b.referralCode)
      );
    }
    return (
      b.confirmedSalesVolumeFcfa - a.confirmedSalesVolumeFcfa ||
      b.confirmedSalesCount - a.confirmedSalesCount ||
      b.commissionsGeneratedFcfa - a.commissionsGeneratedFcfa ||
      a.referralCode.localeCompare(b.referralCode)
    );
  });

  return rawRows.slice(0, 30).map((row, index) => ({
    ...row,
    rank: index + 1,
  }));
}

function computeGoalProgressForUser(
  goal: AffiliatePersonalGoalRecord,
  kpis: AffiliatePart7KpiSummary
): AffiliatePersonalGoalProgress {
  let currentValue = 0;
  if (goal.metric === 'clicks') {
    currentValue = kpis.validClicks;
  } else if (goal.metric === 'confirmed_sales') {
    currentValue = kpis.confirmedSalesCount;
  } else if (goal.metric === 'commissions_fcfa') {
    currentValue = kpis.totalCommissionsGeneratedFcfa;
  }
  const target = Math.max(1, Math.round(goal.targetValue));
  const progressPercent = Math.min(100, Math.round((currentValue / target) * 100));
  return {
    ...goal,
    currentValue,
    progressPercent,
    achieved: currentValue >= target,
    isMotivationalOnly: true,
  };
}

export function getMemberAffiliatePart7Dashboard(params: {
  userId: string;
  period?: string;
  startDate?: string;
  endDate?: string;
  granularity?: string;
  sortBy?: string;
}): MemberAffiliatePart7DashboardPayload {
  const cleanUserId = String(params.userId || '').trim();
  if (!cleanUserId) {
    throw new AffiliationEngineError('Connexion requise.', 401);
  }

  promoteMatureValidatedCommissions();

  let dossier = affiliationsStore.find((d) => d.userId === cleanUserId) || null;
  if (!dossier) {
    throw new AffiliationEngineError(
      'Accès refusé : vous devez être affilié actif pour consulter le tableau de bord d’affiliation.',
      403
    );
  }
  if (dossier.status !== 'active') {
    throw new AffiliationEngineError(
      dossier.status === 'suspended'
        ? 'Votre compte affilié est suspendu : l’accès aux statistiques détaillées est restreint.'
        : dossier.status === 'pending'
          ? 'Votre demande d’affiliation est en attente de validation administrative.'
          : 'Seuls les affiliés actifs peuvent consulter ce tableau de bord.',
      403
    );
  }

  dossier = ensureActiveAffiliateHasCodesAndGeneralLink(dossier);

  const period = normalizePart7Period(params.period);
  const granularity = normalizePart7Granularity(params.granularity);
  const leaderboardSortBy = normalizeLeaderboardSortBy(params.sortBy);
  const { rangeStartMs, rangeEndMs, rangeStartIso, rangeEndIso } = resolvePart7PeriodRange(
    period,
    params.startDate,
    params.endDate
  );

  const memberClicks = affiliateClicksStore.filter(
    (c) =>
      c.affiliateUserId === cleanUserId &&
      isIsoInRange(c.createdAt, rangeStartMs, rangeEndMs)
  );
  const memberAttrs = affiliateAttributionsStore.filter(
    (a) =>
      a.affiliateUserId === cleanUserId &&
      isIsoInRange(a.attributedAt || a.createdAt, rangeStartMs, rangeEndMs)
  );
  const memberComms = affiliateCommissionsStore.filter(
    (c) =>
      c.affiliateUserId === cleanUserId &&
      isIsoInRange(c.paymentConfirmedAt || c.createdAt, rangeStartMs, rangeEndMs)
  );
  const memberAdjs = affiliateAdjustmentsStore.filter(
    (a) =>
      a.affiliateUserId === cleanUserId &&
      isIsoInRange(a.createdAt, rangeStartMs, rangeEndMs)
  );

  const memberWithdrawals = affiliateWithdrawalsStore.filter(
    (w) => w.affiliateUserId === cleanUserId
  );
  const kpis = computePart7KpisForSubset(
    memberClicks,
    memberAttrs,
    memberComms,
    memberAdjs,
    memberWithdrawals
  );
  const { hasAnyActivityInRange, timeSeries } = buildPart7TimeSeries({
    clicks: memberClicks,
    attributions: memberAttrs,
    commissions: memberComms,
    granularity,
    rangeStartMs,
    rangeEndMs,
  });

  const bestOffers = buildBestOffersBreakdown(memberClicks, memberAttrs, memberComms);
  const activityHistory = buildMemberActivityHistory(
    memberClicks,
    memberAttrs,
    memberComms,
    memberAdjs
  );

  const goalsEnabled = affiliateConfigStore.personalGoalsEnabled !== false;
  const goals = goalsEnabled
    ? affiliateGoalsStore
        .filter((g) => g.affiliateUserId === cleanUserId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((g) => computeGoalProgressForUser(g, kpis))
    : [];

  const leaderboardEnabled = affiliateConfigStore.publicLeaderboardEnabled !== false;
  const leaderboard = leaderboardEnabled
    ? buildAffiliateLeaderboard({
        sortBy: leaderboardSortBy,
        rangeStartMs,
        rangeEndMs,
        viewerUserId: cleanUserId,
        includeAdminFields: false,
      })
    : [];

  return {
    status: 'active',
    period,
    granularity,
    rangeStartIso,
    rangeEndIso,
    referralCode: dossier.referralCode || '',
    affiliateCodeId: dossier.affiliateCodeId || '',
    publicDisplayName: dossier.publicDisplayName,
    attributionWindowDays: affiliateConfigStore.attributionWindowDays,
    kpis,
    hasAnyActivityInRange,
    timeSeries,
    bestOffers,
    activityHistory,
    goalsEnabled,
    goals,
    leaderboardEnabled,
    leaderboardSortBy,
    leaderboard,
  };
}

export function upsertAffiliatePersonalGoal(params: {
  userId: string;
  goalId?: string;
  title: string;
  metric: AffiliateGoalMetric;
  targetValue: number;
  periodLabel?: string;
}): AffiliatePersonalGoalRecord {
  const cleanUserId = String(params.userId || '').trim();
  if (!cleanUserId) {
    throw new AffiliationEngineError('Connexion requise.', 401);
  }
  const dossier = affiliationsStore.find((d) => d.userId === cleanUserId);
  if (!dossier || dossier.status !== 'active') {
    throw new AffiliationEngineError(
      'Seuls les affiliés actifs peuvent gérer des objectifs personnels.',
      403
    );
  }
  if (affiliateConfigStore.personalGoalsEnabled === false) {
    throw new AffiliationEngineError(
      'La fonctionnalité Objectifs personnels est actuellement désactivée par l’administration.',
      403
    );
  }

  const cleanTitle = String(params.title || '').trim();
  if (cleanTitle.length < 2 || cleanTitle.length > 80) {
    throw new AffiliationEngineError(
      'Le libellé de l’objectif doit contenir entre 2 et 80 caractères.',
      400
    );
  }

  const metric: AffiliateGoalMetric =
    params.metric === 'clicks' || params.metric === 'confirmed_sales'
      ? params.metric
      : params.metric === 'commissions_fcfa'
        ? 'commissions_fcfa'
        : ('invalid' as any);
  if (!['clicks', 'confirmed_sales', 'commissions_fcfa'].includes(metric)) {
    throw new AffiliationEngineError('Type de métrique invalide.', 400);
  }

  const targetValue = Math.round(Number(params.targetValue));
  if (!Number.isFinite(targetValue) || targetValue <= 0 || targetValue > 100_000_000) {
    throw new AffiliationEngineError('La cible doit être un nombre entier strictement positif.', 400);
  }

  const periodLabel = params.periodLabel ? String(params.periodLabel).trim().slice(0, 40) : undefined;
  const nowIso = new Date().toISOString();
  const cleanGoalId = params.goalId ? String(params.goalId).trim() : '';

  if (cleanGoalId) {
    const idx = affiliateGoalsStore.findIndex((g) => g.id === cleanGoalId);
    if (idx === -1) {
      throw new AffiliationEngineError('Objectif introuvable.', 404);
    }
    if (affiliateGoalsStore[idx].affiliateUserId !== cleanUserId) {
      throw new AffiliationEngineError('Vous ne pouvez modifier que vos propres objectifs.', 403);
    }
    const updated: AffiliatePersonalGoalRecord = {
      ...affiliateGoalsStore[idx],
      title: cleanTitle,
      metric,
      targetValue,
      periodLabel,
      updatedAt: nowIso,
    };
    affiliateGoalsStore[idx] = updated;
    writeJsonStore(AFFILIATE_GOALS_FILE, affiliateGoalsStore);
    return updated;
  }

  const existingUserGoals = affiliateGoalsStore.filter((g) => g.affiliateUserId === cleanUserId);
  if (existingUserGoals.length >= 10) {
    throw new AffiliationEngineError(
      'Vous avez atteint la limite de 10 objectifs personnels simultanés.',
      400
    );
  }

  const created: AffiliatePersonalGoalRecord = {
    id: `affgoal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    affiliateId: dossier.id,
    affiliateUserId: cleanUserId,
    title: cleanTitle,
    metric,
    targetValue,
    periodLabel,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  affiliateGoalsStore = [created, ...affiliateGoalsStore];
  writeJsonStore(AFFILIATE_GOALS_FILE, affiliateGoalsStore);
  return created;
}

export function deleteAffiliatePersonalGoal(params: {
  userId: string;
  goalId: string;
}): { deleted: boolean } {
  const cleanUserId = String(params.userId || '').trim();
  const cleanGoalId = String(params.goalId || '').trim();
  if (!cleanUserId) {
    throw new AffiliationEngineError('Connexion requise.', 401);
  }
  const dossier = affiliationsStore.find((d) => d.userId === cleanUserId);
  if (!dossier || dossier.status !== 'active') {
    throw new AffiliationEngineError(
      'Seuls les affiliés actifs peuvent supprimer leurs objectifs.',
      403
    );
  }
  const existing = affiliateGoalsStore.find((g) => g.id === cleanGoalId);
  if (!existing) {
    throw new AffiliationEngineError('Objectif introuvable.', 404);
  }
  if (existing.affiliateUserId !== cleanUserId) {
    throw new AffiliationEngineError('Action interdite sur un objectif d’un autre membre.', 403);
  }

  affiliateGoalsStore = affiliateGoalsStore.filter((g) => g.id !== cleanGoalId);
  writeJsonStore(AFFILIATE_GOALS_FILE, affiliateGoalsStore);
  return { deleted: true };
}

export function updateAffiliatePublicDisplayName(params: {
  userId: string;
  publicDisplayName: string;
}): { publicDisplayName: string } {
  const cleanUserId = String(params.userId || '').trim();
  if (!cleanUserId) {
    throw new AffiliationEngineError('Connexion requise.', 401);
  }
  const idx = affiliationsStore.findIndex((d) => d.userId === cleanUserId);
  if (idx === -1 || affiliationsStore[idx].status !== 'active') {
    throw new AffiliationEngineError('Compte affilié actif requis.', 403);
  }

  const clean = String(params.publicDisplayName || '').trim().slice(0, 32);
  if (clean && (clean.includes('@') || /\d{6,}/.test(clean))) {
    throw new AffiliationEngineError(
      'Par confidentialité, le pseudonyme public ne doit pas contenir d’e-mail ni de numéro de téléphone.',
      400
    );
  }

  affiliationsStore[idx] = {
    ...affiliationsStore[idx],
    publicDisplayName: clean || undefined,
    updatedAt: new Date().toISOString(),
  };
  writeJsonStore(AFFILIATIONS_FILE, affiliationsStore);
  return { publicDisplayName: clean };
}

export function getAdminAffiliatePart7Overview(params: {
  adminEmail: string;
  period?: string;
  startDate?: string;
  endDate?: string;
  granularity?: string;
  sortBy?: string;
  affiliateId?: string;
}): AdminAffiliatePart7OverviewPayload {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError('Accès administrateur requis.', 403);
  }

  promoteMatureValidatedCommissions();

  const period = normalizePart7Period(params.period);
  const granularity = normalizePart7Granularity(params.granularity);
  const leaderboardSortBy = normalizeLeaderboardSortBy(params.sortBy);
  const { rangeStartMs, rangeEndMs, rangeStartIso, rangeEndIso } = resolvePart7PeriodRange(
    period,
    params.startDate,
    params.endDate
  );

  const periodClicks = affiliateClicksStore.filter((c) =>
    isIsoInRange(c.createdAt, rangeStartMs, rangeEndMs)
  );
  const periodAttrs = affiliateAttributionsStore.filter((a) =>
    isIsoInRange(a.attributedAt || a.createdAt, rangeStartMs, rangeEndMs)
  );
  const periodComms = affiliateCommissionsStore.filter((c) =>
    isIsoInRange(c.paymentConfirmedAt || c.createdAt, rangeStartMs, rangeEndMs)
  );
  const periodAdjs = affiliateAdjustmentsStore.filter((a) =>
    isIsoInRange(a.createdAt, rangeStartMs, rangeEndMs)
  );

  const kpis = computePart7KpisForSubset(
    periodClicks,
    periodAttrs,
    periodComms,
    periodAdjs,
    affiliateWithdrawalsStore
  );
  const { hasAnyActivityInRange, timeSeries } = buildPart7TimeSeries({
    clicks: periodClicks,
    attributions: periodAttrs,
    commissions: periodComms,
    granularity,
    rangeStartMs,
    rangeEndMs,
  });

  const bestOffers = buildBestOffersBreakdown(periodClicks, periodAttrs, periodComms);
  const leaderboard = buildAffiliateLeaderboard({
    sortBy: leaderboardSortBy,
    rangeStartMs,
    rangeEndMs,
    includeAdminFields: true,
  });

  const affiliatesPerformance: AdminAffiliatePart7IndividualRow[] = affiliationsStore
    .map((aff) => {
      const affClicks = periodClicks.filter((c) => c.affiliateId === aff.id);
      const affAttrs = periodAttrs.filter((a) => a.affiliateId === aff.id);
      const affComms = periodComms.filter((c) => c.affiliateId === aff.id);
      const affAdjs = periodAdjs.filter((a) => a.affiliateId === aff.id);
      const affWithdrawals = affiliateWithdrawalsStore.filter(
        (w) => w.affiliateUserId === aff.userId
      );
      const affKpis = computePart7KpisForSubset(
        affClicks,
        affAttrs,
        affComms,
        affAdjs,
        affWithdrawals
      );
      return {
        affiliateId: aff.id,
        userId: aff.userId,
        fullName: aff.fullName,
        email: aff.email,
        status: aff.status,
        affiliateCodeId: aff.affiliateCodeId || '',
        referralCode: aff.referralCode || '',
        publicDisplayName: aff.publicDisplayName,
        totalClicks: affKpis.totalClicks,
        validClicks: affKpis.validClicks,
        uniqueVisitorsCount: affKpis.uniqueVisitorsCount,
        attributedOrdersCount: affKpis.attributedOrdersCount,
        confirmedSalesCount: affKpis.confirmedSalesCount,
        pendingPaymentOrdersCount: affKpis.pendingPaymentOrdersCount,
        cancelledOrdersCount: affKpis.cancelledOrdersCount,
        conversionRatePercent: affKpis.conversionRatePercent,
        confirmedSalesVolumeFcfa: affKpis.confirmedSalesVolumeFcfa,
        totalCommissionsGeneratedFcfa: affKpis.totalCommissionsGeneratedFcfa,
        awaitingValidationFcfa: affKpis.awaitingValidationFcfa,
        validatedFcfa: affKpis.validatedFcfa,
        availableFcfa: affKpis.availableFcfa,
        netWithdrawableFcfa: affKpis.netWithdrawableFcfa,
        paidFcfa: affKpis.paidFcfa,
        bestOffers: buildBestOffersBreakdown(affClicks, affAttrs, affComms).slice(0, 8),
      };
    })
    .sort(
      (a, b) =>
        b.confirmedSalesVolumeFcfa - a.confirmedSalesVolumeFcfa ||
        b.totalCommissionsGeneratedFcfa - a.totalCommissionsGeneratedFcfa ||
        b.totalClicks - a.totalClicks
    );

  const selectedAffiliateId = String(params.affiliateId || '').trim();
  const selectedAffiliateDetail = selectedAffiliateId
    ? affiliatesPerformance.find((a) => a.affiliateId === selectedAffiliateId) || null
    : null;

  return {
    period,
    granularity,
    rangeStartIso,
    rangeEndIso,
    leaderboardSortBy,
    config: affiliateConfigStore,
    counts: {
      totalAffiliates: affiliationsStore.length,
      activeAffiliates: affiliationsStore.filter((a) => a.status === 'active').length,
      suspendedAffiliates: affiliationsStore.filter((a) => a.status === 'suspended').length,
      pendingAffiliates: affiliationsStore.filter((a) => a.status === 'pending').length,
      rejectedAffiliates: affiliationsStore.filter((a) => a.status === 'rejected').length,
    },
    kpis,
    hasAnyActivityInRange,
    timeSeries,
    bestOffers,
    leaderboard,
    affiliatesPerformance,
    selectedAffiliateDetail,
  };
}

// ==========================================
// PARTIE 8 : DEMANDES DE RETRAIT & PAIEMENTS DES AFFILIÉS
// ==========================================

const userWithdrawalLocks = new Map<string, Promise<unknown>>();

async function withUserWithdrawalLock<T>(userId: string, fn: () => Promise<T> | T): Promise<T> {
  const prev = userWithdrawalLocks.get(userId) || Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = prev.then(() => next);
  userWithdrawalLocks.set(userId, tail);
  try {
    await prev;
    return await fn();
  } finally {
    release();
    if (userWithdrawalLocks.get(userId) === tail) {
      userWithdrawalLocks.delete(userId);
    }
  }
}

function getEffectiveWithdrawalConfig() {
  const minWithdrawalAmountFcfa = Math.max(
    500,
    Math.round(Number(affiliateConfigStore.minWithdrawalAmountFcfa) || 2000)
  );
  const withdrawalsEnabled = affiliateConfigStore.withdrawalsEnabled !== false;
  const enabledWithdrawalMethods: AffiliatePayoutMethod[] =
    Array.isArray(affiliateConfigStore.enabledWithdrawalMethods) &&
    affiliateConfigStore.enabledWithdrawalMethods.length > 0
      ? affiliateConfigStore.enabledWithdrawalMethods.filter(
          (m): m is AffiliatePayoutMethod => m === 'T-Money' || m === 'Moov Money'
        )
      : affiliateConfigStore.enabledWithdrawalMethods?.length === 0
        ? []
        : ['T-Money', 'Moov Money'];
  return {
    minWithdrawalAmountFcfa,
    withdrawalsEnabled,
    enabledWithdrawalMethods,
    withdrawalTermsText:
      affiliateConfigStore.withdrawalTermsText ||
      DEFAULT_AFFILIATE_CONFIG.withdrawalTermsText ||
      '',
    withdrawalInfoMessage:
      affiliateConfigStore.withdrawalInfoMessage ||
      DEFAULT_AFFILIATE_CONFIG.withdrawalInfoMessage ||
      '',
  };
}

function generateWithdrawalRequestNumber(): string {
  const d = new Date();
  const stamp = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(
    d.getUTCDate()
  ).padStart(2, '0')}`;
  for (let i = 0; i < 20; i++) {
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
    const candidate = `RET-${stamp}-${suffix}`;
    if (!affiliateWithdrawalsStore.some((w) => w.requestNumber === candidate)) {
      return candidate;
    }
  }
  return `RET-${stamp}-${Date.now().toString(36).toUpperCase()}`;
}

function generateWithdrawalReceiptNumber(requestNumber: string): string {
  const tail = requestNumber.replace(/^RET-/, '');
  const candidate = `REC-RET-${tail}`;
  if (!affiliateWithdrawalsStore.some((w) => w.receiptNumber === candidate)) {
    return candidate;
  }
  return `REC-RET-${tail}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

function computeMemberEligibility(
  dossier: AffiliateDossier | null,
  walletSummary: AffiliateWalletSummary
) {
  const cfg = getEffectiveWithdrawalConfig();
  const reasons: string[] = [];

  if (!dossier) {
    reasons.push('Vous devez être inscrit et activé au programme SANDRINO AFFILIATION.');
  } else if (dossier.status !== 'active') {
    reasons.push(
      dossier.status === 'suspended'
        ? 'Votre compte affilié est actuellement suspendu : les demandes de retrait sont bloquées.'
        : dossier.status === 'pending'
          ? 'Votre dossier d’affiliation est en cours de validation par l’administration.'
          : 'Seuls les affiliés actifs peuvent demander un retrait.'
    );
  }

  if (!cfg.withdrawalsEnabled) {
    reasons.push('Les demandes de retrait sont temporairement désactivées par l’administration.');
  }
  if (cfg.enabledWithdrawalMethods.length === 0) {
    reasons.push('Aucun mode de paiement Mobile Money n’est actuellement activé.');
  }
  if (walletSummary.netWithdrawableFcfa <= 0) {
    reasons.push(
      walletSummary.reservedWithdrawingFcfa > 0
        ? 'Votre solde disponible est actuellement entièrement réservé pour vos demandes en cours.'
        : 'Aucune commission validée et disponible pour retrait pour le moment.'
    );
  } else if (walletSummary.netWithdrawableFcfa < cfg.minWithdrawalAmountFcfa) {
    reasons.push(
      `Solde disponible (${walletSummary.netWithdrawableFcfa.toLocaleString('fr-FR')} FCFA) inférieur au seuil minimum requis (${cfg.minWithdrawalAmountFcfa.toLocaleString('fr-FR')} FCFA).`
    );
  }

  return {
    canRequestWithdrawal: reasons.length === 0,
    reasons,
    maxWithdrawableFcfa: walletSummary.netWithdrawableFcfa,
  };
}

export function getMemberWithdrawalsData(userId: string): MemberAffiliateWithdrawalsPayload {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) {
    throw new AffiliationEngineError('Connexion requise.', 401);
  }

  promoteMatureValidatedCommissions();

  const dossier = affiliationsStore.find((d) => d.userId === cleanUserId) || null;
  const status: AffiliateStatus = dossier ? dossier.status : 'not_registered';
  const myCommissions = affiliateCommissionsStore.filter(
    (c) => c.affiliateUserId === cleanUserId
  );
  const myAdjustments = affiliateAdjustmentsStore.filter(
    (a) => a.affiliateUserId === cleanUserId
  );
  const myWithdrawals = affiliateWithdrawalsStore
    .filter((w) => w.affiliateUserId === cleanUserId)
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));

  const walletSummary = computeWalletSummary(myCommissions, myAdjustments, myWithdrawals);
  const cfg = getEffectiveWithdrawalConfig();
  const eligibility = computeMemberEligibility(dossier, walletSummary);

  const preferredMethod: AffiliatePayoutMethod =
    dossier?.payoutMethod && cfg.enabledWithdrawalMethods.includes(dossier.payoutMethod)
      ? dossier.payoutMethod
      : cfg.enabledWithdrawalMethods[0] || 'T-Money';

  return {
    status,
    dossier,
    config: cfg,
    walletSummary,
    eligibility,
    prefill: {
      payoutMethod: preferredMethod,
      mobileMoneyNumber: dossier?.mobileMoneyNumber || dossier?.phone || '',
      accountHolderName: dossier?.fullName || '',
    },
    withdrawals: myWithdrawals,
  };
}

export async function createMemberWithdrawalRequest(params: {
  userId: string;
  amountFcfa: number;
  payoutMethod: string;
  mobileMoneyNumber: string;
  accountHolderName: string;
  comment?: string;
  rawBody?: Record<string, unknown>;
}): Promise<AffiliateWithdrawalRequestRecord> {
  const cleanUserId = String(params.userId || '').trim();
  if (!cleanUserId) {
    throw new AffiliationEngineError('Connexion requise.', 401);
  }
  if (affiliateConfigStore.programEnabled === false) {
    throw new AffiliationEngineError(
      'Le programme SANDRINO AFFILIATION est actuellement désactivé par l’administration.',
      403
    );
  }

  // Rejeter toute tentative d'envoi de code PIN, mot de passe ou OTP Mobile Money
  if (params.rawBody && typeof params.rawBody === 'object') {
    const forbiddenKeys = [
      'pin',
      'codepin',
      'mobilemoneypin',
      'password',
      'motdepasse',
      'otp',
      'secret',
      'secretcode',
      'codesecret',
    ];
    for (const k of Object.keys(params.rawBody)) {
      if (forbiddenKeys.includes(k.toLowerCase().replace(/[^a-z]/g, ''))) {
        throw new AffiliationEngineError(
          'Sécurité : aucun code PIN, mot de passe ou code OTP Mobile Money ne doit être transmis.',
          400
        );
      }
    }
  }

  return await withUserWithdrawalLock(cleanUserId, () => {
    promoteMatureValidatedCommissions();

    let dossier = affiliationsStore.find((d) => d.userId === cleanUserId) || null;
    if (!dossier) {
      throw new AffiliationEngineError(
        'Accès refusé : vous devez disposer d’un compte affilié actif pour demander un retrait.',
        403
      );
    }
    if (dossier.status !== 'active') {
      throw new AffiliationEngineError(
        dossier.status === 'suspended'
          ? 'Votre compte affilié est suspendu : les demandes de retrait sont bloquées.'
          : 'Seuls les affiliés actifs peuvent soumettre une demande de retrait.',
        403
      );
    }

    dossier = ensureActiveAffiliateHasCodesAndGeneralLink(dossier);

    const cfg = getEffectiveWithdrawalConfig();
    if (!cfg.withdrawalsEnabled) {
      throw new AffiliationEngineError(
        'Les demandes de retrait sont temporairement suspendues par l’administration.',
        403
      );
    }

    const payoutMethod = normalizePayoutMethod(params.payoutMethod);
    if (!payoutMethod) {
      throw new AffiliationEngineError(
        'Mode de paiement invalide. Choisissez T-Money ou Moov Money.',
        400
      );
    }
    if (!cfg.enabledWithdrawalMethods.includes(payoutMethod)) {
      throw new AffiliationEngineError(
        `Le mode de paiement ${payoutMethod} est actuellement désactivé pour les retraits.`,
        400
      );
    }

    const amountRequestedFcfa = Math.round(Number(params.amountFcfa));
    if (!Number.isFinite(amountRequestedFcfa) || amountRequestedFcfa <= 0) {
      throw new AffiliationEngineError(
        'Le montant demandé doit être supérieur à 0 FCFA.',
        400
      );
    }
    if (amountRequestedFcfa < cfg.minWithdrawalAmountFcfa) {
      throw new AffiliationEngineError(
        `Le montant minimum pour un retrait est de ${cfg.minWithdrawalAmountFcfa.toLocaleString('fr-FR')} FCFA.`,
        400
      );
    }

    const cleanNumber = normalizePhone(params.mobileMoneyNumber);
    if (!isValidPhoneDigits(cleanNumber)) {
      throw new AffiliationEngineError(
        'Renseignez un numéro Mobile Money bénéficiaire valide (8 à 15 chiffres).',
        400
      );
    }

    const cleanHolder = String(params.accountHolderName || '').trim();
    if (cleanHolder.length < 2 || cleanHolder.length > 100) {
      throw new AffiliationEngineError(
        'Le nom complet du titulaire du compte Mobile Money est obligatoire.',
        400
      );
    }

    const cleanComment = params.comment
      ? String(params.comment).trim().slice(0, 400)
      : undefined;

    const myCommissions = affiliateCommissionsStore.filter(
      (c) => c.affiliateUserId === cleanUserId
    );
    const myAdjustments = affiliateAdjustmentsStore.filter(
      (a) => a.affiliateUserId === cleanUserId
    );
    const myWithdrawals = affiliateWithdrawalsStore.filter(
      (w) => w.affiliateUserId === cleanUserId
    );
    const walletSummary = computeWalletSummary(myCommissions, myAdjustments, myWithdrawals);

    if (amountRequestedFcfa > walletSummary.netWithdrawableFcfa) {
      throw new AffiliationEngineError(
        `Solde disponible insuffisant : vous disposez actuellement de ${walletSummary.netWithdrawableFcfa.toLocaleString('fr-FR')} FCFA retirables.`,
        400
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const id = `affwd-${nowMs}-${crypto.randomBytes(3).toString('hex')}`;
    const requestNumber = generateWithdrawalRequestNumber();

    const initialEvent: AffiliateWithdrawalEventEntry = {
      id: `affwdev-${nowMs}-${crypto.randomBytes(3).toString('hex')}`,
      withdrawalId: id,
      requestNumber,
      newStatus: 'pending',
      action: 'requested',
      actorRole: 'member',
      actorId: cleanUserId,
      actorEmail: dossier.email,
      amountFcfa: amountRequestedFcfa,
      note: `Demande de retrait via ${payoutMethod} (${cleanNumber})`,
      createdAt: nowIso,
    };

    const record: AffiliateWithdrawalRequestRecord = {
      id,
      requestNumber,
      affiliateId: dossier.id,
      affiliateUserId: cleanUserId,
      affiliateCodeId: dossier.affiliateCodeId || '',
      referralCode: dossier.referralCode || '',
      affiliateName: dossier.fullName,
      affiliateEmail: dossier.email,
      amountRequestedFcfa,
      payoutMethod,
      mobileMoneyNumber: cleanNumber,
      accountHolderName: cleanHolder,
      comment: cleanComment || undefined,
      status: 'pending',
      reservedAmountFcfa: amountRequestedFcfa,
      requestedAt: nowIso,
      hasPaymentProof: false,
      events: [initialEvent],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    affiliateWithdrawalsStore = [record, ...affiliateWithdrawalsStore];
    writeJsonStore(AFFILIATE_WITHDRAWALS_FILE, affiliateWithdrawalsStore);

    addServerMemberNotification({
      userId: cleanUserId,
      type: 'affiliate_withdrawal_requested',
      category: 'affiliation',
      title: `Demande de retrait enregistrée (${requestNumber})`,
      message: `Votre demande de retrait de ${amountRequestedFcfa.toLocaleString('fr-FR')} FCFA vers ${payoutMethod} (${cleanNumber}) a bien été enregistrée et votre solde est réservé.`,
      dedupeKey: `member:affwd-req:${id}`,
    });

    addAdminNotification({
      type: 'affiliate_withdrawal_requested',
      title: `Nouveau retrait affilié ${requestNumber}`,
      message: `${dossier.fullName} (${dossier.referralCode || dossier.email}) demande ${amountRequestedFcfa.toLocaleString('fr-FR')} FCFA via ${payoutMethod} (${cleanNumber}).`,
      targetUserId: cleanUserId,
      targetUserName: dossier.fullName,
      targetUserEmail: dossier.email,
      referenceId: id,
      dedupeKey: `admin:affwd-req:${id}`,
    });

    return record;
  });
}

export function getAdminWithdrawalsOverview(params: {
  adminEmail: string;
  search?: string;
  status?: string;
  period?: string;
  startDate?: string;
  endDate?: string;
}): AdminAffiliateWithdrawalsOverviewPayload {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError('Accès administrateur requis.', 403);
  }

  promoteMatureValidatedCommissions();

  const dossierById = new Map(affiliationsStore.map((d) => [d.id, d]));
  const dossierByUserId = new Map(affiliationsStore.map((d) => [d.userId, d]));

  const periodPreset = normalizePart7Period(params.period || 'all');
  const { rangeStartMs, rangeEndMs } = resolvePart7PeriodRange(
    periodPreset,
    params.startDate,
    params.endDate
  );

  const searchQ = String(params.search || '').trim().toLowerCase();
  const statusFilter = String(params.status || 'all').trim().toLowerCase();

  const allEnriched: AdminAffiliateWithdrawalRow[] = affiliateWithdrawalsStore
    .map((w) => {
      const aff = dossierById.get(w.affiliateId) || dossierByUserId.get(w.affiliateUserId);
      const affComms = affiliateCommissionsStore.filter(
        (c) => c.affiliateUserId === w.affiliateUserId
      );
      const affAdjs = affiliateAdjustmentsStore.filter(
        (a) => a.affiliateUserId === w.affiliateUserId
      );
      const affWds = affiliateWithdrawalsStore.filter(
        (x) => x.affiliateUserId === w.affiliateUserId
      );
      return {
        ...w,
        affiliateStatus: aff?.status || 'active',
        affiliatePhone: aff?.phone || '',
        affiliateCity: aff?.city || '',
        affiliateCountry: aff?.country || '',
        dossierPayoutMethod: aff?.payoutMethod || w.payoutMethod,
        dossierMobileMoneyNumber: aff?.mobileMoneyNumber || w.mobileMoneyNumber,
        affiliateWalletSummary: computeWalletSummary(affComms, affAdjs, affWds),
      };
    })
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));

  const filtered = allEnriched.filter((w) => {
    if (statusFilter && statusFilter !== 'all' && w.status !== statusFilter) {
      return false;
    }
    if (!isIsoInRange(w.requestedAt, rangeStartMs, rangeEndMs)) {
      return false;
    }
    if (searchQ) {
      const hay = [
        w.requestNumber,
        w.receiptNumber || '',
        w.affiliateName,
        w.affiliateEmail,
        w.referralCode,
        w.affiliateCodeId,
        w.mobileMoneyNumber,
        w.accountHolderName,
        w.transactionRef || '',
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(searchQ)) return false;
    }
    return true;
  });

  const auditCutoffMs = Date.now() - 24 * 60 * 60 * 1000;
  const auditLog = allEnriched
    .flatMap((w) => w.events || [])
    .filter((ev) => {
      const ts = Date.parse(ev.createdAt);
      return Number.isFinite(ts) && ts >= auditCutoffMs;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 400);

  return {
    config: {
      ...affiliateConfigStore,
      ...getEffectiveWithdrawalConfig(),
    },
    counts: {
      total: allEnriched.length,
      pending: allEnriched.filter((w) => w.status === 'pending').length,
      processing: allEnriched.filter((w) => w.status === 'processing').length,
      approved: allEnriched.filter((w) => w.status === 'approved').length,
      paid: allEnriched.filter((w) => w.status === 'paid').length,
      rejected: allEnriched.filter((w) => w.status === 'rejected').length,
      cancelled: allEnriched.filter((w) => w.status === 'cancelled').length,
    },
    totals: {
      pendingAndProcessingFcfa: allEnriched
        .filter((w) => w.status === 'pending' || w.status === 'processing')
        .reduce((s, w) => s + w.amountRequestedFcfa, 0),
      approvedUnpaidFcfa: allEnriched
        .filter((w) => w.status === 'approved')
        .reduce((s, w) => s + w.amountRequestedFcfa, 0),
      reservedTotalFcfa: allEnriched
        .filter((w) => isOpenWithdrawalStatus(w.status))
        .reduce((s, w) => s + w.reservedAmountFcfa, 0),
      totalPaidFcfa: allEnriched
        .filter((w) => w.status === 'paid')
        .reduce((s, w) => s + (w.amountPaidFcfa || 0), 0),
    },
    withdrawals: filtered,
    auditLog,
  };
}

export async function reviewAffiliateWithdrawalByAdmin(params: {
  withdrawalId: string;
  action: 'processing' | 'approve' | 'reject' | 'cancel';
  reason?: string;
  adminNote?: string;
  adminEmail: string;
}): Promise<AffiliateWithdrawalRequestRecord> {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError(
      'Action interdite : seul un administrateur autorisé peut traiter une demande de retrait.',
      403
    );
  }

  const cleanId = String(params.withdrawalId || '').trim();
  const currentPre = affiliateWithdrawalsStore.find((w) => w.id === cleanId);
  if (!currentPre) {
    throw new AffiliationEngineError('Demande de retrait introuvable.', 404);
  }

  return await withUserWithdrawalLock(currentPre.affiliateUserId, () => {
    const idx = affiliateWithdrawalsStore.findIndex((w) => w.id === cleanId);
    if (idx === -1) {
      throw new AffiliationEngineError('Demande de retrait introuvable.', 404);
    }
    const current = affiliateWithdrawalsStore[idx];

    if (current.status === 'paid') {
      throw new AffiliationEngineError(
        'Ce retrait a déjà été payé et clôturé : son historique est immuable.',
        400
      );
    }
    if (current.status === 'rejected' || current.status === 'cancelled') {
      throw new AffiliationEngineError(
        'Cette demande de retrait est déjà refusée ou annulée.',
        400
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const cleanAdminEmail = normalizeEmail(params.adminEmail);
    const cleanReason = String(params.reason || '').trim().slice(0, 500);
    const cleanNote = String(params.adminNote || '').trim().slice(0, 500);

    if (params.action === 'processing') {
      if (current.status !== 'pending') {
        throw new AffiliationEngineError(
          'Seule une demande en attente peut être passée en cours de traitement.',
          400
        );
      }
      const ev: AffiliateWithdrawalEventEntry = {
        id: `affwdev-${nowMs}-${crypto.randomBytes(3).toString('hex')}`,
        withdrawalId: current.id,
        requestNumber: current.requestNumber,
        previousStatus: current.status,
        newStatus: 'processing',
        action: 'processing',
        actorRole: 'admin',
        actorEmail: cleanAdminEmail,
        note: cleanNote || 'Demande prise en charge pour vérification avant virement Mobile Money',
        amountFcfa: current.amountRequestedFcfa,
        createdAt: nowIso,
      };
      const updated: AffiliateWithdrawalRequestRecord = {
        ...current,
        status: 'processing',
        processingAt: nowIso,
        processingBy: cleanAdminEmail,
        adminComment: cleanNote || current.adminComment,
        events: [ev, ...(current.events || [])],
        updatedAt: nowIso,
      };
      affiliateWithdrawalsStore[idx] = updated;
      writeJsonStore(AFFILIATE_WITHDRAWALS_FILE, affiliateWithdrawalsStore);

      recordAdminDocsAction({
        adminEmail: cleanAdminEmail,
        category: 'finance',
        action: `Retrait affilié passé en cours de traitement (${updated.requestNumber})`,
        targetId: updated.id,
        targetLabel: `${updated.affiliateName} · ${updated.amountRequestedFcfa.toLocaleString('fr-FR')} FCFA`,
      });
      appendAffiliateAdminAuditLog({
        category: 'withdrawal',
        actionType: 'withdrawal_processing',
        actionLabel: 'Retrait passé en traitement',
        targetType: 'withdrawal',
        targetId: updated.id,
        targetLabel: `${updated.requestNumber} · ${updated.affiliateName}`,
        previousValue: current.status,
        newValue: 'processing',
        reason: cleanNote,
        adminEmail: cleanAdminEmail,
        createdAt: nowIso,
      });
      return updated;
    }

    if (params.action === 'approve') {
      if (current.status !== 'pending' && current.status !== 'processing') {
        throw new AffiliationEngineError(
          'Seule une demande en attente ou en cours de traitement peut être approuvée.',
          400
        );
      }

      // Revérifier que les commissions validées couvrent encore ce montant
      const affComms = affiliateCommissionsStore.filter(
        (c) => c.affiliateUserId === current.affiliateUserId
      );
      const affAdjs = affiliateAdjustmentsStore.filter(
        (a) => a.affiliateUserId === current.affiliateUserId
      );
      const otherWithdrawals = affiliateWithdrawalsStore.filter(
        (w) => w.affiliateUserId === current.affiliateUserId && w.id !== current.id
      );
      const walletWithoutThis = computeWalletSummary(affComms, affAdjs, otherWithdrawals);
      if (walletWithoutThis.netWithdrawableFcfa < current.amountRequestedFcfa) {
        throw new AffiliationEngineError(
          `Solde disponible insuffisant après régularisation (${walletWithoutThis.netWithdrawableFcfa.toLocaleString('fr-FR')} FCFA disponibles pour ${current.amountRequestedFcfa.toLocaleString('fr-FR')} FCFA demandés).`,
          400
        );
      }

      const ev: AffiliateWithdrawalEventEntry = {
        id: `affwdev-${nowMs}-${crypto.randomBytes(3).toString('hex')}`,
        withdrawalId: current.id,
        requestNumber: current.requestNumber,
        previousStatus: current.status,
        newStatus: 'approved',
        action: 'approved',
        actorRole: 'admin',
        actorEmail: cleanAdminEmail,
        note: cleanNote || 'Demande approuvée (en attente de confirmation manuelle du virement Mobile Money)',
        amountFcfa: current.amountRequestedFcfa,
        createdAt: nowIso,
      };
      // Approbation ne marque JAMAIS la demande comme payée !
      const updated: AffiliateWithdrawalRequestRecord = {
        ...current,
        status: 'approved',
        approvedAt: nowIso,
        approvedBy: cleanAdminEmail,
        adminComment: cleanNote || current.adminComment,
        events: [ev, ...(current.events || [])],
        updatedAt: nowIso,
      };
      affiliateWithdrawalsStore[idx] = updated;
      writeJsonStore(AFFILIATE_WITHDRAWALS_FILE, affiliateWithdrawalsStore);

      addServerMemberNotification({
        userId: updated.affiliateUserId,
        type: 'affiliate_withdrawal_approved',
        category: 'affiliation',
        title: `Demande de retrait approuvée (${updated.requestNumber})`,
        message: `Votre demande de retrait de ${updated.amountRequestedFcfa.toLocaleString('fr-FR')} FCFA (${updated.payoutMethod}) a été approuvée. Le virement manuel est en préparation.`,
        dedupeKey: `member:affwd-app:${updated.id}:${nowIso}`,
      });

      recordAdminDocsAction({
        adminEmail: cleanAdminEmail,
        category: 'finance',
        action: `Demande de retrait approuvée (${updated.requestNumber} — paiement manuel restant à confirmer)`,
        targetId: updated.id,
        targetLabel: `${updated.affiliateName} · ${updated.amountRequestedFcfa.toLocaleString('fr-FR')} FCFA`,
      });
      appendAffiliateAdminAuditLog({
        category: 'withdrawal',
        actionType: 'withdrawal_approved',
        actionLabel: 'Demande de retrait approuvée (en attente de paiement)',
        targetType: 'withdrawal',
        targetId: updated.id,
        targetLabel: `${updated.requestNumber} · ${updated.affiliateName}`,
        previousValue: current.status,
        newValue: `approved (${updated.amountRequestedFcfa.toLocaleString('fr-FR')} FCFA)`,
        reason: cleanNote,
        adminEmail: cleanAdminEmail,
        createdAt: nowIso,
      });
      return updated;
    }

    if (params.action === 'reject' || params.action === 'cancel') {
      if (cleanReason.length < 3) {
        throw new AffiliationEngineError(
          params.action === 'reject'
            ? 'Un motif précis (au moins 3 caractères) est obligatoire pour refuser une demande de retrait.'
            : 'Un motif précis (au moins 3 caractères) est obligatoire pour annuler une demande de retrait.',
          400
        );
      }

      const nextStatus: AffiliateWithdrawalStatus =
        params.action === 'reject' ? 'rejected' : 'cancelled';
      const ev: AffiliateWithdrawalEventEntry = {
        id: `affwdev-${nowMs}-${crypto.randomBytes(3).toString('hex')}`,
        withdrawalId: current.id,
        requestNumber: current.requestNumber,
        previousStatus: current.status,
        newStatus: nextStatus,
        action: params.action === 'reject' ? 'rejected' : 'cancelled',
        actorRole: 'admin',
        actorEmail: cleanAdminEmail,
        reason: cleanReason,
        note:
          params.action === 'reject'
            ? `Demande refusée : solde réservé (${current.reservedAmountFcfa.toLocaleString('fr-FR')} FCFA) libéré`
            : `Demande annulée : solde réservé (${current.reservedAmountFcfa.toLocaleString('fr-FR')} FCFA) libéré`,
        amountFcfa: current.amountRequestedFcfa,
        createdAt: nowIso,
      };

      const updated: AffiliateWithdrawalRequestRecord = {
        ...current,
        status: nextStatus,
        reservedAmountFcfa: 0,
        ...(params.action === 'reject'
          ? {
              rejectedAt: nowIso,
              rejectedBy: cleanAdminEmail,
              rejectionReason: cleanReason,
            }
          : {
              cancelledAt: nowIso,
              cancelledBy: cleanAdminEmail,
              cancellationReason: cleanReason,
            }),
        adminComment: cleanNote || current.adminComment,
        events: [ev, ...(current.events || [])],
        updatedAt: nowIso,
      };

      affiliateWithdrawalsStore[idx] = updated;
      writeJsonStore(AFFILIATE_WITHDRAWALS_FILE, affiliateWithdrawalsStore);

      addServerMemberNotification({
        userId: updated.affiliateUserId,
        type:
          params.action === 'reject'
            ? 'affiliate_withdrawal_rejected'
            : 'affiliate_withdrawal_cancelled',
        category: 'affiliation',
        title:
          params.action === 'reject'
            ? `Demande de retrait refusée (${updated.requestNumber})`
            : `Demande de retrait annulée (${updated.requestNumber})`,
        message: `${
          params.action === 'reject' ? 'Votre demande de retrait' : 'La demande de retrait'
        } de ${updated.amountRequestedFcfa.toLocaleString('fr-FR')} FCFA a été ${
          params.action === 'reject' ? 'refusée' : 'annulée'
        }. Motif : ${cleanReason}. Votre solde disponible a été libéré.`,
        dedupeKey: `member:affwd-${nextStatus}:${updated.id}:${nowIso}`,
      });

      recordAdminDocsAction({
        adminEmail: cleanAdminEmail,
        category: 'finance',
        action:
          params.action === 'reject'
            ? `Demande de retrait refusée (${updated.requestNumber})`
            : `Demande de retrait annulée (${updated.requestNumber})`,
        targetId: updated.id,
        targetLabel: `${updated.affiliateName} · ${updated.amountRequestedFcfa.toLocaleString('fr-FR')} FCFA`,
        reason: cleanReason,
      });
      appendAffiliateAdminAuditLog({
        category: 'withdrawal',
        actionType: params.action === 'reject' ? 'withdrawal_rejected' : 'withdrawal_cancelled',
        actionLabel:
          params.action === 'reject'
            ? 'Demande de retrait refusée'
            : 'Demande de retrait annulée',
        targetType: 'withdrawal',
        targetId: updated.id,
        targetLabel: `${updated.requestNumber} · ${updated.affiliateName}`,
        previousValue: current.status,
        newValue: nextStatus,
        reason: cleanReason,
        adminEmail: cleanAdminEmail,
        createdAt: nowIso,
      });
      return updated;
    }

    throw new AffiliationEngineError('Action administrative de retrait invalide.', 400);
  });
}

function saveWithdrawalProofFile(params: {
  withdrawalId: string;
  proofBase64: string;
  proofFileName?: string;
  proofMimeType?: string;
}): { storedFileName: string; originalFileName: string; mimeType: string } {
  let rawBase64 = String(params.proofBase64 || '').trim();
  let detectedMime = String(params.proofMimeType || '').trim().toLowerCase();

  const dataUrlMatch = rawBase64.match(/^data:([^;]+);base64,(.+)$/i);
  if (dataUrlMatch) {
    detectedMime = dataUrlMatch[1].toLowerCase();
    rawBase64 = dataUrlMatch[2];
  }

  const allowedMimes: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp',
    'application/pdf': 'pdf',
  };
  const ext = allowedMimes[detectedMime];
  if (!ext) {
    throw new AffiliationEngineError(
      'Format de preuve invalide. Formats acceptés : PNG, JPG, WEBP ou PDF.',
      400
    );
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (!buffer || buffer.length === 0) {
    throw new AffiliationEngineError('Fichier preuve vide ou corrompu.', 400);
  }
  if (buffer.length > 5 * 1024 * 1024) {
    throw new AffiliationEngineError(
      'La preuve de paiement ne doit pas dépasser 5 Mo.',
      400
    );
  }

  if (!fs.existsSync(WITHDRAWAL_PROOFS_DIR)) {
    fs.mkdirSync(WITHDRAWAL_PROOFS_DIR, { recursive: true, mode: 0o700 });
  }

  const safePrefix = params.withdrawalId.replace(/[^A-Za-z0-9_-]/g, '');
  const storedFileName = `${safePrefix}-proof.${ext}`;
  const targetPath = path.resolve(WITHDRAWAL_PROOFS_DIR, storedFileName);
  if (!targetPath.startsWith(`${WITHDRAWAL_PROOFS_DIR}${path.sep}`)) {
    throw new AffiliationEngineError('Chemin de preuve invalide.', 400);
  }
  fs.writeFileSync(targetPath, buffer);

  const originalFileName = String(params.proofFileName || storedFileName)
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .slice(0, 80);

  return {
    storedFileName,
    originalFileName: originalFileName || storedFileName,
    mimeType: detectedMime === 'image/jpg' ? 'image/jpeg' : detectedMime,
  };
}

export async function confirmAffiliateWithdrawalPaymentByAdmin(params: {
  withdrawalId: string;
  amountPaidFcfa: number;
  payoutMethodUsed: string;
  beneficiaryNumberUsed: string;
  paidAt: string;
  transactionRef?: string;
  proofBase64?: string;
  proofFileName?: string;
  proofMimeType?: string;
  adminComment?: string;
  adminEmail: string;
}): Promise<AffiliateWithdrawalRequestRecord> {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError(
      'Action interdite : seul un administrateur autorisé peut confirmer un paiement de retrait.',
      403
    );
  }

  const cleanId = String(params.withdrawalId || '').trim();
  const currentPre = affiliateWithdrawalsStore.find((w) => w.id === cleanId);
  if (!currentPre) {
    throw new AffiliationEngineError('Demande de retrait introuvable.', 404);
  }

  return await withUserWithdrawalLock(currentPre.affiliateUserId, () => {
    const idx = affiliateWithdrawalsStore.findIndex((w) => w.id === cleanId);
    if (idx === -1) {
      throw new AffiliationEngineError('Demande de retrait introuvable.', 404);
    }
    const current = affiliateWithdrawalsStore[idx];

    if (current.status === 'paid') {
      throw new AffiliationEngineError(
        'Ce retrait a déjà été confirmé comme payé (double paiement bloqué).',
        400
      );
    }
    if (current.status === 'rejected' || current.status === 'cancelled') {
      throw new AffiliationEngineError(
        'Impossible de confirmer le paiement d’une demande refusée ou annulée.',
        400
      );
    }
    if (current.status !== 'approved' && current.status !== 'processing') {
      throw new AffiliationEngineError(
        'Approuvez ou passez d’abord cette demande en traitement avant de confirmer le paiement effectué.',
        400
      );
    }

    const amountPaidFcfa = Math.round(Number(params.amountPaidFcfa));
    if (!Number.isFinite(amountPaidFcfa) || amountPaidFcfa <= 0) {
      throw new AffiliationEngineError(
        'Le montant réellement payé doit être supérieur à 0 FCFA.',
        400
      );
    }
    if (amountPaidFcfa > current.amountRequestedFcfa) {
      throw new AffiliationEngineError(
        `Le montant payé (${amountPaidFcfa.toLocaleString('fr-FR')} FCFA) ne peut pas dépasser le montant demandé (${current.amountRequestedFcfa.toLocaleString('fr-FR')} FCFA).`,
        400
      );
    }

    const payoutMethodUsed = normalizePayoutMethod(params.payoutMethodUsed);
    if (!payoutMethodUsed) {
      throw new AffiliationEngineError(
        'Mode de paiement utilisé invalide (T-Money ou Moov Money).',
        400
      );
    }

    const beneficiaryNumberUsed = normalizePhone(params.beneficiaryNumberUsed);
    if (!isValidPhoneDigits(beneficiaryNumberUsed)) {
      throw new AffiliationEngineError(
        'Renseignez un numéro bénéficiaire valide (8 à 15 chiffres).',
        400
      );
    }

    const parsedPaidMs = Date.parse(String(params.paidAt || '').trim());
    if (!Number.isFinite(parsedPaidMs)) {
      throw new AffiliationEngineError(
        'La date et l’heure du paiement doivent être valides.',
        400
      );
    }
    const paidAtIso = new Date(parsedPaidMs).toISOString();

    const cleanTxRef = params.transactionRef
      ? String(params.transactionRef).trim().slice(0, 120)
      : undefined;
    const cleanAdminComment = params.adminComment
      ? String(params.adminComment).trim().slice(0, 500)
      : undefined;
    const cleanAdminEmail = normalizeEmail(params.adminEmail);

    // Vérifier qu'il reste bien assez de commissions disponibles non réglées pour couvrir ce paiement
    const affComms = affiliateCommissionsStore.filter(
      (c) => c.affiliateUserId === current.affiliateUserId
    );
    const affAdjs = affiliateAdjustmentsStore.filter(
      (a) => a.affiliateUserId === current.affiliateUserId
    );
    const otherWithdrawals = affiliateWithdrawalsStore.filter(
      (w) => w.affiliateUserId === current.affiliateUserId && w.id !== current.id
    );
    const walletWithoutThis = computeWalletSummary(affComms, affAdjs, otherWithdrawals);
    if (walletWithoutThis.netWithdrawableFcfa < amountPaidFcfa) {
      throw new AffiliationEngineError(
        `Fonds disponibles insuffisants pour confirmer ce paiement (${walletWithoutThis.netWithdrawableFcfa.toLocaleString('fr-FR')} FCFA disponibles).`,
        400
      );
    }

    let proofInfo: {
      storedFileName: string;
      originalFileName: string;
      mimeType: string;
    } | null = null;
    if (params.proofBase64 && String(params.proofBase64).trim()) {
      proofInfo = saveWithdrawalProofFile({
        withdrawalId: current.id,
        proofBase64: String(params.proofBase64),
        proofFileName: params.proofFileName,
        proofMimeType: params.proofMimeType,
      });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // Imputer FIFO le montant réellement payé sur les commissions disponibles de l'affilié
    let remainingToSettle = amountPaidFcfa;
    const eligibleAvailableIds = affiliateCommissionsStore
      .filter(
        (c) =>
          c.affiliateUserId === current.affiliateUserId &&
          c.status === 'available' &&
          Math.max(0, c.commissionAmount - (Number(c.withdrawnPaidFcfa) || 0)) > 0
      )
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((c) => c.id);

    const settlementMap = new Map<
      string,
      { addPaid: number; becomeFullyPaid: boolean }
    >();
    for (const commId of eligibleAvailableIds) {
      if (remainingToSettle <= 0) break;
      const comm = affiliateCommissionsStore.find((c) => c.id === commId);
      if (!comm) continue;
      const alreadyPaid = Math.max(0, Math.round(Number(comm.withdrawnPaidFcfa) || 0));
      const unpaid = Math.max(0, comm.commissionAmount - alreadyPaid);
      if (unpaid <= 0) continue;
      const take = Math.min(unpaid, remainingToSettle);
      remainingToSettle -= take;
      settlementMap.set(commId, {
        addPaid: take,
        becomeFullyPaid: alreadyPaid + take >= comm.commissionAmount,
      });
    }

    if (settlementMap.size > 0) {
      affiliateCommissionsStore = affiliateCommissionsStore.map((comm) => {
        const settle = settlementMap.get(comm.id);
        if (!settle) return comm;
        const nextWithdrawn =
          Math.max(0, Math.round(Number(comm.withdrawnPaidFcfa) || 0)) + settle.addPaid;
        const nextStatus: AffiliateCommissionStatus = settle.becomeFullyPaid
          ? 'paid'
          : 'available';
        return {
          ...comm,
          withdrawnPaidFcfa: nextWithdrawn,
          status: nextStatus,
          paidAt: settle.becomeFullyPaid ? paidAtIso : comm.paidAt,
          auditHistory: appendCommissionAudit(comm, {
            action: 'paid',
            previousStatus: comm.status,
            newStatus: nextStatus,
            previousAmountFcfa: comm.commissionAmount,
            newAmountFcfa: comm.commissionAmount,
            reason: `Versement manuel ${current.requestNumber} (${settle.addPaid.toLocaleString('fr-FR')} FCFA via ${payoutMethodUsed})`,
            actorRole: 'admin',
            actorEmail: cleanAdminEmail,
            createdAt: nowIso,
          }),
          updatedAt: nowIso,
        };
      });
      writeJsonStore(AFFILIATE_COMMISSIONS_FILE, affiliateCommissionsStore);
    }

    const receiptNumber = generateWithdrawalReceiptNumber(current.requestNumber);

    const ev: AffiliateWithdrawalEventEntry = {
      id: `affwdev-${nowMs}-${crypto.randomBytes(3).toString('hex')}`,
      withdrawalId: current.id,
      requestNumber: current.requestNumber,
      previousStatus: current.status,
      newStatus: 'paid',
      action: 'paid_confirmed',
      actorRole: 'admin',
      actorEmail: cleanAdminEmail,
      amountFcfa: amountPaidFcfa,
      transactionRef: cleanTxRef,
      note: `Paiement manuel confirmé : ${amountPaidFcfa.toLocaleString('fr-FR')} FCFA vers ${payoutMethodUsed} (${beneficiaryNumberUsed})`,
      createdAt: nowIso,
    };

    const updated: AffiliateWithdrawalRequestRecord = {
      ...current,
      status: 'paid',
      reservedAmountFcfa: 0,
      paidAt: paidAtIso,
      paidConfirmedAt: nowIso,
      paidConfirmedBy: cleanAdminEmail,
      amountPaidFcfa,
      payoutMethodUsed,
      beneficiaryNumberUsed,
      transactionRef: cleanTxRef,
      adminComment: cleanAdminComment || current.adminComment,
      hasPaymentProof: Boolean(proofInfo),
      paymentProofFileName: proofInfo?.storedFileName,
      paymentProofMimeType: proofInfo?.mimeType,
      receiptNumber,
      events: [ev, ...(current.events || [])],
      updatedAt: nowIso,
    };

    affiliateWithdrawalsStore[idx] = updated;
    writeJsonStore(AFFILIATE_WITHDRAWALS_FILE, affiliateWithdrawalsStore);

    addServerMemberNotification({
      userId: updated.affiliateUserId,
      type: 'affiliate_withdrawal_paid',
      category: 'affiliation',
      title: `Paiement de retrait effectué (${updated.requestNumber})`,
      message: `Votre retrait de ${amountPaidFcfa.toLocaleString('fr-FR')} FCFA a été versé via ${payoutMethodUsed} (${beneficiaryNumberUsed}) le ${new Date(paidAtIso).toLocaleDateString('fr-FR')}${cleanTxRef ? ` · Réf. ${cleanTxRef}` : ''}. Votre reçu officiel (${receiptNumber}) est disponible dans « Mes retraits ».`,
      dedupeKey: `member:affwd-paid:${updated.id}`,
    });

    recordAdminDocsAction({
      adminEmail: cleanAdminEmail,
      category: 'finance',
      action: `Paiement manuel de retrait affilié confirmé (${updated.requestNumber} → ${receiptNumber})`,
      targetId: updated.id,
      targetLabel: `${updated.affiliateName} · ${amountPaidFcfa.toLocaleString('fr-FR')} FCFA (${payoutMethodUsed})`,
      details: cleanTxRef ? `Réf transaction : ${cleanTxRef}` : undefined,
    });

    appendAffiliateAdminAuditLog({
      category: 'withdrawal',
      actionType: 'withdrawal_payment_confirmed',
      actionLabel: `Paiement manuel de retrait confirmé (${updated.requestNumber} → ${receiptNumber})`,
      targetType: 'withdrawal',
      targetId: updated.id,
      targetLabel: `${updated.requestNumber} · ${updated.affiliateName}`,
      previousValue: current.status,
      newValue: `paid · ${amountPaidFcfa} FCFA · ${payoutMethodUsed}${cleanTxRef ? ` · Réf ${cleanTxRef}` : ''}`,
      reason: cleanAdminComment,
      adminEmail: cleanAdminEmail,
      createdAt: nowIso,
    });

    return updated;
  });
}

export function getAffiliateWithdrawalReceiptData(params: {
  withdrawalId: string;
  viewerUserId?: string;
  adminEmail?: string;
}): AffiliateWithdrawalReceiptPayload {
  const cleanId = String(params.withdrawalId || '').trim();
  const w = affiliateWithdrawalsStore.find((item) => item.id === cleanId);
  if (!w) {
    throw new AffiliationEngineError('Demande de retrait introuvable.', 404);
  }

  const isAdmin = isAuthorizedAdminEmail(params.adminEmail);
  const isOwner = Boolean(params.viewerUserId && params.viewerUserId === w.affiliateUserId);
  if (!isAdmin && !isOwner) {
    throw new AffiliationEngineError(
      'Accès refusé : ce reçu appartient à un autre affilié.',
      403
    );
  }

  if (w.status !== 'paid' || !w.receiptNumber || !w.paidAt || !w.amountPaidFcfa) {
    throw new AffiliationEngineError(
      'Aucun reçu ne peut être généré tant que le paiement n’a pas été confirmé par l’administration.',
      403
    );
  }

  return {
    receiptNumber: w.receiptNumber,
    requestNumber: w.requestNumber,
    withdrawalId: w.id,
    affiliateId: w.affiliateId,
    affiliateCodeId: w.affiliateCodeId,
    referralCode: w.referralCode,
    affiliateName: w.affiliateName,
    affiliateEmail: w.affiliateEmail,
    accountHolderName: w.accountHolderName,
    amountRequestedFcfa: w.amountRequestedFcfa,
    amountPaidFcfa: w.amountPaidFcfa,
    payoutMethodUsed: w.payoutMethodUsed || w.payoutMethod,
    beneficiaryNumberUsed: w.beneficiaryNumberUsed || w.mobileMoneyNumber,
    transactionRef: w.transactionRef,
    adminComment: w.adminComment,
    paidAt: w.paidAt,
    paidConfirmedAt: w.paidConfirmedAt || w.paidAt,
    paidConfirmedBy: w.paidConfirmedBy || AUTHORIZED_ADMIN_EMAIL,
    requestedAt: w.requestedAt,
    hasPaymentProof: w.hasPaymentProof,
  };
}

export function getAffiliateWithdrawalProofFile(params: {
  withdrawalId: string;
  viewerUserId?: string;
  adminEmail?: string;
}): { filePath: string; fileName: string; mimeType: string } {
  const cleanId = String(params.withdrawalId || '').trim();
  const w = affiliateWithdrawalsStore.find((item) => item.id === cleanId);
  if (!w) {
    throw new AffiliationEngineError('Demande de retrait introuvable.', 404);
  }

  const isAdmin = isAuthorizedAdminEmail(params.adminEmail);
  const isOwner = Boolean(params.viewerUserId && params.viewerUserId === w.affiliateUserId);
  if (!isAdmin && !isOwner) {
    throw new AffiliationEngineError(
      'Accès refusé : ce justificatif appartient à un autre affilié.',
      403
    );
  }

  if (!w.hasPaymentProof || !w.paymentProofFileName) {
    throw new AffiliationEngineError('Aucune preuve de paiement jointe à ce retrait.', 404);
  }

  const targetPath = path.resolve(WITHDRAWAL_PROOFS_DIR, w.paymentProofFileName);
  if (
    !targetPath.startsWith(`${WITHDRAWAL_PROOFS_DIR}${path.sep}`) ||
    !fs.existsSync(targetPath)
  ) {
    throw new AffiliationEngineError('Fichier preuve introuvable sur le serveur.', 404);
  }

  return {
    filePath: targetPath,
    fileName: w.paymentProofFileName,
    mimeType: w.paymentProofMimeType || 'application/octet-stream',
  };
}

// ==========================================
// PARTIE 9 : ADMINISTRATION COMPLÈTE, COMMENTAIRES, ANNONCES,
// JOURNAL D'ACTIVITÉS IMMUABLE & RAPPORTS CSV/PDF RÉELS
// ==========================================

export function addAffiliateDossierCommentByAdmin(params: {
  dossierId: string;
  comment: string;
  adminEmail: string;
  adminId?: string;
}): AffiliateDossier {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError('Accès administrateur requis.', 403);
  }
  const cleanId = String(params.dossierId || '').trim();
  const idx = affiliationsStore.findIndex((d) => d.id === cleanId || d.userId === cleanId);
  if (idx === -1) {
    throw new AffiliationEngineError('Dossier affilié introuvable.', 404);
  }
  const cleanComment = String(params.comment || '').trim();
  if (cleanComment.length < 3) {
    throw new AffiliationEngineError(
      'Le commentaire administratif doit contenir au moins 3 caractères.',
      400
    );
  }

  const nowIso = new Date().toISOString();
  const cleanAdminEmail = normalizeEmail(params.adminEmail);
  const existing = affiliationsStore[idx];
  const entry: AffiliateAdminCommentRecord = {
    id: `affcmt-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    affiliateId: existing.id,
    comment: cleanComment.slice(0, 1000),
    adminId: params.adminId ? String(params.adminId).trim() : cleanAdminEmail,
    adminEmail: cleanAdminEmail,
    createdAt: nowIso,
  };

  const updated: AffiliateDossier = {
    ...existing,
    adminNote: entry.comment,
    adminComments: [entry, ...(existing.adminComments || [])].slice(0, 100),
    updatedAt: nowIso,
  };
  affiliationsStore[idx] = updated;
  writeJsonStore(AFFILIATIONS_FILE, affiliationsStore);

  appendAffiliateAdminAuditLog({
    category: 'affiliate',
    actionType: 'affiliate_comment_added',
    actionLabel: 'Commentaire administratif ajouté sur dossier affilié',
    targetType: 'affiliate',
    targetId: updated.id,
    targetLabel: `${updated.fullName} (${updated.referralCode || updated.email})`,
    newValue: entry.comment,
    adminId: entry.adminId,
    adminEmail: cleanAdminEmail,
    createdAt: nowIso,
  });

  return updated;
}

export function listAffiliateAnnouncementsForAdmin(
  adminEmail: string
): AffiliateAnnouncementRecord[] {
  if (!isAuthorizedAdminEmail(adminEmail)) {
    throw new AffiliationEngineError('Accès administrateur requis.', 403);
  }
  return affiliateAnnouncementsStore;
}

export function publishAffiliateAnnouncementByAdmin(params: {
  title: string;
  message: string;
  priority?: 'info' | 'important';
  adminEmail: string;
  adminId?: string;
}): AffiliateAnnouncementRecord {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError(
      'Action interdite : seul l’administrateur autorisé peut diffuser une annonce affiliée.',
      403
    );
  }
  const cleanTitle = String(params.title || '').trim();
  const cleanMessage = String(params.message || '').trim();
  if (cleanTitle.length < 3 || cleanMessage.length < 5) {
    throw new AffiliationEngineError(
      'Veuillez renseigner un titre (min 3 car.) et un message (min 5 car.) pour l’annonce.',
      400
    );
  }
  const priority: 'info' | 'important' =
    params.priority === 'important' ? 'important' : 'info';
  const nowIso = new Date().toISOString();
  const cleanAdminEmail = normalizeEmail(params.adminEmail);
  const activeAffiliates = affiliationsStore.filter((d) => d.status === 'active');

  const rec: AffiliateAnnouncementRecord = {
    id: `affann-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    title: cleanTitle.slice(0, 140),
    message: cleanMessage.slice(0, 1500),
    priority,
    recipientsCount: activeAffiliates.length,
    adminEmail: cleanAdminEmail,
    createdAt: nowIso,
  };

  for (const aff of activeAffiliates) {
    addServerMemberNotification({
      userId: aff.userId,
      type: 'affiliate_announcement',
      category: 'affiliation',
      title: priority === 'important' ? `[Important] ${rec.title}` : rec.title,
      message: rec.message,
      dedupeKey: `member:affiliate-announcement:${rec.id}:${aff.userId}`,
    });
  }

  affiliateAnnouncementsStore = [rec, ...affiliateAnnouncementsStore].slice(0, 200);
  writeJsonStore(AFFILIATE_ANNOUNCEMENTS_FILE, affiliateAnnouncementsStore);

  recordAdminDocsAction({
    adminEmail: cleanAdminEmail,
    category: 'member',
    action: `Annonce SANDRINO AFFILIATION publiée (${activeAffiliates.length} affilié(s) actif(s))`,
    targetId: rec.id,
    targetLabel: rec.title,
  });

  appendAffiliateAdminAuditLog({
    category: 'announcement',
    actionType: 'announcement_published',
    actionLabel: 'Annonce générale diffusée aux affiliés actifs',
    targetType: 'announcement',
    targetId: rec.id,
    targetLabel: rec.title,
    newValue: `${activeAffiliates.length} affilié(s) actif(s) notifié(s) dans leur espace membre`,
    adminId: params.adminId,
    adminEmail: cleanAdminEmail,
    createdAt: nowIso,
  });

  return rec;
}

export function getAdminAffiliateAuditLog(params: {
  adminEmail: string;
  category?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
}): AffiliateAdminAuditEntry[] {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError('Accès administrateur requis.', 403);
  }
  const cat = String(params.category || 'all').trim();
  const q = String(params.search || '').trim().toLowerCase();
  const startMs = params.startDate ? Date.parse(params.startDate) : NaN;
  const endMs = params.endDate
    ? Date.parse(`${params.endDate.slice(0, 10)}T23:59:59.999Z`)
    : NaN;

  const retentionCutoffMs = Date.now() - 24 * 60 * 60 * 1000;
  return affiliateAdminAuditStore.filter((entry) => {
    if (cat !== 'all' && entry.category !== cat) return false;
    const ms = Date.parse(entry.createdAt);
    if (!Number.isFinite(ms) || ms < retentionCutoffMs) return false;
    if (Number.isFinite(startMs) && ms < startMs) return false;
    if (Number.isFinite(endMs) && ms > endMs) return false;
    if (!q) return true;
    return (
      entry.actionLabel.toLowerCase().includes(q) ||
      entry.targetLabel.toLowerCase().includes(q) ||
      entry.adminEmail.toLowerCase().includes(q) ||
      String(entry.previousValue || '').toLowerCase().includes(q) ||
      String(entry.newValue || '').toLowerCase().includes(q) ||
      String(entry.reason || '').toLowerCase().includes(q)
    );
  });
}

function escapeCsvCell(raw: unknown): string {
  const s = String(raw ?? '').replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function generateAdminAffiliateAuditCsv(params: {
  adminEmail: string;
  category?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
}): string {
  const rows = getAdminAffiliateAuditLog(params);
  const header = [
    'Date et heure',
    'Administrateur',
    'Catégorie',
    'Action',
    'Objet concerné',
    'Ancienne valeur',
    'Nouvelle valeur',
    'Motif',
  ];
  const lines = [
    header.map(escapeCsvCell).join(';'),
    ...rows.map((r) =>
      [
        r.createdAt,
        r.adminEmail,
        r.category,
        r.actionLabel,
        r.targetLabel,
        r.previousValue || '',
        r.newValue || '',
        r.reason || '',
      ]
        .map(escapeCsvCell)
        .join(';')
    ),
  ];
  return `\uFEFF${lines.join('\n')}`;
}

export function getAdminAffiliateReports(params: {
  adminEmail: string;
  period?: string;
  startDate?: string;
  endDate?: string;
  status?: string;
  affiliateId?: string;
}): AdminAffiliateReportsPayload {
  if (!isAuthorizedAdminEmail(params.adminEmail)) {
    throw new AffiliationEngineError('Accès administrateur requis.', 403);
  }
  promoteMatureValidatedCommissions();

  const periodPreset = normalizePart7Period(params.period);
  const cleanStatus = String(params.status || 'all').trim();
  const cleanAffiliateId = String(params.affiliateId || '').trim();
  const { rangeStartMs, rangeEndMs } = resolvePart7PeriodRange(
    periodPreset,
    params.startDate,
    params.endDate
  );
  const inRange = (iso?: string) => isIsoInRange(iso, rangeStartMs, rangeEndMs);

  const dossierById = new Map(affiliationsStore.map((d) => [d.id, d]));

  const filteredDossiers = affiliationsStore.filter((d) => {
    if (cleanAffiliateId && d.id !== cleanAffiliateId) return false;
    if (
      cleanStatus !== 'all' &&
      ['pending', 'active', 'rejected', 'suspended'].includes(cleanStatus) &&
      d.status !== cleanStatus
    ) {
      return false;
    }
    return true;
  });

  const filteredClicks = affiliateClicksStore.filter((c) => {
    if (cleanAffiliateId && c.affiliateId !== cleanAffiliateId) return false;
    if (!inRange(c.createdAt)) return false;
    if (cleanStatus === 'valid' && (!c.isValidAttribution || c.isSuspicious)) return false;
    if (cleanStatus === 'suspicious' && !c.isSuspicious) return false;
    return true;
  });

  const filteredSales = affiliateAttributionsStore.filter((a) => {
    if (cleanAffiliateId && a.affiliateId !== cleanAffiliateId) return false;
    if (!inRange(a.attributedAt)) return false;
    if (
      cleanStatus !== 'all' &&
      ['pending_payment', 'payment_declared', 'payment_verifying', 'paid', 'rejected', 'cancelled', 'refunded'].includes(
        cleanStatus
      ) &&
      (a.paymentStatus || 'payment_declared') !== cleanStatus
    ) {
      return false;
    }
    return true;
  });

  const filteredComms = affiliateCommissionsStore.filter((c) => {
    if (cleanAffiliateId && c.affiliateId !== cleanAffiliateId) return false;
    if (!inRange(c.createdAt)) return false;
    if (
      cleanStatus !== 'all' &&
      ['pending_payment', 'awaiting_validation', 'validated', 'available', 'withdrawing', 'paid', 'cancelled', 'cancelled_refund'].includes(
        cleanStatus
      ) &&
      c.status !== cleanStatus
    ) {
      return false;
    }
    return true;
  });

  const filteredWithdrawals = affiliateWithdrawalsStore.filter((w) => {
    if (cleanAffiliateId && w.affiliateId !== cleanAffiliateId) return false;
    if (!inRange(w.requestedAt)) return false;
    if (
      cleanStatus !== 'all' &&
      ['pending', 'processing', 'approved', 'paid', 'rejected', 'cancelled'].includes(cleanStatus) &&
      w.status !== cleanStatus
    ) {
      return false;
    }
    return true;
  });

  const affiliatesRows = filteredDossiers.map((d) => {
    const clicks = filteredClicks.filter((c) => c.affiliateId === d.id && !c.isSuspicious).length;
    const paidSales = filteredSales.filter(
      (a) => a.affiliateId === d.id && a.paymentStatus === 'paid'
    );
    const revenueFcfa = paidSales.reduce((s, a) => s + (Number(a.totalAmount) || 0), 0);
    const commsFcfa = filteredComms
      .filter(
        (c) =>
          c.affiliateId === d.id &&
          (c.status === 'validated' ||
            c.status === 'available' ||
            c.status === 'withdrawing' ||
            c.status === 'paid')
      )
      .reduce((s, c) => s + c.commissionAmount, 0);
    const paidWdFcfa = filteredWithdrawals
      .filter((w) => w.affiliateId === d.id && w.status === 'paid')
      .reduce((s, w) => s + (w.amountPaidFcfa || w.amountRequestedFcfa), 0);
    return {
      affiliateId: d.id,
      fullName: d.fullName,
      email: d.email,
      affiliateCodeId: d.affiliateCodeId || '',
      referralCode: d.referralCode || '',
      status: d.status,
      appliedAt: d.appliedAt,
      activatedAt: d.activatedAt,
      clicksCount: clicks,
      paidSalesCount: paidSales.length,
      revenueFcfa,
      commissionsFcfa: commsFcfa,
      paidWithdrawalsFcfa: paidWdFcfa,
    };
  });

  const clickRows = filteredClicks.slice(0, 300).map((c) => ({
    id: c.id,
    referralCode: c.referralCode,
    affiliateName: dossierById.get(c.affiliateId)?.fullName || c.referralCode,
    targetName: c.targetName,
    status: (c.isSuspicious
      ? 'suspicious'
      : c.isValidAttribution
        ? 'valid'
        : 'deduplicated') as 'valid' | 'suspicious' | 'deduplicated',
    reason: c.suspiciousReason,
    createdAt: c.createdAt,
  }));

  const saleRows = filteredSales.map((a) => {
    const comms = affiliateCommissionsStore.filter((c) => c.orderNumber === a.orderNumber);
    return {
      orderNumber: a.orderNumber,
      affiliateName: dossierById.get(a.affiliateId)?.fullName || a.referralCode,
      referralCode: a.referralCode,
      itemsSummary: a.itemsSummary || 'Offre SANDRINO',
      totalAmountFcfa: Number(a.totalAmount) || 0,
      paymentStatus: a.paymentStatus || 'payment_declared',
      commissionFcfa: comms.reduce((s, c) => s + c.commissionAmount, 0),
      attributedAt: a.attributedAt,
    };
  });

  const commRows = filteredComms.map((c) => ({
    id: c.id,
    orderNumber: c.orderNumber,
    affiliateName: dossierById.get(c.affiliateId)?.fullName || c.referralCode,
    referralCode: c.referralCode,
    targetName: c.targetName,
    amountFcfa: c.commissionAmount,
    status: c.status,
    createdAt: c.createdAt,
  }));

  const wdRows = filteredWithdrawals.map((w) => ({
    requestNumber: w.requestNumber,
    receiptNumber: w.receiptNumber,
    affiliateName: w.affiliateName,
    referralCode: w.referralCode,
    payoutMethod: w.payoutMethodUsed || w.payoutMethod,
    amountRequestedFcfa: w.amountRequestedFcfa,
    amountPaidFcfa: w.amountPaidFcfa,
    status: w.status,
    transactionRef: w.transactionRef,
    requestedAt: w.requestedAt,
    paidAt: w.paidAt,
  }));

  const paidOrders = filteredSales.filter((a) => a.paymentStatus === 'paid');
  const paidWithdrawals = filteredWithdrawals.filter((w) => w.status === 'paid');

  return {
    generatedAt: new Date().toISOString(),
    filters: {
      period: periodPreset,
      startDate: params.startDate,
      endDate: params.endDate,
      status: cleanStatus,
      affiliateId: cleanAffiliateId,
    },
    totals: {
      affiliatesCount: filteredDossiers.length,
      activeAffiliatesCount: filteredDossiers.filter((d) => d.status === 'active').length,
      registrationsCount: filteredDossiers.filter((d) => inRange(d.appliedAt)).length,
      pendingRegistrationsCount: filteredDossiers.filter((d) => d.status === 'pending').length,
      totalClicks: filteredClicks.length,
      validClicks: filteredClicks.filter((c) => c.isValidAttribution && !c.isSuspicious).length,
      suspiciousClicks: filteredClicks.filter((c) => c.isSuspicious).length,
      attributedOrdersCount: filteredSales.length,
      paidOrdersCount: paidOrders.length,
      attributedRevenueFcfa: paidOrders.reduce((s, a) => s + (Number(a.totalAmount) || 0), 0),
      commissionsCount: filteredComms.length,
      commissionsTotalFcfa: filteredComms.reduce((s, c) => s + c.commissionAmount, 0),
      validatedCommissionsFcfa: filteredComms
        .filter(
          (c) =>
            c.status === 'validated' ||
            c.status === 'available' ||
            c.status === 'withdrawing' ||
            c.status === 'paid'
        )
        .reduce((s, c) => s + c.commissionAmount, 0),
      availableCommissionsFcfa: filteredComms
        .filter((c) => c.status === 'available')
        .reduce((s, c) => s + c.commissionAmount, 0),
      withdrawalsCount: filteredWithdrawals.length,
      withdrawalsRequestedFcfa: filteredWithdrawals.reduce(
        (s, w) => s + w.amountRequestedFcfa,
        0
      ),
      payoutsCount: paidWithdrawals.length,
      payoutsPaidFcfa: paidWithdrawals.reduce(
        (s, w) => s + (w.amountPaidFcfa || w.amountRequestedFcfa),
        0
      ),
    },
    affiliates: affiliatesRows,
    clicks: clickRows,
    sales: saleRows,
    commissions: commRows,
    withdrawals: wdRows,
  };
}

export function generateAdminAffiliateReportsCsv(params: {
  adminEmail: string;
  reportType?: AdminAffiliateReportType;
  period?: string;
  startDate?: string;
  endDate?: string;
  status?: string;
  affiliateId?: string;
}): string {
  const report = getAdminAffiliateReports(params);
  const type = params.reportType || 'summary';
  let header: string[] = [];
  let bodyRows: unknown[][] = [];

  if (type === 'affiliates' || type === 'registrations') {
    header = [
      'Affilié',
      'E-mail',
      'Identifiant',
      'Code',
      'Statut',
      'Inscription',
      'Activation',
      'Clics valides',
      'Ventes payées',
      'CA généré (FCFA)',
      'Commissions validées (FCFA)',
      'Paiements reçus (FCFA)',
    ];
    bodyRows = report.affiliates.map((a) => [
      a.fullName,
      a.email,
      a.affiliateCodeId,
      a.referralCode,
      a.status,
      a.appliedAt,
      a.activatedAt || '',
      a.clicksCount,
      a.paidSalesCount,
      a.revenueFcfa,
      a.commissionsFcfa,
      a.paidWithdrawalsFcfa,
    ]);
  } else if (type === 'clicks') {
    header = ['Date', 'Code affilié', 'Affilié', 'Offre ciblée', 'Statut', 'Motif'];
    bodyRows = report.clicks.map((c) => [
      c.createdAt,
      c.referralCode,
      c.affiliateName,
      c.targetName,
      c.status,
      c.reason || '',
    ]);
  } else if (type === 'sales') {
    header = [
      'Date attribution',
      'N° Commande',
      'Affilié',
      'Code',
      'Détail offres',
      'Montant commande (FCFA)',
      'Statut paiement',
      'Commissions liées (FCFA)',
    ];
    bodyRows = report.sales.map((s) => [
      s.attributedAt,
      s.orderNumber,
      s.affiliateName,
      s.referralCode,
      s.itemsSummary,
      s.totalAmountFcfa,
      s.paymentStatus,
      s.commissionFcfa,
    ]);
  } else if (type === 'commissions') {
    header = [
      'Date',
      'Commande',
      'Affilié',
      'Code',
      'Offre',
      'Montant (FCFA)',
      'Statut',
    ];
    bodyRows = report.commissions.map((c) => [
      c.createdAt,
      c.orderNumber,
      c.affiliateName,
      c.referralCode,
      c.targetName,
      c.amountFcfa,
      c.status,
    ]);
  } else if (type === 'withdrawals' || type === 'payouts') {
    header = [
      'N° Demande',
      'N° Reçu',
      'Affilié',
      'Code',
      'Mode',
      'Montant demandé (FCFA)',
      'Montant versé (FCFA)',
      'Statut',
      'Réf transaction',
      'Date demande',
      'Date paiement',
    ];
    const source =
      type === 'payouts'
        ? report.withdrawals.filter((w) => w.status === 'paid')
        : report.withdrawals;
    bodyRows = source.map((w) => [
      w.requestNumber,
      w.receiptNumber || '',
      w.affiliateName,
      w.referralCode,
      w.payoutMethod,
      w.amountRequestedFcfa,
      w.amountPaidFcfa ?? '',
      w.status,
      w.transactionRef || '',
      w.requestedAt,
      w.paidAt || '',
    ]);
  } else {
    header = ['Indicateur', 'Valeur réelle'];
    bodyRows = [
      ['Affiliés totaux', report.totals.affiliatesCount],
      ['Affiliés actifs', report.totals.activeAffiliatesCount],
      ['Inscriptions sur la période', report.totals.registrationsCount],
      ['Inscriptions en attente', report.totals.pendingRegistrationsCount],
      ['Clics totaux', report.totals.totalClicks],
      ['Clics valides', report.totals.validClicks],
      ['Clics suspects', report.totals.suspiciousClicks],
      ['Commandes attribuées', report.totals.attributedOrdersCount],
      ['Ventes confirmées payées', report.totals.paidOrdersCount],
      ['Chiffre d’affaires attribué (FCFA)', report.totals.attributedRevenueFcfa],
      ['Commissions générées (FCFA)', report.totals.commissionsTotalFcfa],
      ['Commissions validées (FCFA)', report.totals.validatedCommissionsFcfa],
      ['Commissions disponibles (FCFA)', report.totals.availableCommissionsFcfa],
      ['Demandes de retrait', report.totals.withdrawalsCount],
      ['Paiements effectués', report.totals.payoutsCount],
      ['Total versé aux affiliés (FCFA)', report.totals.payoutsPaidFcfa],
    ];
  }

  const lines = [
    header.map(escapeCsvCell).join(';'),
    ...bodyRows.map((row) => row.map(escapeCsvCell).join(';')),
  ];
  return `\uFEFF${lines.join('\n')}`;
}


