import fs from 'node:fs';
import { resolveDataFilePath } from './runtimePaths.js';
import {
  AdminReferralLoyaltyOverview,
  LeaderboardSponsorEntry,
  LoyaltyProgramConfig,
  LoyaltyRuleConfig,
  LoyaltyTierConfig,
  MemberLoyaltyDiscount,
  MemberLoyaltyMetricsSnapshot,
  MemberLoyaltyPerk,
  MemberLoyaltyState,
  MemberReferralDashboardPayload,
  PublicReferralProgramPayload,
  ReferralAttributionRecord,
  ReferralCodeRecord,
  ReferralProgramConfig,
  RewardHistoryEntry,
} from '../src/types/sandrino.js';
import {
  adjustBonusCreditsByAdmin,
  getAdminSubscriptionsOverview,
  getMemberCreditsBreakdown,
  getPlans,
  grantBonusCredits,
} from './docsCreditsEngine.js';
import {
  addServerMemberNotification,
  listAllDocsPaymentsAdmin,
} from './docsPaymentsEngine.js';
import {
  addAdminNotification,
  getMemberRegistryRecord,
  listMembersRegistry,
  upsertMemberRegistry,
} from './docsNotificationsEngine.js';

const REFERRAL_CONFIG_FILE = resolveDataFilePath('.sandrino-referral-config.json');
const LOYALTY_CONFIG_FILE = resolveDataFilePath('.sandrino-loyalty-config.json');
const REFERRAL_CODES_FILE = resolveDataFilePath('.sandrino-referral-codes.json');
const REFERRALS_FILE = resolveDataFilePath('.sandrino-referrals.json');
const REWARDS_HISTORY_FILE = resolveDataFilePath('.sandrino-rewards-history.json');
const LOYALTY_STATE_FILE = resolveDataFilePath('.sandrino-loyalty-state.json');

export interface LoyaltyDataProviders {
  getDocCount?: (userId: string) => number;
  getPaidOrdersCount?: (userId: string) => number;
}

let dataProviders: LoyaltyDataProviders = {};

export function setLoyaltyDataProviders(providers: LoyaltyDataProviders): void {
  dataProviders = { ...dataProviders, ...providers };
}

function createInitialReferralConfig(): ReferralProgramConfig {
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
    updatedAt: new Date().toISOString(),
  };
}

function createInitialLoyaltyConfig(): LoyaltyProgramConfig {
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
    updatedAt: new Date().toISOString(),
  };
}

function readJsonFile<T>(filePath: string, fallback: () => T): T {
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (parsed !== null && parsed !== undefined) {
        return parsed as T;
      }
    }
  } catch {
    // ignore corrupted read & use fallback
  }
  const init = fallback();
  writeJsonFile(filePath, init);
  return init;
}

function writeJsonFile<T>(filePath: string, data: T): void {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data), 'utf-8');
  } catch {
    // non-fatal
  }
}

let referralConfigStore: ReferralProgramConfig = readJsonFile<ReferralProgramConfig>(
  REFERRAL_CONFIG_FILE,
  createInitialReferralConfig
);
let loyaltyConfigStore: LoyaltyProgramConfig = (() => {
  const loaded = readJsonFile<LoyaltyProgramConfig>(
    LOYALTY_CONFIG_FILE,
    createInitialLoyaltyConfig
  );
  const rules = Array.isArray(loaded.rules) ? loaded.rules : [];
  if (!rules.some((r) => r.id === 'rule-form-completed-reward')) {
    const formRule = createInitialLoyaltyConfig().rules.find(
      (r) => r.id === 'rule-form-completed-reward'
    );
    if (formRule) {
      loaded.rules = [formRule, ...rules];
      writeJsonFile(LOYALTY_CONFIG_FILE, loaded);
    }
  }
  return loaded;
})();
let referralCodesStore: Record<string, ReferralCodeRecord> = readJsonFile<
  Record<string, ReferralCodeRecord>
>(REFERRAL_CODES_FILE, () => ({}));
let referralsStore: ReferralAttributionRecord[] = readJsonFile<ReferralAttributionRecord[]>(
  REFERRALS_FILE,
  () => []
);
let rewardsHistoryStore: RewardHistoryEntry[] = readJsonFile<RewardHistoryEntry[]>(
  REWARDS_HISTORY_FILE,
  () => []
);
let loyaltyStatesStore: Record<string, MemberLoyaltyState> = readJsonFile<
  Record<string, MemberLoyaltyState>
>(LOYALTY_STATE_FILE, () => ({}));

function normalizeCode(code: string): string {
  return String(code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

function normalizePhoneDigits(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length >= 8) {
    return digits.slice(-8);
  }
  return digits;
}

function maskPublicDisplayName(name?: string): string {
  const clean = String(name || '').trim();
  if (!clean) return 'Membre SANDRINO';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    const word = parts[0];
    if (word.length <= 3) return `${word[0]}***`;
    return `${word.slice(0, Math.min(8, word.length - 1))}.`;
  }
  const first = parts[0];
  const lastInitial = parts[parts.length - 1][0]?.toUpperCase() || '';
  return `${first} ${lastInitial}.`;
}

