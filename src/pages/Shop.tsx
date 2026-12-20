import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Handshake, Loader2, Package, Search, ShieldCheck, ShoppingBag } from 'lucide-react';
import { Product, ProductBundle } from '../types/sandrino';
import { productService } from '../lib/productService';
import { growthFeaturesService } from '../lib/growthFeaturesService';
import { resolveMediaUrl } from '../lib/mediaAssets';
import { ProductCard } from '../components/shop/ProductCard';
import { Button } from '../components/ui/Button';
import { PageBanner } from '../components/ui/PageBanner';

export const Shop = () => {
  const [products, setProducts] = useState<Product[]>(() =>
    productService.getLocalProductsSync()
  );
  const [loading, setLoading] = useState(false);
  const [bundles, setBundles] = useState<ProductBundle[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Tous');

  useEffect(() => {
    let active = true;
    const refresh = () => {
      productService.getAllProducts().then((list) => {
        if (active) {
          setProducts(list);
          setLoading(false);
        }
      });
      growthFeaturesService.listBundles(false).then((list) => {
        if (active) setBundles(list);
      });
    };
    const handleSync = () => {
      if (active) setProducts(productService.getLocalProductsSync());
    };
    const handleGrowthSync = () => {
      growthFeaturesService.listBundles(false).then((list) => {
        if (active) setBundles(list);
      });
    };
    refresh();
    window.addEventListener('sandrino:catalog-updated', handleSync);
    window.addEventListener('sandrino:growth-updated', handleGrowthSync);
    window.addEventListener('storage', handleSync);
    window.addEventListener('storage', handleGrowthSync);
    return () => {
      active = false;
      window.removeEventListener('sandrino:catalog-updated', handleSync);
      window.removeEventListener('sandrino:growth-updated', handleGrowthSync);
      window.removeEventListener('storage', handleSync);
      window.removeEventListener('storage', handleGrowthSync);
    };
  }, []);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category)));
    return ['Tous', ...unique];
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesCat =
        selectedCategory === 'Tous' || product.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        product.name.toLowerCase().includes(q) ||
        product.shortDescription.toLowerCase().includes(q) ||
        product.category.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [products, selectedCategory, searchQuery]);

  return (
    <>
      <PageBanner
        image="shop_banner"
        imageAlt="Boutique numérique SANDRINO"
        kicker={
          <>
            <ShoppingBag size={14} />
            Boutique Numérique · Guides &amp; Kits
          </>
        }
        title={
          <>
            RESSOURCES POUR <span className="text-emerald-400">ACCÉLÉRER</span> VOS PROJETS
          </>
        }
        subtitle="Guides pratiques, kits de développement web, plannings d'organisation et méthodes concrètes. Paiement simplifié par Mobile Money (T-Money & Moov Money) et téléchargement dans votre espace membre."
        footerMeta={
          <>
            <span className="inline-flex items-center gap-2">
              <ShieldCheck size={15} className="text-emerald-400" />
              Paiement Mobile Money sécurisé (T-Money &amp; Moov Money)
            </span>
            <span className="text-white/25" aria-hidden="true">·</span>
            <span>Livraison dans votre espace membre</span>
          </>
        }
      />

      {/* Catalog Filter & Grid */}
      <section className="py-16 sm:py-20 bg-brand-grey min-h-[60vh]">
        <div className="mx-auto max-w-7xl px-6">
          {bundles.length > 0 && (
            <div className="mb-10 space-y-4">
              <div className="flex items-center gap-2">
                <Package size={18} className="text-brand-green" />
                <h2 className="text-lg font-black text-brand-navy uppercase tracking-tight">
                  Packs &amp; Offres Groupées
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {bundles.map((pack) => {
                  const pct =
                    pack.originalPrice > pack.price
                      ? Math.round(((pack.originalPrice - pack.price) / pack.originalPrice) * 100)
                      : 0;
                  return (
                    <article
                      key={pack.id}
                      className="rounded-3xl bg-white border-2 border-brand-green/40 overflow-hidden flex flex-col sm:flex-row shadow-sm"
                    >
                      <div className="w-full sm:w-52 bg-white border-b sm:border-b-0 sm:border-r border-brand-grey shrink-0 flex items-center justify-center">
                        <img
                          src={resolveMediaUrl(pack.image)}
                          alt={pack.title}
                          loading="lazy"
                          className="w-full h-auto max-h-[320px] object-contain bg-white block"
                        />
                      </div>
                      <div className="p-5 flex flex-col justify-between gap-3 flex-1 min-w-0">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-brand-green mb-1">
                            <span>Pack {pack.items.length} offres incluses</span>
                            {pct > 0 && (
                              <span className="text-red-600">-{pct}%</span>
                            )}
                          </div>
                          <h3 className="text-base font-extrabold text-brand-navy break-words">{pack.title}</h3>
                          {pack.description && (
                            <p className="text-xs text-brand-navy/70 mt-1 whitespace-pre-wrap break-words">
                              {pack.description}
                            </p>
                          )}
                          <ul className="mt-2 space-y-0.5 text-[11px] text-brand-navy/70">
                            {pack.items.map((it) => (
                              <li key={`${it.type}-${it.id}`} className="break-words">• {it.title}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="flex items-center justify-between gap-3 pt-2 border-t border-brand-grey">
                          <div>
                            {pack.originalPrice > pack.price && (
                              <span className="text-xs text-brand-navy/45 line-through tabular-nums block leading-none">
                                {pack.originalPrice.toLocaleString('fr-FR')} FCFA
                              </span>
                            )}
                            <span className="text-lg font-black text-brand-navy tabular-nums">
                              {pack.price.toLocaleString('fr-FR')} FCFA
                            </span>
                          </div>
                          <Link to={`/checkout?type=bundle&id=${encodeURIComponent(pack.id)}`}>
                            <Button variant="secondary" size="sm" className="rounded-xl text-xs whitespace-nowrap">
                              Prendre ce pack
                              <ArrowRight size={13} className="ml-1" />
                            </Button>
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm mb-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Segmented Category Filter */}
            <div className="flex flex-wrap items-center gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-brand-navy text-white'
                      : 'bg-brand-grey text-brand-navy/70 hover:text-brand-navy hover:bg-brand-grey/80'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Live Search */}
            <div className="relative w-full lg:w-80 shrink-0">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/35"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un guide ou un kit..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-brand-grey border border-brand-grey text-xs font-medium text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none transition-all"
              />
            </div>
          </div>

          {loading ? (
            <div className="py-24 text-center">
              <Loader2 className="animate-spin text-brand-green mx-auto mb-3" size={32} />
              <p className="text-sm font-medium text-brand-navy/60">Chargement du catalogue...</p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white p-14 rounded-3xl border border-brand-grey text-center">
              <p className="text-sm font-bold text-brand-navy mb-2">
                {products.length === 0
                  ? 'Aucun produit disponible dans la boutique pour le moment.'
                  : 'Aucune ressource ne correspond à votre recherche.'}
              </p>
              {products.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelectedCategory('Tous');
                    setSearchQuery('');
                  }}
                >
                  Réinitialiser les filtres
                </Button>
              )}
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7"
            >
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </motion.div>
          )}

          {/* BANDEAU SANDRINO AFFILIATION */}
          <div className="mt-14 rounded-3xl bg-brand-navy text-white p-6 sm:p-10 border border-emerald-500/25 overflow-hidden flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-2 min-w-0">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">
                <Handshake size={15} className="shrink-0" />
                SANDRINO AFFILIATION · Boutique
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-white">
                Recommandez nos guides et gagnez des commissions FCFA
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                Obtenez votre lien ou code personnel et percevez une commission sur chaque guide ou kit acheté via vos recommandations.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap gap-3 w-full lg:w-auto min-w-0">
              <Link to="/affiliation" className="w-full sm:w-auto block min-w-0">
                <Button variant="secondary" size="md" className="w-full sm:w-auto px-4 sm:px-6 text-xs sm:text-sm sm:whitespace-nowrap">
                  Découvrir l&apos;affiliation
                  <ArrowRight size={15} className="ml-2 shrink-0" />
                </Button>
              </Link>
              <Link to="/dashboard?tab=affiliation" className="w-full sm:w-auto block min-w-0">
                <Button
                  variant="outline"
                  size="md"
                  className="w-full sm:w-auto px-4 sm:px-6 text-xs sm:text-sm border-white/35 text-white hover:bg-white/10 sm:whitespace-nowrap"
                >
                  Mon espace affilié
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
