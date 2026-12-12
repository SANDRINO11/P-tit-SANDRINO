import type {
  AdminReferralLoyaltyOverview,
  LoyaltyProgramConfig,
  MemberLoyaltyDiscount,
  MemberLoyaltyMetricsSnapshot,
  MemberLoyaltyState,
  MemberReferralDashboardPayload,
  PublicReferralProgramPayload,
  ReferralAttributionRecord,
  ReferralCodeRecord,
  ReferralProgramConfig,
  RewardHistoryEntry,
} from '../types/sandrino';

import {
  ensureSupabaseReady,
  formatSupabaseWriteError,
  isSupabaseAvailable,
  isSupabaseConfigured,
  supabase,
} from './supabase';

const PENDING_REF_CODE_KEY = 'sandrino_pending_referral_code';
const REF_VISITOR_TOKEN_KEY = 'sandrino_ref_visitor_token';
const trackedCodesInSession = new Set<string>();

export function normalizeReferralCodeInput(code: string): string {
  return String(code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

export function getOrCreateVisitorToken(): string {
  if (typeof window === 'undefined') return 'ssr';
  try {
    let existing = localStorage.getItem(REF_VISITOR_TOKEN_KEY);
    if (!existing) {
      existing = `vis-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
      localStorage.setItem(REF_VISITOR_TOKEN_KEY, existing);
    }
    return existing;
  } catch {
    return `vis-${Date.now().toString(36)}`;
  }
}

export function getClientDeviceFingerprint(): string {
  if (typeof window === 'undefined') return '';
  try {
    const token = getOrCreateVisitorToken();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const lang = navigator.language || '';
    const raw = `${token}|${tz}|${lang}|${window.screen?.width || 0}x${window.screen?.height || 0}`;
    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
      hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
    }
    return `fp-${hash.toString(36)}`;
  } catch {
    return '';
  }
}

export function savePendingReferralCode(rawCode: string): string | null {
  const clean = normalizeReferralCodeInput(rawCode);
  if (!clean) return null;
  try {
    localStorage.setItem(PENDING_REF_CODE_KEY, clean);
  } catch {
    // ignore storage errors
  }
  return clean;
}

export function getPendingReferralCode(): string | null {
  try {
    const val = localStorage.getItem(PENDING_REF_CODE_KEY);
    return val ? normalizeReferralCodeInput(val) : null;
  } catch {
    return null;
  }
}

export function clearPendingReferralCode(): void {
  try {
    localStorage.removeItem(PENDING_REF_CODE_KEY);
  } catch {
    // ignore
  }
}

export const referralLoyaltyService = {
  async trackVisitCode(rawCode: string): Promise<{
    valid: boolean;
    code: string;
    sponsorDisplayName?: string;
    suspended?: boolean;
  } | null> {
    const clean = savePendingReferralCode(rawCode);
    if (!clean) return null;
    if (trackedCodesInSession.has(clean)) {
      return this.previewPublicProgram(clean).then((d) => d?.sponsorPreview || null);
    }
    trackedCodesInSession.add(clean);
    try {
      const res = await fetch('/api/referrals/track-click', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: clean,
          visitorToken: getOrCreateVisitorToken(),
        }),
      });
      const json = await res.json().catch(() => null);
      if (json?.ok && json?.preview) {
        return json.preview;
      }
    } catch {
      // non-fatal
    }
    return null;
  },

  async previewPublicProgram(refCode?: string): Promise<PublicReferralProgramPayload | null> {
    try {
      const url = refCode
        ? `/api/referral-program/public?ref=${encodeURIComponent(normalizeReferralCodeInput(refCode))}`
        : '/api/referral-program/public';
      const [res, ready] = await Promise.all([
        fetch(url, { cache: 'no-store' }),
        ensureSupabaseReady(),
      ]);
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok && json?.data) {
        const payload = json.data as PublicReferralProgramPayload;
        if (ready && isSupabaseAvailable()) {
          try {
            const [{ data: refCfg }, { data: loyCfg }] = await Promise.all([
              supabase
                .from('payment_settings')
                .select('settings')
                .eq('id', 'referral_program_config')
                .maybeSingle(),
              supabase
                .from('payment_settings')
                .select('settings')
                .eq('id', 'loyalty_program_config')
                .maybeSingle(),
            ]);
            if (refCfg?.settings) {
              payload.referralConfig = { ...payload.referralConfig, ...refCfg.settings };
            }
            if (loyCfg?.settings) {
              payload.loyaltyConfig = { ...payload.loyaltyConfig, ...loyCfg.settings };
            }
          } catch {
            // non-fatal
          }
        }
        return payload;
      }
    } catch {
      // ignore
    }
    return null;
  },

  async bindReferral(params: {
    sponsorCode: string;
    refereeUserId: string;
    refereeName?: string;
    refereeEmail?: string;
    refereePhone?: string;
    isNewRegistration?: boolean;
  }): Promise<{
    bound: boolean;
    reasonCode: string;
    message: string;
    referral?: ReferralAttributionRecord;
  } | null> {
    const cleanCode = normalizeReferralCodeInput(params.sponsorCode);
    if (!cleanCode || !params.refereeUserId) return null;
    try {
      const res = await fetch('/api/referrals/bind', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sponsorCode: cleanCode,
          refereeUserId: params.refereeUserId,
          refereeName: params.refereeName,
          refereeEmail: params.refereeEmail,
          refereePhone: params.refereePhone,
          fingerprint: getClientDeviceFingerprint(),
          isNewRegistration: Boolean(params.isNewRegistration),
        }),
      });
      const json = await res.json().catch(() => null);
      if (json) {
        if (
          json.bound ||
          json.reasonCode === 'already_bound' ||
          json.reasonCode === 'self_referral' ||
          json.reasonCode === 'account_too_old'
        ) {
          clearPendingReferralCode();
        }
        return json;
      }
    } catch {
      // ignore
    }
    return null;
  },

  async getMemberDashboard(
    userId: string,
    userEmail?: string,
    userName?: string
  ): Promise<MemberReferralDashboardPayload | null> {
    if (!userId) return null;
    try {
      const params = new URLSearchParams({ userId });
      if (userEmail) params.set('userEmail', userEmail);
      if (userName) params.set('userName', userName);
      const res = await fetch(`/api/referrals/me?${params.toString()}`, {
        cache: 'no-store',
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok && json?.dashboard) {
        return json.dashboard as MemberReferralDashboardPayload;
      }
    } catch {
      // ignore
    }
    return null;
  },

  async getDiscountPreview(userId: string, planId?: string): Promise<MemberLoyaltyDiscount | null> {
    if (!userId) return null;
    try {
      const params = new URLSearchParams({ userId });
      if (planId) params.set('planId', planId);
      const res = await fetch(`/api/loyalty/discount-preview?${params.toString()}`, {
        cache: 'no-store',
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        return (json.discount as MemberLoyaltyDiscount) || null;
      }
    } catch {
      // ignore
    }
    return null;
  },

  async recordCommunityAction(params: {
    userId: string;
    userEmail?: string;
    userName?: string;
    actionType: string;
  }): Promise<{
    recorded: boolean;
    message: string;
    state?: MemberLoyaltyState;
    metrics?: MemberLoyaltyMetricsSnapshot;
  } | null> {
    if (!params.userId) return null;
    try {
      const res = await fetch('/api/loyalty/community-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('sandrino:credits-updated'));
        }
        return json;
      }
    } catch {
      // ignore
    }
    return null;
  },

  async getAdminOverview(adminEmail: string): Promise<AdminReferralLoyaltyOverview | null> {
    if (!adminEmail) return null;
    const [res, ready] = await Promise.all([
      fetch(
        `/api/admin/referral-loyalty?adminEmail=${encodeURIComponent(adminEmail)}`,
        { cache: 'no-store' }
      ),
      ensureSupabaseReady(),
    ]);
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || 'Impossible de charger les données de parrainage.');
    }
    const overview = json.overview as AdminReferralLoyaltyOverview;
    if (ready && isSupabaseAvailable()) {
      try {
        const [{ data: refCfg }, { data: loyCfg }] = await Promise.all([
          supabase
            .from('payment_settings')
            .select('settings')
            .eq('id', 'referral_program_config')
            .maybeSingle(),
          supabase
            .from('payment_settings')
            .select('settings')
            .eq('id', 'loyalty_program_config')
            .maybeSingle(),
        ]);
        if (refCfg?.settings) {
          overview.referralConfig = { ...overview.referralConfig, ...refCfg.settings };
        }
        if (loyCfg?.settings) {
          overview.loyaltyConfig = { ...overview.loyaltyConfig, ...loyCfg.settings };
        }
      } catch {
        // non-fatal
      }
    }
    return overview;
  },

  async updateReferralConfig(
    adminEmail: string,
    config: Partial<ReferralProgramConfig>
  ): Promise<ReferralProgramConfig> {
    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(
        formatSupabaseWriteError(new Error('Failed to fetch'), 'la configuration parrainage')
      );
    }

    const res = await fetch('/api/admin/referral-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail, config }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.config) {
      throw new Error(json?.error || 'Impossible de sauvegarder la configuration de parrainage.');
    }
    const saved = json.config as ReferralProgramConfig;

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase.from('payment_settings').upsert({
        id: 'referral_program_config',
        settings: saved,
        updated_at: new Date().toISOString(),
        updated_by: adminEmail,
      });
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la configuration parrainage'));
      }
    }

    return saved;
  },

  async updateLoyaltyConfig(
    adminEmail: string,
    config: Partial<LoyaltyProgramConfig>
  ): Promise<LoyaltyProgramConfig> {
    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(
        formatSupabaseWriteError(new Error('Failed to fetch'), 'la configuration fidélité')
      );
    }

    const res = await fetch('/api/admin/loyalty-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail, config }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.config) {
      throw new Error(json?.error || 'Impossible de sauvegarder la configuration de fidélité.');
    }
    const saved = json.config as LoyaltyProgramConfig;

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase.from('payment_settings').upsert({
        id: 'loyalty_program_config',
        settings: saved,
        updated_at: new Date().toISOString(),
        updated_by: adminEmail,
      });
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la configuration fidélité'));
      }
    }

    return saved;
  },

  async suspendSponsor(params: {
    adminEmail: string;
    sponsorUserId: string;
    suspended: boolean;
    reason: string;
  }): Promise<ReferralCodeRecord> {
    const res = await fetch(
      `/api/admin/referrals/${encodeURIComponent(params.sponsorUserId)}/suspend`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminEmail: params.adminEmail,
          suspended: params.suspended,
          reason: params.reason,
        }),
      }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.codeRecord) {
      throw new Error(json?.error || 'Action de suspension impossible.');
    }
    return json.codeRecord as ReferralCodeRecord;
  },

  async manualRewardAdjustment(params: {
    adminEmail: string;
    userId: string;
    creditsDelta: number;
    validityDays?: number | null;
    perkLabel?: string;
    discountPercent?: number;
    reason: string;
  }): Promise<{ rewardEntry: RewardHistoryEntry }> {
    const res = await fetch('/api/admin/rewards/manual-adjust', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || "Impossible d'appliquer la correction manuelle.");
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sandrino:credits-updated'));
    }
    return { rewardEntry: json.rewardEntry as RewardHistoryEntry };
  },
};