function generateUniqueReferralCode(userId: string, userName?: string): string {
  const existingCodes = new Set(Object.values(referralCodesStore).map((c) => c.code));
  const prefixRaw = String(userName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4);
  const prefix = prefixRaw.length >= 2 ? prefixRaw : 'MBR';

  for (let attempt = 0; attempt < 15; attempt++) {
    const seed = `${userId}-${attempt}-${Date.now()}-${Math.random()}`;
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    }
    const suffix = hash.toString(36).toUpperCase().padStart(4, '0').slice(0, 4);
    const candidate = `SND-${prefix}-${suffix}`;
    if (!existingCodes.has(candidate)) {
      return candidate;
    }
  }
  return `SND-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

export function getReferralProgramConfig(): ReferralProgramConfig {
  return { ...referralConfigStore };
}

export function updateReferralProgramConfig(
  next: Partial<ReferralProgramConfig>,
  adminEmail: string
): ReferralProgramConfig {
  const updated: ReferralProgramConfig = {
    enabled:
      typeof next.enabled === 'boolean' ? next.enabled : referralConfigStore.enabled,
    sponsorBonusCredits: Math.max(
      0,
      Math.trunc(Number(next.sponsorBonusCredits ?? referralConfigStore.sponsorBonusCredits))
    ),
    refereeBonusCredits: Math.max(
      0,
      Math.trunc(Number(next.refereeBonusCredits ?? referralConfigStore.refereeBonusCredits))
    ),
    bonusValidityDays:
      next.bonusValidityDays === null || next.bonusValidityDays === 0
        ? null
        : Math.max(
            1,
            Math.trunc(
              Number(
                next.bonusValidityDays !== undefined
                  ? next.bonusValidityDays
                  : referralConfigStore.bonusValidityDays ?? 60
              )
            )
          ),
    eligiblePlanIds: Array.isArray(next.eligiblePlanIds)
      ? next.eligiblePlanIds.map((id) => String(id).trim()).filter(Boolean)
      : referralConfigStore.eligiblePlanIds,
    requireValidAccount:
      typeof next.requireValidAccount === 'boolean'
        ? next.requireValidAccount
        : referralConfigStore.requireValidAccount,
    requirePaidSubscription:
      typeof next.requirePaidSubscription === 'boolean'
        ? next.requirePaidSubscription
        : referralConfigStore.requirePaidSubscription,
    requireAdminConfirmedPayment:
      typeof next.requireAdminConfirmedPayment === 'boolean'
        ? next.requireAdminConfirmedPayment
        : referralConfigStore.requireAdminConfirmedPayment,
    minPaymentAmountFcfa: Math.max(
      0,
      Math.trunc(Number(next.minPaymentAmountFcfa ?? referralConfigStore.minPaymentAmountFcfa))
    ),
    maxRewardsPerSponsorPerMonth: Math.max(
      1,
      Math.trunc(
        Number(next.maxRewardsPerSponsorPerMonth ?? referralConfigStore.maxRewardsPerSponsorPerMonth)
      )
    ),
    maxRegistrationsPerDaySameIp: Math.max(
      1,
      Math.trunc(
        Number(next.maxRegistrationsPerDaySameIp ?? referralConfigStore.maxRegistrationsPerDaySameIp)
      )
    ),
    leaderboardPublic:
      typeof next.leaderboardPublic === 'boolean'
        ? next.leaderboardPublic
        : referralConfigStore.leaderboardPublic,
    programHeadline:
      next.programHeadline !== undefined
        ? String(next.programHeadline).trim()
        : referralConfigStore.programHeadline,
    programSubtitle:
      next.programSubtitle !== undefined
        ? String(next.programSubtitle).trim()
        : referralConfigStore.programSubtitle,
    updatedAt: new Date().toISOString(),
    updatedBy: adminEmail,
  };
  referralConfigStore = updated;
  writeJsonFile(REFERRAL_CONFIG_FILE, updated);
  return { ...updated };
}

export function getLoyaltyProgramConfig(): LoyaltyProgramConfig {
  return {
    ...loyaltyConfigStore,
    tiers: [...loyaltyConfigStore.tiers].sort((a, b) => a.minPoints - b.minPoints),
    rules: [...loyaltyConfigStore.rules],
  };
}

export function updateLoyaltyProgramConfig(
  next: Partial<LoyaltyProgramConfig>,
  adminEmail: string
): LoyaltyProgramConfig {
  const sanitizedTiers: LoyaltyTierConfig[] = Array.isArray(next.tiers)
    ? next.tiers
        .filter((t) => t && t.name)
        .map((t, idx) => ({
          id: String(t.id || `tier-${idx + 1}`).trim(),
          name: String(t.name).trim(),
          minPoints: Math.max(0, Math.trunc(Number(t.minPoints) || 0)),
          accentColor: String(t.accentColor || '#0B1730').trim(),
          perks: Array.isArray(t.perks)
            ? t.perks.map((p) => String(p).trim()).filter(Boolean)
            : [],
          discountPercent:
            t.discountPercent !== undefined
              ? Math.min(80, Math.max(0, Math.trunc(Number(t.discountPercent) || 0)))
              : undefined,
        }))
        .sort((a, b) => a.minPoints - b.minPoints)
    : loyaltyConfigStore.tiers;

  const sanitizedRules: LoyaltyRuleConfig[] = Array.isArray(next.rules)
    ? next.rules
        .filter((r) => r && r.title)
        .map((r, idx) => ({
          id: String(r.id || `rule-${Date.now()}-${idx}`).trim(),
          title: String(r.title).trim(),
          description: String(r.description || '').trim(),
          triggerType: r.triggerType || 'active_member',
          thresholdValue: Math.max(1, Math.trunc(Number(r.thresholdValue) || 1)),
          rewardType: r.rewardType || 'bonus_credits',
          rewardCredits: Math.max(0, Math.trunc(Number(r.rewardCredits) || 0)),
          discountPercent:
            r.discountPercent !== undefined
              ? Math.min(80, Math.max(0, Math.trunc(Number(r.discountPercent) || 0)))
              : undefined,
          eligibleDiscountPlanIds: Array.isArray(r.eligibleDiscountPlanIds)
            ? r.eligibleDiscountPlanIds.map((p) => String(p).trim()).filter(Boolean)
            : [],
          perkLabel: r.perkLabel !== undefined ? String(r.perkLabel).trim() : undefined,
          perkDurationDays:
            r.perkDurationDays === null || r.perkDurationDays === 0
              ? null
              : r.perkDurationDays !== undefined
              ? Math.max(1, Math.trunc(Number(r.perkDurationDays) || 30))
              : 60,
          featureKey: r.featureKey !== undefined ? String(r.featureKey).trim() : undefined,
          bonusValidityDays:
            r.bonusValidityDays === null || r.bonusValidityDays === 0
              ? null
              : r.bonusValidityDays !== undefined
              ? Math.max(1, Math.trunc(Number(r.bonusValidityDays) || 60))
              : 60,
          isActive: typeof r.isActive === 'boolean' ? r.isActive : true,
        }))
    : loyaltyConfigStore.rules;

  const updated: LoyaltyProgramConfig = {
    enabled:
      typeof next.enabled === 'boolean' ? next.enabled : loyaltyConfigStore.enabled,
    pointsPerConfirmedReferral: Math.max(
      0,
      Math.trunc(Number(next.pointsPerConfirmedReferral ?? loyaltyConfigStore.pointsPerConfirmedReferral))
    ),
    pointsPerRenewal: Math.max(
      0,
      Math.trunc(Number(next.pointsPerRenewal ?? loyaltyConfigStore.pointsPerRenewal))
    ),
    pointsPerDocCreated: Math.max(
      0,
      Math.trunc(Number(next.pointsPerDocCreated ?? loyaltyConfigStore.pointsPerDocCreated))
    ),
    pointsPerOrderPaid: Math.max(
      0,
      Math.trunc(Number(next.pointsPerOrderPaid ?? loyaltyConfigStore.pointsPerOrderPaid))
    ),
    pointsPerCommunityAction: Math.max(
      0,
      Math.trunc(Number(next.pointsPerCommunityAction ?? loyaltyConfigStore.pointsPerCommunityAction))
    ),
    tiers: sanitizedTiers.length > 0 ? sanitizedTiers : loyaltyConfigStore.tiers,
    rules: sanitizedRules,
    updatedAt: new Date().toISOString(),
    updatedBy: adminEmail,
  };
  loyaltyConfigStore = updated;
  writeJsonFile(LOYALTY_CONFIG_FILE, updated);
  return getLoyaltyProgramConfig();
}

export function ensureMemberReferralCode(
  userId: string,
  userName?: string,
  userEmail?: string
): ReferralCodeRecord {
  const cleanId = String(userId || '').trim();
  const existing = referralCodesStore[cleanId];
  const nowIso = new Date().toISOString();

  if (existing) {
    let changed = false;
    if (userName && userName.trim() && existing.userName !== userName.trim()) {
      existing.userName = userName.trim();
      changed = true;
    }
    if (userEmail && userEmail.trim() && existing.userEmail !== userEmail.trim().toLowerCase()) {
      existing.userEmail = userEmail.trim().toLowerCase();
      changed = true;
    }
    if (changed) {
      existing.updatedAt = nowIso;
      referralCodesStore[cleanId] = existing;
      writeJsonFile(REFERRAL_CODES_FILE, referralCodesStore);
    }
    return existing;
  }

  const reg = getMemberRegistryRecord(cleanId);
  const resolvedName = userName?.trim() || reg?.fullName;
  const resolvedEmail = (userEmail?.trim() || reg?.email || '').toLowerCase() || undefined;
  const record: ReferralCodeRecord = {
    userId: cleanId,
    code: generateUniqueReferralCode(cleanId, resolvedName),
    userName: resolvedName,
    userEmail: resolvedEmail,
    clicksCount: 0,
    uniqueVisitorTokens: [],
    suspended: reg?.status === 'suspended',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  referralCodesStore[cleanId] = record;
  writeJsonFile(REFERRAL_CODES_FILE, referralCodesStore);
  return record;
}

export function findReferralCodeRecord(rawCode: string): ReferralCodeRecord | null {
  const clean = normalizeCode(rawCode);
  if (!clean) return null;
  return (
    Object.values(referralCodesStore).find((c) => c.code.toUpperCase() === clean) || null
  );
}

export function trackReferralClick(
  rawCode: string,
  visitorToken?: string
): {
  valid: boolean;
  code: string;
  sponsorDisplayName?: string;
  suspended?: boolean;
} {
  const clean = normalizeCode(rawCode);
  if (!clean) {
    return { valid: false, code: '' };
  }
  const codeRec = findReferralCodeRecord(clean);
  if (!codeRec) {
    return { valid: false, code: clean };
  }

  const token = String(visitorToken || '').trim().slice(0, 64);
  if (token && !codeRec.uniqueVisitorTokens.includes(token)) {
    codeRec.uniqueVisitorTokens = [token, ...codeRec.uniqueVisitorTokens].slice(0, 2000);
    codeRec.clicksCount = Math.max(codeRec.clicksCount + 1, codeRec.uniqueVisitorTokens.length);
  } else if (!token) {
    codeRec.clicksCount += 1;
  }
  codeRec.updatedAt = new Date().toISOString();
  referralCodesStore[codeRec.userId] = codeRec;
  writeJsonFile(REFERRAL_CODES_FILE, referralCodesStore);

  return {
    valid: !codeRec.suspended,
    code: codeRec.code,
    sponsorDisplayName: maskPublicDisplayName(codeRec.userName),
    suspended: codeRec.suspended,
  };
}

export function bindReferralOnRegistration(params: {
  sponsorCode: string;
  refereeUserId: string;
  refereeName?: string;
  refereeEmail?: string;
  refereePhone?: string;
  clientIp?: string;
  fingerprint?: string;
  isNewRegistration?: boolean;
}): {
  bound: boolean;
  reasonCode:
    | 'bound'
    | 'already_bound'
    | 'program_disabled'
    | 'invalid_code'
    | 'self_referral'
    | 'sponsor_suspended'
    | 'account_too_old'
    | 'fraud_blocked';
  message: string;
  referral?: ReferralAttributionRecord;
} {
  const cleanRefereeId = String(params.refereeUserId || '').trim();
  const cleanCode = normalizeCode(params.sponsorCode);
  if (!cleanRefereeId || !cleanCode) {
    return {
      bound: false,
      reasonCode: 'invalid_code',
      message: 'Code de parrainage ou compte membre manquant.',
    };
  }

  // Un compte ne peut être associé qu'à un seul parrain
  const existingForReferee = referralsStore.find(
    (r) => r.refereeUserId === cleanRefereeId
  );
  if (existingForReferee) {
    return {
      bound: false,
      reasonCode: 'already_bound',
      message: 'Ce compte est déjà associé à un parrain.',
      referral: existingForReferee,
    };
  }

  if (!referralConfigStore.enabled) {
    return {
      bound: false,
      reasonCode: 'program_disabled',
      message: 'Le programme de parrainage est actuellement désactivé.',
    };
  }

  const sponsorRec = findReferralCodeRecord(cleanCode);
  if (!sponsorRec) {
    return {
      bound: false,
      reasonCode: 'invalid_code',
      message: 'Code de parrainage introuvable.',
    };
  }

  // Assurer que le filleul existe dans le registre
  const regResult = upsertMemberRegistry({
    userId: cleanRefereeId,
    fullName: params.refereeName,
    email: params.refereeEmail,
    phone: params.refereePhone,
    isRegistration: params.isNewRegistration,
  });

  // Vérifier l'auto-parrainage (ID, email ou téléphone identique)
  const refereeEmailLower = (params.refereeEmail || regResult.record.email || '')
    .trim()
    .toLowerCase();
  const sponsorRegistry = getMemberRegistryRecord(sponsorRec.userId);
  const sponsorEmailLower = (sponsorRec.userEmail || sponsorRegistry?.email || '')
    .trim()
    .toLowerCase();
  const refereePhoneNorm = normalizePhoneDigits(params.refereePhone || regResult.record.phone);
  const sponsorPhoneNorm = normalizePhoneDigits(sponsorRegistry?.phone);

  if (
    sponsorRec.userId === cleanRefereeId ||
    (refereeEmailLower && sponsorEmailLower && refereeEmailLower === sponsorEmailLower) ||
    (refereePhoneNorm.length >= 8 && sponsorPhoneNorm.length >= 8 && refereePhoneNorm === sponsorPhoneNorm)
  ) {
    addAdminNotification({
      type: 'referral_fraud_alert',
      title: 'Tentative d’auto-parrainage bloquée',
      message: `Le compte ${params.refereeName || refereeEmailLower || cleanRefereeId} a tenté d'utiliser son propre code (${sponsorRec.code}).`,
      targetUserId: cleanRefereeId,
      targetUserEmail: refereeEmailLower || undefined,
      referenceId: sponsorRec.code,
      dedupeKey: `fraud:self:${cleanRefereeId}:${sponsorRec.code}`,
    });
    return {
      bound: false,
      reasonCode: 'self_referral',
      message: 'Un membre ne peut pas se parrainer lui-même.',
    };
  }

  if (sponsorRec.suspended || sponsorRegistry?.status === 'suspended') {
    return {
      bound: false,
      reasonCode: 'sponsor_suspended',
      message: 'Ce code de parrainage est temporairement suspendu.',
    };
  }

  // Protection contre rattachement rétroactif sur un ancien compte
  const regAgeMs = Date.now() - Date.parse(regResult.record.registeredAt);
  const existingPaidForReferee = listMemberPaidPaymentsCount(cleanRefereeId);
  if (!params.isNewRegistration && (existingPaidForReferee > 0 || regAgeMs > 24 * 60 * 60 * 1000)) {
    return {
      bound: false,
      reasonCode: 'account_too_old',
      message: 'Le parrainage doit être associé lors de l’inscription d’un nouveau membre.',
    };
  }

  // Vérifier abus de création de comptes depuis la même IP/empreinte dans les dernières 24h
  const nowMs = Date.now();
  const oneDayAgoMs = nowMs - 24 * 60 * 60 * 1000;
  const fraudFlags: string[] = [];
  const cleanIp = String(params.clientIp || '').trim();
  const cleanFp = String(params.fingerprint || '').trim();

  if (cleanIp) {
    const sameIpLast24h = referralsStore.filter(
      (r) => r.clientIp === cleanIp && Date.parse(r.createdAt) >= oneDayAgoMs
    ).length;
    if (sameIpLast24h >= referralConfigStore.maxRegistrationsPerDaySameIp) {
      fraudFlags.push('ip_daily_limit_exceeded');
    }
  }
  if (cleanFp) {
    const sameFpLast24h = referralsStore.filter(
      (r) => r.fingerprint === cleanFp && Date.parse(r.createdAt) >= oneDayAgoMs
    ).length;
    if (sameFpLast24h >= referralConfigStore.maxRegistrationsPerDaySameIp) {
      fraudFlags.push('device_daily_limit_exceeded');
    }
  }

  const isBlocked = fraudFlags.length > 0;
  const nowIso = new Date(nowMs).toISOString();
  const entry: ReferralAttributionRecord = {
    id: `ref-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    sponsorUserId: sponsorRec.userId,
    sponsorCode: sponsorRec.code,
    sponsorName: sponsorRec.userName || sponsorRegistry?.fullName,
    sponsorEmail: sponsorEmailLower || undefined,
    refereeUserId: cleanRefereeId,
    refereeName: params.refereeName?.trim() || regResult.record.fullName,
    refereeEmail: refereeEmailLower || undefined,
    refereePhone: params.refereePhone?.trim() || regResult.record.phone,
    status: isBlocked ? 'blocked_fraud' : 'registered',
    fraudFlags,
    clientIp: cleanIp || undefined,
    fingerprint: cleanFp || undefined,
    createdAt: nowIso,
    sponsorCreditsGranted: 0,
    refereeCreditsGranted: 0,
  };

  referralsStore = [entry, ...referralsStore].slice(0, 5000);
  writeJsonFile(REFERRALS_FILE, referralsStore);

  if (isBlocked) {
    addAdminNotification({
      type: 'referral_fraud_alert',
      title: `Alerte fraude parrainage (${sponsorRec.code})`,
      message: `Inscription suspecte bloquée pour ${entry.refereeName || cleanRefereeId} sous le parrain ${sponsorRec.userName || sponsorRec.code} (motif : ${fraudFlags.join(', ')}).`,
      targetUserId: sponsorRec.userId,
      targetUserName: sponsorRec.userName,
      referenceId: entry.id,
      dedupeKey: `fraud:block:${entry.id}`,
    });
    return {
      bound: false,
      reasonCode: 'fraud_blocked',
      message:
        "Ce parrainage a été bloqué par les contrôles de sécurité anti-abus (limite quotidienne atteinte).",
      referral: entry,
    };
  }

  // Informer le parrain et l'admin qu'un nouveau filleul s'est inscrit (0 crédit à ce stade)
  addServerMemberNotification({
    userId: sponsorRec.userId,
    type: 'referral_joined',
    category: 'parrainage',
    title: `Nouveau filleul inscrit : ${maskPublicDisplayName(entry.refereeName)}`,
    message: `${maskPublicDisplayName(entry.refereeName)} vient de créer un compte avec votre lien de parrainage (${sponsorRec.code}). Votre bonus sera débloqué dès validation administrative de son premier abonnement payant.`,
    dedupeKey: `ref:joined:${entry.id}`,
  });

  addAdminNotification({
    type: 'referral_registered',
    title: `Nouveau parrainage enregistré (${sponsorRec.code})`,
    message: `${entry.refereeName || entry.refereeUserId} a été parrainé par ${sponsorRec.userName || sponsorRec.code}. En attente d'abonnement payant confirmé.`,
    targetUserId: sponsorRec.userId,
    targetUserName: sponsorRec.userName,
    referenceId: entry.id,
    dedupeKey: `admin:ref-reg:${entry.id}`,
  });

  return {
    bound: true,
    reasonCode: 'bound',
    message: 'Parrainage enregistré avec succès.',
    referral: entry,
  };
}

