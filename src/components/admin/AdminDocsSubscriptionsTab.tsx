import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Globe,
  History,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  AdminDocsSubscriptionsOverview,
  MemberCreditAccount,
  SubscriptionPlan,
  formatCreditsCount,
  formatDaysCount,
  normalizeSubscriptionPlan,
  sanitizeExternalPaymentUrl,
} from '../../types/sandrino';
import { subscriptionService } from '../../lib/subscriptionService';
import { adminService, MemberProfile } from '../../lib/adminService';
import { Button } from '../ui/Button';

interface AdminDocsSubscriptionsTabProps {
  adminUser: { id: string; email: string };
  members: MemberProfile[];
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}

export const AdminDocsSubscriptionsTab = ({
  adminUser,
  members,
  onNotifySuccess,
  onNotifyError,
}: AdminDocsSubscriptionsTabProps) => {
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<AdminDocsSubscriptionsOverview | null>(null);
  const [draftPlans, setDraftPlans] = useState<Record<string, SubscriptionPlan>>({});
  const [savingPlanId, setSavingPlanId] = useState<string | null>(null);

  // Create new formula form
  const [showNewPlanForm, setShowNewPlanForm] = useState(false);
  const [newPlan, setNewPlan] = useState({
    name: '',
    price: 1000,
    credits: 10,
    validityDays: 30,
    description: '',
    externalPaymentUrl: '',
    isHighlighted: false,
  });

  // Member search & per-member action form
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [adjustDelta, setAdjustDelta] = useState<number>(1);
  const [adjustReason, setAdjustReason] = useState('');
  const [statusReason, setStatusReason] = useState('');
  const [processingUser, setProcessingUser] = useState(false);

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await subscriptionService.getAdminSubscriptionsOverview(adminUser.email);
      if (data) {
        setOverview(data);
        const map: Record<string, SubscriptionPlan> = {};
        data.plans.forEach((p) => {
          map[p.id] = { ...p };
        });
        setDraftPlans(map);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const onUpdated = () => void loadData(true);
    window.addEventListener('sandrino:credits-updated', onUpdated);
    return () => window.removeEventListener('sandrino:credits-updated', onUpdated);
  }, [adminUser.email]);

  const handlePlanFieldChange = (
    planId: string,
    patch: Partial<SubscriptionPlan>
  ) => {
    setDraftPlans((prev) => ({
      ...prev,
      [planId]: { ...prev[planId], ...patch },
    }));
  };

  const handleSavePlan = async (planId: string) => {
    const draft = draftPlans[planId];
    if (!draft) return;
    const rawPayUrl = String(draft.externalPaymentUrl || '').trim();
    const safePayUrl = rawPayUrl ? sanitizeExternalPaymentUrl(rawPayUrl) : undefined;
    if (rawPayUrl && !safePayUrl) {
      onNotifyError(
        'Le lien de paiement hors du Togo doit être une URL valide commençant par http:// ou https://.'
      );
      return;
    }
    setSavingPlanId(planId);
    try {
      const saved = await subscriptionService.savePlan(
        normalizeSubscriptionPlan({ ...draft, externalPaymentUrl: safePayUrl }),
        adminUser.email
      );
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              plans: prev.plans.map((p) => (p.id === saved.id ? saved : p)),
            }
          : prev
      );
      setDraftPlans((prev) => ({ ...prev, [saved.id]: { ...saved } }));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sandrino:credits-updated'));
      }
      void adminService
        .logAudit({
          action: `Formule SANDRINO DOCS mise à jour : ${saved.name} (${saved.price} FCFA, ${saved.credits} crédit${saved.credits > 1 ? 's' : ''})`,
          target_type: 'subscription',
          target_id: saved.id,
          admin_id: adminUser.id,
          admin_email: adminUser.email,
          details: saved,
        })
        .catch(() => {});
      onNotifySuccess(`Formule « ${saved.name} » enregistrée.`);
      void loadData(true);
    } catch (err: any) {
      onNotifyError(err?.message || 'Erreur lors de la sauvegarde de la formule.');
    } finally {
      setSavingPlanId(null);
    }
  };

  const handleDeletePlan = async (plan: SubscriptionPlan) => {
    if (plan.id === 'free') {
      onNotifyError('La formule gratuite par défaut ne peut pas être supprimée.');
      return;
    }
    setSavingPlanId(plan.id);
    try {
      await subscriptionService.deletePlan(plan.id, adminUser.email);
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              plans: prev.plans.filter((p) => p.id !== plan.id),
            }
          : prev
      );
      setDraftPlans((prev) => {
        const next = { ...prev };
        delete next[plan.id];
        return next;
      });
      onNotifySuccess(`Formule « ${plan.name} » supprimée définitivement.`);
    } catch (err: any) {
      onNotifyError(err?.message || 'Impossible de supprimer cette formule.');
    } finally {
      setSavingPlanId(null);
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlan.name.trim()) return;
    const slug =
      'docs-' +
      newPlan.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') +
      '-' +
      Date.now().toString(36).slice(-4);

    const rawNewPayUrl = newPlan.externalPaymentUrl.trim();
    const safeNewPayUrl = rawNewPayUrl ? sanitizeExternalPaymentUrl(rawNewPayUrl) : undefined;
    if (rawNewPayUrl && !safeNewPayUrl) {
      onNotifyError(
        'Le lien de paiement hors du Togo doit être une URL valide commençant par http:// ou https://.'
      );
      return;
    }

    setSavingPlanId(slug);
    try {
      const safeCredits = Math.max(1, Math.floor(Number(newPlan.credits) || 1));
      const safeValidity = Math.max(1, Math.floor(Number(newPlan.validityDays) || 30));
      const created = await subscriptionService.savePlan(
        normalizeSubscriptionPlan({
          id: slug,
          name: newPlan.name.trim(),
          price: Math.max(0, Number(newPlan.price) || 0),
          credits: safeCredits,
          validityDays: safeValidity,
          isSingleUse: false,
          isActive: true,
          billingCycle: formatDaysCount(safeValidity),
          description:
            newPlan.description.trim() ||
            'Formule de crédits personnalisée SANDRINO DOCS.',
          features: [
            `${formatCreditsCount(safeCredits)} de ${safeCredits > 1 ? 'documents' : 'document'} par IA`,
            `Valable ${formatDaysCount(safeValidity)} après activation`,
            'Édition, personnalisation et export PDF illimités',
          ],
          isHighlighted: newPlan.isHighlighted,
          sortOrder: (overview?.plans.length || 4) + 1,
          externalPaymentUrl: safeNewPayUrl,
        }),
        adminUser.email
      );
      setOverview((prev) =>
        prev ? { ...prev, plans: [...prev.plans, created] } : prev
      );
      setDraftPlans((prev) => ({ ...prev, [created.id]: { ...created } }));
      void adminService
        .logAudit({
          action: `Nouvelle formule SANDRINO DOCS créée : ${created.name}`,
          target_type: 'subscription',
          target_id: created.id,
          admin_id: adminUser.id,
          admin_email: adminUser.email,
          details: created,
        })
        .catch(() => {});
      setShowNewPlanForm(false);
      setNewPlan({
        name: '',
        price: 1000,
        credits: 10,
        validityDays: 30,
        description: '',
        externalPaymentUrl: '',
        isHighlighted: false,
      });
      onNotifySuccess(`Nouvelle formule « ${created.name} » créée.`);
      void loadData(true);
    } catch (err: any) {
      onNotifyError(err?.message || 'Impossible de créer la formule.');
    } finally {
      setSavingPlanId(null);
    }
  };

  // Fusionner les comptes crédits existants avec les profils membres connus
  const mergedAccounts = useMemo<MemberCreditAccount[]>(() => {
    const accountsById = new Map<string, MemberCreditAccount>();
    (overview?.accounts || []).forEach((acc) => {
      accountsById.set(acc.userId, acc);
    });

    members.forEach((m) => {
      if (!accountsById.has(m.id)) {
        accountsById.set(m.id, {
          userId: m.id,
          userEmail: m.email,
          userName: m.full_name,
          planId: 'free',
          planName: 'Formule Gratuite (non initialisée)',
          status: 'active',
          creditsTotal: 1,
          creditsUsed: 0,
          creditsAvailable: 1,
          freeGrantedOnce: false,
          activatedAt: m.created_at,
          expiresAt: null,
          updatedAt: m.created_at,
        });
      } else {
        const existing = accountsById.get(m.id)!;
        if (!existing.userEmail || !existing.userName) {
          accountsById.set(m.id, {
            ...existing,
            userEmail: existing.userEmail || m.email,
            userName: existing.userName || m.full_name,
          });
        }
      }
    });

    const q = searchQuery.trim().toLowerCase();
    return Array.from(accountsById.values()).filter((acc) => {
      if (!q) return true;
      return (
        (acc.userName || '').toLowerCase().includes(q) ||
        (acc.userEmail || '').toLowerCase().includes(q) ||
        acc.userId.toLowerCase().includes(q) ||
        acc.planName.toLowerCase().includes(q)
      );
    });
  }, [overview?.accounts, members, searchQuery]);

  const handleAdjustCredits = async (acc: MemberCreditAccount, sign: 1 | -1) => {
    const cleanReason = adjustReason.trim();
    if (!cleanReason) {
      onNotifyError('Veuillez saisir une justification obligatoire pour cet ajustement de crédits.');
      return;
    }
    const qty = Math.max(1, Math.trunc(Math.abs(adjustDelta || 0)));
    setProcessingUser(true);
    try {
      const summary = await subscriptionService.adjustMemberCredits({
        adminEmail: adminUser.email,
        userId: acc.userId,
        userEmail: acc.userEmail,
        userName: acc.userName,
        delta: sign * qty,
        reason: cleanReason,
      });
      void adminService
        .logAudit({
          action: `Crédits SANDRINO DOCS ${sign > 0 ? `+${qty}` : `-${qty}`} pour ${acc.userEmail || acc.userId}`,
          target_type: 'subscription',
          target_id: acc.userId,
          admin_id: adminUser.id,
          admin_email: adminUser.email,
          details: { delta: sign * qty, reason: cleanReason },
        })
        .catch(() => {});
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              accounts: prev.accounts.some((a) => a.userId === summary.account.userId)
                ? prev.accounts.map((a) =>
                    a.userId === summary.account.userId ? summary.account : a
                  )
                : [summary.account, ...prev.accounts],
              transactions: [
                ...summary.transactions.filter(
                  (t) => !prev.transactions.some((pt) => pt.id === t.id)
                ),
                ...prev.transactions,
              ],
            }
          : prev
      );
      onNotifySuccess(
        `${sign > 0 ? `+${qty}` : `-${qty}`} crédit(s) appliqué(s) au compte ${acc.userName || acc.userEmail || acc.userId}.`
      );
      setAdjustReason('');
      setSelectedUserId(null);
      void loadData(true);
    } catch (err: any) {
      onNotifyError(err?.message || "Impossible d'ajuster les crédits.");
    } finally {
      setProcessingUser(false);
    }
  };

  const handleToggleSubscriptionStatus = async (acc: MemberCreditAccount) => {
    const targetStatus = acc.status === 'suspended' ? 'active' : 'suspended';
    const cleanReason =
      statusReason.trim() ||
      (targetStatus === 'suspended'
        ? 'Suspension administrative SANDRINO DOCS'
        : 'Réactivation administrative SANDRINO DOCS');

    if (targetStatus === 'suspended' && !statusReason.trim()) {
      onNotifyError('Veuillez saisir un motif de suspension.');
      return;
    }

    setProcessingUser(true);
    try {
      const summary = await subscriptionService.setMemberSubscriptionStatus({
        adminEmail: adminUser.email,
        userId: acc.userId,
        userEmail: acc.userEmail,
        userName: acc.userName,
        status: targetStatus,
        reason: cleanReason,
      });
      void adminService
        .logAudit({
          action: `Abonnement SANDRINO DOCS ${targetStatus === 'suspended' ? 'suspendu' : 'réactivé'} : ${acc.userEmail || acc.userId}`,
          target_type: 'subscription',
          target_id: acc.userId,
          admin_id: adminUser.id,
          admin_email: adminUser.email,
          details: { status: targetStatus, reason: cleanReason },
        })
        .catch(() => {});
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              accounts: prev.accounts.map((a) =>
                a.userId === summary.account.userId ? summary.account : a
              ),
            }
          : prev
      );
      onNotifySuccess(
        `Abonnement de ${acc.userName || acc.userEmail || acc.userId} ${
          targetStatus === 'suspended' ? 'suspendu' : 'réactivé'
        }.`
      );
      setStatusReason('');
      setSelectedUserId(null);
      void loadData(true);
    } catch (err: any) {
      onNotifyError(err?.message || 'Impossible de modifier le statut.');
    } finally {
      setProcessingUser(false);
    }
  };

  const pendingOrders = (overview?.pendingOrders || []).filter((o) => o.status === 'pending');

  return (
    <div className="space-y-6">
      {/* BANDEAU CONTEXTE */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs leading-relaxed flex items-start gap-3">
          <Crown size={18} className="text-brand-green shrink-0 mt-0.5" />
          <div>
            <strong>Abonnements &amp; Crédits SANDRINO DOCS :</strong> Ce système s&apos;applique{' '}
            <strong>exclusivement</strong> à la création automatique de documents numériques (1 crédit = 1 création IA réussie). La Boutique et les Services sur mesure restent indépendants à l&apos;unité.
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
              Configuration des formules ({overview?.plans.length || 0})
            </h2>
            <p className="text-xs text-brand-navy/60 mt-1">
              Modifiez les tarifs (FCFA), le nombre de crédits, la validité en jours ou activez/désactivez une formule.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => loadData(false)}
              className="rounded-xl text-xs"
            >
              <RefreshCw size={14} className={`mr-1.5 ${loading ? 'animate-spin' : ''}`} />
              Actualiser
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowNewPlanForm((v) => !v)}
              className="rounded-xl text-xs font-bold"
            >
              <Plus size={14} className="mr-1.5" />
              Nouvelle formule
            </Button>
          </div>
        </div>

        {showNewPlanForm && (
          <form
            onSubmit={handleCreatePlan}
            className="p-5 rounded-2xl bg-brand-navy text-white space-y-4 text-xs"
          >
            <h3 className="text-sm font-black uppercase tracking-wider text-brand-green">
              Créer une nouvelle formule SANDRINO DOCS
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block font-bold text-slate-300 mb-1">Nom de la formule *</label>
                <input
                  required
                  type="text"
                  value={newPlan.name}
                  onChange={(e) => setNewPlan({ ...newPlan, name: e.target.value })}
                  placeholder="Ex: Formule Pro"
                  className="w-full px-3 py-2.5 rounded-xl bg-white text-brand-navy font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Prix (FCFA) *</label>
                <input
                  required
                  type="number"
                  min={0}
                  value={newPlan.price}
                  onChange={(e) => setNewPlan({ ...newPlan, price: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-xl bg-white text-brand-navy font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Crédits inclus *</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={newPlan.credits}
                  onChange={(e) => setNewPlan({ ...newPlan, credits: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-xl bg-white text-brand-navy font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Validité (jours) *</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={newPlan.validityDays}
                  onChange={(e) =>
                    setNewPlan({ ...newPlan, validityDays: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2.5 rounded-xl bg-white text-brand-navy font-mono"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-2">
                <label className="block font-bold text-slate-300 mb-1">Description</label>
                <input
                  type="text"
                  value={newPlan.description}
                  onChange={(e) => setNewPlan({ ...newPlan, description: e.target.value })}
                  placeholder="Description courte affichée aux membres..."
                  className="w-full px-3 py-2.5 rounded-xl bg-white text-brand-navy"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-2">
                <label className="block font-bold text-slate-300 mb-1">
                  Lien de paiement hors du Togo (facultatif)
                </label>
                <input
                  type="url"
                  value={newPlan.externalPaymentUrl}
                  onChange={(e) =>
                    setNewPlan({ ...newPlan, externalPaymentUrl: e.target.value })
                  }
                  placeholder="https://pay.exemple.com/abonnement"
                  className="w-full px-3 py-2.5 rounded-xl bg-white text-brand-navy"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newPlan.isHighlighted}
                  onChange={(e) => setNewPlan({ ...newPlan, isHighlighted: e.target.checked })}
                  className="rounded text-brand-green"
                />
                <span>Mettre en avant (Badge Recommandé)</span>
              </label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowNewPlanForm(false)}
                  className="rounded-xl text-xs border-white/25 text-white hover:bg-white/10"
                >
                  Annuler
                </Button>
                <Button type="submit" variant="secondary" size="sm" className="rounded-xl text-xs">
                  Créer la formule
                </Button>
              </div>
            </div>
          </form>
        )}

        {loading && !overview ? (
          <div className="py-10 text-center">
            <Loader2 className="animate-spin text-brand-green mx-auto mb-2" size={26} />
            <p className="text-xs text-brand-navy/60">Chargement des formules et comptes...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(overview?.plans || []).map((plan) => {
              const draft = draftPlans[plan.id] || plan;
              return (
                <div
                  key={plan.id}
                  className={`p-5 rounded-2xl border space-y-4 text-xs ${
                    draft.isActive
                      ? 'bg-brand-grey/40 border-brand-grey'
                      : 'bg-slate-100 border-slate-200 opacity-80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-mono text-brand-navy/50 block">
                        ID : {draft.id}
                      </span>
                      <input
                        type="text"
                        value={draft.name}
                        onChange={(e) => handlePlanFieldChange(plan.id, { name: e.target.value })}
                        className="mt-0.5 font-black text-sm text-brand-navy bg-white px-3 py-1.5 rounded-xl border border-brand-grey w-full"
                      />
                    </div>
                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer shrink-0 pt-4">
                      <input
                        type="checkbox"
                        checked={draft.isActive}
                        onChange={(e) =>
                          handlePlanFieldChange(plan.id, { isActive: e.target.checked })
                        }
                        className="rounded text-brand-green"
                      />
                      <span>{draft.isActive ? 'Active' : 'Désactivée'}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="font-bold text-brand-navy/65 block mb-1">Prix (FCFA)</label>
                      <input
                        type="number"
                        min={0}
                        value={draft.price}
                        onChange={(e) =>
                          handlePlanFieldChange(plan.id, {
                            price: Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white border border-brand-grey font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-brand-navy/65 block mb-1">Crédits</label>
                      <input
                        type="number"
                        min={0}
                        value={draft.credits}
                        onChange={(e) =>
                          handlePlanFieldChange(plan.id, {
                            credits: Math.max(0, Math.floor(Number(e.target.value))),
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white border border-brand-grey font-mono"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-brand-navy/65 block mb-1">
                        Validité (j)
                      </label>
                      <input
                        type="number"
                        min={1}
                        disabled={Boolean(draft.isSingleUse)}
                        value={draft.isSingleUse ? '' : draft.validityDays ?? 30}
                        placeholder={draft.isSingleUse ? 'Unique' : '30'}
                        onChange={(e) =>
                          handlePlanFieldChange(plan.id, {
                            validityDays: Math.max(1, Math.floor(Number(e.target.value))),
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white border border-brand-grey font-mono disabled:bg-slate-100"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="font-bold text-brand-navy/65 block mb-1">Description affichée</label>
                      <textarea
                        rows={2}
                        value={draft.description || ''}
                        onChange={(e) =>
                          handlePlanFieldChange(plan.id, { description: e.target.value })
                        }
                        placeholder="Décrivez brièvement cette formule..."
                        className="w-full px-3 py-2 rounded-xl bg-white border border-brand-grey text-brand-navy"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-brand-navy/65 block mb-1">
                        Points inclus (1 ligne = 1 point — les lignes crédits/validité sont accordées automatiquement)
                      </label>
                      <textarea
                        rows={3}
                        value={(draft.features || []).join('\n')}
                        onChange={(e) =>
                          handlePlanFieldChange(plan.id, {
                            features: e.target.value.split('\n'),
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white border border-brand-grey text-brand-navy"
                      />
                    </div>
                  </div>

                  {(draft.id !== 'free' || draft.price > 0 || draft.externalPaymentUrl) && (
                    <div>
                      <label className="font-bold text-brand-navy/70 flex items-center gap-1.5 mb-1">
                        <Globe size={12} className="text-brand-green" />
                        Lien de paiement hors du Togo (facultatif)
                      </label>
                      <input
                        type="url"
                        value={draft.externalPaymentUrl || ''}
                        onChange={(e) =>
                          handlePlanFieldChange(plan.id, {
                            externalPaymentUrl: e.target.value,
                          })
                        }
                        placeholder="https://pay.exemple.com/formule"
                        className="w-full px-3 py-2 rounded-xl bg-white border border-brand-grey text-brand-navy"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-2 text-brand-navy/75 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(draft.isSingleUse)}
                          onChange={(e) =>
                            handlePlanFieldChange(plan.id, {
                              isSingleUse: e.target.checked,
                              validityDays: e.target.checked ? null : draft.validityDays || 30,
                            })
                          }
                          className="rounded text-brand-green"
                        />
                        Utilisation unique
                      </label>
                      <label className="inline-flex items-center gap-2 text-brand-navy/75 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(draft.isHighlighted)}
                          onChange={(e) =>
                            handlePlanFieldChange(plan.id, { isHighlighted: e.target.checked })
                          }
                          className="rounded text-brand-green"
                        />
                        Mettre en avant
                      </label>
                    </div>

                    <div className="flex items-center gap-2">
                      {plan.id !== 'free' && (
                        <button
                          type="button"
                          disabled={savingPlanId === plan.id}
                          onClick={() => handleDeletePlan(plan)}
                          className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                          title="Supprimer cette formule"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={savingPlanId === plan.id}
                        onClick={() => handleSavePlan(plan.id)}
                        className="rounded-xl text-xs"
                      >
                        {savingPlanId === plan.id ? (
                          <Loader2 size={13} className="animate-spin mr-1.5" />
                        ) : (
                          <Save size={13} className="mr-1.5" />
                        )}
                        Enregistrer
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SOUSCRIPTIONS PAYANTES EN ATTENTE */}
      {pendingOrders.length > 0 && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-amber-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-amber-900 font-black uppercase text-base">
            <Clock size={18} className="text-amber-600" />
            Souscriptions en attente de validation paiement ({pendingOrders.length})
          </div>
          <p className="text-xs text-brand-navy/70">
            Aucun crédit payant n&apos;est octroyé tant que le transfert Mobile Money n&apos;a pas été vérifié et validé dans l&apos;onglet <strong>Commandes &amp; Paiements</strong>.
          </p>
          <div className="space-y-2.5">
            {pendingOrders.map((po) => (
              <div
                key={po.orderNumber}
                className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <strong className="text-brand-navy">{po.planName}</strong> ·{' '}
                  <span className="font-mono font-bold">{po.orderNumber}</span>
                  <div className="text-brand-navy/65 mt-0.5">
                    {po.userName || 'Membre'} ({po.userEmail || po.userId}) ·{' '}
                    <strong>{po.amount.toLocaleString('fr-FR')} FCFA</strong>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold uppercase text-[10px] self-start sm:self-center">
                  En attente validation paiement
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUIVI DES MEMBRES & GESTION MANUELLE DES CRÉDITS */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight flex items-center gap-2">
              <Coins size={20} className="text-brand-green" />
              Abonnements &amp; Soldes Crédits des Membres ({mergedAccounts.length})
            </h2>
            <p className="text-xs text-brand-navy/60 mt-1">
              Consultez les soldes, ajoutez ou retirez des crédits avec motif obligatoire, ou suspendez/réactivez un abonnement.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/35"
              size={15}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un membre..."
              className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-brand-grey text-xs font-medium text-brand-navy focus:bg-white focus:outline-none border border-brand-grey focus:border-brand-green"
            />
          </div>
        </div>

        <div className="space-y-3">
          {mergedAccounts.map((acc) => {
            const isExpanded = selectedUserId === acc.userId;
            return (
              <div
                key={acc.userId}
                className="p-4 sm:p-5 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-4 text-xs"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-sm text-brand-navy">
                        {acc.userName || acc.userEmail || acc.userId}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-brand-navy text-white text-[10px] font-bold">
                        {acc.planName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          acc.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : acc.status === 'suspended'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {acc.status === 'active'
                          ? 'Actif'
                          : acc.status === 'suspended'
                          ? 'Suspendu'
                          : 'Expiré'}
                      </span>
                    </div>
                    <p className="text-brand-navy/65 truncate">
                      {acc.userEmail || acc.userId} ·{' '}
                      {acc.expiresAt
                        ? `Expire le ${new Date(acc.expiresAt).toLocaleDateString('fr-FR')}`
                        : 'Validité unique'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <div className="px-3 py-1.5 rounded-xl bg-white border border-brand-grey text-center">
                      <span className="text-[10px] text-brand-navy/50 block">Attribués</span>
                      <strong className="text-brand-navy tabular-nums">{acc.creditsTotal}</strong>
                    </div>
                    <div className="px-3 py-1.5 rounded-xl bg-white border border-brand-grey text-center">
                      <span className="text-[10px] text-brand-navy/50 block">Utilisés</span>
                      <strong className="text-brand-navy tabular-nums">{acc.creditsUsed}</strong>
                    </div>
                    <div className="px-3 py-1.5 rounded-xl bg-brand-navy text-white text-center">
                      <span className="text-[10px] text-slate-300 block">Disponibles</span>
                      <strong className="text-brand-green tabular-nums">
                        {acc.creditsAvailable}
                      </strong>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelectedUserId(isExpanded ? null : acc.userId);
                        setAdjustReason('');
                        setStatusReason('');
                      }}
                      className="rounded-xl text-xs"
                    >
                      {isExpanded ? 'Fermer' : 'Gérer crédits / statut'}
                    </Button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-4 border-t border-brand-grey grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Ajuster crédits */}
                    <div className="p-4 rounded-xl bg-white border border-brand-grey space-y-3">
                      <h4 className="font-black text-brand-navy uppercase tracking-wider flex items-center gap-1.5">
                        <Coins size={14} className="text-brand-green" />
                        Ajouter / Retirer des crédits
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="number"
                          min={1}
                          value={adjustDelta}
                          onChange={(e) => setAdjustDelta(Math.max(1, Number(e.target.value)))}
                          className="px-3 py-2 rounded-xl bg-brand-grey font-mono font-bold text-brand-navy"
                          placeholder="Quantité"
                        />
                        <input
                          type="text"
                          value={adjustReason}
                          onChange={(e) => setAdjustReason(e.target.value)}
                          placeholder="Justification obligatoire *"
                          className="sm:col-span-2 px-3 py-2 rounded-xl bg-brand-grey text-brand-navy"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={processingUser}
                          onClick={() => handleAdjustCredits(acc, 1)}
                          className="rounded-xl text-xs"
                        >
                          <Plus size={13} className="mr-1" />
                          Ajouter +{adjustDelta || 1}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={processingUser}
                          onClick={() => handleAdjustCredits(acc, -1)}
                          className="rounded-xl text-xs text-red-600 border-red-200 hover:bg-red-50"
                        >
                          Retirer -{adjustDelta || 1}
                        </Button>
                      </div>
                    </div>

                    {/* Suspendre / Réactiver */}
                    <div className="p-4 rounded-xl bg-white border border-brand-grey space-y-3">
                      <h4 className="font-black text-brand-navy uppercase tracking-wider flex items-center gap-1.5">
                        <ShieldCheck size={14} className="text-brand-green" />
                        Statut de l&apos;abonnement
                      </h4>
                      <input
                        type="text"
                        value={statusReason}
                        onChange={(e) => setStatusReason(e.target.value)}
                        placeholder={
                          acc.status === 'suspended'
                            ? 'Motif de réactivation...'
                            : 'Motif obligatoire pour suspendre...'
                        }
                        className="w-full px-3 py-2 rounded-xl bg-brand-grey text-brand-navy"
                      />
                      <div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={processingUser}
                          onClick={() => handleToggleSubscriptionStatus(acc)}
                          className={`rounded-xl text-xs ${
                            acc.status === 'suspended'
                              ? 'text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                              : 'text-red-600 border-red-200 hover:bg-red-50'
                          }`}
                        >
                          {acc.status === 'suspended' ? (
                            <>
                              <CheckCircle2 size={13} className="mr-1.5" />
                              Réactiver l&apos;abonnement
                            </>
                          ) : (
                            <>
                              <Ban size={13} className="mr-1.5" />
                              Suspendre l&apos;abonnement
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* JOURNAL COMPLET DES OPÉRATIONS SUR LES CRÉDITS */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-4">
        <div>
          <h3 className="text-lg font-black text-brand-navy uppercase tracking-tight flex items-center gap-2">
            <History size={18} className="text-brand-green" />
            Journal des opérations crédits &amp; abonnements ({overview?.transactions.length || 0})
          </h3>
          <p className="text-xs text-brand-navy/60 mt-1">
            Historique complet des attributions gratuites, activations après paiement, générations IA et ajustements manuels.
          </p>
        </div>

        {(overview?.transactions || []).length === 0 ? (
          <div className="py-10 text-center text-xs text-brand-navy/55 bg-brand-grey/30 rounded-2xl border border-dashed border-brand-grey">
            <AlertCircle size={24} className="mx-auto mb-2 text-brand-navy/30" />
            Aucune opération de crédit enregistrée pour le moment.
          </div>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {(overview?.transactions || []).slice(0, 60).map((tx) => (
              <div
                key={tx.id}
                className="p-3.5 rounded-2xl bg-brand-grey/35 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-bold text-brand-navy">{tx.reason}</div>
                  <div className="text-[11px] text-brand-navy/60">
                    Membre : <strong>{tx.userName || tx.userEmail || tx.userId}</strong>
                    {tx.actorEmail ? ` · Par : ${tx.actorEmail}` : ''} ·{' '}
                    {new Date(tx.createdAt).toLocaleString('fr-FR')}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`font-black tabular-nums ${
                      tx.amount > 0
                        ? 'text-brand-green'
                        : tx.amount < 0
                        ? 'text-brand-navy'
                        : 'text-amber-700'
                    }`}
                  >
                    {tx.amount > 0 ? `+${tx.amount}` : tx.amount} crédit
                    {Math.abs(tx.amount) > 1 ? 's' : ''}
                  </span>
                  <span className="text-[11px] font-mono text-brand-navy/60">
                    Solde : {tx.balanceAfter}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
