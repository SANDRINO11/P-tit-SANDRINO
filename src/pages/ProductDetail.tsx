import React, { useState, useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Award, BookOpen, Check, CheckCircle2, ChevronLeft, ChevronRight, ExternalLink, FileText, Globe, Heart, Loader2, PlayCircle, RefreshCw, ShieldCheck, ShoppingBag } from 'lucide-react';
import { Product, sanitizeExternalPaymentUrl } from '../types/sandrino';
import { productService } from '../lib/productService';
import { useShopCart } from '../context/ShopCartContext';
import { resolveMediaUrl } from '../lib/mediaAssets';
import { Button } from '../components/ui/Button';
import { PageBanner } from '../components/ui/PageBanner';
import {
  ProductPreOrderPreview,
  buildThreePreviewPages,
  sanitizeExternalVideoUrl,
} from '../components/shop/ProductPreOrderPreview';
import { ReviewsSection } from '../components/shop/ReviewsSection';

export const ProductDetail = () => {
  const { id } = useParams<{ id: string }>();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const { isFavorite, toggleFavorite, isInCart, addToCart, openDrawer } = useShopCart();

  useEffect(() => {
    let active = true;
    const load = async (silent = false) => {
      if (!id) {
        if (active) setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const found = await productService.getProductById(id);
        if (!active) return;
        setProduct(found);
        if (!silent) setActiveImageIndex(0);
      } finally {
        if (active && !silent) setLoading(false);
      }
    };
    const onSync = () => void load(true);
    void load(false);
    window.addEventListener('sandrino:catalog-updated', onSync);
    window.addEventListener('storage', onSync);
    return () => {
      active = false;
      window.removeEventListener('sandrino:catalog-updated', onSync);
      window.removeEventListener('storage', onSync);
    };
  }, [id]);

  const galleryImages = useMemo(() => {
    if (!product) return [] as string[];
    return Array.from(
      new Set([product.image, ...(product.additionalImages || [])].filter(Boolean))
    );
  }, [product]);

  if (loading) {
    return (
      <div className="min-h-[65vh] bg-brand-grey flex flex-col items-center justify-center p-6">
        <Loader2 className="animate-spin text-brand-green mb-3" size={32} />
        <p className="text-xs font-bold uppercase tracking-wider text-brand-navy/60">
          Chargement du produit...
        </p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-[65vh] bg-brand-grey flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-black text-brand-navy uppercase mb-3">Produit introuvable</h1>
        <p className="text-sm text-brand-navy/65 mb-6">
          Cette ressource numérique n&apos;est plus disponible ou le lien est incorrect.
        </p>
        <Link to="/shop">
          <Button variant="primary">Retour à la boutique</Button>
        </Link>
      </div>
    );
  }

  const hasSafeVideo = Boolean(sanitizeExternalVideoUrl(product.explanationVideoUrl));
  const hasPreviewImages = buildThreePreviewPages(product).length > 0;
  const safeExternalPayUrl = sanitizeExternalPaymentUrl(product.externalPaymentUrl);

  return (
    <>
      <PageBanner
        image={product.image || 'shop_banner'}
        imageAlt={product.name}
        compact
        topBreadcrumb={
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300 hover:text-emerald-400 transition-colors"
          >
            <ArrowLeft size={15} />
            Retour à la boutique
          </Link>
        }
        kicker={
          <>
            <ShoppingBag size={14} />
            {product.category} · {product.format}
          </>
        }
        title={product.name}
        subtitle={product.shortDescription}
        preserveTitleCase
      />

      <section className="py-12 sm:py-14 bg-brand-grey min-h-screen">
        <div className="mx-auto max-w-7xl px-6">

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left: Product Visual, Gallery, Detailed Curriculum, Video & 3-Page Preview */}
          <div className="lg:col-span-7 space-y-8">
            <div className="space-y-3">
              <div className="relative rounded-3xl overflow-hidden bg-white border border-brand-grey shadow-sm">
                <img
                  src={resolveMediaUrl(galleryImages[activeImageIndex] || product.image)}
                  alt={`${product.name} - Visuel ${activeImageIndex + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-auto max-h-[760px] object-contain mx-auto block bg-white"
                />
                {galleryImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImageIndex((prev) =>
                          prev === 0 ? galleryImages.length - 1 : prev - 1
                        )
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-brand-navy/75 hover:bg-brand-navy text-white flex items-center justify-center transition-colors"
                      aria-label="Image précédente"
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImageIndex((prev) =>
                          prev === galleryImages.length - 1 ? 0 : prev + 1
                        )
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-brand-navy/75 hover:bg-brand-navy text-white flex items-center justify-center transition-colors"
                      aria-label="Image suivante"
                    >
                      <ChevronRight size={18} />
                    </button>
                    <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-brand-navy/80 text-white text-[11px] font-bold tabular-nums">
                      {activeImageIndex + 1} / {galleryImages.length}
                    </span>
                  </>
                )}
              </div>

              {galleryImages.length > 1 && (
                <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                  {galleryImages.map((imgUrl, idx) => (
                    <button
                      key={`${imgUrl}-${idx}`}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      className={`h-16 min-w-[3.5rem] max-w-[6rem] rounded-xl overflow-hidden border-2 shrink-0 transition-all bg-white ${
                        activeImageIndex === idx
                          ? 'border-brand-green shadow-sm scale-[1.02]'
                          : 'border-brand-grey opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={resolveMediaUrl(imgUrl)}
                        alt={`${product.name} miniature ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-auto mx-auto object-contain bg-white"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
              <div>
                <h2 className="text-lg font-extrabold text-brand-navy uppercase tracking-tight mb-3">
                  Présentation complète
                </h2>
                <p className="text-sm sm:text-base text-brand-navy/75 leading-relaxed whitespace-pre-wrap break-words">
                  {product.fullDescription}
                </p>
              </div>

              {product.whatWillYouLearn.length > 0 && (
                <div className="pt-6 border-t border-brand-grey">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-brand-navy mb-4">
                    Ce que vous allez maîtriser
                  </h3>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {product.whatWillYouLearn.map((point, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-sm text-brand-navy/80">
                        <CheckCircle2 size={17} className="text-brand-green shrink-0 mt-0.5" />
                        <span className="whitespace-pre-wrap break-words">{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Vidéo explicative, extrait audio/vidéo & Aperçu des 3 premières pages */}
            <ProductPreOrderPreview product={product} />

            {/* Avis clients vérifiés */}
            <ReviewsSection targetType="product" targetId={product.id} />
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="lg:col-span-5 lg:sticky lg:top-24">
            <div className="bg-white p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-navy/55 mb-2">
                  <span className="text-brand-green">{product.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{product.format}</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-brand-navy leading-tight">
                  {product.name}
                </h2>
              </div>

              <div className="p-5 rounded-2xl bg-brand-grey/70 border border-brand-grey flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block">
                    Prix unique
                  </span>
                  {product.originalPrice && product.originalPrice > product.price && (
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-sm font-bold text-brand-navy/45 line-through tabular-nums">
                        {product.originalPrice.toLocaleString('fr-FR')} FCFA
                      </span>
                      <span className="text-xs font-black text-red-600 tabular-nums">
                        -{Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)}%
                      </span>
                    </div>
                  )}
                  <span className="text-3xl font-black text-brand-navy tabular-nums">
                    {product.price.toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
                <span className="text-xs font-bold text-brand-green inline-flex items-center gap-1.5">
                  <FileText size={15} />
                  {product.files && product.files.length > 1
                    ? `${product.files.length} fichiers inclus`
                    : 'Disponible'}
                </span>
              </div>

              {product.advantages.length > 0 && (
                <ul className="space-y-2.5 text-xs sm:text-sm text-brand-navy/75">
                  {product.advantages.map((adv, idx) => (
                    <li key={idx} className="flex items-center gap-2.5">
                      <CheckCircle2 size={15} className="text-brand-green shrink-0 mt-0.5" />
                      <span className="whitespace-pre-wrap break-words">{adv}</span>
                    </li>
                  ))}
                </ul>
              )}

              {(hasPreviewImages || hasSafeVideo) && (
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2 text-xs">
                  <span className="font-extrabold text-brand-navy block">
                    Vérifiez avant de commander :
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {hasPreviewImages && (
                      <a
                        href="#apercu-3-pages"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-emerald-200 text-brand-navy font-bold hover:border-brand-green transition-colors"
                      >
                        <BookOpen size={13} className="text-brand-green" />
                        Voir l&apos;aperçu des pages
                      </a>
                    )}
                    {hasSafeVideo && (
                      <a
                        href="#video-explicative"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-emerald-200 text-brand-navy font-bold hover:border-brand-green transition-colors"
                      >
                        <PlayCircle size={13} className="text-brand-green" />
                        Voir la vidéo explicative
                      </a>
                    )}
                  </div>
                </div>
              )}

              {product.certificateEnabled && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-center gap-2.5 text-xs font-bold text-amber-900">
                  <Award size={18} className="text-amber-600 shrink-0" />
                  <span>
                    Attestation PDF nominative incluse après validation de votre commande.
                  </span>
                </div>
              )}

              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-xs font-bold text-emerald-900">
                <RefreshCw size={16} className="text-brand-green shrink-0" />
                <span>
                  Mises à jour gratuites à vie incluses directement dans votre Espace Membre.
                </span>
              </div>

              <div className="space-y-3 pt-2">
                <Link to={`/checkout?type=product&id=${encodeURIComponent(product.id)}`} className="block">
                  <Button variant="secondary" size="lg" className="w-full h-14 rounded-2xl text-sm font-black uppercase tracking-wider">
                    <ShoppingBag size={18} className="mr-2" />
                    Commander maintenant
                  </Button>
                </Link>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isInCart('product', product.id)) {
                        addToCart({
                          type: 'product',
                          id: product.id,
                          title: product.name,
                          price: product.price,
                          originalPrice: product.originalPrice,
                          image: product.image,
                          format: product.format,
                        });
                      }
                      openDrawer('cart');
                    }}
                    className="h-11 rounded-xl border border-brand-grey bg-white hover:border-brand-green text-xs font-bold text-brand-navy inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isInCart('product', product.id) ? (
                      <>
                        <Check size={14} className="text-brand-green" />
                        Dans le panier
                      </>
                    ) : (
                      <>
                        <ShoppingBag size={14} className="text-brand-green" />
                        Ajouter au panier
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      toggleFavorite({
                        type: 'product',
                        id: product.id,
                        title: product.name,
                        price: product.price,
                        image: product.image,
                        category: product.category,
                      })
                    }
                    className="h-11 rounded-xl border border-brand-grey bg-white hover:border-red-300 text-xs font-bold text-brand-navy inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Heart
                      size={14}
                      className={
                        isFavorite('product', product.id)
                          ? 'fill-red-500 text-red-500'
                          : 'text-brand-navy/60'
                      }
                    />
                    {isFavorite('product', product.id) ? 'En favori' : 'Favori'}
                  </button>
                </div>

                {safeExternalPayUrl && (
                  <a
                    href={safeExternalPayUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full h-12 px-4 rounded-2xl bg-brand-navy hover:bg-brand-navy/90 text-white text-xs sm:text-sm font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap"
                  >
                    <Globe size={16} className="text-emerald-400 shrink-0" />
                    Hors du Togo : Payer en ligne
                    <ExternalLink size={14} className="shrink-0" />
                  </a>
                )}

                <Link to="/contact" className="block">
                  <Button variant="outline" size="md" className="w-full rounded-xl text-xs font-bold">
                    Poser une question avant achat
                  </Button>
                </Link>
              </div>

              <div className="pt-4 border-t border-brand-grey flex items-start gap-3 text-xs text-brand-navy/60">
                <ShieldCheck size={18} className="text-brand-green shrink-0 mt-0.5" />
                <p>
                  {safeExternalPayUrl
                    ? 'Règlement sécurisé par T-Money (Mixx by Yas), Moov Money ou par lien international hors du Togo. Téléchargement débloqué dès validation.'
                    : 'Règlement sécurisé par T-Money (Mixx by Yas) ou Moov Money. Téléchargement débloqué dans votre espace membre dès validation.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
    </>
  );
};