export function markReferralPendingPayment(params: {
  userId: string;
  paymentId: string;
  planId: string;
  planName: string;
}): void {
  const cleanUserId = String(params.userId || '').trim();
  if (!cleanUserId) return;
  const idx = referralsStore.findIndex(
    (r) =>
      r.refereeUserId === cleanUserId &&
      (r.status === 'registered' || r.status === 'pending_payment')
  );
  if (idx === -1) return;
  referralsStore[idx] = {
    ...referralsStore[idx],
    status: 'pending_payment',
    qualifyingPaymentId: params.paymentId,
    qualifyingPlanId: params.planId,
    qualifyingPlanName: params.planName,
  };
  writeJsonFile(REFERRALS_FILE, referralsStore);
}

export function processReferralRewardOnConfirmedPayment(params: {
  paymentId?: string;
  orderNumber: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  planId: string;
  planName: string;
  planPrice: number;
  amountPaid: number;
  adminEmail: string;
}): {
  rewarded: boolean;
  reason: string;
  sponsorCreditsGranted: number;
  refereeCreditsGranted: number;
} {
  const cleanUserId = String(params.userId || '').trim();
  const cleanAdmin = String(params.adminEmail || '').trim().toLowerCase();

  // 1. Programme actif ?
  if (!referralConfigStore.enabled) {
    return {
      rewarded: false,
      reason: 'program_disabled',
      sponsorCreditsGranted: 0,
      refereeCreditsGranted: 0,
    };
  }

  // 2. Chercher l'attribution de parrainage pour ce filleul
  const idx = referralsStore.findIndex((r) => r.refereeUserId === cleanUserId);
  if (idx === -1) {
    return {
      rewarded: false,
      reason: 'no_referral_for_user',
      sponsorCreditsGranted: 0,
      refereeCreditsGranted: 0,
    };
  }

  const referral = referralsStore[idx];

  // 3. Empêcher les doubles récompenses (par filleul et par transaction)
  if (referral.status === 'rewarded') {
    return {
      rewarded: false,
      reason: 'already_rewarded',
      sponsorCreditsGranted: 0,
      refereeCreditsGranted: 0,
    };
  }

  if (referral.status === 'blocked_fraud') {
    return {
      rewarded: false,
      reason: 'blocked_fraud',
      sponsorCreditsGranted: 0,
      refereeCreditsGranted: 0,
    };
  }

  const idempBase = `ref-reward:${referral.id}`;
  const txIdemp = `ref-tx:${params.orderNumber}`;
  if (
    rewardsHistoryStore.some(
      (h) => h.idempotencyKey === `${idempBase}:sponsor` || h.sourceOrderNumber === params.orderNumber
    )
  ) {
    return {
      rewarded: false,
      reason: 'idempotent_already_processed',
      sponsorCreditsGranted: 0,
      refereeCreditsGranted: 0,
    };
  }

  // 4. Vérifier les conditions configurées par l'administration
  if (referralConfigStore.requireAdminConfirmedPayment && cleanAdmin !== 'petitsandrino1@gmail.com') {
    return {
      rewarded: false,
      reason: 'admin_confirmation_required',
      sponsorCreditsGranted: 0,
      refereeCreditsGranted: 0,
    };
  }

  if (referralConfigStore.requirePaidSubscription && (params.planPrice <= 0 || params.amountPaid <= 0)) {
    return {
      rewarded: false,
      reason: 'paid_subscription_required',
      sponsorCreditsGranted: 0,
      refereeCreditsGranted: 0,
    };
  }

  if (params.amountPaid < referralConfigStore.minPaymentAmountFcfa) {
    return {
      rewarded: false,
      reason: 'below_min_amount',
      sponsorCreditsGranted: 0,
      refereeCreditsGranted: 0,
    };
  }

  if (
    referralConfigStore.eligiblePlanIds.length > 0 &&
    !referralConfigStore.eligiblePlanIds.includes(params.planId)
  ) {
    return {
      rewarded: false,
      reason: 'plan_not_eligible',
      sponsorCreditsGranted: 0,
      refereeCreditsGranted: 0,
    };
  }

  const sponsorReg = getMemberRegistryRecord(referral.sponsorUserId);
  const refereeReg = getMemberRegistryRecord(cleanUserId);
  const sponsorCodeRec = referralCodesStore[referral.sponsorUserId];

  if (referralConfigStore.requireValidAccount) {
    if (refereeReg?.status === 'suspended') {
      return {
        rewarded: false,
        reason: 'referee_suspended',
        sponsorCreditsGranted: 0,
        refereeCreditsGranted: 0,
      };
    }
  }

  if (sponsorCodeRec?.suspended || sponsorReg?.status === 'suspended') {
    return {
      rewarded: false,
      reason: 'sponsor_suspended',
      sponsorCreditsGranted: 0,
      refereeCreditsGranted: 0,
    };
  }

  // Plafond mensuel par parrain
  const now = new Date();
  const monthPrefix = now.toISOString().slice(0, 7);
  const sponsorRewardsThisMonth = referralsStore.filter(
    (r) =>
      r.sponsorUserId === referral.sponsorUserId &&
      r.status === 'rewarded' &&
      (r.rewardedAt || '').startsWith(monthPrefix)
  ).length;

  if (sponsorRewardsThisMonth >= referralConfigStore.maxRewardsPerSponsorPerMonth) {
    addAdminNotification({
      type: 'referral_fraud_alert',
      title: `Plafond mensuel parrain atteint (${referral.sponsorCode})`,
      message: `${referral.sponsorName || referral.sponsorCode} a atteint la limite mensuelle de ${referralConfigStore.maxRewardsPerSponsorPerMonth} récompenses de parrainage.`,
      targetUserId: referral.sponsorUserId,
      referenceId: referral.id,
      dedupeKey: `fraud:cap:${referral.sponsorUserId}:${monthPrefix}`,
    });
    return {
      rewarded: false,
      reason: 'sponsor_monthly_cap_reached',
      sponsorCreditsGranted: 0,
      refereeCreditsGranted: 0,
    };
  }

  // 5. Attribution des crédits bonus SÉPARÉS au parrain et au filleul
  const nowIso = now.toISOString();
  const sponsorQty = Math.max(0, Math.trunc(referralConfigStore.sponsorBonusCredits));
  const refereeQty = Math.max(0, Math.trunc(referralConfigStore.refereeBonusCredits));
  const validityDays = referralConfigStore.bonusValidityDays;

  let actualSponsorGranted = 0;
  let actualRefereeGranted = 0;

  if (sponsorQty > 0) {
    const sponsorGrant = grantBonusCredits({
      userId: referral.sponsorUserId,
      userEmail: referral.sponsorEmail || sponsorReg?.email,
      userName: referral.sponsorName || sponsorReg?.fullName,
      amount: sponsorQty,
      source: 'referral_sponsor',
      reason: `Bonus parrainage — Filleul ${maskPublicDisplayName(referral.refereeName)} (${params.planName})`,
      validityDays,
      referralId: referral.id,
      orderNumber: params.orderNumber,
      actorEmail: cleanAdmin,
      idempotencyKey: `${idempBase}:sponsor`,
    });
    if (sponsorGrant.granted && sponsorGrant.bonusGrant) {
      actualSponsorGranted = sponsorQty;
      const hist: RewardHistoryEntry = {
        id: `rew-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'referral_sponsor',
        userId: referral.sponsorUserId,
        userName: referral.sponsorName || sponsorReg?.fullName,
        userEmail: referral.sponsorEmail || sponsorReg?.email,
        targetUserId: cleanUserId,
        targetUserName: referral.refereeName || params.userName,
        sourceReferralId: referral.id,
        sourcePaymentId: params.paymentId,
        sourceOrderNumber: params.orderNumber,
        idempotencyKey: `${idempBase}:sponsor`,
        rewardType: 'bonus_credits',
        creditsGranted: sponsorQty,
        bonusGrantId: sponsorGrant.bonusGrant.id,
        perkExpiresAt: sponsorGrant.bonusGrant.expiresAt,
        status: 'granted',
        reason: `Parrainage validé : +${sponsorQty} crédit(s) bonus suite au paiement confirmé de ${maskPublicDisplayName(referral.refereeName)} (${params.planName})`,
        actorEmail: cleanAdmin,
        createdAt: nowIso,
      };
      rewardsHistoryStore = [hist, ...rewardsHistoryStore].slice(0, 5000);
    }
  }

  if (refereeQty > 0) {
    const refereeGrant = grantBonusCredits({
      userId: cleanUserId,
      userEmail: params.userEmail || referral.refereeEmail,
      userName: params.userName || referral.refereeName,
      amount: refereeQty,
      source: 'referral_referee',
      reason: `Bonus de bienvenue filleul — Code ${referral.sponsorCode} (${params.planName})`,
      validityDays,
      referralId: referral.id,
      orderNumber: params.orderNumber,
      actorEmail: cleanAdmin,
      idempotencyKey: `${idempBase}:referee`,
    });
    if (refereeGrant.granted && refereeGrant.bonusGrant) {
      actualRefereeGranted = refereeQty;
      const histRef: RewardHistoryEntry = {
        id: `rew-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'referral_referee',
        userId: cleanUserId,
        userName: params.userName || referral.refereeName,
        userEmail: params.userEmail || referral.refereeEmail,
        targetUserId: referral.sponsorUserId,
        targetUserName: referral.sponsorName,
        sourceReferralId: referral.id,
        sourcePaymentId: params.paymentId,
        sourceOrderNumber: params.orderNumber,
        idempotencyKey: `${txIdemp}:referee`,
        rewardType: 'bonus_credits',
        creditsGranted: refereeQty,
        bonusGrantId: refereeGrant.bonusGrant.id,
        perkExpiresAt: refereeGrant.bonusGrant.expiresAt,
        status: 'granted',
        reason: `Bonus filleul activé (+${refereeQty} crédit(s) bonus) grâce au parrainage ${referral.sponsorCode}`,
        actorEmail: cleanAdmin,
        createdAt: nowIso,
      };
      rewardsHistoryStore = [histRef, ...rewardsHistoryStore].slice(0, 5000);
    }
  }

  referralsStore[idx] = {
    ...referral,
    status: 'rewarded',
    qualifiedAt: nowIso,
    rewardedAt: nowIso,
    qualifyingPaymentId: params.paymentId || referral.qualifyingPaymentId,
    qualifyingOrderNumber: params.orderNumber,
    qualifyingPlanId: params.planId,
    qualifyingPlanName: params.planName,
    sponsorCreditsGranted: actualSponsorGranted,
    refereeCreditsGranted: actualRefereeGranted,
  };

  writeJsonFile(REFERRALS_FILE, referralsStore);
  writeJsonFile(REWARDS_HISTORY_FILE, rewardsHistoryStore);

  // 6. Notifications membres & administrateur
  if (actualSponsorGranted > 0) {
    addServerMemberNotification({
      userId: referral.sponsorUserId,
      type: 'referral_reward_earned',
      category: 'parrainage',
      title: `Récompense parrainage : +${actualSponsorGranted} crédit(s) bonus`,
      message: `Le paiement de votre filleul ${maskPublicDisplayName(referral.refereeName)} (${params.planName}) a été confirmé. Vous avez reçu +${actualSponsorGranted} crédit(s) bonus.`,
      dedupeKey: `member:ref-reward:${referral.id}`,
    });
    addServerMemberNotification({
      userId: referral.sponsorUserId,
      type: 'bonus_credits_added',
      category: 'credits',
      title: `+${actualSponsorGranted} crédit(s) bonus ajoutés`,
      message: `Votre solde de crédits bonus vient d'être crédité de +${actualSponsorGranted} crédit(s) grâce au programme de parrainage.`,
      dedupeKey: `member:bonus-ref:${referral.id}`,
    });
  }

  if (actualRefereeGranted > 0) {
    addServerMemberNotification({
      userId: cleanUserId,
      type: 'bonus_credits_added',
      category: 'parrainage',
      title: `Bonus filleul reçu : +${actualRefereeGranted} crédit(s) bonus`,
      message: `Votre abonnement parrainé (${referral.sponsorCode}) est confirmé ! +${actualRefereeGranted} crédit(s) bonus offerts s'ajoutent à vos crédits achetés.`,
      dedupeKey: `member:referee-bonus:${referral.id}`,
    });
  }

  addAdminNotification({
    type: 'referral_reward_granted',
    title: `Récompense parrainage attribuée (${referral.sponsorCode})`,
    message: `Parrain ${referral.sponsorName || referral.sponsorCode} (+${actualSponsorGranted} bonus) · Filleul ${referral.refereeName || cleanUserId} (+${actualRefereeGranted} bonus) · Commande ${params.orderNumber}.`,
    targetUserId: referral.sponsorUserId,
    targetUserName: referral.sponsorName,
    referenceId: referral.id,
    dedupeKey: `admin:ref-reward:${referral.id}`,
  });

  // Réévaluer la fidélité du parrain et du filleul
  evaluateMemberLoyaltyProgress({
    userId: referral.sponsorUserId,
    userEmail: referral.sponsorEmail,
    userName: referral.sponsorName,
    reason: 'parrainage_confirme',
  });
  evaluateMemberLoyaltyProgress({
    userId: cleanUserId,
    userEmail: params.userEmail,
    userName: params.userName,
    reason: 'paiement_confirme',
  });

  return {
    rewarded: true,
    reason: 'rewarded',
    sponsorCreditsGranted: actualSponsorGranted,
    refereeCreditsGranted: actualRefereeGranted,
  };
}

