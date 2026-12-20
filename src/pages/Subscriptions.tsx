import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  ExternalLink,
  FileCheck2,
  FileText,
  Gift,
  Globe,
  Handshake,
  Loader2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { subscriptionService } from '../lib/subscriptionService';
import { referralLoyaltyService } from '../lib/referralLoyaltyService';
import {
  DocsPaymentRequest,
  MemberCreditSummary,
  MemberLoyaltyDiscount,
  SubscriptionPlan,
  formatCreditsCount,
  formatPlanValidityLabel,
  normalizeSubscriptionPlanFeatures,
  sanitizeExternalPaymentUrl,
} from '../types/sandrino';
import { Button } from '../components/ui/Button';
import { PageBanner } from '../components/ui/PageBanner';

export const Subscriptions = () => {
  const { user, profile } = useAuth();
  const [plans, setPlans] = useState<SubscriptionPlan[]>(() =>
    subscriptionService.getLocalPlansSync().filter((p) => p.isActive !== false)
  );
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [creditSummary, setCreditSummary] = useState<MemberCreditSummary | null>(null);
  const [docsPayments, setDocsPayments] = useState<DocsPaymentRequest[]>([]);
  const [activeDiscount, setActiveDiscount] = useState<MemberLoyaltyDiscount | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [plansList, summary, memberPayments, discount] = await Promise.all([
          subscriptionService.getAllPlans(false),
          user
            ? subscriptionService.getMemberCreditSummary(
                user.id,
                user.email || undefined,
                profile?.full_name || undefined
              )
            : Promise.resolve(null),
          user ? subscriptionService.getMemberDocsPayments(user.id) : Promise.resolve([]),
          user ? referralLoyaltyService.getDiscountPreview(user.id) : Promise.resolve(null),
        ]);
        if (!active) return;
        setPlans(plansList.filter((p) => p.isActive !== false));
        setCreditSummary(summary);
        setDocsPayments(memberPayments);
        setActiveDiscount(discount);
      } finally {
        if (active) setLoadingPlans(false);
      }
    };
    load();

    const onUpdated = () => {
      subscriptionService
        .getAllPlans(false)
        .then((plansList) => active && setPlans(plansList.filter((p) => p.isActive !== false)));
      if (user) {
        subscriptionService
          .getMemberCreditSummary(
            user.id,
            user.email || undefined,
            profile?.full_name || undefined
          )
          .then((s) => active && setCreditSummary(s));
        subscriptionService
          .getMemberDocsPayments(user.id)
          .then((items) => active && setDocsPayments(items));
        referralLoyaltyService
          .getDiscountPreview(user.id)
          .then((d) => active && setActiveDiscount(d));
      }
    };
    window.addEventListener('sandrino:credits-updated', onUpdated);
    return () => {
      active = false;
      window.removeEventListener('sandrino:credits-updated', onUpdated);
    };
  }, [user?.id, profile?.full_name]);

  const formatValidity = (plan: SubscriptionPlan) => formatPlanValidityLabel(plan);

  return (
    <>
      {/* HERO */}
      <PageBanner
        image="hero_studio"
        imageAlt="Abonnements et Crédits SANDRINO DOCS"
        kicker={
          <>
            <Crown size={15} />
            SANDRINO DOCS · Abonnements &amp; Crédits
          </>
        }
        title={
          <>
            CHOISIS TA FORMULE <span className="text-emerald-400">SANDRINO DOCS</span>
          </>
        }
        subtitle="Un crédit correspond à une création réussie de document par intelligence artificielle. Modifie tes textes, change de modèle visuel et exporte tes fichiers PDF sans jamais consommer de crédit supplémentaire."
      >
        <div className="inline-flex flex-wrap items-center justify-center gap-x-6 gap-y-2 px-5 py-3 rounded-2xl bg-white/10 border border-white/15 text-xs text-slate-200 backdrop-blur-sm">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles size={14} className="text-emerald-400" />
            1 crédit = 1 création réussie
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-emerald-400" />
            Échec IA = 0 crédit déduit
          </span>
          <span className="inline-flex items-center gap-1.5">
            <FileCheck2 size={14} className="text-emerald-400" />
            Édition &amp; PDF illimités
          </span>
        </div>
      </PageBanner>

      {/* SOLDE ACTUEL DU MEMBRE (SI CONNECTÉ) */}
      {user && creditSummary && (
        <section className="bg-white border-b border-brand-grey py-6">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="p-5 sm:p-6 rounded-3xl bg-brand-grey/60 border border-brand-grey flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-green block">
                  Votre situation actuelle · SANDRINO DOCS
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-lg font-black text-brand-navy">
                    {creditSummary.account.planName}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold uppercase ${
                      creditSummary.effectiveStatus === 'active'
                        ? 'bg-emerald-100 text-emerald-800'
                        : creditSummary.effectiveStatus === 'suspended'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {creditSummary.effectiveStatus === 'active'
                      ? 'Actif'
                      : creditSummary.effectiveStatus === 'suspended'
                      ? 'Suspendu'
                      : creditSummary.effectiveStatus === 'expired'
                      ? 'Expiré'
                      : 'Crédits épuisés'}
                  </span>
                </div>
                <p className="text-xs text-brand-navy/65">
                  {creditSummary.account.expiresAt
                    ? `Expire le ${new Date(creditSummary.account.expiresAt).toLocaleDateString('fr-FR')}`
                    : 'Formule découverte sans expiration calendaire (usage unique)'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="px-4 py-2.5 rounded-2xl bg-white border border-brand-grey text-center min-w-[100px]">
                  <span className="text-[10px] font-bold uppercase text-brand-navy/50 block">
                    Achetés
                  </span>
                  <span className="text-2xl font-black text-brand-navy tabular-nums">
                    {creditSummary.account.purchasedCreditsAvailable ?? creditSummary.account.creditsAvailable}
                  </span>
                </div>
                <div className="px-4 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center min-w-[100px]">
                  <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                    Bonus
                  </span>
                  <span className="text-2xl font-black text-brand-green tabular-nums">
                    {creditSummary.account.bonusCreditsAvailable ?? 0}
                  </span>
                </div>
                <div className="px-4 py-2.5 rounded-2xl bg-white border border-brand-grey text-center min-w-[100px]">
                  <span className="text-[10px] font-bold uppercase text-brand-navy/50 block">
                    Utilisés
                  </span>
                  <span className="text-2xl font-black text-brand-navy tabular-nums">
                    {creditSummary.account.creditsUsed}
                  </span>
                </div>
                <Link to="/dashboard?tab=referrals">
                  <Button variant="secondary" size="sm" className="rounded-xl text-xs">
                    <Gift size={14} className="mr-1.5" />
                    Gagner des crédits bonus
                  </Button>
                </Link>
                <Link to="/dashboard?tab=docs">
                  <Button variant="outline" size="sm" className="rounded-xl text-xs">
                    Mon historique
                  </Button>
                </Link>
              </div>
            </div>

            {activeDiscount && (
              <div className="mt-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-semibold">
                  <Gift size={15} className="text-brand-green shrink-0" />
                  Avantage fidélité actif : <strong>{activeDiscount.label}</strong> appliqué automatiquement sur les formules éligibles au paiement.
                </span>
                <Link to="/parrainage" className="font-bold text-brand-green hover:underline shrink-0">
                  Voir mon programme fidélité
                </Link>
              </div>
            )}

            {creditSummary.pendingOrders.length > 0 && (
              <div className="mt-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Clock size={16} className="text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    Vous avez <strong>{creditSummary.pendingOrders.length}</strong> demande(s) de paiement Mobile Money en statut <strong>EN ATTENTE</strong> (
                    {creditSummary.pendingOrders.map((o) => `${o.planName} · ${o.orderNumber}`).join(', ')}
                    ). Vos crédits seront ajoutés automatiquement dès validation par l&apos;administration.
                  </span>
                </div>
                <Link to="/dashboard?tab=docs" className="font-bold text-brand-green hover:underline shrink-0">
                  Suivre mes paiements
                </Link>
              </div>
            )}

            {docsPayments.length > 0 && docsPayments[0].status === 'rejected' && creditSummary.pendingOrders.length === 0 && (
              <div className="mt-4 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span>
                  Dernière demande refusée ({docsPayments[0].planName} · Réf. {docsPayments[0].transactionRef}) :{' '}
                  <strong>{docsPayments[0].rejectionReason || 'Merci de vérifier la référence.'}</strong>
                </span>
                <Link to="/dashboard?tab=docs" className="font-bold text-red-800 hover:underline shrink-0">
                  Voir les détails
                </Link>
              </div>
            )}
          </div>
        </section>
      )}

      {/* GRILLE DES 4 FORMULES */}
      <section className="py-14 sm:py-20 bg-brand-grey min-h-[55vh]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-12">
          {loadingPlans ? (
            <div className="py-16 text-center">
              <Loader2 className="animate-spin text-brand-green mx-auto mb-3" size={30} />
              <p className="text-xs font-bold text-brand-navy/60">
                Chargement des formules SANDRINO DOCS...
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch">
              {plans.map((plan) => {
                const isFree = plan.price <= 0;
                const isHighlighted = Boolean(plan.isHighlighted);
                const freeAlreadyConsumed =
                  isFree &&
                  Boolean(creditSummary?.account.freeGrantedOnce) &&
                  creditSummary?.account.planId === 'free' &&
                  (creditSummary?.account.creditsAvailable || 0) <= 0;

                return (
                  <div
                    key={plan.id}
                    className={`relative rounded-3xl p-6 sm:p-7 flex flex-col justify-between transition-all ${
                      isHighlighted
                        ? 'bg-brand-navy text-white border-2 border-brand-green shadow-xl'
                        : 'bg-white text-brand-navy border border-brand-grey shadow-sm'
                    }`}
                  >
                    {isHighlighted && (
                      <span className="inline-block self-start px-3 py-1 rounded-xl bg-brand-green text-white text-[10px] font-black uppercase tracking-wider mb-4">
                        Recommandé
                      </span>
                    )}

                    <div className="space-y-4">
                      <div>
                        <h2
                          className={`text-lg font-black tracking-tight break-words ${
                            isHighlighted ? 'text-white' : 'text-brand-navy'
                          }`}
                        >
                          {plan.name}
                        </h2>
                        <p
                          className={`text-xs mt-1.5 leading-relaxed whitespace-pre-wrap break-words ${
                            isHighlighted ? 'text-slate-300' : 'text-brand-navy/65'
                          }`}
                        >
                          {plan.description}
                        </p>
                      </div>

                      <div className="py-4 border-y border-current/10 space-y-2">
                        {(() => {
                          const planEligibleForDiscount =
                            !isFree &&
                            activeDiscount &&
                            (activeDiscount.eligiblePlanIds.length === 0 ||
                              activeDiscount.eligiblePlanIds.includes(plan.id));
                          const discountedPrice = planEligibleForDiscount
                            ? Math.max(
                                0,
                                Math.round(plan.price * (1 - activeDiscount.discountPercent / 100))
                              )
                            : plan.price;
                          return (
                            <>
                              <div className="flex items-baseline gap-2 flex-wrap">
                                <span className="text-3xl font-black tabular-nums">
                                  {discountedPrice === 0 ? '0' : discountedPrice.toLocaleString('fr-FR')}
                                </span>
                                <span
                                  className={`text-xs font-bold uppercase ${
                                    isHighlighted ? 'text-brand-green' : 'text-brand-navy/60'
                                  }`}
                                >
                                  FCFA
                                </span>
                                {planEligibleForDiscount && (
                                  <span
                                    className={`text-xs line-through tabular-nums ${
                                      isHighlighted ? 'text-slate-400' : 'text-brand-navy/40'
                                    }`}
                                  >
                                    {plan.price.toLocaleString('fr-FR')} FCFA
                                  </span>
                                )}
                              </div>
                              {planEligibleForDiscount && (
                                <p className="text-[11px] font-bold text-brand-green">
                                  Réduction fidélité -{activeDiscount.discountPercent}% incluse
                                </p>
                              )}
                            </>
                          );
                        })()}

                        <div className="flex flex-col gap-1.5 text-xs font-bold">
                          <span
                            className={`inline-flex items-center gap-1.5 ${
                              isHighlighted ? 'text-brand-green' : 'text-brand-green'
                            }`}
                          >
                            <Coins size={14} />
                            {formatCreditsCount(plan.credits)} incluse{plan.credits > 1 ? 's' : ''}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 ${
                              isHighlighted ? 'text-slate-300' : 'text-brand-navy/65'
                            }`}
                          >
                            <Calendar size={14} />
                            {formatValidity(plan)}
                          </span>
                        </div>
                      </div>

                      <ul className="space-y-2.5 text-xs">
                        {normalizeSubscriptionPlanFeatures(plan).map((feat, featIdx) => (
                          <li key={`${plan.id}-feat-${featIdx}`} className="flex items-start gap-2">
                            <CheckCircle2
                              size={15}
                              className="text-brand-green shrink-0 mt-0.5"
                            />
                            <span
                              className={`whitespace-pre-wrap break-words ${
                                isHighlighted ? 'text-slate-200' : 'text-brand-navy/80'
                              }`}
                            >
                              {feat}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-6 mt-6 space-y-2.5">
                      {isFree ? (
                        freeAlreadyConsumed ? (
                          <div className="w-full py-3 px-4 rounded-2xl bg-brand-grey text-brand-navy/65 text-xs font-bold text-center">
                            Offre découverte déjà utilisée
                          </div>
                        ) : (
                          <Link to={user ? '/docs/catalogue' : '/register'}>
                            <Button
                              variant={isHighlighted ? 'secondary' : 'outline'}
                              size="md"
                              className="w-full rounded-2xl text-xs font-bold"
                            >
                              {user ? 'Utiliser mon accès découverte' : 'Créer un compte (1 gratuit)'}
                              <ArrowRight size={14} className="ml-1.5" />
                            </Button>
                          </Link>
                        )
                      ) : (
                        <>
                          <Link to={`/checkout?type=subscription&id=${encodeURIComponent(plan.id)}`} className="block">
                            <Button
                              variant="secondary"
                              size="md"
                              className="w-full rounded-2xl text-xs font-black uppercase tracking-wide"
                            >
                              Choisir cette formule
                              <ArrowRight size={14} className="ml-1.5" />
                            </Button>
                          </Link>
                          {(() => {
                            const safePlanPayUrl = sanitizeExternalPaymentUrl(plan.externalPaymentUrl);
                            if (!safePlanPayUrl) return null;
                            return (
                              <a
                                href={safePlanPayUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-2xl text-xs font-extrabold transition-colors whitespace-nowrap border ${
                                  isHighlighted
                                    ? 'bg-white/10 hover:bg-white/20 text-white border-white/20'
                                    : 'bg-emerald-50 hover:bg-emerald-100 text-brand-navy border-emerald-200'
                                }`}
                              >
                                <Globe size={14} className="text-brand-green shrink-0" />
                                Hors du Togo : Payer en ligne
                                <ExternalLink size={13} className="shrink-0" />
                              </a>
                            );
                          })()}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* NOTE CLAIRE SUR LE PAIEMENT MANUEL ET L'INDÉPENDANCE BOUTIQUE/SERVICES */}
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm grid grid-cols-1 md:grid-cols-2 gap-6 text-xs sm:text-sm text-brand-navy/75">
            <div className="space-y-2">
              <h3 className="font-black text-brand-navy uppercase text-sm flex items-center gap-2">
                <ShieldCheck size={17} className="text-brand-green" />
                Activation sécurisée par validation réelle
              </h3>
              <p className="leading-relaxed">
                Les paiements des formules payantes s&apos;effectuent via{' '}
                <strong>Flooz Togo</strong>, <strong>Mixx by Yas Togo</strong> ou via le lien de paiement international (pour les clients situés hors du Togo).
                Votre abonnement et vos crédits sont activés dès confirmation par l&apos;administration SANDRINO.
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="font-black text-brand-navy uppercase text-sm flex items-center gap-2">
                <FileText size={17} className="text-brand-green" />
                Documents conservés à vie
              </h3>
              <p className="leading-relaxed">
                Même si votre formule arrive à expiration ou que vos crédits sont épuisés, tous les documents déjà créés et vos PDF exportés restent accessibles à tout moment dans votre{' '}
                <Link to="/dashboard?tab=docs" className="text-brand-green font-bold hover:underline">
                  Espace Membre
                </Link>
                . La Boutique et les Services à l&apos;unité restent indépendants sans abonnement.
              </p>
            </div>
          </div>

          {/* CARTE SANDRINO AFFILIATION */}
          <div className="bg-brand-navy text-white p-6 sm:p-9 rounded-3xl border border-emerald-500/25 overflow-hidden flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-2 min-w-0">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">
                <Handshake size={15} className="shrink-0" />
                SANDRINO AFFILIATION · Abonnements DOCS
              </p>
              <h3 className="text-lg sm:text-2xl font-extrabold uppercase tracking-tight text-white">
                Gagnez des commissions FCFA sur les abonnements recommandés
              </h3>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                En complément des crédits bonus de parrainage, les partenaires SANDRINO AFFILIATION perçoivent des commissions retirables sur chaque formule souscrite via leur lien.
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
