import fs from 'node:fs';
import { resolveDataFilePath } from './runtimePaths.js';
import {
  AdminDocsSubscriptionsOverview,
  BonusCreditGrant,
  BonusCreditSource,
  CreditTransaction,
  DocSubscriptionStatus,
  MemberCreditAccount,
  MemberCreditSummary,
  PendingSubscriptionOrder,
  SUBSCRIPTION_PLANS,
  SubscriptionPlan,
  normalizeSubscriptionPlan,
  sanitizeExternalPaymentUrl,
} from '../src/types/sandrino.js';

const CREDITS_STORE_FILE = resolveDataFilePath('.sandrino-docs-credits.json');
const SUBSCRIPTION_PLANS_FILE = resolveDataFilePath('.sandrino-subscription-plans.json');

interface DocsCreditsStore {
  plans: SubscriptionPlan[];
  accounts: Record<string, MemberCreditAccount>;
  transactions: CreditTransaction[];
  pendingOrders: PendingSubscriptionOrder[];
  activatedOrderIds: string[];
  consumedIdempotencyKeys: string[];
}

function mergeDefaultPlans(existing: SubscriptionPlan[]): SubscriptionPlan[] {
  const byId = new Map<string, SubscriptionPlan>();
  for (const def of SUBSCRIPTION_PLANS) {
    byId.set(def.id, { ...def });
  }
  for (const saved of existing) {
    if (!saved || !saved.id) continue;
    const def = byId.get(saved.id);
    byId.set(
      saved.id,
      normalizeSubscriptionPlan({
        ...(def || {}),
        ...saved,
        credits: typeof saved.credits === 'number' ? saved.credits : def?.credits ?? 1,
        validityDays:
          saved.validityDays === null || typeof saved.validityDays === 'number'
            ? saved.validityDays
            : def?.validityDays ?? 30,
        isActive: typeof saved.isActive === 'boolean' ? saved.isActive : true,
        features: Array.isArray(saved.features) ? saved.features : def?.features || [],
      })
    );
  }
  return Array.from(byId.values()).sort(
    (a, b) => (a.sortOrder || 99) - (b.sortOrder || 99)
  );
}

function readPlansFile(): SubscriptionPlan[] | null {
  try {
    if (fs.existsSync(SUBSCRIPTION_PLANS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SUBSCRIPTION_PLANS_FILE, 'utf-8'));
      if (Array.isArray(parsed) && parsed.length > 0) {
        return mergeDefaultPlans(parsed);
      }
    }
  } catch {
    // fallback
  }
  return null;
}

function writePlansFile(plans: SubscriptionPlan[]): void {
  try {
    fs.writeFileSync(SUBSCRIPTION_PLANS_FILE, JSON.stringify(plans, null, 2), 'utf-8');
  } catch {
    // non-fatal
  }
}

function readStore(): DocsCreditsStore {
  const dedicatedPlans = readPlansFile();
  try {
    if (fs.existsSync(CREDITS_STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CREDITS_STORE_FILE, 'utf-8'));
      const resolvedPlans = dedicatedPlans
        ? dedicatedPlans
        : Array.isArray(parsed?.plans)
        ? mergeDefaultPlans(parsed.plans)
        : mergeDefaultPlans([]);
      if (!fs.existsSync(SUBSCRIPTION_PLANS_FILE)) {
        writePlansFile(resolvedPlans);
      }
      return {
        plans: resolvedPlans,
        accounts:
          parsed?.accounts && typeof parsed.accounts === 'object'
            ? parsed.accounts
            : {},
        transactions: Array.isArray(parsed?.transactions) ? parsed.transactions : [],
        pendingOrders: Array.isArray(parsed?.pendingOrders) ? parsed.pendingOrders : [],
        activatedOrderIds: Array.isArray(parsed?.activatedOrderIds)
          ? parsed.activatedOrderIds
          : [],
        consumedIdempotencyKeys: Array.isArray(parsed?.consumedIdempotencyKeys)
          ? parsed.consumedIdempotencyKeys
          : [],
      };
    }
  } catch {
    // fallback to clean initial store
  }
  const initialPlans = dedicatedPlans || mergeDefaultPlans([]);
  if (!fs.existsSync(SUBSCRIPTION_PLANS_FILE)) {
    writePlansFile(initialPlans);
  }
  return {
    plans: initialPlans,
    accounts: {},
    transactions: [],
    pendingOrders: [],
    activatedOrderIds: [],
    consumedIdempotencyKeys: [],
  };
}

function writeStore(store: DocsCreditsStore): void {
  try {
    fs.writeFileSync(CREDITS_STORE_FILE, JSON.stringify(store), 'utf-8');
    writePlansFile(store.plans);
  } catch {
    // non-fatal
  }
}

let store: DocsCreditsStore = readStore();
const inFlightGenerationUsers = new Set<string>();

function getFreePlanConfig(): SubscriptionPlan {
  return (
    store.plans.find((p) => p.id === 'free') ||
    SUBSCRIPTION_PLANS[0]
  );
}