function listMemberPaidPaymentsCount(userId: string): number {
  const clean = String(userId || '').trim();
  if (!clean) return 0;
  try {
    const overview = listAllDocsPaymentsAdmin();
    return overview.items.filter(
      (p) => p.userId === clean && p.status === 'validated' && (p.amountExpected || 0) > 0
    ).length;
  } catch {
    return 0;
  }
}

export function getMemberLoyaltyMetrics(userId: string): MemberLoyaltyMetricsSnapshot {
  const cleanId = String(userId || '').trim();
  const reg = getMemberRegistryRecord(cleanId);
  const subsOverview = getAdminSubscriptionsOverview();
  const account = subsOverview.accounts.find((a) => a.userId === cleanId);

  const joinedAtIso = reg?.registeredAt || account?.activatedAt || new Date().toISOString();
  const joinedMs = Date.parse(joinedAtIso);
  const tenureMonths = Number.isNaN(joinedMs)
    ? 0
    : Math.max(0, Math.floor((Date.now() - joinedMs) / (30.4375 * 24 * 60 * 60 * 1000)));

  const validatedDocsPayments = listMemberPaidPaymentsCount(cleanId);
  const adminRenewTxCount = subsOverview.transactions.filter(
    (t) => t.userId === cleanId && (t.type === 'admin_renew' || t.type === 'purchase_activation')
  ).length;
  const paidOrdersFromServer = dataProviders.getPaidOrdersCount
    ? dataProviders.getPaidOrdersCount(cleanId)
    : 0;
  const paidOrdersCount = Math.max(validatedDocsPayments, paidOrdersFromServer, adminRenewTxCount);

  const confirmedRenewalsCount = Math.max(validatedDocsPayments, adminRenewTxCount);
  const docsCreatedCount = dataProviders.getDocCount ? dataProviders.getDocCount(cleanId) : 0;
  const confirmedReferralsCount = referralsStore.filter(
    (r) => r.sponsorUserId === cleanId && r.status === 'rewarded'
  ).length;

  const existingState = loyaltyStatesStore[cleanId];
  const communityActionsCount = existingState?.communityActionsCount || 0;

  const cfg = loyaltyConfigStore;
  const loyaltyPoints =
    confirmedReferralsCount * cfg.pointsPerConfirmedReferral +
    confirmedRenewalsCount * cfg.pointsPerRenewal +
    docsCreatedCount * cfg.pointsPerDocCreated +
    paidOrdersCount * cfg.pointsPerOrderPaid +
    communityActionsCount * cfg.pointsPerCommunityAction;

  return {
    tenureMonths,
    confirmedRenewalsCount,
    docsCreatedCount,
    paidOrdersCount,
    confirmedReferralsCount,
    communityActionsCount,
    loyaltyPoints,
  };
}

