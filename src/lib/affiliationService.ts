import {
  AdminAffiliateActionType,
  AdminAffiliateLinksOverview,
  AdminAffiliateOfferCatalogRow,
  AdminAffiliateOverview,
  AdminAffiliatePart4Overview,
  AdminAffiliatePart7IndividualRow,
  AdminAffiliatePart7OverviewPayload,
  AdminAffiliateReportType,
  AdminAffiliateReportsPayload,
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
  AffiliateStatsGranularity,
  AffiliateStatsPeriodPreset,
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
  OrderItem,
} from '../types/sandrino';
import { adminService } from './adminService';
import {
  ensureSupabaseReady,
  formatSupabaseWriteError,
  hasActiveSupabaseSession,
  isSupabaseAvailable,
  isSupabaseConfigured,
  supabase,
} from './supabase';

const isValidUuid = (id?: string | null): boolean =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

const AFFILIATE_ATTRIBUTION_KEY = 'sandrino_affiliate_attribution';
const VISITOR_TOKEN_KEY = 'sandrino_affiliate_visitor_token';

const DEFAULT_ACCEPTANCE_CRITERIA =
  'Être membre inscrit SANDRINO avec un compte actif, renseigner un numéro Mobile Money valide (T-Money ou Moov Money) et respecter la charte de promotion loyale.';
const DEFAULT_PROGRAM_TERMS =
  'Les commissions sont calculées uniquement sur les ventes réelles confirmées et payées. Toute fraude, auto-commande abusive ou usurpation entraîne la suspension immédiate du compte affilié.';
const DEFAULT_WITHDRAWAL_TERMS =
  'Les demandes de retrait sont vérifiées par l’administration SANDRINO avant exécution vers votre compte T-Money ou Moov Money. Seules les commissions disponibles et confirmées sont retirables.';

const DEFAULT_AFFILIATE_CONFIG: AffiliateProgramConfig = {
  programEnabled: true,
  registrationsOpen: true,
  acceptanceCriteriaText: DEFAULT_ACCEPTANCE_CRITERIA,
  programTermsText: DEFAULT_PROGRAM_TERMS,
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
  withdrawalTermsText: DEFAULT_WITHDRAWAL_TERMS,
  withdrawalInfoMessage: '',
  personalGoalsEnabled: true,
  publicLeaderboardEnabled: true,
};

export interface StoredAffiliateAttribution {
  referralCode: string;
  linkId?: string;
  capturedAt: string;
  expiresAt: string;
}

export function maskMobileMoneyNumber(raw?: string): string {
  const clean = String(raw || '').replace(/\s+/g, '');
  if (!clean) return 'Non renseigné';
  if (clean.length <= 4) return clean;
  const visiblePrefix = clean.slice(0, Math.min(4, clean.length - 2));
  const visibleSuffix = clean.slice(-2);
  const maskedLen = Math.max(2, clean.length - visiblePrefix.length - visibleSuffix.length);
  return `${visiblePrefix}${'•'.repeat(maskedLen)}${visibleSuffix}`;
}

