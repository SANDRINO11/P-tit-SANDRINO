import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Clock,
  Coins,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  History,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  AiRequestHistoryEntry,
  DocActivityEvent,
  DocFileExportRecord,
  DocsPaymentRequest,
  ExportedPdfRecord,
  GeneratedDocument,
  MemberCreditSummary,
  MemberNotification,
} from '../../types/sandrino';
import { docPdfService } from '../../lib/docPdfService';
import { docsAiService } from '../../lib/docsAiService';
import { subscriptionService } from '../../lib/subscriptionService';

interface MemberPersonalHistoryProps {
  userId: string;
  generatedDocs: GeneratedDocument[];
  pdfExports: ExportedPdfRecord[];
  extraExports?: DocFileExportRecord[];
  aiHistory?: AiRequestHistoryEntry[];
  docActivities: DocActivityEvent[];
  docsPayments: DocsPaymentRequest[];
  creditSummary: MemberCreditSummary | null;
  notifications: MemberNotification[];
}

type HistoryCategory =
  | 'all'
  | 'generated_docs'
  | 'ai_requests'
  | 'pdf_downloads'
  | 'payments'
  | 'subscriptions'
  | 'credits'
  | 'notifications';

interface HistoryItem {
  id: string;
  category: Exclude<HistoryCategory, 'all'>;
  categoryLabel: string;
  title: string;
  description: string;
  timestamp: string;
  metaRight?: string;
  actionType?: 'download_pdf' | 'download_extra' | 'download_receipt' | 'open_doc';
  actionPayload?:
    | ExportedPdfRecord
    | DocFileExportRecord
    | DocsPaymentRequest
    | GeneratedDocument
    | { id: string };
}

const CATEGORY_TABS: Array<{ id: HistoryCategory; label: string }> = [
  { id: 'all', label: 'Tout' },
  { id: 'generated_docs', label: 'Documents générés' },
  { id: 'ai_requests', label: 'Assistant IA' },
  { id: 'pdf_downloads', label: 'Exports PDF / DOCX / TXT' },
  { id: 'payments', label: 'Paiements' },
  { id: 'subscriptions', label: 'Abonnements' },
  { id: 'credits', label: 'Crédits consommés' },
  { id: 'notifications', label: 'Notifications' },
];

