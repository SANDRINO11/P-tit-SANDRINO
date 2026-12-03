import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  History,
  Info,
  Loader2,
  Lock,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Wallet,
  XCircle,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { affiliationService, maskMobileMoneyNumber } from '../../lib/affiliationService';
import {
  AffiliatePayoutMethod,
  AffiliateWithdrawalReceiptPayload,
  AffiliateWithdrawalRequestRecord,
  AffiliateWithdrawalStatus,
  MemberAffiliateWithdrawalsPayload,
} from '../../types/sandrino';

interface MemberWithdrawalsPanelProps {
  userId: string;
  onWalletUpdated?: () => void;
}

export function getWithdrawalStatusBadge(status: AffiliateWithdrawalStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'pending':
      return {
        label: 'En attente',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'processing':
      return {
        label: 'En cours de traitement',
        className: 'bg-sky-50 text-sky-800 border-sky-200',
      };
    case 'approved':
      return {
        label: 'Approuvée',
        className: 'bg-indigo-50 text-indigo-800 border-indigo-200',
      };
    case 'paid':
      return {
        label: 'Paiement effectué',
        className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      };
    case 'rejected':
      return {
        label: 'Refusée',
        className: 'bg-red-50 text-red-700 border-red-200',
      };
    case 'cancelled':
      return {
        label: 'Annulée',
        className: 'bg-slate-100 text-slate-700 border-slate-300',
      };
  }
}

