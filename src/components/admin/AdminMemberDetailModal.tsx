import React, { useEffect, useState } from 'react';
import { adminService } from '../../lib/adminService';
import { subscriptionService } from '../../lib/subscriptionService';
import { AdminMemberActivityDetail } from '../../types/sandrino';
import { Button } from '../ui/Button';
import {
  X,
  Loader2,
  AlertCircle,
  Download,
  UserCheck,
  Crown,
  FileText,
  CreditCard,
  Coins,
  MessageCircleQuestion,
} from 'lucide-react';

interface AdminMemberDetailModalProps {
  userId: string;
  adminEmail: string;
  onClose: () => void;
}

export const AdminMemberDetailModal: React.FC<AdminMemberDetailModalProps> = ({
  userId,
  adminEmail,
  onClose,
}) => {
  const [detail, setDetail] = useState<AdminMemberActivityDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await adminService.getAdminMemberActivity(userId, adminEmail);
        if (active) setDetail(res);
      } catch (err: any) {
        if (active) {
          setError(err?.message || 'Impossible de charger la fiche 360° de ce membre.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [userId, adminEmail]);

  const handleDownloadReceipt = async (paymentId: string, receiptNumber?: string) => {
    setDownloadingId(paymentId);
    setError(null);
    try {
      await subscriptionService.downloadPaymentReceiptPdf(
        paymentId,
        { adminEmail },
        receiptNumber
      );
    } catch (err: any) {
      setError(err?.message || 'Impossible de télécharger le reçu PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-brand-navy/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-brand-grey space-y-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-brand-grey">
          <div>
            <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight flex items-center gap-2">
              <UserCheck size={20} className="text-brand-green shrink-0" />
              Suivi membre 360°
            </h2>
            <p className="text-xs text-brand-navy/60 mt-1 font-mono tabular-nums">
              Identifiant membre : {userId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fiche membre"
            className="p-2 rounded-xl text-brand-navy/60 hover:bg-brand-grey hover:text-brand-navy transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {loading && (
          <div className="py-16 flex items-center justify-center gap-2 text-xs text-brand-navy/60">
            <Loader2 size={18} className="animate-spin text-brand-green" />
            Chargement complet du dossier membre...
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2.5">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!loading && detail && (
          <div className="space-y-6 text-xs">
            {/* Identité & dates d'activité */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-5 border-b border-brand-grey">
              <div className="space-y-1.5">
                <div className="text-base font-extrabold text-brand-navy">
                  {detail.member.fullName}
                </div>
                <div className="text-brand-navy/75">
                  {detail.member.email}
                  {detail.member.phone ? ` · ${detail.member.phone}` : ''}
                </div>
                <div className="text-[11px] text-brand-navy/60">
                  Rôle : <strong>{detail.member.role === 'admin' ? 'Administrateur' : 'Membre'}</strong>
                  {' · '}
                  Compte : <strong>{detail.member.status === 'active' ? 'Actif' : 'Suspendu'}</strong>
                </div>
              </div>
              <div className="space-y-1.5 md:text-right font-mono tabular-nums text-[11px] text-brand-navy/75">
                <div>
                  Inscrit le :{' '}
                  <strong>{new Date(detail.member.registeredAt).toLocaleString('fr-FR')}</strong>
                </div>
                <div>
                  Dernier accès :{' '}
                  <strong>{new Date(detail.member.lastAccessAt).toLocaleString('fr-FR')}</strong>
                </div>
                <div>
                  Docs générés : <strong>{detail.generatedDocsCount}</strong> · Brouillons :{' '}
                  <strong>{detail.draftsCount}</strong> · Exports PDF :{' '}
                  <strong>{detail.pdfExportsCount}</strong>
                </div>
              </div>
            </div>

            {/* Abonnement & crédits */}
            <div className="p-5 rounded-2xl bg-slate-50 border border-brand-grey space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black text-brand-navy uppercase tracking-wide flex items-center gap-2">
                  <Crown size={15} className="text-brand-green" />
                  Abonnement actuel : {detail.creditSummary.account.planName}
                </span>
                <span className="font-bold text-brand-navy tabular-nums">
                  {detail.currentPlanPrice.toLocaleString('fr-FR')} FCFA · Statut :{' '}
                  <span
                    className={
                      detail.creditSummary.effectiveStatus === 'active'
                        ? 'text-emerald-700'
                        : 'text-red-700'
                    }
                  >
                    {detail.creditSummary.effectiveStatus === 'active'
                      ? 'Actif'
                      : detail.creditSummary.effectiveStatus === 'expired'
                      ? 'Expiré'
                      : 'Suspendu'}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 tabular-nums">
                <div>
                  <span className="text-[11px] text-brand-navy/55 block">Crédits initiaux</span>
                  <strong className="text-sm text-brand-navy">
                    {detail.creditSummary.account.creditsTotal}
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] text-brand-navy/55 block">Crédits utilisés</span>
                  <strong className="text-sm text-brand-navy">
                    {detail.creditSummary.account.creditsUsed}
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] text-brand-navy/55 block">Crédits restants</span>
                  <strong className="text-sm text-brand-green">
                    {detail.creditSummary.account.creditsAvailable}
                  </strong>
                </div>
                <div>
                  <span className="text-[11px] text-brand-navy/55 block">Expiration</span>
                  <strong className="text-sm text-brand-navy">
                    {detail.creditSummary.account.expiresAt
                      ? new Date(detail.creditSummary.account.expiresAt).toLocaleDateString('fr-FR')
                      : 'Sans limite'}
                    {detail.daysUntilExpiry !== null ? ` (J-${Math.max(0, detail.daysUntilExpiry)})` : ''}
                  </strong>
                </div>
              </div>
            </div>

            {/* Paiements & Reçus PDF validés */}
            <div className="space-y-3">
              <h3 className="font-black text-brand-navy uppercase tracking-wide flex items-center gap-2">
                <CreditCard size={15} className="text-brand-green" />
                Paiements SANDRINO DOCS ({detail.payments.length})
              </h3>
              {detail.payments.length === 0 ? (
                <p className="text-brand-navy/50">Aucun paiement soumis par ce membre.</p>
              ) : (
                <div className="divide-y divide-brand-grey border border-brand-grey rounded-2xl overflow-hidden">
                  {detail.payments.map((pay) => (
                    <div
                      key={pay.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                    >
                      <div className="space-y-0.5">
                        <div className="font-bold text-brand-navy tabular-nums">
                          {pay.planName} · {pay.amountPaid.toLocaleString('fr-FR')} FCFA
                        </div>
                        <div className="text-[11px] text-brand-navy/60 font-mono tabular-nums">
                          {pay.orderNumber} · {pay.paymentMethod} · Réf. {pay.transactionRef} ·{' '}
                          {new Date(pay.submittedAt).toLocaleString('fr-FR')}
                        </div>
                        <div className="text-[11px]">
                          Statut :{' '}
                          <strong
                            className={
                              pay.status === 'validated'
                                ? 'text-emerald-700'
                                : pay.status === 'rejected'
                                ? 'text-red-700'
                                : 'text-amber-700'
                            }
                          >
                            {pay.status === 'validated'
                              ? `Validé${pay.receiptNumber ? ` (${pay.receiptNumber})` : ''}`
                              : pay.status === 'rejected'
                              ? `Refusé${pay.rejectionReason ? ` — ${pay.rejectionReason}` : ''}`
                              : 'En attente de validation'}
                          </strong>
                        </div>
                      </div>

                      {pay.status === 'validated' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={downloadingId === pay.id}
                          onClick={() => handleDownloadReceipt(pay.id, pay.receiptNumber)}
                          className="rounded-xl text-xs whitespace-nowrap shrink-0"
                        >
                          {downloadingId === pay.id ? (
                            <Loader2 size={13} className="animate-spin mr-1.5" />
                          ) : (
                            <Download size={13} className="mr-1.5 text-brand-green" />
                          )}
                          Reçu PDF
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Documents récents */}
            <div className="space-y-3">
              <h3 className="font-black text-brand-navy uppercase tracking-wide flex items-center gap-2">
                <FileText size={15} className="text-brand-green" />
                Documents récents ({detail.recentDocuments.length})
              </h3>
              {detail.recentDocuments.length === 0 ? (
                <p className="text-brand-navy/50">Aucun document généré pour le moment.</p>
              ) : (
                <div className="divide-y divide-brand-grey border border-brand-grey rounded-2xl overflow-hidden">
                  {detail.recentDocuments.map((doc) => (
                    <div
                      key={doc.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white"
                    >
                      <div>
                        <div className="font-bold text-brand-navy">{doc.title}</div>
                        <div className="text-[11px] text-brand-navy/55">
                          {doc.templateName} · {doc.categoryName}
                        </div>
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-brand-navy/50 shrink-0">
                        {new Date(doc.updatedAt || doc.createdAt).toLocaleString('fr-FR')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Mouvements de crédits & Historique abonnements */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h3 className="font-black text-brand-navy uppercase tracking-wide flex items-center gap-2">
                  <Coins size={15} className="text-brand-green" />
                  Mouvements de crédits ({detail.creditTransactions.length})
                </h3>
                {detail.creditTransactions.length === 0 ? (
                  <p className="text-brand-navy/50">Aucun mouvement enregistré.</p>
                ) : (
                  <div className="divide-y divide-brand-grey border border-brand-grey rounded-2xl overflow-hidden max-h-56 overflow-y-auto">
                    {detail.creditTransactions.map((tx) => (
                      <div key={tx.id} className="p-3 bg-white flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-brand-navy truncate">{tx.reason}</div>
                          <div className="text-[10px] font-mono tabular-nums text-brand-navy/50">
                            {new Date(tx.createdAt).toLocaleString('fr-FR')}
                          </div>
                        </div>
                        <div
                          className={`font-mono font-bold tabular-nums shrink-0 ${
                            tx.amount >= 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} (solde : {tx.balanceAfter})
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h3 className="font-black text-brand-navy uppercase tracking-wide flex items-center gap-2">
                  <MessageCircleQuestion size={15} className="text-brand-green" />
                  Tickets d&apos;assistance ({detail.supportTickets.length})
                </h3>
                {detail.supportTickets.length === 0 ? (
                  <p className="text-brand-navy/50">Aucun ticket d&apos;assistance ouvert.</p>
                ) : (
                  <div className="divide-y divide-brand-grey border border-brand-grey rounded-2xl overflow-hidden max-h-56 overflow-y-auto">
                    {detail.supportTickets.map((tk) => (
                      <div key={tk.id} className="p-3 bg-white flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-brand-navy truncate">
                            {tk.ticketNumber} · {tk.subject}
                          </div>
                          <div className="text-[10px] text-brand-navy/55">
                            {tk.category} · {new Date(tk.createdAt).toLocaleString('fr-FR')}
                          </div>
                        </div>
                        <span className="text-[11px] font-bold text-brand-navy shrink-0">
                          {tk.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-brand-grey">
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onClose}
            className="rounded-xl text-xs font-bold whitespace-nowrap"
          >
            Fermer
          </Button>
        </div>
      </div>
    </div>
  );
};
