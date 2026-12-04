import {
  supabase,
  isSupabaseAvailable,
  ensureSupabaseReady,
  formatSupabaseWriteError,
} from './supabase';
import {
  AdminDocsPaymentsOverview,
  AdminDocsSubscriptionsOverview,
  DocSubscriptionStatus,
  DocsPaymentMethod,
  DocsPaymentRequest,
  MemberCreditSummary,
  SUBSCRIPTION_PLANS,
  SubscriptionPlan,
  UserSubscription,
} from '../types/sandrino';

const LOCAL_PLANS_KEY = 'sandrino_subscription_plans_v2';

const isValidUuid = (id?: string | null): boolean =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

function readLocalPlans(): SubscriptionPlan[] {
  try {
    const raw = localStorage.getItem(LOCAL_PLANS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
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

export const subscriptionService = {
  async getAllPlans(includeInactive = false, adminEmail?: string): Promise<SubscriptionPlan[]> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase
          .from('subscription_plans')
          .select('*')
          .order('sort_order', { ascending: true });

        if (!error && Array.isArray(data) && data.length > 0) {
          const mapped: SubscriptionPlan[] = data.map((row: any) => ({
            id: row.id,
            name: row.name,
            price: Number(row.price) || 0,
            credits: typeof row.credits === 'number' ? row.credits : 1,
            validityDays: row.validity_days === null || row.validity_days === undefined ? null : Number(row.validity_days),
            isSingleUse: Boolean(row.is_single_use),
            isActive: row.is_active !== false,
            description: row.description || '',
            billingCycle: row.billing_cycle || '',
            features: Array.isArray(row.features) ? row.features : [],
            isHighlighted: Boolean(row.is_highlighted),
            sortOrder: Number(row.sort_order) || 1,
          }));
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
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase.from('subscription_plans').upsert({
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
      });
      if (error) {
        throw new Error(formatSupabaseWriteError(error, "cette formule d'abonnement"));
      }
    }

    try {
      const res = await fetch('/api/admin/subscription-plans', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail, plan }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok && Array.isArray(json.plans)) {
        writeLocalPlans(json.plans.filter((p: SubscriptionPlan) => p.isActive !== false));
        return (json.plan || plan) as SubscriptionPlan;
      }
    } catch {
      // fallback local update below
    }

    const current = readLocalPlans();
    const exists = current.some((p) => p.id === plan.id);
    const updated = exists ? current.map((p) => (p.id === plan.id ? plan : p)) : [...current, plan];
    writeLocalPlans(updated.filter((p) => p.isActive !== false));
    return plan;
  },

  async getMemberCreditSummary(
    userId: string,
    userEmail?: string,
    userName?: string
  ): Promise<MemberCreditSummary | null> {
    if (!userId) return null;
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
    const res = await fetch('/api/admin/docs-subscriptions/activate-from-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || "Impossible d'activer l'abonnement après paiement.");
    }

    if (isSupabaseAvailable() && isValidUuid(params.userId) && json.summary?.account) {
      const acc = json.summary.account;
      try {
        await supabase.from('subscriptions').upsert(
          {
            user_id: params.userId,
            plan_id: acc.planId,
            plan_name: acc.planName,
            price: json.plan?.price || 0,
            status: acc.status,
            start_date: acc.activatedAt,
            expiry_date: acc.expiresAt,
            features: json.plan?.features || [],
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );
      } catch {
        // non-fatal
      }
    }

    dispatchCreditsUpdated();
    return {
      alreadyActivated: Boolean(json.alreadyActivated),
      summary: json.summary as MemberCreditSummary,
    };
  },

  async rejectSubscriptionOrder(orderNumber: string, adminEmail: string): Promise<void> {
    try {
      await fetch('/api/admin/docs-subscriptions/reject-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNumber, adminEmail }),
      });
      dispatchCreditsUpdated();
    } catch {
      // ignore
    }
  },

  async getAdminSubscriptionsOverview(
    adminEmail: string
  ): Promise<AdminDocsSubscriptionsOverview | null> {
    if (!adminEmail) return null;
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

    if (isSupabaseAvailable() && isValidUuid(params.userId)) {
      try {
        await supabase.from('docs_payment_requests').insert([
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
      } catch {
        // non-fatal
      }
    }

    dispatchCreditsUpdated();
    return payment;
  },

  async getMemberDocsPayments(userId: string): Promise<DocsPaymentRequest[]> {
    if (!userId) return [];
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
    const res = await fetch(`/api/admin/docs-payments/${encodeURIComponent(paymentId)}/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.payment) {
      throw new Error(json?.error || 'Impossible de valider ce paiement.');
    }

    if (isSupabaseAvailable() && isValidUuid(json.payment.userId)) {
      try {
        await supabase
          .from('docs_payment_requests')
          .update({
            status: 'validated',
            validated_at: json.payment.validatedAt || new Date().toISOString(),
            validated_by: adminEmail,
          })
          .eq('id', json.payment.id);
      } catch {
        // non-fatal
      }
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
    const res = await fetch(`/api/admin/docs-payments/${encodeURIComponent(paymentId)}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail, rejectionReason }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok || !json?.payment) {
      throw new Error(json?.error || 'Impossible de refuser ce paiement.');
    }

    if (isSupabaseAvailable() && isValidUuid(json.payment.userId)) {
      try {
        await supabase
          .from('docs_payment_requests')
          .update({
            status: 'rejected',
            validated_at: json.payment.validatedAt || new Date().toISOString(),
            validated_by: adminEmail,
            rejection_reason: json.payment.rejectionReason || rejectionReason,
          })
          .eq('id', json.payment.id);
      } catch {
        // non-fatal
      }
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
