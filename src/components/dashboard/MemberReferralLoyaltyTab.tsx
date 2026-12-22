import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Crown,
  ExternalLink,
  Gift,
  Loader2,
  Share2,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { referralLoyaltyService } from '../../lib/referralLoyaltyService';
import type {
  LoyaltyRuleConfig,
  MemberLoyaltyMetricsSnapshot,
  MemberReferralDashboardPayload,
  ReferralAttributionStatus,
} from '../../types/sandrino';
import { Button } from '../ui/Button';

interface MemberReferralLoyaltyTabProps {
  userId: string;
  userEmail?: string;
  userName?: string;
}

function getRuleProgressValue(
  trigger: LoyaltyRuleConfig['triggerType'],
  metrics: MemberLoyaltyMetricsSnapshot
): number {
  switch (trigger) {
    case 'tenure_months':
      return metrics.tenureMonths;
    case 'regular_renewals':
      return metrics.confirmedRenewalsCount;
    case 'active_member':
      return metrics.docsCreatedCount;
    case 'regular_service_usage':
      return metrics.docsCreatedCount + metrics.paidOrdersCount;
    case 'community_participation':
      return metrics.communityActionsCount;
    default:
      return 0;
  }
}

function getStatusLabel(status: ReferralAttributionStatus): {
  label: string;
  tone: string;
} {
  switch (status) {
    case 'rewarded':
      return {
        label: 'Confirmé & récompensé',
        tone: 'bg-emerald-100 text-emerald-800',
      };
    case 'qualified_paid':
      return {
        label: 'Paiement confirmé',
        tone: 'bg-emerald-50 text-emerald-800',
      };
    case 'pending_payment':
      return {
        label: 'Paiement en attente de validation',
        tone: 'bg-amber-100 text-amber-900',
      };
    case 'blocked_fraud':
      return {
        label: 'Bloqué par sécurité',
        tone: 'bg-red-100 text-red-800',
      };
    default:
      return {
        label: 'Inscrit · Abonnement non souscrit',
        tone: 'bg-slate-100 text-slate-700',
      };
  }
}