export function normalizeAffiliateTargetPath(
  targetType?: string,
  targetId?: string,
  rawPath?: string
): string {
  const type = String(targetType || '').trim();
  const id = String(targetId || '').trim();
  const cleanRaw = String(rawPath || '').trim();

  if (type === 'product' && id) {
    return `/shop/${encodeURIComponent(id)}`;
  }
  if (type === 'service' && id) {
    return `/services/${encodeURIComponent(id)}`;
  }
  if (type === 'subscription' && id) {
    return `/checkout?type=subscription&id=${encodeURIComponent(id)}`;
  }

  if (cleanRaw) {
    const normalized = cleanRaw.startsWith('/') ? cleanRaw : `/${cleanRaw}`;
    const productLegacy = normalized.match(/^\/boutique\/([^/?#]+)(.*)$/i);
    if (productLegacy) {
      return `/shop/${productLegacy[1]}${productLegacy[2] || ''}`;
    }
    if (/^\/boutique(?:[/?#]|$)/i.test(normalized)) {
      return normalized.replace(/^\/boutique/i, '/shop');
    }
    if (/^\/abonnements(?:[/?#]|$)/i.test(normalized)) {
      try {
        const parsed = new URL(normalized, 'https://sandrino.local');
        const planId = parsed.searchParams.get('plan') || parsed.searchParams.get('id');
        if (planId) {
          return `/checkout?type=subscription&id=${encodeURIComponent(planId)}`;
        }
        return '/subscriptions';
      } catch {
        return '/subscriptions';
      }
    }
    if (/^\/services\?/i.test(normalized)) {
      try {
        const parsed = new URL(normalized, 'https://sandrino.local');
        const serviceId = parsed.searchParams.get('service') || parsed.searchParams.get('id');
        if (serviceId) {
          return `/services/${encodeURIComponent(serviceId)}`;
        }
      } catch {
        // fall through
      }
    }
    return normalized;
  }

  return '/';
}

export function buildAffiliateShareUrl(targetPath: string, referralCode: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://sandrino.app';
  const cleanCode = String(referralCode || '').trim().toUpperCase();
  const normalizedPath = normalizeAffiliateTargetPath(undefined, undefined, targetPath);
  const url = new URL(normalizedPath, origin);
  if (cleanCode) {
    url.searchParams.set('ref', cleanCode);
  }
  return url.toString();
}

function getOrCreateVisitorToken(): string | undefined {
  try {
    if (typeof window === 'undefined') return undefined;
    const fromLocal = window.localStorage.getItem(VISITOR_TOKEN_KEY);
    if (fromLocal) return fromLocal;
    const fromSession = window.sessionStorage.getItem(VISITOR_TOKEN_KEY);
    if (fromSession) {
      window.localStorage.setItem(VISITOR_TOKEN_KEY, fromSession);
      return fromSession;
    }
    const fresh = `v-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VISITOR_TOKEN_KEY, fresh);
    window.sessionStorage.setItem(VISITOR_TOKEN_KEY, fresh);
    return fresh;
  } catch {
    return undefined;
  }
}

function isDoNotTrackEnabled(): boolean {
  try {
    if (typeof navigator === 'undefined') return false;
    return navigator.doNotTrack === '1' || (navigator as any).msDoNotTrack === '1';
  } catch {
    return false;
  }
}

export function savePendingAffiliateAttribution(
  referralCode: string,
  linkId?: string,
  windowDays = 30
): void {
  try {
    if (typeof window === 'undefined' || isDoNotTrackEnabled()) return;
    const cleanCode = String(referralCode || '').trim().toUpperCase();
    if (!cleanCode) return;
    const nowMs = Date.now();
    const record: StoredAffiliateAttribution = {
      referralCode: cleanCode,
      linkId,
      capturedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + Math.max(1, windowDays) * 86_400_000).toISOString(),
    };
    window.localStorage.setItem(AFFILIATE_ATTRIBUTION_KEY, JSON.stringify(record));
  } catch {
    // ignore storage failures
  }
}

export function getPendingAffiliateAttribution(): StoredAffiliateAttribution | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(AFFILIATE_ATTRIBUTION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAffiliateAttribution;
    if (!parsed?.referralCode || !parsed?.expiresAt) {
      window.localStorage.removeItem(AFFILIATE_ATTRIBUTION_KEY);
      return null;
    }
    if (Date.parse(parsed.expiresAt) <= Date.now()) {
      window.localStorage.removeItem(AFFILIATE_ATTRIBUTION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function requireSupabaseCloud(contextLabel: string, requireSession = true): Promise<boolean> {
  const ready = await ensureSupabaseReady(true);
  if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
    throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), contextLabel));
  }
  if (ready && isSupabaseAvailable() && requireSession) {
    const active = await hasActiveSupabaseSession();
    if (!active) {
      throw new Error(
        `Session expirée ou non authentifiée sur le cloud pour enregistrer ${contextLabel}. Déconnectez-vous puis reconnectez-vous sur /login.`
      );
    }
    return true;
  }
  return ready && isSupabaseAvailable();
}

function genId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function randomCodeChars(len: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function mapStatusHistoryRow(row: any): AffiliateStatusHistoryEntry {
  return {
    id: row.id,
    affiliateId: row.affiliate_id,
    userId: row.user_id,
    previousStatus: row.previous_status,
    newStatus: row.new_status,
    reason: row.reason || undefined,
    note: row.note || undefined,
    actorRole: row.actor_role,
    actorId: row.actor_id || undefined,
    actorEmail: row.actor_email || undefined,
    createdAt: row.created_at,
  };
}

function mapAdminCommentRow(row: any): AffiliateAdminCommentRecord {
  return {
    id: row.id,
    affiliateId: row.affiliate_id,
    comment: row.comment,
    adminId: row.admin_id || undefined,
    adminEmail: row.admin_email,
    createdAt: row.created_at,
  };
}

function mapDossierRow(
  row: any,
  history: AffiliateStatusHistoryEntry[] = [],
  comments: AffiliateAdminCommentRecord[] = []
): AffiliateDossier {
  return {
    id: row.id,
    userId: row.user_id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    country: row.country,
    city: row.city,
    payoutMethod: row.payout_method,
    mobileMoneyNumber: row.mobile_money_number,
    acceptedTerms: Boolean(row.accepted_terms),
    acceptedTermsAt: row.accepted_terms_at,
    status: row.status,
    allowResubmission: Boolean(row.allow_resubmission),
    appliedAt: row.applied_at,
    activatedAt: row.activated_at || undefined,
    rejectionReason: row.rejection_reason || undefined,
    suspensionReason: row.suspension_reason || undefined,
    adminNote: row.admin_note || undefined,
    adminComments: comments,
    adminId: row.admin_id || undefined,
    adminEmail: row.admin_email || undefined,
    affiliateCodeId: row.affiliate_code_id || undefined,
    referralCode: row.referral_code || undefined,
    publicDisplayName: row.public_display_name || undefined,
    statusHistory: history,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapLinkRow(row: any, unavailableKeys?: Set<string>): AffiliateLinkRecord {
  const key = `${row.target_type}:${row.target_id}`;
  const isAvailable =
    row.target_type === 'general' || !unavailableKeys ? true : !unavailableKeys.has(key);
  return {
    id: row.id,
    affiliateId: row.affiliate_id,
    userId: row.user_id,
    affiliateCodeId: row.affiliate_code_id,
    referralCode: row.referral_code,
    targetType: row.target_type,
    targetId: row.target_id,
    targetName: row.target_name,
    targetCategory: row.target_category || undefined,
    targetPath: normalizeAffiliateTargetPath(row.target_type, row.target_id, row.target_path),
    productAvailable: isAvailable ? 'available' : 'unavailable',
    isActive: row.is_active !== false,
    suspiciousFlag: Boolean(row.suspicious_flag),
    suspiciousReason: row.suspicious_reason || undefined,
    clicksCount: Number(row.clicks_count) || 0,
    validClicksCount: Number(row.valid_clicks_count) || 0,
    blockedClicksCount: Number(row.blocked_clicks_count) || 0,
    disabledReason: row.disabled_reason || undefined,
    disabledAt: row.disabled_at || undefined,
    disabledBy: row.disabled_by || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapClickRow(row: any): AffiliateClickRecord {
  return {
    id: row.id,
    linkId: row.link_id,
    affiliateId: row.affiliate_id,
    affiliateUserId: row.affiliate_user_id,
    affiliateCodeId: row.affiliate_code_id,
    referralCode: row.referral_code,
    targetType: row.target_type,
    targetId: row.target_id,
    targetName: row.target_name,
    technicalHash: row.technical_hash,
    visitorToken: row.visitor_token || undefined,
    userAgentSummary: row.user_agent_summary || undefined,
    isValidAttribution: row.is_valid_attribution !== false,
    isSuspicious: Boolean(row.is_suspicious),
    suspiciousReason: row.suspicious_reason || undefined,
    createdAt: row.created_at,
  };
}

function mapAttributionRow(row: any): AffiliateOrderAttributionRecord {
  return {
    id: row.id,
    orderId: row.order_id,
    orderNumber: row.order_number,
    buyerUserId: row.buyer_user_id,
    affiliateId: row.affiliate_id,
    affiliateUserId: row.affiliate_user_id,
    affiliateCodeId: row.affiliate_code_id,
    referralCode: row.referral_code,
    linkId: row.link_id,
    attributionWindowDays: Number(row.attribution_window_days) || 30,
    initialClickAt: row.initial_click_at || undefined,
    itemsSummary: row.items_summary || undefined,
    ruleSnapshots: Array.isArray(row.rule_snapshots) ? row.rule_snapshots : [],
    totalAmount: Number(row.total_amount) || 0,
    refundedAmount: Number(row.refunded_amount) || 0,
    paymentStatus: (row.payment_status || 'payment_declared') as AffiliateOrderPaymentStatus,
    paymentMethod: row.payment_method || undefined,
    transactionRef: row.transaction_ref || undefined,
    paymentConfirmedAt: row.payment_confirmed_at || undefined,
    paymentUpdatedAt: row.payment_updated_at || undefined,
    paymentUpdatedBy: row.payment_updated_by || undefined,
    statusHistory: Array.isArray(row.status_history) ? row.status_history : [],
    attributedAt: row.attributed_at,
    createdAt: row.created_at,
  };
}

function mapCommissionRow(row: any): AffiliateCommissionRecord {
  return {
    id: row.id,
    attributionId: row.attribution_id,
    orderId: row.order_id,
    orderNumber: row.order_number,
    affiliateId: row.affiliate_id,
    affiliateUserId: row.affiliate_user_id,
    affiliateCodeId: row.affiliate_code_id,
    referralCode: row.referral_code,
    targetType: row.target_type,
    targetId: row.target_id,
    targetName: row.target_name,
    orderAmount: Number(row.order_amount) || 0,
    refundedOrderAmount: Number(row.refunded_order_amount) || 0,
    quantity: Number(row.quantity) || 1,
    commissionMode: row.commission_mode,
    commissionRateOrFixed: Number(row.commission_rate_or_fixed) || 0,
    originalCommissionAmount:
      row.original_commission_amount !== null && row.original_commission_amount !== undefined
        ? Number(row.original_commission_amount)
        : undefined,
    commissionAmount: Number(row.commission_amount) || 0,
    withdrawnPaidFcfa: Number(row.withdrawn_paid_fcfa) || 0,
    status: row.status,
    paymentConfirmed: Boolean(row.payment_confirmed),
    paymentConfirmedAt: row.payment_confirmed_at || undefined,
    validatedAt: row.validated_at || undefined,
    validatedBy: row.validated_by || undefined,
    availableAt: row.available_at || undefined,
    paidAt: row.paid_at || undefined,
    rejectionReason: row.rejection_reason || undefined,
    auditHistory: Array.isArray(row.audit_history) ? row.audit_history : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAdjustmentRow(row: any): AffiliateLedgerAdjustmentRecord {
  return {
    id: row.id,
    commissionId: row.commission_id,
    orderNumber: row.order_number,
    affiliateId: row.affiliate_id,
    affiliateUserId: row.affiliate_user_id,
    targetName: row.target_name,
    adjustmentAmountFcfa: Number(row.adjustment_amount_fcfa) || 0,
    reason: row.reason,
    type: row.type,
    adminEmail: row.admin_email,
    createdAt: row.created_at,
  };
}

function mapWithdrawalEventRow(row: any): AffiliateWithdrawalEventEntry {
  return {
    id: row.id,
    withdrawalId: row.withdrawal_id,
    requestNumber: row.request_number,
    previousStatus: row.previous_status || undefined,
    newStatus: row.new_status,
    action: row.action,
    actorRole: row.actor_role,
    actorId: row.actor_id || undefined,
    actorEmail: row.actor_email || undefined,
    reason: row.reason || undefined,
    note: row.note || undefined,
    amountFcfa:
      row.amount_fcfa !== null && row.amount_fcfa !== undefined ? Number(row.amount_fcfa) : undefined,
    transactionRef: row.transaction_ref || undefined,
    createdAt: row.created_at,
  };
}

function mapWithdrawalRow(
  row: any,
  events: AffiliateWithdrawalEventEntry[] = []
): AffiliateWithdrawalRequestRecord {
  return {
    id: row.id,
    requestNumber: row.request_number,
    affiliateId: row.affiliate_id,
    affiliateUserId: row.affiliate_user_id,
    affiliateCodeId: row.affiliate_code_id,
    referralCode: row.referral_code,
    affiliateName: row.affiliate_name,
    affiliateEmail: row.affiliate_email,
    amountRequestedFcfa: Number(row.amount_requested_fcfa) || 0,
    payoutMethod: row.payout_method,
    mobileMoneyNumber: row.mobile_money_number,
    accountHolderName: row.account_holder_name,
    comment: row.comment || undefined,
    status: row.status,
    reservedAmountFcfa: Number(row.reserved_amount_fcfa) || 0,
    requestedAt: row.requested_at,
    processingAt: row.processing_at || undefined,
    processingBy: row.processing_by || undefined,
    approvedAt: row.approved_at || undefined,
    approvedBy: row.approved_by || undefined,
    rejectedAt: row.rejected_at || undefined,
    rejectedBy: row.rejected_by || undefined,
    rejectionReason: row.rejection_reason || undefined,
    cancelledAt: row.cancelled_at || undefined,
    cancelledBy: row.cancelled_by || undefined,
    cancellationReason: row.cancellation_reason || undefined,
    paidAt: row.paid_at || undefined,
    paidConfirmedAt: row.paid_confirmed_at || undefined,
    paidConfirmedBy: row.paid_confirmed_by || undefined,
    amountPaidFcfa:
      row.amount_paid_fcfa !== null && row.amount_paid_fcfa !== undefined
        ? Number(row.amount_paid_fcfa)
        : undefined,
    payoutMethodUsed: row.payout_method_used || undefined,
    beneficiaryNumberUsed: row.beneficiary_number_used || undefined,
    transactionRef: row.transaction_ref || undefined,
    adminComment: row.admin_comment || undefined,
    hasPaymentProof: Boolean(row.has_payment_proof),
    paymentProofFileName: row.payment_proof_file_name || undefined,
    paymentProofMimeType: row.payment_proof_mime_type || undefined,
    receiptNumber: row.receipt_number || undefined,
    events,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAnnouncementRow(row: any): AffiliateAnnouncementRecord {
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    priority: row.priority === 'important' ? 'important' : 'info',
    recipientsCount: Number(row.recipients_count) || 0,
    adminEmail: row.admin_email,
    createdAt: row.created_at,
  };
}

function mapAuditRow(row: any): AffiliateAdminAuditEntry {
  return {
    id: row.id,
    category: row.category,
    actionType: row.action_type,
    actionLabel: row.action_label,
    targetType: row.target_type,
    targetId: row.target_id,
    targetLabel: row.target_label,
    previousValue: row.previous_value || undefined,
    newValue: row.new_value || undefined,
    reason: row.reason || undefined,
    adminId: row.admin_id || undefined,
    adminEmail: row.admin_email,
    createdAt: row.created_at,
  };
}

async function fetchSupabaseAffiliateConfig(): Promise<AffiliateProgramConfig> {
  const [{ data: cfgRow }, { data: cfgJson }] = await Promise.all([
    supabase.from('affiliate_program_config').select('*').limit(1).maybeSingle(),
    supabase
      .from('payment_settings')
      .select('settings')
      .eq('id', 'affiliate_program_config_json')
      .maybeSingle(),
  ]);

  const merged: AffiliateProgramConfig = { ...DEFAULT_AFFILIATE_CONFIG };
  if (cfgRow) {
    merged.attributionWindowDays =
      Number(cfgRow.attribution_window_days) || DEFAULT_AFFILIATE_CONFIG.attributionWindowDays;
    merged.defaultCommissionMode =
      cfgRow.default_commission_mode === 'fixed' ? 'fixed' : 'percentage';
    merged.productDefaultRate = Number(cfgRow.product_default_rate ?? 15);
    merged.serviceDefaultRate = Number(cfgRow.service_default_rate ?? 10);
    merged.subscriptionDefaultRate = Number(cfgRow.subscription_default_rate ?? 15);
    merged.productFixedAmountFcfa = Number(cfgRow.product_fixed_amount_fcfa ?? 1000);
    merged.serviceFixedAmountFcfa = Number(cfgRow.service_fixed_amount_fcfa ?? 2500);
    merged.subscriptionFixedAmountFcfa = Number(cfgRow.subscription_fixed_amount_fcfa ?? 1000);
    merged.autoValidateOnConfirmedPayment = Boolean(cfgRow.auto_validate_on_confirmed_payment);
    merged.minWithdrawalAmountFcfa = Number(cfgRow.min_withdrawal_amount_fcfa ?? 2000);
    if (cfgRow.commission_safety_delay_days !== undefined && cfgRow.commission_safety_delay_days !== null) {
      merged.commissionSafetyDelayDays = Number(cfgRow.commission_safety_delay_days) || 0;
    }
    if (typeof cfgRow.program_enabled === 'boolean') merged.programEnabled = cfgRow.program_enabled;
    if (typeof cfgRow.registrations_open === 'boolean')
      merged.registrationsOpen = cfgRow.registrations_open;
    if (cfgRow.acceptance_criteria_text)
      merged.acceptanceCriteriaText = cfgRow.acceptance_criteria_text;
    if (cfgRow.program_terms_text) merged.programTermsText = cfgRow.program_terms_text;
    if (typeof cfgRow.withdrawals_enabled === 'boolean')
      merged.withdrawalsEnabled = cfgRow.withdrawals_enabled;
    if (Array.isArray(cfgRow.enabled_withdrawal_methods))
      merged.enabledWithdrawalMethods = cfgRow.enabled_withdrawal_methods;
    if (cfgRow.withdrawal_terms_text) merged.withdrawalTermsText = cfgRow.withdrawal_terms_text;
    if (cfgRow.withdrawal_info_message !== undefined && cfgRow.withdrawal_info_message !== null)
      merged.withdrawalInfoMessage = cfgRow.withdrawal_info_message;
    if (typeof cfgRow.personal_goals_enabled === 'boolean')
      merged.personalGoalsEnabled = cfgRow.personal_goals_enabled;
    if (typeof cfgRow.public_leaderboard_enabled === 'boolean')
      merged.publicLeaderboardEnabled = cfgRow.public_leaderboard_enabled;
    merged.updatedAt = cfgRow.updated_at || undefined;
    merged.updatedBy = cfgRow.updated_by || undefined;
  }
  if (cfgJson?.settings && typeof cfgJson.settings === 'object') {
    Object.assign(merged, cfgJson.settings);
  }
  return merged;
}

function buildMemberProgramSettings(cfg: AffiliateProgramConfig): AffiliateMemberProgramSettings {
  return {
    programEnabled: cfg.programEnabled !== false,
    registrationsOpen: cfg.registrationsOpen !== false,
    acceptanceCriteriaText: cfg.acceptanceCriteriaText || DEFAULT_ACCEPTANCE_CRITERIA,
    programTermsText: cfg.programTermsText || DEFAULT_PROGRAM_TERMS,
    attributionWindowDays: cfg.attributionWindowDays || 30,
    minWithdrawalAmountFcfa: cfg.minWithdrawalAmountFcfa || 2000,
    withdrawalsEnabled: cfg.withdrawalsEnabled !== false,
  };
}

interface CatalogEntry {
  targetType: Exclude<AffiliateLinkTargetType, 'general'>;
  targetId: string;
  targetName: string;
  category: string;
  price: number;
  targetPath: string;
  available: boolean;
}

async function fetchSupabaseCatalog(): Promise<CatalogEntry[]> {
  const [{ data: productRows }, { data: subRows }, { data: servicesSetting }] = await Promise.all([
    supabase.from('products').select('id, name, category, price'),
    supabase
      .from('subscription_plans')
      .select('id, name, price, is_active')
      .order('sort_order', { ascending: true }),
    supabase
      .from('payment_settings')
      .select('settings')
      .eq('id', 'services_catalog')
      .maybeSingle(),
  ]);

  const catalog: CatalogEntry[] = [];

  if (Array.isArray(productRows)) {
    productRows.forEach((p: any) => {
      catalog.push({
        targetType: 'product',
        targetId: String(p.id),
        targetName: String(p.name || 'Produit SANDRINO'),
        category: String(p.category || 'Produits numériques'),
        price: Number(p.price) || 0,
        targetPath: `/shop/${encodeURIComponent(String(p.id))}`,
        available: true,
      });
    });
  }

  const rawServices = servicesSetting?.settings?.items;
  if (Array.isArray(rawServices)) {
    rawServices.forEach((s: any) => {
      catalog.push({
        targetType: 'service',
        targetId: String(s.id),
        targetName: String(s.name || 'Service SANDRINO'),
        category: String(s.category || 'Services'),
        price: Number(s.price) || 0,
        targetPath: `/services/${encodeURIComponent(String(s.id))}`,
        available: true,
      });
    });
  }

  if (Array.isArray(subRows)) {
    subRows.forEach((plan: any) => {
      const price = Number(plan.price) || 0;
      if (plan.id === 'free' && price <= 0) return;
      catalog.push({
        targetType: 'subscription',
        targetId: String(plan.id),
        targetName: String(plan.name || 'Abonnement SANDRINO DOCS'),
        category: 'SANDRINO DOCS',
        price,
        targetPath: `/checkout?type=subscription&id=${encodeURIComponent(String(plan.id))}`,
        available: plan.is_active !== false,
      });
    });
  }

  return catalog;
}

function resolveCommissionRuleForEntry(
  entry: CatalogEntry,
  config: AffiliateProgramConfig,
  rule?: AffiliateOfferRule
): {
  eligible: boolean;
  useCustomCommission: boolean;
  commissionMode: AffiliateCommissionMode;
  commissionValue: number;
  estimatedCommissionFcfa: number;
  commissionLabel: string;
} {
  const eligible = rule ? rule.eligible : true;
  const useCustomCommission = Boolean(rule?.useCustomCommission);
  const commissionMode: AffiliateCommissionMode =
    useCustomCommission && rule?.commissionMode
      ? rule.commissionMode
      : config.defaultCommissionMode;

  let commissionValue = 0;
  if (useCustomCommission && typeof rule?.commissionValue === 'number') {
    commissionValue = rule.commissionValue;
  } else if (commissionMode === 'fixed') {
    commissionValue =
      entry.targetType === 'service'
        ? config.serviceFixedAmountFcfa
        : entry.targetType === 'subscription'
          ? config.subscriptionFixedAmountFcfa
          : config.productFixedAmountFcfa;
  } else {
    commissionValue =
      entry.targetType === 'service'
        ? config.serviceDefaultRate
        : entry.targetType === 'subscription'
          ? config.subscriptionDefaultRate
          : config.productDefaultRate;
  }

  const estimatedCommissionFcfa =
    commissionMode === 'fixed'
      ? Math.round(commissionValue)
      : Math.round((entry.price * commissionValue) / 100);
  const commissionLabel =
    commissionMode === 'fixed'
      ? `${Math.round(commissionValue).toLocaleString('fr-FR')} FCFA / vente`
      : `${commissionValue}% (~${estimatedCommissionFcfa.toLocaleString('fr-FR')} FCFA)`;

  return {
    eligible,
    useCustomCommission,
    commissionMode,
    commissionValue,
    estimatedCommissionFcfa,
    commissionLabel,
  };
}

function computeWalletSummary(
  commissions: AffiliateCommissionRecord[],
  withdrawals: AffiliateWithdrawalRequestRecord[],
  adjustments: AffiliateLedgerAdjustmentRecord[]
): AffiliateWalletSummary {
  let totalGeneratedFcfa = 0;
  let awaitingValidationFcfa = 0;
  let validatedFcfa = 0;
  let availableFcfa = 0;
  let paidFcfa = 0;
  let cancelledFcfa = 0;

  for (const c of commissions) {
    const amt = Number(c.commissionAmount) || 0;
    const paidPart = Number(c.withdrawnPaidFcfa) || 0;
    if (c.status !== 'rejected' && c.status !== 'cancelled' && c.status !== 'cancelled_refund') {
      totalGeneratedFcfa += amt;
    } else {
      cancelledFcfa += amt;
    }

    if (c.status === 'awaiting_validation') {
      awaitingValidationFcfa += amt;
    } else if (c.status === 'validated') {
      validatedFcfa += amt;
    } else if (c.status === 'available') {
      availableFcfa += Math.max(0, amt - paidPart);
      paidFcfa += paidPart;
    } else if (c.status === 'withdrawing') {
      availableFcfa += Math.max(0, amt - paidPart);
      paidFcfa += paidPart;
    } else if (c.status === 'paid') {
      paidFcfa += Math.max(paidPart, amt);
    }
  }

  const reservedWithdrawingFcfa = withdrawals
    .filter((w) => w.status === 'pending' || w.status === 'processing' || w.status === 'approved')
    .reduce((acc, w) => acc + (Number(w.amountRequestedFcfa) || 0), 0);

  const negativeAdjustmentsFcfa = adjustments.reduce(
    (acc, a) => acc + (Number(a.adjustmentAmountFcfa) || 0),
    0
  );

  const netWithdrawableFcfa = Math.max(
    0,
    availableFcfa + negativeAdjustmentsFcfa - reservedWithdrawingFcfa
  );

  return {
    totalGeneratedFcfa,
    awaitingValidationFcfa,
    validatedFcfa,
    availableFcfa,
    reservedWithdrawingFcfa,
    paidFcfa,
    cancelledFcfa,
    negativeAdjustmentsFcfa,
    netWithdrawableFcfa,
  };
}

async function logAffiliateAuditToSupabase(entry: Omit<AffiliateAdminAuditEntry, 'id' | 'createdAt'>) {
  try {
    await supabase.from('affiliate_admin_audit_log').insert({
      id: genId('affaud'),
      category: entry.category,
      action_type: entry.actionType,
      action_label: entry.actionLabel,
      target_type: entry.targetType,
      target_id: entry.targetId,
      target_label: entry.targetLabel,
      previous_value: entry.previousValue || null,
      new_value: entry.newValue || null,
      reason: entry.reason || null,
      admin_id: isValidUuid(entry.adminId) ? entry.adminId : null,
      admin_email: entry.adminEmail,
      created_at: new Date().toISOString(),
    });
  } catch {
    // non-fatal
  }
}

function getPeriodRange(
  preset: AffiliateStatsPeriodPreset = '30d',
  customStart?: string,
  customEnd?: string
): { startMs: number; endMs: number; startIso?: string; endIso?: string } {
  const now = new Date();
  const endMs = now.getTime();
  if (preset === 'all') {
    return { startMs: 0, endMs: Number.MAX_SAFE_INTEGER };
  }
  if (preset === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return { startMs: start, endMs, startIso: new Date(start).toISOString(), endIso: now.toISOString() };
  }
  if (preset === '7d') {
    const start = endMs - 7 * 86_400_000;
    return { startMs: start, endMs, startIso: new Date(start).toISOString(), endIso: now.toISOString() };
  }
  if (preset === 'this_month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    return { startMs: start, endMs, startIso: new Date(start).toISOString(), endIso: now.toISOString() };
  }
  if (preset === 'last_month') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
    const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999).getTime();
    return {
      startMs: start,
      endMs: end,
      startIso: new Date(start).toISOString(),
      endIso: new Date(end).toISOString(),
    };
  }
  if (preset === 'custom' && customStart && customEnd) {
    const start = Date.parse(`${customStart}T00:00:00.000Z`) || endMs - 30 * 86_400_000;
    const end = Date.parse(`${customEnd}T23:59:59.999Z`) || endMs;
    return {
      startMs: start,
      endMs: end,
      startIso: new Date(start).toISOString(),
      endIso: new Date(end).toISOString(),
    };
  }
  const start = endMs - 30 * 86_400_000;
  return { startMs: start, endMs, startIso: new Date(start).toISOString(), endIso: now.toISOString() };
}

function inRange(iso: string | undefined, startMs: number, endMs: number): boolean {
  if (!iso) return false;
  const ms = Date.parse(iso);
  return !Number.isNaN(ms) && ms >= startMs && ms <= endMs;
}

function getBucketKeyAndLabel(iso: string, granularity: AffiliateStatsGranularity): {
  key: string;
  label: string;
  startIso: string;
  endIso: string;
} {
  const d = new Date(iso);
  if (granularity === 'month') {
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' });
    const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
    const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0, 23, 59, 59));
    return { key, label, startIso: start.toISOString(), endIso: end.toISOString() };
  }
  if (granularity === 'week') {
    const day = d.getUTCDay() || 7;
    const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 1));
    const sunday = new Date(monday.getTime() + 6 * 86_400_000 + 86_399_000);
    const key = monday.toISOString().slice(0, 10);
    const label = `Sem. ${monday.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}`;
    return { key, label, startIso: monday.toISOString(), endIso: sunday.toISOString() };
  }
  const key = d.toISOString().slice(0, 10);
  const label = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
  const start = new Date(`${key}T00:00:00.000Z`);
  const end = new Date(`${key}T23:59:59.999Z`);
  return { key, label, startIso: start.toISOString(), endIso: end.toISOString() };
}

function buildAnalyticsFromRecords(params: {
  clicks: AffiliateClickRecord[];
  attributions: AffiliateOrderAttributionRecord[];
  commissions: AffiliateCommissionRecord[];
  withdrawals: AffiliateWithdrawalRequestRecord[];
  adjustments: AffiliateLedgerAdjustmentRecord[];
  period: AffiliateStatsPeriodPreset;
  granularity: AffiliateStatsGranularity;
  startDate?: string;
  endDate?: string;
}): {
  range: { startMs: number; endMs: number; startIso?: string; endIso?: string };
  kpis: AffiliatePart7KpiSummary;
  hasAnyActivityInRange: boolean;
  timeSeries: AffiliateTimeSeriesPoint[];
  bestOffers: AffiliateOfferPerformanceRow[];
} {
  const range = getPeriodRange(params.period, params.startDate, params.endDate);
  const clicks = params.clicks.filter((c) => inRange(c.createdAt, range.startMs, range.endMs));
  const attrs = params.attributions.filter((a) => inRange(a.attributedAt, range.startMs, range.endMs));
  const comms = params.commissions.filter((c) => inRange(c.createdAt, range.startMs, range.endMs));

  const validClicks = clicks.filter((c) => c.isValidAttribution).length;
  const visitorsSet = new Set(clicks.map((c) => c.visitorToken || c.technicalHash).filter(Boolean));
  const confirmedSales = attrs.filter((a) => a.paymentStatus === 'paid');
  const pendingOrders = attrs.filter(
    (a) =>
      a.paymentStatus === 'pending_payment' ||
      a.paymentStatus === 'payment_declared' ||
      a.paymentStatus === 'payment_verifying'
  );
  const cancelledOrders = attrs.filter(
    (a) => a.paymentStatus === 'cancelled' || a.paymentStatus === 'rejected' || a.paymentStatus === 'refunded'
  );

  const confirmedSalesVolumeFcfa = confirmedSales.reduce(
    (sum, s) => sum + Math.max(0, (s.totalAmount || 0) - (s.refundedAmount || 0)),
    0
  );

  const walletAll = computeWalletSummary(
    params.commissions,
    params.withdrawals,
    params.adjustments
  );

  const totalCommGenerated = comms
    .filter((c) => c.status !== 'rejected' && c.status !== 'cancelled' && c.status !== 'cancelled_refund')
    .reduce((sum, c) => sum + c.commissionAmount, 0);

  const conversionRatePercent =
    validClicks > 0 ? Math.round((confirmedSales.length / validClicks) * 1000) / 10 : 0;

  const bucketMap = new Map<string, AffiliateTimeSeriesPoint>();
  const touchBucket = (iso: string) => {
    const b = getBucketKeyAndLabel(iso, params.granularity);
    if (!bucketMap.has(b.key)) {
      bucketMap.set(b.key, {
        bucketKey: b.key,
        label: b.label,
        rangeStartIso: b.startIso,
        rangeEndIso: b.endIso,
        clicks: 0,
        validClicks: 0,
        attributedOrders: 0,
        confirmedSales: 0,
        confirmedSalesVolumeFcfa: 0,
        commissionsGeneratedFcfa: 0,
      });
    }
    return bucketMap.get(b.key)!;
  };

  for (const c of clicks) {
    const pt = touchBucket(c.createdAt);
    pt.clicks += 1;
    if (c.isValidAttribution) pt.validClicks += 1;
  }
  for (const a of attrs) {
    const pt = touchBucket(a.attributedAt);
    pt.attributedOrders += 1;
    if (a.paymentStatus === 'paid') {
      pt.confirmedSales += 1;
      pt.confirmedSalesVolumeFcfa += Math.max(0, (a.totalAmount || 0) - (a.refundedAmount || 0));
    }
  }
  for (const c of comms) {
    if (c.status === 'rejected' || c.status === 'cancelled' || c.status === 'cancelled_refund') {
      continue;
    }
    const pt = touchBucket(c.createdAt);
    pt.commissionsGeneratedFcfa += c.commissionAmount;
  }

  const offerMap = new Map<string, AffiliateOfferPerformanceRow>();
  const touchOffer = (
    targetType: AffiliateOfferPerformanceRow['targetType'],
    targetId: string,
    targetName: string
  ) => {
    const key = `${targetType}:${targetId}`;
    if (!offerMap.has(key)) {
      offerMap.set(key, {
        targetType,
        targetId,
        targetName,
        clicksCount: 0,
        validClicksCount: 0,
        attributedOrdersCount: 0,
        confirmedSalesCount: 0,
        confirmedSalesVolumeFcfa: 0,
        commissionsGeneratedFcfa: 0,
      });
    }
    return offerMap.get(key)!;
  };

  for (const c of clicks) {
    const o = touchOffer(c.targetType, c.targetId, c.targetName);
    o.clicksCount += 1;
    if (c.isValidAttribution) o.validClicksCount += 1;
  }
  for (const cm of comms) {
    const o = touchOffer(cm.targetType, cm.targetId, cm.targetName);
    o.attributedOrdersCount += 1;
    if (cm.paymentConfirmed && cm.status !== 'cancelled_refund' && cm.status !== 'cancelled' && cm.status !== 'rejected') {
      o.confirmedSalesCount += 1;
      o.confirmedSalesVolumeFcfa += Math.max(0, cm.orderAmount - (cm.refundedOrderAmount || 0));
      o.commissionsGeneratedFcfa += cm.commissionAmount;
    }
  }

  const timeSeries = Array.from(bucketMap.values()).sort((a, b) =>
    a.bucketKey.localeCompare(b.bucketKey)
  );
  const bestOffers = Array.from(offerMap.values())
    .sort((a, b) => b.commissionsGeneratedFcfa - a.commissionsGeneratedFcfa || b.clicksCount - a.clicksCount)
    .slice(0, 10);

  return {
    range,
    kpis: {
      totalClicks: clicks.length,
      validClicks,
      uniqueVisitorsCount: visitorsSet.size,
      visitorsDataAvailable: clicks.length > 0,
      attributedOrdersCount: attrs.length,
      confirmedSalesCount: confirmedSales.length,
      pendingPaymentOrdersCount: pendingOrders.length,
      cancelledOrdersCount: cancelledOrders.length,
      conversionRatePercent,
      confirmedSalesVolumeFcfa,
      totalCommissionsGeneratedFcfa: totalCommGenerated,
      awaitingValidationFcfa: walletAll.awaitingValidationFcfa,
      validatedFcfa: walletAll.validatedFcfa,
      availableFcfa: walletAll.availableFcfa,
      netWithdrawableFcfa: walletAll.netWithdrawableFcfa,
      paidFcfa: walletAll.paidFcfa,
      cancelledCommissionsFcfa: walletAll.cancelledFcfa,
      negativeAdjustmentsFcfa: walletAll.negativeAdjustmentsFcfa,
    },
    hasAnyActivityInRange: clicks.length > 0 || attrs.length > 0 || comms.length > 0,
    timeSeries,
    bestOffers,
  };
}

export const affiliationService = {
  async getMyDossier(userId: string): Promise<AffiliateMemberResponse> {
    const cleanId = String(userId || '').trim();
    if (!cleanId) {
      throw new Error('Connexion requise.');
    }

    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable() && isValidUuid(cleanId)) {
      const [
        { data: accRow, error: accErr },
        { data: histRows },
        config,
        { data: annRows },
      ] = await Promise.all([
        supabase.from('affiliate_accounts').select('*').eq('user_id', cleanId).maybeSingle(),
        supabase
          .from('affiliate_status_history')
          .select('*')
          .eq('user_id', cleanId)
          .order('created_at', { ascending: false }),
        fetchSupabaseAffiliateConfig(),
        supabase
          .from('affiliate_announcements')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(30),
      ]);

      if (accErr) {
        throw new Error(formatSupabaseWriteError(accErr, 'votre dossier affilié'));
      }

      const history = Array.isArray(histRows) ? histRows.map(mapStatusHistoryRow) : [];
      const dossier = accRow ? mapDossierRow(accRow, history) : null;

      return {
        status: dossier ? dossier.status : 'not_registered',
        dossier,
        programSettings: buildMemberProgramSettings(config),
        announcements: Array.isArray(annRows) ? annRows.map(mapAnnouncementRow) : [],
      };
    }

    const res = await fetch(
      `/api/affiliation/me?userId=${encodeURIComponent(cleanId)}&viewerUserId=${encodeURIComponent(
        cleanId
      )}`,
      { cache: 'no-store' }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Impossible de charger votre dossier affiliation.');
    }
    return {
      status: data.status,
      dossier: data.dossier || null,
      programSettings: data.programSettings,
      announcements: Array.isArray(data.announcements) ? data.announcements : [],
    };
  },

  async submitApplication(payload: AffiliateApplicationPayload): Promise<AffiliateMemberResponse> {
    const fullName = String(payload.fullName || '').trim();
    const email = String(payload.email || '').trim().toLowerCase();
    const phone = String(payload.phone || '').trim();
    const country = String(payload.country || '').trim();
    const city = String(payload.city || '').trim();
    const mobileMoneyNumber = String(payload.mobileMoneyNumber || '').trim();

    if (!fullName || !email || !phone || !country || !city || !mobileMoneyNumber) {
      throw new Error('Veuillez remplir tous les champs obligatoires du formulaire d’affiliation.');
    }
    if (!payload.acceptTerms) {
      throw new Error('Vous devez accepter les conditions du programme SANDRINO AFFILIATION.');
    }

    const useSupabase = await requireSupabaseCloud('votre compte affilié', true);

    if (useSupabase && isValidUuid(payload.userId)) {
      const [config, { data: existing, error: fetchErr }] = await Promise.all([
        fetchSupabaseAffiliateConfig(),
        supabase.from('affiliate_accounts').select('*').eq('user_id', payload.userId).maybeSingle(),
      ]);

      if (fetchErr) {
        throw new Error(formatSupabaseWriteError(fetchErr, 'votre dossier affilié'));
      }
      if (config.programEnabled === false) {
        throw new Error('Le programme SANDRINO AFFILIATION est actuellement désactivé par l’administration.');
      }

      const nowIso = new Date().toISOString();
      let savedRow: any = null;
      let previousStatus: AffiliateDossier['status'] | 'not_registered' = 'not_registered';

      if (existing) {
        previousStatus = existing.status;
        if (existing.status === 'active') {
          throw new Error('Votre compte affilié est déjà actif.');
        }
        if (existing.status === 'pending') {
          throw new Error('Votre demande d’affiliation est déjà enregistrée et en attente de validation.');
        }
        if (existing.status === 'suspended') {
          throw new Error('Votre compte affilié est actuellement suspendu.');
        }
        if (existing.status === 'rejected' && !existing.allow_resubmission) {
          throw new Error(
            'Votre demande précédente a été refusée. Une nouvelle soumission doit être autorisée par l’administration.'
          );
        }

        const { data: updatedRow, error: updErr } = await supabase
          .from('affiliate_accounts')
          .update({
            full_name: fullName,
            email,
            phone,
            country,
            city,
            payout_method: payload.payoutMethod,
            mobile_money_number: mobileMoneyNumber,
            accepted_terms: true,
            accepted_terms_at: nowIso,
            status: 'pending',
            allow_resubmission: false,
            applied_at: nowIso,
            updated_at: nowIso,
          })
          .eq('id', existing.id)
          .select()
          .single();

        if (updErr) {
          throw new Error(formatSupabaseWriteError(updErr, 'votre demande d’affiliation'));
        }
        savedRow = updatedRow;
      } else {
        if (config.registrationsOpen === false) {
          throw new Error(
            'Les nouvelles inscriptions au programme d’affiliation sont temporairement fermées.'
          );
        }
        const newId = genId('aff');
        const { data: insertedRow, error: insErr } = await supabase
          .from('affiliate_accounts')
          .insert({
            id: newId,
            user_id: payload.userId,
            full_name: fullName,
            email,
            phone,
            country,
            city,
            payout_method: payload.payoutMethod,
            mobile_money_number: mobileMoneyNumber,
            accepted_terms: true,
            accepted_terms_at: nowIso,
            status: 'pending',
            allow_resubmission: false,
            applied_at: nowIso,
            created_at: nowIso,
            updated_at: nowIso,
          })
          .select()
          .single();

        if (insErr) {
          throw new Error(formatSupabaseWriteError(insErr, 'votre candidature affilié'));
        }
        savedRow = insertedRow;
      }

      const histId = genId('affhist');
      const { error: histErr } = await supabase.from('affiliate_status_history').insert({
        id: histId,
        affiliate_id: savedRow.id,
        user_id: payload.userId,
        previous_status: previousStatus,
        new_status: 'pending',
        note:
          previousStatus === 'rejected'
            ? 'Nouvelle soumission de candidature affilié'
            : 'Demande d’inscription SANDRINO AFFILIATION soumise',
        actor_role: 'member',
        actor_id: payload.userId,
        actor_email: email,
        created_at: nowIso,
      });

      if (histErr) {
        // non-fatal for dossier itself, log only
        console.warn('affiliate_status_history insert warning:', histErr.message);
      }

      try {
        await supabase.rpc('notify_admin_event_rpc', {
          p_type: 'affiliate_application',
          p_title: 'Nouvelle candidature affilié',
          p_message: `${fullName} (${email}) — ${city}, ${country} (${payload.payoutMethod} : ${mobileMoneyNumber})`,
          p_reference_id: savedRow.id,
          p_dedupe_key: `aff_apply:${savedRow.id}:${nowIso.slice(0, 16)}`,
        });
      } catch {
        // optional if RPC not yet installed
      }

      // Mirror best-effort sur le cache serveur local
      fetch('/api/affiliation/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, callerUserId: payload.userId }),
      }).catch(() => {});

      const { data: histRows } = await supabase
        .from('affiliate_status_history')
        .select('*')
        .eq('affiliate_id', savedRow.id)
        .order('created_at', { ascending: false });

      const dossier = mapDossierRow(
        savedRow,
        Array.isArray(histRows) ? histRows.map(mapStatusHistoryRow) : []
      );
      return { status: dossier.status, dossier };
    }

    const res = await fetch('/api/affiliation/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, callerUserId: payload.userId }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.dossier) {
      throw new Error(data?.error || 'Impossible de soumettre votre demande d’affiliation.');
    }
    return { status: data.status, dossier: data.dossier };
  },

  async getMyLinks(userId: string): Promise<MemberAffiliateLinksPayload> {
    const cleanId = String(userId || '').trim();
    if (!cleanId) {
      throw new Error('Connexion requise.');
    }

    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable() && isValidUuid(cleanId)) {
      const [
        { data: accRow, error: accErr },
        { data: linkRows },
        config,
        { data: ruleRows },
        catalog,
      ] = await Promise.all([
        supabase.from('affiliate_accounts').select('*').eq('user_id', cleanId).maybeSingle(),
        supabase
          .from('affiliate_links')
          .select('*')
          .eq('user_id', cleanId)
          .order('created_at', { ascending: false }),
        fetchSupabaseAffiliateConfig(),
        supabase.from('affiliate_offer_rules').select('*'),
        fetchSupabaseCatalog(),
      ]);

      if (accErr) {
        throw new Error(formatSupabaseWriteError(accErr, 'vos liens d’affiliation'));
      }

      const dossier = accRow ? mapDossierRow(accRow) : null;
      let links = Array.isArray(linkRows) ? linkRows : [];

      // Créer automatiquement le lien général si le dossier est actif mais n'en possède pas encore
      if (dossier?.status === 'active' && dossier.affiliateCodeId && dossier.referralCode) {
        const hasGeneral = links.some((l: any) => l.target_type === 'general');
        if (!hasGeneral) {
          const newGeneral = {
            id: genId('afflink'),
            affiliate_id: dossier.id,
            user_id: cleanId,
            affiliate_code_id: dossier.affiliateCodeId,
            referral_code: dossier.referralCode,
            target_type: 'general',
            target_id: 'general',
            target_name: 'Boutique & Services SANDRINO',
            target_category: 'Général',
            target_path: '/',
            is_active: true,
          };
          const { data: insertedGen } = await supabase
            .from('affiliate_links')
            .upsert(newGeneral, { onConflict: 'user_id,target_type,target_id' })
            .select()
            .maybeSingle();
          if (insertedGen) {
            links = [insertedGen, ...links];
          }
        }
      }

      const rulesMap = new Map<string, AffiliateOfferRule>();
      if (Array.isArray(ruleRows)) {
        ruleRows.forEach((r: any) => {
          rulesMap.set(`${r.target_type}:${r.target_id}`, {
            key: r.key,
            targetType: r.target_type,
            targetId: r.target_id,
            eligible: r.eligible !== false,
            useCustomCommission: Boolean(r.use_custom_commission),
            commissionMode: r.commission_mode || undefined,
            commissionValue:
              r.commission_value !== null && r.commission_value !== undefined
                ? Number(r.commission_value)
                : undefined,
            promotionConditions: r.promotion_conditions || undefined,
            updatedAt: r.updated_at,
            updatedBy: r.updated_by || undefined,
          });
        });
      }

      const unavailableKeys = new Set<string>(
        catalog.filter((c) => !c.available).map((c) => `${c.targetType}:${c.targetId}`)
      );

      const mappedLinks = links.map((row: any) => mapLinkRow(row, unavailableKeys));
      const generalLink = mappedLinks.find((l) => l.targetType === 'general') || null;
      const productLinks = mappedLinks.filter((l) => l.targetType !== 'general');

      const eligibleCatalog: AffiliateEligibleCatalogItem[] = catalog.map((item) => {
        const key = `${item.targetType}:${item.targetId}`;
        const resolved = resolveCommissionRuleForEntry(item, config, rulesMap.get(key));
        const existingLink =
          productLinks.find((l) => l.targetType === item.targetType && l.targetId === item.targetId) ||
          null;
        return {
          targetType: item.targetType,
          targetId: item.targetId,
          targetName: item.targetName,
          category: item.category,
          price: item.price,
          targetPath: item.targetPath,
          productAvailable: item.available ? 'available' : 'unavailable',
          existingLink,
          eligible: resolved.eligible,
          commissionMode: resolved.commissionMode,
          commissionValue: resolved.commissionValue,
          estimatedCommissionFcfa: resolved.estimatedCommissionFcfa,
          commissionLabel: resolved.commissionLabel,
        };
      });

      return {
        status: dossier ? dossier.status : 'not_registered',
        dossier,
        affiliateCodeId: dossier?.affiliateCodeId,
        referralCode: dossier?.referralCode,
        attributionWindowDays: config.attributionWindowDays || 30,
        generalLink,
        productLinks,
        eligibleCatalog,
      };
    }

    const res = await fetch(
      `/api/affiliation/links/me?userId=${encodeURIComponent(cleanId)}&viewerUserId=${encodeURIComponent(
        cleanId
      )}`,
      { cache: 'no-store' }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Impossible de charger vos liens d’affiliation.');
    }
    return {
      status: data.status,
      dossier: data.dossier || null,
      affiliateCodeId: data.affiliateCodeId,
      referralCode: data.referralCode,
      attributionWindowDays: Number(data.attributionWindowDays || 30),
      generalLink: data.generalLink || null,
      productLinks: Array.isArray(data.productLinks) ? data.productLinks : [],
      eligibleCatalog: Array.isArray(data.eligibleCatalog) ? data.eligibleCatalog : [],
    };
  },

  async generateLink(
    userId: string,
    targetType: AffiliateLinkTargetType,
    targetId: string
  ): Promise<AffiliateLinkRecord> {
    const useSupabase = await requireSupabaseCloud('ce lien d’affiliation', true);

    if (useSupabase && isValidUuid(userId)) {
      const [{ data: acc, error: accErr }, catalog, { data: existingLink }] = await Promise.all([
        supabase.from('affiliate_accounts').select('*').eq('user_id', userId).maybeSingle(),
        fetchSupabaseCatalog(),
        supabase
          .from('affiliate_links')
          .select('*')
          .eq('user_id', userId)
          .eq('target_type', targetType)
          .eq('target_id', targetId)
          .maybeSingle(),
      ]);

      if (accErr) {
        throw new Error(formatSupabaseWriteError(accErr, 'ce lien d’affiliation'));
      }
      if (!acc || acc.status !== 'active' || !acc.affiliate_code_id || !acc.referral_code) {
        throw new Error('Seul un compte affilié actif peut générer des liens d’affiliation.');
      }

      if (existingLink) {
        return mapLinkRow(existingLink);
      }

      let targetName = 'Boutique & Services SANDRINO';
      let targetCategory = 'Général';
      let targetPath = '/';

      if (targetType !== 'general') {
        const matched = catalog.find(
          (c) => c.targetType === targetType && c.targetId === targetId
        );
        if (!matched) {
          throw new Error('Offre introuvable dans le catalogue SANDRINO.');
        }
        const { data: ruleRow } = await supabase
          .from('affiliate_offer_rules')
          .select('eligible')
          .eq('target_type', targetType)
          .eq('target_id', targetId)
          .maybeSingle();
        if (ruleRow && ruleRow.eligible === false) {
          throw new Error('Cette offre est actuellement exclue du programme d’affiliation.');
        }
        targetName = matched.targetName;
        targetCategory = matched.category;
        targetPath = matched.targetPath;
      }

      const nowIso = new Date().toISOString();
      const { data: inserted, error: insErr } = await supabase
        .from('affiliate_links')
        .insert({
          id: genId('afflink'),
          affiliate_id: acc.id,
          user_id: userId,
          affiliate_code_id: acc.affiliate_code_id,
          referral_code: acc.referral_code,
          target_type: targetType,
          target_id: targetId,
          target_name: targetName,
          target_category: targetCategory,
          target_path: targetPath,
          is_active: true,
          created_at: nowIso,
          updated_at: nowIso,
        })
        .select()
        .single();

      if (insErr) {
        throw new Error(formatSupabaseWriteError(insErr, 'ce lien d’affiliation'));
      }
      return mapLinkRow(inserted);
    }

    const res = await fetch('/api/affiliation/links/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, callerUserId: userId, targetType, targetId }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.link) {
      throw new Error(data?.error || 'Impossible de générer ce lien d’affiliation.');
    }
    return data.link as AffiliateLinkRecord;
  },

  async trackAffiliateVisit(params: {
    code: string;
    pathname?: string;
    search?: string;
    viewerUserId?: string;
  }): Promise<{ matchedAffiliate: boolean; valid: boolean }> {
    const cleanCode = String(params.code || '').trim();
    if (!cleanCode || isDoNotTrackEnabled()) {
      return { matchedAffiliate: false, valid: false };
    }

    const searchParams = new URLSearchParams(params.search || '');
    const targetType = searchParams.get('type') || null;
    const targetId = searchParams.get('id') || null;
    const visitorToken = getOrCreateVisitorToken();

    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase.rpc('track_affiliate_click_rpc', {
          p_code: cleanCode,
          p_target_type: targetType,
          p_target_id: targetId,
          p_visitor_token: visitorToken || null,
          p_ua: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 120) : null,
        });
        if (!error && data) {
          if (data.matchedAffiliate && data.valid && data.referralCode) {
            savePendingAffiliateAttribution(
              String(data.referralCode),
              data.linkId ? String(data.linkId) : undefined,
              Number(data.attributionWindowDays || 30)
            );
          }
          return {
            matchedAffiliate: Boolean(data.matchedAffiliate),
            valid: Boolean(data.valid),
          };
        }
      } catch {
        // fallback below if RPC not yet deployed
      }
    }

    try {
      const res = await fetch('/api/affiliation/track-click', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: cleanCode,
          pathname: params.pathname || '/',
          targetType,
          targetId,
          visitorToken,
          viewerUserId: params.viewerUserId,
        }),
      });
      const data = await res.json();
      if (data?.matchedAffiliate && data?.valid && data?.referralCode) {
        savePendingAffiliateAttribution(
          data.referralCode,
          data.linkId,
          Number(data.attributionWindowDays || 30)
        );
      }
      return {
        matchedAffiliate: Boolean(data?.matchedAffiliate),
        valid: Boolean(data?.valid),
      };
    } catch {
      return { matchedAffiliate: false, valid: false };
    }
  },

  async attributeOrderToAffiliate(params: {
    orderId: string;
    orderNumber: string;
    buyerUserId: string;
    buyerEmail?: string;
    buyerPhone?: string;
    initialPaymentStatus?: 'pending_payment' | 'payment_declared';
    paymentMethod?: string;
    transactionRef?: string;
    items?: OrderItem[];
    totalAmount?: number;
  }): Promise<boolean> {
    const pending = getPendingAffiliateAttribution();
    if (!pending?.referralCode) return false;

    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable() && isValidUuid(params.buyerUserId)) {
      try {
        const { data, error } = await supabase.rpc('attribute_order_to_affiliate_rpc', {
          p_order_id: params.orderId,
          p_order_number: params.orderNumber,
          p_affiliate_code: pending.referralCode,
          p_link_id: pending.linkId || null,
          p_initial_payment_status: params.initialPaymentStatus || 'payment_declared',
          p_payment_method: params.paymentMethod || null,
          p_transaction_ref: params.transactionRef || null,
          p_items: params.items || [],
          p_total_amount: Number(params.totalAmount) || 0,
        });
        if (!error && data === true) {
          return true;
        }
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch('/api/affiliation/attribute-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: params.orderId,
          orderNumber: params.orderNumber,
          buyerUserId: params.buyerUserId,
          callerUserId: params.buyerUserId,
          buyerEmail: params.buyerEmail,
          buyerPhone: params.buyerPhone,
          affiliateCode: pending.referralCode,
          linkId: pending.linkId,
          visitorToken: getOrCreateVisitorToken(),
          attributedAtHint: pending.capturedAt,
          initialPaymentStatus: params.initialPaymentStatus || 'payment_declared',
          paymentMethod: params.paymentMethod,
          transactionRef: params.transactionRef,
          items: params.items,
          totalAmount: params.totalAmount,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async markOrderPaymentDeclared(params: {
    orderNumber: string;
    buyerUserId: string;
    paymentMethod?: string;
    transactionRef?: string;
  }): Promise<boolean> {
    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable() && isValidUuid(params.buyerUserId)) {
      try {
        const { data, error } = await supabase.rpc('declare_affiliate_order_payment_rpc', {
          p_order_number: params.orderNumber,
          p_payment_method: params.paymentMethod || null,
          p_transaction_ref: params.transactionRef || null,
        });
        if (!error && data === true) {
          return true;
        }
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch('/api/affiliation/orders/declare-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber: params.orderNumber,
          buyerUserId: params.buyerUserId,
          callerUserId: params.buyerUserId,
          paymentMethod: params.paymentMethod,
          transactionRef: params.transactionRef,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async getAdminDossiers(
    adminEmail: string,
    filters?: { search?: string; status?: string }
  ): Promise<AdminAffiliateOverview> {
    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      const [{ data: accRows, error: accErr }, { data: histRows }, { data: commentRows }] =
        await Promise.all([
          supabase
            .from('affiliate_accounts')
            .select('*')
            .order('updated_at', { ascending: false }),
          supabase
            .from('affiliate_status_history')
            .select('*')
            .order('created_at', { ascending: false }),
          supabase
            .from('affiliate_admin_comments')
            .select('*')
            .order('created_at', { ascending: false }),
        ]);

      if (accErr) {
        throw new Error(formatSupabaseWriteError(accErr, 'les dossiers affiliés'));
      }

      const histByAff = new Map<string, AffiliateStatusHistoryEntry[]>();
      (histRows || []).forEach((r: any) => {
        const mapped = mapStatusHistoryRow(r);
        const list = histByAff.get(mapped.affiliateId) || [];
        list.push(mapped);
        histByAff.set(mapped.affiliateId, list);
      });

      const commentsByAff = new Map<string, AffiliateAdminCommentRecord[]>();
      (commentRows || []).forEach((r: any) => {
        const mapped = mapAdminCommentRow(r);
        const list = commentsByAff.get(mapped.affiliateId) || [];
        list.push(mapped);
        commentsByAff.set(mapped.affiliateId, list);
      });

      const allDossiers = (accRows || []).map((row: any) =>
        mapDossierRow(row, histByAff.get(row.id) || [], commentsByAff.get(row.id) || [])
      );

      const counts = {
        total: allDossiers.length,
        pending: allDossiers.filter((d) => d.status === 'pending').length,
        active: allDossiers.filter((d) => d.status === 'active').length,
        rejected: allDossiers.filter((d) => d.status === 'rejected').length,
        suspended: allDossiers.filter((d) => d.status === 'suspended').length,
      };

      let dossiers = allDossiers;
      if (filters?.status && filters.status !== 'all') {
        dossiers = dossiers.filter((d) => d.status === filters.status);
      }
      if (filters?.search?.trim()) {
        const q = filters.search.trim().toLowerCase();
        dossiers = dossiers.filter(
          (d) =>
            d.fullName.toLowerCase().includes(q) ||
            d.email.toLowerCase().includes(q) ||
            d.phone.toLowerCase().includes(q) ||
            d.city.toLowerCase().includes(q) ||
            (d.referralCode || '').toLowerCase().includes(q) ||
            (d.affiliateCodeId || '').toLowerCase().includes(q)
        );
      }

      return { counts, dossiers };
    }

    const params = new URLSearchParams();
    params.set('adminEmail', adminEmail);
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    if (filters?.status?.trim()) params.set('status', filters.status.trim());

    const res = await fetch(`/api/admin/affiliation/dossiers?${params.toString()}`, {
      cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.overview) {
      throw new Error(data?.error || 'Impossible de charger les dossiers affiliés.');
    }
    return data.overview as AdminAffiliateOverview;
  },

  async reviewDossier(params: {
    dossierId: string;
    action: AdminAffiliateActionType;
    adminId?: string;
    adminEmail: string;
    reason?: string;
    adminNote?: string;
    allowResubmission?: boolean;
  }): Promise<AffiliateDossier> {
    const useSupabase = await requireSupabaseCloud('ce dossier affilié', true);

    if (useSupabase) {
      const { data: existing, error: fetchErr } = await supabase
        .from('affiliate_accounts')
        .select('*')
        .eq('id', params.dossierId)
        .maybeSingle();

      if (fetchErr) {
        throw new Error(formatSupabaseWriteError(fetchErr, 'ce dossier affilié'));
      }
      if (!existing) {
        throw new Error('Dossier affilié introuvable dans Supabase.');
      }

      const reasonClean = String(params.reason || '').trim();
      if ((params.action === 'reject' || params.action === 'suspend') && reasonClean.length < 3) {
        throw new Error('Un motif explicite (au moins 3 caractères) est obligatoire.');
      }

      const nowIso = new Date().toISOString();
      const prevStatus = existing.status;
      let nextStatus = existing.status;
      let affiliateCodeId = existing.affiliate_code_id || null;
      let referralCode = existing.referral_code || null;

      const patch: Record<string, any> = {
        admin_email: params.adminEmail,
        admin_id: isValidUuid(params.adminId) ? params.adminId : null,
        updated_at: nowIso,
      };
      if (params.adminNote !== undefined) {
        patch.admin_note = String(params.adminNote || '').trim() || null;
      }

      if (params.action === 'approve' || params.action === 'reactivate') {
        nextStatus = 'active';
        if (!affiliateCodeId) {
          affiliateCodeId = `SAND-AFF-${randomCodeChars(4)}`;
        }
        if (!referralCode) {
          referralCode = `AFF-${randomCodeChars(6)}`;
        }
        patch.status = 'active';
        patch.activated_at = existing.activated_at || nowIso;
        patch.allow_resubmission = false;
        patch.rejection_reason = null;
        patch.suspension_reason = null;
        patch.affiliate_code_id = affiliateCodeId;
        patch.referral_code = referralCode;
      } else if (params.action === 'reject') {
        nextStatus = 'rejected';
        patch.status = 'rejected';
        patch.rejection_reason = reasonClean;
        patch.allow_resubmission = Boolean(params.allowResubmission);
      } else if (params.action === 'suspend') {
        nextStatus = 'suspended';
        patch.status = 'suspended';
        patch.suspension_reason = reasonClean;
      }

      const { data: updatedRow, error: updErr } = await supabase
        .from('affiliate_accounts')
        .update(patch)
        .eq('id', params.dossierId)
        .select()
        .single();

      if (updErr) {
        throw new Error(formatSupabaseWriteError(updErr, 'la décision affilié'));
      }

      // Créer ou réactiver le lien général lors de l'activation
      if (nextStatus === 'active' && affiliateCodeId && referralCode) {
        await supabase.from('affiliate_links').upsert(
          {
            id: genId('afflink'),
            affiliate_id: updatedRow.id,
            user_id: updatedRow.user_id,
            affiliate_code_id: affiliateCodeId,
            referral_code: referralCode,
            target_type: 'general',
            target_id: 'general',
            target_name: 'Boutique & Services SANDRINO',
            target_category: 'Général',
            target_path: '/',
            is_active: true,
            disabled_reason: null,
            disabled_at: null,
            disabled_by: null,
            updated_at: nowIso,
          },
          { onConflict: 'user_id,target_type,target_id' }
        );
      }

      await supabase.from('affiliate_status_history').insert({
        id: genId('affhist'),
        affiliate_id: updatedRow.id,
        user_id: updatedRow.user_id,
        previous_status: prevStatus,
        new_status: nextStatus,
        reason: reasonClean || null,
        note: params.adminNote || null,
        actor_role: 'admin',
        actor_id: params.adminId || params.adminEmail,
        actor_email: params.adminEmail,
        created_at: nowIso,
      });

      const actionLabelMap: Record<AdminAffiliateActionType, string> = {
        approve: 'Activation du compte affilié',
        reject: 'Refus de la candidature affilié',
        suspend: 'Suspension du compte affilié',
        reactivate: 'Réactivation du compte affilié',
      };

      await logAffiliateAuditToSupabase({
        category: 'affiliate',
        actionType: params.action,
        actionLabel: actionLabelMap[params.action],
        targetType: 'affiliate_account',
        targetId: updatedRow.id,
        targetLabel: `${updatedRow.full_name} (${updatedRow.email})`,
        previousValue: prevStatus,
        newValue: nextStatus,
        reason: reasonClean || undefined,
        adminId: params.adminId,
        adminEmail: params.adminEmail,
      });

      // Notifier le membre
      if (isValidUuid(updatedRow.user_id)) {
        const notifMsg =
          nextStatus === 'active'
            ? `Félicitations ! Votre compte SANDRINO AFFILIATION est actif. Votre code affilié : ${referralCode}.`
            : nextStatus === 'rejected'
              ? `Votre demande d’affiliation a été refusée. Motif : ${reasonClean}`
              : `Votre compte SANDRINO AFFILIATION a été suspendu. Motif : ${reasonClean}`;

        await supabase
          .from('member_notifications')
          .insert({
            user_id: updatedRow.user_id,
            type: 'system',
            category: 'affiliation',
            title: actionLabelMap[params.action],
            message: notifMsg,
            is_read: false,
            created_at: nowIso,
          })
          .then(() => {});
      }

      // Mirror best-effort sur le cache serveur local
      fetch(`/api/admin/affiliation/dossiers/${encodeURIComponent(params.dossierId)}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      }).catch(() => {});

      const [{ data: histRows }, { data: commentRows }] = await Promise.all([
        supabase
          .from('affiliate_status_history')
          .select('*')
          .eq('affiliate_id', updatedRow.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('affiliate_admin_comments')
          .select('*')
          .eq('affiliate_id', updatedRow.id)
          .order('created_at', { ascending: false }),
      ]);

      const dossier = mapDossierRow(
        updatedRow,
        (histRows || []).map(mapStatusHistoryRow),
        (commentRows || []).map(mapAdminCommentRow)
      );

      adminService
        .logAudit({
          action: `affiliation_${params.action}`,
          target_type: 'member',
          target_id: dossier.id,
          admin_id: params.adminId || params.adminEmail,
          admin_email: params.adminEmail,
          details: {
            userId: dossier.userId,
            fullName: dossier.fullName,
            email: dossier.email,
            nextStatus: dossier.status,
            affiliateCodeId: dossier.affiliateCodeId || null,
            referralCode: dossier.referralCode || null,
            reason: params.reason || null,
          },
        })
        .catch(() => {});

      return dossier;
    }

    const res = await fetch(
      `/api/admin/affiliation/dossiers/${encodeURIComponent(params.dossierId)}/review`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: params.action,
          adminId: params.adminId,
          adminEmail: params.adminEmail,
          reason: params.reason,
          adminNote: params.adminNote,
          allowResubmission: params.allowResubmission,
        }),
      }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.dossier) {
      throw new Error(data?.error || 'Action administrative impossible.');
    }
    return data.dossier as AffiliateDossier;
  },

  async getAdminLinksOverview(
    adminEmail: string,
    filters?: { search?: string; status?: string }
  ): Promise<AdminAffiliateLinksOverview> {
    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      const [config, { data: accRows }, { data: linkRows }, { data: clickRows }, { data: attrRows }, catalog] =
        await Promise.all([
          fetchSupabaseAffiliateConfig(),
          supabase.from('affiliate_accounts').select('*').order('created_at', { ascending: false }),
          supabase.from('affiliate_links').select('*').order('created_at', { ascending: false }),
          supabase
            .from('affiliate_clicks')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(200),
          supabase
            .from('affiliate_order_attributions')
            .select('*')
            .order('attributed_at', { ascending: false })
            .limit(200),
          fetchSupabaseCatalog(),
        ]);

      const unavailableKeys = new Set<string>(
        catalog.filter((c) => !c.available).map((c) => `${c.targetType}:${c.targetId}`)
      );

      let links = (linkRows || []).map((r: any) => mapLinkRow(r, unavailableKeys));
      if (filters?.status && filters.status !== 'all') {
        if (filters.status === 'active') links = links.filter((l) => l.isActive);
        if (filters.status === 'disabled') links = links.filter((l) => !l.isActive);
        if (filters.status === 'suspicious') links = links.filter((l) => l.suspiciousFlag);
      }
      if (filters?.search?.trim()) {
        const q = filters.search.trim().toLowerCase();
        links = links.filter(
          (l) =>
            l.targetName.toLowerCase().includes(q) ||
            l.referralCode.toLowerCase().includes(q) ||
            l.affiliateCodeId.toLowerCase().includes(q)
        );
      }

      const allLinks = (linkRows || []).map((r: any) => mapLinkRow(r, unavailableKeys));
      const allClicks = (clickRows || []).map(mapClickRow);
      const allAttrs = (attrRows || []).map(mapAttributionRow);

      const affiliates = (accRows || []).map((a: any) => {
        const affLinks = allLinks.filter((l) => l.affiliateId === a.id);
        return {
          affiliateId: a.id,
          userId: a.user_id,
          fullName: a.full_name,
          email: a.email,
          status: a.status,
          affiliateCodeId: a.affiliate_code_id || undefined,
          referralCode: a.referral_code || undefined,
          linksCount: affLinks.length,
          clicksCount: affLinks.reduce((s, l) => s + l.clicksCount, 0),
          activatedAt: a.activated_at || undefined,
        };
      });

      return {
        config,
        stats: {
          totalActiveAffiliatesWithCodes: affiliates.filter(
            (a) => a.status === 'active' && Boolean(a.referralCode)
          ).length,
          totalLinks: allLinks.length,
          activeLinks: allLinks.filter((l) => l.isActive).length,
          disabledLinks: allLinks.filter((l) => !l.isActive).length,
          suspiciousLinks: allLinks.filter((l) => l.suspiciousFlag).length,
          totalClicks: allClicks.length,
          validClicks: allClicks.filter((c) => c.isValidAttribution).length,
          suspiciousClicks: allClicks.filter((c) => c.isSuspicious).length,
          preparedAttributions: allAttrs.length,
        },
        affiliates,
        links,
        recentClicks: allClicks.slice(0, 60),
        recentAttributions: allAttrs.slice(0, 60),
      };
    }

    const params = new URLSearchParams();
    params.set('adminEmail', adminEmail);
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    if (filters?.status?.trim()) params.set('status', filters.status.trim());

    const res = await fetch(`/api/admin/affiliation/links?${params.toString()}`, {
      cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.overview) {
      throw new Error(data?.error || 'Impossible de charger les liens d’affiliation.');
    }
    return data.overview as AdminAffiliateLinksOverview;
  },

  async toggleAdminLink(params: {
    linkId: string;
    isActive: boolean;
    reason?: string;
    adminEmail: string;
  }): Promise<AffiliateLinkRecord> {
    const useSupabase = await requireSupabaseCloud('ce lien d’affiliation', true);

    if (useSupabase) {
      const nowIso = new Date().toISOString();
      const { data: updated, error } = await supabase
        .from('affiliate_links')
        .update({
          is_active: params.isActive,
          disabled_reason: params.isActive ? null : params.reason || 'Désactivé par l’administration',
          disabled_at: params.isActive ? null : nowIso,
          disabled_by: params.isActive ? null : params.adminEmail,
          updated_at: nowIso,
        })
        .eq('id', params.linkId)
        .select()
        .single();

      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'ce lien d’affiliation'));
      }

      await logAffiliateAuditToSupabase({
        category: 'link',
        actionType: params.isActive ? 'enable_link' : 'disable_link',
        actionLabel: params.isActive ? 'Réactivation de lien affilié' : 'Désactivation de lien affilié',
        targetType: 'affiliate_link',
        targetId: params.linkId,
        targetLabel: `${updated.target_name} (${updated.referral_code})`,
        previousValue: params.isActive ? 'inactive' : 'active',
        newValue: params.isActive ? 'active' : 'inactive',
        reason: params.reason,
        adminEmail: params.adminEmail,
      });

      return mapLinkRow(updated);
    }

    const res = await fetch(
      `/api/admin/affiliation/links/${encodeURIComponent(params.linkId)}/toggle`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isActive: params.isActive,
          reason: params.reason,
          adminEmail: params.adminEmail,
        }),
      }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.link) {
      throw new Error(data?.error || 'Impossible de modifier ce lien d’affiliation.');
    }
    return data.link as AffiliateLinkRecord;
  },

  async getMyPart4Data(userId: string): Promise<MemberAffiliatePart4Payload> {
    const cleanId = String(userId || '').trim();
    if (!cleanId) {
      throw new Error('Connexion requise.');
    }

    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable() && isValidUuid(cleanId)) {
      const [
        { data: accRow },
        config,
        { data: clickRows },
        { data: attrRows },
        { data: commRows },
        { data: wdRows },
        { data: adjRows },
      ] = await Promise.all([
        supabase.from('affiliate_accounts').select('*').eq('user_id', cleanId).maybeSingle(),
        fetchSupabaseAffiliateConfig(),
        supabase.from('affiliate_clicks').select('*').eq('affiliate_user_id', cleanId),
        supabase
          .from('affiliate_order_attributions')
          .select('*')
          .eq('affiliate_user_id', cleanId)
          .order('attributed_at', { ascending: false }),
        supabase
          .from('affiliate_commissions')
          .select('*')
          .eq('affiliate_user_id', cleanId)
          .order('created_at', { ascending: false }),
        supabase.from('affiliate_withdrawals').select('*').eq('affiliate_user_id', cleanId),
        supabase
          .from('affiliate_commission_adjustments')
          .select('*')
          .eq('affiliate_user_id', cleanId)
          .order('created_at', { ascending: false }),
      ]);

      const clicks = (clickRows || []).map(mapClickRow);
      const attrs = (attrRows || []).map(mapAttributionRow);
      const commissions = (commRows || []).map(mapCommissionRow);
      const withdrawals = (wdRows || []).map((w: any) => mapWithdrawalRow(w));
      const adjustments = (adjRows || []).map(mapAdjustmentRow);

      const walletSummary = computeWalletSummary(commissions, withdrawals, adjustments);

      const validClicks = clicks.filter((c) => c.isValidAttribution).length;
      const paidSales = attrs.filter((a) => a.paymentStatus === 'paid');
      const pendingPaymentSales = attrs.filter((a) => a.paymentStatus === 'pending_payment');
      const verifyingSales = attrs.filter(
        (a) => a.paymentStatus === 'payment_declared' || a.paymentStatus === 'payment_verifying'
      );
      const rejectedSales = attrs.filter((a) => a.paymentStatus === 'rejected');
      const cancelledSales = attrs.filter(
        (a) => a.paymentStatus === 'cancelled' || a.paymentStatus === 'refunded'
      );

      const sales: MemberAffiliateSaleSummary[] = attrs.map((a) => {
        const orderComms = commissions.filter((c) => c.attributionId === a.id);
        const commTotal = orderComms.reduce((s, c) => s + c.commissionAmount, 0);
        const statusSummary: AffiliateCommissionStatus | 'ineligible' =
          orderComms[0]?.status || 'ineligible';
        return {
          attributionId: a.id,
          orderNumber: a.orderNumber,
          referralCode: a.referralCode,
          linkId: a.linkId,
          itemsSummary: a.itemsSummary || 'Commande SANDRINO',
          totalAmount: a.totalAmount || 0,
          paymentStatus: a.paymentStatus || 'payment_declared',
          commissionTotalAmount: commTotal,
          commissionStatusSummary: statusSummary,
          initialClickAt: a.initialClickAt,
          attributedAt: a.attributedAt,
          paymentConfirmedAt: a.paymentConfirmedAt,
        };
      });

      const offerTotals = new Map<
        string,
        {
          targetType: Exclude<AffiliateLinkTargetType, 'general'>;
          targetId: string;
          targetName: string;
          salesCount: number;
          commissionFcfa: number;
        }
      >();
      commissions
        .filter((c) => c.paymentConfirmed && c.status !== 'cancelled' && c.status !== 'cancelled_refund')
        .forEach((c) => {
          const k = `${c.targetType}:${c.targetId}`;
          const prev = offerTotals.get(k) || {
            targetType: c.targetType,
            targetId: c.targetId,
            targetName: c.targetName,
            salesCount: 0,
            commissionFcfa: 0,
          };
          prev.salesCount += 1;
          prev.commissionFcfa += c.commissionAmount;
          offerTotals.set(k, prev);
        });

      return {
        status: accRow ? accRow.status : 'not_registered',
        config,
        stats: {
          totalClicks: clicks.length,
          validClicks,
          attributedSalesCount: attrs.length,
          paidSalesCount: paidSales.length,
          pendingSalesCount: pendingPaymentSales.length + verifyingSales.length,
          pendingPaymentSalesCount: pendingPaymentSales.length,
          verifyingSalesCount: verifyingSales.length,
          rejectedSalesCount: rejectedSales.length,
          cancelledRefundedSalesCount: cancelledSales.length,
          conversionRate:
            validClicks > 0 ? Math.round((paidSales.length / validClicks) * 1000) / 10 : 0,
          pendingPaymentCommissionFcfa: commissions
            .filter((c) => c.status === 'pending_payment')
            .reduce((s, c) => s + c.commissionAmount, 0),
          awaitingValidationCommissionFcfa: walletSummary.awaitingValidationFcfa,
          validatedCommissionFcfa: walletSummary.validatedFcfa,
          availableCommissionFcfa: walletSummary.availableFcfa,
          paidCommissionFcfa: walletSummary.paidFcfa,
          rejectedCommissionFcfa: walletSummary.cancelledFcfa,
        },
        walletSummary,
        sales,
        commissions,
        adjustments,
        topOffers: Array.from(offerTotals.values())
          .sort((a, b) => b.commissionFcfa - a.commissionFcfa)
          .slice(0, 6),
      };
    }

    const res = await fetch(
      `/api/affiliation/part4/me?userId=${encodeURIComponent(cleanId)}&viewerUserId=${encodeURIComponent(
        cleanId
      )}`,
      { cache: 'no-store' }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.data) {
      throw new Error(data?.error || 'Impossible de charger vos ventes et commissions.');
    }
    return data.data as MemberAffiliatePart4Payload;
  },

  async getAdminPart4Overview(adminEmail: string): Promise<AdminAffiliatePart4Overview> {
    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      const [
        config,
        { data: ruleRows },
        catalog,
        { data: accRows },
        { data: linkRows },
        { data: clickRows },
        { data: attrRows },
        { data: commRows },
        { data: wdRows },
        { data: adjRows },
        { data: ruleHistRows },
      ] = await Promise.all([
        fetchSupabaseAffiliateConfig(),
        supabase.from('affiliate_offer_rules').select('*'),
        fetchSupabaseCatalog(),
        supabase.from('affiliate_accounts').select('*'),
        supabase.from('affiliate_links').select('*'),
        supabase.from('affiliate_clicks').select('*'),
        supabase
          .from('affiliate_order_attributions')
          .select('*')
          .order('attributed_at', { ascending: false }),
        supabase
          .from('affiliate_commissions')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase.from('affiliate_withdrawals').select('*'),
        supabase
          .from('affiliate_commission_adjustments')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('affiliate_rule_history')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(80),
      ]);

      const accById = new Map<string, any>();
      (accRows || []).forEach((a: any) => accById.set(a.id, a));

      const rulesByKey = new Map<string, AffiliateOfferRule>();
      (ruleRows || []).forEach((r: any) => {
        rulesByKey.set(`${r.target_type}:${r.target_id}`, {
          key: r.key,
          targetType: r.target_type,
          targetId: r.target_id,
          eligible: r.eligible !== false,
          useCustomCommission: Boolean(r.use_custom_commission),
          commissionMode: r.commission_mode || undefined,
          commissionValue:
            r.commission_value !== null && r.commission_value !== undefined
              ? Number(r.commission_value)
              : undefined,
          promotionConditions: r.promotion_conditions || undefined,
          updatedAt: r.updated_at,
          updatedBy: r.updated_by || undefined,
        });
      });

      const commissions = (commRows || []).map(mapCommissionRow);
      const attrs = (attrRows || []).map(mapAttributionRow);
      const withdrawals = (wdRows || []).map((w: any) => mapWithdrawalRow(w));
      const adjustments = (adjRows || []).map(mapAdjustmentRow);
      const links = (linkRows || []).map((l: any) => mapLinkRow(l));

      const offerCatalog: AdminAffiliateOfferCatalogRow[] = catalog.map((item) => {
        const key = `${item.targetType}:${item.targetId}`;
        const rule = rulesByKey.get(key);
        const resolved = resolveCommissionRuleForEntry(item, config, rule);
        const offerComms = commissions.filter(
          (c) => c.targetType === item.targetType && c.targetId === item.targetId
        );
        const paidComms = offerComms.filter((c) => c.paymentConfirmed);
        const itemLinks = links.filter(
          (l) => l.targetType === item.targetType && l.targetId === item.targetId
        );
        const affMap = new Map<string, any>();
        itemLinks.forEach((l) => {
          const acc = accById.get(l.affiliateId);
          affMap.set(l.affiliateId, {
            affiliateId: l.affiliateId,
            fullName: acc?.full_name || 'Affilié',
            referralCode: l.referralCode,
            linksCount: 1,
            clicksCount: l.clicksCount,
            salesCount: offerComms.filter((c) => c.affiliateId === l.affiliateId && c.paymentConfirmed).length,
          });
        });

        return {
          key,
          targetType: item.targetType,
          targetId: item.targetId,
          targetName: item.targetName,
          category: item.category,
          price: item.price,
          eligible: resolved.eligible,
          useCustomCommission: resolved.useCustomCommission,
          commissionMode: resolved.commissionMode,
          commissionValue: resolved.commissionValue,
          estimatedCommissionFcfa: resolved.estimatedCommissionFcfa,
          commissionLabel: resolved.commissionLabel,
          promotionConditions: rule?.promotionConditions,
          promotingAffiliates: Array.from(affMap.values()),
          salesCount: paidComms.length,
          validatedCommissionFcfa: paidComms.reduce((s, c) => s + c.commissionAmount, 0),
        };
      });

      const attributedSales = attrs.map((a) => {
        const acc = accById.get(a.affiliateId);
        const orderComms = commissions.filter((c) => c.attributionId === a.id);
        return {
          ...a,
          affiliateName: acc?.full_name || 'Affilié',
          affiliateEmail: acc?.email || '',
          commissionsCount: orderComms.length,
          commissionTotalFcfa: orderComms.reduce((s, c) => s + c.commissionAmount, 0),
          commissionStatuses: orderComms.map((c) => c.status),
        };
      });

      const adminCommissions = commissions.map((c) => {
        const acc = accById.get(c.affiliateId);
        const attr = attrs.find((a) => a.id === c.attributionId);
        return {
          ...c,
          affiliateName: acc?.full_name || 'Affilié',
          affiliateEmail: acc?.email || '',
          orderPaymentStatus: attr?.paymentStatus,
        };
      });

      const walletSummary = computeWalletSummary(commissions, withdrawals, adjustments);
      const validClicks = (clickRows || []).filter((c: any) => c.is_valid_attribution !== false).length;
      const paidAttrs = attrs.filter((a) => a.paymentStatus === 'paid');

      return {
        config,
        offerCatalog,
        attributedSales,
        commissions: adminCommissions,
        adjustments,
        ruleHistory: (ruleHistRows || []).map((r: any) => ({
          id: r.id,
          scope: r.scope,
          targetKey: r.target_key || undefined,
          targetLabel: r.target_label,
          previousSummary: r.previous_summary,
          newSummary: r.new_summary,
          adminEmail: r.admin_email,
          createdAt: r.created_at,
        })) as AffiliateRuleHistoryRecord[],
        walletSummary,
        stats: {
          totalOfferCount: offerCatalog.length,
          eligibleOfferCount: offerCatalog.filter((o) => o.eligible).length,
          totalAttributedSales: attrs.length,
          paidAttributedSales: paidAttrs.length,
          pendingAttributedSales: attrs.filter(
            (a) =>
              a.paymentStatus === 'pending_payment' ||
              a.paymentStatus === 'payment_declared' ||
              a.paymentStatus === 'payment_verifying'
          ).length,
          rejectedAttributedSales: attrs.filter((a) => a.paymentStatus === 'rejected').length,
          attributedSalesVolumeFcfa: attrs.reduce((s, a) => s + (a.totalAmount || 0), 0),
          paidSalesVolumeFcfa: paidAttrs.reduce(
            (s, a) => s + Math.max(0, (a.totalAmount || 0) - (a.refundedAmount || 0)),
            0
          ),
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
            validClicks > 0 ? Math.round((paidAttrs.length / validClicks) * 1000) / 10 : 0,
        },
        topAffiliates: (accRows || [])
          .filter((a: any) => a.status === 'active')
          .map((a: any) => {
            const affComms = commissions.filter(
              (c) =>
                c.affiliateId === a.id &&
                (c.status === 'validated' ||
                  c.status === 'available' ||
                  c.status === 'withdrawing' ||
                  c.status === 'paid')
            );
            const affPaid = attrs.filter(
              (s) => s.affiliateId === a.id && s.paymentStatus === 'paid'
            );
            return {
              affiliateId: a.id,
              fullName: a.full_name,
              referralCode: a.referral_code || '',
              salesCount: attrs.filter((s) => s.affiliateId === a.id).length,
              paidSalesCount: affPaid.length,
              validatedCommissionFcfa: affComms.reduce((s, c) => s + c.commissionAmount, 0),
            };
          })
          .sort((a, b) => b.validatedCommissionFcfa - a.validatedCommissionFcfa)
          .slice(0, 8),
        topOffers: offerCatalog
          .map((o) => ({
            targetType: o.targetType,
            targetId: o.targetId,
            targetName: o.targetName,
            salesCount: o.salesCount,
            volumeFcfa: o.price * o.salesCount,
            validatedCommissionFcfa: o.validatedCommissionFcfa,
          }))
          .sort((a, b) => b.validatedCommissionFcfa - a.validatedCommissionFcfa)
          .slice(0, 8),
      };
    }

    const res = await fetch(
      `/api/admin/affiliation/part4/overview?adminEmail=${encodeURIComponent(adminEmail)}`,
      { cache: 'no-store' }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.overview) {
      throw new Error(
        data?.error || 'Impossible de charger la configuration et les commissions.'
      );
    }
    return data.overview as AdminAffiliatePart4Overview;
  },

  async updateAdminConfig(
    adminEmail: string,
    config: Partial<AffiliateProgramConfig>
  ): Promise<AffiliateProgramConfig> {
    const useSupabase = await requireSupabaseCloud('la configuration affiliation', true);

    if (useSupabase) {
      const current = await fetchSupabaseAffiliateConfig();
      const savedConfig: AffiliateProgramConfig = {
        ...current,
        ...config,
        updatedAt: new Date().toISOString(),
        updatedBy: adminEmail,
      };
      const nowIso = savedConfig.updatedAt!;

      const fullPayload: Record<string, any> = {
        id: 'default',
        attribution_window_days: savedConfig.attributionWindowDays,
        default_commission_mode: savedConfig.defaultCommissionMode,
        product_default_rate: savedConfig.productDefaultRate,
        service_default_rate: savedConfig.serviceDefaultRate,
        subscription_default_rate: savedConfig.subscriptionDefaultRate,
        product_fixed_amount_fcfa: savedConfig.productFixedAmountFcfa,
        service_fixed_amount_fcfa: savedConfig.serviceFixedAmountFcfa,
        subscription_fixed_amount_fcfa: savedConfig.subscriptionFixedAmountFcfa,
        auto_validate_on_confirmed_payment: savedConfig.autoValidateOnConfirmedPayment,
        commission_safety_delay_days: savedConfig.commissionSafetyDelayDays ?? 0,
        min_withdrawal_amount_fcfa: savedConfig.minWithdrawalAmountFcfa,
        withdrawals_enabled: savedConfig.withdrawalsEnabled !== false,
        enabled_withdrawal_methods: savedConfig.enabledWithdrawalMethods || ['T-Money', 'Moov Money'],
        withdrawal_terms_text: savedConfig.withdrawalTermsText || DEFAULT_WITHDRAWAL_TERMS,
        withdrawal_info_message: savedConfig.withdrawalInfoMessage || '',
        personal_goals_enabled: savedConfig.personalGoalsEnabled !== false,
        public_leaderboard_enabled: savedConfig.publicLeaderboardEnabled !== false,
        program_enabled: savedConfig.programEnabled !== false,
        registrations_open: savedConfig.registrationsOpen !== false,
        acceptance_criteria_text:
          savedConfig.acceptanceCriteriaText || DEFAULT_ACCEPTANCE_CRITERIA,
        program_terms_text: savedConfig.programTermsText || DEFAULT_PROGRAM_TERMS,
        updated_at: nowIso,
        updated_by: adminEmail,
      };

      const { error: cfgErr } = await supabase.from('affiliate_program_config').upsert(fullPayload);
      if (cfgErr) {
        throw new Error(formatSupabaseWriteError(cfgErr, 'la configuration affiliation'));
      }

      const { error: jsonErr } = await supabase.from('payment_settings').upsert({
        id: 'affiliate_program_config_json',
        settings: savedConfig,
        updated_at: nowIso,
        updated_by: adminEmail,
      });
      if (jsonErr) {
        throw new Error(formatSupabaseWriteError(jsonErr, 'les options étendues affiliation'));
      }

      await logAffiliateAuditToSupabase({
        category: 'config',
        actionType: 'update_program_config',
        actionLabel: 'Mise à jour de la configuration SANDRINO AFFILIATION',
        targetType: 'affiliate_program_config',
        targetId: 'default',
        targetLabel: 'Paramètres globaux affiliation',
        newValue: `Mode=${savedConfig.defaultCommissionMode}, Seuil=${savedConfig.minWithdrawalAmountFcfa} FCFA, Programme=${savedConfig.programEnabled ? 'actif' : 'suspendu'}`,
        adminEmail,
      });

      fetch('/api/admin/affiliation/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail, config: savedConfig }),
      }).catch(() => {});

      return savedConfig;
    }

    const res = await fetch('/api/admin/affiliation/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail, config }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.config) {
      throw new Error(data?.error || 'Impossible de mettre à jour la configuration.');
    }
    return data.config as AffiliateProgramConfig;
  },

  async upsertOfferRule(params: {
    adminEmail: string;
    targetType: Exclude<AffiliateLinkTargetType, 'general'>;
    targetId: string;
    eligible: boolean;
    useCustomCommission?: boolean;
    commissionMode?: AffiliateCommissionMode;
    commissionValue?: number;
    promotionConditions?: string;
  }): Promise<AffiliateOfferRule> {
    const useSupabase = await requireSupabaseCloud('cette règle d’offre', true);
    const key = `${params.targetType}:${params.targetId}`;
    const nowIso = new Date().toISOString();

    if (useSupabase) {
      const { error } = await supabase.from('affiliate_offer_rules').upsert(
        {
          key,
          target_type: params.targetType,
          target_id: params.targetId,
          eligible: params.eligible,
          use_custom_commission: Boolean(params.useCustomCommission),
          commission_mode: params.commissionMode || null,
          commission_value:
            typeof params.commissionValue === 'number' ? params.commissionValue : null,
          promotion_conditions: params.promotionConditions?.trim() || null,
          updated_at: nowIso,
          updated_by: params.adminEmail,
        },
        { onConflict: 'key' }
      );
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'cette règle d’offre affiliation'));
      }

      await supabase.from('affiliate_rule_history').insert({
        id: genId('affrh'),
        scope: 'offer_rule',
        target_key: key,
        target_label: `${params.targetType} ${params.targetId}`,
        previous_summary: 'Règle précédente',
        new_summary: `Éligible=${params.eligible ? 'Oui' : 'Non'}, Perso=${Boolean(
          params.useCustomCommission
        )}`,
        admin_email: params.adminEmail,
        created_at: nowIso,
      });

      await logAffiliateAuditToSupabase({
        category: 'offer',
        actionType: 'upsert_offer_rule',
        actionLabel: 'Règle de commission d’offre modifiée',
        targetType: params.targetType,
        targetId: params.targetId,
        targetLabel: key,
        newValue: params.eligible ? 'Éligible' : 'Exclue',
        adminEmail: params.adminEmail,
      });

      return {
        key,
        targetType: params.targetType,
        targetId: params.targetId,
        eligible: params.eligible,
        useCustomCommission: Boolean(params.useCustomCommission),
        commissionMode: params.commissionMode,
        commissionValue: params.commissionValue,
        promotionConditions: params.promotionConditions,
        updatedAt: nowIso,
        updatedBy: params.adminEmail,
      };
    }

    const res = await fetch('/api/admin/affiliation/offer-rules', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.rule) {
      throw new Error(data?.error || 'Impossible de mettre à jour cette offre.');
    }
    return data.rule as AffiliateOfferRule;
  },

  async reviewCommission(params: {
    commissionId: string;
    action: 'approve' | 'reject' | 'cancel' | 'release';
    reason?: string;
    adminEmail: string;
  }): Promise<AffiliateCommissionRecord> {
    const useSupabase = await requireSupabaseCloud('cette commission', true);

    if (useSupabase) {
      const { data: existing, error: fetchErr } = await supabase
        .from('affiliate_commissions')
        .select('*')
        .eq('id', params.commissionId)
        .maybeSingle();

      if (fetchErr) {
        throw new Error(formatSupabaseWriteError(fetchErr, 'cette commission'));
      }
      if (!existing) {
        throw new Error('Commission introuvable dans Supabase.');
      }

      const reasonClean = String(params.reason || '').trim();
      if ((params.action === 'reject' || params.action === 'cancel') && reasonClean.length < 3) {
        throw new Error('Un motif explicite est requis pour refuser ou annuler une commission.');
      }

      const nowIso = new Date().toISOString();
      const prevStatus = existing.status as AffiliateCommissionStatus;
      let nextStatus: AffiliateCommissionStatus = prevStatus;
      const patch: Record<string, any> = { updated_at: nowIso };

      if (params.action === 'approve') {
        if (!existing.payment_confirmed) {
          throw new Error('Impossible de valider une commission dont le paiement client n’est pas confirmé.');
        }
        nextStatus = 'validated';
        patch.status = 'validated';
        patch.validated_at = nowIso;
        patch.validated_by = params.adminEmail;
      } else if (params.action === 'release') {
        if (!existing.payment_confirmed) {
          throw new Error('Impossible de rendre disponible une commission non payée.');
        }
        nextStatus = 'available';
        patch.status = 'available';
        patch.available_at = nowIso;
        if (!existing.validated_at) {
          patch.validated_at = nowIso;
          patch.validated_by = params.adminEmail;
        }
      } else if (params.action === 'reject') {
        nextStatus = 'rejected';
        patch.status = 'rejected';
        patch.rejection_reason = reasonClean;
      } else if (params.action === 'cancel') {
        nextStatus = 'cancelled';
        patch.status = 'cancelled';
        patch.rejection_reason = reasonClean;
      }

      const currentHistory: AffiliateCommissionAuditEntry[] = Array.isArray(existing.audit_history)
        ? existing.audit_history
        : [];
      const auditAction: AffiliateCommissionAuditEntry['action'] =
        params.action === 'approve'
          ? 'validated'
          : params.action === 'release'
            ? 'available'
            : 'cancelled';

      patch.audit_history = [
        ...currentHistory,
        {
          id: genId('caud'),
          action: auditAction,
          previousStatus: prevStatus,
          newStatus: nextStatus,
          newAmountFcfa: Number(existing.commission_amount) || 0,
          reason: reasonClean || undefined,
          actorRole: 'admin',
          actorEmail: params.adminEmail,
          createdAt: nowIso,
        },
      ];

      const { data: updated, error: updErr } = await supabase
        .from('affiliate_commissions')
        .update(patch)
        .eq('id', params.commissionId)
        .select()
        .single();

      if (updErr) {
        throw new Error(formatSupabaseWriteError(updErr, 'cette commission'));
      }

      await logAffiliateAuditToSupabase({
        category: 'commission',
        actionType: `commission_${params.action}`,
        actionLabel: `Commission ${nextStatus}`,
        targetType: 'affiliate_commission',
        targetId: params.commissionId,
        targetLabel: `${existing.target_name} (${existing.order_number})`,
        previousValue: prevStatus,
        newValue: nextStatus,
        reason: reasonClean || undefined,
        adminEmail: params.adminEmail,
      });

      return mapCommissionRow(updated);
    }

    const res = await fetch(
      `/api/admin/affiliation/commissions/${encodeURIComponent(params.commissionId)}/review`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: params.action,
          reason: params.reason,
          adminEmail: params.adminEmail,
        }),
      }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.commission) {
      throw new Error(data?.error || 'Action impossible sur cette commission.');
    }
    return data.commission as AffiliateCommissionRecord;
  },

  async correctCommission(params: {
    commissionId: string;
    newCommissionAmountFcfa: number;
    reason: string;
    adminEmail: string;
  }): Promise<{
    commission: AffiliateCommissionRecord;
    adjustment?: AffiliateLedgerAdjustmentRecord;
  }> {
    const useSupabase = await requireSupabaseCloud('la correction de commission', true);

    if (useSupabase) {
      const { data: existing, error: fetchErr } = await supabase
        .from('affiliate_commissions')
        .select('*')
        .eq('id', params.commissionId)
        .maybeSingle();

      if (fetchErr || !existing) {
        throw new Error(formatSupabaseWriteError(fetchErr || new Error('Commission introuvable'), 'cette commission'));
      }

      const newAmt = Math.max(0, Math.round(Number(params.newCommissionAmountFcfa) || 0));
      const oldAmt = Number(existing.commission_amount) || 0;
      const nowIso = new Date().toISOString();
      const history: AffiliateCommissionAuditEntry[] = Array.isArray(existing.audit_history)
        ? existing.audit_history
        : [];

      const { data: updated, error: updErr } = await supabase
        .from('affiliate_commissions')
        .update({
          commission_amount: newAmt,
          audit_history: [
            ...history,
            {
              id: genId('caud'),
              action: 'corrected',
              previousStatus: existing.status,
              newStatus: existing.status,
              previousAmountFcfa: oldAmt,
              newAmountFcfa: newAmt,
              reason: params.reason,
              actorRole: 'admin',
              actorEmail: params.adminEmail,
              createdAt: nowIso,
            },
          ],
          updated_at: nowIso,
        })
        .eq('id', params.commissionId)
        .select()
        .single();

      if (updErr) {
        throw new Error(formatSupabaseWriteError(updErr, 'la correction de commission'));
      }

      let adjustment: AffiliateLedgerAdjustmentRecord | undefined;
      if (existing.status === 'paid' && newAmt < oldAmt) {
        const delta = newAmt - oldAmt;
        const { data: adjRow } = await supabase
          .from('affiliate_commission_adjustments')
          .insert({
            id: genId('affadj'),
            commission_id: existing.id,
            order_number: existing.order_number,
            affiliate_id: existing.affiliate_id,
            affiliate_user_id: existing.affiliate_user_id,
            target_name: existing.target_name,
            adjustment_amount_fcfa: delta,
            reason: params.reason,
            type: 'admin_correction_clawback',
            admin_email: params.adminEmail,
            created_at: nowIso,
          })
          .select()
          .single();
        if (adjRow) {
          adjustment = mapAdjustmentRow(adjRow);
        }
      }

      await logAffiliateAuditToSupabase({
        category: 'commission',
        actionType: 'correct_commission',
        actionLabel: 'Correction manuelle du montant de commission',
        targetType: 'affiliate_commission',
        targetId: params.commissionId,
        targetLabel: `${existing.target_name} (${existing.order_number})`,
        previousValue: `${oldAmt} FCFA`,
        newValue: `${newAmt} FCFA`,
        reason: params.reason,
        adminEmail: params.adminEmail,
      });

      return { commission: mapCommissionRow(updated), adjustment };
    }

    const res = await fetch(
      `/api/admin/affiliation/commissions/${encodeURIComponent(params.commissionId)}/correct`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newCommissionAmountFcfa: params.newCommissionAmountFcfa,
          reason: params.reason,
          adminEmail: params.adminEmail,
        }),
      }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.commission) {
      throw new Error(data?.error || 'Impossible de corriger cette commission.');
    }
    return {
      commission: data.commission as AffiliateCommissionRecord,
      adjustment: data.adjustment as AffiliateLedgerAdjustmentRecord | undefined,
    };
  },

  async syncOrderPaymentStatus(params: {
    orderNumber: string;
    paymentStatus: 'payment_verifying' | 'paid' | 'rejected' | 'cancelled' | 'refunded';
    amountPaid?: number;
    note?: string;
    adminEmail: string;
  }): Promise<{ ok: boolean; updatedCommissions: number }> {
    try {
      const res = await this.updateAdminSalePaymentStatus(params);
      return { ok: res.ok, updatedCommissions: res.updatedCommissions };
    } catch {
      return { ok: false, updatedCommissions: 0 };
    }
  },

  async updateAdminSalePaymentStatus(params: {
    orderNumber: string;
    paymentStatus: 'payment_verifying' | 'paid' | 'rejected' | 'cancelled' | 'refunded';
    note?: string;
    adminEmail: string;
  }): Promise<{ ok: boolean; paymentStatus: string; updatedCommissions: number }> {
    const ready = await ensureSupabaseReady(true);
    if (ready && isSupabaseAvailable()) {
      const { data: attr, error: attrErr } = await supabase
        .from('affiliate_order_attributions')
        .select('*')
        .eq('order_number', params.orderNumber)
        .maybeSingle();

      if (attrErr) {
        throw new Error(formatSupabaseWriteError(attrErr, 'cette vente affiliée'));
      }
      if (!attr) {
        return { ok: true, paymentStatus: params.paymentStatus, updatedCommissions: 0 };
      }

      const config = await fetchSupabaseAffiliateConfig();
      const nowIso = new Date().toISOString();
      const prevStatus = attr.payment_status;
      const history = Array.isArray(attr.status_history) ? attr.status_history : [];

      const { error: updAttrErr } = await supabase
        .from('affiliate_order_attributions')
        .update({
          payment_status: params.paymentStatus,
          payment_confirmed_at:
            params.paymentStatus === 'paid' ? attr.payment_confirmed_at || nowIso : attr.payment_confirmed_at,
          payment_updated_at: nowIso,
          payment_updated_by: params.adminEmail,
          status_history: [
            ...history,
            {
              id: genId('st'),
              previousStatus: prevStatus,
              newStatus: params.paymentStatus,
              actorRole: 'admin',
              actorEmail: params.adminEmail,
              note: params.note || undefined,
              createdAt: nowIso,
            },
          ],
        })
        .eq('id', attr.id);

      if (updAttrErr) {
        throw new Error(formatSupabaseWriteError(updAttrErr, 'cette vente affiliée'));
      }

      await supabase.from('affiliate_attribution_history').insert({
        id: genId('affattrh'),
        attribution_id: attr.id,
        order_number: attr.order_number,
        previous_status: prevStatus,
        new_status: params.paymentStatus,
        actor_role: 'admin',
        actor_email: params.adminEmail,
        note: params.note || null,
        created_at: nowIso,
      });

      const { data: comms } = await supabase
        .from('affiliate_commissions')
        .select('*')
        .eq('attribution_id', attr.id);

      let updatedCount = 0;
      for (const c of comms || []) {
        const commHist: AffiliateCommissionAuditEntry[] = Array.isArray(c.audit_history)
          ? c.audit_history
          : [];
        const patch: Record<string, any> = { updated_at: nowIso };
        let nextCommStatus = c.status;

        if (params.paymentStatus === 'paid') {
          patch.payment_confirmed = true;
          patch.payment_confirmed_at = nowIso;
          if (config.autoValidateOnConfirmedPayment && (config.commissionSafetyDelayDays || 0) === 0) {
            nextCommStatus = 'available';
            patch.validated_at = nowIso;
            patch.validated_by = params.adminEmail;
            patch.available_at = nowIso;
          } else {
            nextCommStatus = 'awaiting_validation';
          }
          patch.status = nextCommStatus;
        } else if (params.paymentStatus === 'rejected') {
          nextCommStatus = 'rejected';
          patch.status = 'rejected';
          patch.rejection_reason = params.note || 'Paiement commande refusé';
        } else if (params.paymentStatus === 'cancelled') {
          nextCommStatus = 'cancelled';
          patch.status = 'cancelled';
          patch.rejection_reason = params.note || 'Commande annulée';
        } else if (params.paymentStatus === 'refunded') {
          nextCommStatus = 'cancelled_refund';
          patch.status = 'cancelled_refund';
          patch.rejection_reason = params.note || 'Commande remboursée';
        }

        patch.audit_history = [
          ...commHist,
          {
            id: genId('caud'),
            action: params.paymentStatus === 'refunded' ? 'cancelled_refund' : nextCommStatus === 'available' ? 'available' : 'cancelled',
            previousStatus: c.status,
            newStatus: nextCommStatus,
            newAmountFcfa: Number(c.commission_amount) || 0,
            reason: params.note || `Synchronisation statut paiement (${params.paymentStatus})`,
            actorRole: 'admin',
            actorEmail: params.adminEmail,
            createdAt: nowIso,
          },
        ];

        const { error: updCErr } = await supabase
          .from('affiliate_commissions')
          .update(patch)
          .eq('id', c.id);
        if (!updCErr) updatedCount += 1;
      }

      await logAffiliateAuditToSupabase({
        category: 'sale',
        actionType: 'sync_sale_payment_status',
        actionLabel: `Mise à jour statut vente affiliée : ${params.paymentStatus}`,
        targetType: 'affiliate_order',
        targetId: attr.order_number,
        targetLabel: attr.order_number,
        previousValue: prevStatus,
        newValue: params.paymentStatus,
        reason: params.note,
        adminEmail: params.adminEmail,
      });

      return { ok: true, paymentStatus: params.paymentStatus, updatedCommissions: updatedCount };
    }

    const res = await fetch('/api/admin/affiliation/orders/sync-payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Impossible de mettre à jour le statut de cette commande.');
    }
    return data;
  },

  async applyPartialRefund(params: {
    orderNumber: string;
    refundedAmountFcfa: number;
    reason: string;
    adminEmail: string;
  }): Promise<{
    matched: boolean;
    orderNumber: string;
    totalRefundedFcfa: number;
    updatedCommissions: number;
    adjustmentsCreated: number;
  }> {
    const useSupabase = await requireSupabaseCloud('ce remboursement partiel', true);

    if (useSupabase) {
      const { data: attr } = await supabase
        .from('affiliate_order_attributions')
        .select('*')
        .eq('order_number', params.orderNumber)
        .maybeSingle();

      if (!attr) {
        return {
          matched: false,
          orderNumber: params.orderNumber,
          totalRefundedFcfa: 0,
          updatedCommissions: 0,
          adjustmentsCreated: 0,
        };
      }

      const orderTotal = Math.max(1, Number(attr.total_amount) || 1);
      const nextRefunded = Math.min(
        orderTotal,
        (Number(attr.refunded_amount) || 0) + Math.max(0, Number(params.refundedAmountFcfa) || 0)
      );
      const keepRatio = Math.max(0, (orderTotal - nextRefunded) / orderTotal);
      const nowIso = new Date().toISOString();

      await supabase
        .from('affiliate_order_attributions')
        .update({ refunded_amount: nextRefunded, payment_updated_at: nowIso })
        .eq('id', attr.id);

      const { data: comms } = await supabase
        .from('affiliate_commissions')
        .select('*')
        .eq('attribution_id', attr.id);

      let updatedCommissions = 0;
      let adjustmentsCreated = 0;

      for (const c of comms || []) {
        const orig = Number(c.original_commission_amount ?? c.commission_amount) || 0;
        const oldAmt = Number(c.commission_amount) || 0;
        const nextAmt = Math.max(0, Math.round(orig * keepRatio));

        if (c.status === 'paid' && nextAmt < oldAmt) {
          const delta = nextAmt - oldAmt;
          const { error: adjErr } = await supabase.from('affiliate_commission_adjustments').insert({
            id: genId('affadj'),
            commission_id: c.id,
            order_number: attr.order_number,
            affiliate_id: c.affiliate_id,
            affiliate_user_id: c.affiliate_user_id,
            target_name: c.target_name,
            adjustment_amount_fcfa: delta,
            reason: params.reason,
            type: 'partial_refund_clawback',
            admin_email: params.adminEmail,
            created_at: nowIso,
          });
          if (!adjErr) adjustmentsCreated += 1;
        }

        const { error: updErr } = await supabase
          .from('affiliate_commissions')
          .update({
            commission_amount: nextAmt,
            refunded_order_amount: nextRefunded,
            updated_at: nowIso,
          })
          .eq('id', c.id);
        if (!updErr) updatedCommissions += 1;
      }

      return {
        matched: true,
        orderNumber: params.orderNumber,
        totalRefundedFcfa: nextRefunded,
        updatedCommissions,
        adjustmentsCreated,
      };
    }

    const res = await fetch('/api/admin/affiliation/orders/partial-refund', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Impossible d’enregistrer ce remboursement partiel.');
    }
    return data;
  },

  async getMemberPart7Dashboard(params: {
    userId: string;
    period?: AffiliateStatsPeriodPreset;
    startDate?: string;
    endDate?: string;
    granularity?: AffiliateStatsGranularity;
    sortBy?: AffiliateLeaderboardSortBy;
  }): Promise<MemberAffiliatePart7DashboardPayload> {
    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable() && isValidUuid(params.userId)) {
      const [
        { data: accRow },
        config,
        { data: clickRows },
        { data: attrRows },
        { data: commRows },
        { data: wdRows },
        { data: adjRows },
        { data: goalRows },
        leaderboardRpc,
      ] = await Promise.all([
        supabase.from('affiliate_accounts').select('*').eq('user_id', params.userId).maybeSingle(),
        fetchSupabaseAffiliateConfig(),
        supabase.from('affiliate_clicks').select('*').eq('affiliate_user_id', params.userId),
        supabase
          .from('affiliate_order_attributions')
          .select('*')
          .eq('affiliate_user_id', params.userId),
        supabase.from('affiliate_commissions').select('*').eq('affiliate_user_id', params.userId),
        supabase.from('affiliate_withdrawals').select('*').eq('affiliate_user_id', params.userId),
        supabase
          .from('affiliate_commission_adjustments')
          .select('*')
          .eq('affiliate_user_id', params.userId),
        supabase
          .from('affiliate_personal_goals')
          .select('*')
          .eq('affiliate_user_id', params.userId)
          .order('created_at', { ascending: false }),
        configPromiseLeaderboardSafe(),
      ]);

      const clicks = (clickRows || []).map(mapClickRow);
      const attrs = (attrRows || []).map(mapAttributionRow);
      const commissions = (commRows || []).map(mapCommissionRow);
      const withdrawals = (wdRows || []).map((w: any) => mapWithdrawalRow(w));
      const adjustments = (adjRows || []).map(mapAdjustmentRow);

      const analytics = buildAnalyticsFromRecords({
        clicks,
        attributions: attrs,
        commissions,
        withdrawals,
        adjustments,
        period: params.period || '30d',
        granularity: params.granularity || 'day',
        startDate: params.startDate,
        endDate: params.endDate,
      });

      const totalValidClicksAllTime = clicks.filter((c) => c.isValidAttribution).length;
      const totalConfirmedSalesAllTime = attrs.filter((a) => a.paymentStatus === 'paid').length;
      const totalConfirmedCommAllTime = commissions
        .filter((c) => c.paymentConfirmed && c.status !== 'cancelled_refund' && c.status !== 'cancelled' && c.status !== 'rejected')
        .reduce((s, c) => s + c.commissionAmount, 0);

      const goals: AffiliatePersonalGoalProgress[] = (goalRows || []).map((g: any) => {
        const currentValue =
          g.metric === 'clicks'
            ? totalValidClicksAllTime
            : g.metric === 'confirmed_sales'
              ? totalConfirmedSalesAllTime
              : totalConfirmedCommAllTime;
        const target = Math.max(1, Number(g.target_value) || 1);
        const progressPercent = Math.min(100, Math.round((currentValue / target) * 100));
        return {
          id: g.id,
          affiliateId: g.affiliate_id,
          affiliateUserId: g.affiliate_user_id,
          title: g.title,
          metric: g.metric,
          targetValue: target,
          periodLabel: g.period_label || undefined,
          createdAt: g.created_at,
          updatedAt: g.updated_at,
          currentValue,
          progressPercent,
          achieved: currentValue >= target,
          isMotivationalOnly: true,
        };
      });

      const activityHistory: AffiliateActivityHistoryItem[] = [
        ...attrs.slice(0, 30).map((a) => ({
          id: `act-attr-${a.id}`,
          type: (a.paymentStatus === 'paid' ? 'sale_confirmed' : 'order_attributed') as AffiliateActivityHistoryItem['type'],
          typeLabel: a.paymentStatus === 'paid' ? 'Vente confirmée' : 'Commande attribuée',
          occurredAt: a.attributedAt,
          title: `Commande ${a.orderNumber}`,
          detail: a.itemsSummary || 'Offre SANDRINO',
          amountFcfa: a.totalAmount,
          statusLabel: a.paymentStatus === 'paid' ? 'Payée' : 'En attente',
          statusTone: (a.paymentStatus === 'paid' ? 'emerald' : 'amber') as AffiliateActivityHistoryItem['statusTone'],
          referenceCode: a.orderNumber,
        })),
        ...commissions.slice(0, 30).map((c) => ({
          id: `act-comm-${c.id}`,
          type: (c.status === 'paid'
            ? 'commission_paid'
            : c.status === 'available'
              ? 'commission_available'
              : c.status === 'validated'
                ? 'commission_validated'
                : 'commission_created') as AffiliateActivityHistoryItem['type'],
          typeLabel: 'Commission',
          occurredAt: c.createdAt,
          title: c.targetName,
          detail: `Commande ${c.orderNumber}`,
          amountFcfa: c.commissionAmount,
          statusLabel: c.status,
          statusTone: (c.status === 'paid' || c.status === 'available'
            ? 'emerald'
            : c.status === 'cancelled' || c.status === 'rejected'
              ? 'red'
              : 'blue') as AffiliateActivityHistoryItem['statusTone'],
          referenceCode: c.orderNumber,
        })),
      ].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

      const sortBy = params.sortBy || 'confirmed_sales_amount';
      const sortedLeaderboard = [...leaderboardRpc]
        .sort((a, b) =>
          sortBy === 'confirmed_sales_count'
            ? b.confirmedSalesCount - a.confirmedSalesCount
            : sortBy === 'commissions_generated'
              ? b.commissionsGeneratedFcfa - a.commissionsGeneratedFcfa
              : b.confirmedSalesVolumeFcfa - a.confirmedSalesVolumeFcfa
        )
        .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

      return {
        status: 'active',
        period: params.period || '30d',
        granularity: params.granularity || 'day',
        rangeStartIso: analytics.range.startIso,
        rangeEndIso: analytics.range.endIso,
        referralCode: accRow?.referral_code || '',
        affiliateCodeId: accRow?.affiliate_code_id || '',
        publicDisplayName: accRow?.public_display_name || undefined,
        attributionWindowDays: config.attributionWindowDays || 30,
        kpis: analytics.kpis,
        hasAnyActivityInRange: analytics.hasAnyActivityInRange,
        timeSeries: analytics.timeSeries,
        bestOffers: analytics.bestOffers,
        activityHistory,
        goalsEnabled: config.personalGoalsEnabled !== false,
        goals,
        leaderboardEnabled: config.publicLeaderboardEnabled !== false,
        leaderboardSortBy: sortBy,
        leaderboard: sortedLeaderboard,
      };
    }

    const qs = new URLSearchParams({
      userId: params.userId,
      viewerUserId: params.userId,
    });
    if (params.period) qs.set('period', params.period);
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    if (params.granularity) qs.set('granularity', params.granularity);
    if (params.sortBy) qs.set('sortBy', params.sortBy);

    const res = await fetch(`/api/affiliation/part7/me?${qs.toString()}`, {
      cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.dashboard) {
      throw new Error(data?.error || 'Impossible de charger votre tableau de bord d’affiliation.');
    }
    return data.dashboard as MemberAffiliatePart7DashboardPayload;
  },

  async saveMemberPersonalGoal(params: {
    userId: string;
    goalId?: string;
    title: string;
    metric: AffiliateGoalMetric;
    targetValue: number;
    periodLabel?: string;
  }): Promise<AffiliatePersonalGoalRecord> {
    const useSupabase = await requireSupabaseCloud('cet objectif personnel', true);
    if (useSupabase && isValidUuid(params.userId)) {
      const { data: acc } = await supabase
        .from('affiliate_accounts')
        .select('id, status')
        .eq('user_id', params.userId)
        .maybeSingle();

      if (!acc || acc.status !== 'active') {
        throw new Error('Seul un affilié actif peut enregistrer un objectif personnel.');
      }

      const nowIso = new Date().toISOString();
      const id = params.goalId || genId('affgoal');
      const { data: saved, error } = await supabase
        .from('affiliate_personal_goals')
        .upsert({
          id,
          affiliate_id: acc.id,
          affiliate_user_id: params.userId,
          title: params.title.trim(),
          metric: params.metric,
          target_value: Math.max(1, Number(params.targetValue) || 1),
          period_label: params.periodLabel?.trim() || null,
          updated_at: nowIso,
        })
        .select()
        .single();

      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'cet objectif personnel'));
      }
      return {
        id: saved.id,
        affiliateId: saved.affiliate_id,
        affiliateUserId: saved.affiliate_user_id,
        title: saved.title,
        metric: saved.metric,
        targetValue: Number(saved.target_value),
        periodLabel: saved.period_label || undefined,
        createdAt: saved.created_at,
        updatedAt: saved.updated_at,
      };
    }

    const res = await fetch('/api/affiliation/part7/goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: params.userId,
        viewerUserId: params.userId,
        goalId: params.goalId,
        title: params.title,
        metric: params.metric,
        targetValue: params.targetValue,
        periodLabel: params.periodLabel,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.goal) {
      throw new Error(data?.error || 'Impossible d’enregistrer cet objectif.');
    }
    return data.goal as AffiliatePersonalGoalRecord;
  },

  async deleteMemberPersonalGoal(params: {
    userId: string;
    goalId: string;
  }): Promise<{ deleted: boolean }> {
    const useSupabase = await requireSupabaseCloud('la suppression de cet objectif', true);
    if (useSupabase && isValidUuid(params.userId)) {
      const { error } = await supabase
        .from('affiliate_personal_goals')
        .delete()
        .eq('id', params.goalId)
        .eq('affiliate_user_id', params.userId);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la suppression de cet objectif'));
      }
      return { deleted: true };
    }

    const qs = new URLSearchParams({
      userId: params.userId,
      viewerUserId: params.userId,
    });
    const res = await fetch(
      `/api/affiliation/part7/goals/${encodeURIComponent(params.goalId)}?${qs.toString()}`,
      { method: 'DELETE' }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Impossible de supprimer cet objectif.');
    }
    return { deleted: Boolean(data.deleted) };
  },

  async updateMemberPublicDisplayName(params: {
    userId: string;
    publicDisplayName: string;
  }): Promise<string> {
    const clean = String(params.publicDisplayName || '').trim().slice(0, 60);
    const useSupabase = await requireSupabaseCloud('votre pseudonyme public', true);
    if (useSupabase && isValidUuid(params.userId)) {
      const { error } = await supabase
        .from('affiliate_accounts')
        .update({ public_display_name: clean || null, updated_at: new Date().toISOString() })
        .eq('user_id', params.userId)
        .eq('status', 'active');
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'votre pseudonyme public'));
      }
      return clean;
    }

    const res = await fetch('/api/affiliation/part7/display-name', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: params.userId,
        viewerUserId: params.userId,
        publicDisplayName: clean,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Impossible de mettre à jour votre pseudonyme.');
    }
    return String(data.publicDisplayName || '');
  },

  async getAdminPart7Overview(params: {
    adminEmail: string;
    period?: AffiliateStatsPeriodPreset;
    startDate?: string;
    endDate?: string;
    granularity?: AffiliateStatsGranularity;
    sortBy?: AffiliateLeaderboardSortBy;
    affiliateId?: string;
  }): Promise<AdminAffiliatePart7OverviewPayload> {
    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      const [config, { data: accRows }, { data: clickRows }, { data: attrRows }, { data: commRows }, { data: wdRows }, { data: adjRows }] =
        await Promise.all([
          fetchSupabaseAffiliateConfig(),
          supabase.from('affiliate_accounts').select('*'),
          supabase.from('affiliate_clicks').select('*'),
          supabase.from('affiliate_order_attributions').select('*'),
          supabase.from('affiliate_commissions').select('*'),
          supabase.from('affiliate_withdrawals').select('*'),
          supabase.from('affiliate_commission_adjustments').select('*'),
        ]);

      const accs = accRows || [];
      const clicks = (clickRows || []).map(mapClickRow);
      const attrs = (attrRows || []).map(mapAttributionRow);
      const commissions = (commRows || []).map(mapCommissionRow);
      const withdrawals = (wdRows || []).map((w: any) => mapWithdrawalRow(w));
      const adjustments = (adjRows || []).map(mapAdjustmentRow);

      const analytics = buildAnalyticsFromRecords({
        clicks,
        attributions: attrs,
        commissions,
        withdrawals,
        adjustments,
        period: params.period || '30d',
        granularity: params.granularity || 'day',
        startDate: params.startDate,
        endDate: params.endDate,
      });

      const affiliatesPerformance: AdminAffiliatePart7IndividualRow[] = accs.map((a: any) => {
        const affClicks = clicks.filter((c) => c.affiliateId === a.id);
        const affAttrs = attrs.filter((s) => s.affiliateId === a.id);
        const affComms = commissions.filter((c) => c.affiliateId === a.id);
        const affWds = withdrawals.filter((w) => w.affiliateId === a.id);
        const affAdjs = adjustments.filter((ad) => ad.affiliateId === a.id);
        const sub = buildAnalyticsFromRecords({
          clicks: affClicks,
          attributions: affAttrs,
          commissions: affComms,
          withdrawals: affWds,
          adjustments: affAdjs,
          period: params.period || '30d',
          granularity: params.granularity || 'day',
          startDate: params.startDate,
          endDate: params.endDate,
        });
        return {
          affiliateId: a.id,
          userId: a.user_id,
          fullName: a.full_name,
          email: a.email,
          status: a.status,
          affiliateCodeId: a.affiliate_code_id || '',
          referralCode: a.referral_code || '',
          publicDisplayName: a.public_display_name || undefined,
          totalClicks: sub.kpis.totalClicks,
          validClicks: sub.kpis.validClicks,
          uniqueVisitorsCount: sub.kpis.uniqueVisitorsCount,
          attributedOrdersCount: sub.kpis.attributedOrdersCount,
          confirmedSalesCount: sub.kpis.confirmedSalesCount,
          pendingPaymentOrdersCount: sub.kpis.pendingPaymentOrdersCount,
          cancelledOrdersCount: sub.kpis.cancelledOrdersCount,
          conversionRatePercent: sub.kpis.conversionRatePercent,
          confirmedSalesVolumeFcfa: sub.kpis.confirmedSalesVolumeFcfa,
          totalCommissionsGeneratedFcfa: sub.kpis.totalCommissionsGeneratedFcfa,
          awaitingValidationFcfa: sub.kpis.awaitingValidationFcfa,
          validatedFcfa: sub.kpis.validatedFcfa,
          availableFcfa: sub.kpis.availableFcfa,
          netWithdrawableFcfa: sub.kpis.netWithdrawableFcfa,
          paidFcfa: sub.kpis.paidFcfa,
          bestOffers: sub.bestOffers,
        };
      });

      const sortBy = params.sortBy || 'confirmed_sales_amount';
      const leaderboard: AffiliateLeaderboardEntry[] = affiliatesPerformance
        .filter((a) => a.status === 'active')
        .sort((a, b) =>
          sortBy === 'confirmed_sales_count'
            ? b.confirmedSalesCount - a.confirmedSalesCount
            : sortBy === 'commissions_generated'
              ? b.totalCommissionsGeneratedFcfa - a.totalCommissionsGeneratedFcfa
              : b.confirmedSalesVolumeFcfa - a.confirmedSalesVolumeFcfa
        )
        .map((a, idx) => ({
          rank: idx + 1,
          affiliateId: a.affiliateId,
          displayName: a.publicDisplayName || a.fullName,
          referralCode: a.referralCode,
          confirmedSalesCount: a.confirmedSalesCount,
          confirmedSalesVolumeFcfa: a.confirmedSalesVolumeFcfa,
          commissionsGeneratedFcfa: a.totalCommissionsGeneratedFcfa,
          status: a.status,
        }));

      return {
        period: params.period || '30d',
        granularity: params.granularity || 'day',
        rangeStartIso: analytics.range.startIso,
        rangeEndIso: analytics.range.endIso,
        leaderboardSortBy: sortBy,
        config,
        counts: {
          totalAffiliates: accs.length,
          activeAffiliates: accs.filter((a: any) => a.status === 'active').length,
          suspendedAffiliates: accs.filter((a: any) => a.status === 'suspended').length,
          pendingAffiliates: accs.filter((a: any) => a.status === 'pending').length,
          rejectedAffiliates: accs.filter((a: any) => a.status === 'rejected').length,
        },
        kpis: analytics.kpis,
        hasAnyActivityInRange: analytics.hasAnyActivityInRange,
        timeSeries: analytics.timeSeries,
        bestOffers: analytics.bestOffers,
        leaderboard,
        affiliatesPerformance,
        selectedAffiliateDetail: params.affiliateId
          ? affiliatesPerformance.find((a) => a.affiliateId === params.affiliateId) || null
          : null,
      };
    }

    const qs = new URLSearchParams({ adminEmail: params.adminEmail });
    if (params.period) qs.set('period', params.period);
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    if (params.granularity) qs.set('granularity', params.granularity);
    if (params.sortBy) qs.set('sortBy', params.sortBy);
    if (params.affiliateId) qs.set('affiliateId', params.affiliateId);

    const res = await fetch(`/api/admin/affiliation/part7/overview?${qs.toString()}`, {
      cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.overview) {
      throw new Error(data?.error || 'Impossible de charger les statistiques affiliation.');
    }
    return data.overview as AdminAffiliatePart7OverviewPayload;
  },

  async getMemberWithdrawals(userId: string): Promise<MemberAffiliateWithdrawalsPayload> {
    const cleanId = String(userId || '').trim();
    if (!cleanId) {
      throw new Error('Connexion requise pour consulter vos retraits.');
    }

    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable() && isValidUuid(cleanId)) {
      const [{ data: accRow }, config, { data: commRows }, { data: adjRows }, { data: wdRows }] =
        await Promise.all([
          supabase.from('affiliate_accounts').select('*').eq('user_id', cleanId).maybeSingle(),
          fetchSupabaseAffiliateConfig(),
          supabase.from('affiliate_commissions').select('*').eq('affiliate_user_id', cleanId),
          supabase
            .from('affiliate_commission_adjustments')
            .select('*')
            .eq('affiliate_user_id', cleanId),
          supabase
            .from('affiliate_withdrawals')
            .select('*')
            .eq('affiliate_user_id', cleanId)
            .order('requested_at', { ascending: false }),
        ]);

      const wdIds = (wdRows || []).map((w: any) => w.id);
      const { data: evRows } = wdIds.length
        ? await supabase
            .from('affiliate_withdrawal_events')
            .select('*')
            .in('withdrawal_id', wdIds)
            .order('created_at', { ascending: false })
        : { data: [] };

      const evByWd = new Map<string, AffiliateWithdrawalEventEntry[]>();
      (evRows || []).forEach((r: any) => {
        const mapped = mapWithdrawalEventRow(r);
        const list = evByWd.get(mapped.withdrawalId) || [];
        list.push(mapped);
        evByWd.set(mapped.withdrawalId, list);
      });

      const dossier = accRow ? mapDossierRow(accRow) : null;
      const commissions = (commRows || []).map(mapCommissionRow);
      const adjustments = (adjRows || []).map(mapAdjustmentRow);
      const withdrawals = (wdRows || []).map((w: any) => mapWithdrawalRow(w, evByWd.get(w.id) || []));
      const walletSummary = computeWalletSummary(commissions, withdrawals, adjustments);

      const reasons: string[] = [];
      if (!dossier || dossier.status !== 'active') {
        reasons.push('Votre compte affilié doit être actif pour demander un retrait.');
      }
      if (config.withdrawalsEnabled === false) {
        reasons.push('Les demandes de retrait sont temporairement suspendues.');
      }
      if (walletSummary.netWithdrawableFcfa < config.minWithdrawalAmountFcfa) {
        reasons.push(
          `Solde retirable inférieur au minimum requis (${config.minWithdrawalAmountFcfa.toLocaleString(
            'fr-FR'
          )} FCFA).`
        );
      }

      return {
        status: dossier ? dossier.status : 'not_registered',
        dossier,
        config: {
          minWithdrawalAmountFcfa: config.minWithdrawalAmountFcfa,
          withdrawalsEnabled: config.withdrawalsEnabled !== false,
          enabledWithdrawalMethods: config.enabledWithdrawalMethods || ['T-Money', 'Moov Money'],
          withdrawalTermsText: config.withdrawalTermsText || DEFAULT_WITHDRAWAL_TERMS,
          withdrawalInfoMessage: config.withdrawalInfoMessage || '',
        },
        walletSummary,
        eligibility: {
          canRequestWithdrawal: reasons.length === 0,
          reasons,
          maxWithdrawableFcfa: walletSummary.netWithdrawableFcfa,
        },
        prefill: {
          payoutMethod: dossier?.payoutMethod || 'T-Money',
          mobileMoneyNumber: dossier?.mobileMoneyNumber || dossier?.phone || '',
          accountHolderName: dossier?.fullName || '',
        },
        withdrawals,
      };
    }

    const qs = new URLSearchParams({
      userId: cleanId,
      viewerUserId: cleanId,
    });
    const res = await fetch(`/api/affiliation/withdrawals/me?${qs.toString()}`, {
      cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.data) {
      throw new Error(data?.error || 'Impossible de charger vos retraits d’affiliation.');
    }
    return data.data as MemberAffiliateWithdrawalsPayload;
  },

  async createMemberWithdrawal(params: {
    userId: string;
    amountFcfa: number;
    payoutMethod: 'T-Money' | 'Moov Money';
    mobileMoneyNumber: string;
    accountHolderName: string;
    comment?: string;
  }): Promise<AffiliateWithdrawalRequestRecord> {
    const useSupabase = await requireSupabaseCloud('cette demande de retrait', true);

    if (useSupabase && isValidUuid(params.userId)) {
      const { data: withdrawalId, error: rpcErr } = await supabase.rpc(
        'request_affiliate_withdrawal',
        {
          p_amount_fcfa: Math.round(Number(params.amountFcfa) || 0),
          p_payout_method: params.payoutMethod,
          p_mobile_money_number: params.mobileMoneyNumber.trim(),
          p_account_holder_name: params.accountHolderName.trim(),
          p_comment: params.comment?.trim() || null,
        }
      );

      if (rpcErr) {
        throw new Error(formatSupabaseWriteError(rpcErr, 'cette demande de retrait'));
      }

      const { data: wdRow, error: fetchErr } = await supabase
        .from('affiliate_withdrawals')
        .select('*')
        .eq('id', String(withdrawalId))
        .single();

      if (fetchErr || !wdRow) {
        throw new Error(formatSupabaseWriteError(fetchErr || new Error('Retrait introuvable'), 'ce retrait'));
      }

      try {
        await supabase.rpc('notify_admin_event_rpc', {
          p_type: 'affiliate_withdrawal_requested',
          p_title: 'Nouvelle demande de retrait affilié',
          p_message: `${wdRow.affiliate_name} (${wdRow.referral_code}) demande ${Number(
            wdRow.amount_requested_fcfa
          ).toLocaleString('fr-FR')} FCFA via ${wdRow.payout_method}.`,
          p_reference_id: wdRow.id,
          p_dedupe_key: `aff_wd:${wdRow.id}`,
        });
      } catch {
        // non-fatal
      }

      const { data: evRows } = await supabase
        .from('affiliate_withdrawal_events')
        .select('*')
        .eq('withdrawal_id', wdRow.id)
        .order('created_at', { ascending: false });

      return mapWithdrawalRow(wdRow, (evRows || []).map(mapWithdrawalEventRow));
    }

    const res = await fetch('/api/affiliation/withdrawals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: params.userId,
        viewerUserId: params.userId,
        amountFcfa: params.amountFcfa,
        payoutMethod: params.payoutMethod,
        mobileMoneyNumber: params.mobileMoneyNumber,
        accountHolderName: params.accountHolderName,
        comment: params.comment,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.withdrawal) {
      throw new Error(data?.error || 'Impossible d’enregistrer cette demande de retrait.');
    }
    return data.withdrawal as AffiliateWithdrawalRequestRecord;
  },

  async getWithdrawalReceiptJson(params: {
    withdrawalId: string;
    viewerUserId?: string;
    adminEmail?: string;
  }): Promise<AffiliateWithdrawalReceiptPayload> {
    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      const { data: w, error } = await supabase
        .from('affiliate_withdrawals')
        .select('*')
        .eq('id', params.withdrawalId)
        .maybeSingle();

      if (!error && w && w.status === 'paid' && w.receipt_number) {
        return {
          receiptNumber: w.receipt_number,
          requestNumber: w.request_number,
          withdrawalId: w.id,
          affiliateId: w.affiliate_id,
          affiliateCodeId: w.affiliate_code_id,
          referralCode: w.referral_code,
          affiliateName: w.affiliate_name,
          affiliateEmail: w.affiliate_email,
          accountHolderName: w.account_holder_name,
          amountRequestedFcfa: Number(w.amount_requested_fcfa) || 0,
          amountPaidFcfa: Number(w.amount_paid_fcfa) || 0,
          payoutMethodUsed: w.payout_method_used || w.payout_method,
          beneficiaryNumberUsed: w.beneficiary_number_used || w.mobile_money_number,
          transactionRef: w.transaction_ref || undefined,
          adminComment: w.admin_comment || undefined,
          paidAt: w.paid_at,
          paidConfirmedAt: w.paid_confirmed_at || w.paid_at,
          paidConfirmedBy: w.paid_confirmed_by || 'Administration SANDRINO',
          requestedAt: w.requested_at,
          hasPaymentProof: Boolean(w.has_payment_proof),
        };
      }
    }

    const qs = new URLSearchParams({ format: 'json' });
    if (params.viewerUserId) qs.set('viewerUserId', params.viewerUserId);
    if (params.adminEmail) qs.set('adminEmail', params.adminEmail);
    const res = await fetch(
      `/api/affiliation/withdrawals/${encodeURIComponent(params.withdrawalId)}/receipt?${qs.toString()}`,
      { cache: 'no-store' }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.receipt) {
      throw new Error(data?.error || 'Reçu introuvable.');
    }
    return data.receipt as AffiliateWithdrawalReceiptPayload;
  },

  getWithdrawalReceiptPdfUrl(params: {
    withdrawalId: string;
    viewerUserId?: string;
    adminEmail?: string;
  }): string {
    const qs = new URLSearchParams({ format: 'pdf' });
    if (params.viewerUserId) qs.set('viewerUserId', params.viewerUserId);
    if (params.adminEmail) qs.set('adminEmail', params.adminEmail);
    return `/api/affiliation/withdrawals/${encodeURIComponent(params.withdrawalId)}/receipt?${qs.toString()}`;
  },

  getWithdrawalProofUrl(params: {
    withdrawalId: string;
    viewerUserId?: string;
    adminEmail?: string;
  }): string {
    const qs = new URLSearchParams();
    if (params.viewerUserId) qs.set('viewerUserId', params.viewerUserId);
    if (params.adminEmail) qs.set('adminEmail', params.adminEmail);
    return `/api/affiliation/withdrawals/${encodeURIComponent(params.withdrawalId)}/proof?${qs.toString()}`;
  },

  async getAdminWithdrawalsOverview(params: {
    adminEmail: string;
    search?: string;
    status?: string;
    period?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<AdminAffiliateWithdrawalsOverviewPayload> {
    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      const [config, { data: wdRows }, { data: evRows }, { data: accRows }, { data: commRows }, { data: adjRows }] =
        await Promise.all([
          fetchSupabaseAffiliateConfig(),
          supabase
            .from('affiliate_withdrawals')
            .select('*')
            .order('requested_at', { ascending: false }),
          supabase
            .from('affiliate_withdrawal_events')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(300),
          supabase.from('affiliate_accounts').select('*'),
          supabase.from('affiliate_commissions').select('*'),
          supabase.from('affiliate_commission_adjustments').select('*'),
        ]);

      const accById = new Map<string, any>();
      (accRows || []).forEach((a: any) => accById.set(a.id, a));

      const evByWd = new Map<string, AffiliateWithdrawalEventEntry[]>();
      const allEvents = (evRows || []).map(mapWithdrawalEventRow);
      allEvents.forEach((ev) => {
        const list = evByWd.get(ev.withdrawalId) || [];
        list.push(ev);
        evByWd.set(ev.withdrawalId, list);
      });

      const allComms = (commRows || []).map(mapCommissionRow);
      const allAdjs = (adjRows || []).map(mapAdjustmentRow);
      const allWds = (wdRows || []).map((w: any) => mapWithdrawalRow(w, evByWd.get(w.id) || []));

      let filteredWds = allWds;
      if (params.status && params.status !== 'all') {
        filteredWds = filteredWds.filter((w) => w.status === params.status);
      }
      if (params.search?.trim()) {
        const q = params.search.trim().toLowerCase();
        filteredWds = filteredWds.filter(
          (w) =>
            w.requestNumber.toLowerCase().includes(q) ||
            w.affiliateName.toLowerCase().includes(q) ||
            w.affiliateEmail.toLowerCase().includes(q) ||
            w.referralCode.toLowerCase().includes(q) ||
            w.mobileMoneyNumber.toLowerCase().includes(q)
        );
      }
      if (params.period && params.period !== 'all') {
        const range = getPeriodRange(
          params.period as AffiliateStatsPeriodPreset,
          params.startDate,
          params.endDate
        );
        filteredWds = filteredWds.filter((w) => inRange(w.requestedAt, range.startMs, range.endMs));
      }

      const rows: AdminAffiliateWithdrawalRow[] = filteredWds.map((w) => {
        const acc = accById.get(w.affiliateId);
        const wallet = computeWalletSummary(
          allComms.filter((c) => c.affiliateId === w.affiliateId),
          allWds.filter((x) => x.affiliateId === w.affiliateId),
          allAdjs.filter((ad) => ad.affiliateId === w.affiliateId)
        );
        return {
          ...w,
          affiliateStatus: acc?.status || 'active',
          affiliatePhone: acc?.phone || w.mobileMoneyNumber,
          affiliateCity: acc?.city || '',
          affiliateCountry: acc?.country || 'Togo',
          dossierPayoutMethod: acc?.payout_method || w.payoutMethod,
          dossierMobileMoneyNumber: acc?.mobile_money_number || w.mobileMoneyNumber,
          affiliateWalletSummary: wallet,
        };
      });

      return {
        config,
        counts: {
          total: allWds.length,
          pending: allWds.filter((w) => w.status === 'pending').length,
          processing: allWds.filter((w) => w.status === 'processing').length,
          approved: allWds.filter((w) => w.status === 'approved').length,
          paid: allWds.filter((w) => w.status === 'paid').length,
          rejected: allWds.filter((w) => w.status === 'rejected').length,
          cancelled: allWds.filter((w) => w.status === 'cancelled').length,
        },
        totals: {
          pendingAndProcessingFcfa: allWds
            .filter((w) => w.status === 'pending' || w.status === 'processing')
            .reduce((s, w) => s + w.amountRequestedFcfa, 0),
          approvedUnpaidFcfa: allWds
            .filter((w) => w.status === 'approved')
            .reduce((s, w) => s + w.amountRequestedFcfa, 0),
          reservedTotalFcfa: allWds
            .filter((w) => w.status === 'pending' || w.status === 'processing' || w.status === 'approved')
            .reduce((s, w) => s + w.amountRequestedFcfa, 0),
          totalPaidFcfa: allWds
            .filter((w) => w.status === 'paid')
            .reduce((s, w) => s + (w.amountPaidFcfa || w.amountRequestedFcfa), 0),
        },
        withdrawals: rows,
        auditLog: allEvents
          .filter((ev) => {
            const ts = Date.parse(ev.createdAt);
            return Number.isFinite(ts) && ts >= Date.now() - 24 * 60 * 60 * 1000;
          })
          .slice(0, 100),
      };
    }

    const qs = new URLSearchParams({ adminEmail: params.adminEmail });
    if (params.search) qs.set('search', params.search);
    if (params.status) qs.set('status', params.status);
    if (params.period) qs.set('period', params.period);
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);

    const res = await fetch(`/api/admin/affiliation/withdrawals?${qs.toString()}`, {
      cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.overview) {
      throw new Error(data?.error || 'Impossible de charger la gestion des retraits.');
    }
    return data.overview as AdminAffiliateWithdrawalsOverviewPayload;
  },

  async reviewAdminWithdrawal(params: {
    withdrawalId: string;
    action: 'processing' | 'approve' | 'reject' | 'cancel';
    reason?: string;
    adminNote?: string;
    adminEmail: string;
  }): Promise<AffiliateWithdrawalRequestRecord> {
    const useSupabase = await requireSupabaseCloud('ce retrait affilié', true);

    if (useSupabase) {
      const { data: existing, error: fetchErr } = await supabase
        .from('affiliate_withdrawals')
        .select('*')
        .eq('id', params.withdrawalId)
        .maybeSingle();

      if (fetchErr || !existing) {
        throw new Error(formatSupabaseWriteError(fetchErr || new Error('Retrait introuvable'), 'ce retrait'));
      }

      const reasonClean = String(params.reason || '').trim();
      if ((params.action === 'reject' || params.action === 'cancel') && reasonClean.length < 3) {
        throw new Error('Un motif explicite (au moins 3 caractères) est obligatoire.');
      }

      const nowIso = new Date().toISOString();
      const prevStatus = existing.status as AffiliateWithdrawalStatus;
      let nextStatus: AffiliateWithdrawalStatus = prevStatus;
      const patch: Record<string, any> = {
        admin_comment: params.adminNote || existing.admin_comment || null,
        updated_at: nowIso,
      };

      if (params.action === 'processing') {
        nextStatus = 'processing';
        patch.status = 'processing';
        patch.processing_at = nowIso;
        patch.processing_by = params.adminEmail;
      } else if (params.action === 'approve') {
        nextStatus = 'approved';
        patch.status = 'approved';
        patch.approved_at = nowIso;
        patch.approved_by = params.adminEmail;
      } else if (params.action === 'reject') {
        nextStatus = 'rejected';
        patch.status = 'rejected';
        patch.rejected_at = nowIso;
        patch.rejected_by = params.adminEmail;
        patch.rejection_reason = reasonClean;
        patch.reserved_amount_fcfa = 0;
      } else if (params.action === 'cancel') {
        nextStatus = 'cancelled';
        patch.status = 'cancelled';
        patch.cancelled_at = nowIso;
        patch.cancelled_by = params.adminEmail;
        patch.cancellation_reason = reasonClean;
        patch.reserved_amount_fcfa = 0;
      }

      const { data: updated, error: updErr } = await supabase
        .from('affiliate_withdrawals')
        .update(patch)
        .eq('id', params.withdrawalId)
        .select()
        .single();

      if (updErr) {
        throw new Error(formatSupabaseWriteError(updErr, 'ce retrait affilié'));
      }

      await supabase.from('affiliate_withdrawal_events').insert({
        id: genId('affwdev'),
        withdrawal_id: updated.id,
        request_number: updated.request_number,
        previous_status: prevStatus,
        new_status: nextStatus,
        action:
          params.action === 'processing'
            ? 'processing'
            : params.action === 'approve'
              ? 'approved'
              : params.action === 'reject'
                ? 'rejected'
                : 'cancelled',
        actor_role: 'admin',
        actor_email: params.adminEmail,
        reason: reasonClean || null,
        note: params.adminNote || null,
        amount_fcfa: Number(updated.amount_requested_fcfa) || 0,
        created_at: nowIso,
      });

      await logAffiliateAuditToSupabase({
        category: 'withdrawal',
        actionType: `withdrawal_${params.action}`,
        actionLabel: `Retrait ${updated.request_number} → ${nextStatus}`,
        targetType: 'affiliate_withdrawal',
        targetId: updated.id,
        targetLabel: `${updated.request_number} (${updated.affiliate_name})`,
        previousValue: prevStatus,
        newValue: nextStatus,
        reason: reasonClean || undefined,
        adminEmail: params.adminEmail,
      });

      const { data: evRows } = await supabase
        .from('affiliate_withdrawal_events')
        .select('*')
        .eq('withdrawal_id', updated.id)
        .order('created_at', { ascending: false });

      return mapWithdrawalRow(updated, (evRows || []).map(mapWithdrawalEventRow));
    }

    const res = await fetch(
      `/api/admin/affiliation/withdrawals/${encodeURIComponent(params.withdrawalId)}/review`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: params.action,
          reason: params.reason,
          adminNote: params.adminNote,
          adminEmail: params.adminEmail,
        }),
      }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.withdrawal) {
      throw new Error(data?.error || 'Action impossible sur cette demande de retrait.');
    }
    return data.withdrawal as AffiliateWithdrawalRequestRecord;
  },

  async confirmAdminWithdrawalPayment(params: {
    withdrawalId: string;
    amountPaidFcfa: number;
    payoutMethodUsed: AffiliatePayoutMethod;
    beneficiaryNumberUsed: string;
    paidAt: string;
    transactionRef?: string;
    proofBase64?: string;
    proofFileName?: string;
    proofMimeType?: string;
    adminComment?: string;
    adminEmail: string;
  }): Promise<AffiliateWithdrawalRequestRecord> {
    const useSupabase = await requireSupabaseCloud('le paiement de ce retrait', true);

    if (useSupabase) {
      const { data: existing, error: fetchErr } = await supabase
        .from('affiliate_withdrawals')
        .select('*')
        .eq('id', params.withdrawalId)
        .maybeSingle();

      if (fetchErr || !existing) {
        throw new Error(formatSupabaseWriteError(fetchErr || new Error('Retrait introuvable'), 'ce retrait'));
      }

      const nowIso = new Date().toISOString();
      const paidAmt = Math.round(Number(params.amountPaidFcfa) || 0);
      const receiptNumber =
        existing.receipt_number ||
        `REC-RET-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${randomCodeChars(5)}`;

      const { data: updated, error: updErr } = await supabase
        .from('affiliate_withdrawals')
        .update({
          status: 'paid',
          reserved_amount_fcfa: 0,
          paid_at: params.paidAt || nowIso,
          paid_confirmed_at: nowIso,
          paid_confirmed_by: params.adminEmail,
          amount_paid_fcfa: paidAmt,
          payout_method_used: params.payoutMethodUsed,
          beneficiary_number_used: params.beneficiaryNumberUsed.trim(),
          transaction_ref: params.transactionRef?.trim() || null,
          admin_comment: params.adminComment?.trim() || existing.admin_comment || null,
          has_payment_proof: Boolean(params.proofBase64 || existing.has_payment_proof),
          payment_proof_file_name:
            params.proofFileName || existing.payment_proof_file_name || null,
          payment_proof_mime_type:
            params.proofMimeType || existing.payment_proof_mime_type || null,
          receipt_number: receiptNumber,
          updated_at: nowIso,
        })
        .eq('id', params.withdrawalId)
        .select()
        .single();

      if (updErr) {
        throw new Error(formatSupabaseWriteError(updErr, 'la confirmation du paiement retrait'));
      }

      // Imputer le paiement sur les commissions disponibles de cet affilié (FIFO)
      const { data: availComms } = await supabase
        .from('affiliate_commissions')
        .select('*')
        .eq('affiliate_user_id', existing.affiliate_user_id)
        .eq('status', 'available')
        .order('created_at', { ascending: true });

      let remainingToAllocate = paidAmt;
      for (const c of availComms || []) {
        if (remainingToAllocate <= 0) break;
        const alreadyPaid = Number(c.withdrawn_paid_fcfa) || 0;
        const cap = Math.max(0, (Number(c.commission_amount) || 0) - alreadyPaid);
        if (cap <= 0) continue;
        const take = Math.min(cap, remainingToAllocate);
        const newWithdrawn = alreadyPaid + take;
        const fullyPaid = newWithdrawn >= (Number(c.commission_amount) || 0);
        await supabase
          .from('affiliate_commissions')
          .update({
            withdrawn_paid_fcfa: newWithdrawn,
            status: fullyPaid ? 'paid' : 'available',
            paid_at: fullyPaid ? nowIso : c.paid_at,
            updated_at: nowIso,
          })
          .eq('id', c.id);
        remainingToAllocate -= take;
      }

      await supabase.from('affiliate_withdrawal_events').insert({
        id: genId('affwdev'),
        withdrawal_id: updated.id,
        request_number: updated.request_number,
        previous_status: existing.status,
        new_status: 'paid',
        action: 'paid_confirmed',
        actor_role: 'admin',
        actor_email: params.adminEmail,
        note: params.adminComment || `Paiement confirmé via ${params.payoutMethodUsed}`,
        amount_fcfa: paidAmt,
        transaction_ref: params.transactionRef?.trim() || null,
        created_at: nowIso,
      });

      await logAffiliateAuditToSupabase({
        category: 'withdrawal',
        actionType: 'confirm_withdrawal_payment',
        actionLabel: `Paiement retrait confirmé (${paidAmt.toLocaleString('fr-FR')} FCFA)`,
        targetType: 'affiliate_withdrawal',
        targetId: updated.id,
        targetLabel: `${updated.request_number} — ${updated.affiliate_name}`,
        previousValue: existing.status,
        newValue: 'paid',
        adminEmail: params.adminEmail,
      });

      if (isValidUuid(updated.affiliate_user_id)) {
        await supabase
          .from('member_notifications')
          .insert({
            user_id: updated.affiliate_user_id,
            type: 'system',
            category: 'affiliation',
            title: `Retrait payé (${paidAmt.toLocaleString('fr-FR')} FCFA)`,
            message: `Votre retrait ${updated.request_number} a été payé via ${params.payoutMethodUsed}. Reçu officiel : ${receiptNumber}.`,
            is_read: false,
            created_at: nowIso,
          })
          .then(() => {});
      }

      const { data: evRows } = await supabase
        .from('affiliate_withdrawal_events')
        .select('*')
        .eq('withdrawal_id', updated.id)
        .order('created_at', { ascending: false });

      return mapWithdrawalRow(updated, (evRows || []).map(mapWithdrawalEventRow));
    }

    const res = await fetch(
      `/api/admin/affiliation/withdrawals/${encodeURIComponent(params.withdrawalId)}/confirm-payment`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.withdrawal) {
      throw new Error(
        data?.error || 'Impossible de confirmer le paiement manuel de ce retrait.'
      );
    }
    return data.withdrawal as AffiliateWithdrawalRequestRecord;
  },

  async addAdminAffiliateComment(params: {
    dossierId: string;
    comment: string;
    adminEmail: string;
    adminId?: string;
  }): Promise<AffiliateDossier> {
    const cleanComment = String(params.comment || '').trim();
    if (cleanComment.length < 2) {
      throw new Error('Veuillez saisir un commentaire valide.');
    }

    const useSupabase = await requireSupabaseCloud('ce commentaire administratif', true);
    if (useSupabase) {
      const nowIso = new Date().toISOString();
      const { error } = await supabase.from('affiliate_admin_comments').insert({
        id: genId('affcmt'),
        affiliate_id: params.dossierId,
        comment: cleanComment,
        admin_id: isValidUuid(params.adminId) ? params.adminId : null,
        admin_email: params.adminEmail,
        created_at: nowIso,
      });

      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'ce commentaire administratif'));
      }

      const [{ data: accRow }, { data: histRows }, { data: commentRows }] = await Promise.all([
        supabase.from('affiliate_accounts').select('*').eq('id', params.dossierId).single(),
        supabase
          .from('affiliate_status_history')
          .select('*')
          .eq('affiliate_id', params.dossierId)
          .order('created_at', { ascending: false }),
        supabase
          .from('affiliate_admin_comments')
          .select('*')
          .eq('affiliate_id', params.dossierId)
          .order('created_at', { ascending: false }),
      ]);

      return mapDossierRow(
        accRow,
        (histRows || []).map(mapStatusHistoryRow),
        (commentRows || []).map(mapAdminCommentRow)
      );
    }

    const res = await fetch(
      `/api/admin/affiliation/dossiers/${encodeURIComponent(params.dossierId)}/comment`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          comment: cleanComment,
          adminEmail: params.adminEmail,
          adminId: params.adminId,
        }),
      }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.dossier) {
      throw new Error(data?.error || 'Impossible d’ajouter ce commentaire administratif.');
    }
    return data.dossier as AffiliateDossier;
  },

  async getAdminAnnouncements(adminEmail: string): Promise<AffiliateAnnouncementRecord[]> {
    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      const { data, error } = await supabase
        .from('affiliate_announcements')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'les annonces affiliés'));
      }
      return (data || []).map(mapAnnouncementRow);
    }

    const qs = new URLSearchParams({ adminEmail });
    const res = await fetch(`/api/admin/affiliation/announcements?${qs.toString()}`, {
      cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Impossible de charger les annonces.');
    }
    return Array.isArray(data.announcements)
      ? (data.announcements as AffiliateAnnouncementRecord[])
      : [];
  },

  async publishAdminAnnouncement(params: {
    adminEmail: string;
    adminId?: string;
    title: string;
    message: string;
    priority?: 'info' | 'important';
  }): Promise<AffiliateAnnouncementRecord> {
    const useSupabase = await requireSupabaseCloud('cette annonce affilié', true);

    if (useSupabase) {
      const title = String(params.title || '').trim();
      const message = String(params.message || '').trim();
      if (!title || !message) {
        throw new Error('Titre et message obligatoires pour publier une annonce.');
      }

      const { data: affRows } = await supabase
        .from('affiliate_accounts')
        .select('user_id')
        .in('status', ['active', 'pending']);

      const recipients = (affRows || []).filter((r: any) => isValidUuid(r.user_id));
      const nowIso = new Date().toISOString();
      const newId = genId('affann');

      const { data: inserted, error } = await supabase
        .from('affiliate_announcements')
        .insert({
          id: newId,
          title,
          message,
          priority: params.priority === 'important' ? 'important' : 'info',
          recipients_count: recipients.length,
          admin_email: params.adminEmail,
          created_at: nowIso,
        })
        .select()
        .single();

      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'cette annonce affilié'));
      }

      if (recipients.length > 0) {
        await supabase.from('member_notifications').insert(
          recipients.map((r: any) => ({
            user_id: r.user_id,
            type: 'feature_announcement',
            category: 'affiliation',
            title: `Annonce Affiliation : ${title}`,
            message,
            is_read: false,
            created_at: nowIso,
          }))
        );
      }

      await logAffiliateAuditToSupabase({
        category: 'announcement',
        actionType: 'publish_announcement',
        actionLabel: `Annonce affiliés publiée : ${title}`,
        targetType: 'affiliate_announcement',
        targetId: newId,
        targetLabel: title,
        adminId: params.adminId,
        adminEmail: params.adminEmail,
      });

      return mapAnnouncementRow(inserted);
    }

    const res = await fetch('/api/admin/affiliation/announcements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.announcement) {
      throw new Error(data?.error || 'Impossible de publier cette annonce.');
    }
    return data.announcement as AffiliateAnnouncementRecord;
  },

  async getAdminAuditLog(params: {
    adminEmail: string;
    category?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<AffiliateAdminAuditEntry[]> {
    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
      const cutoffIso = new Date(cutoffMs).toISOString();
      let query = supabase
        .from('affiliate_admin_audit_log')
        .select('*')
        .gte('created_at', cutoffIso)
        .order('created_at', { ascending: false })
        .limit(300);

      if (params.category && params.category !== 'all') {
        query = query.eq('category', params.category as AffiliateAdminAuditCategory);
      }

      const { data, error } = await query;
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'le journal d’activités'));
      }

      let entries = (data || []).map(mapAuditRow).filter((e) => {
        const ts = Date.parse(e.createdAt);
        return Number.isFinite(ts) && ts >= cutoffMs;
      });
      if (params.search?.trim()) {
        const q = params.search.trim().toLowerCase();
        entries = entries.filter(
          (e) =>
            e.actionLabel.toLowerCase().includes(q) ||
            e.targetLabel.toLowerCase().includes(q) ||
            e.adminEmail.toLowerCase().includes(q) ||
            (e.reason || '').toLowerCase().includes(q)
        );
      }
      if (params.startDate || params.endDate) {
        const startMs = params.startDate
          ? Date.parse(`${params.startDate}T00:00:00.000Z`) || 0
          : 0;
        const endMs = params.endDate
          ? Date.parse(`${params.endDate}T23:59:59.999Z`) || Number.MAX_SAFE_INTEGER
          : Number.MAX_SAFE_INTEGER;
        entries = entries.filter((e) => inRange(e.createdAt, startMs, endMs));
      }
      return entries;
    }

    const qs = new URLSearchParams({ adminEmail: params.adminEmail });
    if (params.category && params.category !== 'all') qs.set('category', params.category);
    if (params.search?.trim()) qs.set('search', params.search.trim());
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);

    const res = await fetch(`/api/admin/affiliation/audit-log?${qs.toString()}`, {
      cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Impossible de charger le journal des activités.');
    }
    return Array.isArray(data.entries) ? (data.entries as AffiliateAdminAuditEntry[]) : [];
  },

  getAdminAuditLogCsvUrl(params: {
    adminEmail: string;
    category?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
  }): string {
    const qs = new URLSearchParams({ adminEmail: params.adminEmail, format: 'csv' });
    if (params.category && params.category !== 'all') qs.set('category', params.category);
    if (params.search?.trim()) qs.set('search', params.search.trim());
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    return `/api/admin/affiliation/audit-log?${qs.toString()}`;
  },

  async getAdminReports(params: {
    adminEmail: string;
    period?: AffiliateStatsPeriodPreset;
    startDate?: string;
    endDate?: string;
    status?: string;
    affiliateId?: string;
  }): Promise<AdminAffiliateReportsPayload> {
    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      const [{ data: accRows }, { data: clickRows }, { data: attrRows }, { data: commRows }, { data: wdRows }] =
        await Promise.all([
          supabase.from('affiliate_accounts').select('*'),
          supabase.from('affiliate_clicks').select('*'),
          supabase.from('affiliate_order_attributions').select('*'),
          supabase.from('affiliate_commissions').select('*'),
          supabase.from('affiliate_withdrawals').select('*'),
        ]);

      const range = getPeriodRange(params.period || '30d', params.startDate, params.endDate);
      const accById = new Map<string, any>();
      (accRows || []).forEach((a: any) => accById.set(a.id, a));

      const matchAff = (affId: string) => !params.affiliateId || affId === params.affiliateId;
      const filteredAccs = (accRows || []).filter(
        (a: any) =>
          matchAff(a.id) &&
          (!params.status || params.status === 'all' || a.status === params.status)
      );
      const clicks = (clickRows || [])
        .map(mapClickRow)
        .filter((c) => matchAff(c.affiliateId) && inRange(c.createdAt, range.startMs, range.endMs));
      const attrs = (attrRows || [])
        .map(mapAttributionRow)
        .filter((s) => matchAff(s.affiliateId) && inRange(s.attributedAt, range.startMs, range.endMs));
      const comms = (commRows || [])
        .map(mapCommissionRow)
        .filter((c) => matchAff(c.affiliateId) && inRange(c.createdAt, range.startMs, range.endMs));
      const wds = (wdRows || [])
        .map((w: any) => mapWithdrawalRow(w))
        .filter((w) => matchAff(w.affiliateId) && inRange(w.requestedAt, range.startMs, range.endMs));

      const paidAttrs = attrs.filter((s) => s.paymentStatus === 'paid');
      const paidWds = wds.filter((w) => w.status === 'paid');

      return {
        generatedAt: new Date().toISOString(),
        filters: {
          period: params.period || '30d',
          startDate: params.startDate,
          endDate: params.endDate,
          status: params.status || 'all',
          affiliateId: params.affiliateId || '',
        },
        totals: {
          affiliatesCount: filteredAccs.length,
          activeAffiliatesCount: filteredAccs.filter((a: any) => a.status === 'active').length,
          registrationsCount: filteredAccs.filter((a: any) =>
            inRange(a.applied_at, range.startMs, range.endMs)
          ).length,
          pendingRegistrationsCount: filteredAccs.filter((a: any) => a.status === 'pending').length,
          totalClicks: clicks.length,
          validClicks: clicks.filter((c) => c.isValidAttribution).length,
          suspiciousClicks: clicks.filter((c) => c.isSuspicious).length,
          attributedOrdersCount: attrs.length,
          paidOrdersCount: paidAttrs.length,
          attributedRevenueFcfa: paidAttrs.reduce(
            (s, a) => s + Math.max(0, (a.totalAmount || 0) - (a.refundedAmount || 0)),
            0
          ),
          commissionsCount: comms.length,
          commissionsTotalFcfa: comms.reduce((s, c) => s + c.commissionAmount, 0),
          validatedCommissionsFcfa: comms
            .filter((c) => c.status === 'validated')
            .reduce((s, c) => s + c.commissionAmount, 0),
          availableCommissionsFcfa: comms
            .filter((c) => c.status === 'available')
            .reduce((s, c) => s + c.commissionAmount, 0),
          withdrawalsCount: wds.length,
          withdrawalsRequestedFcfa: wds.reduce((s, w) => s + w.amountRequestedFcfa, 0),
          payoutsCount: paidWds.length,
          payoutsPaidFcfa: paidWds.reduce(
            (s, w) => s + (w.amountPaidFcfa || w.amountRequestedFcfa),
            0
          ),
        },
        affiliates: filteredAccs.map((a: any) => {
          const affClicks = clicks.filter((c) => c.affiliateId === a.id);
          const affPaid = paidAttrs.filter((s) => s.affiliateId === a.id);
          const affComms = comms.filter((c) => c.affiliateId === a.id);
          const affPaidWds = paidWds.filter((w) => w.affiliateId === a.id);
          return {
            affiliateId: a.id,
            fullName: a.full_name,
            email: a.email,
            affiliateCodeId: a.affiliate_code_id || '',
            referralCode: a.referral_code || '',
            status: a.status,
            appliedAt: a.applied_at,
            activatedAt: a.activated_at || undefined,
            clicksCount: affClicks.length,
            paidSalesCount: affPaid.length,
            revenueFcfa: affPaid.reduce((s, x) => s + (x.totalAmount || 0), 0),
            commissionsFcfa: affComms.reduce((s, c) => s + c.commissionAmount, 0),
            paidWithdrawalsFcfa: affPaidWds.reduce(
              (s, w) => s + (w.amountPaidFcfa || w.amountRequestedFcfa),
              0
            ),
          };
        }),
        clicks: clicks.slice(0, 150).map((c) => ({
          id: c.id,
          referralCode: c.referralCode,
          affiliateName: accById.get(c.affiliateId)?.full_name || 'Affilié',
          targetName: c.targetName,
          status: c.isSuspicious ? 'suspicious' : c.isValidAttribution ? 'valid' : 'deduplicated',
          reason: c.suspiciousReason,
          createdAt: c.createdAt,
        })),
        sales: attrs.slice(0, 150).map((s) => ({
          orderNumber: s.orderNumber,
          affiliateName: accById.get(s.affiliateId)?.full_name || 'Affilié',
          referralCode: s.referralCode,
          itemsSummary: s.itemsSummary || 'Commande',
          totalAmountFcfa: s.totalAmount || 0,
          paymentStatus: s.paymentStatus || 'payment_declared',
          commissionFcfa: comms
            .filter((c) => c.attributionId === s.id)
            .reduce((sum, c) => sum + c.commissionAmount, 0),
          attributedAt: s.attributedAt,
        })),
        commissions: comms.slice(0, 150).map((c) => ({
          id: c.id,
          orderNumber: c.orderNumber,
          affiliateName: accById.get(c.affiliateId)?.full_name || 'Affilié',
          referralCode: c.referralCode,
          targetName: c.targetName,
          amountFcfa: c.commissionAmount,
          status: c.status,
          createdAt: c.createdAt,
        })),
        withdrawals: wds.slice(0, 150).map((w) => ({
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
        })),
      };
    }

    const qs = new URLSearchParams({ adminEmail: params.adminEmail });
    if (params.period) qs.set('period', params.period);
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    if (params.status && params.status !== 'all') qs.set('status', params.status);
    if (params.affiliateId) qs.set('affiliateId', params.affiliateId);

    const res = await fetch(`/api/admin/affiliation/reports?${qs.toString()}`, {
      cache: 'no-store',
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.report) {
      throw new Error(data?.error || 'Impossible de charger les rapports affiliation.');
    }
    return data.report as AdminAffiliateReportsPayload;
  },

  getAdminReportExportUrl(params: {
    adminEmail: string;
    format: 'csv' | 'pdf';
    reportType: AdminAffiliateReportType;
    period?: AffiliateStatsPeriodPreset;
    startDate?: string;
    endDate?: string;
    status?: string;
    affiliateId?: string;
  }): string {
    const qs = new URLSearchParams({
      adminEmail: params.adminEmail,
      format: params.format,
      reportType: params.reportType,
    });
    if (params.period) qs.set('period', params.period);
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    if (params.status && params.status !== 'all') qs.set('status', params.status);
    if (params.affiliateId) qs.set('affiliateId', params.affiliateId);
    return `/api/admin/affiliation/reports/export?${qs.toString()}`;
  },
};

async function configPromiseLeaderboardSafe(): Promise<AffiliateLeaderboardEntry[]> {
  try {
    const { data, error } = await supabase.rpc('get_affiliate_leaderboard_rpc');
    if (error || !Array.isArray(data)) return [];
    return data.map((r: any, idx: number) => ({
      rank: idx + 1,
      affiliateId: r.affiliate_id,
      displayName: r.display_name,
      referralCode: r.referral_code,
      confirmedSalesCount: Number(r.confirmed_sales_count) || 0,
      confirmedSalesVolumeFcfa: Number(r.confirmed_sales_volume_fcfa) || 0,
      commissionsGeneratedFcfa: Number(r.commissions_generated_fcfa) || 0,
      status: r.status,
      isSelf: Boolean(r.is_self),
    }));
  } catch {
    return [];
  }
}
