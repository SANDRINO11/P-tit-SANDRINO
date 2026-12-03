import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Coins,
  Crown,
  Gift,
  Handshake,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  referralLoyaltyService,
  savePendingReferralCode,
} from '../lib/referralLoyaltyService';
import type { PublicReferralProgramPayload } from '../types/sandrino';
import { Button } from '../components/ui/Button';
import { resolveMediaUrl } from '../lib/mediaAssets';

export const ReferralProgramPage = () => {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<PublicReferralProgramPayload | null>(null);

  const refFromUrl = searchParams.get('ref') || undefined;

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        if (refFromUrl) {
          savePendingReferralCode(refFromUrl);
          await referralLoyaltyService.trackVisitCode(refFromUrl);
        }
        const payload = await referralLoyaltyService.previewPublicProgram(refFromUrl);
        if (active) setData(payload);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [refFromUrl]);

  if (loading) {
    return (
      <div className="min-h-[65vh] bg-brand-grey flex flex-col items-center justify-center p-6">
        <Loader2 className="animate-spin text-brand-green mb-3" size={32} />
        <p className="text-xs font-bold text-brand-navy/60">
          Chargement du programme de fidélité et de parrainage...
        </p>
      </div>
    );
  }

  const refCfg = data?.referralConfig;
  const loyCfg = data?.loyaltyConfig;
  const sponsorPreview = data?.sponsorPreview;
  const eligiblePlansText =
    refCfg && refCfg.eligiblePlanIds.length > 0 && data?.plans
      ? data.plans
          .filter((p) => refCfg.eligiblePlanIds.includes(p.id))
          .map((p) => p.name)
          .join(', ')
      : 'Toutes les formules payantes';

  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden bg-brand-navy text-white pt-16 sm:pt-20 pb-16 sm:pb-20 border-b border-white/10">
        <div className="absolute inset-0 z-0 pointer-events-none select-none">
          <img
            src={resolveMediaUrl('hero_learning')}
            alt="Programme de parrainage et fidélité SANDRINO"
            decoding="async"
            className="h-full w-full object-cover opacity-30 scale-[1.02]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#071024]/90 via-[#0B1730]/80 to-[#0B1730]/95" />
        </div>

        <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 text-center">
          <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-400 mb-4">
            <Gift size={15} />
            SANDRINO DOCS · Parrainage &amp; Fidélité
          </span>
          <h1 className="text-3xl sm:text-5xl font-black uppercase tracking-tight leading-tight text-balance mb-5 text-white">
            {refCfg?.programHeadline ||
              'Parrainez vos contacts et cumulez des crédits bonus'}
          </h1>
          <p className="text-sm sm:text-lg text-slate-200 leading-relaxed max-w-3xl mx-auto mb-8">
            {refCfg?.programSubtitle ||
              'Recommandez SANDRINO DOCS autour de vous et recevez des crédits bonus séparés dès confirmation de paiement par notre équipe.'}
          </p>

          {sponsorPreview && sponsorPreview.valid && (
            <div className="max-w-xl mx-auto mb-8 p-4 rounded-2xl bg-emerald-950/60 border border-brand-green/50 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-brand-green">
                  Invitation détectée ({sponsorPreview.code})
                </p>
                <p className="text-sm text-white mt-0.5">
                  Invité par <strong>{sponsorPreview.sponsorDisplayName}</strong>.
                  {refCfg && refCfg.refereeBonusCredits > 0
                    ? ` Recevez +${refCfg.refereeBonusCredits} crédit(s) bonus dès validation de votre premier abonnement payant.`
                    : ''}
                </p>
              </div>
              <Link
                to={`/register?ref=${encodeURIComponent(sponsorPreview.code)}`}
                className="shrink-0"
              >
                <Button variant="secondary" size="sm" className="rounded-xl text-xs font-bold">
                  Créer mon compte
                  <ArrowRight size={14} className="ml-1.5" />
                </Button>
              </Link>
            </div>
          )}

          {refCfg && !refCfg.enabled && (
            <div className="max-w-xl mx-auto mb-8 p-4 rounded-2xl bg-amber-950/60 border border-amber-400/40 text-xs text-amber-100">
              Le programme de parrainage est temporairement suspendu par l&apos;administration. Vos historiques et crédits déjà obtenus restent intégralement conservés.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            {user ? (
              <Link to="/dashboard?tab=referrals">
                <Button variant="secondary" size="lg" className="rounded-2xl font-black text-xs uppercase tracking-wider">
                  Accéder à Mon parrainage
                  <ArrowRight size={16} className="ml-2" />
                </Button>
              </Link>
            ) : (
              <Link to={sponsorPreview?.valid ? `/register?ref=${encodeURIComponent(sponsorPreview.code)}` : '/register'}>
                <Button variant="secondary" size="lg" className="rounded-2xl font-black text-xs uppercase tracking-wider">
                  Rejoindre &amp; obtenir mon lien
                  <ArrowRight size={16} className="ml-2" />
                </Button>
              </Link>
            )}
            <Link to="/subscriptions">
              <Button variant="outline" size="lg" className="rounded-2xl border-white/25 text-white hover:bg-white/10 text-xs font-bold">
                Voir les abonnements DOCS
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* COMMENT FONCTIONNE LE PARRAINAGE & RÉCOMPENSES */}
      <section className="py-14 sm:py-20 bg-white border-b border-brand-grey">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-3xl bg-brand-grey/50 border border-brand-grey space-y-2.5">
              <div className="h-10 w-10 rounded-xl bg-brand-navy text-white flex items-center justify-center font-black">
                1
              </div>
              <h2 className="text-base font-black text-brand-navy uppercase">
                Partagez votre lien unique
              </h2>
              <p className="text-xs sm:text-sm text-brand-navy/70 leading-relaxed">
                Chaque membre dispose automatiquement d&apos;un code et d&apos;un lien personnel prêt à copier ou partager sur WhatsApp.
              </p>
            </div>

            <div className="p-6 rounded-3xl bg-brand-grey/50 border border-brand-grey space-y-2.5">
              <div className="h-10 w-10 rounded-xl bg-brand-navy text-white flex items-center justify-center font-black">
                2
              </div>
              <h2 className="text-base font-black text-brand-navy uppercase">
                Inscription et abonnement payant
              </h2>
              <p className="text-xs sm:text-sm text-brand-navy/70 leading-relaxed">
                Votre filleul crée un compte valide via votre lien puis souscrit une formule éligible ({eligiblePlansText}).
              </p>
            </div>

            <div className="p-6 rounded-3xl bg-emerald-50 border border-emerald-200 space-y-2.5">
              <div className="h-10 w-10 rounded-xl bg-brand-green text-white flex items-center justify-center font-black">
                3
              </div>
              <h2 className="text-base font-black text-brand-navy uppercase">
                Crédits bonus après confirmation
              </h2>
              <p className="text-xs sm:text-sm text-brand-navy/75 leading-relaxed">
                Dès confirmation réelle du paiement par l&apos;administration, vous recevez{' '}
                <strong className="tabular-nums">+{refCfg?.sponsorBonusCredits ?? 0}</strong> crédit(s) bonus
                {refCfg && refCfg.refereeBonusCredits > 0
                  ? ` et votre filleul reçoit +${refCfg.refereeBonusCredits} crédit(s) bonus.`
                  : '.'}
              </p>
            </div>
          </div>

          {refCfg && (
            <div className="p-6 sm:p-8 rounded-3xl bg-brand-grey/40 border border-brand-grey grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                  Bonus Parrain
                </span>
                <span className="text-2xl font-black text-brand-green tabular-nums">
                  +{refCfg.sponsorBonusCredits} crédits
                </span>
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                  Bonus Filleul
                </span>
                <span className="text-2xl font-black text-brand-navy tabular-nums">
                  +{refCfg.refereeBonusCredits} crédits
                </span>
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                  Validité des crédits bonus
                </span>
                <span className="text-2xl font-black text-brand-navy tabular-nums">
                  {refCfg.bonusValidityDays ? `${refCfg.bonusValidityDays} jours` : 'Illimitée'}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                  Montant minimum payé
                </span>
                <span className="text-2xl font-black text-brand-navy tabular-nums">
                  {refCfg.minPaymentAmountFcfa.toLocaleString('fr-FR')} FCFA
                </span>
              </div>
            </div>
          )}

          <div className="flex items-start gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-brand-navy/75">
            <ShieldCheck size={18} className="text-brand-green shrink-0 mt-0.5" />
            <span>
              <strong>Contrôle anti-fraude actif :</strong> l&apos;auto-parrainage, les doubles récompenses sur une même transaction, les faux comptes et les paiements non confirmés par l&apos;administration ne génèrent aucune récompense. Un compte ne peut être associé qu&apos;à un seul parrain.
            </span>
          </div>
        </div>
      </section>

      {/* PROGRAMME DE FIDÉLITÉ */}
      {loyCfg && loyCfg.enabled && (
        <section className="py-14 sm:py-20 bg-brand-grey">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
            <div className="text-center max-w-2xl mx-auto">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-brand-green mb-2">
                <Crown size={15} />
                Programme de fidélité SANDRINO DOCS
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-brand-navy uppercase tracking-tight">
                Évoluez par paliers et débloquez des avantages
              </h2>
              <p className="text-xs sm:text-sm text-brand-navy/70 mt-2">
                Cumulez des points grâce à vos créations de documents, renouvellements réguliers, parrainages confirmés et participation à la communauté.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {loyCfg.tiers.map((tier) => (
                <div
                  key={tier.id}
                  className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-sm font-black uppercase tracking-wide"
                      style={{ color: tier.accentColor }}
                    >
                      {tier.name}
                    </span>
                    <span className="text-xs font-bold tabular-nums text-brand-navy/60">
                      {tier.minPoints} pts
                    </span>
                  </div>
                  {tier.discountPercent ? (
                    <div className="text-xs font-extrabold text-brand-green">
                      Réduction -{tier.discountPercent}% sur abonnement
                    </div>
                  ) : null}
                  <ul className="space-y-1.5 text-xs text-brand-navy/75">
                    {tier.perks.map((perk) => (
                      <li key={perk} className="flex items-start gap-2">
                        <CheckCircle2 size={14} className="text-brand-green shrink-0 mt-0.5" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {loyCfg.rules.some((r) => r.isActive) && (
              <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
                <h3 className="text-base font-black text-brand-navy uppercase flex items-center gap-2">
                  <Sparkles size={18} className="text-brand-green" />
                  Objectifs et récompenses automatiques
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {loyCfg.rules
                    .filter((r) => r.isActive)
                    .map((rule) => (
                      <div
                        key={rule.id}
                        className="p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-sm text-brand-navy">{rule.title}</div>
                          <p className="text-xs text-brand-navy/65 mt-1">{rule.description}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-brand-green pt-1">
                          {rule.rewardCredits > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <Coins size={13} /> +{rule.rewardCredits} crédit(s) bonus
                            </span>
                          )}
                          {rule.discountPercent ? (
                            <span className="inline-flex items-center gap-1">
                              <Award size={13} /> Réduction -{rule.discountPercent}%
                            </span>
                          ) : null}
                          {rule.perkLabel ? <span>{rule.perkLabel}</span> : null}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* CLASSEMENT PUBLIC DES MEILLEURS PARRAINS (SI ACTIVÉ) */}
      {refCfg?.leaderboardPublic && data && data.leaderboard.length > 0 && (
        <section className="py-14 bg-white border-t border-brand-grey">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 space-y-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-brand-green block">
                  Classement vérifié
                </span>
                <h2 className="text-2xl font-black text-brand-navy uppercase flex items-center gap-2 mt-1">
                  <Trophy size={22} className="text-brand-green" />
                  Meilleurs parrains SANDRINO DOCS
                </h2>
              </div>
              <span className="text-xs text-brand-navy/55 inline-flex items-center gap-1.5">
                <Users size={14} /> Données anonymisées
              </span>
            </div>

            <div className="rounded-3xl border border-brand-grey overflow-hidden bg-white">
              <div className="divide-y divide-brand-grey">
                {data.leaderboard.map((entry) => (
                  <div
                    key={`${entry.rank}-${entry.displayName}`}
                    className="px-5 py-4 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <span className="h-8 w-8 rounded-xl bg-brand-navy text-white text-xs font-black flex items-center justify-center tabular-nums shrink-0">
                        #{entry.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-brand-navy truncate">
                          {entry.displayName}
                        </div>
                        <div
                          className="text-[11px] font-bold"
                          style={{ color: entry.tierAccentColor }}
                        >
                          Niveau {entry.tierName}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-5 text-right shrink-0">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-brand-navy/45 block">
                          Filleuls payants
                        </span>
                        <span className="text-sm font-black text-brand-navy tabular-nums">
                          {entry.confirmedReferralsCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-brand-navy/45 block">
                          Bonus gagnés
                        </span>
                        <span className="text-sm font-black text-brand-green tabular-nums">
                          +{entry.totalBonusCreditsEarned}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* PASSERELLE VERS SANDRINO AFFILIATION (COMMISSIONS FCFA) */}
      <section className="py-14 bg-white border-t border-brand-grey">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="rounded-3xl bg-brand-navy text-white p-6 sm:p-10 border border-emerald-500/25 overflow-hidden flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-2.5 min-w-0">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">
                <Handshake size={16} className="shrink-0" />
                SANDRINO AFFILIATION · Commissions en FCFA
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-white">
                Vous souhaitez aussi gagner des commissions retirables en argent ?
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                Le Parrainage offre des crédits bonus SANDRINO DOCS. Pour percevoir des commissions en FCFA sur les ventes de la Boutique, des Services et des Abonnements, rejoignez le programme officiel <strong>SANDRINO AFFILIATION</strong>.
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
