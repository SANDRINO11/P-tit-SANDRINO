import type {
  AdminReferralLoyaltyOverview,
  LeaderboardSponsorEntry,
  LoyaltyProgramConfig,
  LoyaltyTierConfig,
  MemberLoyaltyDiscount,
  MemberLoyaltyMetricsSnapshot,
  MemberLoyaltyPerk,
  MemberLoyaltyState,
  MemberReferralDashboardPayload,
  PublicReferralProgramPayload,
  ReferralAttributionRecord,
  ReferralAttributionStatus,
  ReferralCodeRecord,
  ReferralProgramConfig,
  RewardHistoryEntry,
} from '../types/sandrino';

import {
  ensureSupabaseReady,
  formatSupabaseWriteError,
  hasActiveSupabaseSession,
  isSupabaseAvailable,
  isSupabaseConfigured,
  supabase,
} from './supabase';

const PENDING_REF_CODE_KEY = 'sandrino_pending_referral_code';
const REF_VISITOR_TOKEN_KEY = 'sandrino_ref_visitor_token';
const trackedCodesInSession = new Set<string>();

const isValidUuid = (id?: string | null): boolean =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

function isMissingSchemaObjectError(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === '42883' ||
    code === 'PGRST202' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the function') ||
    msg.includes('could not find the table')
  );
}

function defaultReferralConfig(): ReferralProgramConfig {
  return {
    enabled: true,
    sponsorBonusCredits: 2,
    refereeBonusCredits: 1,
    bonusValidityDays: 60,
    eligiblePlanIds: [],
    requireValidAccount: true,
    requirePaidSubscription: true,
    requireAdminConfirmedPayment: true,
    minPaymentAmountFcfa: 500,
    maxRewardsPerSponsorPerMonth: 25,
    maxRegistrationsPerDaySameIp: 3,
    leaderboardPublic: true,
    programHeadline: 'Parrainez vos contacts et cumulez des crédits bonus SANDRINO DOCS',
    programSubtitle:
      'Partagez votre lien personnel : dès que votre filleul souscrit un abonnement payant confirmé par notre équipe, vous recevez automatiquement vos crédits bonus.',
  };
}

function defaultLoyaltyConfig(): LoyaltyProgramConfig {
  return {
    enabled: true,
    pointsPerConfirmedReferral: 50,
    pointsPerRenewal: 35,
    pointsPerDocCreated: 10,
    pointsPerOrderPaid: 25,
    pointsPerCommunityAction: 15,
    tiers: [
      {
        id: 'tier-bronze',
        name: 'Bronze',
        minPoints: 0,
        accentColor: '#92400E',
        perks: ['Suivi fidélité activé', 'Accès au programme de parrainage'],
      },
      {
        id: 'tier-argent',
        name: 'Argent',
        minPoints: 100,
        accentColor: '#475569',
        perks: ['Priorité standard support', 'Accès aux réductions de renouvellement'],
        discountPercent: 5,
      },
      {
        id: 'tier-or',
        name: 'Or',
        minPoints: 300,
        accentColor: '#B45309',
        perks: ['Réduction fidélité 10% sur renouvellement', 'Modèles avancés mis en avant'],
        discountPercent: 10,
      },
      {
        id: 'tier-platine',
        name: 'Platine',
        minPoints: 650,
        accentColor: '#0F766E',
        perks: ['Réduction fidélité 15% sur abonnements', 'Accès prioritaire nouveautés IA'],
        discountPercent: 15,
      },
    ],
    rules: [
      {
        id: 'rule-form-completed-reward',
        title: 'Premier formulaire terminé — Bonus & réduction',
        description: 'Accorde automatiquement un crédit bonus et une réduction fidélité dès que vous terminez un formulaire de document.',
        triggerType: 'active_member',
        thresholdValue: 1,
        rewardType: 'subscription_discount',
        rewardCredits: 1,
        discountPercent: 10,
        eligibleDiscountPlanIds: [],
        perkDurationDays: 60,
        bonusValidityDays: 60,
        isActive: true,
      },
      {
        id: 'rule-active-3-docs',
        title: 'Membre actif — 3 documents générés',
        description: 'Récompense les membres qui utilisent activement SANDRINO DOCS pour leurs documents.',
        triggerType: 'active_member',
        thresholdValue: 3,
        rewardType: 'bonus_credits',
        rewardCredits: 1,
        bonusValidityDays: 45,
        isActive: true,
      },
      {
        id: 'rule-renewals-2',
        title: 'Renouvellements réguliers — 2 abonnements confirmés',
        description: 'Accorde un crédit bonus et une réduction fidélité dès votre 2e souscription ou renouvellement confirmé.',
        triggerType: 'regular_renewals',
        thresholdValue: 2,
        rewardType: 'subscription_discount',
        rewardCredits: 1,
        discountPercent: 10,
        eligibleDiscountPlanIds: [],
        perkDurationDays: 90,
        bonusValidityDays: 60,
        isActive: true,
      },
      {
        id: 'rule-service-usage-5',
        title: 'Utilisation régulière — 5 créations & commandes',
        description: 'Débloque un avantage temporaire et des crédits bonus pour les utilisateurs réguliers.',
        triggerType: 'regular_service_usage',
        thresholdValue: 5,
        rewardType: 'bonus_credits',
        rewardCredits: 2,
        bonusValidityDays: 60,
        isActive: true,
      },
      {
        id: 'rule-tenure-3m',
        title: 'Ancienneté fidèle — 3 mois sur SANDRINO DOCS',
        description: 'Récompense les membres inscrits depuis au moins 3 mois avec compte actif.',
        triggerType: 'tenure_months',
        thresholdValue: 3,
        rewardType: 'feature_access',
        rewardCredits: 1,
        perkLabel: 'Accès prioritaire modèles et exports avancés',
        featureKey: 'priority_templates_access',
        perkDurationDays: 60,
        bonusValidityDays: 60,
        isActive: true,
      },
      {
        id: 'rule-community-3',
        title: 'Ambassadeur communauté — 3 actions partagées',
        description: 'Récompense la participation active à la communauté SANDRINO (partages, retours constructifs).',
        triggerType: 'community_participation',
        thresholdValue: 3,
        rewardType: 'temporary_perk',
        rewardCredits: 1,
        perkLabel: 'Badge Ambassadeur Communauté (60 jours)',
        perkDurationDays: 60,
        bonusValidityDays: 60,
        isActive: true,
      },
    ],
  };
}