function syncBonusCreditsAndExpiration(
  account: MemberCreditAccount,
  emitExpiredTx = true
): boolean {
  let changed = false;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (!Array.isArray(account.bonusGrants)) {
    account.bonusGrants = [];
    changed = true;
  }

  let expiredCleared = 0;
  account.bonusGrants = account.bonusGrants.map((grant) => {
    if (grant.remaining > 0 && grant.expiresAt) {
      const expMs = Date.parse(grant.expiresAt);
      if (!Number.isNaN(expMs) && nowMs > expMs) {
        expiredCleared += grant.remaining;
        changed = true;
        return { ...grant, remaining: 0 };
      }
    }
    return grant;
  });

  const activeBonus = account.bonusGrants.reduce(
    (sum, g) => sum + Math.max(0, Number(g.remaining) || 0),
    0
  );

  if (typeof account.purchasedCreditsAvailable !== 'number') {
    account.purchasedCreditsAvailable = Math.max(
      0,
      (Number(account.creditsAvailable) || 0) - activeBonus - expiredCleared
    );
    changed = true;
  }

  const nextAvailable = Math.max(0, account.purchasedCreditsAvailable) + activeBonus;
  if (
    account.bonusCreditsAvailable !== activeBonus ||
    account.creditsAvailable !== nextAvailable
  ) {
    account.bonusCreditsAvailable = activeBonus;
    account.creditsAvailable = nextAvailable;
    changed = true;
  }

  if (typeof account.bonusCreditsTotal !== 'number') {
    account.bonusCreditsTotal = account.bonusGrants.reduce((s, g) => s + (Number(g.amount) || 0), 0);
    changed = true;
  }
  if (typeof account.bonusCreditsUsed !== 'number') {
    account.bonusCreditsUsed = 0;
    changed = true;
  }

  if (expiredCleared > 0) {
    account.updatedAt = nowIso;
    if (emitExpiredTx) {
      const tx: CreditTransaction = {
        id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        userId: account.userId,
        userEmail: account.userEmail,
        userName: account.userName,
        type: 'bonus_expired',
        amount: -expiredCleared,
        balanceAfter: account.creditsAvailable,
        planId: account.planId,
        planName: account.planName,
        reason: `Expiration de ${expiredCleared} crédit(s) bonus dont la durée de validité est échue`,
        actorEmail: 'system',
        createdAt: nowIso,
      };
      store.transactions = [tx, ...store.transactions].slice(0, 2000);
    }
  }

  return changed;
}

function syncExpirationIfNeeded(account: MemberCreditAccount): boolean {
  let changed = syncBonusCreditsAndExpiration(account, true);
  if (account.status === 'active' && account.expiresAt) {
    const expMs = Date.parse(account.expiresAt);
    if (!Number.isNaN(expMs) && Date.now() > expMs) {
      account.status = 'expired';
      account.updatedAt = new Date().toISOString();
      changed = true;
    }
  }
  return changed;
}

function ensureMemberAccountInternal(
  userId: string,
  userEmail?: string,
  userName?: string
): MemberCreditAccount {
  const cleanUserId = String(userId || '').trim();
  const existing = store.accounts[cleanUserId];
  const now = new Date().toISOString();

  if (existing) {
    let changed = syncExpirationIfNeeded(existing);
    if (userEmail && !existing.userEmail) {
      existing.userEmail = userEmail;
      changed = true;
    }
    if (userName && !existing.userName) {
      existing.userName = userName;
      changed = true;
    }
    if (changed) {
      store.accounts[cleanUserId] = existing;
      writeStore(store);
    }
    return existing;
  }

  // Attribution unique de la Formule Gratuite lors de la première initialisation du membre
  const freePlan = getFreePlanConfig();
  const initialCredits = freePlan.isActive ? Math.max(0, Number(freePlan.credits) || 1) : 0;

  const account: MemberCreditAccount = {
    userId: cleanUserId,
    userEmail: userEmail || undefined,
    userName: userName || undefined,
    planId: freePlan.id,
    planName: freePlan.name,
    status: 'active',
    creditsTotal: initialCredits,
    creditsUsed: 0,
    creditsAvailable: initialCredits,
    purchasedCreditsAvailable: initialCredits,
    bonusCreditsAvailable: 0,
    bonusCreditsTotal: 0,
    bonusCreditsUsed: 0,
    bonusGrants: [],
    freeGrantedOnce: true,
    activatedAt: now,
    expiresAt: null,
    updatedAt: now,
  };

  store.accounts[cleanUserId] = account;

  if (initialCredits > 0) {
    const tx: CreditTransaction = {
      id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      userId: cleanUserId,
      userEmail: userEmail || undefined,
      userName: userName || undefined,
      type: 'grant_free',
      amount: initialCredits,
      balanceAfter: initialCredits,
      planId: freePlan.id,
      planName: freePlan.name,
      reason: `Attribution unique de découverte — ${freePlan.name} (${initialCredits} création incluse)`,
      actorEmail: 'system',
      createdAt: now,
    };
    store.transactions = [tx, ...store.transactions].slice(0, 2000);
  }

  writeStore(store);
  return account;
}

export function syncAuthoritativeSupabaseCreditAccount(row: {
  user_id: string;
  user_email?: string | null;
  user_name?: string | null;
  plan_id?: string | null;
  plan_name?: string | null;
  status?: string | null;
  credits_total?: number | null;
  credits_used?: number | null;
  credits_available?: number | null;
  free_granted_once?: boolean | null;
  activated_at?: string | null;
  expires_at?: string | null;
  suspended_reason?: string | null;
  updated_at?: string | null;
}): void {
  const cleanUserId = String(row?.user_id || '').trim();
  if (!cleanUserId) return;
  const existing = store.accounts[cleanUserId];
  const supaAvail = Math.max(0, Number(row.credits_available ?? 0));
  const rawBonus = Array.isArray(existing?.bonusGrants)
    ? existing.bonusGrants.reduce((s, g) => s + Math.max(0, Number(g.remaining) || 0), 0)
    : 0;
  const bonusAvail = Math.min(rawBonus, supaAvail);
  const purchasedAvail = Math.max(0, supaAvail - bonusAvail);

  const rawStatus = String(row.status || existing?.status || 'active');
  const status: MemberCreditAccount['status'] =
    rawStatus === 'suspended' || rawStatus === 'expired' ? rawStatus : 'active';

  const now = new Date().toISOString();
  const nextAccount: MemberCreditAccount = {
    userId: cleanUserId,
    userEmail: row.user_email || existing?.userEmail || undefined,
    userName: row.user_name || existing?.userName || undefined,
    planId: row.plan_id || existing?.planId || 'free',
    planName: row.plan_name || existing?.planName || 'Formule Gratuite',
    status,
    creditsTotal: Math.max(supaAvail, Number(row.credits_total ?? existing?.creditsTotal ?? supaAvail)),
    creditsUsed: Math.max(0, Number(row.credits_used ?? existing?.creditsUsed ?? 0)),
    creditsAvailable: supaAvail,
    purchasedCreditsAvailable: purchasedAvail,
    bonusCreditsAvailable: bonusAvail,
    bonusCreditsTotal: existing?.bonusCreditsTotal ?? bonusAvail,
    bonusCreditsUsed: existing?.bonusCreditsUsed ?? 0,
    bonusGrants: existing?.bonusGrants || [],
    freeGrantedOnce: Boolean(row.free_granted_once ?? existing?.freeGrantedOnce ?? true),
    activatedAt: row.activated_at || existing?.activatedAt || now,
    expiresAt: row.expires_at !== undefined ? row.expires_at : existing?.expiresAt ?? null,
    suspendedReason:
      row.suspended_reason !== undefined
        ? row.suspended_reason || undefined
        : existing?.suspendedReason,
    updatedAt: row.updated_at || now,
  };

  store.accounts[cleanUserId] = nextAccount;
  writeStore(store);
}

