import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  History,
  Loader2,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Upload,
  UserCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { affiliationService } from '../../lib/affiliationService';
import {
  AdminAffiliateWithdrawalRow,
  AdminAffiliateWithdrawalsOverviewPayload,
  AffiliatePayoutMethod,
  AffiliateWithdrawalReceiptPayload,
  AffiliateWithdrawalStatus,
} from '../../types/sandrino';
import { getWithdrawalStatusBadge } from './MemberWithdrawalsPanel';

interface AdminWithdrawalsPanelProps {
  adminEmail: string;
  mode: 'withdrawals' | 'payoutHistory';
  onUpdated?: () => void;
}

function toLocalDateTimeInput(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export const AdminWithdrawalsPanel: React.FC<AdminWithdrawalsPanelProps> = ({
  adminEmail,
  mode,
  onUpdated,
}) => {
  const [overview, setOverview] =
    useState<AdminAffiliateWithdrawalsOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filtres recherche / statut / période
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AffiliateWithdrawalStatus>(
    mode === 'payoutHistory' ? 'paid' : 'all'
  );
  const [periodFilter, setPeriodFilter] = useState<'all' | 'today' | '7d' | '30d' | 'custom'>(
    'all'
  );
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Sélection & actions admin
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [decisionAction, setDecisionAction] = useState<'reject' | 'cancel' | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [adminNoteInput, setAdminNoteInput] = useState('');

  // Modale confirmation paiement manuel Mobile Money
  const [payModalRow, setPayModalRow] = useState<AdminAffiliateWithdrawalRow | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<AffiliatePayoutMethod>('T-Money');
  const [payNumber, setPayNumber] = useState('');
  const [payDateTime, setPayDateTime] = useState('');
  const [payTxRef, setPayTxRef] = useState('');
  const [payComment, setPayComment] = useState('');
  const [payProofBase64, setPayProofBase64] = useState<string | undefined>(undefined);
  const [payProofName, setPayProofName] = useState<string | undefined>(undefined);
  const [payProofMime, setPayProofMime] = useState<string | undefined>(undefined);
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // Paramètres administrables retraits
  const [showSettings, setShowSettings] = useState(false);
  const [cfgMinFcfa, setCfgMinFcfa] = useState('2000');
  const [cfgWithdrawalsEnabled, setCfgWithdrawalsEnabled] = useState(true);
  const [cfgTmoneyEnabled, setCfgTmoneyEnabled] = useState(true);
  const [cfgMoovEnabled, setCfgMoovEnabled] = useState(true);
  const [cfgTermsText, setCfgTermsText] = useState('');
  const [cfgInfoMsg, setCfgInfoMsg] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Reçu JSON
  const [receiptData, setReceiptData] =
    useState<AffiliateWithdrawalReceiptPayload | null>(null);

  useEffect(() => {
    if (mode === 'payoutHistory') {
      setStatusFilter('paid');
    } else if (statusFilter === 'paid' && mode === 'withdrawals') {
      setStatusFilter('all');
    }
  }, [mode]);

  const loadOverview = async (overrides?: {
    search?: string;
    status?: string;
    period?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const p = overrides?.period ?? periodFilter;
      const s = overrides?.startDate ?? dateFrom;
      const e = overrides?.endDate ?? dateTo;
      if (p === 'custom' && (!s || !e)) {
        setLoading(false);
        return;
      }
      const data = await affiliationService.getAdminWithdrawalsOverview({
        adminEmail,
        search: overrides?.search ?? searchQuery,
        status:
          overrides?.status ??
          (mode === 'payoutHistory' ? 'paid' : statusFilter),
        period: p,
        startDate: p === 'custom' ? s : undefined,
        endDate: p === 'custom' ? e : undefined,
      });
      setOverview(data);
      setCfgMinFcfa(String(data.config.minWithdrawalAmountFcfa ?? 2000));
      setCfgWithdrawalsEnabled(data.config.withdrawalsEnabled !== false);
      const methods = data.config.enabledWithdrawalMethods || ['T-Money', 'Moov Money'];
      setCfgTmoneyEnabled(methods.includes('T-Money'));
      setCfgMoovEnabled(methods.includes('Moov Money'));
      setCfgTermsText(data.config.withdrawalTermsText || '');
      setCfgInfoMsg(data.config.withdrawalInfoMessage || '');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de charger les demandes de retrait.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [adminEmail, mode, statusFilter, periodFilter]);

  const selectedRow = useMemo(() => {
    if (!selectedId || !overview) return null;
    return overview.withdrawals.find((w) => w.id === selectedId) || null;
  }, [overview, selectedId]);

  const handleReviewAction = async (
    row: AdminAffiliateWithdrawalRow,
    action: 'processing' | 'approve' | 'reject' | 'cancel'
  ) => {
    if ((action === 'reject' || action === 'cancel') && decisionReason.trim().length < 3) {
      setErrorMsg('Un motif précis (au moins 3 caractères) est obligatoire.');
      return;
    }
    setSubmittingId(row.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await affiliationService.reviewAdminWithdrawal({
        withdrawalId: row.id,
        action,
        reason: decisionReason.trim() || undefined,
        adminNote: adminNoteInput.trim() || undefined,
        adminEmail,
      });
      setDecisionAction(null);
      setDecisionReason('');
      await loadOverview();
      onUpdated?.();
      setSuccessMsg(
        action === 'processing'
          ? `${updated.requestNumber} passée en cours de traitement.`
          : action === 'approve'
            ? `${updated.requestNumber} approuvée (en attente de confirmation du virement manuel).`
            : action === 'reject'
              ? `${updated.requestNumber} refusée et solde réservé libéré.`
              : `${updated.requestNumber} annulée et solde réservé libéré.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Action impossible sur cette demande.');
    } finally {
      setSubmittingId(null);
    }
  };

  const openPayModal = (row: AdminAffiliateWithdrawalRow) => {
    setPayModalRow(row);
    setPayAmount(String(row.amountRequestedFcfa));
    setPayMethod(row.payoutMethod);
    setPayNumber(row.mobileMoneyNumber);
    setPayDateTime(toLocalDateTimeInput());
    setPayTxRef('');
    setPayComment('');
    setPayProofBase64(undefined);
    setPayProofName(undefined);
    setPayProofMime(undefined);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setPayProofBase64(undefined);
      setPayProofName(undefined);
      setPayProofMime(undefined);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('La preuve de paiement ne doit pas dépasser 5 Mo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPayProofBase64(reader.result);
        setPayProofName(file.name);
        setPayProofMime(file.type);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmManualPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalRow) return;
    setSubmittingPayment(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const isoPaid = new Date(payDateTime).toISOString();
      const updated = await affiliationService.confirmAdminWithdrawalPayment({
        withdrawalId: payModalRow.id,
        amountPaidFcfa: Math.round(Number(payAmount)),
        payoutMethodUsed: payMethod,
        beneficiaryNumberUsed: payNumber.trim(),
        paidAt: isoPaid,
        transactionRef: payTxRef.trim() || undefined,
        proofBase64: payProofBase64,
        proofFileName: payProofName,
        proofMimeType: payProofMime,
        adminComment: payComment.trim() || undefined,
        adminEmail,
      });
      setPayModalRow(null);
      await loadOverview();
      onUpdated?.();
      setSuccessMsg(
        `Paiement manuel confirmé pour ${updated.requestNumber} · Reçu ${updated.receiptNumber} généré.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de confirmer le paiement manuel.');
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleSaveWithdrawalSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const methods: AffiliatePayoutMethod[] = [];
      if (cfgTmoneyEnabled) methods.push('T-Money');
      if (cfgMoovEnabled) methods.push('Moov Money');
      await affiliationService.updateAdminConfig(adminEmail, {
        minWithdrawalAmountFcfa: Math.round(Number(cfgMinFcfa) || 2000),
        withdrawalsEnabled: cfgWithdrawalsEnabled,
        enabledWithdrawalMethods: methods,
        withdrawalTermsText: cfgTermsText.trim(),
        withdrawalInfoMessage: cfgInfoMsg.trim(),
      });
      await loadOverview();
      onUpdated?.();
      setSuccessMsg('Paramètres de retrait mis à jour et journalisés.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible d’enregistrer les paramètres de retrait.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleExportPaidCsv = () => {
    const sanitizeCsvCell = (raw: unknown): string => {
      const str = String(raw ?? '').replace(/\r?\n/g, ' ');
      const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${formulaSafe.replace(/"/g, '""')}"`;
    };
    const rows = (overview?.withdrawals || []).filter((w) => w.status === 'paid');
    const headers = [
      'Numero Demande',
      'Numero Recu',
      'Affilie',
      'Email',
      'Code Affilie',
      'Montant Demande FCFA',
      'Montant Paye FCFA',
      'Mode Paiement',
      'Numero Beneficiaire',
      'Reference Transaction',
      'Date Paiement',
      'Confirme Par',
    ];
    const body = rows.map((w) => [
      w.requestNumber,
      w.receiptNumber || '',
      w.affiliateName,
      w.affiliateEmail,
      w.referralCode,
      w.amountRequestedFcfa,
      w.amountPaidFcfa || 0,
      w.payoutMethodUsed || w.payoutMethod,
      w.beneficiaryNumberUsed || w.mobileMoneyNumber,
      w.transactionRef || '',
      w.paidAt || '',
      w.paidConfirmedBy || '',
    ]);
    const csv =
      '\uFEFF' + [headers, ...body].map((r) => r.map(sanitizeCsvCell).join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sandrino-paiements-affilies-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* EN-TÊTE */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h3 className="text-lg sm:text-xl font-black text-brand-navy tracking-tight">
            {mode === 'payoutHistory'
              ? 'Historique des paiements affiliés'
              : 'Gestion des retraits affiliés'}
          </h3>
          <p className="text-xs text-brand-navy/65 mt-0.5">
            {mode === 'payoutHistory'
              ? 'Archive immuable des paiements Mobile Money confirmés et reçus officiels générés.'
              : 'Contrôle des soldes disponibles, approbation, refus motivé et confirmation manuelle des paiements T-Money / Moov Money.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'withdrawals' && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowSettings((prev) => !prev)}
              className="rounded-xl text-xs font-bold"
            >
              <Settings size={13} className="mr-1.5" />
              Paramètres retraits
            </Button>
          )}
          {mode === 'payoutHistory' && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportPaidCsv}
              className="rounded-xl text-xs font-bold"
            >
              <Download size={13} className="mr-1.5" />
              Exporter CSV
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => loadOverview()}
            disabled={loading}
            className="rounded-xl text-xs font-bold"
          >
            <RefreshCw size={13} className={`mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </Button>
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

      {/* INDICATEURS GLOBAUX RETRAITS */}
      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800/80 block">
              En attente / traitement
            </span>
            <span className="text-xl font-black text-amber-800 tabular-nums mt-1 block">
              {overview.totals.pendingAndProcessingFcfa.toLocaleString('fr-FR')} FCFA
            </span>
            <span className="text-[11px] text-amber-800/70">
              {overview.counts.pending + overview.counts.processing} demande(s)
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-800/80 block">
              Approuvées (à payer)
            </span>
            <span className="text-xl font-black text-indigo-800 tabular-nums mt-1 block">
              {overview.totals.approvedUnpaidFcfa.toLocaleString('fr-FR')} FCFA
            </span>
            <span className="text-[11px] text-indigo-800/70">
              {overview.counts.approved} virement(s) en attente
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/60 block">
              Solde total réservé
            </span>
            <span className="text-xl font-black text-brand-navy tabular-nums mt-1 block">
              {overview.totals.reservedTotalFcfa.toLocaleString('fr-FR')} FCFA
            </span>
            <span className="text-[11px] text-brand-navy/60">
              Bloqué jusqu’au paiement ou libération
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800/80 block">
              Total déjà payé
            </span>
            <span className="text-xl font-black text-emerald-700 tabular-nums mt-1 block">
              {overview.totals.totalPaidFcfa.toLocaleString('fr-FR')} FCFA
            </span>
            <span className="text-[11px] text-emerald-800/75">
              {overview.counts.paid} paiement(s) confirmé(s)
            </span>
          </div>
        </div>
      )}

      {/* PANNEAU PARAMÈTRES ADMINISTRABLES DES RETRAITS */}
      {mode === 'withdrawals' && showSettings && (
        <form
          onSubmit={handleSaveWithdrawalSettings}
          className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <strong className="text-sm text-brand-navy">
              Paramètres administrables des retraits affiliés
            </strong>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="text-xs font-bold text-brand-navy/60 hover:text-brand-navy"
            >
              Masquer
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-brand-navy mb-1">
                Seuil minimum de retrait (FCFA)
              </label>
              <input
                type="number"
                min={500}
                step={500}
                value={cfgMinFcfa}
                onChange={(e) => setCfgMinFcfa(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-bold text-brand-navy tabular-nums"
              />
            </div>

            <div className="flex items-center">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-brand-navy">
                <input
                  type="checkbox"
                  checked={cfgWithdrawalsEnabled}
                  onChange={(e) => setCfgWithdrawalsEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-brand-green"
                />
                Autoriser les demandes de retrait
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="block font-bold text-brand-navy">
                Modes de paiement activés :
              </span>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgTmoneyEnabled}
                    onChange={(e) => setCfgTmoneyEnabled(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>T-Money</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgMoovEnabled}
                    onChange={(e) => setCfgMoovEnabled(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>Moov Money</span>
                </label>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-brand-navy mb-1">
                Conditions de retrait affichées aux affiliés
              </label>
              <textarea
                rows={2}
                value={cfgTermsText}
                onChange={(e) => setCfgTermsText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-brand-navy"
              />
            </div>
            <div>
              <label className="block font-bold text-brand-navy mb-1">
                Message d&apos;information destiné aux affiliés
              </label>
              <textarea
                rows={2}
                value={cfgInfoMsg}
                onChange={(e) => setCfgInfoMsg(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-brand-navy"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={savingSettings}
              className="rounded-xl text-xs font-bold"
            >
              {savingSettings && <Loader2 size={13} className="mr-1.5 animate-spin" />}
              Enregistrer ces paramètres
            </Button>
          </div>
        </form>
      )}

      {/* BARRE DE RECHERCHE & FILTRES */}
      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="relative flex-1">
            <Search
              size={14}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/45"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  loadOverview({ search: searchQuery });
                }
              }}
              placeholder="Rechercher par n° demande, reçu, affilié, code, téléphone ou réf. transaction..."
              className="w-full pl-9 pr-24 py-2 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:border-brand-green"
            />
            <button
              type="button"
              onClick={() => loadOverview({ search: searchQuery })}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-brand-navy text-white text-[10px] font-bold"
            >
              Filtrer
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'Toutes périodes' },
                { id: 'today', label: "Aujourd'hui" },
                { id: '7d', label: '7 jours' },
                { id: '30d', label: '30 jours' },
                { id: 'custom', label: 'Dates perso' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriodFilter(p.id)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                  periodFilter === p.id
                    ? 'bg-brand-navy text-white border-brand-navy'
                    : 'bg-white text-brand-navy/75 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {periodFilter === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => loadOverview({ period: 'custom', startDate: dateFrom, endDate: dateTo })}
              className="rounded-xl text-xs"
            >
              Appliquer
            </Button>
          </div>
        )}

        {mode === 'withdrawals' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Toutes (${overview?.counts.total ?? 0})` },
                { id: 'pending', label: `En attente (${overview?.counts.pending ?? 0})` },
                { id: 'processing', label: `En traitement (${overview?.counts.processing ?? 0})` },
                { id: 'approved', label: `Approuvées (${overview?.counts.approved ?? 0})` },
                { id: 'paid', label: `Payées (${overview?.counts.paid ?? 0})` },
                { id: 'rejected', label: `Refusées (${overview?.counts.rejected ?? 0})` },
                { id: 'cancelled', label: `Annulées (${overview?.counts.cancelled ?? 0})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-brand-navy text-white border-brand-navy'
                    : 'bg-white text-brand-navy/75 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* LISTE + DÉTAIL */}
      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-brand-navy/60">
          <Loader2 size={16} className="animate-spin text-brand-green" />
          Chargement des demandes de retrait...
        </div>
      ) : (overview?.withdrawals || []).length === 0 ? (
        <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-brand-navy/65">
          {mode === 'payoutHistory'
            ? 'Aucun paiement de retrait affilié n’a encore été confirmé.'
            : 'Aucune demande de retrait ne correspond à vos critères.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className={`${selectedRow ? 'xl:col-span-7' : 'xl:col-span-12'} space-y-3`}>
            {(overview?.withdrawals || []).map((row) => {
              const badge = getWithdrawalStatusBadge(row.status);
              const isSelected = selectedRow?.id === row.id;
              return (
                <div
                  key={row.id}
                  className={`p-4 rounded-2xl border space-y-2.5 transition-all ${
                    isSelected
                      ? 'bg-slate-50 border-brand-navy shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-sm text-brand-navy font-mono">
                        {row.requestNumber}
                      </strong>
                      <span className="px-2 py-0.5 rounded-lg bg-brand-navy text-white text-[10px] font-bold">
                        {row.referralCode || row.affiliateCodeId}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-lg border text-[10px] font-bold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-brand-navy tabular-nums">
                        {row.amountRequestedFcfa.toLocaleString('fr-FR')} FCFA
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelectedId(isSelected ? null : row.id);
                          setDecisionAction(null);
                          setDecisionReason('');
                          setAdminNoteInput(row.adminComment || '');
                        }}
                        className="rounded-xl text-[11px]"
                      >
                        <Eye size={12} className="mr-1" />
                        Inspecter
                      </Button>
                    </div>
                  </div>

                  <div className="text-xs text-brand-navy/75 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>
                      <strong>Affilié :</strong> {row.affiliateName} ({row.affiliateEmail})
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Smartphone size={11} />
                      {row.payoutMethodUsed || row.payoutMethod} ·{' '}
                      <strong className="tabular-nums">
                        {row.beneficiaryNumberUsed || row.mobileMoneyNumber}
                      </strong>{' '}
                      ({row.accountHolderName})
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-brand-navy/60 pt-1 border-t border-slate-100">
                    <span>
                      Demandée le {new Date(row.requestedAt).toLocaleString('fr-FR')}
                    </span>
                    <span>
                      Solde dispo restant affilié :{' '}
                      <strong className="text-brand-navy tabular-nums">
                        {row.affiliateWalletSummary.netWithdrawableFcfa.toLocaleString('fr-FR')} FCFA
                      </strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {selectedRow && (
            <div className="xl:col-span-5">
              <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4 sticky top-4">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/55">
                      Dossier retrait · Contrôle admin
                    </span>
                    <h4 className="text-base font-black text-brand-navy font-mono">
                      {selectedRow.requestNumber}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="text-xs font-bold text-brand-navy/60 hover:text-brand-navy"
                  >
                    Fermer
                  </button>
                </div>

                {/* PROFIL COMPLET AFFILIÉ & SOLDES */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="font-bold text-brand-navy flex items-center gap-1.5">
                    <UserCheck size={14} className="text-brand-green" />
                    {selectedRow.affiliateName} ({selectedRow.referralCode})
                  </div>
                  <div className="text-[11px] text-brand-navy/75">
                    E-mail : {selectedRow.affiliateEmail} · Tél : {selectedRow.affiliatePhone || '—'}
                  </div>
                  <div className="text-[11px] text-brand-navy/75">
                    Localisation : {selectedRow.affiliateCity || '—'}, {selectedRow.affiliateCountry || '—'} · Statut affilié :{' '}
                    <strong>{selectedRow.affiliateStatus}</strong>
                  </div>
                  <div className="text-[11px] text-brand-navy/75">
                    Dossier Mobile Money : {selectedRow.dossierPayoutMethod} ·{' '}
                    {selectedRow.dossierMobileMoneyNumber}
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 text-[11px] tabular-nums">
                    <div>
                      Générées : <strong>{selectedRow.affiliateWalletSummary.totalGeneratedFcfa.toLocaleString('fr-FR')} FCFA</strong>
                    </div>
                    <div>
                      Dispo net : <strong className="text-emerald-700">{selectedRow.affiliateWalletSummary.netWithdrawableFcfa.toLocaleString('fr-FR')} FCFA</strong>
                    </div>
                    <div>
                      Réservé : <strong className="text-amber-800">{selectedRow.affiliateWalletSummary.reservedWithdrawingFcfa.toLocaleString('fr-FR')} FCFA</strong>
                    </div>
                    <div>
                      Déjà payé : <strong>{selectedRow.affiliateWalletSummary.paidFcfa.toLocaleString('fr-FR')} FCFA</strong>
                    </div>
                  </div>
                </div>

                {/* COORDONNÉES DU VERSEMENT DEMANDÉ */}
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-brand-navy/60">Montant demandé :</span>
                    <strong className="text-brand-navy tabular-nums">
                      {selectedRow.amountRequestedFcfa.toLocaleString('fr-FR')} FCFA
                    </strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-brand-navy/60">Mode demandé :</span>
                    <strong className="text-brand-navy">{selectedRow.payoutMethod}</strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-brand-navy/60">Numéro bénéficiaire :</span>
                    <strong className="text-brand-navy tabular-nums">
                      {selectedRow.mobileMoneyNumber}
                    </strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-brand-navy/60">Titulaire déclaré :</span>
                    <strong className="text-brand-navy">{selectedRow.accountHolderName}</strong>
                  </div>
                  {selectedRow.comment && (
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px]">
                      <strong>Commentaire affilié :</strong> {selectedRow.comment}
                    </div>
                  )}
                </div>

                {/* ACTIONS ADMIN SELON STATUT */}
                {selectedRow.status !== 'paid' &&
                  selectedRow.status !== 'rejected' &&
                  selectedRow.status !== 'cancelled' && (
                    <div className="space-y-3 pt-2 border-t border-slate-200">
                      <input
                        type="text"
                        value={adminNoteInput}
                        onChange={(e) => setAdminNoteInput(e.target.value)}
                        placeholder="Note interne / commentaire administratif (facultatif)..."
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                      />

                      <div className="flex flex-wrap gap-2">
                        {selectedRow.status === 'pending' && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={submittingId === selectedRow.id}
                            onClick={() => handleReviewAction(selectedRow, 'processing')}
                            className="rounded-xl text-[11px] font-bold"
                          >
                            <Clock size={12} className="mr-1" />
                            En cours de traitement
                          </Button>
                        )}

                        {(selectedRow.status === 'pending' ||
                          selectedRow.status === 'processing') && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={submittingId === selectedRow.id}
                            onClick={() => handleReviewAction(selectedRow, 'approve')}
                            className="rounded-xl text-[11px] font-bold border-indigo-300 text-indigo-800 hover:bg-indigo-50"
                          >
                            <CheckCircle2 size={12} className="mr-1" />
                            Approuver (sans payer)
                          </Button>
                        )}

                        {(selectedRow.status === 'approved' ||
                          selectedRow.status === 'processing') && (
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => openPayModal(selectedRow)}
                            className="rounded-xl text-[11px] font-bold"
                          >
                            <Wallet size={12} className="mr-1" />
                            Confirmer le paiement effectué
                          </Button>
                        )}

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setDecisionAction('reject');
                            setDecisionReason('');
                          }}
                          className="rounded-xl text-[11px] font-bold border-red-200 text-red-700 hover:bg-red-50"
                        >
                          <XCircle size={12} className="mr-1" />
                          Refuser
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setDecisionAction('cancel');
                            setDecisionReason('');
                          }}
                          className="rounded-xl text-[11px] font-bold"
                        >
                          Annuler
                        </Button>
                      </div>

                      {decisionAction && (
                        <div className="p-3 rounded-xl bg-red-50/70 border border-red-200 space-y-2 text-xs">
                          <label className="block font-bold text-red-900">
                            {decisionAction === 'reject'
                              ? 'Motif obligatoire du refus :'
                              : 'Motif obligatoire de l’annulation :'}
                          </label>
                          <textarea
                            rows={2}
                            value={decisionReason}
                            onChange={(e) => setDecisionReason(e.target.value)}
                            placeholder="Expliquez clairement la raison (min 3 caractères)..."
                            className="w-full px-3 py-2 rounded-xl bg-white border border-red-200 text-xs"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setDecisionAction(null)}
                              className="px-2.5 py-1 text-[11px] font-bold text-brand-navy/65"
                            >
                              Fermer
                            </button>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={submittingId === selectedRow.id}
                              onClick={() => handleReviewAction(selectedRow, decisionAction)}
                              className="rounded-xl text-[11px] font-bold bg-red-600 hover:bg-red-700"
                            >
                              {submittingId === selectedRow.id && (
                                <Loader2 size={12} className="mr-1 animate-spin" />
                              )}
                              Confirmer ({decisionAction === 'reject' ? 'Refuser' : 'Annuler'})
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                {/* RÉSUMÉ SI PAYÉ */}
                {selectedRow.status === 'paid' && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs">
                    <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                      <CheckCircle2 size={14} />
                      Paiement manuel confirmé ({selectedRow.receiptNumber})
                    </div>
                    <div className="text-[11px] text-emerald-900/85 space-y-0.5 tabular-nums">
                      <div>
                        Payé : <strong>{(selectedRow.amountPaidFcfa || 0).toLocaleString('fr-FR')} FCFA</strong> via{' '}
                        {selectedRow.payoutMethodUsed} ({selectedRow.beneficiaryNumberUsed})
                      </div>
                      <div>
                        Date : {selectedRow.paidAt ? new Date(selectedRow.paidAt).toLocaleString('fr-FR') : '—'}
                      </div>
                      {selectedRow.transactionRef && (
                        <div>Réf. transaction : {selectedRow.transactionRef}</div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          try {
                            const r = await affiliationService.getWithdrawalReceiptJson({
                              withdrawalId: selectedRow.id,
                              adminEmail,
                            });
                            setReceiptData(r);
                          } catch (err: any) {
                            setErrorMsg(err?.message || 'Erreur de lecture du reçu.');
                          }
                        }}
                        className="rounded-xl text-[11px] bg-white"
                      >
                        <Receipt size={12} className="mr-1" />
                        Voir le reçu
                      </Button>
                      <a
                        href={affiliationService.getWithdrawalReceiptPdfUrl({
                          withdrawalId: selectedRow.id,
                          adminEmail,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-brand-navy text-white text-[11px] font-bold"
                      >
                        <Download size={12} />
                        Reçu PDF
                      </a>
                      {selectedRow.hasPaymentProof && (
                        <a
                          href={affiliationService.getWithdrawalProofUrl({
                            withdrawalId: selectedRow.id,
                            adminEmail,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-emerald-300 bg-white text-emerald-900 text-[11px] font-bold"
                        >
                          <FileText size={12} />
                          Preuve
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {/* JOURNAL HISTORIQUE DU DOSSIER */}
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <span className="text-[11px] font-black uppercase tracking-wider text-brand-navy/60 block">
                    Traçabilité immuable ({(selectedRow.events || []).length})
                  </span>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {(selectedRow.events || []).map((ev) => (
                      <div
                        key={ev.id}
                        className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] space-y-0.5"
                      >
                        <div className="flex justify-between gap-2">
                          <strong className="text-brand-navy">{ev.action}</strong>
                          <span className="text-brand-navy/55 tabular-nums">
                            {new Date(ev.createdAt).toLocaleString('fr-FR')}
                          </span>
                        </div>
                        {ev.note && <div className="text-brand-navy/75">{ev.note}</div>}
                        {ev.reason && <div className="text-red-700">Motif : {ev.reason}</div>}
                        <div className="text-[10px] text-brand-navy/50">
                          Par : {ev.actorEmail || ev.actorRole}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* JOURNAL D'AUDIT DES RETRAITS (24H) */}
      {overview && (() => {
        const cutoff = Date.now() - 24 * 60 * 60 * 1000;
        const recentAudit = overview.auditLog.filter((ev) => {
          const ts = Date.parse(ev.createdAt);
          return Number.isFinite(ts) && ts >= cutoff;
        });
        if (recentAudit.length === 0) return null;
        return (
        <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy/75 flex items-center gap-1.5">
              <History size={14} className="text-brand-green" />
              Journal d&apos;audit des retraits ({recentAudit.length})
            </h4>
            <span className="text-[11px] text-brand-navy/55 inline-flex items-center gap-1">
              <ShieldCheck size={12} className="text-brand-green" />
              Dernières 24 heures (effacé après 24 h)
            </span>
          </div>
          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
            {recentAudit.slice(0, 40).map((ev) => (
              <div
                key={ev.id}
                className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-[11px] flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <strong className="font-mono text-brand-navy mr-2">{ev.requestNumber}</strong>
                  <span className="font-bold text-brand-navy/85">{ev.action}</span>
                  {ev.note ? <span className="text-brand-navy/65"> · {ev.note}</span> : null}
                  {ev.reason ? <span className="text-red-700"> · Motif : {ev.reason}</span> : null}
                </div>
                <span className="text-[10px] text-brand-navy/55 tabular-nums">
                  {ev.actorEmail || ev.actorRole} · {new Date(ev.createdAt).toLocaleString('fr-FR')}
                </span>
              </div>
            ))}
          </div>
        </div>
        );
      })()}

      {/* MODALE CONFIRMATION MANUELLE DU PAIEMENT MOBILE MONEY */}
      {payModalRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-green block">
                  Virement Mobile Money manuel
                </span>
                <h4 className="text-base font-black text-brand-navy">
                  Confirmer le paiement · {payModalRow.requestNumber}
                </h4>
                <p className="text-[11px] text-brand-navy/65 mt-0.5">
                  Affilié : {payModalRow.affiliateName} ({payModalRow.accountHolderName})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayModalRow(null)}
                className="text-xs font-bold text-brand-navy/60 hover:text-brand-navy"
              >
                Fermer
              </button>
            </div>

            <form onSubmit={handleConfirmManualPayment} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-brand-navy mb-1">
                    Montant réellement payé (FCFA) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={payModalRow.amountRequestedFcfa}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold text-brand-navy tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-bold text-brand-navy mb-1">
                    Mode de paiement utilisé <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as AffiliatePayoutMethod)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold text-brand-navy"
                  >
                    <option value="T-Money">T-Money</option>
                    <option value="Moov Money">Moov Money</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-brand-navy mb-1">
                    Numéro bénéficiaire <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={payNumber}
                    onChange={(e) => setPayNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-brand-navy tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-bold text-brand-navy mb-1">
                    Date et heure du paiement <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={payDateTime}
                    onChange={(e) => setPayDateTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-brand-navy"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-brand-navy mb-1">
                  Référence de transaction (facultative)
                </label>
                <input
                  type="text"
                  value={payTxRef}
                  onChange={(e) => setPayTxRef(e.target.value)}
                  placeholder="Ex. TM-2026-998811"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-brand-navy"
                />
              </div>

              <div>
                <label className="block font-bold text-brand-navy mb-1">
                  Preuve de paiement facultative (capture PNG/JPG/PDF, max 5 Mo)
                </label>
                <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-dashed border-slate-300 cursor-pointer hover:bg-slate-100">
                  <span className="inline-flex items-center gap-1.5 text-brand-navy/75 truncate">
                    <Upload size={13} />
                    {payProofName || 'Joindre une capture ou un PDF de transaction...'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,application/pdf"
                    onChange={handleProofFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="block font-bold text-brand-navy mb-1">
                  Commentaire administratif (facultatif)
                </label>
                <textarea
                  rows={2}
                  value={payComment}
                  onChange={(e) => setPayComment(e.target.value)}
                  placeholder="Observation éventuelle..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-brand-navy"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={submittingPayment}
                  onClick={() => setPayModalRow(null)}
                  className="rounded-xl text-xs"
                >
                  Annuler
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={submittingPayment}
                  className="rounded-xl text-xs font-bold"
                >
                  {submittingPayment && <Loader2 size={13} className="mr-1.5 animate-spin" />}
                  Confirmer le paiement effectué
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODALE REÇU ADMIN */}
      {receiptData && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Reçu officiel SANDRINO AFFILIATION
                </span>
                <h4 className="text-base font-black text-brand-navy">
                  {receiptData.receiptNumber}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setReceiptData(null)}
                className="text-xs font-bold text-brand-navy/60 hover:text-brand-navy"
              >
                Fermer
              </button>
            </div>
            <div className="space-y-1.5 text-xs">
              {[
                { label: 'Demande', val: receiptData.requestNumber },
                { label: 'Affilié', val: `${receiptData.affiliateName} (${receiptData.affiliateEmail})` },
                { label: 'Titulaire', val: receiptData.accountHolderName },
                { label: 'Mode & Numéro', val: `${receiptData.payoutMethodUsed} · ${receiptData.beneficiaryNumberUsed}` },
                { label: 'Montant payé', val: `${receiptData.amountPaidFcfa.toLocaleString('fr-FR')} FCFA` },
                { label: 'Date paiement', val: new Date(receiptData.paidAt).toLocaleString('fr-FR') },
                { label: 'Réf. transaction', val: receiptData.transactionRef || 'Non renseignée' },
              ].map((r) => (
                <div key={r.label} className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-brand-navy/60">{r.label}</span>
                  <strong className="text-brand-navy tabular-nums">{r.val}</strong>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReceiptData(null)}
                className="rounded-xl text-xs"
              >
                Fermer
              </Button>
              <a
                href={affiliationService.getWithdrawalReceiptPdfUrl({
                  withdrawalId: receiptData.withdrawalId,
                  adminEmail,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-navy text-white text-xs font-bold"
              >
                <Download size={14} />
                Télécharger PDF
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
