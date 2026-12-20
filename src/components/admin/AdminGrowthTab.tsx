import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  EyeOff,
  Flame,
  Layers,
  Loader2,
  Plus,
  Star,
  Tag,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { growthFeaturesService } from '../../lib/growthFeaturesService';
import { productService } from '../../lib/productService';
import { resolveMediaUrl } from '../../lib/mediaAssets';
import type {
  BlogArticle,
  Product,
  ProductBundle,
  ProductBundleItem,
  PromoCodeItem,
  ReviewItem,
  Service,
} from '../../types/sandrino';
import { Button } from '../ui/Button';

interface AdminGrowthTabProps {
  adminEmail: string;
  products: Product[];
  services: Service[];
  onNotifySuccess?: (msg: string) => void;
  onNotifyError?: (msg: string) => void;
}

type GrowthSubTab = 'reviews' | 'promos' | 'bundles' | 'blog';

export const AdminGrowthTab: React.FC<AdminGrowthTabProps> = ({
  adminEmail,
  products,
  services,
  onNotifySuccess,
  onNotifyError,
}) => {
  const [subTab, setSubTab] = useState<GrowthSubTab>('reviews');
  const [loading, setLoading] = useState(false);

  // Data lists
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [promos, setPromos] = useState<PromoCodeItem[]>([]);
  const [bundles, setBundles] = useState<ProductBundle[]>([]);
  const [articles, setArticles] = useState<BlogArticle[]>([]);

  // Promo form
  const [promoForm, setPromoForm] = useState({
    id: '',
    code: '',
    label: '',
    discountType: 'percent' as 'percent' | 'fixed',
    discountValue: 15,
    minAmount: '' as string | number,
    maxUses: '' as string | number,
    expiresAt: '',
    isFlashSale: false,
    isActive: true,
  });

  // Bundle form
  const [bundleForm, setBundleForm] = useState({
    id: '',
    title: '',
    description: '',
    price: 0,
    coverImage: 'shop_banner',
    isActive: true,
    items: [] as ProductBundleItem[],
  });

  // Blog form
  const [blogForm, setBlogForm] = useState({
    id: '',
    title: '',
    slug: '',
    category: 'Business & Vente',
    excerpt: '',
    content: '',
    coverImage: 'shop_banner',
    ctaLabel: 'Découvrir la boutique',
    ctaHref: '/shop',
    isPublished: true,
  });

  const [saving, setSaving] = useState(false);
  const [uploadingBundleCover, setUploadingBundleCover] = useState(false);
  const [uploadingBlogCover, setUploadingBlogCover] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [revList, promoList, bundleList, blogList] = await Promise.all([
        growthFeaturesService.listReviews({ includeHidden: true, adminEmail }),
        growthFeaturesService.listPromoCodes(true, adminEmail),
        growthFeaturesService.listBundles(true),
        growthFeaturesService.listBlogArticles(true),
      ]);
      setReviews(revList);
      setPromos(promoList);
      setBundles(bundleList);
      setArticles(blogList);
    } catch (err: any) {
      onNotifyError?.(err?.message || 'Erreur lors du chargement des modules croissance.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [adminEmail]);

  const catalogChoices = useMemo<ProductBundleItem[]>(() => {
    const prods = products.map((p) => ({
      id: p.id,
      type: 'product' as const,
      title: p.name,
      price: p.price,
    }));
    const servs = services.map((s) => ({
      id: s.id,
      type: 'service' as const,
      title: s.title,
      price: s.price,
    }));
    return [...prods, ...servs];
  }, [products, services]);

  const bundleOriginalTotal = useMemo(
    () => bundleForm.items.reduce((sum, it) => sum + (Number(it.price) || 0), 0),
    [bundleForm.items]
  );

  const notifyOk = (msg: string) => onNotifySuccess?.(msg);
  const notifyErr = (msg: string) => onNotifyError?.(msg);

  // ── Reviews actions ───────────────────────────────────────────────────────
  const handleToggleReviewStatus = async (rev: ReviewItem) => {
    const nextStatus = rev.status === 'approved' ? 'hidden' : 'approved';
    try {
      const updated = await growthFeaturesService.updateReviewStatus(rev.id, nextStatus, adminEmail);
      setReviews((prev) => prev.map((r) => (r.id === rev.id ? updated : r)));
      notifyOk(nextStatus === 'approved' ? 'Avis publié.' : 'Avis masqué.');
    } catch (err: any) {
      notifyErr(err?.message || 'Impossible de modifier cet avis.');
    }
  };

  const handleDeleteReview = async (id: string) => {
    try {
      await growthFeaturesService.deleteReview(id, adminEmail);
      setReviews((prev) => prev.filter((r) => r.id !== id));
      notifyOk('Avis supprimé.');
    } catch (err: any) {
      notifyErr(err?.message || 'Impossible de supprimer cet avis.');
    }
  };

  // ── Promo actions ─────────────────────────────────────────────────────────
  const handleSavePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoForm.code.trim()) {
      notifyErr('Veuillez saisir un code promo.');
      return;
    }
    setSaving(true);
    try {
      const saved = await growthFeaturesService.savePromoCode(
        {
          id: promoForm.id || undefined,
          code: promoForm.code.trim().toUpperCase(),
          label: promoForm.label.trim() || `Promo ${promoForm.code.trim().toUpperCase()}`,
          discountType: promoForm.discountType,
          discountValue: Math.max(1, Number(promoForm.discountValue) || 0),
          minAmount: promoForm.minAmount !== '' ? Number(promoForm.minAmount) || undefined : undefined,
          maxUses: promoForm.maxUses !== '' ? Number(promoForm.maxUses) || undefined : undefined,
          expiresAt: promoForm.expiresAt || undefined,
          isFlashSale: promoForm.isFlashSale,
          isActive: promoForm.isActive,
        },
        adminEmail
      );
      setPromos((prev) => {
        const exists = prev.some((p) => p.id === saved.id);
        return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev];
      });
      setPromoForm({
        id: '',
        code: '',
        label: '',
        discountType: 'percent',
        discountValue: 15,
        minAmount: '',
        maxUses: '',
        expiresAt: '',
        isFlashSale: false,
        isActive: true,
      });
      notifyOk(`Code promo ${saved.code} enregistré.`);
    } catch (err: any) {
      notifyErr(err?.message || "Erreur lors de l'enregistrement du code promo.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePromo = async (id: string) => {
    try {
      await growthFeaturesService.deletePromoCode(id, adminEmail);
      setPromos((prev) => prev.filter((p) => p.id !== id));
      notifyOk('Code promo supprimé.');
    } catch (err: any) {
      notifyErr(err?.message || 'Impossible de supprimer ce code promo.');
    }
  };

  // ── Bundle actions ────────────────────────────────────────────────────────
  const toggleBundleItem = (choice: ProductBundleItem) => {
    setBundleForm((prev) => {
      const exists = prev.items.some((i) => i.id === choice.id && i.type === choice.type);
      const nextItems = exists
        ? prev.items.filter((i) => !(i.id === choice.id && i.type === choice.type))
        : [...prev.items, choice];
      const nextTotal = nextItems.reduce((sum, it) => sum + (Number(it.price) || 0), 0);
      return {
        ...prev,
        items: nextItems,
        price: prev.id ? prev.price : Math.round(nextTotal * 0.8),
      };
    });
  };

  const handleSaveBundle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bundleForm.title.trim()) {
      notifyErr('Veuillez saisir un titre pour le pack.');
      return;
    }
    if (bundleForm.items.length < 2) {
      notifyErr('Sélectionnez au moins 2 produits ou services pour créer un pack.');
      return;
    }
    setSaving(true);
    try {
      const saved = await growthFeaturesService.saveBundle(
        {
          id: bundleForm.id || undefined,
          title: bundleForm.title.trim(),
          description: bundleForm.description.trim() || 'Pack exclusif SANDRINO à tarif réduit.',
          items: bundleForm.items,
          originalPrice: bundleOriginalTotal,
          price: Math.max(0, Number(bundleForm.price) || 0),
          image: bundleForm.coverImage.trim() || 'shop_banner',
          isActive: bundleForm.isActive,
        },
        adminEmail
      );
      setBundles((prev) => {
        const exists = prev.some((b) => b.id === saved.id);
        return exists ? prev.map((b) => (b.id === saved.id ? saved : b)) : [saved, ...prev];
      });
      setBundleForm({
        id: '',
        title: '',
        description: '',
        price: 0,
        coverImage: 'shop_banner',
        isActive: true,
        items: [],
      });
      notifyOk(`Pack « ${saved.title} » enregistré.`);
    } catch (err: any) {
      notifyErr(err?.message || "Erreur lors de l'enregistrement du pack.");
    } finally {
      setSaving(false);
    }
  };

  const handleBundleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingBundleCover(true);
    try {
      const targetId = bundleForm.id || `pack-${Date.now()}`;
      const uploadedUrl = await productService.uploadProductCover(file, targetId);
      setBundleForm((prev) => ({ ...prev, coverImage: uploadedUrl }));
      notifyOk('Couverture du pack importée avec succès.');
    } catch (err: any) {
      notifyErr(err?.message || "Impossible d'importer la couverture du pack.");
    } finally {
      setUploadingBundleCover(false);
    }
  };

  const handleBlogCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingBlogCover(true);
    try {
      const targetId = blogForm.id || `blog-${Date.now()}`;
      const uploadedUrl = await productService.uploadProductCover(file, targetId);
      setBlogForm((prev) => ({ ...prev, coverImage: uploadedUrl }));
      notifyOk("Image de couverture de l'article importée avec succès.");
    } catch (err: any) {
      notifyErr(err?.message || "Impossible d'importer l'image de l'article.");
    } finally {
      setUploadingBlogCover(false);
    }
  };

  const handleDeleteBundle = async (id: string) => {
    try {
      await growthFeaturesService.deleteBundle(id, adminEmail);
      setBundles((prev) => prev.filter((b) => b.id !== id));
      notifyOk('Pack supprimé.');
    } catch (err: any) {
      notifyErr(err?.message || 'Impossible de supprimer ce pack.');
    }
  };

  // ── Blog actions ──────────────────────────────────────────────────────────
  const handleSaveBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blogForm.title.trim() || !blogForm.content.trim()) {
      notifyErr('Veuillez saisir le titre et le contenu de l’article.');
      return;
    }
    setSaving(true);
    try {
      const saved = await growthFeaturesService.saveBlogArticle(
        {
          id: blogForm.id || undefined,
          title: blogForm.title.trim(),
          slug: blogForm.slug.trim() || undefined,
          category: blogForm.category.trim() || 'Conseils',
          excerpt: blogForm.excerpt.trim(),
          content: blogForm.content.trim(),
          coverImage: blogForm.coverImage.trim() || 'shop_banner',
          ctaLabel: blogForm.ctaLabel.trim() || undefined,
          ctaHref: blogForm.ctaHref.trim() || undefined,
          isPublished: blogForm.isPublished,
        },
        adminEmail
      );
      setArticles((prev) => {
        const exists = prev.some((a) => a.id === saved.id);
        return exists ? prev.map((a) => (a.id === saved.id ? saved : a)) : [saved, ...prev];
      });
      setBlogForm({
        id: '',
        title: '',
        slug: '',
        category: 'Business & Vente',
        excerpt: '',
        content: '',
        coverImage: 'shop_banner',
        ctaLabel: 'Découvrir la boutique',
        ctaHref: '/shop',
        isPublished: true,
      });
      notifyOk(`Article « ${saved.title} » enregistré.`);
    } catch (err: any) {
      notifyErr(err?.message || "Erreur lors de l'enregistrement de l'article.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBlog = async (id: string) => {
    try {
      await growthFeaturesService.deleteBlogArticle(id, adminEmail);
      setArticles((prev) => prev.filter((a) => a.id !== id));
      notifyOk('Article supprimé.');
    } catch (err: any) {
      notifyErr(err?.message || "Impossible de supprimer l'article.");
    }
  };

  const tabs: Array<{ id: GrowthSubTab; label: string; icon: React.ReactNode; count: number }> = [
    { id: 'reviews', label: 'Avis vérifiés', icon: <Star size={15} />, count: reviews.length },
    { id: 'promos', label: 'Codes promo & Flash', icon: <Tag size={15} />, count: promos.length },
    { id: 'bundles', label: 'Packs & Offres', icon: <Layers size={15} />, count: bundles.length },
    { id: 'blog', label: 'Blog & Conseils', icon: <BookOpen size={15} />, count: articles.length },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight flex items-center gap-2">
              <Zap size={20} className="text-brand-green" />
              Croissance, Ventes &amp; Blog
            </h2>
            <p className="text-xs text-brand-navy/60 mt-1">
              Modérez les avis clients vérifiés, créez vos codes promo et ventes flash, assemblez des packs et publiez vos articles.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={loadAll} className="rounded-xl text-xs">
            Actualiser
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all ${
                subTab === t.id
                  ? 'bg-brand-navy text-white shadow-sm'
                  : 'bg-brand-grey/60 text-brand-navy/75 hover:bg-brand-grey'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                  subTab === t.id ? 'bg-brand-green text-white' : 'bg-white text-brand-navy'
                }`}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="bg-white p-10 rounded-3xl border border-brand-grey text-center text-xs text-brand-navy/60">
          <Loader2 size={20} className="animate-spin text-brand-green mx-auto mb-2" />
          Chargement des données...
        </div>
      )}

      {/* ── AVIS VÉRIFIÉS ─────────────────────────────────────────────────── */}
      {!loading && subTab === 'reviews' && (
        <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4">
          <h3 className="text-base font-black text-brand-navy uppercase">
            Avis clients ({reviews.length})
          </h3>
          {reviews.length === 0 ? (
            <p className="text-xs text-brand-navy/55 py-8 text-center">
              Aucun avis déposé pour le moment. Les membres ayant une commande validée peuvent laisser un avis sur chaque fiche produit ou service.
            </p>
          ) : (
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-brand-navy">{rev.userName}</span>
                      <span className="inline-flex items-center gap-0.5 text-amber-500 font-bold">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            size={12}
                            fill={i < rev.rating ? 'currentColor' : 'none'}
                            className={i < rev.rating ? 'text-amber-500' : 'text-slate-300'}
                          />
                        ))}
                      </span>
                      {rev.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                          <Award size={10} /> Achat vérifié
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          rev.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {rev.status === 'approved' ? 'Visible' : 'Masqué'}
                      </span>
                    </div>
                    <p className="text-brand-navy/85 whitespace-pre-wrap break-words">{rev.comment}</p>
                    <p className="text-[11px] text-brand-navy/50">
                      {rev.targetType === 'product' ? 'Produit' : 'Service'} : {rev.targetId} ·{' '}
                      {new Date(rev.createdAt).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleReviewStatus(rev)}
                      className="rounded-xl text-[11px]"
                    >
                      {rev.status === 'approved' ? (
                        <>
                          <EyeOff size={13} className="mr-1" /> Masquer
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={13} className="mr-1 text-brand-green" /> Publier
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleDeleteReview(rev.id)}
                      className="rounded-xl text-[11px] text-red-600 border-red-200 hover:bg-red-50"
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── CODES PROMO & VENTES FLASH ─────────────────────────────────────── */}
      {!loading && subTab === 'promos' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSavePromo}
            className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4 text-xs"
          >
            <h3 className="text-base font-black text-brand-navy uppercase">
              {promoForm.id ? 'Modifier le code promo' : 'Créer un code promo ou vente flash'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className="font-bold text-brand-navy/70">Code *</label>
                <input
                  required
                  value={promoForm.code}
                  onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value.toUpperCase() })}
                  placeholder="EX: FLASH20"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 font-mono font-bold text-brand-navy uppercase"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="font-bold text-brand-navy/70">Libellé</label>
                <input
                  value={promoForm.label}
                  onChange={(e) => setPromoForm({ ...promoForm, label: e.target.value })}
                  placeholder="Offre spéciale week-end"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 text-brand-navy"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-brand-navy/70">Type de réduction</label>
                <select
                  value={promoForm.discountType}
                  onChange={(e) =>
                    setPromoForm({ ...promoForm, discountType: e.target.value as 'percent' | 'fixed' })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 font-bold text-brand-navy"
                >
                  <option value="percent">Pourcentage (%)</option>
                  <option value="fixed">Montant fixe (FCFA)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-bold text-brand-navy/70">
                  Valeur ({promoForm.discountType === 'percent' ? '%' : 'FCFA'}) *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={promoForm.discountValue}
                  onChange={(e) => setPromoForm({ ...promoForm, discountValue: Number(e.target.value) })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 font-bold text-brand-navy"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-brand-navy/70">Montant min. (FCFA)</label>
                <input
                  type="number"
                  min={0}
                  value={promoForm.minAmount}
                  onChange={(e) => setPromoForm({ ...promoForm, minAmount: e.target.value })}
                  placeholder="Facultatif"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 text-brand-navy"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-brand-navy/70">Max utilisations</label>
                <input
                  type="number"
                  min={1}
                  value={promoForm.maxUses}
                  onChange={(e) => setPromoForm({ ...promoForm, maxUses: e.target.value })}
                  placeholder="Illimité"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 text-brand-navy"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-brand-navy/70">Expiration</label>
                <input
                  type="date"
                  value={promoForm.expiresAt}
                  onChange={(e) => setPromoForm({ ...promoForm, expiresAt: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 text-brand-navy"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 font-bold text-brand-navy cursor-pointer">
                <input
                  type="checkbox"
                  checked={promoForm.isFlashSale}
                  onChange={(e) => setPromoForm({ ...promoForm, isFlashSale: e.target.checked })}
                  className="rounded"
                />
                <Flame size={14} className="text-amber-500" />
                Marquer comme Vente Flash
              </label>
              <label className="inline-flex items-center gap-2 font-bold text-brand-navy cursor-pointer">
                <input
                  type="checkbox"
                  checked={promoForm.isActive}
                  onChange={(e) => setPromoForm({ ...promoForm, isActive: e.target.checked })}
                  className="rounded"
                />
                Actif immédiatement
              </label>
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" disabled={saving} variant="secondary" size="sm" className="rounded-xl text-xs font-bold">
                <Plus size={14} className="mr-1.5" />
                {promoForm.id ? 'Mettre à jour' : 'Enregistrer le code promo'}
              </Button>
              {promoForm.id && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setPromoForm({
                      id: '',
                      code: '',
                      label: '',
                      discountType: 'percent',
                      discountValue: 15,
                      minAmount: '',
                      maxUses: '',
                      expiresAt: '',
                      isFlashSale: false,
                      isActive: true,
                    })
                  }
                  className="rounded-xl text-xs"
                >
                  Annuler
                </Button>
              )}
            </div>
          </form>

          <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-3 text-xs">
            <h3 className="text-base font-black text-brand-navy uppercase">Codes existants ({promos.length})</h3>
            {promos.length === 0 ? (
              <p className="text-brand-navy/55 py-6 text-center">Aucun code promo configuré.</p>
            ) : (
              promos.map((p) => (
                <div
                  key={p.id}
                  className="p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-black text-sm text-brand-navy">{p.code}</span>
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 font-bold">
                        -{p.discountType === 'percent' ? `${p.discountValue}%` : `${p.discountValue.toLocaleString('fr-FR')} FCFA`}
                      </span>
                      {p.isFlashSale && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 font-bold">
                          <Flame size={11} /> Flash
                        </span>
                      )}
                      {!p.isActive && (
                        <span className="px-2 py-0.5 rounded-lg bg-slate-200 text-slate-700 font-bold">Inactif</span>
                      )}
                    </div>
                    <p className="text-brand-navy/65">
                      {p.label} · Utilisations : <strong>{p.usedCount || 0}</strong>
                      {p.maxUses ? ` / ${p.maxUses}` : ''}
                      {p.expiresAt ? ` · Expire le ${new Date(p.expiresAt).toLocaleDateString('fr-FR')}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setPromoForm({
                          id: p.id,
                          code: p.code,
                          label: p.label,
                          discountType: p.discountType,
                          discountValue: p.discountValue,
                          minAmount: p.minAmount ?? '',
                          maxUses: p.maxUses ?? '',
                          expiresAt: p.expiresAt ? p.expiresAt.slice(0, 10) : '',
                          isFlashSale: Boolean(p.isFlashSale),
                          isActive: p.isActive,
                        })
                      }
                      className="rounded-xl text-[11px]"
                    >
                      Modifier
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleDeletePromo(p.id)}
                      className="rounded-xl text-[11px] text-red-600 border-red-200 hover:bg-red-50"
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ── PACKS / OFFRES GROUPÉES ────────────────────────────────────────── */}
      {!loading && subTab === 'bundles' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveBundle}
            className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4 text-xs"
          >
            <h3 className="text-base font-black text-brand-navy uppercase">
              {bundleForm.id ? 'Modifier le pack' : 'Créer un pack / offre groupée'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-bold text-brand-navy/70">Titre du pack *</label>
                <input
                  required
                  value={bundleForm.title}
                  onChange={(e) => setBundleForm({ ...bundleForm, title: e.target.value })}
                  placeholder="Pack Lancement Digital Complet"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 font-bold text-brand-navy"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-brand-navy/70">
                  Prix du pack (FCFA) · Valeur réelle : {bundleOriginalTotal.toLocaleString('fr-FR')} FCFA
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={bundleForm.price}
                  onChange={(e) => setBundleForm({ ...bundleForm, price: Number(e.target.value) })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 font-black text-brand-green"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="font-bold text-brand-navy/70">Description</label>
                <textarea
                  rows={2}
                  value={bundleForm.description}
                  onChange={(e) => setBundleForm({ ...bundleForm, description: e.target.value })}
                  placeholder="Décrivez ce que le client gagne en prenant ce pack..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 text-brand-navy"
                />
              </div>
              <div className="sm:col-span-2 space-y-2">
                <label className="font-bold text-brand-navy/70">Image de couverture du pack (import direct ou URL)</label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-2xl bg-brand-grey/40 border border-brand-grey">
                  <div className="w-28 min-h-[4rem] rounded-xl overflow-hidden bg-white border border-brand-grey shrink-0 flex items-center justify-center">
                    <img
                      src={resolveMediaUrl(bundleForm.coverImage || 'shop_banner')}
                      alt="Aperçu couverture pack"
                      className="w-full h-auto max-h-28 object-contain block"
                    />
                  </div>
                  <div className="flex-1 space-y-2 min-w-0">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-brand-grey hover:border-brand-green text-xs font-bold text-brand-navy cursor-pointer transition-colors">
                      {uploadingBundleCover ? (
                        <Loader2 size={14} className="animate-spin text-brand-green" />
                      ) : (
                        <Upload size={14} className="text-brand-green" />
                      )}
                      <span>{uploadingBundleCover ? 'Importation...' : 'Importer une image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={handleBundleCoverUpload}
                      />
                    </label>
                    <input
                      value={bundleForm.coverImage}
                      onChange={(e) => setBundleForm({ ...bundleForm, coverImage: e.target.value })}
                      placeholder="shop_banner ou https://..."
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-brand-grey text-brand-navy"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-bold text-brand-navy/70">
                Sélectionnez au moins 2 produits ou services ({bundleForm.items.length} sélectionné(s)) :
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto p-2 rounded-2xl bg-brand-grey/40 border border-brand-grey">
                {catalogChoices.map((choice) => {
                  const checked = bundleForm.items.some(
                    (i) => i.id === choice.id && i.type === choice.type
                  );
                  return (
                    <button
                      key={`${choice.type}-${choice.id}`}
                      type="button"
                      onClick={() => toggleBundleItem(choice)}
                      className={`text-left p-2.5 rounded-xl border transition-all ${
                        checked
                          ? 'bg-emerald-50 border-brand-green text-brand-navy'
                          : 'bg-white border-brand-grey text-brand-navy/75 hover:border-brand-navy/30'
                      }`}
                    >
                      <div className="font-bold truncate">{choice.title}</div>
                      <div className="text-[10px] text-brand-navy/55">
                        {choice.type === 'product' ? 'Produit' : 'Service'} ·{' '}
                        {choice.price.toLocaleString('fr-FR')} FCFA
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 font-bold text-brand-navy cursor-pointer">
              <input
                type="checkbox"
                checked={bundleForm.isActive}
                onChange={(e) => setBundleForm({ ...bundleForm, isActive: e.target.checked })}
                className="rounded"
              />
              Pack visible en boutique
            </label>

            <div className="flex items-center gap-2">
              <Button type="submit" disabled={saving || uploadingBundleCover} variant="secondary" size="sm" className="rounded-xl text-xs font-bold">
                <Plus size={14} className="mr-1.5" />
                {bundleForm.id ? 'Mettre à jour le pack' : 'Publier le pack'}
              </Button>
              {bundleForm.id && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setBundleForm({
                      id: '',
                      title: '',
                      description: '',
                      price: 0,
                      coverImage: 'shop_banner',
                      isActive: true,
                      items: [],
                    })
                  }
                  className="rounded-xl text-xs"
                >
                  Annuler
                </Button>
              )}
            </div>
          </form>

          <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-3 text-xs">
            <h3 className="text-base font-black text-brand-navy uppercase">Packs enregistrés ({bundles.length})</h3>
            {bundles.length === 0 ? (
              <p className="text-brand-navy/55 py-6 text-center">Aucun pack créé pour le moment.</p>
            ) : (
              bundles.map((b) => (
                <div
                  key={b.id}
                  className="p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <img
                      src={resolveMediaUrl(b.image || 'shop_banner')}
                      alt={b.title}
                      className="w-16 h-auto max-h-20 rounded-xl object-contain bg-white border border-brand-grey shrink-0"
                    />
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-brand-navy text-sm break-words">{b.title}</span>
                        <span className="font-black text-brand-green">{b.price.toLocaleString('fr-FR')} FCFA</span>
                        {b.originalPrice > b.price && (
                          <span className="line-through text-brand-navy/45">
                            {b.originalPrice.toLocaleString('fr-FR')} FCFA
                          </span>
                        )}
                        {!b.isActive && (
                          <span className="px-2 py-0.5 rounded-lg bg-slate-200 text-slate-700 font-bold">Masqué</span>
                        )}
                      </div>
                      {b.description && (
                        <p className="text-brand-navy/70 whitespace-pre-wrap break-words">{b.description}</p>
                      )}
                      <p className="text-brand-navy/60 break-words">
                        {b.items.map((it) => it.title).join(' + ')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setBundleForm({
                          id: b.id,
                          title: b.title,
                          description: b.description,
                          price: b.price,
                          coverImage: b.image || 'shop_banner',
                          isActive: b.isActive,
                          items: b.items,
                        })
                      }
                      className="rounded-xl text-[11px]"
                    >
                      Modifier
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleDeleteBundle(b.id)}
                      className="rounded-xl text-[11px] text-red-600 border-red-200 hover:bg-red-50"
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ── BLOG & CONSEILS ────────────────────────────────────────────────── */}
      {!loading && subTab === 'blog' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveBlog}
            className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4 text-xs"
          >
            <h3 className="text-base font-black text-brand-navy uppercase">
              {blogForm.id ? "Modifier l'article" : 'Publier un article de blog / conseil'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-bold text-brand-navy/70">Titre *</label>
                <input
                  required
                  value={blogForm.title}
                  onChange={(e) => setBlogForm({ ...blogForm, title: e.target.value })}
                  placeholder="Ex: 5 étapes pour réussir son premier produit digital"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 font-bold text-brand-navy"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-brand-navy/70">Catégorie</label>
                <input
                  value={blogForm.category}
                  onChange={(e) => setBlogForm({ ...blogForm, category: e.target.value })}
                  placeholder="Business & Vente"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 text-brand-navy"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="font-bold text-brand-navy/70">Résumé court</label>
                <input
                  value={blogForm.excerpt}
                  onChange={(e) => setBlogForm({ ...blogForm, excerpt: e.target.value })}
                  placeholder="Accroche affichée sur la liste du blog..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 text-brand-navy"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="font-bold text-brand-navy/70">Contenu complet *</label>
                <textarea
                  required
                  rows={6}
                  value={blogForm.content}
                  onChange={(e) => setBlogForm({ ...blogForm, content: e.target.value })}
                  placeholder="Rédigez votre article (séparez les paragraphes par une ligne vide)..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 text-brand-navy"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-brand-navy/70">Texte bouton d&apos;action (CTA)</label>
                <input
                  value={blogForm.ctaLabel}
                  onChange={(e) => setBlogForm({ ...blogForm, ctaLabel: e.target.value })}
                  placeholder="Découvrir la boutique"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 text-brand-navy"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-brand-navy/70">Lien du bouton (CTA)</label>
                <input
                  value={blogForm.ctaHref}
                  onChange={(e) => setBlogForm({ ...blogForm, ctaHref: e.target.value })}
                  placeholder="/shop"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/70 text-brand-navy"
                />
              </div>
              <div className="sm:col-span-2 space-y-2">
                <label className="font-bold text-brand-navy/70">Image de couverture de l&apos;article (import direct ou URL)</label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-2xl bg-brand-grey/40 border border-brand-grey">
                  <div className="w-28 min-h-[4rem] rounded-xl overflow-hidden bg-white border border-brand-grey shrink-0 flex items-center justify-center">
                    <img
                      src={resolveMediaUrl(blogForm.coverImage || 'shop_banner')}
                      alt="Aperçu couverture article"
                      className="w-full h-auto max-h-28 object-contain block"
                    />
                  </div>
                  <div className="flex-1 space-y-2 min-w-0">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-brand-grey hover:border-brand-green text-xs font-bold text-brand-navy cursor-pointer transition-colors">
                      {uploadingBlogCover ? (
                        <Loader2 size={14} className="animate-spin text-brand-green" />
                      ) : (
                        <Upload size={14} className="text-brand-green" />
                      )}
                      <span>{uploadingBlogCover ? 'Importation...' : 'Importer une image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={handleBlogCoverUpload}
                      />
                    </label>
                    <input
                      value={blogForm.coverImage}
                      onChange={(e) => setBlogForm({ ...blogForm, coverImage: e.target.value })}
                      placeholder="shop_banner ou https://..."
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-brand-grey text-brand-navy"
                    />
                  </div>
                </div>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 font-bold text-brand-navy cursor-pointer">
              <input
                type="checkbox"
                checked={blogForm.isPublished}
                onChange={(e) => setBlogForm({ ...blogForm, isPublished: e.target.checked })}
                className="rounded"
              />
              Publié sur /blog
            </label>

            <div className="flex items-center gap-2">
              <Button type="submit" disabled={saving || uploadingBlogCover} variant="secondary" size="sm" className="rounded-xl text-xs font-bold">
                <Plus size={14} className="mr-1.5" />
                {blogForm.id ? "Mettre à jour l'article" : "Publier l'article"}
              </Button>
              {blogForm.id && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setBlogForm({
                      id: '',
                      title: '',
                      slug: '',
                      category: 'Business & Vente',
                      excerpt: '',
                      content: '',
                      coverImage: 'shop_banner',
                      ctaLabel: 'Découvrir la boutique',
                      ctaHref: '/shop',
                      isPublished: true,
                    })
                  }
                  className="rounded-xl text-xs"
                >
                  Annuler
                </Button>
              )}
            </div>
          </form>

          <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-3 text-xs">
            <h3 className="text-base font-black text-brand-navy uppercase">Articles ({articles.length})</h3>
            {articles.length === 0 ? (
              <p className="text-brand-navy/55 py-6 text-center">Aucun article enregistré.</p>
            ) : (
              articles.map((art) => (
                <div
                  key={art.id}
                  className="p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {art.coverImage && (
                      <img
                        src={resolveMediaUrl(art.coverImage)}
                        alt={art.title}
                        className="w-16 h-auto max-h-20 rounded-xl object-contain bg-white border border-brand-grey shrink-0"
                      />
                    )}
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-brand-navy text-sm break-words">{art.title}</span>
                        <span className="px-2 py-0.5 rounded-lg bg-brand-navy/10 text-brand-navy font-bold">
                          {art.category}
                        </span>
                        {!art.isPublished && (
                          <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 font-bold">Brouillon</span>
                        )}
                      </div>
                      <p className="text-brand-navy/65 whitespace-pre-wrap break-words">{art.excerpt}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setBlogForm({
                          id: art.id,
                          title: art.title,
                          slug: art.slug,
                          category: art.category,
                          excerpt: art.excerpt,
                          content: art.content,
                          coverImage: art.coverImage || 'shop_banner',
                          ctaLabel: art.ctaLabel || '',
                          ctaHref: art.ctaHref || '/shop',
                          isPublished: art.isPublished,
                        })
                      }
                      className="rounded-xl text-[11px]"
                    >
                      Modifier
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleDeleteBlog(art.id)}
                      className="rounded-xl text-[11px] text-red-600 border-red-200 hover:bg-red-50"
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
