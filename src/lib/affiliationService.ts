import {
  AdminAffiliateActionType,
  AdminAffiliateLinksOverview,
  AdminAffiliateOverview,
  AdminAffiliatePart4Overview,
  AdminAffiliatePart7OverviewPayload,
  AdminAffiliateReportType,
  AdminAffiliateReportsPayload,
  AdminAffiliateWithdrawalsOverviewPayload,
  AffiliateAdminAuditEntry,
  AffiliateAnnouncementRecord,
  AffiliateApplicationPayload,
  AffiliateCommissionMode,
  AffiliateCommissionRecord,
  AffiliateDossier,
  AffiliateGoalMetric,
  AffiliateLeaderboardSortBy,
  AffiliateLedgerAdjustmentRecord,
  AffiliateLinkRecord,
  AffiliateLinkTargetType,
  AffiliateMemberResponse,
  AffiliateOfferRule,
  AffiliatePersonalGoalRecord,
  AffiliateProgramConfig,
  AffiliateStatsGranularity,
  AffiliateStatsPeriodPreset,
  AffiliateWithdrawalReceiptPayload,
  AffiliateWithdrawalRequestRecord,
  MemberAffiliateLinksPayload,
  MemberAffiliatePart4Payload,
  MemberAffiliatePart7DashboardPayload,
  MemberAffiliateWithdrawalsPayload,
  OrderItem,
} from '../types/sandrino';
import { adminService } from './adminService';
import {
  ensureSupabaseReady,
  formatSupabaseWriteError,
  isSupabaseAvailable,
  isSupabaseConfigured,
  supabase,
} from './supabase';

const isValidUuid = (id?: string | null): boolean =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

const AFFILIATE_ATTRIBUTION_KEY = 'sandrino_affiliate_attribution';
const VISITOR_TOKEN_KEY = 'sandrino_affiliate_visitor_token';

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

