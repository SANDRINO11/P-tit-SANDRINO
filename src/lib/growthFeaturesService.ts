import {
  supabase,
  isSupabaseAvailable,
  ensureSupabaseReady,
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

function readCache<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // ignore
  }
  return fallback;
}

function writeCache<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

async function mirrorToSupabase(id: string, items: any[], adminEmail: string): Promise<void> {
  if (!isSupabaseAvailable()) return;
  try {
    await supabase.from('payment_settings').upsert({
      id,
      settings: { items },
      updated_at: new Date().toISOString(),
      updated_by: adminEmail,
    });
  } catch {
    // non-fatal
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

export const growthFeaturesService = {
  // ── REVIEWS ──────────────────────────────────────────────────────────────
  async listReviews(params?: {
    targetType?: 'product' | 'service';
    targetId?: string;
    includeHidden?: boolean;
    adminEmail?: string;
  }): Promise<ReviewItem[]> {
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
          if (!params?.targetId && !params?.includeHidden) {
            writeCache(LOCAL_KEYS.reviews, json.items);
          }
          return json.items as ReviewItem[];
        }
      }
    } catch {
      // fallback below
    }
    const remote = await loadFromSupabase<ReviewItem>('catalog_reviews');
    const source = remote ?? readCache<ReviewItem[]>(LOCAL_KEYS.reviews, []);
    return source.filter((r) => {
      if (!params?.includeHidden && r.status !== 'approved') return false;
      if (params?.targetType && r.targetType !== params.targetType) return false;
      if (params?.targetId && r.targetId !== params.targetId) return false;
      return true;
    });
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
    return json.item as ReviewItem;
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
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Erreur mise à jour avis.');
    return json.item as ReviewItem;
  },

  async deleteReview(id: string, adminEmail: string): Promise<void> {
    const res = await fetch(
      `/api/reviews/${encodeURIComponent(id)}?adminEmail=${encodeURIComponent(adminEmail)}`,
      { method: 'DELETE' }
    );
    if (!res.ok) throw new Error('Erreur suppression avis.');
  },

  // ── PROMO CODES ──────────────────────────────────────────────────────────
  async listPromoCodes(includeInactive = false, adminEmail?: string): Promise<PromoCodeItem[]> {
    try {
      const qs = new URLSearchParams();
      if (includeInactive) qs.set('includeInactive', '1');
      if (adminEmail) qs.set('adminEmail', adminEmail);
      const res = await fetch(`/api/promo-codes?${qs.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          writeCache(LOCAL_KEYS.promos, json.items);
          return json.items as PromoCodeItem[];
        }
      }
    } catch {
      // fallback below
    }
    const remote = await loadFromSupabase<PromoCodeItem>('promo_codes_config');
    return remote ?? readCache<PromoCodeItem[]>(LOCAL_KEYS.promos, []);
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
    if (Array.isArray(json.allItems)) {
      await mirrorToSupabase('promo_codes_config', json.allItems, adminEmail);
    }
    return json.item as PromoCodeItem;
  },

  async deletePromoCode(id: string, adminEmail: string): Promise<void> {
    const res = await fetch(
      `/api/promo-codes/${encodeURIComponent(id)}?adminEmail=${encodeURIComponent(adminEmail)}`,
      { method: 'DELETE' }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || 'Erreur suppression code promo.');
    if (Array.isArray(json?.allItems)) {
      await mirrorToSupabase('promo_codes_config', json.allItems, adminEmail);
    }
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
    try {
      const res = await fetch('/api/promo-codes/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, amount }),
      });
      const json = await res.json().catch(() => null);
      if (json) return json;
    } catch {
      // ignore
    }
    return { valid: false, error: 'Impossible de vérifier le code promo actuellement.' };
  },

  // ── BUNDLES / PACKS ──────────────────────────────────────────────────────
  async listBundles(includeInactive = false): Promise<ProductBundle[]> {
    try {
      const res = await fetch(
        `/api/bundles${includeInactive ? '?includeInactive=1' : ''}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          writeCache(LOCAL_KEYS.bundles, json.items);
          return json.items as ProductBundle[];
        }
      }
    } catch {
      // fallback below
    }
    const remote = await loadFromSupabase<ProductBundle>('catalog_bundles');
    const source = remote ?? readCache<ProductBundle[]>(LOCAL_KEYS.bundles, []);
    return includeInactive ? source : source.filter((b) => b.isActive);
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
    if (Array.isArray(json.allItems)) {
      await mirrorToSupabase('catalog_bundles', json.allItems, adminEmail);
    }
    return json.item as ProductBundle;
  },

  async deleteBundle(id: string, adminEmail: string): Promise<void> {
    const res = await fetch(
      `/api/bundles/${encodeURIComponent(id)}?adminEmail=${encodeURIComponent(adminEmail)}`,
      { method: 'DELETE' }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || 'Erreur suppression pack.');
    if (Array.isArray(json?.allItems)) {
      await mirrorToSupabase('catalog_bundles', json.allItems, adminEmail);
    }
  },

  // ── BLOG ─────────────────────────────────────────────────────────────────
  async listBlogArticles(includeDrafts = false): Promise<BlogArticle[]> {
    try {
      const res = await fetch(
        `/api/blog${includeDrafts ? '?includeDrafts=1' : ''}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          writeCache(LOCAL_KEYS.blog, json.items);
          return json.items as BlogArticle[];
        }
      }
    } catch {
      // fallback below
    }
    const remote = await loadFromSupabase<BlogArticle>('blog_articles_catalog');
    const source = remote ?? readCache<BlogArticle[]>(LOCAL_KEYS.blog, []);
    return includeDrafts ? source : source.filter((a) => a.isPublished);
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
    if (Array.isArray(json.allItems)) {
      await mirrorToSupabase('blog_articles_catalog', json.allItems, adminEmail);
    }
    return json.item as BlogArticle;
  },

  async deleteBlogArticle(id: string, adminEmail: string): Promise<void> {
    const res = await fetch(
      `/api/blog/${encodeURIComponent(id)}?adminEmail=${encodeURIComponent(adminEmail)}`,
      { method: 'DELETE' }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || "Erreur suppression de l'article.");
    if (Array.isArray(json?.allItems)) {
      await mirrorToSupabase('blog_articles_catalog', json.allItems, adminEmail);
    }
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