export const MemberWithdrawalsPanel: React.FC<MemberWithdrawalsPanelProps> = ({
  userId,
  onWalletUpdated,
}) => {
  const [payload, setPayload] = useState<MemberAffiliateWithdrawalsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Formulaire de demande de retrait
  const [formOpen, setFormOpen] = useState(false);
  const [confirmStep, setConfirmStep] = useState(false);
  const [amountInput, setAmountInput] = useState('');
  const [methodInput, setMethodInput] = useState<AffiliatePayoutMethod>('T-Money');
  const [numberInput, setNumberInput] = useState('');
  const [holderInput, setHolderInput] = useState('');
  const [commentInput, setCommentInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Filtres historique
  const [statusFilter, setStatusFilter] = useState<'all' | AffiliateWithdrawalStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Reçu modal
  const [receiptModalData, setReceiptModalData] =
    useState<AffiliateWithdrawalReceiptPayload | null>(null);
  const [loadingReceiptId, setLoadingReceiptId] = useState<string | null>(null);

  const loadData = async () => {
    if (!userId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await affiliationService.getMemberWithdrawals(userId);
      setPayload(res);
      setMethodInput((prev) =>
        res.config.enabledWithdrawalMethods.includes(prev)
          ? prev
          : res.prefill.payoutMethod
      );
      setNumberInput((prev) => prev || res.prefill.mobileMoneyNumber);
      setHolderInput((prev) => prev || res.prefill.accountHolderName);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de charger vos retraits.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [userId]);

  const handleOpenForm = () => {
    if (!payload?.eligibility.canRequestWithdrawal) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setMethodInput(payload.prefill.payoutMethod);
    setNumberInput(payload.prefill.mobileMoneyNumber);
    setHolderInput(payload.prefill.accountHolderName);
    setAmountInput(String(payload.eligibility.maxWithdrawableFcfa));
    setCommentInput('');
    setConfirmStep(false);
    setFormOpen(true);
  };

  const handleValidateBeforeConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payload) return;
    setErrorMsg(null);

    const parsedAmount = Math.round(Number(amountInput));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Veuillez saisir un montant valide en FCFA.');
      return;
    }
    if (parsedAmount < payload.config.minWithdrawalAmountFcfa) {
      setErrorMsg(
        `Le seuil minimum de retrait est de ${payload.config.minWithdrawalAmountFcfa.toLocaleString('fr-FR')} FCFA.`
      );
      return;
    }
    if (parsedAmount > payload.walletSummary.netWithdrawableFcfa) {
      setErrorMsg(
        `Le montant demandé dépasse votre solde disponible (${payload.walletSummary.netWithdrawableFcfa.toLocaleString('fr-FR')} FCFA).`
      );
      return;
    }
    const digits = numberInput.replace(/[^0-9]/g, '');
    if (digits.length < 8 || digits.length > 15) {
      setErrorMsg('Veuillez renseigner un numéro Mobile Money valide (8 à 15 chiffres).');
      return;
    }
    if (holderInput.trim().length < 2) {
      setErrorMsg('Le nom du titulaire du compte Mobile Money est obligatoire.');
      return;
    }

    setConfirmStep(true);
  };

  const handleConfirmSubmit = async () => {
    if (!payload) return;
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const created = await affiliationService.createMemberWithdrawal({
        userId,
        amountFcfa: Math.round(Number(amountInput)),
        payoutMethod: methodInput,
        mobileMoneyNumber: numberInput.trim(),
        accountHolderName: holderInput.trim(),
        comment: commentInput.trim() || undefined,
      });
      setFormOpen(false);
      setConfirmStep(false);
      setCommentInput('');
      await loadData();
      onWalletUpdated?.();
      setSuccessMsg(
        `Demande ${created.requestNumber} enregistrée pour ${created.amountRequestedFcfa.toLocaleString('fr-FR')} FCFA. Votre solde est réservé jusqu’au traitement.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de soumettre votre demande de retrait.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenReceipt = async (w: AffiliateWithdrawalRequestRecord) => {
    setLoadingReceiptId(w.id);
    setErrorMsg(null);
    try {
      const receipt = await affiliationService.getWithdrawalReceiptJson({
        withdrawalId: w.id,
        viewerUserId: userId,
      });
      setReceiptModalData(receipt);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible d’ouvrir le reçu de paiement.');
    } finally {
      setLoadingReceiptId(null);
    }
  };

  const filteredWithdrawals = useMemo(() => {
    const list = payload?.withdrawals || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((w) => {
      if (statusFilter !== 'all' && w.status !== statusFilter) return false;
      if (!q) return true;
      return (
        w.requestNumber.toLowerCase().includes(q) ||
        (w.receiptNumber || '').toLowerCase().includes(q) ||
        w.payoutMethod.toLowerCase().includes(q) ||
        w.mobileMoneyNumber.toLowerCase().includes(q) ||
        (w.transactionRef || '').toLowerCase().includes(q)
      );
    });
  }, [payload, statusFilter, searchQuery]);

  if (loading && !payload) {
    return (
      <div className="p-8 rounded-2xl border border-slate-200 bg-white flex items-center justify-center gap-2 text-xs text-brand-navy/65">
        <Loader2 size={16} className="animate-spin text-brand-green" />
        Chargement de votre espace « Mes retraits »...
      </div>
    );
  }

  const wallet = payload?.walletSummary;
  const cfg = payload?.config;
  const eligibility = payload?.eligibility;

  return (
    <div className="space-y-6">
      {/* EN-TÊTE RUBRIQUE MES RETRAITS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-2xl bg-brand-navy text-brand-green flex items-center justify-center shrink-0">
            <Wallet size={20} />
          </div>
          <div>
            <h3 className="text-lg sm:text-xl font-black text-brand-navy tracking-tight">
              Mes retraits
            </h3>
            <p className="text-xs text-brand-navy/65 mt-0.5">
              Suivi de vos commissions disponibles, demandes de retrait et reçus de paiement Mobile Money.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadData}
            disabled={loading}
            className="rounded-xl text-xs font-bold"
          >
            <RefreshCw size={13} className={`mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </Button>

          {eligibility?.canRequestWithdrawal && !formOpen && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleOpenForm}
              className="rounded-xl text-xs font-bold"
            >
              <Wallet size={14} className="mr-1.5" />
              Demander un retrait
            </Button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2.5">
          <AlertCircle size={17} className="shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2.5">
          <CheckCircle2 size={17} className="shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* INDICATEURS FINANCIERS PERSONNELS */}
      {wallet && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block">
              Total commissions générées
            </span>
            <span className="text-xl font-black text-brand-navy tabular-nums mt-1 block">
              {wallet.totalGeneratedFcfa.toLocaleString('fr-FR')} FCFA
            </span>
            <span className="text-[11px] text-brand-navy/60 block mt-0.5">
              En attente validation : {wallet.awaitingValidationFcfa.toLocaleString('fr-FR')} FCFA
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800/80 block">
              Solde disponible pour retrait
            </span>
            <span className="text-xl font-black text-emerald-700 tabular-nums mt-1 block">
              {wallet.netWithdrawableFcfa.toLocaleString('fr-FR')} FCFA
            </span>
            <span className="text-[11px] text-emerald-800/75 block mt-0.5">
              Seuil minimum : {(cfg?.minWithdrawalAmountFcfa ?? 2000).toLocaleString('fr-FR')} FCFA
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800/80 block">
              Réservé (retraits en cours)
            </span>
            <span className="text-xl font-black text-amber-800 tabular-nums mt-1 block">
              {wallet.reservedWithdrawingFcfa.toLocaleString('fr-FR')} FCFA
            </span>
            <span className="text-[11px] text-amber-800/70 block mt-0.5">
              En attente, en traitement ou approuvés
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block">
              Total déjà payé
            </span>
            <span className="text-xl font-black text-brand-navy tabular-nums mt-1 block">
              {wallet.paidFcfa.toLocaleString('fr-FR')} FCFA
            </span>
            <span className="text-[11px] text-brand-navy/60 block mt-0.5">
              {wallet.negativeAdjustmentsFcfa < 0
                ? `Régularisations : ${wallet.negativeAdjustmentsFcfa.toLocaleString('fr-FR')} FCFA`
                : 'Versements Mobile Money confirmés'}
            </span>
          </div>
        </div>
      )}

      {/* MESSAGE ADMIN & CONDITIONS DE RETRAIT */}
      {cfg && (
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-brand-navy/80">
          <div className="flex items-start gap-2">
            <Info size={16} className="text-brand-navy shrink-0 mt-0.5" />
            <div>
              <strong className="text-brand-navy block">Conditions et informations de retrait</strong>
              <p className="mt-0.5 leading-relaxed">{cfg.withdrawalTermsText}</p>
            </div>
          </div>
          {cfg.withdrawalInfoMessage && (
            <div className="pt-2 border-t border-slate-200 flex items-start gap-2 text-[11px] text-brand-navy/75">
              <ShieldCheck size={15} className="text-brand-green shrink-0 mt-0.5" />
              <span>{cfg.withdrawalInfoMessage}</span>
            </div>
          )}
        </div>
      )}

      {/* INDICATEUR D'ÉLIGIBILITÉ LORSQUE NON ÉLIGIBLE */}
      {eligibility && !eligibility.canRequestWithdrawal && (
        <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1.5 text-xs text-amber-900">
          <div className="font-bold flex items-center gap-2">
            <Lock size={15} className="text-amber-700 shrink-0" />
            Demande de retrait actuellement indisponible
          </div>
          <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
            {eligibility.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}

      {/* FORMULAIRE DE DEMANDE DE RETRAIT + RÉCAPITULATIF DE CONFIRMATION */}
      {formOpen && eligibility?.canRequestWithdrawal && cfg && (
        <div className="p-5 sm:p-6 rounded-2xl bg-white border border-brand-navy/25 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-green">
                Nouvelle demande de paiement
              </span>
              <h4 className="text-base font-black text-brand-navy">
                {confirmStep
                  ? 'Récapitulatif et confirmation avant envoi'
                  : 'Formulaire de demande de retrait'}
              </h4>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setFormOpen(false);
                setConfirmStep(false);
              }}
              className="rounded-xl text-xs self-start"
            >
              Annuler
            </Button>
          </div>

          {!confirmStep ? (
            <form onSubmit={handleValidateBeforeConfirm} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-brand-navy mb-1.5">
                    Montant demandé en FCFA <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={cfg.minWithdrawalAmountFcfa}
                      max={eligibility.maxWithdrawableFcfa}
                      required
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-brand-navy tabular-nums focus:outline-none focus:border-brand-green"
                    />
                    <button
                      type="button"
                      onClick={() => setAmountInput(String(eligibility.maxWithdrawableFcfa))}
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-brand-navy hover:bg-slate-50 shrink-0"
                    >
                      Tout retirer
                    </button>
                  </div>
                  <span className="text-[11px] text-brand-navy/60 mt-1 block tabular-nums">
                    Min : {cfg.minWithdrawalAmountFcfa.toLocaleString('fr-FR')} FCFA · Max disponible :{' '}
                    {eligibility.maxWithdrawableFcfa.toLocaleString('fr-FR')} FCFA
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-brand-navy mb-1.5">
                    Mode de paiement Mobile Money <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={methodInput}
                    onChange={(e) => setMethodInput(e.target.value as AffiliatePayoutMethod)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-brand-navy focus:outline-none focus:border-brand-green"
                  >
                    {cfg.enabledWithdrawalMethods.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-brand-navy mb-1.5">
                    Numéro Mobile Money bénéficiaire <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={numberInput}
                    onChange={(e) => setNumberInput(e.target.value)}
                    placeholder="Ex. +228 90 00 00 00"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-brand-navy tabular-nums focus:outline-none focus:border-brand-green"
                  />
                  <span className="text-[11px] text-brand-navy/55 mt-1 block">
                    Pré-rempli depuis votre dossier affilié · Vérifiez attentivement ce numéro.
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-brand-navy mb-1.5">
                    Nom du titulaire du compte <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={holderInput}
                    onChange={(e) => setHolderInput(e.target.value)}
                    placeholder="Nom et prénom enregistrés sur Mobile Money"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-brand-navy focus:outline-none focus:border-brand-green"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-brand-navy mb-1.5">
                  Commentaire facultatif
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="Précision utile pour l’administration (facultatif)..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-brand-navy focus:outline-none focus:border-brand-green"
                />
              </div>

              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center gap-2 text-[11px] text-emerald-900">
                <ShieldCheck size={15} className="text-emerald-700 shrink-0" />
                <span>
                  Aucun code PIN, mot de passe ou code OTP Mobile Money ne vous est demandé.
                </span>
              </div>

              <div className="flex justify-end gap-2">
                <Button type="submit" variant="primary" size="sm" className="rounded-xl text-xs font-bold">
                  Vérifier le récapitulatif
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex justify-between items-center py-1 border-b border-slate-200/80">
                  <span className="text-brand-navy/65">Montant demandé :</span>
                  <strong className="text-base text-brand-navy tabular-nums">
                    {Math.round(Number(amountInput)).toLocaleString('fr-FR')} FCFA
                  </strong>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/80">
                  <span className="text-brand-navy/65">Mode de paiement :</span>
                  <strong className="text-brand-navy">{methodInput}</strong>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/80">
                  <span className="text-brand-navy/65">Numéro Mobile Money :</span>
                  <strong className="text-brand-navy tabular-nums">{numberInput}</strong>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/80">
                  <span className="text-brand-navy/65">Titulaire du compte :</span>
                  <strong className="text-brand-navy">{holderInput}</strong>
                </div>
                {commentInput.trim() && (
                  <div className="flex justify-between items-start gap-3 py-1">
                    <span className="text-brand-navy/65 shrink-0">Commentaire :</span>
                    <span className="text-brand-navy text-right">{commentInput}</span>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-brand-navy/70">
                En confirmant, le montant de{' '}
                <strong className="tabular-nums">
                  {Math.round(Number(amountInput)).toLocaleString('fr-FR')} FCFA
                </strong>{' '}
                sera immédiatement réservé sur votre solde disponible en attendant le virement manuel effectué par l’administrateur.
              </p>

              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={submitting}
                  onClick={() => setConfirmStep(false)}
                  className="rounded-xl text-xs"
                >
                  Modifier
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={submitting}
                  onClick={handleConfirmSubmit}
                  className="rounded-xl text-xs font-bold"
                >
                  {submitting && <Loader2 size={14} className="mr-1.5 animate-spin" />}
                  Confirmer et envoyer la demande
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* HISTORIQUE DES DEMANDES DE RETRAIT */}
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h4 className="text-sm font-black text-brand-navy flex items-center gap-2">
            <History size={16} className="text-brand-green" />
            Historique de mes demandes de retrait ({(payload?.withdrawals || []).length})
          </h4>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                size={13}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-navy/45"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher n° ou réf..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-brand-navy"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | AffiliateWithdrawalStatus)
              }
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-brand-navy"
            >
              <option value="all">Tous les statuts</option>
              <option value="pending">En attente</option>
              <option value="processing">En cours de traitement</option>
              <option value="approved">Approuvée</option>
              <option value="paid">Paiement effectué</option>
              <option value="rejected">Refusée</option>
              <option value="cancelled">Annulée</option>
            </select>
          </div>
        </div>

        {filteredWithdrawals.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
            <Wallet size={24} className="mx-auto text-brand-navy/35" />
            <p className="text-xs font-semibold text-brand-navy/70">
              {(payload?.withdrawals || []).length === 0
                ? 'Vous n’avez encore soumis aucune demande de retrait.'
                : 'Aucune demande de retrait ne correspond à votre recherche.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredWithdrawals.map((w) => {
              const badge = getWithdrawalStatusBadge(w.status);
              return (
                <div
                  key={w.id}
                  className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-sm text-brand-navy font-mono">
                          {w.requestNumber}
                        </strong>
                        <span
                          className={`px-2.5 py-0.5 rounded-lg border text-[10px] font-bold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        {w.receiptNumber && (
                          <span className="px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-mono font-bold">
                            Reçu {w.receiptNumber}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-brand-navy/60 flex flex-wrap items-center gap-3">
                        <span>
                          Demandée le {new Date(w.requestedAt).toLocaleString('fr-FR')}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Smartphone size={11} />
                          {w.payoutMethodUsed || w.payoutMethod} ·{' '}
                          {maskMobileMoneyNumber(w.beneficiaryNumberUsed || w.mobileMoneyNumber)}
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-base font-black text-brand-navy tabular-nums">
                        {w.amountRequestedFcfa.toLocaleString('fr-FR')} FCFA
                      </div>
                      {w.status === 'paid' && w.amountPaidFcfa !== undefined && (
                        <div className="text-[11px] font-bold text-emerald-700 tabular-nums">
                          Payé : {w.amountPaidFcfa.toLocaleString('fr-FR')} FCFA
                        </div>
                      )}
                    </div>
                  </div>

                  {w.status === 'rejected' && w.rejectionReason && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-800 flex items-start gap-2">
                      <XCircle size={14} className="shrink-0 mt-0.5" />
                      <span>
                        <strong>Motif du refus :</strong> {w.rejectionReason} (solde libéré)
                      </span>
                    </div>
                  )}

                  {w.status === 'cancelled' && w.cancellationReason && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-brand-navy/80">
                      <strong>Motif d’annulation :</strong> {w.cancellationReason} (solde libéré)
                    </div>
                  )}

                  {w.status === 'paid' && (
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="text-brand-navy/70">
                        Versé le{' '}
                        <strong>
                          {w.paidAt ? new Date(w.paidAt).toLocaleString('fr-FR') : '—'}
                        </strong>
                        {w.transactionRef ? ` · Réf. ${w.transactionRef}` : ''}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={loadingReceiptId === w.id}
                          onClick={() => handleOpenReceipt(w)}
                          className="rounded-xl text-[11px]"
                        >
                          {loadingReceiptId === w.id ? (
                            <Loader2 size={12} className="mr-1 animate-spin" />
                          ) : (
                            <Eye size={12} className="mr-1" />
                          )}
                          Voir le reçu
                        </Button>
                        <a
                          href={affiliationService.getWithdrawalReceiptPdfUrl({
                            withdrawalId: w.id,
                            viewerUserId: userId,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-brand-navy text-white text-[11px] font-bold hover:bg-brand-navy/90"
                        >
                          <Download size={12} />
                          Télécharger le reçu PDF
                        </a>
                        {w.hasPaymentProof && (
                          <a
                            href={affiliationService.getWithdrawalProofUrl({
                              withdrawalId: w.id,
                              viewerUserId: userId,
                            })}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-brand-navy text-[11px] font-bold hover:bg-slate-50"
                          >
                            <FileText size={12} />
                            Preuve jointe
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODALE CONSULTATION DU REÇU OFFICIEL */}
      {receiptModalData && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Receipt size={18} />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                    Paiement effectué et confirmé
                  </span>
                  <h4 className="text-base font-black text-brand-navy">
                    Reçu {receiptModalData.receiptNumber}
                  </h4>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModalData(null)}
                className="text-xs font-bold text-brand-navy/60 hover:text-brand-navy"
              >
                Fermer
              </button>
            </div>

            <div className="space-y-2 text-xs">
              {[
                { label: 'N° de demande', val: receiptModalData.requestNumber },
                { label: 'Affilié', val: `${receiptModalData.affiliateName} (${receiptModalData.referralCode})` },
                { label: 'Titulaire du compte', val: receiptModalData.accountHolderName },
                { label: 'Mode utilisé', val: receiptModalData.payoutMethodUsed },
                { label: 'Numéro bénéficiaire', val: receiptModalData.beneficiaryNumberUsed },
                {
                  label: 'Montant demandé',
                  val: `${receiptModalData.amountRequestedFcfa.toLocaleString('fr-FR')} FCFA`,
                },
                {
                  label: 'Montant payé',
                  val: `${receiptModalData.amountPaidFcfa.toLocaleString('fr-FR')} FCFA`,
                },
                {
                  label: 'Date du paiement',
                  val: new Date(receiptModalData.paidAt).toLocaleString('fr-FR'),
                },
                {
                  label: 'Réf. transaction',
                  val: receiptModalData.transactionRef || 'Non renseignée',
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex justify-between gap-3 py-1.5 border-b border-slate-100"
                >
                  <span className="text-brand-navy/60">{row.label}</span>
                  <strong className="text-brand-navy text-right tabular-nums">{row.val}</strong>
                </div>
              ))}
              {receiptModalData.adminComment && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-brand-navy/80">
                  <strong>Note administrative :</strong> {receiptModalData.adminComment}
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReceiptModalData(null)}
                className="rounded-xl text-xs"
              >
                Fermer
              </Button>
              <a
                href={affiliationService.getWithdrawalReceiptPdfUrl({
                  withdrawalId: receiptModalData.withdrawalId,
                  viewerUserId: userId,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-navy text-white text-xs font-bold hover:bg-brand-navy/90"
              >
                <Download size={14} />
                Télécharger le reçu PDF
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