function resolveTierForPoints(
  points: number,
  tiers: LoyaltyTierConfig[]
): { current: LoyaltyTierConfig; next: LoyaltyTierConfig | null } {
  const sorted = [...tiers].sort((a, b) => a.minPoints - b.minPoints);
  let current = sorted[0] || {
    id: 'tier-bronze',
    name: 'Bronze',
    minPoints: 0,
    accentColor: '#92400E',
    perks: [],
  };
  let next: LoyaltyTierConfig | null = null;
  for (let i = 0; i < sorted.length; i++) {
    if (points >= sorted[i].minPoints) {
      current = sorted[i];
      next = sorted[i + 1] || null;
    } else if (!next) {
      next = sorted[i];
      break;
    }
  }
  return { current, next };
}

function mapAttributionStatus(raw: string): ReferralAttributionStatus {
  if (raw === 'paid_rewarded' || raw === 'rewarded') return 'rewarded';
  if (raw === 'qualified_paid') return 'qualified_paid';
  if (raw === 'pending_payment') return 'pending_payment';
  if (raw === 'blocked' || raw === 'blocked_fraud') return 'blocked_fraud';
  return 'registered';
}

function mapRewardHistoryRow(row: any): RewardHistoryEntry {
  const typeStr = String(row.type || 'admin_manual_correction');
  const kind: RewardHistoryEntry['kind'] =
    typeStr === 'referral_sponsor' ||
    typeStr === 'referral_referee' ||
    typeStr === 'loyalty_rule' ||
    typeStr === 'loyalty_tier'
      ? typeStr
      : 'admin_manual_correction';

  const discountPercent = Number(row.discount_percent || 0);
  const rewardType = discountPercent > 0 ? 'subscription_discount' : 'bonus_credits';

  return {
    id: String(row.id),
    kind,
    userId: String(row.user_id),
    idempotencyKey: String(row.id),
    rewardType,
    creditsGranted: Number(row.credits_delta || 0),
    discountPercent: discountPercent > 0 ? discountPercent : undefined,
    perkLabel: row.title && discountPercent === 0 && Number(row.credits_delta || 0) === 0 ? row.title : undefined,
    status: 'granted',
    reason: String(row.description || row.title || 'Récompense SANDRINO'),
    actorEmail: row.actor_email || undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

async function fetchProgramConfigsFromSupabase(): Promise<{
  referralConfig: ReferralProgramConfig;
  loyaltyConfig: LoyaltyProgramConfig;
}> {
  const refCfg = defaultReferralConfig();
  const loyCfg = defaultLoyaltyConfig();
  if (!isSupabaseAvailable()) {
    return { referralConfig: refCfg, loyaltyConfig: loyCfg };
  }
  try {
    const [{ data: rRow }, { data: lRow }] = await Promise.all([
      supabase.from('payment_settings').select('settings').eq('id', 'referral_program_config').maybeSingle(),
      supabase.from('payment_settings').select('settings').eq('id', 'loyalty_program_config').maybeSingle(),
    ]);
    const mergedLoyalty: LoyaltyProgramConfig = lRow?.settings
      ? { ...loyCfg, ...lRow.settings }
      : loyCfg;
    const loadedRules = Array.isArray(mergedLoyalty.rules) ? mergedLoyalty.rules : [];
    const formRule = loyCfg.rules.find((r) => r.id === 'rule-form-completed-reward');
    if (formRule && !loadedRules.some((r) => r.id === 'rule-form-completed-reward')) {
      mergedLoyalty.rules = [formRule, ...loadedRules];
    }
    return {
      referralConfig: rRow?.settings ? { ...refCfg, ...rRow.settings } : refCfg,
      loyaltyConfig: mergedLoyalty,
    };
  } catch {
    return { referralConfig: refCfg, loyaltyConfig: loyCfg };
  }
}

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

    const ready = await ensureSupabaseReady();
    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase.rpc('track_referral_click_rpc', {
          p_code: clean,
        });
        if (!error && data && typeof data === 'object') {
          if (data.code) {
            return {
              valid: Boolean(data.valid),
              code: String(data.code),
              sponsorDisplayName: data.sponsorDisplayName ? String(data.sponsorDisplayName) : undefined,
              suspended: Boolean(data.suspended),
            };
          }
          if (!data.valid) {
            // Pourrait être un code d'affiliation plutôt que parrainage -> ne pas bloquer
          }
        }
      } catch {
        // fallback below
      }
    }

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
    const ready = await ensureSupabaseReady();
    const cleanRef = refCode ? normalizeReferralCodeInput(refCode) : '';

    try {
      const url = cleanRef
        ? `/api/referral-program/public?ref=${encodeURIComponent(cleanRef)}`
        : '/api/referral-program/public';
      const [res, cfgs] = await Promise.all([
        fetch(url, { cache: 'no-store' }).catch(() => null),
        ready && isSupabaseAvailable() ? fetchProgramConfigsFromSupabase() : Promise.resolve(null),
      ]);
      const json = res ? await res.json().catch(() => null) : null;
      if (res?.ok && json?.ok && json?.data) {
        const payload = json.data as PublicReferralProgramPayload;
        if (cfgs) {
          payload.referralConfig = cfgs.referralConfig;
          payload.loyaltyConfig = cfgs.loyaltyConfig;
        }
        return payload;
      }

      if (cfgs) {
        return {
          referralConfig: cfgs.referralConfig,
          loyaltyConfig: cfgs.loyaltyConfig,
          plans: [],
          leaderboard: [],
        };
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

    const ready = await ensureSupabaseReady();
    const hasSession = await hasActiveSupabaseSession();
    if (ready && isSupabaseAvailable() && hasSession && isValidUuid(params.refereeUserId)) {
      const { data, error } = await supabase.rpc('bind_referral_rpc', {
        p_sponsor_code: cleanCode,
        p_referee_name: params.refereeName || null,
        p_referee_email: params.refereeEmail || null,
        p_referee_phone: params.refereePhone || null,
        p_fingerprint: getClientDeviceFingerprint() || null,
      });

      if (!error && data && typeof data === 'object') {
        const reasonCode = String(data.reasonCode || 'bound_ok');
        if (
          data.bound ||
          reasonCode === 'already_bound' ||
          reasonCode === 'self_referral' ||
          reasonCode === 'account_too_old'
        ) {
          clearPendingReferralCode();
        }
        return {
          bound: Boolean(data.bound),
          reasonCode,
          message: String(data.message || ''),
        };
      }

      if (error && !isMissingSchemaObjectError(error)) {
        return {
          bound: false,
          reasonCode: 'bind_error',
          message: formatSupabaseWriteError(error, 'le parrainage'),
        };
      }
    }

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

    const ready = await ensureSupabaseReady();
    const hasSession = await hasActiveSupabaseSession();

    if (ready && isSupabaseAvailable() && hasSession && isValidUuid(userId)) {
      try {
        const [
          cfgs,
          codeRes,
          attrRes,
          loyRes,
          histRes,
          creditRes,
          ordersRes,
          docsRes,
          profRes,
        ] = await Promise.all([
          fetchProgramConfigsFromSupabase(),
          supabase.from('referral_codes').select('*').eq('user_id', userId).maybeSingle(),
          supabase
            .from('referral_attributions')
            .select('*')
            .eq('sponsor_user_id', userId)
            .order('created_at', { ascending: false }),
          supabase.from('loyalty_states').select('*').eq('user_id', userId).maybeSingle(),
          supabase
            .from('rewards_history')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(100),
          supabase.rpc('ensure_member_credit_account_rpc', {
            p_user_email: userEmail || null,
            p_user_name: userName || null,
          }),
          supabase.from('orders').select('id, status, payment_status, total_amount, items').eq('user_id', userId),
          supabase.from('generated_documents').select('id', { count: 'exact', head: true }).eq('user_id', userId),
          supabase.from('profiles').select('created_at').eq('id', userId).maybeSingle(),
        ]);

        const missingTable =
          isMissingSchemaObjectError(codeRes.error) ||
          isMissingSchemaObjectError(attrRes.error) ||
          isMissingSchemaObjectError(loyRes.error) ||
          isMissingSchemaObjectError(histRes.error);

        if (!missingTable) {
          let codeRow = codeRes.data;
          if (!codeRow) {
            const generatedCode = `REF-${userId.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
            const { data: insertedCode } = await supabase
              .from('referral_codes')
              .upsert({
                user_id: userId,
                code: generatedCode,
                user_email: userEmail || null,
                user_name: userName || null,
                clicks_count: 0,
                suspended: false,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              })
              .select('*')
              .maybeSingle();
            codeRow = insertedCode || {
              user_id: userId,
              code: generatedCode,
              clicks_count: 0,
              suspended: false,
            };
          }

          const attributions = Array.isArray(attrRes.data) ? attrRes.data : [];
          const paidConfirmedCount = attributions.filter(
            (r: any) => r.status === 'paid_rewarded' || r.status === 'rewarded' || r.status === 'qualified_paid'
          ).length;
          const registeredCount = attributions.filter((r: any) => r.status !== 'blocked').length;
          const pendingPaymentCount = attributions.filter((r: any) => r.status === 'registered').length;
          const fraudBlockedCount = attributions.filter((r: any) => r.status === 'blocked').length;
          const rewardsEarnedCredits = attributions.reduce(
            (sum: number, r: any) => sum + Number(r.bonus_credits_granted || 0),
            0
          );

          const orders = Array.isArray(ordersRes.data) ? ordersRes.data : [];
          const paidOrders = orders.filter(
            (o: any) => o.payment_status === 'paid' || o.status === 'Validee'
          );
          const confirmedRenewalsCount = paidOrders.filter(
            (o: any) => Array.isArray(o.items) && o.items.some((it: any) => it.type === 'subscription')
          ).length;
          const docsCreatedCount = Number(docsRes.count || 0);

          let loyRow = loyRes.data;
          if (!loyRow) {
            const initPoints =
              paidConfirmedCount * cfgs.loyaltyConfig.pointsPerConfirmedReferral +
              paidOrders.length * cfgs.loyaltyConfig.pointsPerOrderPaid +
              docsCreatedCount * cfgs.loyaltyConfig.pointsPerDocCreated;
            const { current } = resolveTierForPoints(initPoints, cfgs.loyaltyConfig.tiers);
            const { data: insertedLoy } = await supabase
              .from('loyalty_states')
              .upsert({
                user_id: userId,
                user_email: userEmail || null,
                user_name: userName || null,
                points: initPoints,
                tier_id: current.id,
                tier_name: current.name,
                discount_percent: Number(current.discountPercent || 0),
                paid_orders_count: paidOrders.length,
                community_actions: [],
                updated_at: new Date().toISOString(),
              })
              .select('*')
              .maybeSingle();
            loyRow = insertedLoy;
          }

          const points = Number(loyRow?.points || 0);
          const { current: currentTier, next: nextTier } = resolveTierForPoints(
            points,
            cfgs.loyaltyConfig.tiers
          );
          const communityList = Array.isArray(loyRow?.community_actions) ? loyRow.community_actions : [];
          const formRule = cfgs.loyaltyConfig.rules.find(
            (r) => r.id === 'rule-form-completed-reward' && r.isActive
          );
          const histRows = Array.isArray(histRes.data) ? histRes.data : [];
          const alreadyHasFormReward = histRows.some(
            (h: any) =>
              String(h.title || '').includes('Premier formulaire terminé') ||
              String(h.description || '').includes('Premier formulaire terminé')
          );

          const achievedRuleIds: string[] = [];
          const activeDiscounts: MemberLoyaltyDiscount[] = [];

          if (formRule && docsCreatedCount >= formRule.thresholdValue) {
            achievedRuleIds.push(formRule.id);
            const discPct = Number(formRule.discountPercent || 0);
            if (discPct > 0) {
              const expiresAt = formRule.perkDurationDays
                ? new Date(Date.now() + formRule.perkDurationDays * 86400000).toISOString()
                : null;
              activeDiscounts.push({
                id: `ldisc-${formRule.id}`,
                label: `${formRule.title} (-${discPct}%)`,
                discountPercent: discPct,
                eligiblePlanIds: formRule.eligibleDiscountPlanIds || [],
                expiresAt,
                grantedAt: new Date().toISOString(),
                isUsed: false,
              });
            }
            if (!alreadyHasFormReward) {
              void supabase.from('rewards_history').insert({
                user_id: userId,
                type: 'loyalty_rule',
                title: formRule.title,
                description: `Récompense automatique après formulaire terminé (+${formRule.rewardCredits || 1} crédit bonus · -${discPct}% réduction).`,
                credits_delta: Number(formRule.rewardCredits || 1),
                discount_percent: discPct,
                actor_email: 'system',
                created_at: new Date().toISOString(),
              });
              if (discPct > Number(loyRow?.discount_percent || 0)) {
                void supabase
                  .from('loyalty_states')
                  .update({ discount_percent: discPct, updated_at: new Date().toISOString() })
                  .eq('user_id', userId);
              }
            }
          }

          const tierDiscountPct = Number(loyRow?.discount_percent || currentTier.discountPercent || 0);
          if (tierDiscountPct > 0) {
            activeDiscounts.push({
              id: `tier-disc-${currentTier.id}`,
              label: `Avantage palier ${currentTier.name} (-${tierDiscountPct}%)`,
              discountPercent: tierDiscountPct,
              eligiblePlanIds: [],
              expiresAt: null,
              grantedAt: loyRow?.updated_at || new Date().toISOString(),
              isUsed: false,
            });
          }

          const createdMs = profRes.data?.created_at
            ? new Date(profRes.data.created_at).getTime()
            : Date.now();
          const tenureMonths = Math.max(0, Math.floor((Date.now() - createdMs) / (30 * 86400000)));

          const creditAcc = creditRes.data;
          const totalCreditsAvailable = Number(creditAcc?.credits_available ?? 0);

          const activePerks: MemberLoyaltyPerk[] = currentTier.perks.map((p, idx) => ({
            id: `perk-${currentTier.id}-${idx}`,
            label: p,
            rewardType: 'temporary_perk',
            expiresAt: null,
            grantedAt: loyRow?.updated_at || new Date().toISOString(),
          }));

          return {
            programEnabled: cfgs.referralConfig.enabled,
            loyaltyEnabled: cfgs.loyaltyConfig.enabled,
            leaderboardPublic: cfgs.referralConfig.leaderboardPublic,
            config: cfgs.referralConfig,
            loyaltyConfig: cfgs.loyaltyConfig,
            codeRecord: {
              code: String(codeRow.code),
              referralPath: `/register?ref=${encodeURIComponent(String(codeRow.code))}`,
              clicksCount: Number(codeRow.clicks_count || 0),
              suspended: Boolean(codeRow.suspended),
              suspendedReason: codeRow.suspended_reason || undefined,
            },
            stats: {
              invitedClicks: Number(codeRow.clicks_count || 0),
              registeredCount,
              pendingPaymentCount,
              paidConfirmedCount,
              rewardsEarnedCredits,
              pendingRewardsEstimateCredits:
                pendingPaymentCount * cfgs.referralConfig.sponsorBonusCredits,
              fraudBlockedCount,
            },
            creditsBreakdown: {
              purchasedCreditsAvailable: totalCreditsAvailable,
              bonusCreditsAvailable: 0,
              totalCreditsAvailable,
              bonusGrants: [],
            },
            referrals: attributions.map((r: any) => ({
              id: String(r.id),
              refereeName: String(r.referee_name || 'Filleul SANDRINO'),
              status: mapAttributionStatus(String(r.status)),
              sponsorCreditsGranted: Number(r.bonus_credits_granted || 0),
              createdAt: String(r.created_at),
            })),
            rewardsHistory: (Array.isArray(histRes.data) ? histRes.data : []).map(mapRewardHistoryRow),
            loyaltyState: {
              userId,
              points,
              currentTierId: currentTier.id,
              currentTierName: currentTier.name,
              achievedRuleIds,
              communityActionsCount: communityList.length,
              lastCommunityActionAt:
                communityList.length > 0 ? communityList[communityList.length - 1]?.createdAt : undefined,
              activeDiscounts,
              activePerks,
              updatedAt: String(loyRow?.updated_at || new Date().toISOString()),
            },
            loyaltyMetrics: {
              tenureMonths,
              confirmedRenewalsCount,
              docsCreatedCount,
              paidOrdersCount: paidOrders.length,
              confirmedReferralsCount: paidConfirmedCount,
              communityActionsCount: communityList.length,
              loyaltyPoints: points,
            },
            nextTier,
            bestActiveDiscount: activeDiscounts[0] || null,
            leaderboard: [],
          };
        }
      } catch {
        // fallback below
      }
    }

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
    const ready = await ensureSupabaseReady();
    const hasSession = await hasActiveSupabaseSession();
    if (ready && isSupabaseAvailable() && hasSession && isValidUuid(userId)) {
      try {
        const [{ data: loyRow, error }, cfgs] = await Promise.all([
          supabase.from('loyalty_states').select('*').eq('user_id', userId).maybeSingle(),
          fetchProgramConfigsFromSupabase(),
        ]);
        if (!error && loyRow && cfgs.loyaltyConfig.enabled) {
          const { current } = resolveTierForPoints(Number(loyRow.points || 0), cfgs.loyaltyConfig.tiers);
          const pct = Number(loyRow.discount_percent || current.discountPercent || 0);
          if (pct > 0) {
            return {
              id: `tier-disc-${current.id}`,
              label: `Réduction fidélité ${current.name} (-${pct}%)`,
              discountPercent: pct,
              eligiblePlanIds: [],
              expiresAt: null,
              grantedAt: loyRow.updated_at || new Date().toISOString(),
              isUsed: false,
            };
          }
          return null;
        }
      } catch {
        // fallback below
      }
    }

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

    const ready = await ensureSupabaseReady(true);
    const hasSession = await hasActiveSupabaseSession();
    if (ready && isSupabaseAvailable() && hasSession && isValidUuid(params.userId)) {
      const [cfgs, { data: loyRow, error: loyErr }] = await Promise.all([
        fetchProgramConfigsFromSupabase(),
        supabase.from('loyalty_states').select('*').eq('user_id', params.userId).maybeSingle(),
      ]);

      if (!isMissingSchemaObjectError(loyErr)) {
        const existingActions = Array.isArray(loyRow?.community_actions) ? loyRow.community_actions : [];
        const pointsDelta = Math.max(1, Number(cfgs.loyaltyConfig.pointsPerCommunityAction || 15));
        const nextPoints = Number(loyRow?.points || 0) + pointsDelta;
        const { current } = resolveTierForPoints(nextPoints, cfgs.loyaltyConfig.tiers);
        const nowIso = new Date().toISOString();
        const nextActions = [
          ...existingActions,
          { id: `act-${Date.now()}`, actionType: params.actionType, createdAt: nowIso },
        ].slice(-100);

        const { error: upsertErr } = await supabase.from('loyalty_states').upsert({
          user_id: params.userId,
          user_email: params.userEmail || loyRow?.user_email || null,
          user_name: params.userName || loyRow?.user_name || null,
          points: nextPoints,
          tier_id: current.id,
          tier_name: current.name,
          discount_percent: Math.max(
            Number(loyRow?.discount_percent || 0),
            Number(current.discountPercent || 0)
          ),
          community_actions: nextActions,
          updated_at: nowIso,
        });

        if (upsertErr) {
          throw new Error(formatSupabaseWriteError(upsertErr, 'votre action communautaire'));
        }

        await supabase.from('rewards_history').insert({
          id: `rew-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          user_id: params.userId,
          type: 'loyalty_tier',
          title: `Action communauté (${params.actionType})`,
          description: `+${pointsDelta} points fidélité crédités`,
          credits_delta: 0,
          points_delta: pointsDelta,
          discount_percent: 0,
          actor_email: params.userEmail || null,
          created_at: nowIso,
        });

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('sandrino:credits-updated'));
        }

        return {
          recorded: true,
          message: `Action enregistrée ! +${pointsDelta} points fidélité ajoutés.`,
        };
      }
    }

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

    const ready = await ensureSupabaseReady();
    const hasSession = await hasActiveSupabaseSession();

    if (ready && isSupabaseAvailable() && hasSession) {
      const [cfgs, codesRes, attrsRes, loysRes, histRes] = await Promise.all([
        fetchProgramConfigsFromSupabase(),
        supabase.from('referral_codes').select('*').order('created_at', { ascending: false }),
        supabase.from('referral_attributions').select('*').order('created_at', { ascending: false }),
        supabase.from('loyalty_states').select('*').order('points', { ascending: false }),
        supabase.from('rewards_history').select('*').order('created_at', { ascending: false }).limit(200),
      ]);

      const missingTable =
        isMissingSchemaObjectError(codesRes.error) ||
        isMissingSchemaObjectError(attrsRes.error) ||
        isMissingSchemaObjectError(loysRes.error) ||
        isMissingSchemaObjectError(histRes.error);

      if (!missingTable && !codesRes.error && !attrsRes.error) {
        const codes = Array.isArray(codesRes.data) ? codesRes.data : [];
        const attrs = Array.isArray(attrsRes.data) ? attrsRes.data : [];
        const loys = Array.isArray(loysRes.data) ? loysRes.data : [];
        const hist = Array.isArray(histRes.data) ? histRes.data : [];

        const loyMap = new Map<string, any>();
        loys.forEach((l: any) => loyMap.set(String(l.user_id), l));

        const sponsors = codes.map((c: any) => {
          const uid = String(c.user_id);
          const myAttrs = attrs.filter((a: any) => String(a.sponsor_user_id) === uid);
          const loy = loyMap.get(uid);
          const paidCount = myAttrs.filter(
            (a: any) => a.status === 'paid_rewarded' || a.status === 'rewarded'
          ).length;
          const pendingCount = myAttrs.filter((a: any) => a.status === 'registered').length;
          const blockedCount = myAttrs.filter((a: any) => a.status === 'blocked').length;
          const bonusCreditsEarned = myAttrs.reduce(
            (sum: number, a: any) => sum + Number(a.bonus_credits_granted || 0),
            0
          );

          const mappedReferrals: ReferralAttributionRecord[] = myAttrs.map((a: any) => ({
            id: String(a.id),
            sponsorUserId: uid,
            sponsorCode: String(a.sponsor_code || c.code),
            sponsorName: c.user_name || undefined,
            sponsorEmail: c.user_email || undefined,
            refereeUserId: String(a.referee_user_id),
            refereeName: a.referee_name || undefined,
            refereeEmail: a.referee_email || undefined,
            refereePhone: a.referee_phone || undefined,
            status: mapAttributionStatus(String(a.status)),
            fraudFlags: a.status === 'blocked' ? [String(a.reason_code || 'Bloqué')] : [],
            fingerprint: a.fingerprint || undefined,
            createdAt: String(a.created_at),
            qualifyingOrderNumber: a.first_order_number || undefined,
            sponsorCreditsGranted: Number(a.bonus_credits_granted || 0),
            refereeCreditsGranted: 0,
          }));

          return {
            userId: uid,
            userName: String(c.user_name || c.user_email || 'Membre SANDRINO'),
            userEmail: String(c.user_email || ''),
            code: String(c.code),
            clicksCount: Number(c.clicks_count || 0),
            registeredCount: myAttrs.filter((a: any) => a.status !== 'blocked').length,
            paidCount,
            pendingCount,
            blockedCount,
            bonusCreditsEarned,
            loyaltyPoints: Number(loy?.points || 0),
            loyaltyTierName: String(loy?.tier_name || 'Bronze'),
            suspended: Boolean(c.suspended),
            suspendedReason: c.suspended_reason || undefined,
            referrals: mappedReferrals,
          };
        });

        const fraudAlerts: ReferralAttributionRecord[] = attrs
          .filter((a: any) => a.status === 'blocked')
          .map((a: any) => ({
            id: String(a.id),
            sponsorUserId: String(a.sponsor_user_id),
            sponsorCode: String(a.sponsor_code),
            refereeUserId: String(a.referee_user_id),
            refereeName: a.referee_name || undefined,
            refereeEmail: a.referee_email || undefined,
            status: 'blocked_fraud',
            fraudFlags: [String(a.reason_code || 'Alerte anti-fraude')],
            createdAt: String(a.created_at),
            sponsorCreditsGranted: 0,
            refereeCreditsGranted: 0,
          }));

        const leaderboard: LeaderboardSponsorEntry[] = [...sponsors]
          .filter((s) => !s.suspended && s.paidCount > 0)
          .sort((a, b) => b.paidCount - a.paidCount || b.bonusCreditsEarned - a.bonusCreditsEarned)
          .slice(0, 20)
          .map((s, idx) => ({
            rank: idx + 1,
            displayName: s.userName,
            tierName: s.loyaltyTierName,
            tierAccentColor: '#B45309',
            confirmedReferralsCount: s.paidCount,
            totalBonusCreditsEarned: s.bonusCreditsEarned,
          }));

        return {
          referralConfig: cfgs.referralConfig,
          loyaltyConfig: cfgs.loyaltyConfig,
          stats: {
            totalSponsors: sponsors.length,
            activeCodesCount: sponsors.filter((s) => !s.suspended).length,
            suspendedSponsorsCount: sponsors.filter((s) => s.suspended).length,
            totalReferralsRegistered: attrs.filter((a: any) => a.status !== 'blocked').length,
            totalReferralsPaid: attrs.filter((a: any) => a.status === 'paid_rewarded').length,
            totalPendingReferrals: attrs.filter((a: any) => a.status === 'registered').length,
            totalBlockedFraud: fraudAlerts.length,
            totalBonusCreditsGranted: sponsors.reduce((sum, s) => sum + s.bonusCreditsEarned, 0),
            totalLoyaltyRewardsGranted: hist.length,
          },
          sponsors,
          rewardsHistory: hist.map(mapRewardHistoryRow),
          fraudAlerts,
          leaderboard,
        };
      }
    }

    const res = await fetch(
      `/api/admin/referral-loyalty?adminEmail=${encodeURIComponent(adminEmail)}`,
      { cache: 'no-store' }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || 'Impossible de charger les données de parrainage.');
    }
    return json.overview as AdminReferralLoyaltyOverview;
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

    let existing = defaultReferralConfig();
    if (ready && isSupabaseAvailable()) {
      const { data: rRow, error: rErr } = await supabase
        .from('payment_settings')
        .select('settings')
        .eq('id', 'referral_program_config')
        .maybeSingle();
      if (rErr) {
        throw new Error(formatSupabaseWriteError(rErr, 'la configuration parrainage'));
      }
      if (rRow?.settings) {
        existing = { ...existing, ...rRow.settings };
      }
    }

    const merged: ReferralProgramConfig = {
      ...existing,
      ...config,
      updatedAt: new Date().toISOString(),
      updatedBy: adminEmail,
    };

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase.from('payment_settings').upsert({
        id: 'referral_program_config',
        settings: merged,
        updated_at: merged.updatedAt,
        updated_by: adminEmail,
      });
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la configuration parrainage'));
      }
    }

    try {
      await fetch('/api/admin/referral-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail, config: merged }),
      });
    } catch {
      // non-fatal cache sync
    }

    return merged;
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

    let existing = defaultLoyaltyConfig();
    if (ready && isSupabaseAvailable()) {
      const { data: lRow, error: lErr } = await supabase
        .from('payment_settings')
        .select('settings')
        .eq('id', 'loyalty_program_config')
        .maybeSingle();
      if (lErr) {
        throw new Error(formatSupabaseWriteError(lErr, 'la configuration fidélité'));
      }
      if (lRow?.settings) {
        existing = { ...existing, ...lRow.settings };
      }
    }

    const merged: LoyaltyProgramConfig = {
      ...existing,
      ...config,
      updatedAt: new Date().toISOString(),
      updatedBy: adminEmail,
    };

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase.from('payment_settings').upsert({
        id: 'loyalty_program_config',
        settings: merged,
        updated_at: merged.updatedAt,
        updated_by: adminEmail,
      });
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la configuration fidélité'));
      }
    }

    try {
      await fetch('/api/admin/loyalty-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail, config: merged }),
      });
    } catch {
      // non-fatal cache sync
    }

    return merged;
  },

  async suspendSponsor(params: {
    adminEmail: string;
    sponsorUserId: string;
    suspended: boolean;
    reason: string;
  }): Promise<ReferralCodeRecord> {
    const ready = await ensureSupabaseReady(true);
    const hasSession = await hasActiveSupabaseSession();

    if (ready && isSupabaseAvailable() && hasSession && isValidUuid(params.sponsorUserId)) {
      const { data, error } = await supabase
        .from('referral_codes')
        .update({
          suspended: Boolean(params.suspended),
          suspended_reason: params.suspended ? params.reason.trim() : null,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', params.sponsorUserId)
        .select('*')
        .maybeSingle();

      if (!error && data) {
        return {
          userId: String(data.user_id),
          code: String(data.code),
          userName: data.user_name || undefined,
          userEmail: data.user_email || undefined,
          clicksCount: Number(data.clicks_count || 0),
          uniqueVisitorTokens: [],
          suspended: Boolean(data.suspended),
          suspendedReason: data.suspended_reason || undefined,
          createdAt: String(data.created_at),
          updatedAt: String(data.updated_at),
        };
      }
      if (error && !isMissingSchemaObjectError(error)) {
        throw new Error(formatSupabaseWriteError(error, 'la suspension du parrain'));
      }
    }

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
    const ready = await ensureSupabaseReady(true);
    const hasSession = await hasActiveSupabaseSession();

    if (ready && isSupabaseAvailable() && hasSession && isValidUuid(params.userId)) {
      const nowIso = new Date().toISOString();
      const rewId = `rew-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      if (params.creditsDelta !== 0) {
        const { data: acc } = await supabase
          .from('member_credit_accounts')
          .select('*')
          .eq('user_id', params.userId)
          .maybeSingle();

        const currAvail = Number(acc?.credits_available || 0);
        const currTotal = Number(acc?.credits_total || 0);
        const nextAvail = Math.max(0, currAvail + Number(params.creditsDelta || 0));
        const nextTotal =
          params.creditsDelta > 0 ? currTotal + params.creditsDelta : currTotal;

        const { error: accErr } = await supabase.from('member_credit_accounts').upsert({
          user_id: params.userId,
          user_email: acc?.user_email || null,
          user_name: acc?.user_name || null,
          plan_id: acc?.plan_id || 'free',
          plan_name: acc?.plan_name || 'Formule Gratuite',
          status: acc?.status || 'active',
          credits_total: nextTotal,
          credits_used: Number(acc?.credits_used || 0),
          credits_available: nextAvail,
          free_granted_once: acc?.free_granted_once ?? true,
          activated_at: acc?.activated_at || nowIso,
          expires_at: acc?.expires_at || null,
          updated_at: nowIso,
        });
        if (accErr) {
          throw new Error(formatSupabaseWriteError(accErr, 'les crédits du membre'));
        }

        await supabase.from('credit_transactions').insert({
          id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          user_id: params.userId,
          type: 'admin_adjustment',
          amount: params.creditsDelta,
          balance_after: nextAvail,
          plan_id: acc?.plan_id || 'free',
          plan_name: acc?.plan_name || 'Formule Gratuite',
          reason: params.reason,
          actor_email: params.adminEmail,
          created_at: nowIso,
        });
      }

      if (params.discountPercent && params.discountPercent > 0) {
        const { data: loy } = await supabase
          .from('loyalty_states')
          .select('*')
          .eq('user_id', params.userId)
          .maybeSingle();
        await supabase.from('loyalty_states').upsert({
          user_id: params.userId,
          points: Number(loy?.points || 0),
          tier_id: loy?.tier_id || 'tier-bronze',
          tier_name: loy?.tier_name || 'Bronze',
          discount_percent: Math.max(Number(loy?.discount_percent || 0), params.discountPercent),
          updated_at: nowIso,
        });
      }

      const { data: insRew, error: rewErr } = await supabase
        .from('rewards_history')
        .insert({
          id: rewId,
          user_id: params.userId,
          type: 'admin_manual_correction',
          title: params.perkLabel || 'Ajustement manuel administrateur',
          description: params.reason,
          credits_delta: Number(params.creditsDelta || 0),
          points_delta: 0,
          discount_percent: Number(params.discountPercent || 0),
          actor_email: params.adminEmail,
          created_at: nowIso,
        })
        .select('*')
        .maybeSingle();

      if (!rewErr && insRew) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('sandrino:credits-updated'));
        }
        return { rewardEntry: mapRewardHistoryRow(insRew) };
      }
      if (rewErr && !isMissingSchemaObjectError(rewErr)) {
        throw new Error(formatSupabaseWriteError(rewErr, 'la récompense manuelle'));
      }
    }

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