function getOrCreateLoyaltyState(userId: string): MemberLoyaltyState {
  const cleanId = String(userId || '').trim();
  const existing = loyaltyStatesStore[cleanId];
  const tiersSorted = [...loyaltyConfigStore.tiers].sort((a, b) => a.minPoints - b.minPoints);
  const defaultTier = tiersSorted[0] || { id: 'tier-bronze', name: 'Bronze', minPoints: 0 };

  if (existing) {
    // Nettoyer avantages expirés
    const nowMs = Date.now();
    existing.activeDiscounts = (existing.activeDiscounts || []).filter(
      (d) => !d.expiresAt || Date.parse(d.expiresAt) > nowMs
    );
    existing.activePerks = (existing.activePerks || []).filter(
      (p) => !p.expiresAt || Date.parse(p.expiresAt) > nowMs
    );
    return existing;
  }

  const state: MemberLoyaltyState = {
    userId: cleanId,
    points: 0,
    currentTierId: defaultTier.id,
    currentTierName: defaultTier.name,
    achievedRuleIds: [],
    communityActionsCount: 0,
    activeDiscounts: [],
    activePerks: [],
    updatedAt: new Date().toISOString(),
  };
  loyaltyStatesStore[cleanId] = state;
  writeJsonFile(LOYALTY_STATE_FILE, loyaltyStatesStore);
  return state;
}

function getMetricValueForRule(
  trigger: LoyaltyRuleConfig['triggerType'],
  metrics: MemberLoyaltyMetricsSnapshot
): number {
  switch (trigger) {
    case 'tenure_months':
      return metrics.tenureMonths;
    case 'regular_renewals':
      return metrics.confirmedRenewalsCount;
    case 'active_member':
      return metrics.docsCreatedCount;
    case 'regular_service_usage':
      return metrics.docsCreatedCount + metrics.paidOrdersCount;
    case 'community_participation':
      return metrics.communityActionsCount;
    default:
      return 0;
  }
}

