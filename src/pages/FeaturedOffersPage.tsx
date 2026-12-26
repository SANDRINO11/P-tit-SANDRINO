import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, ShoppingBag, Star } from 'lucide-react';
import { platformModulesService, type FeaturedOfferItem } from '../lib/platformModulesService';
import { Button } from '../components/ui/Button';
import { NavyPhotoBackdrop } from '../components/ui/NavyPhotoBackdrop';

export const FeaturedOffersPage = () => {
  const navigate = useNavigate();
  const [offers, setOffers] = useState<FeaturedOfferItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const handleBack = () => {
    const idx =
      typeof window !== 'undefined' && window.history.state && typeof window.history.state.idx === 'number'
        ? window.history.state.idx
        : 0;
    if (idx > 0) navigate(-1);
    else navigate('/');
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    platformModulesService
      .getFeaturedOffers()
      .then((data) => {
        if (active) setOffers(data);
      })
      .catch((err: any) => {
        if (active) setError(err?.message || 'Impossible de charger les offres à la une.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-brand-grey pb-20">
      <section className="relative overflow-hidden bg-brand-navy text-white pt-10 pb-12 px-4 sm:px-6 border-b border-white/10">
        <NavyPhotoBackdrop imageKey="hero_studio" />
        <div className="relative z-10 mx-auto max-w-6xl">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold mb-5 transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            Retour
          </button>
          <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-[0.2em] mb-3">
            <Star size={14} />
            Sélection officielle
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight leading-tight">
            Offres à la Une
          </h1>
          <p className="text-sm sm:text-base text-white/75 mt-3 max-w-2xl leading-relaxed">
            Les produits, formations et services SANDRINO mis en avant. Toutes les informations et les prix sont synchronisés en temps réel depuis le catalogue officiel.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 -mt-6 space-y-6">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-bold p-4 rounded-2xl">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-3xl border border-brand-grey p-12 text-center text-sm font-semibold text-brand-navy/60">
            Chargement de la sélection officielle...
          </div>
        ) : offers.length === 0 ? (
          <div className="bg-white rounded-3xl border border-brand-grey p-12 text-center space-y-4">
            <Star size={36} className="mx-auto text-brand-navy/30" />
            <h2 className="text-lg font-black text-brand-navy">
              Aucune offre mise à la une actuellement
            </h2>
            <p className="text-xs sm:text-sm text-brand-navy/65 max-w-md mx-auto">
              Découvrez l&apos;ensemble de nos produits et services disponibles dès maintenant dans le catalogue officiel SANDRINO.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link to="/shop">
                <Button variant="secondary" size="md" className="rounded-xl text-xs font-extrabold">
                  Voir la Boutique
                </Button>
              </Link>
              <Link to="/services">
                <Button variant="outline" size="md" className="rounded-xl text-xs font-extrabold">
                  Voir les Services
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {offers.map((offer) => (
              <div
                key={offer.refId}
                className="bg-white rounded-3xl border border-brand-grey overflow-hidden shadow-sm hover:shadow-lg transition-shadow flex flex-col"
              >
                {offer.image ? (
                  <img
                    src={offer.image}
                    alt={offer.title}
                    className="w-full h-48 object-cover bg-brand-grey"
                    loading="lazy"
                  />
                ) : (
                  <div className="relative overflow-hidden w-full h-36 bg-brand-navy flex items-center justify-center text-emerald-400">
                    <NavyPhotoBackdrop imageKey="shop_banner" opacityClassName="opacity-35" />
                    <ShoppingBag size={36} className="relative z-10" />
                  </div>
                )}
                <div className="p-6 flex-1 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-brand-green uppercase">
                      {offer.itemType === 'product' ? 'Produit' : 'Service'}
                    </span>
                    <span className="text-brand-navy/55 truncate">{offer.category}</span>
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-brand-navy leading-snug">{offer.title}</h2>
                    {offer.shortDescription && (
                      <p className="text-xs text-brand-navy/70 mt-1.5 leading-relaxed line-clamp-3">
                        {offer.shortDescription}
                      </p>
                    )}
                  </div>
                  {offer.advantages.length > 0 && (
                    <ul className="space-y-1.5">
                      {offer.advantages.map((adv, i) => (
                        <li key={i} className="text-xs text-brand-navy/80 flex items-start gap-2">
                          <CheckCircle2 size={14} className="text-brand-green shrink-0 mt-0.5" />
                          <span>{adv}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-auto pt-4 border-t border-brand-grey space-y-3">
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-black text-brand-navy tabular-nums">
                        {offer.price.toLocaleString('fr-FR')} FCFA
                      </span>
                      {offer.originalPrice && offer.originalPrice > offer.price && (
                        <span className="text-xs text-brand-navy/45 line-through tabular-nums">
                          {offer.originalPrice.toLocaleString('fr-FR')} FCFA
                        </span>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Link to={offer.href} className="flex-1">
                        <Button variant="outline" size="sm" className="w-full rounded-xl text-xs font-extrabold">
                          Consulter
                        </Button>
                      </Link>
                      <Link to={offer.checkoutHref} className="flex-1">
                        <Button variant="secondary" size="sm" className="w-full rounded-xl text-xs font-extrabold">
                          Acheter
                          <ArrowRight size={13} className="ml-1" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
