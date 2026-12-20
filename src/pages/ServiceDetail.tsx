import React, { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Heart,
  Loader2,
  ShieldCheck,
  Briefcase,
  MessageCircle,
  ExternalLink,
  Globe,
  ShoppingBag,
} from 'lucide-react';
import { Service, sanitizeExternalPaymentUrl } from '../types/sandrino';
import { serviceService } from '../lib/serviceService';
import { deliveryService } from '../lib/deliveryService';
import { useAuth } from '../context/AuthContext';
import { useShopCart } from '../context/ShopCartContext';
import { resolveMediaUrl } from '../lib/mediaAssets';
import { Button } from '../components/ui/Button';
import { PageBanner } from '../components/ui/PageBanner';
import { ReviewsSection } from '../components/shop/ReviewsSection';

function sanitizeExternalHttpUrl(url?: string): string | null {
  const clean = String(url || '').trim();
  if (!clean) return null;
  if (/^https?:\/\//i.test(clean)) return clean;
  return null;
}

export const ServiceDetail = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { isFavorite, toggleFavorite, isInCart, addToCart, openDrawer } = useShopCart();
  const [service, setService] = useState<Service | null>(null);
  const [hasPaidOrder, setHasPaidOrder] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async (silent = false) => {
      if (!id) {
        if (active) setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const found = await serviceService.getServiceById(id);
        if (!active) return;
        setService(found);
        if (found && user) {
          const orders = await deliveryService.getMemberOrders(user.id);
          const paid = orders.some(
            (o) =>
              o.paymentStatus === 'paid' &&
              o.items.some((item) => item.type === 'service' && item.id === found.id)
          );
          if (active) setHasPaidOrder(paid);
        } else if (active) {
          setHasPaidOrder(false);
        }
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
  }, [id, user?.id]);

  if (loading) {
    return (
      <div className="min-h-[65vh] bg-brand-grey flex flex-col items-center justify-center p-6">
        <Loader2 className="animate-spin text-brand-green mb-3" size={32} />
        <p className="text-xs font-bold uppercase tracking-wider text-brand-navy/60">
          Chargement du service...
        </p>
      </div>
    );
  }

  if (!service) {
    return (
      <div className="min-h-[65vh] bg-brand-grey flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-black text-brand-navy uppercase mb-3">Service introuvable</h1>
        <p className="text-sm text-brand-navy/65 mb-6">
          Ce service n&apos;existe plus ou l&apos;adresse est incorrecte.
        </p>
        <Link to="/services">
          <Button variant="primary">Retour aux services</Button>
        </Link>
      </div>
    );
  }

  const safeWhatsAppUrl = sanitizeExternalHttpUrl(service.whatsappGroupLink);
  const safeExternalPayUrl = sanitizeExternalPaymentUrl(service.externalPaymentUrl);

  return (
    <>
      <PageBanner
        image={service.image || 'service_web_consulting'}
        imageAlt={service.title}
        compact
        topBreadcrumb={
          <Link
            to="/services"
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300 hover:text-emerald-400 transition-colors"
          >
            <ArrowLeft size={15} />
            Retour aux services
          </Link>
        }
        kicker={
          <>
            <Briefcase size={14} />
            {service.category} · {service.duration}
          </>
        }
        title={service.title}
        subtitle={service.shortDescription}
        preserveTitleCase
      />

      <section className="py-12 sm:py-14 bg-brand-grey min-h-screen">
        <div className="mx-auto max-w-7xl px-6">

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7 space-y-8">
            <div className="rounded-3xl overflow-hidden bg-white border border-brand-grey shadow-sm">
              <img
                src={resolveMediaUrl(service.image)}
                alt={service.title}
                referrerPolicy="no-referrer"
                className="w-full h-auto max-h-[760px] object-contain mx-auto block bg-white"
              />
            </div>

            <div className="bg-white p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
              <div>
                <h2 className="text-lg font-extrabold text-brand-navy uppercase tracking-tight mb-3">
                  Détails de l&apos;accompagnement
                </h2>
                <p className="text-sm sm:text-base text-brand-navy/75 leading-relaxed whitespace-pre-wrap break-words">
                  {service.fullDescription}
                </p>
              </div>

              <div className="pt-6 border-t border-brand-grey">
                <h3 className="text-sm font-bold uppercase tracking-wider text-brand-navy mb-4">
                  Ce qui est inclus dans cette prestation
                </h3>
                <ul className="space-y-3">
                  {service.includedFeatures.map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm text-brand-navy/80">
                      <CheckCircle2 size={17} className="text-brand-green shrink-0 mt-0.5" />
                      <span className="whitespace-pre-wrap break-words">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-5 rounded-2xl bg-brand-grey/60 border border-brand-grey">
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-1">
                  Idéal pour
                </span>
                <p className="text-sm text-brand-navy font-medium whitespace-pre-wrap break-words">
                  {service.idealFor}
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            <div className="bg-white p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-navy/55 mb-2">
                  <span className="text-brand-green">{service.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock size={12} />
                    {service.duration}
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-brand-navy leading-tight">
                  {service.title}
                </h2>
              </div>

              <div className="p-5 rounded-2xl bg-brand-grey/70 border border-brand-grey">
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block">
                  Tarif de la prestation
                </span>
                {service.originalPrice && service.originalPrice > service.price && (
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-sm font-bold text-brand-navy/45 line-through tabular-nums">
                      {service.originalPrice.toLocaleString('fr-FR')} FCFA
                    </span>
                    <span className="text-xs font-black text-red-600 tabular-nums">
                      -{Math.round(((service.originalPrice - service.price) / service.originalPrice) * 100)}%
                    </span>
                  </div>
                )}
                <div className="text-3xl font-black text-brand-navy tabular-nums mt-1">
                  {service.price.toLocaleString('fr-FR')} FCFA
                </div>
                <span className="text-xs text-brand-navy/60 mt-1 block">{service.deliveryMode}</span>
              </div>

              {safeWhatsAppUrl && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2.5 text-xs">
                  <div className="flex items-start gap-2.5">
                    <MessageCircle size={17} className="text-emerald-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <strong className="text-emerald-950 block">
                        Suivi d&apos;accompagnement via groupe WhatsApp
                      </strong>
                      {hasPaidOrder ? (
                        <p className="text-emerald-900/80">
                          Votre commande pour ce service est validée : accédez directement au groupe WhatsApp d&apos;accompagnement.
                        </p>
                      ) : (
                        <p className="text-emerald-900/80">
                          Un groupe WhatsApp privé est dédié à cet accompagnement et sera débloqué dans votre Espace Membre dès validation de votre commande.
                        </p>
                      )}
                    </div>
                  </div>
                  {hasPaidOrder && (
                    <a
                      href={safeWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold transition-colors"
                    >
                      <MessageCircle size={15} />
                      Rejoindre le groupe WhatsApp d&apos;accompagnement
                      <ExternalLink size={13} />
                    </a>
                  )}
                </div>
              )}

              {service.certificateEnabled && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-center gap-2.5 text-xs font-bold text-amber-900">
                  <Award size={18} className="text-amber-600 shrink-0" />
                  <span>
                    Attestation PDF nominative incluse après validation de votre accompagnement.
                  </span>
                </div>
              )}

              <div className="space-y-3">
                <Link to={`/checkout?type=service&id=${encodeURIComponent(service.id)}`} className="block">
                  <Button variant="secondary" size="lg" className="w-full h-14 rounded-2xl text-sm font-black uppercase tracking-wider">
                    <Briefcase size={18} className="mr-2" />
                    Réserver cette prestation
                  </Button>
                </Link>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isInCart('service', service.id)) {
                        addToCart({
                          type: 'service',
                          id: service.id,
                          title: service.title,
                          price: service.price,
                          originalPrice: service.originalPrice,
                          image: service.image,
                          format: service.duration,
                        });
                      }
                      openDrawer('cart');
                    }}
                    className="h-11 rounded-xl border border-brand-grey bg-white hover:border-brand-green text-xs font-bold text-brand-navy inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isInCart('service', service.id) ? (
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
                        type: 'service',
                        id: service.id,
                        title: service.title,
                        price: service.price,
                        image: service.image,
                        category: service.category,
                      })
                    }
                    className="h-11 rounded-xl border border-brand-grey bg-white hover:border-red-300 text-xs font-bold text-brand-navy inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Heart
                      size={14}
                      className={
                        isFavorite('service', service.id)
                          ? 'fill-red-500 text-red-500'
                          : 'text-brand-navy/60'
                      }
                    />
                    {isFavorite('service', service.id) ? 'En favori' : 'Favori'}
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
                    Discuter du projet avant commande
                  </Button>
                </Link>
              </div>

              <div className="pt-4 border-t border-brand-grey flex items-start gap-3 text-xs text-brand-navy/60">
                <ShieldCheck size={18} className="text-brand-green shrink-0 mt-0.5" />
                <p>
                  Dès validation de votre commande, Pétit SANDRINO vous contacte directement pour lancer le cahier des charges ou planifier votre première séance.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 max-w-4xl">
          <ReviewsSection targetType="service" targetId={service.id} />
        </div>
      </div>
    </section>
    </>
  );
};