export function evaluateMemberLoyaltyProgress(params: {
  userId: string;
  userEmail?: string;
  userName?: string;
  reason?: string;
}): {
  state: MemberLoyaltyState;
  metrics: MemberLoyaltyMetricsSnapshot;
  newlyGrantedRules: string[];
  tierUpgraded: boolean;
} {
  const cleanId = String(params.userId || '').trim();
  const state = getOrCreateLoyaltyState(cleanId);
  const metrics = getMemberLoyaltyMetrics(cleanId);
  const reg = getMemberRegistryRecord(cleanId);
  const now = new Date();
  const nowIso = now.toISOString();

  state.points = metrics.loyaltyPoints;

  if (!loyaltyConfigStore.enabled || reg?.status === 'suspended') {
    state.updatedAt = nowIso;
    loyaltyStatesStore[cleanId] = state;
    writeJsonFile(LOYALTY_STATE_FILE, loyaltyStatesStore);
    return { state, metrics, newlyGrantedRules: [], tierUpgraded: false };
  }

  // 1. Évaluation du niveau de fidélité
  const tiersAsc = [...loyaltyConfigStore.tiers].sort((a, b) => a.minPoints - b.minPoints);
  const prevTierIndex = Math.max(
    0,
    tiersAsc.findIndex((t) => t.id === state.currentTierId)
  );
  let targetTier = tiersAsc[0];
  for (const tier of tiersAsc) {
    if (metrics.loyaltyPoints >= tier.minPoints) {
      targetTier = tier;
    }
  }
  const targetTierIndex = Math.max(
    0,
    tiersAsc.findIndex((t) => t.id === targetTier?.id)
  );
  let tierUpgraded = false;
  if (targetTier && targetTier.id !== state.currentTierId) {
    state.currentTierId = targetTier.id;
    state.currentTierName = targetTier.name;
    if (targetTierIndex > prevTierIndex) {
      tierUpgraded = true;
      if (targetTier.discountPercent && targetTier.discountPercent > 0) {
        const discountId = `tier-disc-${targetTier.id}-${cleanId}`;
        if (!state.activeDiscounts.some((d) => d.id === discountId)) {
          state.activeDiscounts.push({
            id: discountId,
            label: `Réduction niveau ${targetTier.name} (-${targetTier.discountPercent}%)`,
            discountPercent: targetTier.discountPercent,
            eligiblePlanIds: [],
            expiresAt: new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000).toISOString(),
            grantedAt: nowIso,
            isUsed: false,
          });
        }
      }

      addServerMemberNotification({
        userId: cleanId,
        type: 'loyalty_tier_upgraded',
        category: 'fidelite',
        title: `Nouveau niveau fidélité : ${targetTier.name}`,
        message: `Félicitations ! Vous venez d'atteindre le niveau ${targetTier.name} (${metrics.loyaltyPoints} pts) avec vos nouveaux avantages SANDRINO DOCS.`,
        dedupeKey: `loyalty:tier:${cleanId}:${targetTier.id}`,
      });
      addAdminNotification({
        type: 'loyalty_reward_granted',
        title: `Niveau fidélité atteint : ${targetTier.name}`,
        message: `${params.userName || reg?.fullName || cleanId} a atteint le niveau ${targetTier.name} (${metrics.loyaltyPoints} pts).`,
        targetUserId: cleanId,
        targetUserName: params.userName || reg?.fullName,
        targetUserEmail: params.userEmail || reg?.email,
        referenceId: targetTier.id,
        dedupeKey: `admin:tier:${cleanId}:${targetTier.id}`,
      });
    }
  }

  // 2. Évaluation des règles d'objectifs fidélité
  const newlyGrantedRules: string[] = [];
  for (const rule of loyaltyConfigStore.rules) {
    if (!rule.isActive) continue;
    if (state.achievedRuleIds.includes(rule.id)) continue;

    const currentMetric = getMetricValueForRule(rule.triggerType, metrics);
    if (currentMetric < rule.thresholdValue) continue;

    const idempotencyKey = `loyalty-rule:${cleanId}:${rule.id}`;
    if (rewardsHistoryStore.some((h) => h.idempotencyKey === idempotencyKey)) {
      state.achievedRuleIds.push(rule.id);
      continue;
    }

    let bonusGrantId: string | undefined;
    let grantedCredits = 0;
    const creditsToGive = Math.max(0, Math.trunc(Number(rule.rewardCredits) || 0));

    if (creditsToGive > 0) {
      const bonusRes = grantBonusCredits({
        userId: cleanId,
        userEmail: params.userEmail || reg?.email,
        userName: params.userName || reg?.fullName,
        amount: creditsToGive,
        source: 'loyalty',
        reason: `Objectif fidélité atteint : ${rule.title}`,
        validityDays: rule.bonusValidityDays ?? 60,
        actorEmail: 'system',
        idempotencyKey,
      });
      if (bonusRes.granted && bonusRes.bonusGrant) {
        bonusGrantId = bonusRes.bonusGrant.id;
        grantedCredits = creditsToGive;
      }
    }

    let perkExpiresAt: string | null = null;
    if (rule.perkDurationDays && rule.perkDurationDays > 0) {
      perkExpiresAt = new Date(now.getTime() + rule.perkDurationDays * 24 * 60 * 60 * 1000).toISOString();
    }

    if (rule.rewardType === 'subscription_discount' && (rule.discountPercent || 0) > 0) {
      const disc: MemberLoyaltyDiscount = {
        id: `ldisc-${rule.id}-${Date.now()}`,
        label: `${rule.title} (-${rule.discountPercent}%)`,
        discountPercent: rule.discountPercent || 0,
        eligiblePlanIds: rule.eligibleDiscountPlanIds || [],
        expiresAt: perkExpiresAt,
        grantedAt: nowIso,
        isUsed: false,
      };
      state.activeDiscounts.push(disc);
    }

    if (
      (rule.rewardType === 'temporary_perk' || rule.rewardType === 'feature_access') &&
      rule.perkLabel
    ) {
      const perk: MemberLoyaltyPerk = {
        id: `lperk-${rule.id}-${Date.now()}`,
        label: rule.perkLabel,
        rewardType: rule.rewardType,
        featureKey: rule.featureKey,
        expiresAt: perkExpiresAt,
        grantedAt: nowIso,
      };
      state.activePerks.push(perk);
    }

    const hist: RewardHistoryEntry = {
      id: `rew-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      kind: 'loyalty_rule',
      userId: cleanId,
      userName: params.userName || reg?.fullName,
      userEmail: params.userEmail || reg?.email,
      sourceRuleId: rule.id,
      idempotencyKey,
      rewardType: rule.rewardType,
      creditsGranted: grantedCredits,
      bonusGrantId,
      discountPercent: rule.discountPercent,
      perkLabel: rule.perkLabel,
      perkExpiresAt,
      status: 'granted',
      reason: `Fidélité — ${rule.title}`,
      actorEmail: 'system',
      createdAt: nowIso,
    };
    rewardsHistoryStore = [hist, ...rewardsHistoryStore].slice(0, 5000);
    state.achievedRuleIds.push(rule.id);
    newlyGrantedRules.push(rule.id);

    addServerMemberNotification({
      userId: cleanId,
      type: 'loyalty_goal_reached',
      category: 'fidelite',
      title: `Objectif fidélité débloqué : ${rule.title}`,
      message: `${rule.description}${grantedCredits > 0 ? ` (+${grantedCredits} crédit(s) bonus)` : ''}${rule.discountPercent ? ` · Réduction -${rule.discountPercent}% disponible` : ''}.`,
      dedupeKey: `member:loyalty-goal:${cleanId}:${rule.id}`,
    });

    if (grantedCredits > 0) {
      addServerMemberNotification({
        userId: cleanId,
        type: 'bonus_credits_added',
        category: 'credits',
        title: `+${grantedCredits} crédit(s) bonus fidélité`,
        message: `Vous avez reçu +${grantedCredits} crédit(s) bonus pour avoir atteint l'objectif « ${rule.title} ».`,
        dedupeKey: `member:loyalty-bonus:${cleanId}:${rule.id}`,
      });
    }

    addAdminNotification({
      type: 'loyalty_reward_granted',
      title: `Récompense fidélité attribuée : ${rule.title}`,
      message: `${params.userName || reg?.fullName || cleanId} a débloqué « ${rule.title} » (${grantedCredits} crédit(s) bonus).`,
      targetUserId: cleanId,
      targetUserName: params.userName || reg?.fullName,
      targetUserEmail: params.userEmail || reg?.email,
      referenceId: rule.id,
      dedupeKey: `admin:loyalty:${cleanId}:${rule.id}`,
    });
  }

  state.updatedAt = nowIso;
  loyaltyStatesStore[cleanId] = state;
  writeJsonFile(LOYALTY_STATE_FILE, loyaltyStatesStore);
  writeJsonFile(REWARDS_HISTORY_FILE, rewardsHistoryStore);

  return { state, metrics, newlyGrantedRules, tierUpgraded };
}

export function recordCommunityParticipationAction(params: {
  userId: string;
  userEmail?: string;
  userName?: string;
  actionType: string;
}): {
  recorded: boolean;
  message: string;
  state: MemberLoyaltyState;
  metrics: MemberLoyaltyMetricsSnapshot;
} {
  const cleanId = String(params.userId || '').trim();
  const state = getOrCreateLoyaltyState(cleanId);
  const nowMs = Date.now();
  const lastMs = state.lastCommunityActionAt ? Date.parse(state.lastCommunityActionAt) : 0;

  // Anti-abus : maximum 1 action communautaire comptabilisée toutes les 6 heures
  if (lastMs && nowMs - lastMs < 6 * 60 * 60 * 1000) {
    const evaluated = evaluateMemberLoyaltyProgress({
      userId: cleanId,
      userEmail: params.userEmail,
      userName: params.userName,
    });
    return {
      recorded: false,
      message: 'Votre participation récente a déjà été enregistrée.',
      state: evaluated.state,
      metrics: evaluated.metrics,
    };
  }

  state.communityActionsCount = (state.communityActionsCount || 0) + 1;
  state.lastCommunityActionAt = new Date(nowMs).toISOString();
  state.updatedAt = state.lastCommunityActionAt;
  loyaltyStatesStore[cleanId] = state;
  writeJsonFile(LOYALTY_STATE_FILE, loyaltyStatesStore);

  const evaluated = evaluateMemberLoyaltyProgress({
    userId: cleanId,
    userEmail: params.userEmail,
    userName: params.userName,
    reason: `community:${params.actionType}`,
  });

  return {
    recorded: true,
    message: 'Participation communautaire enregistrée.',
    state: evaluated.state,
    metrics: evaluated.metrics,
  };
}

