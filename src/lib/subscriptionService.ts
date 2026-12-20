import {
  supabase,
  isSupabaseConfigured,
  isSupabaseAvailable,
  ensureSupabaseReady,
  formatSupabaseWriteError,
} from './supabase';
import {
  AdminDocsPaymentsOverview,
  AdminDocsSubscriptionsOverview,
  CreditTransaction,
  CreditTransactionType,
  DocSubscriptionStatus,
  DocsPaymentMethod,
  DocsPaymentRequest,
  MemberCreditAccount,
  MemberCreditSummary,
  PendingSubscriptionOrder,
  SUBSCRIPTION_PLANS,
  SubscriptionPlan,
  UserSubscription,
  normalizeSubscriptionPlan,
  sanitizeExternalPaymentUrl,
} from '../types/sandrino';
import {
  fetchExternalPaymentLinks,
  saveExternalPaymentLink,
} from './externalPaymentStore';

const LOCAL_PLANS_KEY = 'sandrino_subscription_plans_v2';
const PLANS_INIT_SETTINGS_ID = 'subscription_plans_initialized';

const isValidUuid = (id?: string | null): boolean =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

function readLocalPlans(): SubscriptionPlan[] {
  try {
    const raw = localStorage.getItem(LOCAL_PLANS_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as SubscriptionPlan[];
      }
    }
  } catch {
    // ignore
  }
  return SUBSCRIPTION_PLANS;
}

function writeLocalPlans(plans: SubscriptionPlan[]): void {
  try {
    localStorage.setItem(LOCAL_PLANS_KEY, JSON.stringify(plans));
  } catch {
    // ignore
  }
}

function dispatchCreditsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sandrino:credits-updated'));
  }
}

function mapPlanRow(row: any, extraPlanLinks?: Record<string, string>): SubscriptionPlan {
  return normalizeSubscriptionPlan({
    id: row.id,
    name: row.name,
    price: Number(row.price) || 0,
    credits: typeof row.credits === 'number' ? row.credits : 1,
    validityDays:
      row.validity_days === null || row.validity_days === undefined
        ? null
        : Number(row.validity_days),
    isSingleUse: Boolean(row.is_single_use),
    isActive: row.is_active !== false,
    description: row.description || '',
    billingCycle: row.billing_cycle || '',
    features: Array.isArray(row.features) ? row.features : [],
    isHighlighted: Boolean(row.is_highlighted),
    sortOrder: Number(row.sort_order) || 1,
    externalPaymentUrl: sanitizeExternalPaymentUrl(
      row.external_payment_url || extraPlanLinks?.[row.id]
    ),
  });
}