export function buildMemberCreditSummary(
  userId: string,
  userEmail?: string,
  userName?: string
): MemberCreditSummary {
  const account = ensureMemberAccountInternal(userId, userEmail, userName);
  const pendingOrders = store.pendingOrders.filter(
    (o) => o.userId === account.userId && o.status === 'pending'
  );
  const transactions = store.transactions
    .filter((t) => t.userId === account.userId)
    .slice(0, 50);

  let effectiveStatus: MemberCreditSummary['effectiveStatus'] = account.status;
  let canGenerate = true;
  let blockReason: string | undefined;

  if (account.status === 'suspended') {
    canGenerate = false;
    effectiveStatus = 'suspended';
    blockReason = account.suspendedReason
      ? `Votre abonnement SANDRINO DOCS est suspendu : ${account.suspendedReason}.`
      : 'Votre abonnement SANDRINO DOCS est actuellement suspendu par l’administration.';
  } else if (account.status === 'expired') {
    canGenerate = false;
    effectiveStatus = 'expired';
    blockReason =
      'Votre abonnement SANDRINO DOCS est expiré. Choisissez une nouvelle formule pour continuer à générer de nouveaux documents.';
  } else if (account.creditsAvailable <= 0) {
    canGenerate = false;
    effectiveStatus = 'exhausted';
    blockReason =
      'Vous avez utilisé tous vos crédits de création SANDRINO DOCS. Choisissez une formule pour obtenir de nouveaux crédits.';
  }

  return {
    account: { ...account },
    effectiveStatus,
    canGenerate,
    blockReason,
    pendingOrders,
    transactions,
  };
}

export function getPlans(includeInactive = false): SubscriptionPlan[] {
  const list = [...store.plans].sort((a, b) => (a.sortOrder || 99) - (b.sortOrder || 99));
  return includeInactive ? list : list.filter((p) => p.isActive);
}

export function getPlanById(planId: string): SubscriptionPlan | undefined {
  return store.plans.find((p) => p.id === planId);
}

export function upsertPlan(planInput: Partial<SubscriptionPlan> & { id: string; name: string }): SubscriptionPlan {
  const existing = store.plans.find((p) => p.id === planInput.id);
  const validityDays =
    planInput.isSingleUse || planInput.validityDays === null
      ? null
      : Math.max(1, Number(planInput.validityDays ?? existing?.validityDays ?? 30));

  const nextPlan: SubscriptionPlan = normalizeSubscriptionPlan({
    id: planInput.id.trim(),
    name: planInput.name.trim(),
    price: Math.max(0, Number(planInput.price ?? existing?.price ?? 0)),
    credits: Math.max(0, Math.floor(Number(planInput.credits ?? existing?.credits ?? 1))),
    validityDays,
    isSingleUse: Boolean(planInput.isSingleUse ?? (validityDays === null)),
    isActive: typeof planInput.isActive === 'boolean' ? planInput.isActive : existing?.isActive ?? true,
    billingCycle: planInput.billingCycle?.trim() || '',
    description:
      planInput.description !== undefined
        ? planInput.description.trim()
        : existing?.description || 'Formule de crédits SANDRINO DOCS.',
    features: Array.isArray(planInput.features)
      ? planInput.features.filter(Boolean)
      : existing?.features || [],
    isHighlighted:
      typeof planInput.isHighlighted === 'boolean'
        ? planInput.isHighlighted
        : existing?.isHighlighted || false,
    sortOrder: Number(planInput.sortOrder ?? existing?.sortOrder ?? store.plans.length + 1),
    externalPaymentUrl:
      planInput.externalPaymentUrl !== undefined
        ? sanitizeExternalPaymentUrl(planInput.externalPaymentUrl)
        : sanitizeExternalPaymentUrl(existing?.externalPaymentUrl),
  });

  store.plans = existing
    ? store.plans.map((p) => (p.id === nextPlan.id ? nextPlan : p))
    : [...store.plans, nextPlan];
  writeStore(store);
  return nextPlan;
}

export function deletePlan(planId: string): boolean {
  const cleanId = String(planId || '').trim();
  if (!cleanId || cleanId === 'free') return false;
  const before = store.plans.length;
  store.plans = store.plans.filter((p) => p.id !== cleanId);
  if (store.plans.length !== before) {
    writeStore(store);
    return true;
  }
  return false;
}

export function registerPendingSubscriptionOrder(params: {
  orderId: string;
  orderNumber: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  planId: string;
  amount: number;
  paymentMethod?: string;
}): PendingSubscriptionOrder | null {
  if (!params.orderNumber || !params.userId || !params.planId) return null;
  const plan = getPlanById(params.planId);
  if (!plan || plan.price <= 0) return null;

  ensureMemberAccountInternal(params.userId, params.userEmail, params.userName);

  const alreadyActivated = store.activatedOrderIds.includes(params.orderNumber);
  const existing = store.pendingOrders.find(
    (o) => o.orderNumber === params.orderNumber || o.orderId === params.orderId
  );
  if (existing) return existing;

  const entry: PendingSubscriptionOrder = {
    orderId: params.orderId,
    orderNumber: params.orderNumber,
    userId: params.userId,
    userEmail: params.userEmail,
    userName: params.userName,
    planId: plan.id,
    planName: plan.name,
    amount: plan.price,
    paymentMethod: params.paymentMethod,
    status: alreadyActivated ? 'activated' : 'pending',
    createdAt: new Date().toISOString(),
  };

  store.pendingOrders = [entry, ...store.pendingOrders].slice(0, 500);
  writeStore(store);
  return entry;
}