export function getBestApplicableLoyaltyDiscount(
  userId: string,
  planId?: string
): MemberLoyaltyDiscount | null {
  if (!loyaltyConfigStore.enabled) return null;
  const cleanId = String(userId || '').trim();
  if (!cleanId) return null;
  const state = getOrCreateLoyaltyState(cleanId);
  const nowMs = Date.now();
  const valid = (state.activeDiscounts || []).filter((d) => {
    if (d.isUsed) return false;
    if (d.expiresAt && Date.parse(d.expiresAt) <= nowMs) return false;
    if (planId && d.eligiblePlanIds.length > 0 && !d.eligiblePlanIds.includes(planId)) {
      return false;
    }
    return d.discountPercent > 0;
  });
  if (valid.length === 0) return null;
  return [...valid].sort((a, b) => b.discountPercent - a.discountPercent)[0];
}

export function markLoyaltyDiscountUsed(
  userId: string,
  discountId: string,
  orderNumber: string
): void {
  const cleanId = String(userId || '').trim();
  const state = loyaltyStatesStore[cleanId];
  if (!state) return;
  let changed = false;
  state.activeDiscounts = (state.activeDiscounts || []).map((d) => {
    if (d.id === discountId && !d.isUsed) {
      changed = true;
      return { ...d, isUsed: true, usedOrderNumber: orderNumber };
    }
    return d;
  });
  if (changed) {
    state.updatedAt = new Date().toISOString();
    loyaltyStatesStore[cleanId] = state;
    writeJsonFile(LOYALTY_STATE_FILE, loyaltyStatesStore);
  }
}

export function getReferralLeaderboard(limit = 15): LeaderboardSponsorEntry[] {
  const tiersAsc = [...loyaltyConfigStore.tiers].sort((a, b) => a.minPoints - b.minPoints);
  const sponsorIds = Array.from(
    new Set([
      ...Object.keys(referralCodesStore),
      ...referralsStore.map((r) => r.sponsorUserId),
    ])
  );

  const entries = sponsorIds
    .map((uid) => {
      const codeRec = referralCodesStore[uid];
      const reg = getMemberRegistryRecord(uid);
      if (codeRec?.suspended || reg?.status === 'suspended') return null;

      const confirmedReferralsCount = referralsStore.filter(
        (r) => r.sponsorUserId === uid && r.status === 'rewarded'
      ).length;
      if (confirmedReferralsCount <= 0) return null;

      const totalBonusCreditsEarned = referralsStore
        .filter((r) => r.sponsorUserId === uid && r.status === 'rewarded')
        .reduce((sum, r) => sum + (Number(r.sponsorCreditsGranted) || 0), 0);

      const state = loyaltyStatesStore[uid];
      const tier =
        tiersAsc.find((t) => t.id === state?.currentTierId) || tiersAsc[0];

      return {
        rank: 0,
        displayName: maskPublicDisplayName(codeRec?.userName || reg?.fullName),
        tierName: tier?.name || state?.currentTierName || 'Bronze',
        tierAccentColor: tier?.accentColor || '#0B1730',
        confirmedReferralsCount,
        totalBonusCreditsEarned,
      };
    })
    .filter((x): x is LeaderboardSponsorEntry => Boolean(x))
    .sort((a, b) => {
      if (b.confirmedReferralsCount !== a.confirmedReferralsCount) {
        return b.confirmedReferralsCount - a.confirmedReferralsCount;
      }
      return b.totalBonusCreditsEarned - a.totalBonusCreditsEarned;
    })
    .slice(0, limit)
    .map((entry, idx) => ({
      ...entry,
      rank: idx + 1,
    }));

  return entries;
}

export function getPublicReferralProgramPayload(
  rawRefCode?: string
): PublicReferralProgramPayload {
  const plans = getPlans(false)
    .filter((p) => p.price > 0)
    .map((p) => ({ id: p.id, name: p.name, price: p.price }));

  let sponsorPreview: PublicReferralProgramPayload['sponsorPreview'];
  if (rawRefCode && rawRefCode.trim()) {
    const clean = normalizeCode(rawRefCode);
    const codeRec = findReferralCodeRecord(clean);
    if (codeRec) {
      sponsorPreview = {
        valid: !codeRec.suspended && referralConfigStore.enabled,
        code: codeRec.code,
        sponsorDisplayName: maskPublicDisplayName(codeRec.userName),
        suspended: codeRec.suspended,
      };
    } else {
      sponsorPreview = {
        valid: false,
        code: clean,
      };
    }
  }

  return {
    referralConfig: getReferralProgramConfig(),
    loyaltyConfig: getLoyaltyProgramConfig(),
    plans,
    leaderboard: referralConfigStore.leaderboardPublic ? getReferralLeaderboard(10) : [],
    sponsorPreview,
  };
}

