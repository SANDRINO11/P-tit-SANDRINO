import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Ban,
  CheckCircle2,
  Coins,
  Crown,
  Gift,
  History,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  ShieldAlert,
  Trash2,
  Trophy,
  Unlock,
  Users,
} from 'lucide-react';
import { referralLoyaltyService } from '../../lib/referralLoyaltyService';
import { subscriptionService } from '../../lib/subscriptionService';
import type {
  AdminReferralLoyaltyOverview,
  LoyaltyProgramConfig,
  LoyaltyRewardType,
  LoyaltyRuleConfig,
  LoyaltyTriggerType,
  ReferralProgramConfig,
  SubscriptionPlan,
} from '../../types/sandrino';
import { Button } from '../ui/Button';

interface AdminReferralLoyaltyTabProps {
  adminEmail: string;
}

type SubView = 'sponsors' | 'referralConfig' | 'loyaltyConfig' | 'historyAndManual';

const TRIGGER_LABELS: Record<LoyaltyTriggerType, string> = {
  tenure_months: 'Ancienneté (mois)',
  regular_renewals: 'Renouvellements confirmés',
  active_member: 'Membre actif (documents créés)',
  regular_service_usage: 'Utilisation régulière (docs + commandes)',
  community_participation: 'Participation communauté',
};

const REWARD_TYPE_LABELS: Record<LoyaltyRewardType, string> = {
  bonus_credits: 'Crédits bonus supplémentaires',
  subscription_discount: 'Réduction sur abonnement (%)',
  temporary_perk: 'Avantage temporaire',
  feature_access: 'Accès fonctionnalité',
};

