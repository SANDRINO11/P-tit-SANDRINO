import {
  supabase,
  isSupabaseConfigured,
  isSupabaseAvailable,
  ensureSupabaseReady,
  formatSupabaseWriteError,
} from './supabase';
import type {
  BlogArticle,
  ProductBundle,
  PromoCodeItem,
  ReviewItem,
} from '../types/sandrino';

const LOCAL_KEYS = {
  reviews: 'sandrino_reviews_cache',
  promos: 'sandrino_promos_cache',
  bundles: 'sandrino_bundles_cache',
  blog: 'sandrino_blog_cache',
};

const SUPABASE_IDS = {
  reviews: 'catalog_reviews',
  promos: 'promo_codes_config',
  bundles: 'catalog_bundles',
  blog: 'blog_articles_catalog',
};

function emitGrowthUpdate(): void {
  try {
    window.dispatchEvent(new CustomEvent('sandrino:growth-updated'));
  } catch {
    // ignore
  }
}

function readCache<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (parsed !== null && parsed !== undefined) return parsed as T;
    }
  } catch {
    // ignore
  }
  return fallback;
}

function writeCache<T>(key: string, value: T, emit = false): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
  if (emit) emitGrowthUpdate();
}

async function mirrorToSupabase(
  id: string,
  items: any[],
  adminEmail: string,
  options?: { strict?: boolean; label?: string }
): Promise<void> {
  const ready = await ensureSupabaseReady(true);
  if (!ready || !isSupabaseAvailable()) {
    if (options?.strict && isSupabaseConfigured) {
      throw new Error(
        formatSupabaseWriteError(new Error('Failed to fetch'), options.label || 'ces données')
      );
    }
    return;
  }
  const { error } = await supabase.from('payment_settings').upsert({
    id,
    settings: { items, initialized: true },
    updated_at: new Date().toISOString(),
    updated_by: adminEmail,
  });
  if (error && options?.strict) {
    throw new Error(formatSupabaseWriteError(error, options.label || 'ces données'));
  }
}

async function loadFromSupabase<T>(id: string): Promise<T[] | null> {
  const ready = await ensureSupabaseReady();
  if (!ready || !isSupabaseAvailable()) return null;
  try {
    const { data, error } = await supabase
      .from('payment_settings')
      .select('settings')
      .eq('id', id)
      .maybeSingle();
    if (!error && data?.settings && Array.isArray((data.settings as any).items)) {
      return (data.settings as any).items as T[];
    }
  } catch {
    // fallback below
  }
  return null;
}

function sortByDateDesc<T extends { createdAt?: string; publishedAt?: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const da = a.publishedAt || a.createdAt || '';
    const db = b.publishedAt || b.createdAt || '';
    return db.localeCompare(da);
  });
}