export function buildAffiliateShareUrl(targetPath: string, referralCode: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://sandrino.app';
  const cleanCode = String(referralCode || '').trim().toUpperCase();
  const normalizedPath = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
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

async function syncDossierBestEffortToSupabase(dossier: AffiliateDossier): Promise<void> {
  if (!isSupabaseAvailable() || !isValidUuid(dossier.userId)) return;
  try {
    const safeAdminId = isValidUuid(dossier.adminId) ? dossier.adminId : null;
    await supabase.from('affiliate_accounts').upsert(
      {
        id: dossier.id,
        user_id: dossier.userId,
        full_name: dossier.fullName,
        email: dossier.email,
        phone: dossier.phone,
        country: dossier.country,
        city: dossier.city,
        payout_method: dossier.payoutMethod,
        mobile_money_number: dossier.mobileMoneyNumber,
        accepted_terms: dossier.acceptedTerms,
        accepted_terms_at: dossier.acceptedTermsAt,
        status: dossier.status,
        allow_resubmission: dossier.allowResubmission,
        applied_at: dossier.appliedAt,
        activated_at: dossier.activatedAt || null,
        affiliate_code_id: dossier.affiliateCodeId || null,
        referral_code: dossier.referralCode || null,
        rejection_reason: dossier.rejectionReason || null,
        suspension_reason: dossier.suspensionReason || null,
        admin_note: dossier.adminNote || null,
        admin_id: safeAdminId,
        admin_email: dossier.adminEmail || null,
        updated_at: dossier.updatedAt,
      },
      { onConflict: 'id' }
    );
  } catch {
    // non-fatal: server JSON store remains authoritative when Supabase is paused/unavailable
  }
}

export const affiliationService = {
  async getMyDossier(userId: string): Promise<AffiliateMemberResponse> {
    const cleanId = String(userId || '').trim();
    if (!cleanId) {
      throw new Error('Connexion requise.');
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
    const res = await fetch('/api/affiliation/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        callerUserId: payload.userId,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.dossier) {
      throw new Error(data?.error || 'Impossible de soumettre votre demande d’affiliation.');
    }
    await syncDossierBestEffortToSupabase(data.dossier);
    return {
      status: data.status,
      dossier: data.dossier,
    };
  },

  async getMyLinks(userId: string): Promise<MemberAffiliateLinksPayload> {
    const cleanId = String(userId || '').trim();
    if (!cleanId) {
      throw new Error('Connexion requise.');
    }
    const res = await fetch(
      `/api/affiliation/links/me?userId=${encodeURIComponent(
        cleanId
      )}&viewerUserId=${encodeURIComponent(cleanId)}`,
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
    const res = await fetch('/api/affiliation/links/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        callerUserId: userId,
        targetType,
        targetId,
      }),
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
    const targetType = searchParams.get('type') || undefined;
    const targetId = searchParams.get('id') || undefined;

    try {
      const res = await fetch('/api/affiliation/track-click', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: cleanCode,
          pathname: params.pathname || '/',
          targetType,
          targetId,
          visitorToken: getOrCreateVisitorToken(),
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
    const dossier = data.dossier as AffiliateDossier;
    await syncDossierBestEffortToSupabase(dossier);

    try {
      await adminService.logAudit({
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
          allowResubmission: Boolean(params.allowResubmission),
        },
      });
    } catch {
      // non-fatal audit sync
    }

    return dossier;
  },

  async getAdminLinksOverview(
    adminEmail: string,
    filters?: { search?: string; status?: string }
  ): Promise<AdminAffiliateLinksOverview> {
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

  // PARTIE 4 : ÉLIGIBILITÉ, CONFIG COMMISSIONS, VENTES & VALIDATION
  async getMyPart4Data(userId: string): Promise<MemberAffiliatePart4Payload> {
    const cleanId = String(userId || '').trim();
    if (!cleanId) {
      throw new Error('Connexion requise.');
    }
    const res = await fetch(
      `/api/affiliation/part4/me?userId=${encodeURIComponent(
        cleanId
      )}&viewerUserId=${encodeURIComponent(cleanId)}`,
      { cache: 'no-store' }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.data) {
      throw new Error(data?.error || 'Impossible de charger vos ventes et commissions.');
    }
    return data.data as MemberAffiliatePart4Payload;
  },

  async getAdminPart4Overview(adminEmail: string): Promise<AdminAffiliatePart4Overview> {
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
    const overview = data.overview as AdminAffiliatePart4Overview;

    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      try {
        const [{ data: cfgSetting }, { data: rulesRows }] = await Promise.all([
          supabase
            .from('payment_settings')
            .select('settings')
            .eq('id', 'affiliate_program_config_json')
            .maybeSingle(),
          supabase.from('affiliate_offer_rules').select('*'),
        ]);
        if (cfgSetting?.settings && typeof cfgSetting.settings === 'object') {
          overview.config = { ...overview.config, ...(cfgSetting.settings as AffiliateProgramConfig) };
        }
        if (Array.isArray(rulesRows) && rulesRows.length > 0 && Array.isArray(overview.offerCatalog)) {
          const rulesByKey = new Map<string, any>();
          rulesRows.forEach((row: any) => {
            if (row?.key) rulesByKey.set(row.key, row);
          });
          overview.offerCatalog = overview.offerCatalog.map((item) => {
            const matched = rulesByKey.get(item.key);
            if (!matched) return item;
            return {
              ...item,
              eligible: matched.eligible !== false,
              useCustomCommission: Boolean(matched.use_custom_commission),
              commissionMode: matched.commission_mode || item.commissionMode,
              commissionValue:
                matched.commission_value !== null && matched.commission_value !== undefined
                  ? Number(matched.commission_value)
                  : item.commissionValue,
            };
          });
        }
      } catch {
        // non-fatal
      }
    }

    return overview;
  },

  async updateAdminConfig(
    adminEmail: string,
    config: Partial<AffiliateProgramConfig>
  ): Promise<AffiliateProgramConfig> {
    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la configuration affiliation'));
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
    const savedConfig = data.config as AffiliateProgramConfig;

    if (ready && isSupabaseAvailable()) {
      const nowIso = new Date().toISOString();
      const { error: cfgErr } = await supabase.from('affiliate_program_config').upsert({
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
        min_withdrawal_amount_fcfa: savedConfig.minWithdrawalAmountFcfa,
        updated_at: nowIso,
        updated_by: adminEmail,
      });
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
    }

    return savedConfig;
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
    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'cette règle d’offre'));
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
    const savedRule = data.rule as AffiliateOfferRule;

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase.from('affiliate_offer_rules').upsert(
        {
          key: savedRule.key,
          target_type: savedRule.targetType,
          target_id: savedRule.targetId,
          eligible: savedRule.eligible,
          use_custom_commission: savedRule.useCustomCommission,
          commission_mode: savedRule.commissionMode || null,
          commission_value:
            typeof savedRule.commissionValue === 'number' ? savedRule.commissionValue : null,
          updated_at: savedRule.updatedAt || new Date().toISOString(),
          updated_by: params.adminEmail,
        },
        { onConflict: 'key' }
      );
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'cette règle d’offre affiliation'));
      }
    }

    return savedRule;
  },

  async reviewCommission(params: {
    commissionId: string;
    action: 'approve' | 'reject' | 'cancel' | 'release';
    reason?: string;
    adminEmail: string;
  }): Promise<AffiliateCommissionRecord> {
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
      const res = await fetch('/api/admin/affiliation/orders/sync-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await res.json();
      return {
        ok: Boolean(res.ok && data?.ok),
        updatedCommissions: Number(data?.updatedCommissions || 0),
      };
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

  // ==========================================
  // PARTIE 7 : TABLEAU DE BORD, STATISTIQUES, OBJECTIFS & CLASSEMENT
  // ==========================================

  async getMemberPart7Dashboard(params: {
    userId: string;
    period?: AffiliateStatsPeriodPreset;
    startDate?: string;
    endDate?: string;
    granularity?: AffiliateStatsGranularity;
    sortBy?: AffiliateLeaderboardSortBy;
  }): Promise<MemberAffiliatePart7DashboardPayload> {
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
    const res = await fetch('/api/affiliation/part7/display-name', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: params.userId,
        viewerUserId: params.userId,
        publicDisplayName: params.publicDisplayName,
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

  // ==========================================
  // PARTIE 8 : RETRAITS & PAIEMENTS DES AFFILIÉS
  // ==========================================

  async getMemberWithdrawals(userId: string): Promise<MemberAffiliateWithdrawalsPayload> {
    const cleanId = String(userId || '').trim();
    if (!cleanId) {
      throw new Error('Connexion requise pour consulter vos retraits.');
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
    payoutMethodUsed: 'T-Money' | 'Moov Money';
    beneficiaryNumberUsed: string;
    paidAt: string;
    transactionRef?: string;
    proofBase64?: string;
    proofFileName?: string;
    proofMimeType?: string;
    adminComment?: string;
    adminEmail: string;
  }): Promise<AffiliateWithdrawalRequestRecord> {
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

  // ==========================================
  // PARTIE 9 : ADMINISTRATION COMPLÈTE, ANNONCES, JOURNAL & RAPPORTS
  // ==========================================

  async addAdminAffiliateComment(params: {
    dossierId: string;
    comment: string;
    adminEmail: string;
    adminId?: string;
  }): Promise<AffiliateDossier> {
    const res = await fetch(
      `/api/admin/affiliation/dossiers/${encodeURIComponent(params.dossierId)}/comment`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          comment: params.comment,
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