export function markPendingSubscriptionOrderRejected(orderNumber: string): void {
  if (!orderNumber) return;
  let changed = false;
  store.pendingOrders = store.pendingOrders.map((o) => {
    if (o.orderNumber === orderNumber && o.status === 'pending') {
      changed = true;
      return { ...o, status: 'rejected' as const };
    }
    return o;
  });
  if (changed) writeStore(store);
}

export function acquireUserGenerationLock(userId: string): boolean {
  const clean = String(userId || '').trim();
  if (!clean) return false;
  if (inFlightGenerationUsers.has(clean)) {
    return false;
  }
  inFlightGenerationUsers.add(clean);
  return true;
}

export function releaseUserGenerationLock(userId: string): void {
  inFlightGenerationUsers.delete(String(userId || '').trim());
}

export function checkEligibilityForGeneration(params: {
  userId: string;
  userEmail?: string;
  userName?: string;
  requiredCredits?: number;
}): {
  allowed: boolean;
  errorCode?: 'SUBSCRIPTION_SUSPENDED' | 'SUBSCRIPTION_EXPIRED' | 'NO_CREDITS';
  errorMessage?: string;
  summary: MemberCreditSummary;
} {
  const summary = buildMemberCreditSummary(params.userId, params.userEmail, params.userName);
  const required = Math.max(0, Math.trunc(Number(params.requiredCredits ?? 1)));

  if (summary.effectiveStatus === 'suspended' || summary.effectiveStatus === 'expired') {
    return {
      allowed: false,
      errorCode:
        summary.effectiveStatus === 'suspended'
          ? 'SUBSCRIPTION_SUSPENDED'
          : 'SUBSCRIPTION_EXPIRED',
      errorMessage: summary.blockReason,
      summary,
    };
  }

  if (required === 0) {
    return { allowed: true, summary };
  }

  if (summary.account.creditsAvailable < required) {
    return {
      allowed: false,
      errorCode: 'NO_CREDITS',
      errorMessage:
        summary.account.creditsAvailable <= 0
          ? summary.blockReason
          : `Solde insuffisant : cette action nécessite ${required} crédit(s) et votre compte dispose de ${summary.account.creditsAvailable} crédit(s).`,
      summary,
    };
  }

  return { allowed: true, summary };
}

export function consumeCreditOnGenerationSuccess(params: {
  userId: string;
  userEmail?: string;
  userName?: string;
  idempotencyKey: string;
  documentId: string;
  documentTitle: string;
  cost?: number;
}): { consumed: boolean; amountDeducted: number; summary: MemberCreditSummary } {
  const account = ensureMemberAccountInternal(
    params.userId,
    params.userEmail,
    params.userName
  );
  const cost = Math.max(0, Math.trunc(Number(params.cost ?? 1)));

  if (cost === 0) {
    return {
      consumed: false,
      amountDeducted: 0,
      summary: buildMemberCreditSummary(params.userId, params.userEmail, params.userName),
    };
  }

  if (
    params.idempotencyKey &&
    store.consumedIdempotencyKeys.includes(params.idempotencyKey)
  ) {
    return {
      consumed: false,
      amountDeducted: 0,
      summary: buildMemberCreditSummary(params.userId, params.userEmail, params.userName),
    };
  }

  syncBonusCreditsAndExpiration(account, true);
  let remainingToDeduct = Math.min(account.creditsAvailable, cost);
  const deducted = remainingToDeduct;
  const now = new Date().toISOString();

  // Consommer en priorité les crédits bonus qui expirent le plus tôt, puis les autres bonus, puis les crédits achetés
  const grants = Array.isArray(account.bonusGrants) ? [...account.bonusGrants] : [];
  const indexedActive = grants
    .map((g, idx) => ({ g, idx }))
    .filter((entry) => entry.g.remaining > 0)
    .sort((a, b) => {
      if (a.g.expiresAt && b.g.expiresAt) return a.g.expiresAt.localeCompare(b.g.expiresAt);
      if (a.g.expiresAt && !b.g.expiresAt) return -1;
      if (!a.g.expiresAt && b.g.expiresAt) return 1;
      return a.g.createdAt.localeCompare(b.g.createdAt);
    });

  let bonusDeducted = 0;
  for (const item of indexedActive) {
    if (remainingToDeduct <= 0) break;
    const take = Math.min(grants[item.idx].remaining, remainingToDeduct);
    grants[item.idx] = { ...grants[item.idx], remaining: grants[item.idx].remaining - take };
    remainingToDeduct -= take;
    bonusDeducted += take;
  }

  account.bonusGrants = grants;
  const currentPurchased = Math.max(0, Number(account.purchasedCreditsAvailable ?? account.creditsAvailable) || 0);
  account.purchasedCreditsAvailable = Math.max(0, currentPurchased - remainingToDeduct);
  account.bonusCreditsUsed = (Number(account.bonusCreditsUsed) || 0) + bonusDeducted;
  account.bonusCreditsAvailable = grants.reduce((s, g) => s + Math.max(0, g.remaining), 0);
  account.creditsAvailable = account.purchasedCreditsAvailable + account.bonusCreditsAvailable;
  account.creditsUsed = account.creditsUsed + deducted;
  account.updatedAt = now;
  store.accounts[account.userId] = account;

  if (params.idempotencyKey) {
    store.consumedIdempotencyKeys = [
      params.idempotencyKey,
      ...store.consumedIdempotencyKeys,
    ].slice(0, 5000);
  }

  const tx: CreditTransaction = {
    id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId: account.userId,
    userEmail: account.userEmail || params.userEmail,
    userName: account.userName || params.userName,
    type: 'consume_generation',
    amount: -deducted,
    balanceAfter: account.creditsAvailable,
    planId: account.planId,
    planName: account.planName,
    documentId: params.documentId,
    documentTitle: params.documentTitle,
    reason:
      bonusDeducted > 0
        ? `Création / assistance IA réussie (${deducted} crédit${deducted > 1 ? 's' : ''}, dont ${bonusDeducted} bonus) : ${params.documentTitle}`
        : `Création / assistance IA réussie (${deducted} crédit${deducted > 1 ? 's' : ''}) : ${params.documentTitle}`,
    actorEmail: account.userEmail || params.userEmail,
    createdAt: now,
  };
  store.transactions = [tx, ...store.transactions].slice(0, 2000);

  writeStore(store);
  return {
    consumed: deducted > 0,
    amountDeducted: deducted,
    summary: buildMemberCreditSummary(params.userId, params.userEmail, params.userName),
  };
}