export function getMemberReferralDashboard(
  userId: string,
  userEmail?: string,
  userName?: string
): MemberReferralDashboardPayload {
  const cleanId = String(userId || '').trim();
  const codeRecord = ensureMemberReferralCode(cleanId, userName, userEmail);
  const evaluated = evaluateMemberLoyaltyProgress({
    userId: cleanId,
    userEmail,
    userName,
  });
  const creditsBreakdown = getMemberCreditsBreakdown(cleanId);

  const myReferrals = referralsStore
    .filter((r) => r.sponsorUserId === cleanId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const paidConfirmed = myReferrals.filter((r) => r.status === 'rewarded');
  const pendingPayment = myReferrals.filter(
    (r) => r.status === 'registered' || r.status === 'pending_payment' || r.status === 'qualified_paid'
  );
  const fraudBlocked = myReferrals.filter((r) => r.status === 'blocked_fraud');

  const rewardsEarnedCredits = rewardsHistoryStore
    .filter(
      (h) =>
        h.userId === cleanId &&
        h.status === 'granted' &&
        (h.kind === 'referral_sponsor' || h.kind === 'referral_referee')
    )
    .reduce((sum, h) => sum + (Number(h.creditsGranted) || 0), 0);

  const myRewardsHistory = rewardsHistoryStore
    .filter((h) => h.userId === cleanId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 100);

  const tiersAsc = [...loyaltyConfigStore.tiers].sort((a, b) => a.minPoints - b.minPoints);
  const currentIdx = tiersAsc.findIndex((t) => t.id === evaluated.state.currentTierId);
  const nextTier =
    currentIdx >= 0 && currentIdx + 1 < tiersAsc.length ? tiersAsc[currentIdx + 1] : null;

  return {
    programEnabled: referralConfigStore.enabled,
    loyaltyEnabled: loyaltyConfigStore.enabled,
    leaderboardPublic: referralConfigStore.leaderboardPublic,
    config: getReferralProgramConfig(),
    loyaltyConfig: getLoyaltyProgramConfig(),
    codeRecord: {
      code: codeRecord.code,
      referralPath: `/register?ref=${encodeURIComponent(codeRecord.code)}`,
      clicksCount: codeRecord.clicksCount,
      suspended: codeRecord.suspended,
      suspendedReason: codeRecord.suspendedReason,
    },
    stats: {
      invitedClicks: codeRecord.clicksCount,
      registeredCount: myReferrals.length,
      pendingPaymentCount: pendingPayment.length,
      paidConfirmedCount: paidConfirmed.length,
      rewardsEarnedCredits,
      pendingRewardsEstimateCredits:
        referralConfigStore.enabled && !codeRecord.suspended
          ? pendingPayment.length * referralConfigStore.sponsorBonusCredits
          : 0,
      fraudBlockedCount: fraudBlocked.length,
    },
    creditsBreakdown,
    referrals: myReferrals.map((r) => ({
      id: r.id,
      refereeName: maskPublicDisplayName(r.refereeName),
      status: r.status,
      planName: r.qualifyingPlanName,
      sponsorCreditsGranted: r.sponsorCreditsGranted,
      createdAt: r.createdAt,
      rewardedAt: r.rewardedAt,
    })),
    rewardsHistory: myRewardsHistory,
    loyaltyState: evaluated.state,
    loyaltyMetrics: evaluated.metrics,
    nextTier,
    bestActiveDiscount: getBestApplicableLoyaltyDiscount(cleanId),
    leaderboard: referralConfigStore.leaderboardPublic ? getReferralLeaderboard(10) : [],
  };
}

export function getAdminReferralLoyaltyOverview(): AdminReferralLoyaltyOverview {
  const members = listMembersRegistry();
  const memberIds = new Set<string>([
    ...members.map((m) => m.userId),
    ...Object.keys(referralCodesStore),
    ...referralsStore.map((r) => r.sponsorUserId),
  ]);

  const sponsors = Array.from(memberIds)
    .map((uid) => {
      const reg = getMemberRegistryRecord(uid);
      if (reg?.role === 'admin' && !referralCodesStore[uid]) return null;
      const codeRec = ensureMemberReferralCode(uid, reg?.fullName, reg?.email);
      const myRefs = referralsStore
        .filter((r) => r.sponsorUserId === uid)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const state = getOrCreateLoyaltyState(uid);
      const metrics = getMemberLoyaltyMetrics(uid);
      const paidRefs = myRefs.filter((r) => r.status === 'rewarded');
      const pendingRefs = myRefs.filter(
        (r) => r.status === 'registered' || r.status === 'pending_payment' || r.status === 'qualified_paid'
      );
      const blockedRefs = myRefs.filter((r) => r.status === 'blocked_fraud');

      const bonusCreditsEarned = rewardsHistoryStore
        .filter((h) => h.userId === uid && h.status === 'granted')
        .reduce((s, h) => s + (Number(h.creditsGranted) || 0), 0);

      return {
        userId: uid,
        userName: reg?.fullName || codeRec.userName || 'Membre',
        userEmail: reg?.email || codeRec.userEmail || '',
        code: codeRec.code,
        clicksCount: codeRec.clicksCount,
        registeredCount: myRefs.length,
        paidCount: paidRefs.length,
        pendingCount: pendingRefs.length,
        blockedCount: blockedRefs.length,
        bonusCreditsEarned,
        loyaltyPoints: metrics.loyaltyPoints,
        loyaltyTierName: state.currentTierName,
        suspended: codeRec.suspended || reg?.status === 'suspended',
        suspendedReason: codeRec.suspendedReason,
        referrals: myRefs,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => {
      if (b.paidCount !== a.paidCount) return b.paidCount - a.paidCount;
      if (b.registeredCount !== a.registeredCount) return b.registeredCount - a.registeredCount;
      return b.loyaltyPoints - a.loyaltyPoints;
    });

  const fraudAlerts = referralsStore
    .filter((r) => r.status === 'blocked_fraud' || (r.fraudFlags && r.fraudFlags.length > 0))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    referralConfig: getReferralProgramConfig(),
    loyaltyConfig: getLoyaltyProgramConfig(),
    stats: {
      totalSponsors: sponsors.filter((s) => s.registeredCount > 0 || s.clicksCount > 0).length,
      activeCodesCount: sponsors.filter((s) => !s.suspended).length,
      suspendedSponsorsCount: sponsors.filter((s) => s.suspended).length,
      totalReferralsRegistered: referralsStore.length,
      totalReferralsPaid: referralsStore.filter((r) => r.status === 'rewarded').length,
      totalPendingReferrals: referralsStore.filter(
        (r) => r.status === 'registered' || r.status === 'pending_payment'
      ).length,
      totalBlockedFraud: referralsStore.filter((r) => r.status === 'blocked_fraud').length,
      totalBonusCreditsGranted: rewardsHistoryStore
        .filter((h) => h.status === 'granted')
        .reduce((s, h) => s + (Number(h.creditsGranted) || 0), 0),
      totalLoyaltyRewardsGranted: rewardsHistoryStore.filter(
        (h) => h.kind === 'loyalty_rule' || h.kind === 'loyalty_tier'
      ).length,
    },
    sponsors,
    rewardsHistory: [...rewardsHistoryStore].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    fraudAlerts,
    leaderboard: getReferralLeaderboard(20),
  };
}

export function suspendSponsorByAdmin(params: {
  adminEmail: string;
  sponsorUserId: string;
  suspended: boolean;
  reason: string;
}): ReferralCodeRecord {
  const cleanAdmin = String(params.adminEmail || '').trim().toLowerCase();
  if (cleanAdmin !== 'petitsandrino1@gmail.com') {
    throw new Error('Accès administrateur requis.');
  }
  const cleanReason = String(params.reason || '').trim();
  if (cleanReason.length < 3) {
    throw new Error('Une justification est obligatoire pour suspendre ou réactiver un parrain.');
  }

  const reg = getMemberRegistryRecord(params.sponsorUserId);
  const codeRec = ensureMemberReferralCode(params.sponsorUserId, reg?.fullName, reg?.email);
  codeRec.suspended = Boolean(params.suspended);
  codeRec.suspendedReason = params.suspended ? cleanReason : undefined;
  codeRec.updatedAt = new Date().toISOString();
  referralCodesStore[params.sponsorUserId] = codeRec;
  writeJsonFile(REFERRAL_CODES_FILE, referralCodesStore);

  if (reg) {
    upsertMemberRegistry({
      userId: params.sponsorUserId,
      status: params.suspended ? 'suspended' : 'active',
    });
  }

  addAdminNotification({
    type: 'referral_fraud_alert',
    title: params.suspended
      ? `Parrain suspendu (${codeRec.code})`
      : `Parrain réactivé (${codeRec.code})`,
    message: `${codeRec.userName || params.sponsorUserId} — Motif : ${cleanReason}`,
    targetUserId: params.sponsorUserId,
    referenceId: codeRec.code,
  });

  return codeRec;
}

export function applyManualRewardCorrectionByAdmin(params: {
  adminEmail: string;
  userId: string;
  creditsDelta: number;
  validityDays?: number | null;
  perkLabel?: string;
  discountPercent?: number;
  reason: string;
}): {
  rewardEntry: RewardHistoryEntry;
  creditsBreakdown: ReturnType<typeof getMemberCreditsBreakdown>;
} {
  const cleanAdmin = String(params.adminEmail || '').trim().toLowerCase();
  if (cleanAdmin !== 'petitsandrino1@gmail.com') {
    throw new Error('Accès administrateur requis.');
  }
  const cleanReason = String(params.reason || '').trim();
  if (cleanReason.length < 3) {
    throw new Error('Une justification explicite est obligatoire pour toute correction manuelle.');
  }

  const cleanUserId = String(params.userId || '').trim();
  const reg = getMemberRegistryRecord(cleanUserId);
  const deltaInt = Math.trunc(Number(params.creditsDelta) || 0);
  const discountPct = Math.min(80, Math.max(0, Math.trunc(Number(params.discountPercent) || 0)));
  const cleanPerk = String(params.perkLabel || '').trim();

  if (deltaInt === 0 && discountPct === 0 && !cleanPerk) {
    throw new Error('Indiquez au moins un ajustement de crédits, une réduction ou un avantage.');
  }

  if (deltaInt !== 0) {
    adjustBonusCreditsByAdmin({
      adminEmail: cleanAdmin,
      userId: cleanUserId,
      userEmail: reg?.email,
      userName: reg?.fullName,
      delta: deltaInt,
      validityDays: params.validityDays ?? referralConfigStore.bonusValidityDays,
      reason: cleanReason,
    });
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const state = getOrCreateLoyaltyState(cleanUserId);
  const expiresAt =
    params.validityDays && params.validityDays > 0
      ? new Date(now.getTime() + params.validityDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

  if (discountPct > 0) {
    state.activeDiscounts.push({
      id: `adisc-${Date.now()}`,
      label: `Réduction accordée (-${discountPct}%)`,
      discountPercent: discountPct,
      eligiblePlanIds: [],
      expiresAt,
      grantedAt: nowIso,
      isUsed: false,
    });
  }
  if (cleanPerk) {
    state.activePerks.push({
      id: `aperk-${Date.now()}`,
      label: cleanPerk,
      rewardType: 'temporary_perk',
      expiresAt,
      grantedAt: nowIso,
    });
  }
  state.updatedAt = nowIso;
  loyaltyStatesStore[cleanUserId] = state;
  writeJsonFile(LOYALTY_STATE_FILE, loyaltyStatesStore);

  const rewardEntry: RewardHistoryEntry = {
    id: `rew-manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'admin_manual_correction',
    userId: cleanUserId,
    userName: reg?.fullName,
    userEmail: reg?.email,
    idempotencyKey: `manual:${cleanUserId}:${Date.now()}`,
    rewardType:
      discountPct > 0
        ? 'subscription_discount'
        : cleanPerk
        ? 'temporary_perk'
        : 'bonus_credits',
    creditsGranted: deltaInt,
    discountPercent: discountPct > 0 ? discountPct : undefined,
    perkLabel: cleanPerk || undefined,
    perkExpiresAt: expiresAt,
    status: 'granted',
    reason: cleanReason,
    actorEmail: cleanAdmin,
    createdAt: nowIso,
  };
  rewardsHistoryStore = [rewardEntry, ...rewardsHistoryStore].slice(0, 5000);
  writeJsonFile(REWARDS_HISTORY_FILE, rewardsHistoryStore);

  if (deltaInt > 0) {
    addServerMemberNotification({
      userId: cleanUserId,
      type: 'bonus_credits_added',
      category: 'credits',
      title: `+${deltaInt} crédit(s) bonus attribué(s)`,
      message: `L'administration vous a attribué +${deltaInt} crédit(s) bonus (${cleanReason}).`,
    });
  }

  return {
    rewardEntry,
    creditsBreakdown: getMemberCreditsBreakdown(cleanUserId),
  };
}
