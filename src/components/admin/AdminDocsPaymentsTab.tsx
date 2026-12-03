import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Coins,
  CreditCard,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  Settings,
  X,
  XCircle,
} from 'lucide-react';
import { AdminDocsPaymentsOverview, DocsPaymentRequest } from '../../types/sandrino';
import { subscriptionService } from '../../lib/subscriptionService';
import { Button } from '../ui/Button';

interface AdminDocsPaymentsTabProps {
  adminEmail: string;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
  onDataChanged?: () => void;
  onOpenPaymentSettings: () => void;
  onOpenSubscriptions: () => void;
}

export const AdminDocsPaymentsTab = ({
  adminEmail,
  onNotifySuccess,
  onNotifyError,
  onDataChanged,
  onOpenPaymentSettings,
  onOpenSubscriptions,
}: AdminDocsPaymentsTabProps) => {
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<AdminDocsPaymentsOverview | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'validated' | 'rejected'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Modale justificatif
  const [receiptTarget, setReceiptTarget] = useState<DocsPaymentRequest | null>(null);

  // Modale refus avec commentaire obligatoire
  const [rejectTarget, setRejectTarget] = useState<DocsPaymentRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const loadPayments = async () => {
    setLoading(true);
    try {
      const data = await subscriptionService.getAdminDocsPayments(adminEmail);
      setOverview(data);
    } catch (err: any) {
      onNotifyError(err?.message || 'Impossible de charger les paiements SANDRINO DOCS.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPayments();
  }, [adminEmail]);

  const filteredItems = useMemo(() => {
    const items = overview?.items || [];
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesStatus = statusFilter === 'all' ? true : item.status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.orderNumber.toLowerCase().includes(q) ||
        (item.payerName || '').toLowerCase().includes(q) ||
        (item.userName || '').toLowerCase().includes(q) ||
        (item.userEmail || '').toLowerCase().includes(q) ||
        item.senderPhone.toLowerCase().includes(q) ||
        item.transactionRef.toLowerCase().includes(q) ||
        item.planName.toLowerCase().includes(q) ||
        item.paymentMethod.toLowerCase().includes(q)
      );
    });
  }, [overview, statusFilter, searchQuery]);

  const handleValidate = async (payment: DocsPaymentRequest) => {
    if (processingId) return;
    setProcessingId(payment.id);
    try {
      const result = await subscriptionService.validateAdminDocsPayment(payment.id, adminEmail);
      if (result.alreadyValidated) {
        onNotifySuccess(
          `Paiement ${payment.id} déjà validé précédemment (aucun double crédit attribué).`
        );
      } else {
        onNotifySuccess(
          `Paiement ${payment.id} validé : ${payment.planName} activée (+${payment.creditsToGrant} crédits attribués à ${payment.payerName || payment.userName || payment.userEmail || 'ce membre'}).`
        );
      }
      await loadPayments();
      onDataChanged?.();
    } catch (err: any) {
      onNotifyError(err?.message || 'Erreur lors de la validation du paiement.');
    } finally {
      setProcessingId(null);
    }
  };

  const openRejectModal = (payment: DocsPaymentRequest) => {
    setRejectTarget(payment);
    setRejectReason('');
    setRejectError(null);
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const reason = rejectReason.trim();
    if (reason.length < 3) {
      setRejectError('Un commentaire explicatif obligatoire (au moins 3 caractères) est requis pour refuser un paiement.');
      return;
    }

    setProcessingId(rejectTarget.id);
    setRejectError(null);
    try {
      await subscriptionService.rejectAdminDocsPayment(rejectTarget.id, adminEmail, reason);
      onNotifySuccess(`Paiement ${rejectTarget.id} refusé. Le membre a été notifié.`);
      setRejectTarget(null);
      setRejectReason('');
      await loadPayments();
      onDataChanged?.();
    } catch (err: any) {
      setRejectError(err?.message || 'Impossible de refuser ce paiement.');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* EN-TÊTE + ACTIONS RAPIDES */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-brand-grey">
          <div>
            <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-brand-green mb-1">
              <CreditCard size={14} />
              Mobile Money · Flooz Togo &amp; Mixx by Yas Togo
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight">
              Gestion des paiements DOCS
            </h2>
            <p className="text-xs text-brand-navy/65 mt-1">
              Vérifiez les références Mobile Money et les justificatifs avant de valider ou refuser une souscription. Chaque validation active automatiquement la formule et crédite le compte membre une seule fois.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenPaymentSettings}
              className="rounded-xl text-xs font-bold"
            >
              <Settings size={14} className="mr-1.5" />
              Configuration Mobile Money
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenSubscriptions}
              className="rounded-xl text-xs font-bold"
            >
              <Coins size={14} className="mr-1.5" />
              Formules &amp; Tarifs
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={loadPayments}
              className="rounded-xl text-xs font-bold"
            >
              <RefreshCw size={14} className="mr-1.5" />
              Actualiser
            </Button>
          </div>
        </div>

        {/* COMPTEURS */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 block mb-1">
              En attente
            </span>
            <div className="text-2xl font-black text-amber-900 tabular-nums">
              {overview?.pendingCount ?? 0}
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block mb-1">
              Validés
            </span>
            <div className="text-2xl font-black text-emerald-900 tabular-nums">
              {overview?.validatedCount ?? 0}
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200">
            <span className="text-[10px] font-bold uppercase tracking-wider text-red-800 block mb-1">
              Refusés
            </span>
            <div className="text-2xl font-black text-red-900 tabular-nums">
              {overview?.rejectedCount ?? 0}
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-brand-navy text-white">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 block mb-1">
              Revenu confirmé DOCS
            </span>
            <div className="text-xl sm:text-2xl font-black text-brand-green tabular-nums">
              {(overview?.confirmedRevenue ?? 0).toLocaleString('fr-FR')} FCFA
            </div>
          </div>
        </div>

        {/* BARRE DE RECHERCHE ET FILTRES */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-grow max-w-md">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/40" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher par ID, membre, téléphone, référence..."
              className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-brand-grey/70 border border-brand-grey text-xs text-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-green"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Toutes (${overview?.items.length ?? 0})` },
                { id: 'pending', label: `En attente (${overview?.pendingCount ?? 0})` },
                { id: 'validated', label: `Validées (${overview?.validatedCount ?? 0})` },
                { id: 'rejected', label: `Refusées (${overview?.rejectedCount ?? 0})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                  statusFilter === tab.id
                    ? 'bg-brand-navy text-white'
                    : 'bg-brand-grey text-brand-navy/75 hover:text-brand-navy'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* LISTE DES TRANSACTIONS */}
      {loading ? (
        <div className="bg-white p-14 rounded-3xl border border-brand-grey text-center">
          <Loader2 className="animate-spin text-brand-green mx-auto mb-3" size={28} />
          <p className="text-xs font-bold text-brand-navy/60">
            Chargement des transactions Mobile Money SANDRINO DOCS...
          </p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white p-12 rounded-3xl border border-brand-grey text-center space-y-2">
          <CreditCard size={34} className="text-brand-navy/25 mx-auto" />
          <p className="text-sm font-bold text-brand-navy">
            Aucune transaction correspondante pour le moment.
          </p>
          <p className="text-xs text-brand-navy/60">
            Les demandes soumises par les membres via Flooz Togo ou Mixx by Yas Togo apparaîtront ici dès leur envoi.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredItems.map((item) => {
            const isBusy = processingId === item.id;
            const amountMismatch = item.amountPaid !== item.amountExpected;
            return (
              <div
                key={item.id}
                className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4 text-xs"
              >
                {/* Ligne supérieure : ID, Statut, Montants, Actions */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-brand-grey">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-xs font-black text-brand-navy">
                      {item.id}
                    </span>
                    <span className="font-mono text-[11px] text-brand-navy/55">
                      ({item.orderNumber})
                    </span>
                    {item.status === 'validated' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                        <CheckCircle2 size={12} />
                        Validé
                      </span>
                    ) : item.status === 'rejected' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-100 text-red-800 text-[11px] font-bold">
                        <XCircle size={12} />
                        Refusé
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 text-[11px] font-bold">
                        <Clock size={12} />
                        En attente
                      </span>
                    )}
                    {amountMismatch && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-[10px] font-bold">
                        <AlertCircle size={11} />
                        Écart montant ({item.amountPaid.toLocaleString('fr-FR')} / {item.amountExpected.toLocaleString('fr-FR')} FCFA)
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.hasReceipt && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setReceiptTarget(item)}
                        className="rounded-xl text-xs font-bold"
                      >
                        <Eye size={14} className="mr-1.5" />
                        Voir justificatif
                      </Button>
                    )}

                    {item.status === 'pending' && (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={Boolean(processingId)}
                          onClick={() => handleValidate(item)}
                          className="rounded-xl text-xs font-bold"
                        >
                          {isBusy ? (
                            <Loader2 size={14} className="animate-spin mr-1.5" />
                          ) : (
                            <CheckCircle2 size={14} className="mr-1.5" />
                          )}
                          Accepter et activer
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={Boolean(processingId)}
                          onClick={() => openRejectModal(item)}
                          className="rounded-xl text-xs font-bold border-red-200 text-red-700 hover:bg-red-50"
                        >
                          <XCircle size={14} className="mr-1.5" />
                          Refuser
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {/* Grille 10 champs complets de traçabilité */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-[11px]">
                  <div>
                    <span className="text-brand-navy/50 font-semibold block">Membre &amp; Payeur</span>
                    <div className="font-bold text-brand-navy">
                      {item.userName || item.payerName}
                    </div>
                    {item.userEmail && (
                      <div className="text-brand-navy/65 truncate">{item.userEmail}</div>
                    )}
                    <div className="text-brand-navy/70">
                      Payeur : <strong>{item.payerName}</strong> · <span className="font-mono">{item.senderPhone}</span>
                    </div>
                  </div>

                  <div>
                    <span className="text-brand-navy/50 font-semibold block">Formule choisie</span>
                    <div className="font-bold text-brand-navy">{item.planName}</div>
                    <div className="text-brand-green font-bold">
                      +{item.creditsToGrant} créations
                      {item.validityDays ? ` · ${item.validityDays} j` : ''}
                    </div>
                  </div>

                  <div>
                    <span className="text-brand-navy/50 font-semibold block">Montant</span>
                    <div className="text-sm font-black text-brand-navy tabular-nums">
                      {item.amountPaid.toLocaleString('fr-FR')} FCFA
                    </div>
                    <div className="text-brand-navy/60 tabular-nums">
                      Tarif formule : {item.amountExpected.toLocaleString('fr-FR')} FCFA
                    </div>
                  </div>

                  <div>
                    <span className="text-brand-navy/50 font-semibold block">Moyen &amp; Référence</span>
                    <div className="font-bold text-brand-navy">{item.paymentMethod}</div>
                    <div className="font-mono text-brand-navy/85">
                      Réf : {item.transactionRef}
                    </div>
                    <div className="text-brand-navy/55">
                      Payé le : {item.paymentDate ? new Date(item.paymentDate).toLocaleDateString('fr-FR') : '—'}
                    </div>
                  </div>

                  <div>
                    <span className="text-brand-navy/50 font-semibold block">Dates &amp; Administrateur</span>
                    <div>
                      Soumis : {new Date(item.submittedAt).toLocaleString('fr-FR')}
                    </div>
                    <div>
                      {item.validatedAt
                        ? `Traité : ${new Date(item.validatedAt).toLocaleString('fr-FR')}`
                        : 'Validation : En attente'}
                    </div>
                    <div className="truncate">
                      Admin : <strong>{item.validatedBy || '—'}</strong>
                    </div>
                  </div>
                </div>

                {item.status === 'rejected' && item.rejectionReason && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs">
                    <strong>Commentaire de refus :</strong> {item.rejectionReason}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* MODALE : APERÇU SÉCURISÉ DU JUSTIFICATIF */}
      {receiptTarget && (
        <div className="fixed inset-0 z-50 bg-brand-navy/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-brand-grey space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-brand-navy uppercase">
                  Justificatif Mobile Money · {receiptTarget.id}
                </h3>
                <p className="text-xs text-brand-navy/65 mt-0.5">
                  {receiptTarget.payerName} ({receiptTarget.senderPhone}) · {receiptTarget.paymentMethod} · Réf.{' '}
                  <span className="font-mono">{receiptTarget.transactionRef}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptTarget(null)}
                className="p-2 rounded-xl text-brand-navy/50 hover:bg-brand-grey"
              >
                <X size={18} />
              </button>
            </div>

            <div className="rounded-2xl bg-brand-grey/40 border border-brand-grey p-3 max-h-[65vh] overflow-auto flex items-center justify-center">
              {receiptTarget.receiptMimeType?.includes('pdf') ? (
                <iframe
                  title={`Justificatif ${receiptTarget.id}`}
                  src={subscriptionService.getDocsReceiptUrl(receiptTarget.id, {
                    adminEmail,
                  })}
                  className="w-full h-[55vh] rounded-xl border-0"
                />
              ) : (
                <img
                  src={subscriptionService.getDocsReceiptUrl(receiptTarget.id, {
                    adminEmail,
                  })}
                  alt={`Capture ${receiptTarget.transactionRef}`}
                  className="max-h-[58vh] w-auto rounded-xl object-contain"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {receiptTarget.status === 'pending' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={Boolean(processingId)}
                    onClick={async () => {
                      const target = receiptTarget;
                      setReceiptTarget(null);
                      await handleValidate(target);
                    }}
                    className="rounded-xl text-xs font-bold"
                  >
                    <CheckCircle2 size={14} className="mr-1.5" />
                    Accepter et activer
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={Boolean(processingId)}
                    onClick={() => {
                      const target = receiptTarget;
                      setReceiptTarget(null);
                      openRejectModal(target);
                    }}
                    className="rounded-xl text-xs font-bold border-red-200 text-red-700 hover:bg-red-50"
                  >
                    <XCircle size={14} className="mr-1.5" />
                    Refuser
                  </Button>
                </div>
              ) : (
                <span className="text-xs text-brand-navy/60">
                  Statut : <strong>{receiptTarget.status === 'validated' ? 'Validé' : 'Refusé'}</strong>
                </span>
              )}
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setReceiptTarget(null)}
                className="rounded-xl text-xs"
              >
                Fermer
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODALE : REFUS AVEC COMMENTAIRE OBLIGATOIRE */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-brand-navy/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmReject}
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-brand-grey space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-brand-navy uppercase">
                  Refuser le paiement {rejectTarget.id}
                </h3>
                <p className="text-xs text-brand-navy/65 mt-0.5">
                  {rejectTarget.planName} · {rejectTarget.amountPaid.toLocaleString('fr-FR')} FCFA · Réf.{' '}
                  <span className="font-mono">{rejectTarget.transactionRef}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="p-2 rounded-xl text-brand-navy/50 hover:bg-brand-grey"
              >
                <X size={18} />
              </button>
            </div>

            {rejectError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{rejectError}</span>
              </div>
            )}

            <div>
              <label className="text-xs font-bold text-brand-navy block mb-1.5">
                Commentaire explicatif obligatoire (visible par le membre) *
              </label>
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Ex: Référence introuvable dans l'historique Flooz Togo ou montant reçu inférieur au tarif de la formule."
                className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-xs text-brand-navy focus:outline-none focus:ring-2 focus:ring-red-400"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRejectTarget(null)}
                className="rounded-xl text-xs"
              >
                Annuler
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={processingId === rejectTarget.id}
                className="rounded-xl text-xs bg-red-700 hover:bg-red-800 text-white"
              >
                {processingId === rejectTarget.id ? (
                  <Loader2 size={14} className="animate-spin mr-1.5" />
                ) : (
                  <XCircle size={14} className="mr-1.5" />
                )}
                Confirmer le refus
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