export function activateSubscriptionFromOrder(params: {
  adminEmail: string;
  orderId: string;
  orderNumber: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  planId: string;
}): {
  alreadyActivated: boolean;
  summary: MemberCreditSummary;
  plan: SubscriptionPlan;
} {
  const plan = getPlanById(params.planId);
  if (!plan) {
    throw new Error(`Formule d'abonnement introuvable : ${params.planId}`);
  }
  if (plan.price <= 0) {
    throw new Error('La Formule Gratuite est attribuée automatiquement une seule fois et ne peut pas être activée par commande.');
  }

  // Idempotence stricte : une commande validée ne crédite le compte qu'une seule fois
  if (store.activatedOrderIds.includes(params.orderNumber)) {
    store.pendingOrders = store.pendingOrders.map((o) =>
      o.orderNumber === params.orderNumber ? { ...o, status: 'activated' as const } : o
    );
    writeStore(store);
    return {
      alreadyActivated: true,
      summary: buildMemberCreditSummary(params.userId, params.userEmail, params.userName),
      plan,
    };
  }

  const account = ensureMemberAccountInternal(
    params.userId,
    params.userEmail,
    params.userName
  );
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt =
    plan.validityDays && plan.validityDays > 0
      ? new Date(now.getTime() + plan.validityDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

  account.planId = plan.id;
  account.planName = plan.name;
  account.status = 'active';
  account.suspendedReason = undefined;
  account.creditsTotal += plan.credits;
  account.purchasedCreditsAvailable = Math.max(0, (account.purchasedCreditsAvailable ?? 0) + plan.credits);
  account.creditsAvailable = account.purchasedCreditsAvailable + (account.bonusCreditsAvailable ?? 0);
  account.activatedAt = nowIso;
  account.expiresAt = expiresAt;
  account.updatedAt = nowIso;

  store.accounts[account.userId] = account;
  store.activatedOrderIds = [params.orderNumber, ...store.activatedOrderIds];

  const hasPendingEntry = store.pendingOrders.some(
    (o) => o.orderNumber === params.orderNumber
  );
  if (hasPendingEntry) {
    store.pendingOrders = store.pendingOrders.map((o) =>
      o.orderNumber === params.orderNumber ? { ...o, status: 'activated' as const } : o
    );
  } else {
    store.pendingOrders = [
      {
        orderId: params.orderId || params.orderNumber,
        orderNumber: params.orderNumber,
        userId: account.userId,
        userEmail: account.userEmail,
        userName: account.userName,
        planId: plan.id,
        planName: plan.name,
        amount: plan.price,
        status: 'activated' as const,
        createdAt: nowIso,
      },
      ...store.pendingOrders,
    ].slice(0, 500);
  }

  const tx: CreditTransaction = {
    id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId: account.userId,
    userEmail: account.userEmail,
    userName: account.userName,
    type: 'purchase_activation',
    amount: plan.credits,
    balanceAfter: account.creditsAvailable,
    planId: plan.id,
    planName: plan.name,
    orderNumber: params.orderNumber,
    reason: `Paiement validé (${params.orderNumber}) — Activation ${plan.name} (+${plan.credits} crédits)`,
    actorEmail: params.adminEmail,
    createdAt: nowIso,
  };
  store.transactions = [tx, ...store.transactions].slice(0, 2000);

  writeStore(store);
  return {
    alreadyActivated: false,
    summary: buildMemberCreditSummary(params.userId, params.userEmail, params.userName),
    plan,
  };
}

export function adjustMemberCreditsByAdmin(params: {
  adminEmail: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  delta: number;
  reason: string;
}): MemberCreditSummary {
  const cleanReason = String(params.reason || '').trim();
  if (!cleanReason) {
    throw new Error('Une justification est obligatoire pour modifier manuellement les crédits.');
  }

  const deltaInt = Math.trunc(Number(params.delta));
  if (!deltaInt || Number.isNaN(deltaInt)) {
    throw new Error('Le nombre de crédits à ajuster doit être différent de zéro.');
  }

  const account = ensureMemberAccountInternal(
    params.userId,
    params.userEmail,
    params.userName
  );

  if (deltaInt < 0 && account.creditsAvailable + deltaInt < 0) {
    throw new Error(
      `Solde insuffisant : le membre dispose actuellement de ${account.creditsAvailable} crédit(s).`
    );
  }

  const nowIso = new Date().toISOString();
  if (deltaInt > 0) {
    account.creditsTotal += deltaInt;
    account.purchasedCreditsAvailable = Math.max(0, (account.purchasedCreditsAvailable ?? 0) + deltaInt);
    account.creditsAvailable = account.purchasedCreditsAvailable + (account.bonusCreditsAvailable ?? 0);
  } else {
    let toRemove = Math.abs(deltaInt);
    const curPurchased = Math.max(0, account.purchasedCreditsAvailable ?? account.creditsAvailable);
    const takePurchased = Math.min(curPurchased, toRemove);
    account.purchasedCreditsAvailable = curPurchased - takePurchased;
    toRemove -= takePurchased;
    if (toRemove > 0 && Array.isArray(account.bonusGrants)) {
      account.bonusGrants = account.bonusGrants.map((g) => {
        if (toRemove <= 0 || g.remaining <= 0) return g;
        const take = Math.min(g.remaining, toRemove);
        toRemove -= take;
        return { ...g, remaining: g.remaining - take };
      });
    }
    account.bonusCreditsAvailable = (account.bonusGrants || []).reduce((s, g) => s + Math.max(0, g.remaining), 0);
    account.creditsAvailable = account.purchasedCreditsAvailable + account.bonusCreditsAvailable;
  }
  account.updatedAt = nowIso;
  store.accounts[account.userId] = account;

  const tx: CreditTransaction = {
    id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId: account.userId,
    userEmail: account.userEmail,
    userName: account.userName,
    type: deltaInt > 0 ? 'admin_add' : 'admin_deduct',
    amount: deltaInt,
    balanceAfter: account.creditsAvailable,
    planId: account.planId,
    planName: account.planName,
    reason: cleanReason,
    actorEmail: params.adminEmail,
    createdAt: nowIso,
  };
  store.transactions = [tx, ...store.transactions].slice(0, 2000);

  writeStore(store);
  return buildMemberCreditSummary(account.userId, account.userEmail, account.userName);
}

export function setMemberSubscriptionStatusByAdmin(params: {
  adminEmail: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  status: DocSubscriptionStatus;
  reason: string;
}): MemberCreditSummary {
  const cleanReason = String(params.reason || '').trim();
  if (!cleanReason) {
    throw new Error('Une justification est obligatoire pour suspendre ou réactiver un abonnement.');
  }

  const account = ensureMemberAccountInternal(
    params.userId,
    params.userEmail,
    params.userName
  );
  const nowIso = new Date().toISOString();

  account.status = params.status;
  account.suspendedReason = params.status === 'suspended' ? cleanReason : undefined;
  if (params.status === 'active' && account.expiresAt) {
    const expMs = Date.parse(account.expiresAt);
    if (!Number.isNaN(expMs) && Date.now() > expMs) {
      // Si réactivé après expiration, prolonge de 30 jours pour rester utilisable
      account.expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    }
  }
  account.updatedAt = nowIso;
  store.accounts[account.userId] = account;

  const tx: CreditTransaction = {
    id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId: account.userId,
    userEmail: account.userEmail,
    userName: account.userName,
    type: params.status === 'suspended' ? 'suspend' : 'reactivate',
    amount: 0,
    balanceAfter: account.creditsAvailable,
    planId: account.planId,
    planName: account.planName,
    reason: cleanReason,
    actorEmail: params.adminEmail,
    createdAt: nowIso,
  };
  store.transactions = [tx, ...store.transactions].slice(0, 2000);

  writeStore(store);
  return buildMemberCreditSummary(account.userId, account.userEmail, account.userName);
}

export function extendMemberSubscriptionByAdmin(params: {
  adminEmail: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  extraDays: number;
  reason: string;
}): MemberCreditSummary {
  const cleanReason = String(params.reason || '').trim();
  if (!cleanReason) {
    throw new Error('Une justification est obligatoire pour prolonger un abonnement.');
  }
  const days = Math.trunc(Number(params.extraDays));
  if (!days || Number.isNaN(days) || days < 1 || days > 3650) {
    throw new Error('La durée de prolongation doit être comprise entre 1 et 3650 jours.');
  }

  const account = ensureMemberAccountInternal(
    params.userId,
    params.userEmail,
    params.userName
  );
  const nowMs = Date.now();
  const currentExpMs = account.expiresAt ? Date.parse(account.expiresAt) : NaN;
  const baseMs = !Number.isNaN(currentExpMs) && currentExpMs > nowMs ? currentExpMs : nowMs;
  const nextExpiresAt = new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString();
  const nowIso = new Date().toISOString();

  account.status = 'active';
  account.suspendedReason = undefined;
  account.expiresAt = nextExpiresAt;
  account.updatedAt = nowIso;
  store.accounts[account.userId] = account;

  const tx: CreditTransaction = {
    id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId: account.userId,
    userEmail: account.userEmail,
    userName: account.userName,
    type: 'admin_extend',
    amount: 0,
    balanceAfter: account.creditsAvailable,
    planId: account.planId,
    planName: account.planName,
    reason: `Prolongation de +${days} jour(s) jusqu'au ${new Date(nextExpiresAt).toLocaleDateString('fr-FR')} — ${cleanReason}`,
    actorEmail: params.adminEmail,
    createdAt: nowIso,
  };
  store.transactions = [tx, ...store.transactions].slice(0, 2000);

  writeStore(store);
  return buildMemberCreditSummary(account.userId, account.userEmail, account.userName);
}

export function renewMemberSubscriptionByAdmin(params: {
  adminEmail: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  planId?: string;
  reason: string;
}): { summary: MemberCreditSummary; plan: SubscriptionPlan } {
  const cleanReason = String(params.reason || '').trim();
  if (!cleanReason) {
    throw new Error('Une justification est obligatoire pour renouveler un abonnement.');
  }

  const account = ensureMemberAccountInternal(
    params.userId,
    params.userEmail,
    params.userName
  );
  const targetPlan =
    (params.planId ? getPlanById(params.planId) : getPlanById(account.planId)) ||
    getPlanById('docs-decouverte') ||
    getFreePlanConfig();

  const now = new Date();
  const nowIso = now.toISOString();
  const validityDays =
    targetPlan.validityDays && targetPlan.validityDays > 0
      ? targetPlan.validityDays
      : targetPlan.isSingleUse
      ? null
      : 30;
  const expiresAt =
    validityDays !== null
      ? new Date(now.getTime() + validityDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

  const addedCredits = Math.max(0, Number(targetPlan.credits) || 0);
  account.planId = targetPlan.id;
  account.planName = targetPlan.name;
  account.status = 'active';
  account.suspendedReason = undefined;
  account.creditsTotal += addedCredits;
  account.purchasedCreditsAvailable = Math.max(0, (account.purchasedCreditsAvailable ?? 0) + addedCredits);
  account.creditsAvailable = account.purchasedCreditsAvailable + (account.bonusCreditsAvailable ?? 0);
  account.activatedAt = nowIso;
  account.expiresAt = expiresAt;
  account.updatedAt = nowIso;
  store.accounts[account.userId] = account;

  const tx: CreditTransaction = {
    id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId: account.userId,
    userEmail: account.userEmail,
    userName: account.userName,
    type: 'admin_renew',
    amount: addedCredits,
    balanceAfter: account.creditsAvailable,
    planId: targetPlan.id,
    planName: targetPlan.name,
    reason: `Renouvellement ${targetPlan.name} (+${addedCredits} crédits) — ${cleanReason}`,
    actorEmail: params.adminEmail,
    createdAt: nowIso,
  };
  store.transactions = [tx, ...store.transactions].slice(0, 2000);

  writeStore(store);
  return {
    summary: buildMemberCreditSummary(account.userId, account.userEmail, account.userName),
    plan: targetPlan,
  };
}

export function activateMemberPlanByAdmin(params: {
  adminEmail: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  planId: string;
  reason: string;
}): { summary: MemberCreditSummary; plan: SubscriptionPlan } {
  const cleanReason = String(params.reason || '').trim();
  if (!cleanReason) {
    throw new Error("Une justification est obligatoire pour activer manuellement une formule.");
  }
  const plan = getPlanById(params.planId);
  if (!plan) {
    throw new Error(`Formule introuvable : ${params.planId}`);
  }

  const account = ensureMemberAccountInternal(
    params.userId,
    params.userEmail,
    params.userName
  );
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt =
    plan.validityDays && plan.validityDays > 0
      ? new Date(now.getTime() + plan.validityDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

  const addedCredits = Math.max(0, Number(plan.credits) || 0);
  account.planId = plan.id;
  account.planName = plan.name;
  account.status = 'active';
  account.suspendedReason = undefined;
  account.creditsTotal += addedCredits;
  account.purchasedCreditsAvailable = Math.max(0, (account.purchasedCreditsAvailable ?? 0) + addedCredits);
  account.creditsAvailable = account.purchasedCreditsAvailable + (account.bonusCreditsAvailable ?? 0);
  account.activatedAt = nowIso;
  account.expiresAt = expiresAt;
  account.updatedAt = nowIso;
  store.accounts[account.userId] = account;

  const tx: CreditTransaction = {
    id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId: account.userId,
    userEmail: account.userEmail,
    userName: account.userName,
    type: 'admin_activate',
    amount: addedCredits,
    balanceAfter: account.creditsAvailable,
    planId: plan.id,
    planName: plan.name,
    reason: `Activation administrative : ${plan.name} (+${addedCredits} crédits) — ${cleanReason}`,
    actorEmail: params.adminEmail,
    createdAt: nowIso,
  };
  store.transactions = [tx, ...store.transactions].slice(0, 2000);

  writeStore(store);
  return {
    summary: buildMemberCreditSummary(account.userId, account.userEmail, account.userName),
    plan,
  };
}

export function getAdminSubscriptionsOverview(
  knownMembers?: Array<{ id: string; email?: string; full_name?: string }>
): AdminDocsSubscriptionsOverview {
  // Synchronise expiration sur tous les comptes existants
  let changed = false;
  Object.values(store.accounts).forEach((acc) => {
    if (syncExpirationIfNeeded(acc)) {
      store.accounts[acc.userId] = acc;
      changed = true;
    }
  });
  if (changed) writeStore(store);

  if (Array.isArray(knownMembers)) {
    knownMembers.forEach((m) => {
      if (m.id && store.accounts[m.id]) {
        const acc = store.accounts[m.id];
        if ((m.email && !acc.userEmail) || (m.full_name && !acc.userName)) {
          acc.userEmail = acc.userEmail || m.email;
          acc.userName = acc.userName || m.full_name;
        }
      }
    });
  }

  return {
    plans: getPlans(true),
    accounts: Object.values(store.accounts).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    ),
    pendingOrders: store.pendingOrders,
    transactions: store.transactions,
  };
}

export function deleteMemberCreditAccount(userId: string): boolean {
  const cleanId = String(userId || '').trim();
  if (!cleanId || !store.accounts[cleanId]) return false;
  delete store.accounts[cleanId];
  writeStore(store);
  return true;
}

// ==========================================
// PARTIE 14 — CRÉDITS BONUS SÉPARÉS (PARRAINAGE, FIDÉLITÉ & ADMIN)
// ==========================================

export function grantBonusCredits(params: {
  userId: string;
  userEmail?: string;
  userName?: string;
  amount: number;
  source: BonusCreditSource;
  reason: string;
  validityDays?: number | null;
  referralId?: string;
  orderNumber?: string;
  actorEmail?: string;
  idempotencyKey?: string;
}): {
  granted: boolean;
  bonusGrant?: BonusCreditGrant;
  summary: MemberCreditSummary;
} {
  const qty = Math.max(0, Math.trunc(Number(params.amount) || 0));
  if (qty <= 0) {
    return {
      granted: false,
      summary: buildMemberCreditSummary(params.userId, params.userEmail, params.userName),
    };
  }

  if (
    params.idempotencyKey &&
    store.consumedIdempotencyKeys.includes(`bonus:${params.idempotencyKey}`)
  ) {
    return {
      granted: false,
      summary: buildMemberCreditSummary(params.userId, params.userEmail, params.userName),
    };
  }

  const account = ensureMemberAccountInternal(
    params.userId,
    params.userEmail,
    params.userName
  );

  const now = new Date();
  const nowIso = now.toISOString();
  const expiresAt =
    typeof params.validityDays === 'number' && params.validityDays > 0
      ? new Date(now.getTime() + params.validityDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

  const grant: BonusCreditGrant = {
    id: `bgrant-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    source: params.source,
    amount: qty,
    remaining: qty,
    reason: String(params.reason || '').trim(),
    referralId: params.referralId,
    orderNumber: params.orderNumber,
    expiresAt,
    createdAt: nowIso,
  };

  account.bonusGrants = [grant, ...(account.bonusGrants || [])].slice(0, 200);
  account.bonusCreditsTotal = (Number(account.bonusCreditsTotal) || 0) + qty;
  account.bonusCreditsAvailable = (Number(account.bonusCreditsAvailable) || 0) + qty;
  account.creditsTotal += qty;
  account.creditsAvailable =
    Math.max(0, Number(account.purchasedCreditsAvailable) || 0) + account.bonusCreditsAvailable;
  account.updatedAt = nowIso;
  store.accounts[account.userId] = account;

  if (params.idempotencyKey) {
    store.consumedIdempotencyKeys = [
      `bonus:${params.idempotencyKey}`,
      ...store.consumedIdempotencyKeys,
    ].slice(0, 5000);
  }

  const txType: CreditTransaction['type'] =
    params.source === 'referral_sponsor' || params.source === 'referral_referee'
      ? 'bonus_referral'
      : params.source === 'loyalty'
      ? 'bonus_loyalty'
      : 'bonus_admin_adjust';

  const tx: CreditTransaction = {
    id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId: account.userId,
    userEmail: account.userEmail || params.userEmail,
    userName: account.userName || params.userName,
    type: txType,
    amount: qty,
    balanceAfter: account.creditsAvailable,
    planId: account.planId,
    planName: account.planName,
    orderNumber: params.orderNumber,
    reason: `${params.reason}${expiresAt ? ` (valable jusqu'au ${new Date(expiresAt).toLocaleDateString('fr-FR')})` : ''}`,
    actorEmail: params.actorEmail || 'system',
    createdAt: nowIso,
  };
  store.transactions = [tx, ...store.transactions].slice(0, 2000);

  writeStore(store);
  return {
    granted: true,
    bonusGrant: grant,
    summary: buildMemberCreditSummary(account.userId, account.userEmail, account.userName),
  };
}

export function adjustBonusCreditsByAdmin(params: {
  adminEmail: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  delta: number;
  validityDays?: number | null;
  reason: string;
}): MemberCreditSummary {
  const cleanReason = String(params.reason || '').trim();
  if (!cleanReason) {
    throw new Error('Une justification est obligatoire pour ajuster les crédits bonus.');
  }
  const deltaInt = Math.trunc(Number(params.delta));
  if (!deltaInt || Number.isNaN(deltaInt)) {
    throw new Error('La variation de crédits bonus doit être différente de zéro.');
  }

  if (deltaInt > 0) {
    const res = grantBonusCredits({
      userId: params.userId,
      userEmail: params.userEmail,
      userName: params.userName,
      amount: deltaInt,
      source: 'admin_manual',
      reason: `Correction manuelle admin : ${cleanReason}`,
      validityDays: params.validityDays,
      actorEmail: params.adminEmail,
    });
    return res.summary;
  }

  const account = ensureMemberAccountInternal(
    params.userId,
    params.userEmail,
    params.userName
  );
  syncBonusCreditsAndExpiration(account, true);

  let toDeduct = Math.abs(deltaInt);
  const availBonus = Math.max(0, Number(account.bonusCreditsAvailable) || 0);
  if (toDeduct > availBonus) {
    throw new Error(
      `Solde bonus insuffisant : ce membre dispose de ${availBonus} crédit(s) bonus.`
    );
  }

  const grants = Array.isArray(account.bonusGrants) ? [...account.bonusGrants] : [];
  for (let i = 0; i < grants.length && toDeduct > 0; i++) {
    if (grants[i].remaining <= 0) continue;
    const take = Math.min(grants[i].remaining, toDeduct);
    grants[i] = { ...grants[i], remaining: grants[i].remaining - take };
    toDeduct -= take;
  }

  const nowIso = new Date().toISOString();
  account.bonusGrants = grants;
  account.bonusCreditsAvailable = grants.reduce((s, g) => s + Math.max(0, g.remaining), 0);
  account.creditsAvailable =
    Math.max(0, Number(account.purchasedCreditsAvailable) || 0) + account.bonusCreditsAvailable;
  account.updatedAt = nowIso;
  store.accounts[account.userId] = account;

  const tx: CreditTransaction = {
    id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId: account.userId,
    userEmail: account.userEmail,
    userName: account.userName,
    type: 'bonus_admin_adjust',
    amount: deltaInt,
    balanceAfter: account.creditsAvailable,
    planId: account.planId,
    planName: account.planName,
    reason: `Correction manuelle admin (bonus) : ${cleanReason}`,
    actorEmail: params.adminEmail,
    createdAt: nowIso,
  };
  store.transactions = [tx, ...store.transactions].slice(0, 2000);
  writeStore(store);

  return buildMemberCreditSummary(account.userId, account.userEmail, account.userName);
}

export function getMemberCreditsBreakdown(userId: string): {
  purchasedCreditsAvailable: number;
  bonusCreditsAvailable: number;
  totalCreditsAvailable: number;
  bonusGrants: BonusCreditGrant[];
} {
  const account = ensureMemberAccountInternal(userId);
  const activeGrants = (account.bonusGrants || []).filter((g) => g.remaining > 0);
  return {
    purchasedCreditsAvailable: Math.max(0, Number(account.purchasedCreditsAvailable) || 0),
    bonusCreditsAvailable: Math.max(0, Number(account.bonusCreditsAvailable) || 0),
    totalCreditsAvailable: Math.max(0, Number(account.creditsAvailable) || 0),
    bonusGrants: activeGrants,
  };
}