export const MemberPersonalHistory: React.FC<MemberPersonalHistoryProps> = ({
  userId,
  generatedDocs,
  pdfExports,
  extraExports = [],
  aiHistory = [],
  docActivities,
  docsPayments,
  creditSummary,
  notifications,
}) => {
  const [category, setCategory] = useState<HistoryCategory>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const items = useMemo<HistoryItem[]>(() => {
    const rows: HistoryItem[] = [];
    const existingDocIds = new Set(generatedDocs.map((d) => d.id));

    // 1. Documents générés
    generatedDocs.forEach((doc) => {
      rows.push({
        id: `hist-gen-${doc.id}`,
        category: 'generated_docs',
        categoryLabel: 'Document généré',
        title: doc.title || doc.templateName,
        description: `${doc.categoryName} · Modèle : ${doc.templateName}`,
        timestamp: doc.createdAt,
        metaRight: '1 crédit utilisé',
        actionType: 'open_doc',
        actionPayload: doc,
      });
    });

    // 1b. Historique Assistant IA (PARTIE 13)
    aiHistory.forEach((ai) => {
      rows.push({
        id: `hist-ai-${ai.id}`,
        category: 'ai_requests',
        categoryLabel: ai.status === 'success' ? 'Assistant IA' : 'Assistant IA (Échec)',
        title: ai.actionLabel,
        description:
          ai.status === 'error'
            ? `${ai.promptSummary} · ${ai.errorMessage || 'Traitement interrompu'}`
            : `${ai.promptSummary}${ai.modelUsed ? ` · ${ai.modelUsed}` : ''}`,
        timestamp: ai.createdAt,
        metaRight:
          ai.creditsConsumed > 0
            ? `${ai.creditsConsumed} crédit${ai.creditsConsumed > 1 ? 's' : ''}`
            : '0 crédit',
        actionType:
          ai.generatedDocId && existingDocIds.has(ai.generatedDocId) ? 'open_doc' : undefined,
        actionPayload:
          ai.generatedDocId && existingDocIds.has(ai.generatedDocId)
            ? { id: ai.generatedDocId }
            : undefined,
      });
    });

    // 2. Téléchargements & exports PDF / DOCX / TXT
    pdfExports.forEach((exp) => {
      rows.push({
        id: `hist-pdf-${exp.id}`,
        category: 'pdf_downloads',
        categoryLabel: 'Export / Téléchargement PDF',
        title: exp.documentName,
        description: `Fichier ${exp.fileName} (${exp.pageFormat})`,
        timestamp: exp.exportedAt,
        actionType: 'download_pdf',
        actionPayload: exp,
      });
    });

    extraExports.forEach((ex) => {
      rows.push({
        id: `hist-extra-${ex.id}`,
        category: 'pdf_downloads',
        categoryLabel: `Export ${ex.format.toUpperCase()}`,
        title: ex.documentName,
        description: `Fichier ${ex.fileName}`,
        timestamp: ex.exportedAt,
        actionType: 'download_extra',
        actionPayload: ex,
      });
    });

    docActivities
      .filter(
        (a) =>
          a.action === 'download_pdf' ||
          a.action === 'download_docx' ||
          a.action === 'download_txt'
      )
      .forEach((act) => {
        rows.push({
          id: `hist-dl-${act.id}`,
          category: 'pdf_downloads',
          categoryLabel:
            act.action === 'download_docx'
              ? 'Téléchargement DOCX'
              : act.action === 'download_txt'
              ? 'Téléchargement TXT'
              : 'Téléchargement PDF',
          title: act.documentName,
          description: act.details || 'Téléchargement effectué',
          timestamp: act.createdAt,
        });
      });

    // 3. Paiements Mobile Money
    docsPayments.forEach((pay) => {
      const statusTxt =
        pay.status === 'validated'
          ? `Confirmé · Reçu ${pay.receiptNumber || pay.id}`
          : pay.status === 'rejected'
          ? `Refusé${pay.rejectionReason ? ` : ${pay.rejectionReason}` : ''}`
          : 'En attente de vérification admin';

      rows.push({
        id: `hist-pay-${pay.id}`,
        category: 'payments',
        categoryLabel: 'Paiement',
        title: `${pay.planName} (${pay.paymentMethod})`,
        description: `Réf. ${pay.transactionRef} · ${statusTxt}`,
        timestamp: pay.validatedAt || pay.submittedAt,
        metaRight: `${pay.amountPaid.toLocaleString('fr-FR')} FCFA`,
        actionType: pay.status === 'validated' ? 'download_receipt' : undefined,
        actionPayload: pay.status === 'validated' ? pay : undefined,
      });
    });

    // 4 & 5. Abonnements et crédits consommés
    (creditSummary?.transactions || []).forEach((tx) => {
      if (tx.type === 'consume_generation' || tx.type === 'admin_deduct' || tx.amount < 0) {
        rows.push({
          id: `hist-cred-${tx.id}`,
          category: 'credits',
          categoryLabel: 'Crédit consommé',
          title: tx.documentTitle || tx.reason,
          description: `${tx.reason} · Solde après opération : ${tx.balanceAfter}`,
          timestamp: tx.createdAt,
          metaRight: `${tx.amount} crédit`,
        });
      } else {
        rows.push({
          id: `hist-sub-${tx.id}`,
          category: 'subscriptions',
          categoryLabel: 'Abonnement & Crédits',
          title: tx.planName || 'Formule SANDRINO DOCS',
          description: `${tx.reason} · Nouveau solde : ${tx.balanceAfter}`,
          timestamp: tx.createdAt,
          metaRight: tx.amount > 0 ? `+${tx.amount} crédit(s)` : undefined,
        });
      }
    });

    // 6. Notifications
    notifications.forEach((n) => {
      rows.push({
        id: `hist-notif-${n.id}`,
        category: 'notifications',
        categoryLabel: 'Notification',
        title: n.title,
        description: n.message,
        timestamp: n.createdAt,
        metaRight: n.isRead ? 'Lue' : 'Non lue',
      });
    });

    return rows.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [generatedDocs, pdfExports, extraExports, aiHistory, docActivities, docsPayments, creditSummary, notifications]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((it) => {
      if (category !== 'all' && it.category !== category) return false;
      if (dateFrom && it.timestamp.slice(0, 10) < dateFrom) return false;
      if (dateTo && it.timestamp.slice(0, 10) > dateTo) return false;
      if (q) {
        const hay = `${it.title} ${it.description} ${it.categoryLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, category, dateFrom, dateTo, searchQuery]);

  const applyQuickDays = (days: number | null) => {
    if (days === null) {
      setDateFrom('');
      setDateTo('');
      return;
    }
    const now = new Date();
    const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    setDateFrom(from.toISOString().slice(0, 10));
    setDateTo(now.toISOString().slice(0, 10));
  };

  const handleAction = async (item: HistoryItem) => {
    setActionError(null);
    setBusyId(item.id);
    try {
      if (item.actionType === 'download_pdf' && item.actionPayload) {
        await docPdfService.redownloadPdf(item.actionPayload as ExportedPdfRecord, userId);
      } else if (item.actionType === 'download_extra' && item.actionPayload) {
        await docsAiService.redownloadExtraFile(item.actionPayload as DocFileExportRecord, userId);
      } else if (item.actionType === 'download_receipt' && item.actionPayload) {
        const pay = item.actionPayload as DocsPaymentRequest;
        await subscriptionService.downloadPaymentReceiptPdf(
          pay.id,
          { userId },
          pay.receiptNumber
        );
      }
    } catch (err: any) {
      setActionError(err?.message || 'Action impossible.');
    } finally {
      setBusyId(null);
    }
  };

  const renderIcon = (cat: Exclude<HistoryCategory, 'all'>) => {
    switch (cat) {
      case 'generated_docs':
        return <FileText size={16} className="text-brand-navy shrink-0" />;
      case 'ai_requests':
        return <Sparkles size={16} className="text-brand-green shrink-0" />;
      case 'pdf_downloads':
        return <FileDown size={16} className="text-brand-green shrink-0" />;
      case 'payments':
        return <CreditCard size={16} className="text-emerald-700 shrink-0" />;
      case 'subscriptions':
        return <Crown size={16} className="text-amber-600 shrink-0" />;
      case 'credits':
        return <Coins size={16} className="text-brand-navy shrink-0" />;
      case 'notifications':
        return <Bell size={16} className="text-indigo-600 shrink-0" />;
    }
  };

  return (
    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-brand-grey">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-green inline-flex items-center gap-1.5 mb-1">
            <History size={14} />
            Journal complet du compte membre
          </span>
          <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
            Mon Historique ({filteredItems.length})
          </h2>
          <p className="text-xs text-brand-navy/60 mt-1">
            Documents générés, exports PDF, paiements, abonnements, crédits et notifications filtrables par date et catégorie.
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => applyQuickDays(7)}
            className="px-2.5 py-1.5 rounded-xl bg-brand-grey/60 text-[11px] font-bold text-brand-navy hover:bg-brand-grey"
          >
            7 jours
          </button>
          <button
            type="button"
            onClick={() => applyQuickDays(30)}
            className="px-2.5 py-1.5 rounded-xl bg-brand-grey/60 text-[11px] font-bold text-brand-navy hover:bg-brand-grey"
          >
            30 jours
          </button>
          <button
            type="button"
            onClick={() => applyQuickDays(null)}
            className="px-2.5 py-1.5 rounded-xl bg-brand-grey/60 text-[11px] font-bold text-brand-navy hover:bg-brand-grey"
          >
            Tout
          </button>
        </div>
      </div>

      {/* Category & Date Filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCategory(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                category === t.id
                  ? 'bg-brand-navy text-white'
                  : 'bg-brand-grey/60 text-brand-navy/75 hover:bg-brand-grey'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-navy/40" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher dans mon historique..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-brand-grey/50 border border-brand-grey text-xs text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
            />
          </div>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Filtrer depuis la date"
            className="px-3 py-2 rounded-xl bg-brand-grey/50 border border-brand-grey text-xs text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Filtrer jusqu'à la date"
            className="px-3 py-2 rounded-xl bg-brand-grey/50 border border-brand-grey text-xs text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
          />
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs">
          {actionError}
        </div>
      )}

      {/* Timeline List */}
      {filteredItems.length === 0 ? (
        <div className="py-12 px-4 rounded-2xl bg-brand-grey/35 border border-dashed border-brand-grey text-center space-y-2">
          <Clock size={28} className="text-brand-navy/25 mx-auto" />
          <p className="text-xs font-bold text-brand-navy/70">
            Aucun événement enregistré pour cette période ou cette catégorie.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((it) => (
            <div
              key={it.id}
              className="p-4 rounded-2xl bg-brand-grey/30 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5">{renderIcon(it.category)}</div>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-brand-green">
                      {it.categoryLabel}
                    </span>
                    <span className="text-[10px] text-brand-navy/45 font-mono tabular-nums">
                      {new Date(it.timestamp).toLocaleString('fr-FR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-brand-navy truncate">
                    {it.title}
                  </div>
                  <p className="text-brand-navy/70 leading-relaxed">{it.description}</p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                {it.metaRight && (
                  <span className="font-black text-brand-navy tabular-nums">
                    {it.metaRight}
                  </span>
                )}
                {it.actionType === 'download_pdf' && (
                  <button
                    type="button"
                    disabled={busyId === it.id}
                    onClick={() => handleAction(it)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-navy text-white text-[11px] font-bold hover:bg-brand-navy/90 disabled:opacity-50"
                  >
                    <Download size={12} />
                    Télécharger PDF
                  </button>
                )}
                {it.actionType === 'download_extra' && it.actionPayload && (
                  <button
                    type="button"
                    disabled={busyId === it.id}
                    onClick={() => handleAction(it)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-navy text-white text-[11px] font-bold hover:bg-brand-navy/90 disabled:opacity-50"
                  >
                    <Download size={12} />
                    Télécharger {(it.actionPayload as DocFileExportRecord).format.toUpperCase()}
                  </button>
                )}
                {it.actionType === 'download_receipt' && (
                  <button
                    type="button"
                    disabled={busyId === it.id}
                    onClick={() => handleAction(it)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-green text-white text-[11px] font-bold hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Download size={12} />
                    Reçu PDF
                  </button>
                )}
                {it.actionType === 'open_doc' && it.actionPayload && (
                  <Link
                    to={`/docs/document/${encodeURIComponent((it.actionPayload as { id: string }).id)}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-brand-grey bg-white text-brand-navy text-[11px] font-bold hover:border-brand-green"
                  >
                    <ExternalLink size={12} />
                    Ouvrir
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