function mapAccountRow(row: any): MemberCreditAccount {
  const nowMs = Date.now();
  const expiresAt: string | null = row.expires_at || null;
  let status: DocSubscriptionStatus =
    row.status === 'suspended' || row.status === 'expired' ? row.status : 'active';
  if (status === 'active' && expiresAt && new Date(expiresAt).getTime() <= nowMs) {
    status = 'expired';
  }
  const creditsTotal = Math.max(0, Number(row.credits_total) || 0);
  const creditsUsed = Math.max(0, Number(row.credits_used) || 0);
  const creditsAvailable = Math.max(0, Number(row.credits_available) || 0);

  return {
    userId: row.user_id,
    userEmail: row.user_email || undefined,
    userName: row.user_name || undefined,
    planId: row.plan_id || 'free',
    planName: row.plan_name || 'Formule Gratuite',
    status,
    creditsTotal,
    creditsUsed,
    creditsAvailable,
    purchasedCreditsAvailable: creditsAvailable,
    bonusCreditsAvailable: 0,
    freeGrantedOnce: row.free_granted_once !== false,
    activatedAt: row.activated_at || row.updated_at || new Date().toISOString(),
    expiresAt,
    suspendedReason: row.suspended_reason || undefined,
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

function mapCreditTxRow(row: any): CreditTransaction {
  return {
    id: row.id,
    userId: row.user_id,
    userEmail: row.user_email || undefined,
    userName: row.user_name || undefined,
    type: row.type as CreditTransactionType,
    amount: Number(row.amount) || 0,
    balanceAfter: Math.max(0, Number(row.balance_after) || 0),
    planId: row.plan_id || undefined,
    planName: row.plan_name || undefined,
    orderNumber: row.order_number || undefined,
    documentId: row.document_id || undefined,
    documentTitle: row.document_title || undefined,
    reason: row.reason || '',
    actorEmail: row.actor_email || undefined,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function mapDocsPaymentRow(row: any): DocsPaymentRequest {
  return {
    id: row.id,
    orderNumber: row.order_number,
    receiptNumber: row.receipt_number || undefined,
    userId: row.user_id,
    userEmail: row.user_email || undefined,
    userName: row.user_name || undefined,
    payerName: row.payer_name,
    senderPhone: row.sender_phone,
    planId: row.plan_id,
    planName: row.plan_name,
    creditsToGrant: Number(row.credits_to_grant) || 0,
    validityDays:
      row.validity_days === null || row.validity_days === undefined
        ? null
        : Number(row.validity_days),
    amountExpected: Number(row.amount_expected) || 0,
    amountPaid: Number(row.amount_paid) || 0,
    paymentMethod: row.payment_method as DocsPaymentMethod,
    transactionRef: row.transaction_ref,
    normalizedRef: row.normalized_ref,
    paymentDate: row.payment_date,
    hasReceipt: Boolean(row.has_receipt),
    receiptFileName: row.receipt_file_name || undefined,
    status: row.status as DocsPaymentRequest['status'],
    submittedAt: row.submitted_at,
    validatedAt: row.validated_at || undefined,
    validatedBy: row.validated_by || undefined,
    rejectionReason: row.rejection_reason || undefined,
  };
}

function buildSummaryFromAccount(
  account: MemberCreditAccount,
  transactions: CreditTransaction[],
  pendingOrders: PendingSubscriptionOrder[]
): MemberCreditSummary {
  const isExpired =
    account.status === 'expired' ||
    Boolean(account.expiresAt && new Date(account.expiresAt).getTime() <= Date.now());
  const effectiveStatus: MemberCreditSummary['effectiveStatus'] =
    account.status === 'suspended'
      ? 'suspended'
      : isExpired
      ? 'expired'
      : account.creditsAvailable <= 0
      ? 'exhausted'
      : 'active';

  let blockReason: string | undefined;
  if (effectiveStatus === 'suspended') {
    blockReason =
      account.suspendedReason ||
      "Votre abonnement SANDRINO DOCS est suspendu par l'administration.";
  } else if (effectiveStatus === 'expired') {
    blockReason =
      'Votre abonnement SANDRINO DOCS est expiré. Renouvelez votre formule pour continuer à générer des documents.';
  } else if (effectiveStatus === 'exhausted') {
    blockReason =
      "Vous avez utilisé tous vos crédits disponibles. Souscrivez une formule pour obtenir de nouveaux crédits.";
  }

  return {
    account: {
      ...account,
      status: account.status === 'suspended' ? 'suspended' : isExpired ? 'expired' : 'active',
    },
    effectiveStatus,
    canGenerate: effectiveStatus === 'active' && account.creditsAvailable > 0,
    blockReason,
    pendingOrders,
    transactions,
  };
}

async function upsertAccountToSupabase(account: MemberCreditAccount): Promise<void> {
  if (!isSupabaseAvailable() || !isValidUuid(account.userId)) return;
  const { error } = await supabase.from('member_credit_accounts').upsert({
    user_id: account.userId,
    user_email: account.userEmail || null,
    user_name: account.userName || null,
    plan_id: account.planId,
    plan_name: account.planName,
    status: account.status,
    credits_total: account.creditsTotal,
    credits_used: account.creditsUsed,
    credits_available: account.creditsAvailable,
    free_granted_once: account.freeGrantedOnce,
    activated_at: account.activatedAt,
    expires_at: account.expiresAt,
    suspended_reason: account.suspendedReason || null,
    updated_at: account.updatedAt,
  });
  if (error) {
    throw new Error(formatSupabaseWriteError(error, 'le compte crédits du membre'));
  }
}

async function insertCreditTxToSupabase(tx: CreditTransaction): Promise<void> {
  if (!isSupabaseAvailable() || !isValidUuid(tx.userId)) return;
  const { error } = await supabase.from('credit_transactions').insert({
    id: tx.id,
    user_id: tx.userId,
    user_email: tx.userEmail || null,
    user_name: tx.userName || null,
    type: tx.type,
    amount: tx.amount,
    balance_after: tx.balanceAfter,
    plan_id: tx.planId || null,
    plan_name: tx.planName || null,
    order_number: tx.orderNumber || null,
    document_id: tx.documentId || null,
    document_title: tx.documentTitle || null,
    reason: tx.reason,
    actor_email: tx.actorEmail || null,
    created_at: tx.createdAt,
  });
  if (error) {
    throw new Error(formatSupabaseWriteError(error, 'le journal des crédits'));
  }
}

async function upsertSubscriptionToSupabase(params: {
  userId: string;
  planId: string;
  planName: string;
  price: number;
  status: DocSubscriptionStatus;
  startDate: string;
  expiryDate: string | null;
  features: string[];
}): Promise<void> {
  if (!isSupabaseAvailable() || !isValidUuid(params.userId)) return;
  const mappedSubStatus =
    params.status === 'suspended'
      ? 'cancelled'
      : params.status === 'expired'
      ? 'expired'
      : 'active';
  await supabase.from('subscriptions').upsert(
    {
      user_id: params.userId,
      plan_id: params.planId,
      plan_name: params.planName,
      price: params.price,
      status: mappedSubStatus,
      start_date: params.startDate,
      expiry_date: params.expiryDate,
      features: params.features,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
}

async function getAuthoritativeAccountAndTxs(
  userId: string,
  userEmail?: string,
  userName?: string
): Promise<{ account: MemberCreditAccount; transactions: CreditTransaction[] }> {
  const [{ data: accRow }, { data: txRows }] = await Promise.all([
    supabase.from('member_credit_accounts').select('*').eq('user_id', userId).maybeSingle(),
    supabase
      .from('credit_transactions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  const now = new Date().toISOString();
  const account: MemberCreditAccount = accRow
    ? {
        ...mapAccountRow(accRow),
        userEmail: accRow.user_email || userEmail,
        userName: accRow.user_name || userName,
      }
    : {
        userId,
        userEmail,
        userName,
        planId: 'free',
        planName: 'Offre gratuite',
        status: 'active',
        creditsTotal: 1,
        creditsUsed: 0,
        creditsAvailable: 1,
        freeGrantedOnce: true,
        activatedAt: now,
        expiresAt: null,
        updatedAt: now,
      };

  const transactions = Array.isArray(txRows) ? txRows.map(mapCreditTxRow) : [];
  return { account, transactions };
}

function buildPlanDbPayloads(plan: SubscriptionPlan) {
  const basePayload = {
    id: plan.id,
    name: plan.name,
    price: plan.price,
    credits: plan.credits,
    validity_days: plan.validityDays,
    is_single_use: Boolean(plan.isSingleUse),
    is_active: Boolean(plan.isActive),
    description: plan.description,
    billing_cycle: plan.billingCycle,
    features: plan.features,
    is_highlighted: Boolean(plan.isHighlighted),
    sort_order: plan.sortOrder || 1,
    updated_at: new Date().toISOString(),
  };
  const fullPayload = {
    ...basePayload,
    external_payment_url: plan.externalPaymentUrl || null,
  };
  return { basePayload, fullPayload };
}

async function upsertPlanRowsToSupabase(plans: SubscriptionPlan[]): Promise<void> {
  if (plans.length === 0) return;
  const payloads = plans.map(buildPlanDbPayloads);
  const { error } = await supabase
    .from('subscription_plans')
    .upsert(payloads.map((p) => p.fullPayload));
  if (error) {
    const msg = String(error.message || '').toLowerCase();
    const isMissingOptionalCol =
      error.code === '42703' ||
      error.code === 'PGRST204' ||
      msg.includes('external_payment_url');
    if (isMissingOptionalCol) {
      const retry = await supabase
        .from('subscription_plans')
        .upsert(payloads.map((p) => p.basePayload));
      if (retry.error) {
        throw new Error(formatSupabaseWriteError(retry.error, "cette formule d'abonnement"));
      }
    } else {
      throw new Error(formatSupabaseWriteError(error, "cette formule d'abonnement"));
    }
  }
}

async function ensurePlansSeededInSupabase(excludePlanId?: string): Promise<void> {
  if (!isSupabaseAvailable()) return;

  const [{ data: existingRows, error: listErr }, { data: initRow, error: initErr }] =
    await Promise.all([
      supabase.from('subscription_plans').select('id'),
      supabase
        .from('payment_settings')
        .select('settings')
        .eq('id', PLANS_INIT_SETTINGS_ID)
        .maybeSingle(),
    ]);

  if (listErr) {
    throw new Error(formatSupabaseWriteError(listErr, "les formules d'abonnement"));
  }
  if (initErr) {
    throw new Error(formatSupabaseWriteError(initErr, "la configuration des formules d'abonnement"));
  }

  const existingIds = new Set((existingRows || []).map((r: any) => String(r.id)));
  const initialized = Boolean((initRow?.settings as any)?.initialized);

  if (!initialized) {
    const serverAndLocal = new Map<string, SubscriptionPlan>();
    SUBSCRIPTION_PLANS.forEach((p) => serverAndLocal.set(p.id, p));
    readLocalPlans().forEach((p) => {
      if (p?.id && !serverAndLocal.has(p.id)) serverAndLocal.set(p.id, p);
    });
    const toSeed = Array.from(serverAndLocal.values()).filter(
      (p) => (p.id === 'free' || p.id !== excludePlanId) && !existingIds.has(p.id)
    );
    if (toSeed.length > 0) {
      await upsertPlanRowsToSupabase(toSeed);
    }
    return;
  }

  // 'free' plan cannot be deleted; self-heal if it was missing from an earlier unseeded upsert
  if (!existingIds.has('free')) {
    const freePlan = SUBSCRIPTION_PLANS.find((p) => p.id === 'free');
    if (freePlan) {
      await upsertPlanRowsToSupabase([freePlan]);
    }
  }
}

export const subscriptionService = {
  getLocalPlansSync(): SubscriptionPlan[] {
    return readLocalPlans();
  },

  async getAllPlans(includeInactive = false, adminEmail?: string): Promise<SubscriptionPlan[]> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const [{ data, error }, { data: initRow }, extraLinks] = await Promise.all([
          supabase
            .from('subscription_plans')
            .select('*')
            .order('sort_order', { ascending: true }),
          supabase
            .from('payment_settings')
            .select('settings')
            .eq('id', PLANS_INIT_SETTINGS_ID)
            .maybeSingle(),
          fetchExternalPaymentLinks(),
        ]);

        const initialized = Boolean((initRow?.settings as any)?.initialized);
        if (!error && Array.isArray(data) && (data.length > 0 || initialized)) {
          const mapped = data.map((row) => mapPlanRow(row, extraLinks.plans));
          writeLocalPlans(mapped.filter((p) => p.isActive !== false));
          return includeInactive ? mapped : mapped.filter((p) => p.isActive !== false);
        }
      } catch {
        // fallback below
      }
    }

    try {
      const params = new URLSearchParams();
      if (includeInactive && adminEmail) {
        params.set('includeInactive', 'true');
        params.set('adminEmail', adminEmail);
      }
      const url = `/api/subscriptions${params.toString() ? `?${params.toString()}` : ''}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          const items = json.items as SubscriptionPlan[];
          if (!includeInactive) {
            writeLocalPlans(items);
          }
          return items;
        }
      }
    } catch {
      // fallback below
    }

    const fallback = readLocalPlans();
    return includeInactive ? fallback : fallback.filter((p) => p.isActive !== false);
  },

  async savePlan(plan: SubscriptionPlan, adminEmail: string): Promise<SubscriptionPlan> {
    const cleanPlan: SubscriptionPlan = normalizeSubscriptionPlan({
      ...plan,
      externalPaymentUrl: sanitizeExternalPaymentUrl(plan.externalPaymentUrl),
    });
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured) {
      if (!ready || !isSupabaseAvailable()) {
        throw new Error(
          "Connexion à la base de données indisponible. Impossible d'enregistrer cette formule."
        );
      }

      await ensurePlansSeededInSupabase();
      await upsertPlanRowsToSupabase([cleanPlan]);

      await saveExternalPaymentLink(
        'plans',
        cleanPlan.id,
        cleanPlan.externalPaymentUrl,
        adminEmail
      );

      try {
        await supabase.from('payment_settings').upsert({
          id: PLANS_INIT_SETTINGS_ID,
          settings: { initialized: true },
          updated_at: new Date().toISOString(),
          updated_by: adminEmail,
        });
      } catch {
        // non-fatal
      }
    }

    try {
      const res = await fetch('/api/admin/subscription-plans', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail, plan: cleanPlan }),
      });
      await res.json().catch(() => null);
    } catch {
      // fallback local update below
    }

    if (ready && isSupabaseAvailable()) {
      try {
        const allRemote = await this.getAllPlans(true, adminEmail);
        writeLocalPlans(allRemote.filter((p) => p.isActive !== false));
        return allRemote.find((p) => p.id === cleanPlan.id) || cleanPlan;
      } catch {
        // fallback below
      }
    }

    const current = readLocalPlans();
    const exists = current.some((p) => p.id === cleanPlan.id);
    const updated = exists
      ? current.map((p) => (p.id === cleanPlan.id ? cleanPlan : p))
      : [...current, cleanPlan];
    writeLocalPlans(updated.filter((p) => p.isActive !== false));
    return cleanPlan;
  },

  async deletePlan(planId: string, adminEmail: string): Promise<void> {
    if (planId === 'free') {
      throw new Error("La formule gratuite par défaut ne peut pas être supprimée.");
    }
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured) {
      if (!ready || !isSupabaseAvailable()) {
        throw new Error(
          'Connexion à la base de données indisponible. Impossible de supprimer cette formule.'
        );
      }

      await ensurePlansSeededInSupabase(planId);

      const { error } = await supabase.from('subscription_plans').delete().eq('id', planId);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, "la suppression de cette formule"));
      }

      await saveExternalPaymentLink('plans', planId, undefined, adminEmail);

      try {
        await supabase.from('payment_settings').upsert({
          id: PLANS_INIT_SETTINGS_ID,
          settings: { initialized: true },
          updated_at: new Date().toISOString(),
          updated_by: adminEmail,
        });
      } catch {
        // non-fatal
      }

      try {
        await fetch(
          `/api/admin/subscription-plans/${encodeURIComponent(planId)}?adminEmail=${encodeURIComponent(adminEmail)}`,
          { method: 'DELETE' }
        );
      } catch {
        // non-fatal
      }

      try {
        const allRemote = await this.getAllPlans(true, adminEmail);
        writeLocalPlans(allRemote.filter((p) => p.isActive !== false));
        return;
      } catch {
        // fallback below
      }
    }

    try {
      await fetch(
        `/api/admin/subscription-plans/${encodeURIComponent(planId)}?adminEmail=${encodeURIComponent(adminEmail)}`,
        { method: 'DELETE' }
      );
    } catch {
      // non-fatal
    }

    const updated = readLocalPlans().filter((p) => p.id !== planId);
    writeLocalPlans(updated);
  },

  async getMemberCreditSummary(
    userId: string,
    userEmail?: string,
    userName?: string
  ): Promise<MemberCreditSummary | null> {
    if (!userId) return null;
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      try {
        const [{ data: accRow, error: accErr }, { data: txRows }, { data: orderRows }] =
          await Promise.all([
            supabase
              .from('member_credit_accounts')
              .select('*')
              .eq('user_id', userId)
              .maybeSingle(),
            supabase
              .from('credit_transactions')
              .select('*')
              .eq('user_id', userId)
              .order('created_at', { ascending: false })
              .limit(40),
            supabase
              .from('orders')
              .select('*')
              .eq('user_id', userId)
              .in('payment_status', ['pending_payment', 'payment_declared'])
              .order('created_at', { ascending: false }),
          ]);

        if (!accErr && accRow) {
          const account = mapAccountRow(accRow);
          const transactions = Array.isArray(txRows) ? txRows.map(mapCreditTxRow) : [];
          const pendingOrders: PendingSubscriptionOrder[] = (orderRows || [])
            .filter((o: any) => Array.isArray(o.items) && o.items.some((i: any) => i.type === 'subscription'))
            .map((o: any) => {
              const subItem = o.items.find((i: any) => i.type === 'subscription');
              return {
                orderId: o.id,
                orderNumber: o.order_number,
                userId: o.user_id,
                userEmail: o.user_email || userEmail,
                userName: o.user_name || userName,
                planId: subItem?.id || 'docs-standard',
                planName: subItem?.title || 'Abonnement SANDRINO DOCS',
                amount: Number(o.total_amount) || 0,
                paymentMethod: o.payment_method || undefined,
                status: 'pending' as const,
                createdAt: o.created_at,
              };
            });

          return buildSummaryFromAccount(account, transactions, pendingOrders);
        }
      } catch {
        // fallback to API below
      }
    }

    try {
      const params = new URLSearchParams({ userId });
      if (userEmail) params.set('userEmail', userEmail);
      if (userName) params.set('userName', userName);
      const res = await fetch(`/api/docs-credits/me?${params.toString()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json?.summary) {
          return json.summary as MemberCreditSummary;
        }
      }
    } catch {
      // ignore network error
    }
    return null;
  },

  async registerPendingSubscriptionOrder(params: {
    orderId: string;
    orderNumber: string;
    userId: string;
    userEmail?: string;
    userName?: string;
    planId: string;
    amount: number;
    paymentMethod?: string;
  }): Promise<void> {
    try {
      await fetch('/api/docs-credits/pending-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      dispatchCreditsUpdated();
    } catch {
      // non-fatal
    }
  },

  async activateFromValidatedOrder(params: {
    adminEmail: string;
    orderId: string;
    orderNumber: string;
    userId: string;
    userEmail?: string;
    userName?: string;
    planId: string;
  }): Promise<{ alreadyActivated: boolean; summary: MemberCreditSummary }> {
    const ready = await ensureSupabaseReady(true);

    if (ready && isSupabaseAvailable() && isValidUuid(params.userId)) {
      const { data: existingAct } = await supabase
        .from('subscription_order_activations')
        .select('*')
        .eq('order_number', params.orderNumber)
        .maybeSingle();

      const plans = await this.getAllPlans(true, params.adminEmail);
      const plan =
        plans.find((p) => p.id === params.planId) ||
        SUBSCRIPTION_PLANS.find((p) => p.id === params.planId) ||
        SUBSCRIPTION_PLANS[2];

      const { account: currentAcc, transactions } = await getAuthoritativeAccountAndTxs(
        params.userId,
        params.userEmail,
        params.userName
      );

      if (existingAct) {
        return {
          alreadyActivated: true,
          summary: buildSummaryFromAccount(currentAcc, transactions, []),
        };
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const baseMs =
        currentAcc.expiresAt && new Date(currentAcc.expiresAt).getTime() > now.getTime()
          ? new Date(currentAcc.expiresAt).getTime()
          : now.getTime();
      const expiresAt = plan.validityDays
        ? new Date(baseMs + plan.validityDays * 86400000).toISOString()
        : null;

      const nextAccount: MemberCreditAccount = {
        ...currentAcc,
        userEmail: params.userEmail || currentAcc.userEmail,
        userName: params.userName || currentAcc.userName,
        planId: plan.id,
        planName: plan.name,
        status: 'active',
        creditsTotal: currentAcc.creditsTotal + plan.credits,
        creditsAvailable: currentAcc.creditsAvailable + plan.credits,
        activatedAt: nowIso,
        expiresAt,
        suspendedReason: undefined,
        updatedAt: nowIso,
      };

      const tx: CreditTransaction = {
        id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: params.userId,
        userEmail: nextAccount.userEmail,
        userName: nextAccount.userName,
        type: 'purchase_activation',
        amount: plan.credits,
        balanceAfter: nextAccount.creditsAvailable,
        planId: plan.id,
        planName: plan.name,
        orderNumber: params.orderNumber,
        reason: `Activation suite au paiement validé (${plan.name}, commande ${params.orderNumber})`,
        actorEmail: params.adminEmail,
        createdAt: nowIso,
      };

      await upsertAccountToSupabase(nextAccount);
      await insertCreditTxToSupabase(tx);
      await supabase.from('subscription_order_activations').upsert({
        order_number: params.orderNumber,
        order_id: params.orderId,
        user_id: params.userId,
        plan_id: plan.id,
        credits_granted: plan.credits,
        activated_by: params.adminEmail,
        activated_at: nowIso,
      });
      await upsertSubscriptionToSupabase({
        userId: params.userId,
        planId: plan.id,
        planName: plan.name,
        price: plan.price,
        status: 'active',
        startDate: nowIso,
        expiryDate: expiresAt,
        features: plan.features,
      });

      // Synchronisation non bloquante avec le cache /api
      fetch('/api/admin/docs-subscriptions/activate-from-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      }).catch(() => {});

      dispatchCreditsUpdated();
      return {
        alreadyActivated: false,
        summary: buildSummaryFromAccount(nextAccount, [tx, ...transactions], []),
      };
    }

    const res = await fetch('/api/admin/docs-subscriptions/activate-from-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || "Impossible d'activer l'abonnement après paiement.");
    }

    dispatchCreditsUpdated();
    return {
      alreadyActivated: Boolean(json.alreadyActivated),
      summary: json.summary as MemberCreditSummary,
    };
  },

  async rejectSubscriptionOrder(orderNumber: string, adminEmail: string): Promise<void> {
    const ready = await ensureSupabaseReady(true);
    if (ready && isSupabaseAvailable() && orderNumber) {
      const { error } = await supabase
        .from('orders')
        .update({
          status: 'Rejetee',
          payment_status: 'rejected',
        })
        .eq('order_number', orderNumber);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'le refus de cette commande abonnement'));
      }
    }

    try {
      await fetch('/api/admin/docs-subscriptions/reject-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNumber, adminEmail }),
      });
      dispatchCreditsUpdated();
    } catch {
      // ignore cache sync error
    }
  },

  async getAdminSubscriptionsOverview(
    adminEmail: string
  ): Promise<AdminDocsSubscriptionsOverview | null> {
    if (!adminEmail) return null;
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const [plans, { data: accRows, error: accErr }, { data: txRows }, { data: orderRows }] =
          await Promise.all([
            this.getAllPlans(true, adminEmail),
            supabase
              .from('member_credit_accounts')
              .select('*')
              .order('updated_at', { ascending: false }),
            supabase
              .from('credit_transactions')
              .select('*')
              .order('created_at', { ascending: false })
              .limit(200),
            supabase
              .from('orders')
              .select('*')
              .in('payment_status', ['pending_payment', 'payment_declared'])
              .order('created_at', { ascending: false }),
          ]);

        if (!accErr) {
          const accounts = Array.isArray(accRows) ? accRows.map(mapAccountRow) : [];
          const transactions = Array.isArray(txRows) ? txRows.map(mapCreditTxRow) : [];
          const pendingOrders: PendingSubscriptionOrder[] = (orderRows || [])
            .filter((o: any) => Array.isArray(o.items) && o.items.some((i: any) => i.type === 'subscription'))
            .map((o: any) => {
              const subItem = o.items.find((i: any) => i.type === 'subscription');
              return {
                orderId: o.id,
                orderNumber: o.order_number,
                userId: o.user_id,
                userEmail: o.user_email || undefined,
                userName: o.user_name || undefined,
                planId: subItem?.id || 'docs-standard',
                planName: subItem?.title || 'Abonnement SANDRINO DOCS',
                amount: Number(o.total_amount) || 0,
                paymentMethod: o.payment_method || undefined,
                status: 'pending' as const,
                createdAt: o.created_at,
              };
            });

          return {
            plans,
            accounts,
            pendingOrders,
            transactions,
          };
        }
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch(
        `/api/admin/docs-subscriptions?adminEmail=${encodeURIComponent(adminEmail)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json?.overview) {
          return json.overview as AdminDocsSubscriptionsOverview;
        }
      }
    } catch {
      // ignore
    }
    return null;
  },

  async adjustMemberCredits(params: {
    adminEmail: string;
    userId: string;
    userEmail?: string;
    userName?: string;
    delta: number;
    reason: string;
  }): Promise<MemberCreditSummary> {
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured) {
      if (!ready || !isSupabaseAvailable()) {
        throw new Error(
          "Connexion à la base de données indisponible. Impossible d'ajuster les crédits."
        );
      }

      if (isValidUuid(params.userId)) {
        const { account, transactions } = await getAuthoritativeAccountAndTxs(
          params.userId,
          params.userEmail,
          params.userName
        );
        const nowIso = new Date().toISOString();
        const nextAvailable = Math.max(0, account.creditsAvailable + params.delta);
        const nextTotal =
          params.delta > 0 ? account.creditsTotal + params.delta : account.creditsTotal;

        const nextAccount: MemberCreditAccount = {
          ...account,
          creditsTotal: nextTotal,
          creditsAvailable: nextAvailable,
          updatedAt: nowIso,
        };

        const tx: CreditTransaction = {
          id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: params.userId,
          userEmail: nextAccount.userEmail,
          userName: nextAccount.userName,
          type: params.delta >= 0 ? 'admin_add' : 'admin_deduct',
          amount: params.delta,
          balanceAfter: nextAvailable,
          planId: nextAccount.planId,
          planName: nextAccount.planName,
          reason: params.reason,
          actorEmail: params.adminEmail,
          createdAt: nowIso,
        };

        await upsertAccountToSupabase(nextAccount);
        await insertCreditTxToSupabase(tx);

        fetch('/api/admin/docs-credits/adjust', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        }).catch(() => {});

        dispatchCreditsUpdated();
        return buildSummaryFromAccount(nextAccount, [tx, ...transactions], []);
      }
    }

    const res = await fetch('/api/admin/docs-credits/adjust', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.summary) {
      throw new Error(json?.error || "Impossible d'ajuster les crédits du membre.");
    }
    dispatchCreditsUpdated();
    return json.summary as MemberCreditSummary;
  },

  async setMemberSubscriptionStatus(params: {
    adminEmail: string;
    userId: string;
    userEmail?: string;
    userName?: string;
    status: DocSubscriptionStatus;
    reason: string;
  }): Promise<MemberCreditSummary> {
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured) {
      if (!ready || !isSupabaseAvailable()) {
        throw new Error(
          'Connexion à la base de données indisponible. Impossible de modifier le statut.'
        );
      }

      if (isValidUuid(params.userId)) {
        const { account, transactions } = await getAuthoritativeAccountAndTxs(
          params.userId,
          params.userEmail,
          params.userName
        );
        const nowIso = new Date().toISOString();
        const nextAccount: MemberCreditAccount = {
          ...account,
          status: params.status,
          suspendedReason: params.status === 'suspended' ? params.reason : undefined,
          updatedAt: nowIso,
        };

        const tx: CreditTransaction = {
          id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: params.userId,
          userEmail: nextAccount.userEmail,
          userName: nextAccount.userName,
          type: params.status === 'suspended' ? 'suspend' : 'reactivate',
          amount: 0,
          balanceAfter: nextAccount.creditsAvailable,
          planId: nextAccount.planId,
          planName: nextAccount.planName,
          reason: params.reason,
          actorEmail: params.adminEmail,
          createdAt: nowIso,
        };

        await upsertAccountToSupabase(nextAccount);
        await insertCreditTxToSupabase(tx);

        fetch('/api/admin/docs-subscriptions/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        }).catch(() => {});

        dispatchCreditsUpdated();
        return buildSummaryFromAccount(nextAccount, [tx, ...transactions], []);
      }
    }

    const res = await fetch('/api/admin/docs-subscriptions/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.summary) {
      throw new Error(json?.error || 'Impossible de modifier le statut de l’abonnement.');
    }
    dispatchCreditsUpdated();
    return json.summary as MemberCreditSummary;
  },

  async extendMemberSubscription(params: {
    adminEmail: string;
    userId: string;
    userEmail?: string;
    userName?: string;
    extraDays: number;
    reason: string;
  }): Promise<MemberCreditSummary> {
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured) {
      if (!ready || !isSupabaseAvailable()) {
        throw new Error(
          "Connexion à la base de données indisponible. Impossible de prolonger l'abonnement."
        );
      }

      if (isValidUuid(params.userId)) {
        const { account, transactions } = await getAuthoritativeAccountAndTxs(
          params.userId,
          params.userEmail,
          params.userName
        );
        const now = new Date();
        const nowIso = now.toISOString();
        const baseMs =
          account.expiresAt && new Date(account.expiresAt).getTime() > now.getTime()
            ? new Date(account.expiresAt).getTime()
            : now.getTime();
        const nextExpiry = new Date(
          baseMs + Math.max(1, params.extraDays) * 86400000
        ).toISOString();

        const nextAccount: MemberCreditAccount = {
          ...account,
          status: 'active',
          expiresAt: nextExpiry,
          suspendedReason: undefined,
          updatedAt: nowIso,
        };

        const tx: CreditTransaction = {
          id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: params.userId,
          userEmail: nextAccount.userEmail,
          userName: nextAccount.userName,
          type: 'admin_extend',
          amount: 0,
          balanceAfter: nextAccount.creditsAvailable,
          planId: nextAccount.planId,
          planName: nextAccount.planName,
          reason: `Prolongation de +${params.extraDays} jour(s) : ${params.reason}`,
          actorEmail: params.adminEmail,
          createdAt: nowIso,
        };

        await upsertAccountToSupabase(nextAccount);
        await insertCreditTxToSupabase(tx);

        fetch('/api/admin/docs-subscriptions/extend', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        }).catch(() => {});

        dispatchCreditsUpdated();
        return buildSummaryFromAccount(nextAccount, [tx, ...transactions], []);
      }
    }

    const res = await fetch('/api/admin/docs-subscriptions/extend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.summary) {
      throw new Error(json?.error || "Impossible de prolonger l'abonnement.");
    }
    dispatchCreditsUpdated();
    return json.summary as MemberCreditSummary;
  },

  async renewMemberSubscription(params: {
    adminEmail: string;
    userId: string;
    userEmail?: string;
    userName?: string;
    planId?: string;
    reason: string;
  }): Promise<MemberCreditSummary> {
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured) {
      if (!ready || !isSupabaseAvailable()) {
        throw new Error(
          "Connexion à la base de données indisponible. Impossible de renouveler l'abonnement."
        );
      }

      if (isValidUuid(params.userId)) {
        const [{ account, transactions }, plans] = await Promise.all([
          getAuthoritativeAccountAndTxs(params.userId, params.userEmail, params.userName),
          this.getAllPlans(true, params.adminEmail),
        ]);
        const targetPlanId = params.planId || account.planId || 'docs-standard';
        const plan =
          plans.find((p) => p.id === targetPlanId) ||
          SUBSCRIPTION_PLANS.find((p) => p.id === targetPlanId) ||
          SUBSCRIPTION_PLANS[2];

        const now = new Date();
        const nowIso = now.toISOString();
        const nextExpiry = plan.validityDays
          ? new Date(now.getTime() + plan.validityDays * 86400000).toISOString()
          : null;

        const nextAccount: MemberCreditAccount = {
          ...account,
          planId: plan.id,
          planName: plan.name,
          status: 'active',
          creditsTotal: account.creditsTotal + plan.credits,
          creditsAvailable: account.creditsAvailable + plan.credits,
          activatedAt: nowIso,
          expiresAt: nextExpiry,
          suspendedReason: undefined,
          updatedAt: nowIso,
        };

        const tx: CreditTransaction = {
          id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: params.userId,
          userEmail: nextAccount.userEmail,
          userName: nextAccount.userName,
          type: 'admin_renew',
          amount: plan.credits,
          balanceAfter: nextAccount.creditsAvailable,
          planId: plan.id,
          planName: plan.name,
          reason: `Renouvellement (${plan.name}) : ${params.reason}`,
          actorEmail: params.adminEmail,
          createdAt: nowIso,
        };

        await upsertAccountToSupabase(nextAccount);
        await insertCreditTxToSupabase(tx);
        await upsertSubscriptionToSupabase({
          userId: params.userId,
          planId: plan.id,
          planName: plan.name,
          price: plan.price,
          status: 'active',
          startDate: nowIso,
          expiryDate: nextExpiry,
          features: plan.features,
        });

        fetch('/api/admin/docs-subscriptions/renew', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        }).catch(() => {});

        dispatchCreditsUpdated();
        return buildSummaryFromAccount(nextAccount, [tx, ...transactions], []);
      }
    }

    const res = await fetch('/api/admin/docs-subscriptions/renew', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.summary) {
      throw new Error(json?.error || "Impossible de renouveler l'abonnement.");
    }
    dispatchCreditsUpdated();
    return json.summary as MemberCreditSummary;
  },

  async activateMemberPlanManually(params: {
    adminEmail: string;
    userId: string;
    userEmail?: string;
    userName?: string;
    planId: string;
    reason: string;
  }): Promise<MemberCreditSummary> {
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured) {
      if (!ready || !isSupabaseAvailable()) {
        throw new Error(
          "Connexion à la base de données indisponible. Impossible d'activer manuellement la formule."
        );
      }

      if (isValidUuid(params.userId)) {
        const [{ account, transactions }, plans] = await Promise.all([
          getAuthoritativeAccountAndTxs(params.userId, params.userEmail, params.userName),
          this.getAllPlans(true, params.adminEmail),
        ]);
        const plan =
          plans.find((p) => p.id === params.planId) ||
          SUBSCRIPTION_PLANS.find((p) => p.id === params.planId) ||
          SUBSCRIPTION_PLANS[2];

        const now = new Date();
        const nowIso = now.toISOString();
        const nextExpiry = plan.validityDays
          ? new Date(now.getTime() + plan.validityDays * 86400000).toISOString()
          : null;

        const nextAccount: MemberCreditAccount = {
          ...account,
          planId: plan.id,
          planName: plan.name,
          status: 'active',
          creditsTotal: account.creditsTotal + plan.credits,
          creditsAvailable: account.creditsAvailable + plan.credits,
          activatedAt: nowIso,
          expiresAt: nextExpiry,
          suspendedReason: undefined,
          updatedAt: nowIso,
        };

        const tx: CreditTransaction = {
          id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: params.userId,
          userEmail: nextAccount.userEmail,
          userName: nextAccount.userName,
          type: 'admin_activate',
          amount: plan.credits,
          balanceAfter: nextAccount.creditsAvailable,
          planId: plan.id,
          planName: plan.name,
          reason: `Activation manuelle (${plan.name}) : ${params.reason}`,
          actorEmail: params.adminEmail,
          createdAt: nowIso,
        };

        await upsertAccountToSupabase(nextAccount);
        await insertCreditTxToSupabase(tx);
        await upsertSubscriptionToSupabase({
          userId: params.userId,
          planId: plan.id,
          planName: plan.name,
          price: plan.price,
          status: 'active',
          startDate: nowIso,
          expiryDate: nextExpiry,
          features: plan.features,
        });

        fetch('/api/admin/docs-subscriptions/activate-manual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        }).catch(() => {});

        dispatchCreditsUpdated();
        return buildSummaryFromAccount(nextAccount, [tx, ...transactions], []);
      }
    }

    const res = await fetch('/api/admin/docs-subscriptions/activate-manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.summary) {
      throw new Error(json?.error || "Impossible d'activer manuellement l'abonnement.");
    }
    dispatchCreditsUpdated();
    return json.summary as MemberCreditSummary;
  },

  async submitDocsPayment(params: {
    orderNumber?: string;
    userId: string;
    userEmail?: string;
    userName?: string;
    payerName: string;
    senderPhone: string;
    planId: string;
    amountPaid: number;
    paymentMethod: DocsPaymentMethod;
    transactionRef: string;
    paymentDate: string;
    receiptFile?: File | null;
  }): Promise<DocsPaymentRequest> {
    const ready = await ensureSupabaseReady(true);

    let receiptBase64: string | undefined;
    let receiptFileName: string | undefined;
    let receiptMimeType: string | undefined;

    if (params.receiptFile) {
      receiptFileName = params.receiptFile.name;
      receiptMimeType = params.receiptFile.type;
      receiptBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Impossible de lire la capture du reçu.'));
        reader.readAsDataURL(params.receiptFile as File);
      });
    }

    const res = await fetch('/api/docs-payments/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderNumber: params.orderNumber,
        userId: params.userId,
        userEmail: params.userEmail,
        userName: params.userName,
        payerName: params.payerName,
        senderPhone: params.senderPhone,
        planId: params.planId,
        amountPaid: params.amountPaid,
        paymentMethod: params.paymentMethod,
        transactionRef: params.transactionRef,
        paymentDate: params.paymentDate,
        receiptBase64,
        receiptFileName,
        receiptMimeType,
      }),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.payment) {
      throw new Error(json?.error || "Impossible d'enregistrer votre demande de paiement.");
    }

    const payment = json.payment as DocsPaymentRequest;

    if (isSupabaseConfigured && isValidUuid(params.userId)) {
      if (!ready || !isSupabaseAvailable()) {
        throw new Error(
          'Connexion à la base de données indisponible. Impossible de finaliser cette demande.'
        );
      }

      const { error } = await supabase.from('docs_payment_requests').insert([
        {
          id: payment.id,
          order_number: payment.orderNumber,
          user_id: payment.userId,
          user_email: payment.userEmail || null,
          user_name: payment.userName || null,
          payer_name: payment.payerName,
          sender_phone: payment.senderPhone,
          plan_id: payment.planId,
          plan_name: payment.planName,
          credits_to_grant: payment.creditsToGrant,
          validity_days: payment.validityDays,
          amount_expected: payment.amountExpected,
          amount_paid: payment.amountPaid,
          payment_method: payment.paymentMethod,
          transaction_ref: payment.transactionRef,
          normalized_ref: payment.normalizedRef,
          payment_date: payment.paymentDate,
          has_receipt: payment.hasReceipt,
          receipt_file_name: payment.receiptFileName || null,
          status: 'pending',
          submitted_at: payment.submittedAt,
        },
      ]);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'cette demande de paiement'));
      }
    }

    dispatchCreditsUpdated();
    return payment;
  },

  async getMemberDocsPayments(userId: string): Promise<DocsPaymentRequest[]> {
    if (!userId) return [];
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable() && isValidUuid(userId)) {
      try {
        const { data, error } = await supabase
          .from('docs_payment_requests')
          .select('*')
          .eq('user_id', userId)
          .order('submitted_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          return data.map(mapDocsPaymentRow);
        }
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch(
        `/api/docs-payments/me?userId=${encodeURIComponent(userId)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && Array.isArray(json.items)) {
          return json.items as DocsPaymentRequest[];
        }
      }
    } catch {
      // ignore
    }
    return [];
  },

  async getAdminDocsPayments(adminEmail: string): Promise<AdminDocsPaymentsOverview | null> {
    if (!adminEmail) return null;
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase
          .from('docs_payment_requests')
          .select('*')
          .order('submitted_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          const items = data.map(mapDocsPaymentRow);
          const pendingCount = items.filter((i) => i.status === 'pending').length;
          const validatedItems = items.filter((i) => i.status === 'validated');
          const rejectedCount = items.filter((i) => i.status === 'rejected').length;
          const confirmedRevenue = validatedItems.reduce(
            (sum, i) => sum + (Number(i.amountPaid) || Number(i.amountExpected) || 0),
            0
          );
          return {
            items,
            pendingCount,
            validatedCount: validatedItems.length,
            rejectedCount,
            confirmedRevenue,
          };
        }
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch(
        `/api/admin/docs-payments?adminEmail=${encodeURIComponent(adminEmail)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json?.overview) {
          return json.overview as AdminDocsPaymentsOverview;
        }
      }
    } catch {
      // ignore
    }
    return null;
  },

  async validateAdminDocsPayment(
    paymentId: string,
    adminEmail: string
  ): Promise<{
    alreadyValidated: boolean;
    payment: DocsPaymentRequest;
    summary: MemberCreditSummary;
    plan: SubscriptionPlan;
  }> {
    const ready = await ensureSupabaseReady(true);

    if (ready && isSupabaseAvailable()) {
      const { data: row, error: fetchErr } = await supabase
        .from('docs_payment_requests')
        .select('*')
        .eq('id', paymentId)
        .maybeSingle();

      if (fetchErr) {
        throw new Error(formatSupabaseWriteError(fetchErr, 'la lecture de ce paiement'));
      }

      if (row) {
        const currentPayment = mapDocsPaymentRow(row);
        const plans = await this.getAllPlans(true, adminEmail);
        const plan =
          plans.find((p) => p.id === currentPayment.planId) ||
          SUBSCRIPTION_PLANS.find((p) => p.id === currentPayment.planId) ||
          SUBSCRIPTION_PLANS[2];

        const { account, transactions } = await getAuthoritativeAccountAndTxs(
          currentPayment.userId,
          currentPayment.userEmail,
          currentPayment.userName
        );

        if (currentPayment.status === 'validated') {
          return {
            alreadyValidated: true,
            payment: currentPayment,
            summary: buildSummaryFromAccount(account, transactions, []),
            plan,
          };
        }

        const now = new Date();
        const nowIso = now.toISOString();
        const receiptNumber =
          currentPayment.receiptNumber ||
          `REC-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-${Date.now()
            .toString(36)
            .toUpperCase()
            .slice(-5)}`;

        const creditsGranted = currentPayment.creditsToGrant || plan.credits;
        const baseMs =
          account.expiresAt && new Date(account.expiresAt).getTime() > now.getTime()
            ? new Date(account.expiresAt).getTime()
            : now.getTime();
        const validity = currentPayment.validityDays ?? plan.validityDays;
        const nextExpiry = validity
          ? new Date(baseMs + validity * 86400000).toISOString()
          : null;

        const { error: updErr } = await supabase
          .from('docs_payment_requests')
          .update({
            status: 'validated',
            validated_at: nowIso,
            validated_by: adminEmail,
            receipt_number: receiptNumber,
          })
          .eq('id', paymentId);
        if (updErr) {
          throw new Error(formatSupabaseWriteError(updErr, 'la validation de ce paiement'));
        }

        const nextAccount: MemberCreditAccount = {
          ...account,
          planId: plan.id,
          planName: plan.name,
          status: 'active',
          creditsTotal: account.creditsTotal + creditsGranted,
          creditsAvailable: account.creditsAvailable + creditsGranted,
          activatedAt: nowIso,
          expiresAt: nextExpiry,
          suspendedReason: undefined,
          updatedAt: nowIso,
        };

        const tx: CreditTransaction = {
          id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: currentPayment.userId,
          userEmail: currentPayment.userEmail || account.userEmail,
          userName: currentPayment.userName || account.userName,
          type: 'purchase_activation',
          amount: creditsGranted,
          balanceAfter: nextAccount.creditsAvailable,
          planId: plan.id,
          planName: plan.name,
          orderNumber: currentPayment.orderNumber,
          reason: `Paiement Mobile Money validé (${currentPayment.paymentMethod}, réf. ${currentPayment.transactionRef})`,
          actorEmail: adminEmail,
          createdAt: nowIso,
        };

        await upsertAccountToSupabase(nextAccount);
        await insertCreditTxToSupabase(tx);
        await upsertSubscriptionToSupabase({
          userId: currentPayment.userId,
          planId: plan.id,
          planName: plan.name,
          price: plan.price,
          status: 'active',
          startDate: nowIso,
          expiryDate: nextExpiry,
          features: plan.features,
        });

        fetch(`/api/admin/docs-payments/${encodeURIComponent(paymentId)}/validate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ adminEmail }),
        }).catch(() => {});

        dispatchCreditsUpdated();
        return {
          alreadyValidated: false,
          payment: {
            ...currentPayment,
            status: 'validated',
            validatedAt: nowIso,
            validatedBy: adminEmail,
            receiptNumber,
          },
          summary: buildSummaryFromAccount(nextAccount, [tx, ...transactions], []),
          plan,
        };
      }
    }

    const res = await fetch(`/api/admin/docs-payments/${encodeURIComponent(paymentId)}/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.payment) {
      throw new Error(json?.error || 'Impossible de valider ce paiement.');
    }

    dispatchCreditsUpdated();
    return {
      alreadyValidated: Boolean(json.alreadyValidated),
      payment: json.payment as DocsPaymentRequest,
      summary: json.summary as MemberCreditSummary,
      plan: json.plan as SubscriptionPlan,
    };
  },

  async rejectAdminDocsPayment(
    paymentId: string,
    adminEmail: string,
    rejectionReason: string
  ): Promise<DocsPaymentRequest> {
    const ready = await ensureSupabaseReady(true);

    if (ready && isSupabaseAvailable()) {
      const { data: row } = await supabase
        .from('docs_payment_requests')
        .select('*')
        .eq('id', paymentId)
        .maybeSingle();

      if (row) {
        const nowIso = new Date().toISOString();
        const { error: updErr } = await supabase
          .from('docs_payment_requests')
          .update({
            status: 'rejected',
            validated_at: nowIso,
            validated_by: adminEmail,
            rejection_reason: rejectionReason,
          })
          .eq('id', paymentId);
        if (updErr) {
          throw new Error(formatSupabaseWriteError(updErr, 'le refus de ce paiement'));
        }

        fetch(`/api/admin/docs-payments/${encodeURIComponent(paymentId)}/reject`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ adminEmail, rejectionReason }),
        }).catch(() => {});

        dispatchCreditsUpdated();
        return {
          ...mapDocsPaymentRow(row),
          status: 'rejected',
          validatedAt: nowIso,
          validatedBy: adminEmail,
          rejectionReason,
        };
      }
    }

    const res = await fetch(`/api/admin/docs-payments/${encodeURIComponent(paymentId)}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail, rejectionReason }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.payment) {
      throw new Error(json?.error || 'Impossible de refuser ce paiement.');
    }

    dispatchCreditsUpdated();
    return json.payment as DocsPaymentRequest;
  },

  getDocsReceiptUrl(
    paymentId: string,
    auth: { adminEmail?: string; userId?: string }
  ): string {
    const params = new URLSearchParams();
    if (auth.adminEmail) params.set('adminEmail', auth.adminEmail);
    if (auth.userId) params.set('userId', auth.userId);
    return `/api/docs-payments/${encodeURIComponent(paymentId)}/receipt?${params.toString()}`;
  },

  getPaymentReceiptPdfUrl(
    paymentId: string,
    auth: { adminEmail?: string; userId?: string }
  ): string {
    const params = new URLSearchParams();
    if (auth.adminEmail) params.set('adminEmail', auth.adminEmail);
    if (auth.userId) params.set('userId', auth.userId);
    return `/api/docs-payments/${encodeURIComponent(paymentId)}/invoice-pdf?${params.toString()}`;
  },

  async downloadPaymentReceiptPdf(
    paymentId: string,
    auth: { adminEmail?: string; userId?: string },
    receiptNumber?: string
  ): Promise<void> {
    const url = this.getPaymentReceiptPdfUrl(paymentId, auth);
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      throw new Error(
        errJson?.error || 'Impossible de télécharger le reçu PDF officiel de ce paiement.'
      );
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `recu-${(receiptNumber || paymentId).replace(/[^A-Za-z0-9-_]/g, '_')}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  },

  async getUserSubscription(userId: string): Promise<UserSubscription> {
    const summary = await this.getMemberCreditSummary(userId);
    const plan =
      SUBSCRIPTION_PLANS.find((p) => p.id === summary?.account.planId) ||
      SUBSCRIPTION_PLANS[0];
    return {
      id: `sub-${userId}`,
      userId,
      planId: summary?.account.planId || 'free',
      planName: summary?.account.planName || 'Offre gratuite',
      price: plan.price,
      status: summary?.account.status === 'suspended' ? 'cancelled' : summary?.account.status || 'active',
      startDate: summary?.account.activatedAt || new Date().toISOString(),
      expiryDate: summary?.account.expiresAt || null,
      features: plan.features,
    };
  },
};