export const AdminReferralLoyaltyTab: React.FC<AdminReferralLoyaltyTabProps> = ({
  adminEmail,
}) => {
  const [overview, setOverview] = useState<AdminReferralLoyaltyOverview | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [subView, setSubView] = useState<SubView>('sponsors');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Sponsors inspector state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSponsorId, setSelectedSponsorId] = useState<string | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [actingSponsor, setActingSponsor] = useState(false);

  // Config drafts
  const [refDraft, setRefDraft] = useState<ReferralProgramConfig | null>(null);
  const [loyDraft, setLoyDraft] = useState<LoyaltyProgramConfig | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  // Manual reward correction form
  const [manualUserId, setManualUserId] = useState('');
  const [manualCreditsDelta, setManualCreditsDelta] = useState('1');
  const [manualValidityDays, setManualValidityDays] = useState('60');
  const [manualDiscountPercent, setManualDiscountPercent] = useState('0');
  const [manualPerkLabel, setManualPerkLabel] = useState('');
  const [manualReason, setManualReason] = useState('');
  const [submittingManual, setSubmittingManual] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, plansList] = await Promise.all([
        referralLoyaltyService.getAdminOverview(adminEmail),
        subscriptionService.getAllPlans(true, adminEmail),
      ]);
      if (ov) {
        setOverview(ov);
        setRefDraft(ov.referralConfig);
        setLoyDraft(ov.loyaltyConfig);
        if (!selectedSponsorId && ov.sponsors.length > 0) {
          setSelectedSponsorId(ov.sponsors[0].userId);
        }
        if (!manualUserId && ov.sponsors.length > 0) {
          setManualUserId(ov.sponsors[0].userId);
        }
      }
      setPlans(plansList.filter((p) => p.price > 0));
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Erreur de chargement.' });
    } finally {
      setLoading(false);
    }
  }, [adminEmail]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  const handleSaveReferralConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refDraft) return;
    setSavingConfig(true);
    try {
      const saved = await referralLoyaltyService.updateReferralConfig(adminEmail, refDraft);
      setRefDraft(saved);
      await loadAll();
      showNotice('ok', 'Règles de parrainage enregistrées avec succès.');
    } catch (err: any) {
      showNotice('err', err?.message || 'Erreur lors de la sauvegarde.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveLoyaltyConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loyDraft) return;
    setSavingConfig(true);
    try {
      const saved = await referralLoyaltyService.updateLoyaltyConfig(adminEmail, loyDraft);
      setLoyDraft(saved);
      await loadAll();
      showNotice('ok', 'Programme de fidélité mis à jour.');
    } catch (err: any) {
      showNotice('err', err?.message || 'Erreur lors de la sauvegarde.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleSponsorSuspend = async (sponsorUserId: string, nextSuspended: boolean) => {
    if (suspendReason.trim().length < 3) {
      showNotice('err', 'Veuillez saisir une justification (au moins 3 caractères).');
      return;
    }
    setActingSponsor(true);
    try {
      await referralLoyaltyService.suspendSponsor({
        adminEmail,
        sponsorUserId,
        suspended: nextSuspended,
        reason: suspendReason.trim(),
      });
      setSuspendReason('');
      await loadAll();
      showNotice(
        'ok',
        nextSuspended ? 'Compte parrain suspendu avec motif enregistré.' : 'Compte parrain réactivé.'
      );
    } catch (err: any) {
      showNotice('err', err?.message || 'Action impossible.');
    } finally {
      setActingSponsor(false);
    }
  };

  const handleManualAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualUserId) {
      showNotice('err', 'Sélectionnez un membre.');
      return;
    }
    if (manualReason.trim().length < 3) {
      showNotice('err', 'Une justification est obligatoire pour toute correction manuelle.');
      return;
    }
    setSubmittingManual(true);
    try {
      await referralLoyaltyService.manualRewardAdjustment({
        adminEmail,
        userId: manualUserId,
        creditsDelta: Number(manualCreditsDelta) || 0,
        validityDays: manualValidityDays === '' ? null : Number(manualValidityDays),
        discountPercent: Number(manualDiscountPercent) || 0,
        perkLabel: manualPerkLabel.trim() || undefined,
        reason: manualReason.trim(),
      });
      setManualReason('');
      setManualPerkLabel('');
      setManualDiscountPercent('0');
      await loadAll();
      showNotice('ok', 'Correction manuelle enregistrée et appliquée.');
    } catch (err: any) {
      showNotice('err', err?.message || 'Erreur lors de la correction.');
    } finally {
      setSubmittingManual(false);
    }
  };

  const handleAddLoyaltyRule = () => {
    if (!loyDraft) return;
    const newRule: LoyaltyRuleConfig = {
      id: `rule-custom-${Date.now()}`,
      title: 'Nouvel objectif fidélité',
      description: 'Décrivez la condition et la récompense accordée.',
      triggerType: 'active_member',
      thresholdValue: 5,
      rewardType: 'bonus_credits',
      rewardCredits: 1,
      bonusValidityDays: 60,
      isActive: true,
    };
    setLoyDraft({ ...loyDraft, rules: [...loyDraft.rules, newRule] });
  };

  if (loading && !overview) {
    return (
      <div className="py-16 text-center">
        <Loader2 className="animate-spin text-brand-green mx-auto mb-3" size={28} />
        <p className="text-xs font-bold text-brand-navy/60">
          Chargement du module Parrainage &amp; Fidélité...
        </p>
      </div>
    );
  }

  if (!overview || !refDraft || !loyDraft) {
    return (
      <div className="p-8 rounded-3xl bg-white border border-brand-grey text-center text-sm text-brand-navy/70">
        Impossible de charger les données de parrainage et fidélité.
      </div>
    );
  }

  const filteredSponsors = overview.sponsors.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.userName.toLowerCase().includes(q) ||
      s.userEmail.toLowerCase().includes(q) ||
      s.code.toLowerCase().includes(q)
    );
  });
  const selectedSponsor =
    overview.sponsors.find((s) => s.userId === selectedSponsorId) || filteredSponsors[0] || null;

  return (
    <div className="space-y-6">
      {/* HEADER + KPI */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-brand-green inline-flex items-center gap-1.5">
              <Gift size={14} />
              Administration · Parrainage, Fidélité &amp; Récompenses
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight mt-1">
              Pilotage complet du programme
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-3 py-1 rounded-xl text-xs font-bold ${
                refDraft.enabled
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-red-100 text-red-800'
              }`}
            >
              Parrainage : {refDraft.enabled ? 'Actif' : 'Désactivé'}
            </span>
            <span
              className={`px-3 py-1 rounded-xl text-xs font-bold ${
                loyDraft.enabled
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              Fidélité : {loyDraft.enabled ? 'Active' : 'Désactivée'}
            </span>
            <Button variant="outline" size="sm" onClick={loadAll} className="rounded-xl text-xs">
              <RefreshCw size={14} className="mr-1.5" />
              Actualiser
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="p-3.5 rounded-2xl bg-brand-grey/50 border border-brand-grey">
            <span className="text-[10px] font-bold uppercase text-brand-navy/50 block">
              Filleuls inscrits
            </span>
            <span className="text-2xl font-black text-brand-navy tabular-nums">
              {overview.stats.totalReferralsRegistered}
            </span>
          </div>
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
            <span className="text-[10px] font-bold uppercase text-emerald-800 block">
              Parrainages payés
            </span>
            <span className="text-2xl font-black text-brand-green tabular-nums">
              {overview.stats.totalReferralsPaid}
            </span>
          </div>
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200">
            <span className="text-[10px] font-bold uppercase text-amber-800 block">
              En attente
            </span>
            <span className="text-2xl font-black text-amber-700 tabular-nums">
              {overview.stats.totalPendingReferrals}
            </span>
          </div>
          <div className="p-3.5 rounded-2xl bg-brand-grey/50 border border-brand-grey">
            <span className="text-[10px] font-bold uppercase text-brand-navy/50 block">
              Bonus attribués
            </span>
            <span className="text-2xl font-black text-brand-navy tabular-nums">
              +{overview.stats.totalBonusCreditsGranted}
            </span>
          </div>
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 col-span-2 sm:col-span-1">
            <span className="text-[10px] font-bold uppercase text-red-800 block">
              Bloqués fraude
            </span>
            <span className="text-2xl font-black text-red-700 tabular-nums">
              {overview.stats.totalBlockedFraud}
            </span>
          </div>
        </div>

        {/* SUB-TABS */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-brand-grey">
          {(
            [
              { id: 'sponsors', label: 'Parrains & Filleuls', icon: Users },
              { id: 'referralConfig', label: 'Règles Parrainage', icon: Settings2 },
              { id: 'loyaltyConfig', label: 'Programme Fidélité', icon: Crown },
              { id: 'historyAndManual', label: 'Historique & Corrections', icon: History },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  subView === tab.id
                    ? 'bg-brand-navy text-white'
                    : 'bg-brand-grey/70 text-brand-navy/75 hover:bg-brand-grey'
                }`}
              >
                <Icon size={14} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs font-semibold flex items-center gap-2.5 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 size={16} className="text-brand-green shrink-0" />
          ) : (
            <AlertTriangle size={16} className="text-red-600 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* SUBVIEW 1: PARRAINS & FILLEULS + ANTI-FRAUDE */}
      {subView === 'sponsors' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Liste des parrains */}
            <div className="lg:col-span-5 bg-white p-5 rounded-3xl border border-brand-grey shadow-sm space-y-4">
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/35"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher par nom, email ou code..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-brand-grey/60 text-xs text-brand-navy outline-none focus:bg-white focus:ring-2 focus:ring-brand-green/20"
                />
              </div>

              <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                {filteredSponsors.map((sp) => (
                  <button
                    key={sp.userId}
                    type="button"
                    onClick={() => setSelectedSponsorId(sp.userId)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      selectedSponsor?.userId === sp.userId
                        ? 'bg-brand-navy text-white border-brand-navy'
                        : 'bg-brand-grey/40 text-brand-navy border-brand-grey hover:bg-brand-grey/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-xs truncate flex items-center gap-2">
                        {sp.userName}
                        {sp.suspended && (
                          <span className="px-1.5 py-0.5 rounded bg-red-500 text-white text-[9px] font-black uppercase">
                            Suspendu
                          </span>
                        )}
                      </div>
                      <div
                        className={`text-[11px] truncate ${
                          selectedSponsor?.userId === sp.userId
                            ? 'text-slate-300'
                            : 'text-brand-navy/55'
                        }`}
                      >
                        {sp.code} · {sp.userEmail || sp.userId}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-black tabular-nums">
                        {sp.paidCount} payé / {sp.registeredCount}
                      </div>
                      <div
                        className={`text-[10px] font-bold ${
                          selectedSponsor?.userId === sp.userId
                            ? 'text-brand-green'
                            : 'text-brand-green'
                        }`}
                      >
                        +{sp.bonusCreditsEarned} bonus
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Détails du parrain sélectionné */}
            <div className="lg:col-span-7 bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-5">
              {!selectedSponsor ? (
                <p className="text-xs text-brand-navy/60">Sélectionnez un parrain à inspecter.</p>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-brand-grey">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-brand-green block">
                        Code {selectedSponsor.code} · Niveau {selectedSponsor.loyaltyTierName}
                      </span>
                      <h3 className="text-lg font-black text-brand-navy">
                        {selectedSponsor.userName}
                      </h3>
                      <p className="text-xs text-brand-navy/60">{selectedSponsor.userEmail}</p>
                    </div>
                    <div className="flex gap-3 text-center">
                      <div className="px-3 py-2 rounded-xl bg-brand-grey/50">
                        <span className="text-[10px] font-bold uppercase text-brand-navy/50 block">
                          Clics
                        </span>
                        <span className="text-base font-black text-brand-navy tabular-nums">
                          {selectedSponsor.clicksCount}
                        </span>
                      </div>
                      <div className="px-3 py-2 rounded-xl bg-emerald-50">
                        <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                          Payés
                        </span>
                        <span className="text-base font-black text-brand-green tabular-nums">
                          {selectedSponsor.paidCount}
                        </span>
                      </div>
                      <div className="px-3 py-2 rounded-xl bg-brand-grey/50">
                        <span className="text-[10px] font-bold uppercase text-brand-navy/50 block">
                          Points
                        </span>
                        <span className="text-base font-black text-brand-navy tabular-nums">
                          {selectedSponsor.loyaltyPoints}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Suspension / Réactivation fraude */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="text-xs font-black uppercase text-brand-navy flex items-center gap-2">
                      <ShieldAlert size={15} className="text-amber-600" />
                      Contrôle anti-fraude sur ce compte parrain
                    </div>
                    {selectedSponsor.suspended && selectedSponsor.suspendedReason && (
                      <p className="text-xs text-red-700 font-semibold">
                        Motif actuel de suspension : {selectedSponsor.suspendedReason}
                      </p>
                    )}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={suspendReason}
                        onChange={(e) => setSuspendReason(e.target.value)}
                        placeholder="Justification obligatoire (ex: suspicion multi-comptes)..."
                        className="flex-grow px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs outline-none"
                      />
                      <button
                        type="button"
                        disabled={actingSponsor}
                        onClick={() =>
                          handleToggleSponsorSuspend(
                            selectedSponsor.userId,
                            !selectedSponsor.suspended
                          )
                        }
                        className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 ${
                          selectedSponsor.suspended
                            ? 'bg-brand-green text-white'
                            : 'bg-red-600 text-white'
                        }`}
                      >
                        {selectedSponsor.suspended ? <Unlock size={14} /> : <Ban size={14} />}
                        {selectedSponsor.suspended ? 'Réactiver' : 'Suspendre (Fraude)'}
                      </button>
                    </div>
                  </div>

                  {/* Filleuls associés */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-black uppercase text-brand-navy">
                      Filleuls associés ({selectedSponsor.referrals.length})
                    </h4>
                    {selectedSponsor.referrals.length === 0 ? (
                      <p className="text-xs text-brand-navy/55 p-4 rounded-2xl bg-brand-grey/40">
                        Aucun filleul rattaché à ce parrain pour le moment.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                        {selectedSponsor.referrals.map((r) => (
                          <div
                            key={r.id}
                            className="p-3 rounded-2xl bg-brand-grey/40 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <div className="font-bold text-brand-navy">
                                {r.refereeName || r.refereeUserId}{' '}
                                <span className="font-normal text-brand-navy/55">
                                  ({r.refereeEmail || 'sans email'})
                                </span>
                              </div>
                              <div className="text-[11px] text-brand-navy/55">
                                Inscrit le {new Date(r.createdAt).toLocaleString('fr-FR')}
                                {r.qualifyingPlanName ? ` · ${r.qualifyingPlanName}` : ''}
                                {r.fraudFlags.length > 0
                                  ? ` · Alertes : ${r.fraudFlags.join(', ')}`
                                  : ''}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase ${
                                  r.status === 'rewarded'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : r.status === 'blocked_fraud'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {r.status}
                              </span>
                              {r.sponsorCreditsGranted > 0 && (
                                <div className="text-[11px] font-bold text-brand-green mt-0.5 tabular-nums">
                                  Parrain +{r.sponsorCreditsGranted} · Filleul +{r.refereeCreditsGranted}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Alertes fraude & Classement */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm space-y-3">
              <h3 className="text-sm font-black text-brand-navy uppercase flex items-center gap-2">
                <ShieldAlert size={16} className="text-red-600" />
                Tentatives suspectes &amp; fraudes bloquées ({overview.fraudAlerts.length})
              </h3>
              {overview.fraudAlerts.length === 0 ? (
                <p className="text-xs text-brand-navy/60">Aucune alerte de fraude détectée.</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {overview.fraudAlerts.map((f) => (
                    <div
                      key={f.id}
                      className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs"
                    >
                      <div className="font-bold text-red-900">
                        {f.refereeName || f.refereeUserId} sous {f.sponsorCode}
                      </div>
                      <div className="text-[11px] text-red-800">
                        Motifs : {f.fraudFlags.join(', ') || 'bloqué'} · IP : {f.clientIp || 'n/a'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-brand-navy uppercase flex items-center gap-2">
                  <Trophy size={16} className="text-brand-green" />
                  Classement des parrains
                </h3>
                <span className="text-[11px] font-bold text-brand-navy/60">
                  Visibilité : {refDraft.leaderboardPublic ? 'Public' : 'Privé (Admin uniquement)'}
                </span>
              </div>
              {overview.leaderboard.length === 0 ? (
                <p className="text-xs text-brand-navy/60">
                  Aucun parrainage payant confirmé pour le classement pour le moment.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {overview.leaderboard.map((l) => (
                    <div
                      key={`${l.rank}-${l.displayName}`}
                      className="p-3 rounded-2xl bg-brand-grey/40 border border-brand-grey flex items-center justify-between text-xs"
                    >
                      <span className="font-bold text-brand-navy">
                        #{l.rank} · {l.displayName} ({l.tierName})
                      </span>
                      <span className="font-black text-brand-green tabular-nums">
                        {l.confirmedReferralsCount} payants · +{l.totalBonusCreditsEarned} bonus
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBVIEW 2: CONFIGURATION DU PARRAINAGE */}
      {subView === 'referralConfig' && (
        <form
          onSubmit={handleSaveReferralConfig}
          className="bg-white p-5 sm:p-7 rounded-3xl border border-brand-grey shadow-sm space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-brand-grey">
            <div>
              <h3 className="text-base font-black text-brand-navy uppercase">
                Paramètres généraux du parrainage
              </h3>
              <p className="text-xs text-brand-navy/60">
                Désactiver le programme bloque uniquement les nouveaux parrainages et récompenses tout en préservant les données historiques.
              </p>
            </div>
            <label className="inline-flex items-center gap-2.5 cursor-pointer font-bold text-xs text-brand-navy">
              <input
                type="checkbox"
                checked={refDraft.enabled}
                onChange={(e) => setRefDraft({ ...refDraft, enabled: e.target.checked })}
                className="h-5 w-5 rounded accent-brand-green"
              />
              Programme de parrainage activé
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-brand-navy/70 mb-1.5">
                Crédits bonus offerts au parrain
              </label>
              <input
                type="number"
                min={0}
                value={refDraft.sponsorBonusCredits}
                onChange={(e) =>
                  setRefDraft({ ...refDraft, sponsorBonusCredits: Number(e.target.value) || 0 })
                }
                className="w-full px-4 py-2.5 rounded-xl bg-brand-grey/60 text-sm font-bold text-brand-navy"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-brand-navy/70 mb-1.5">
                Crédits bonus offerts au filleul
              </label>
              <input
                type="number"
                min={0}
                value={refDraft.refereeBonusCredits}
                onChange={(e) =>
                  setRefDraft({ ...refDraft, refereeBonusCredits: Number(e.target.value) || 0 })
                }
                className="w-full px-4 py-2.5 rounded-xl bg-brand-grey/60 text-sm font-bold text-brand-navy"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-brand-navy/70 mb-1.5">
                Validité crédits bonus (jours, vide = illimitée)
              </label>
              <input
                type="number"
                min={0}
                value={refDraft.bonusValidityDays ?? ''}
                onChange={(e) =>
                  setRefDraft({
                    ...refDraft,
                    bonusValidityDays:
                      e.target.value === '' ? null : Math.max(1, Number(e.target.value)),
                  })
                }
                placeholder="Illimitée"
                className="w-full px-4 py-2.5 rounded-xl bg-brand-grey/60 text-sm font-bold text-brand-navy"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-brand-navy/70 mb-1.5">
                Montant minimum payé éligible (FCFA)
              </label>
              <input
                type="number"
                min={0}
                value={refDraft.minPaymentAmountFcfa}
                onChange={(e) =>
                  setRefDraft({ ...refDraft, minPaymentAmountFcfa: Number(e.target.value) || 0 })
                }
                className="w-full px-4 py-2.5 rounded-xl bg-brand-grey/60 text-sm font-bold text-brand-navy"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-brand-navy/70 mb-1.5">
                Plafond récompenses / parrain / mois
              </label>
              <input
                type="number"
                min={1}
                value={refDraft.maxRewardsPerSponsorPerMonth}
                onChange={(e) =>
                  setRefDraft({
                    ...refDraft,
                    maxRewardsPerSponsorPerMonth: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="w-full px-4 py-2.5 rounded-xl bg-brand-grey/60 text-sm font-bold text-brand-navy"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-brand-navy/70 mb-1.5">
                Max inscriptions / jour / même IP (anti-abus)
              </label>
              <input
                type="number"
                min={1}
                value={refDraft.maxRegistrationsPerDaySameIp}
                onChange={(e) =>
                  setRefDraft({
                    ...refDraft,
                    maxRegistrationsPerDaySameIp: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="w-full px-4 py-2.5 rounded-xl bg-brand-grey/60 text-sm font-bold text-brand-navy"
              />
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-bold text-brand-navy/70">
              Formules d&apos;abonnement éligibles (laisser tout décoché = toutes les formules payantes)
            </span>
            <div className="flex flex-wrap gap-3">
              {plans.map((p) => {
                const checked = refDraft.eligiblePlanIds.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-brand-grey/50 border border-brand-grey text-xs font-bold text-brand-navy cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...refDraft.eligiblePlanIds, p.id]
                          : refDraft.eligiblePlanIds.filter((id) => id !== p.id);
                        setRefDraft({ ...refDraft, eligiblePlanIds: next });
                      }}
                    />
                    {p.name} ({p.price.toLocaleString('fr-FR')} FCFA)
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey text-xs">
            <label className="flex items-center gap-2 font-bold text-brand-navy cursor-pointer">
              <input
                type="checkbox"
                checked={refDraft.requireValidAccount}
                onChange={(e) =>
                  setRefDraft({ ...refDraft, requireValidAccount: e.target.checked })
                }
              />
              Exiger un compte filleul valide (non suspendu)
            </label>
            <label className="flex items-center gap-2 font-bold text-brand-navy cursor-pointer">
              <input
                type="checkbox"
                checked={refDraft.requirePaidSubscription}
                onChange={(e) =>
                  setRefDraft({ ...refDraft, requirePaidSubscription: e.target.checked })
                }
              />
              Exiger un abonnement payant
            </label>
            <label className="flex items-center gap-2 font-bold text-brand-navy cursor-pointer">
              <input
                type="checkbox"
                checked={refDraft.requireAdminConfirmedPayment}
                onChange={(e) =>
                  setRefDraft({ ...refDraft, requireAdminConfirmedPayment: e.target.checked })
                }
              />
              Exiger un paiement confirmé par l&apos;administrateur
            </label>
            <label className="flex items-center gap-2 font-bold text-brand-navy cursor-pointer">
              <input
                type="checkbox"
                checked={refDraft.leaderboardPublic}
                onChange={(e) =>
                  setRefDraft({ ...refDraft, leaderboardPublic: e.target.checked })
                }
              />
              Afficher le classement des parrains en public
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="block text-xs font-bold text-brand-navy/70 mb-1">
                Titre de présentation (/parrainage)
              </label>
              <input
                type="text"
                value={refDraft.programHeadline}
                onChange={(e) => setRefDraft({ ...refDraft, programHeadline: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl bg-brand-grey/60 text-xs font-bold text-brand-navy"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-brand-navy/70 mb-1">
                Sous-titre de présentation (/parrainage)
              </label>
              <textarea
                rows={2}
                value={refDraft.programSubtitle}
                onChange={(e) => setRefDraft({ ...refDraft, programSubtitle: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl bg-brand-grey/60 text-xs text-brand-navy"
              />
            </div>
          </div>

          <Button type="submit" disabled={savingConfig} variant="secondary" className="rounded-xl">
            <Save size={15} className="mr-2" />
            {savingConfig ? 'Enregistrement...' : 'Enregistrer la configuration de parrainage'}
          </Button>
        </form>
      )}

      {/* SUBVIEW 3: CONFIGURATION PROGRAMME DE FIDÉLITÉ */}
      {subView === 'loyaltyConfig' && (
        <form
          onSubmit={handleSaveLoyaltyConfig}
          className="bg-white p-5 sm:p-7 rounded-3xl border border-brand-grey shadow-sm space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-brand-grey">
            <div>
              <h3 className="text-base font-black text-brand-navy uppercase">
                Règles, points et paliers de fidélité
              </h3>
              <p className="text-xs text-brand-navy/60">
                Personnalisez les points attribués et les récompenses automatiques (crédits bonus, réductions, avantages, accès).
              </p>
            </div>
            <label className="inline-flex items-center gap-2.5 cursor-pointer font-bold text-xs text-brand-navy">
              <input
                type="checkbox"
                checked={loyDraft.enabled}
                onChange={(e) => setLoyDraft({ ...loyDraft, enabled: e.target.checked })}
                className="h-5 w-5 rounded accent-brand-green"
              />
              Programme de fidélité activé
            </label>
          </div>

          {/* Points par action */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-brand-navy/70 mb-1">
                Pts / parrainage payé
              </label>
              <input
                type="number"
                min={0}
                value={loyDraft.pointsPerConfirmedReferral}
                onChange={(e) =>
                  setLoyDraft({
                    ...loyDraft,
                    pointsPerConfirmedReferral: Number(e.target.value) || 0,
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-brand-grey/60 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-brand-navy/70 mb-1">
                Pts / renouvellement
              </label>
              <input
                type="number"
                min={0}
                value={loyDraft.pointsPerRenewal}
                onChange={(e) =>
                  setLoyDraft({ ...loyDraft, pointsPerRenewal: Number(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 rounded-xl bg-brand-grey/60 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-brand-navy/70 mb-1">
                Pts / document créé
              </label>
              <input
                type="number"
                min={0}
                value={loyDraft.pointsPerDocCreated}
                onChange={(e) =>
                  setLoyDraft({ ...loyDraft, pointsPerDocCreated: Number(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 rounded-xl bg-brand-grey/60 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-brand-navy/70 mb-1">
                Pts / commande payée
              </label>
              <input
                type="number"
                min={0}
                value={loyDraft.pointsPerOrderPaid}
                onChange={(e) =>
                  setLoyDraft({ ...loyDraft, pointsPerOrderPaid: Number(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 rounded-xl bg-brand-grey/60 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-brand-navy/70 mb-1">
                Pts / action communauté
              </label>
              <input
                type="number"
                min={0}
                value={loyDraft.pointsPerCommunityAction}
                onChange={(e) =>
                  setLoyDraft({
                    ...loyDraft,
                    pointsPerCommunityAction: Number(e.target.value) || 0,
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-brand-grey/60 text-xs font-bold"
              />
            </div>
          </div>

          {/* Paliers */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase text-brand-navy">Niveaux de fidélité</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {loyDraft.tiers.map((tier, idx) => (
                <div
                  key={tier.id}
                  className="p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey grid grid-cols-3 gap-2.5"
                >
                  <div>
                    <label className="text-[10px] font-bold text-brand-navy/60 block">Nom</label>
                    <input
                      type="text"
                      value={tier.name}
                      onChange={(e) => {
                        const next = [...loyDraft.tiers];
                        next[idx] = { ...tier, name: e.target.value };
                        setLoyDraft({ ...loyDraft, tiers: next });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-brand-navy/60 block">
                      Points requis
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={tier.minPoints}
                      onChange={(e) => {
                        const next = [...loyDraft.tiers];
                        next[idx] = { ...tier, minPoints: Number(e.target.value) || 0 };
                        setLoyDraft({ ...loyDraft, tiers: next });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-brand-navy/60 block">
                      Réduction (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={80}
                      value={tier.discountPercent ?? 0}
                      onChange={(e) => {
                        const next = [...loyDraft.tiers];
                        next[idx] = { ...tier, discountPercent: Number(e.target.value) || 0 };
                        setLoyDraft({ ...loyDraft, tiers: next });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white text-xs font-bold"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Règles */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black uppercase text-brand-navy">
                Règles de récompenses configurables ({loyDraft.rules.length})
              </h4>
              <button
                type="button"
                onClick={handleAddLoyaltyRule}
                className="px-3 py-1.5 rounded-xl bg-brand-grey text-xs font-bold text-brand-navy inline-flex items-center gap-1 cursor-pointer hover:bg-brand-grey/80"
              >
                <Plus size={14} /> Ajouter une règle
              </button>
            </div>

            <div className="space-y-3">
              {loyDraft.rules.map((rule, idx) => (
                <div
                  key={rule.id}
                  className="p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-brand-navy cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rule.isActive}
                        onChange={(e) => {
                          const next = [...loyDraft.rules];
                          next[idx] = { ...rule, isActive: e.target.checked };
                          setLoyDraft({ ...loyDraft, rules: next });
                        }}
                      />
                      Règle active
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setLoyDraft({
                          ...loyDraft,
                          rules: loyDraft.rules.filter((r) => r.id !== rule.id),
                        })
                      }
                      className="text-xs text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 size={13} /> Supprimer
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <input
                      type="text"
                      value={rule.title}
                      onChange={(e) => {
                        const next = [...loyDraft.rules];
                        next[idx] = { ...rule, title: e.target.value };
                        setLoyDraft({ ...loyDraft, rules: next });
                      }}
                      placeholder="Titre de la règle"
                      className="px-3 py-2 rounded-xl bg-white text-xs font-bold"
                    />
                    <select
                      value={rule.triggerType}
                      onChange={(e) => {
                        const next = [...loyDraft.rules];
                        next[idx] = {
                          ...rule,
                          triggerType: e.target.value as LoyaltyTriggerType,
                        };
                        setLoyDraft({ ...loyDraft, rules: next });
                      }}
                      className="px-3 py-2 rounded-xl bg-white text-xs font-bold"
                    >
                      {Object.entries(TRIGGER_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={rule.thresholdValue}
                      onChange={(e) => {
                        const next = [...loyDraft.rules];
                        next[idx] = {
                          ...rule,
                          thresholdValue: Math.max(1, Number(e.target.value) || 1),
                        };
                        setLoyDraft({ ...loyDraft, rules: next });
                      }}
                      placeholder="Seuil requis"
                      className="px-3 py-2 rounded-xl bg-white text-xs font-bold"
                    />
                    <select
                      value={rule.rewardType}
                      onChange={(e) => {
                        const next = [...loyDraft.rules];
                        next[idx] = {
                          ...rule,
                          rewardType: e.target.value as LoyaltyRewardType,
                        };
                        setLoyDraft({ ...loyDraft, rules: next });
                      }}
                      className="px-3 py-2 rounded-xl bg-white text-xs font-bold"
                    >
                      {Object.entries(REWARD_TYPE_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[10px] font-bold text-brand-navy/60 block">
                        Crédits bonus accordés
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={rule.rewardCredits}
                        onChange={(e) => {
                          const next = [...loyDraft.rules];
                          next[idx] = { ...rule, rewardCredits: Number(e.target.value) || 0 };
                          setLoyDraft({ ...loyDraft, rules: next });
                        }}
                        className="w-full px-3 py-1.5 rounded-xl bg-white text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-brand-navy/60 block">
                        Réduction abonnement (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={80}
                        value={rule.discountPercent ?? 0}
                        onChange={(e) => {
                          const next = [...loyDraft.rules];
                          next[idx] = {
                            ...rule,
                            discountPercent: Number(e.target.value) || 0,
                          };
                          setLoyDraft({ ...loyDraft, rules: next });
                        }}
                        className="w-full px-3 py-1.5 rounded-xl bg-white text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-brand-navy/60 block">
                        Libellé avantage / accès
                      </label>
                      <input
                        type="text"
                        value={rule.perkLabel || ''}
                        onChange={(e) => {
                          const next = [...loyDraft.rules];
                          next[idx] = { ...rule, perkLabel: e.target.value };
                          setLoyDraft({ ...loyDraft, rules: next });
                        }}
                        placeholder="Optionnel"
                        className="w-full px-3 py-1.5 rounded-xl bg-white text-xs"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Button type="submit" disabled={savingConfig} variant="secondary" className="rounded-xl">
            <Save size={15} className="mr-2" />
            {savingConfig ? 'Enregistrement...' : 'Enregistrer le programme de fidélité'}
          </Button>
        </form>
      )}

      {/* SUBVIEW 4: HISTORIQUE & CORRECTION MANUELLE */}
      {subView === 'historyAndManual' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleManualAdjustment}
            className="lg:col-span-5 bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4 h-fit"
          >
            <h3 className="text-sm font-black text-brand-navy uppercase flex items-center gap-2">
              <Coins size={16} className="text-brand-green" />
              Correction manuelle avec justification
            </h3>

            <div>
              <label className="block text-xs font-bold text-brand-navy/70 mb-1">
                Membre concerné
              </label>
              <select
                value={manualUserId}
                onChange={(e) => setManualUserId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/60 text-xs font-bold text-brand-navy"
              >
                {overview.sponsors.map((sp) => (
                  <option key={sp.userId} value={sp.userId}>
                    {sp.userName} ({sp.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-brand-navy/70 mb-1">
                  Crédits bonus (+/-)
                </label>
                <input
                  type="number"
                  value={manualCreditsDelta}
                  onChange={(e) => setManualCreditsDelta(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/60 text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-brand-navy/70 mb-1">
                  Validité (jours)
                </label>
                <input
                  type="number"
                  min={1}
                  value={manualValidityDays}
                  onChange={(e) => setManualValidityDays(e.target.value)}
                  placeholder="Illimitée"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/60 text-xs font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-brand-navy/70 mb-1">
                  Réduction abo (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={80}
                  value={manualDiscountPercent}
                  onChange={(e) => setManualDiscountPercent(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/60 text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-brand-navy/70 mb-1">
                  Avantage temporaire
                </label>
                <input
                  type="text"
                  value={manualPerkLabel}
                  onChange={(e) => setManualPerkLabel(e.target.value)}
                  placeholder="Optionnel"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/60 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-brand-navy/70 mb-1">
                Justification obligatoire <span className="text-red-500">*</span>
              </label>
              <textarea
                required
                rows={3}
                value={manualReason}
                onChange={(e) => setManualReason(e.target.value)}
                placeholder="Ex: Régularisation suite à vérification manuelle..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/60 text-xs text-brand-navy"
              />
            </div>

            <Button
              type="submit"
              disabled={submittingManual}
              variant="secondary"
              className="w-full rounded-xl"
            >
              {submittingManual ? 'Application...' : 'Appliquer la correction manuelle'}
            </Button>
          </form>

          <div className="lg:col-span-7 bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4">
            <h3 className="text-sm font-black text-brand-navy uppercase flex items-center gap-2">
              <Award size={16} className="text-brand-green" />
              Historique vérifiable des récompenses ({overview.rewardsHistory.length})
            </h3>
            {overview.rewardsHistory.length === 0 ? (
              <p className="text-xs text-brand-navy/60">
                Aucune récompense enregistrée pour le moment.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {overview.rewardsHistory.map((h) => (
                  <div
                    key={h.id}
                    className="p-3.5 rounded-2xl bg-brand-grey/40 border border-brand-grey flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-brand-navy">
                        {h.userName || h.userEmail || h.userId} ·{' '}
                        <span className="text-brand-green">{h.kind}</span>
                      </div>
                      <div className="text-brand-navy/75 mt-0.5">{h.reason}</div>
                      <div className="text-[11px] text-brand-navy/50 mt-0.5">
                        {new Date(h.createdAt).toLocaleString('fr-FR')}
                        {h.actorEmail ? ` · Par ${h.actorEmail}` : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      {h.creditsGranted !== 0 && (
                        <span
                          className={`font-black tabular-nums block ${
                            h.creditsGranted > 0 ? 'text-brand-green' : 'text-red-600'
                          }`}
                        >
                          {h.creditsGranted > 0 ? `+${h.creditsGranted}` : h.creditsGranted} cr.
                        </span>
                      )}
                      {h.discountPercent ? (
                        <span className="text-[11px] font-bold text-brand-green block">
                          -{h.discountPercent}%
                        </span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