export const growthFeaturesService = {
  // ── REVIEWS ──────────────────────────────────────────────────────────────
  async listReviews(params?: {
    targetType?: 'product' | 'service';
    targetId?: string;
    includeHidden?: boolean;
    adminEmail?: string;
  }): Promise<ReviewItem[]> {
    const filterList = (source: ReviewItem[]) =>
      sortByDateDesc(
        source.filter((r) => {
          if (!params?.includeHidden && r.status !== 'approved') return false;
          if (params?.targetType && r.targetType !== params.targetType) return false;
          if (params?.targetId && r.targetId !== params.targetId) return false;
          return true;
        })
      );

    // Supabase is authoritative once initialized (prevents deleted reviews from reappearing on cold start)
    const remote = await loadFromSupabase<ReviewItem>(SUPABASE_IDS.reviews);
    if (remote !== null) {
      writeCache(LOCAL_KEYS.reviews, remote);
      return filterList(remote);
    }

    try {
      const qs = new URLSearchParams();
      if (params?.targetType) qs.set('targetType', params.targetType);
      if (params?.targetId) qs.set('targetId', params.targetId);
      if (params?.includeHidden) qs.set('includeHidden', '1');
      if (params?.adminEmail) qs.set('adminEmail', params.adminEmail);
      const res = await fetch(`/api/reviews?${qs.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          if (!params?.targetId && params?.includeHidden) {
            writeCache(LOCAL_KEYS.reviews, json.items);
          }
          return filterList(json.items as ReviewItem[]);
        }
      }
    } catch {
      // fallback below
    }

    return filterList(readCache<ReviewItem[]>(LOCAL_KEYS.reviews, []));
  },

  async submitReview(payload: {
    targetType: 'product' | 'service';
    targetId: string;
    userId: string;
    userName: string;
    rating: number;
    comment: string;
    verifiedPurchase: boolean;
  }): Promise<ReviewItem> {
    const res = await fetch('/api/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || "Impossible d'enregistrer votre avis.");
    }
    const item = json.item as ReviewItem;
    const base =
      (await loadFromSupabase<ReviewItem>(SUPABASE_IDS.reviews)) ??
      readCache<ReviewItem[]>(LOCAL_KEYS.reviews, []);
    const existsIdx = base.findIndex(
      (r) => r.id === item.id || (r.targetType === item.targetType && r.targetId === item.targetId && r.userId === item.userId)
    );
    const nextAll =
      existsIdx >= 0
        ? base.map((r, i) => (i === existsIdx ? item : r))
        : [item, ...base];
    writeCache(LOCAL_KEYS.reviews, nextAll, true);
    await mirrorToSupabase(SUPABASE_IDS.reviews, nextAll, 'member-review');
    return item;
  },

  async updateReviewStatus(
    id: string,
    status: 'approved' | 'hidden',
    adminEmail: string
  ): Promise<ReviewItem> {
    const res = await fetch(`/api/reviews/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, adminEmail }),
    });
    const json = await res.json().catch(() => null);
    const base =
      (await loadFromSupabase<ReviewItem>(SUPABASE_IDS.reviews)) ??
      (Array.isArray(json?.allItems) ? (json.allItems as ReviewItem[]) : readCache<ReviewItem[]>(LOCAL_KEYS.reviews, []));
    const found = base.find((r) => r.id === id);
    if ((!res.ok || !json?.ok) && !found) {
      throw new Error(json?.error || 'Erreur mise à jour avis.');
    }
    const updatedItem: ReviewItem = (json?.item as ReviewItem) || { ...(found as ReviewItem), status };
    const nextAll = base.map((r) => (r.id === id ? updatedItem : r));
    await mirrorToSupabase(SUPABASE_IDS.reviews, nextAll, adminEmail, {
      strict: true,
      label: 'la mise à jour de cet avis',
    });
    writeCache(LOCAL_KEYS.reviews, nextAll, true);
    return updatedItem;
  },

  async deleteReview(id: string, adminEmail: string): Promise<void> {
    try {
      await fetch(
        `/api/reviews/${encodeURIComponent(id)}?adminEmail=${encodeURIComponent(adminEmail)}`,
        { method: 'DELETE' }
      );
    } catch {
      // still remove from authoritative Supabase + cache
    }
    const base =
      (await loadFromSupabase<ReviewItem>(SUPABASE_IDS.reviews)) ??
      readCache<ReviewItem[]>(LOCAL_KEYS.reviews, []);
    const nextAll = base.filter((r) => r.id !== id);
    await mirrorToSupabase(SUPABASE_IDS.reviews, nextAll, adminEmail, {
      strict: true,
      label: 'la suppression de cet avis',
    });
    writeCache(LOCAL_KEYS.reviews, nextAll, true);
  },

  // ── PROMO CODES ──────────────────────────────────────────────────────────
  async listPromoCodes(includeInactive = false, adminEmail?: string): Promise<PromoCodeItem[]> {
    const filterList = (source: PromoCodeItem[]) => {
      const now = Date.now();
      return sortByDateDesc(
        source.filter((p) => {
          if (includeInactive) return true;
          if (!p.isActive) return false;
          if (p.expiresAt && Date.parse(p.expiresAt) < now) return false;
          if (p.maxUses && p.usedCount >= p.maxUses) return false;
          return true;
        })
      );
    };

    const remote = await loadFromSupabase<PromoCodeItem>(SUPABASE_IDS.promos);
    if (remote !== null) {
      writeCache(LOCAL_KEYS.promos, remote);
      return filterList(remote);
    }

    try {
      const qs = new URLSearchParams();
      if (includeInactive) qs.set('includeInactive', '1');
      if (adminEmail) qs.set('adminEmail', adminEmail);
      const res = await fetch(`/api/promo-codes?${qs.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          writeCache(LOCAL_KEYS.promos, json.items);
          return filterList(json.items as PromoCodeItem[]);
        }
      }
    } catch {
      // fallback below
    }

    return filterList(readCache<PromoCodeItem[]>(LOCAL_KEYS.promos, []));
  },

  async savePromoCode(
    promo: Partial<PromoCodeItem>,
    adminEmail: string
  ): Promise<PromoCodeItem> {
    const res = await fetch('/api/promo-codes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...promo, adminEmail }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Erreur code promo.');
    const saved = json.item as PromoCodeItem;
    const base =
      (await loadFromSupabase<PromoCodeItem>(SUPABASE_IDS.promos)) ??
      readCache<PromoCodeItem[]>(LOCAL_KEYS.promos, []);
    const exists = base.some((p) => p.id === saved.id || p.code === saved.code);
    const nextAll = exists
      ? base.map((p) => (p.id === saved.id || p.code === saved.code ? saved : p))
      : [saved, ...base];
    await mirrorToSupabase(SUPABASE_IDS.promos, nextAll, adminEmail, {
      strict: true,
      label: 'ce code promo',
    });
    writeCache(LOCAL_KEYS.promos, nextAll, true);
    return saved;
  },

  async deletePromoCode(id: string, adminEmail: string): Promise<void> {
    try {
      await fetch(
        `/api/promo-codes/${encodeURIComponent(id)}?adminEmail=${encodeURIComponent(adminEmail)}`,
        { method: 'DELETE' }
      );
    } catch {
      // still remove from authoritative Supabase + cache
    }
    const base =
      (await loadFromSupabase<PromoCodeItem>(SUPABASE_IDS.promos)) ??
      readCache<PromoCodeItem[]>(LOCAL_KEYS.promos, []);
    const nextAll = base.filter((p) => p.id !== id);
    await mirrorToSupabase(SUPABASE_IDS.promos, nextAll, adminEmail, {
      strict: true,
      label: 'la suppression de ce code promo',
    });
    writeCache(LOCAL_KEYS.promos, nextAll, true);
  },

  async validatePromoCode(
    code: string,
    amount: number
  ): Promise<{
    valid: boolean;
    error?: string;
    promo?: PromoCodeItem;
    discountAmount?: number;
    finalTotal?: number;
  }> {
    const cleanCode = String(code || '').trim().toUpperCase();
    if (!cleanCode) return { valid: false, error: 'Veuillez saisir un code promo.' };
    try {
      const res = await fetch('/api/promo-codes/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleanCode, amount }),
      });
      const json = await res.json().catch(() => null);
      if (json?.valid) return json;
    } catch {
      // fallback check against authoritative Supabase promo list
    }
    const allActive = await this.listPromoCodes(false);
    const promo = allActive.find((p) => p.code.toUpperCase() === cleanCode);
    if (!promo) return { valid: false, error: 'Code promo invalide, expiré ou inactif.' };
    const baseAmount = Math.max(0, Number(amount) || 0);
    if (promo.minAmount && baseAmount < promo.minAmount) {
      return {
        valid: false,
        error: `Montant minimum requis : ${promo.minAmount.toLocaleString('fr-FR')} FCFA.`,
      };
    }
    const discountAmount =
      promo.discountType === 'percent'
        ? Math.round((baseAmount * promo.discountValue) / 100)
        : Math.min(baseAmount, promo.discountValue);
    return {
      valid: true,
      promo,
      discountAmount,
      finalTotal: Math.max(0, baseAmount - discountAmount),
    };
  },

  // ── BUNDLES / PACKS ──────────────────────────────────────────────────────
  async listBundles(includeInactive = false): Promise<ProductBundle[]> {
    const filterList = (source: ProductBundle[]) =>
      sortByDateDesc(includeInactive ? source : source.filter((b) => b.isActive));

    const remote = await loadFromSupabase<ProductBundle>(SUPABASE_IDS.bundles);
    if (remote !== null) {
      writeCache(LOCAL_KEYS.bundles, remote);
      return filterList(remote);
    }

    try {
      const res = await fetch(
        `/api/bundles${includeInactive ? '?includeInactive=1' : ''}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          writeCache(LOCAL_KEYS.bundles, json.items);
          return filterList(json.items as ProductBundle[]);
        }
      }
    } catch {
      // fallback below
    }

    return filterList(readCache<ProductBundle[]>(LOCAL_KEYS.bundles, []));
  },

  async saveBundle(
    bundle: Partial<ProductBundle>,
    adminEmail: string
  ): Promise<ProductBundle> {
    const res = await fetch('/api/bundles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...bundle, adminEmail }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Erreur enregistrement du pack.');
    const saved = json.item as ProductBundle;
    const base =
      (await loadFromSupabase<ProductBundle>(SUPABASE_IDS.bundles)) ??
      readCache<ProductBundle[]>(LOCAL_KEYS.bundles, []);
    const exists = base.some((b) => b.id === saved.id);
    const nextAll = exists
      ? base.map((b) => (b.id === saved.id ? saved : b))
      : [saved, ...base];
    await mirrorToSupabase(SUPABASE_IDS.bundles, nextAll, adminEmail, {
      strict: true,
      label: 'ce pack',
    });
    writeCache(LOCAL_KEYS.bundles, nextAll, true);
    return saved;
  },

  async deleteBundle(id: string, adminEmail: string): Promise<void> {
    try {
      await fetch(
        `/api/bundles/${encodeURIComponent(id)}?adminEmail=${encodeURIComponent(adminEmail)}`,
        { method: 'DELETE' }
      );
    } catch {
      // still remove from authoritative Supabase + cache
    }
    const base =
      (await loadFromSupabase<ProductBundle>(SUPABASE_IDS.bundles)) ??
      readCache<ProductBundle[]>(LOCAL_KEYS.bundles, []);
    const nextAll = base.filter((b) => b.id !== id);
    await mirrorToSupabase(SUPABASE_IDS.bundles, nextAll, adminEmail, {
      strict: true,
      label: 'la suppression de ce pack',
    });
    writeCache(LOCAL_KEYS.bundles, nextAll, true);
  },

  // ── BLOG ─────────────────────────────────────────────────────────────────
  async listBlogArticles(includeDrafts = false): Promise<BlogArticle[]> {
    const filterList = (source: BlogArticle[]) =>
      sortByDateDesc(includeDrafts ? source : source.filter((a) => a.isPublished));

    const remote = await loadFromSupabase<BlogArticle>(SUPABASE_IDS.blog);
    if (remote !== null) {
      writeCache(LOCAL_KEYS.blog, remote);
      return filterList(remote);
    }

    try {
      const res = await fetch(
        `/api/blog${includeDrafts ? '?includeDrafts=1' : ''}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          writeCache(LOCAL_KEYS.blog, json.items);
          return filterList(json.items as BlogArticle[]);
        }
      }
    } catch {
      // fallback below
    }

    return filterList(readCache<BlogArticle[]>(LOCAL_KEYS.blog, []));
  },

  async saveBlogArticle(
    article: Partial<BlogArticle>,
    adminEmail: string
  ): Promise<BlogArticle> {
    const res = await fetch('/api/blog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...article, adminEmail }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) throw new Error(json?.error || "Erreur enregistrement de l'article.");
    const saved = json.item as BlogArticle;
    const base =
      (await loadFromSupabase<BlogArticle>(SUPABASE_IDS.blog)) ??
      (Array.isArray(json?.allItems) ? (json.allItems as BlogArticle[]) : readCache<BlogArticle[]>(LOCAL_KEYS.blog, []));
    const exists = base.some((a) => a.id === saved.id);
    const nextAll = exists
      ? base.map((a) => (a.id === saved.id ? saved : a))
      : [saved, ...base];
    await mirrorToSupabase(SUPABASE_IDS.blog, nextAll, adminEmail, {
      strict: true,
      label: 'cet article de blog',
    });
    writeCache(LOCAL_KEYS.blog, nextAll, true);
    return saved;
  },

  async deleteBlogArticle(id: string, adminEmail: string): Promise<void> {
    let serverRemaining: BlogArticle[] | null = null;
    try {
      const res = await fetch(
        `/api/blog/${encodeURIComponent(id)}?adminEmail=${encodeURIComponent(adminEmail)}`,
        { method: 'DELETE' }
      );
      const json = await res.json().catch(() => null);
      if (Array.isArray(json?.allItems)) serverRemaining = json.allItems as BlogArticle[];
    } catch {
      // still remove from authoritative Supabase + cache
    }
    const base =
      (await loadFromSupabase<BlogArticle>(SUPABASE_IDS.blog)) ??
      serverRemaining ??
      readCache<BlogArticle[]>(LOCAL_KEYS.blog, []);
    const nextAll = base.filter((a) => a.id !== id);
    await mirrorToSupabase(SUPABASE_IDS.blog, nextAll, adminEmail, {
      strict: true,
      label: "la suppression de cet article de blog",
    });
    writeCache(LOCAL_KEYS.blog, nextAll, true);
  },

  // ── CERTIFICATES PDF ─────────────────────────────────────────────────────
  async downloadCertificatePdf(params: {
    memberName: string;
    title: string;
    categoryLabel: string;
    orderNumber: string;
    completedDate?: string;
  }): Promise<void> {
    const res = await fetch('/api/certificates/pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error("Impossible de générer l'attestation PDF.");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeTitle = params.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
    a.download = `attestation-sandrino-${safeTitle || 'formation'}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