export const MemberReferralLoyaltyTab: React.FC<MemberReferralLoyaltyTabProps> = ({
  userId,
  userEmail,
  userName,
}) => {
  const [data, setData] = useState<MemberReferralDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedType, setCopiedType] = useState<'link' | 'code' | null>(null);
  const [communityMsg, setCommunityMsg] = useState<string | null>(null);
  const [targetDestination, setTargetDestination] = useState<string>('register');

  const loadData = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const payload = await referralLoyaltyService.getMemberDashboard(
        userId,
        userEmail,
        userName
      );
      setData(payload);
    } finally {
      setLoading(false);
    }
  }, [userId, userEmail, userName]);

  useEffect(() => {
    loadData();
    const onCreditsUpdated = () => loadData();
    window.addEventListener('sandrino:credits-updated', onCreditsUpdated);
    return () => window.removeEventListener('sandrino:credits-updated', onCreditsUpdated);
  }, [loadData]);

  if (loading && !data) {
    return (
      <div className="py-16 text-center">
        <Loader2 className="animate-spin text-brand-green mx-auto mb-3" size={28} />
        <p className="text-xs font-bold text-brand-navy/60">
          Chargement de votre espace parrainage &amp; fidélité...
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-8 rounded-3xl bg-white border border-brand-grey text-center text-sm text-brand-navy/70">
        Impossible de charger les données de parrainage pour le moment.
      </div>
    );
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const REFERRAL_TARGETS = [
    { id: 'register', label: 'Inscription directe', path: '/register' },
    { id: 'shop', label: 'Boutique', path: '/shop' },
    { id: 'services', label: 'Services', path: '/services' },
    { id: 'docs', label: 'SANDRINO DOCS', path: '/docs' },
    { id: 'subscriptions', label: 'Abonnements DOCS', path: '/subscriptions' },
    { id: 'parrainage', label: 'Programme parrainage', path: '/parrainage' },
    { id: 'home', label: 'Accueil', path: '/' },
  ];
  const selectedRefTarget =
    REFERRAL_TARGETS.find((t) => t.id === targetDestination) || REFERRAL_TARGETS[0];
  const referralUrl = `${origin}${selectedRefTarget.path}?ref=${encodeURIComponent(
    data.codeRecord.code
  )}`;
  const whatsappMessage = `Rejoins SANDRINO (${selectedRefTarget.label}) avec mon lien de parrainage (${data.codeRecord.code})${
    data.config.refereeBonusCredits > 0
      ? ` pour recevoir +${data.config.refereeBonusCredits} crédit(s) bonus`
      : ''
  } : ${referralUrl}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

  const handleCopy = async (text: string, type: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2200);
      if (type === 'link') {
        const res = await referralLoyaltyService.recordCommunityAction({
          userId,
          userEmail,
          userName,
          actionType: 'copy_referral_link',
        });
        if (res?.recorded) {
          setCommunityMsg('Partage enregistré dans votre suivi fidélité.');
          loadData();
        }
      }
    } catch {
      // ignore clipboard errors
    }
  };

  const handleWhatsAppShareClick = async () => {
    const res = await referralLoyaltyService.recordCommunityAction({
      userId,
      userEmail,
      userName,
      actionType: 'whatsapp_share',
    });
    if (res?.recorded) {
      setCommunityMsg('Partage WhatsApp comptabilisé pour votre fidélité.');
      loadData();
    }
  };

  const tiersAsc = [...data.loyaltyConfig.tiers].sort((a, b) => a.minPoints - b.minPoints);
  const currentTier =
    tiersAsc.find((t) => t.id === data.loyaltyState.currentTierId) || tiersAsc[0];
  const progressPct = data.nextTier
    ? Math.min(
        100,
        Math.max(
          5,
          Math.round(
            ((data.loyaltyMetrics.loyaltyPoints - (currentTier?.minPoints || 0)) /
              Math.max(1, data.nextTier.minPoints - (currentTier?.minPoints || 0))) *
              100
          )
        )
      )
    : 100;

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="bg-white p-5 sm:p-7 rounded-3xl border border-brand-grey shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-brand-green inline-flex items-center gap-1.5">
            <Gift size={14} />
            Mon parrainage &amp; fidélité
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight mt-1">
            Recommandez SANDRINO DOCS
          </h2>
          <p className="text-xs sm:text-sm text-brand-navy/65 mt-1 max-w-2xl">
            {data.programEnabled
              ? `Gagnez +${data.config.sponsorBonusCredits} crédit(s) bonus dès que votre filleul crée un compte valide et obtient la confirmation administrative d'un abonnement payant.`
              : 'Le programme de parrainage est actuellement désactivé par l’administration. Vos récompenses et historiques restent disponibles ci-dessous.'}
          </p>
        </div>
        <Link to="/parrainage" className="shrink-0">
          <Button variant="outline" size="sm" className="rounded-xl text-xs w-full sm:w-auto">
            Présentation du programme
            <ExternalLink size={14} className="ml-1.5" />
          </Button>
        </Link>
      </div>

      {data.codeRecord.suspended && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-start gap-3">
          <AlertTriangle size={18} className="text-red-600 shrink-0 mt-0.5" />
          <div>
            <strong>Code de parrainage suspendu :</strong>{' '}
            {data.codeRecord.suspendedReason ||
              "Votre accès parrainage a été suspendu par l'administration."}
          </div>
        </div>
      )}

      {communityMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 size={16} className="text-brand-green shrink-0" />
          <span>{communityMsg}</span>
        </div>
      )}

      {/* MON CODE & MON LIEN DE PARRAINAGE (OPTIMISÉ MOBILE) */}
      <div className="bg-brand-navy text-white p-5 sm:p-7 rounded-3xl space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-4 space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-green block">
              Votre code personnel
            </span>
            <div className="flex items-center gap-2">
              <div className="px-4 py-3 rounded-2xl bg-white/10 border border-white/15 font-mono font-black text-lg tracking-wider flex-grow text-center sm:text-left">
                {data.codeRecord.code}
              </div>
              <button
                type="button"
                onClick={() => handleCopy(data.codeRecord.code, 'code')}
                className="min-h-[46px] px-4 rounded-2xl bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Copy size={15} />
                {copiedType === 'code' ? 'Copié' : 'Code'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-8 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 block">
                Votre lien de parrainage personnel
              </span>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="referral-target-select"
                  className="text-[10px] font-bold uppercase tracking-wider text-slate-300 whitespace-nowrap"
                >
                  Destination :
                </label>
                <select
                  id="referral-target-select"
                  value={targetDestination}
                  onChange={(e) => setTargetDestination(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 border border-white/20 text-[11px] font-bold text-white focus:outline-none focus:border-brand-green cursor-pointer"
                >
                  {REFERRAL_TARGETS.map((t) => (
                    <option key={t.id} value={t.id} className="text-brand-navy bg-white">
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                readOnly
                value={referralUrl}
                onClick={(e) => (e.target as HTMLInputElement).select()}
                className="flex-grow px-4 py-3 rounded-2xl bg-white/10 border border-white/15 text-xs font-mono text-white outline-none min-h-[46px]"
              />
              <button
                type="button"
                onClick={() => handleCopy(referralUrl, 'link')}
                className="min-h-[46px] px-5 rounded-2xl bg-white text-brand-navy hover:bg-slate-100 text-xs font-black uppercase tracking-wide inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shrink-0"
              >
                <Copy size={15} />
                {copiedType === 'link' ? 'Lien copié' : 'Copier le lien'}
              </button>
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleWhatsAppShareClick}
                className="min-h-[46px] px-5 rounded-2xl bg-[#25D366] hover:bg-[#20be5c] text-white text-xs font-black uppercase tracking-wide inline-flex items-center justify-center gap-2 transition-colors shrink-0"
              >
                <Share2 size={15} />
                WhatsApp
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* SOLDE SÉPARÉ DES CRÉDITS ACHETÉS VS CRÉDITS BONUS */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-brand-navy uppercase">
              Suivi séparé de vos crédits SANDRINO DOCS
            </h3>
            <p className="text-xs text-brand-navy/60">
              Vos crédits bonus de parrainage et de fidélité sont suivis distinctement de vos crédits achetés.
            </p>
          </div>
          <span className="text-xs font-black text-brand-navy tabular-nums">
            Total disponible : {data.creditsBreakdown.totalCreditsAvailable} crédit(s)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-brand-grey/50 border border-brand-grey flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase text-brand-navy/55 block">
                Crédits achetés / formule
              </span>
              <span className="text-2xl font-black text-brand-navy tabular-nums">
                {data.creditsBreakdown.purchasedCreditsAvailable}
              </span>
            </div>
            <Coins size={22} className="text-brand-navy/40" />
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase text-emerald-800 block">
                Crédits bonus actifs
              </span>
              <span className="text-2xl font-black text-brand-green tabular-nums">
                {data.creditsBreakdown.bonusCreditsAvailable}
              </span>
            </div>
            <Gift size={22} className="text-brand-green" />
          </div>
        </div>

        {data.creditsBreakdown.bonusGrants.length > 0 && (
          <div className="pt-2 space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block">
              Lots de crédits bonus en cours de validité
            </span>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {data.creditsBreakdown.bonusGrants.map((g) => (
                <div
                  key={g.id}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-brand-navy truncate">{g.reason}</div>
                    <div className="text-[11px] text-brand-navy/55">
                      {g.expiresAt
                        ? `Expire le ${new Date(g.expiresAt).toLocaleDateString('fr-FR')}`
                        : 'Sans date d’expiration'}
                    </div>
                  </div>
                  <span className="font-black text-brand-green tabular-nums shrink-0">
                    {g.remaining}/{g.amount}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 5 KPI STATISTIQUES PARRAINAGE */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-brand-grey shadow-sm">
          <span className="text-[10px] font-bold uppercase text-brand-navy/50 block">
            Personnes invitées
          </span>
          <span className="text-2xl font-black text-brand-navy tabular-nums mt-1 block">
            {data.stats.invitedClicks}
          </span>
          <span className="text-[11px] text-brand-navy/50">Clics sur votre lien</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-brand-grey shadow-sm">
          <span className="text-[10px] font-bold uppercase text-brand-navy/50 block">
            Membres inscrits
          </span>
          <span className="text-2xl font-black text-brand-navy tabular-nums mt-1 block">
            {data.stats.registeredCount}
          </span>
          <span className="text-[11px] text-brand-navy/50">Comptes associés</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-brand-grey shadow-sm">
          <span className="text-[10px] font-bold uppercase text-brand-navy/50 block">
            Filleuls ayant payé
          </span>
          <span className="text-2xl font-black text-brand-green tabular-nums mt-1 block">
            {data.stats.paidConfirmedCount}
          </span>
          <span className="text-[11px] text-brand-navy/50">Confirmés par admin</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-brand-grey shadow-sm">
          <span className="text-[10px] font-bold uppercase text-brand-navy/50 block">
            Récompenses obtenues
          </span>
          <span className="text-2xl font-black text-brand-green tabular-nums mt-1 block">
            +{data.stats.rewardsEarnedCredits}
          </span>
          <span className="text-[11px] text-brand-navy/50">Crédits bonus reçus</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-brand-grey shadow-sm col-span-2 sm:col-span-1">
          <span className="text-[10px] font-bold uppercase text-brand-navy/50 block">
            En attente
          </span>
          <span className="text-2xl font-black text-amber-600 tabular-nums mt-1 block">
            {data.stats.pendingPaymentCount}
          </span>
          <span className="text-[11px] text-brand-navy/50">
            Est. +{data.stats.pendingRewardsEstimateCredits} crédit(s)
          </span>
        </div>
      </div>

      {/* PROGRAMME DE FIDÉLITÉ & OBJECTIFS */}
      {data.loyaltyEnabled && (
        <div className="bg-white p-5 sm:p-7 rounded-3xl border border-brand-grey shadow-sm space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-brand-grey">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-brand-green inline-flex items-center gap-1.5">
                <Crown size={14} />
                Votre statut de fidélité
              </span>
              <div className="flex items-center gap-3 mt-1">
                <h3
                  className="text-2xl font-black uppercase"
                  style={{ color: currentTier?.accentColor || '#0B1730' }}
                >
                  Niveau {data.loyaltyState.currentTierName}
                </h3>
                <span className="text-sm font-black text-brand-navy tabular-nums">
                  {data.loyaltyMetrics.loyaltyPoints} pts
                </span>
              </div>
            </div>

            <div className="w-full md:w-72 space-y-1.5">
              <div className="flex justify-between text-[11px] font-bold text-brand-navy/65">
                <span>
                  {data.nextTier
                    ? `Prochain niveau : ${data.nextTier.name}`
                    : 'Niveau maximal atteint'}
                </span>
                <span className="tabular-nums">
                  {data.nextTier
                    ? `${data.loyaltyMetrics.loyaltyPoints} / ${data.nextTier.minPoints} pts`
                    : `${data.loyaltyMetrics.loyaltyPoints} pts`}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-brand-grey overflow-hidden">
                <div
                  className="h-full bg-brand-green rounded-full transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {(data.loyaltyState.activeDiscounts.some((d) => !d.isUsed) ||
            data.loyaltyState.activePerks.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.loyaltyState.activeDiscounts
                .filter((d) => !d.isUsed)
                .map((disc) => (
                  <div
                    key={disc.id}
                    className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-black text-brand-navy">{disc.label}</div>
                      <div className="text-[11px] text-emerald-800 mt-0.5">
                        Utilisable sur votre prochaine souscription DOCS
                        {disc.expiresAt
                          ? ` · Valable jusqu'au ${new Date(disc.expiresAt).toLocaleDateString('fr-FR')}`
                          : ''}
                      </div>
                    </div>
                    <Link to="/subscriptions" className="shrink-0">
                      <Button variant="secondary" size="sm" className="rounded-xl text-xs">
                        Utiliser
                      </Button>
                    </Link>
                  </div>
                ))}

              {data.loyaltyState.activePerks.map((perk) => (
                <div
                  key={perk.id}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-3"
                >
                  <Sparkles size={18} className="text-brand-green shrink-0" />
                  <div className="text-xs">
                    <div className="font-black text-brand-navy">{perk.label}</div>
                    <div className="text-[11px] text-brand-navy/60">
                      Avantage actif
                      {perk.expiresAt
                        ? ` jusqu'au ${new Date(perk.expiresAt).toLocaleDateString('fr-FR')}`
                        : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.loyaltyConfig.rules
              .filter((r) => r.isActive)
              .map((rule) => {
                const achieved = data.loyaltyState.achievedRuleIds.includes(rule.id);
                const curVal = getRuleProgressValue(rule.triggerType, data.loyaltyMetrics);
                const pct = Math.min(100, Math.round((curVal / Math.max(1, rule.thresholdValue)) * 100));
                return (
                  <div
                    key={rule.id}
                    className={`p-4 rounded-2xl border space-y-2.5 ${
                      achieved
                        ? 'bg-emerald-50/60 border-emerald-200'
                        : 'bg-brand-grey/40 border-brand-grey'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-xs sm:text-sm text-brand-navy">
                          {rule.title}
                        </div>
                        <p className="text-[11px] text-brand-navy/65 mt-0.5">{rule.description}</p>
                      </div>
                      {achieved ? (
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase shrink-0">
                          Obtenu
                        </span>
                      ) : (
                        <span className="text-xs font-black text-brand-navy tabular-nums shrink-0">
                          {curVal}/{rule.thresholdValue}
                        </span>
                      )}
                    </div>
                    <div className="h-1.5 rounded-full bg-white overflow-hidden">
                      <div
                        className="h-full bg-brand-green rounded-full"
                        style={{ width: `${achieved ? 100 : pct}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-bold text-brand-green">
                      Récompense :{' '}
                      {[
                        rule.rewardCredits > 0 ? `+${rule.rewardCredits} crédit(s) bonus` : null,
                        rule.discountPercent ? `Réduction -${rule.discountPercent}%` : null,
                        rule.perkLabel || null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* LISTE DES FILLEULS & HISTORIQUE DES RÉCOMPENSES */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4">
          <h3 className="text-sm font-black text-brand-navy uppercase flex items-center gap-2">
            <Users size={16} className="text-brand-green" />
            Vos filleuls parrainés ({data.referrals.length})
          </h3>
          {data.referrals.length === 0 ? (
            <div className="p-6 rounded-2xl bg-brand-grey/40 text-center text-xs text-brand-navy/60">
              Aucun filleul inscrit pour le moment. Partagez votre lien ci-dessus pour commencer.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {data.referrals.map((ref) => {
                const badge = getStatusLabel(ref.status);
                return (
                  <div
                    key={ref.id}
                    className="p-3.5 rounded-2xl bg-brand-grey/40 border border-brand-grey flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-brand-navy truncate">
                        {ref.refereeName}
                      </div>
                      <div className="text-[11px] text-brand-navy/55 mt-0.5">
                        Inscrit le {new Date(ref.createdAt).toLocaleDateString('fr-FR')}
                        {ref.planName ? ` · ${ref.planName}` : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold ${badge.tone}`}
                      >
                        {badge.label}
                      </span>
                      {ref.sponsorCreditsGranted > 0 && (
                        <div className="text-xs font-black text-brand-green tabular-nums">
                          +{ref.sponsorCreditsGranted} crédit(s) bonus
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4">
          <h3 className="text-sm font-black text-brand-navy uppercase flex items-center gap-2">
            <Award size={16} className="text-brand-green" />
            Historique de vos récompenses ({data.rewardsHistory.length})
          </h3>
          {data.rewardsHistory.length === 0 ? (
            <div className="p-6 rounded-2xl bg-brand-grey/40 text-center text-xs text-brand-navy/60">
              Aucune récompense encore enregistrée sur votre compte.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {data.rewardsHistory.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-2xl bg-brand-grey/40 border border-brand-grey flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-brand-navy">{item.reason}</div>
                    <div className="text-[11px] text-brand-navy/55 mt-0.5 flex items-center gap-2">
                      <Clock size={11} />
                      <span>{new Date(item.createdAt).toLocaleString('fr-FR')}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    {item.creditsGranted !== 0 && (
                      <span
                        className={`text-xs font-black tabular-nums block ${
                          item.creditsGranted > 0 ? 'text-brand-green' : 'text-red-600'
                        }`}
                      >
                        {item.creditsGranted > 0 ? `+${item.creditsGranted}` : item.creditsGranted}{' '}
                        crédit(s)
                      </span>
                    )}
                    {item.discountPercent ? (
                      <span className="text-[11px] font-bold text-brand-green block">
                        -{item.discountPercent}% abo
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* CLASSEMENT DES PARRAINS (SI ACTIVÉ EN PUBLIC PAR ADMIN) */}
      {data.leaderboardPublic && data.leaderboard.length > 0 && (
        <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-brand-navy uppercase flex items-center gap-2">
              <Trophy size={16} className="text-brand-green" />
              Classement des meilleurs parrains
            </h3>
            <span className="text-[11px] text-brand-navy/55">Parrainages payants confirmés</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.leaderboard.slice(0, 6).map((entry) => (
              <div
                key={`${entry.rank}-${entry.displayName}`}
                className="p-3.5 rounded-2xl bg-brand-grey/40 border border-brand-grey flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="h-7 w-7 rounded-xl bg-brand-navy text-white text-[11px] font-black flex items-center justify-center tabular-nums shrink-0">
                    #{entry.rank}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-brand-navy truncate">
                      {entry.displayName}
                    </div>
                    <div
                      className="text-[10px] font-bold"
                      style={{ color: entry.tierAccentColor }}
                    >
                      {entry.tierName}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-black text-brand-green tabular-nums shrink-0">
                  {entry.confirmedReferralsCount} filleul(s)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
