import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Loader2,
  Megaphone,
  MousePointerClick,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { affiliationService } from '../../lib/affiliationService';
import {
  AdminAffiliateLinksOverview,
  AdminAffiliateOverview,
  AdminAffiliatePart4Overview,
  AdminAffiliateReportType,
  AdminAffiliateReportsPayload,
  AffiliateAdminAuditCategory,
  AffiliateAdminAuditEntry,
  AffiliateAnnouncementRecord,
  AffiliateDossier,
  AffiliateLinkRecord,
  AffiliateProgramConfig,
  AffiliateStatsPeriodPreset,
} from '../../types/sandrino';

/* ============================================================================
 * 1. VUE D'ENSEMBLE, ANNONCES & RAPPORTS EXPORTABLES
 * ========================================================================== */

interface AdminProgramOverviewPanelProps {
  adminEmail: string;
  adminId?: string;
  overview: AdminAffiliateOverview;
  linksOverview: AdminAffiliateLinksOverview | null;
  part4Overview: AdminAffiliatePart4Overview | null;
  configDraft: AffiliateProgramConfig | null;
  onNavigateSection: (
    section:
      | 'overview'
      | 'affiliates'
      | 'registrations'
      | 'eligibleProducts'
      | 'links'
      | 'clicksTracking'
      | 'attributedSales'
      | 'commissionValidation'
      | 'withdrawals'
      | 'payoutHistory'
      | 'programStats'
      | 'commissionConfig'
      | 'activityLog'
  ) => void;
  onConfigUpdated: (nextConfig: AffiliateProgramConfig) => void;
  onFeedback: (type: 'success' | 'error', msg: string) => void;
}

const REPORT_TYPES: Array<{ id: AdminAffiliateReportType; label: string }> = [
  { id: 'summary', label: 'Synthèse globale' },
  { id: 'affiliates', label: 'Affiliés' },
  { id: 'registrations', label: 'Inscriptions & dossiers' },
  { id: 'clicks', label: 'Suivi des clics' },
  { id: 'sales', label: 'Ventes attribuées' },
  { id: 'commissions', label: 'Commissions' },
  { id: 'withdrawals', label: 'Demandes de retrait' },
  { id: 'payouts', label: 'Paiements effectués' },
];

export const AdminProgramOverviewPanel: React.FC<AdminProgramOverviewPanelProps> = ({
  adminEmail,
  adminId,
  overview,
  linksOverview,
  part4Overview,
  configDraft,
  onNavigateSection,
  onConfigUpdated,
  onFeedback,
}) => {
  const [announcements, setAnnouncements] = useState<AffiliateAnnouncementRecord[]>([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(false);
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementMessage, setAnnouncementMessage] = useState('');
  const [announcementPriority, setAnnouncementPriority] = useState<'info' | 'important'>('info');
  const [publishingAnnouncement, setPublishingAnnouncement] = useState(false);

  const [reportPeriod, setReportPeriod] = useState<AffiliateStatsPeriodPreset>('30d');
  const [reportStartDate, setReportStartDate] = useState('');
  const [reportEndDate, setReportEndDate] = useState('');
  const [reportStatus, setReportStatus] = useState('all');
  const [reportAffiliateId, setReportAffiliateId] = useState('');
  const [reportType, setReportType] = useState<AdminAffiliateReportType>('summary');
  const [reportPreview, setReportPreview] = useState<AdminAffiliateReportsPayload | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [togglingProgramFlag, setTogglingProgramFlag] = useState<'program' | 'registrations' | null>(
    null
  );

  const loadAnnouncements = async () => {
    setLoadingAnnouncements(true);
    try {
      const list = await affiliationService.getAdminAnnouncements(adminEmail);
      setAnnouncements(list);
    } catch (err: any) {
      onFeedback('error', err?.message || 'Impossible de charger les annonces affiliés.');
    } finally {
      setLoadingAnnouncements(false);
    }
  };

  const loadReportPreview = async (overrides?: {
    period?: AffiliateStatsPeriodPreset;
    status?: string;
    affiliateId?: string;
  }) => {
    const p = overrides?.period ?? reportPeriod;
    const st = overrides?.status ?? reportStatus;
    const aff = overrides?.affiliateId ?? reportAffiliateId;
    if (p === 'custom' && (!reportStartDate || !reportEndDate)) return;

    setLoadingReport(true);
    try {
      const data = await affiliationService.getAdminReports({
        adminEmail,
        period: p,
        startDate: p === 'custom' ? reportStartDate : undefined,
        endDate: p === 'custom' ? reportEndDate : undefined,
        status: st,
        affiliateId: aff || undefined,
      });
      setReportPreview(data);
    } catch (err: any) {
      onFeedback('error', err?.message || 'Impossible de charger les rapports.');
    } finally {
      setLoadingReport(false);
    }
  };

  useEffect(() => {
    loadAnnouncements();
    loadReportPreview();
  }, [adminEmail]);

  const handleToggleFlag = async (flag: 'program' | 'registrations') => {
    setTogglingProgramFlag(flag);
    try {
      const currentProgram = configDraft?.programEnabled ?? true;
      const currentReg = configDraft?.registrationsOpen ?? true;
      const patch =
        flag === 'program'
          ? { programEnabled: !currentProgram }
          : { registrationsOpen: !currentReg };
      const saved = await affiliationService.updateAdminConfig(adminEmail, patch);
      onConfigUpdated(saved);
      onFeedback(
        'success',
        flag === 'program'
          ? saved.programEnabled !== false
            ? 'Programme SANDRINO AFFILIATION réactivé.'
            : 'Programme SANDRINO AFFILIATION mis en pause temporaire.'
          : saved.registrationsOpen !== false
            ? 'Nouvelles inscriptions affiliés ouvertes.'
            : 'Nouvelles inscriptions affiliés fermées.'
      );
    } catch (err: any) {
      onFeedback('error', err?.message || 'Modification du statut programme impossible.');
    } finally {
      setTogglingProgramFlag(null);
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (announcementTitle.trim().length < 3 || announcementMessage.trim().length < 5) {
      onFeedback('error', 'Veuillez renseigner un titre et un message complet.');
      return;
    }
    setPublishingAnnouncement(true);
    try {
      const created = await affiliationService.publishAdminAnnouncement({
        adminEmail,
        adminId,
        title: announcementTitle.trim(),
        message: announcementMessage.trim(),
        priority: announcementPriority,
      });
      setAnnouncements((prev) => [created, ...prev]);
      setAnnouncementTitle('');
      setAnnouncementMessage('');
      setAnnouncementPriority('info');
      onFeedback(
        'success',
        `Annonce publiée et notifiée à ${created.recipientsCount} affilié(s) actif(s).`
      );
    } catch (err: any) {
      onFeedback('error', err?.message || "Impossible de publier l'annonce.");
    } finally {
      setPublishingAnnouncement(false);
    }
  };

  const programEnabled = configDraft?.programEnabled ?? true;
  const registrationsOpen = configDraft?.registrationsOpen ?? true;

  const csvUrl = affiliationService.getAdminReportExportUrl({
    adminEmail,
    format: 'csv',
    reportType,
    period: reportPeriod,
    startDate: reportPeriod === 'custom' ? reportStartDate : undefined,
    endDate: reportPeriod === 'custom' ? reportEndDate : undefined,
    status: reportStatus,
    affiliateId: reportAffiliateId || undefined,
  });

  const pdfUrl = affiliationService.getAdminReportExportUrl({
    adminEmail,
    format: 'pdf',
    reportType,
    period: reportPeriod,
    startDate: reportPeriod === 'custom' ? reportStartDate : undefined,
    endDate: reportPeriod === 'custom' ? reportEndDate : undefined,
    status: reportStatus,
    affiliateId: reportAffiliateId || undefined,
  });

  return (
    <div className="space-y-6">
      {/* ÉTAT GLOBAL DU PROGRAMME & CONTRÔLES RAPIDES */}
      <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${
                programEnabled
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              {programEnabled ? 'Programme actif' : 'Programme en pause'}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${
                registrationsOpen
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {registrationsOpen ? 'Inscriptions ouvertes' : 'Inscriptions fermées'}
            </span>
          </div>
          <p className="text-xs text-brand-navy/70">
            Contrôlez l&apos;ouverture du programme, supervisez les paiements et diffusez des annonces officielles aux affiliés.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={togglingProgramFlag === 'program'}
            onClick={() => handleToggleFlag('program')}
            className={`rounded-xl text-xs font-bold ${
              programEnabled
                ? 'border-amber-300 text-amber-800 hover:bg-amber-50'
                : 'border-emerald-300 text-emerald-800 hover:bg-emerald-50'
            }`}
          >
            {programEnabled ? (
              <>
                <PauseCircle size={14} className="mr-1.5" />
                Mettre en pause
              </>
            ) : (
              <>
                <PlayCircle size={14} className="mr-1.5" />
                Reprendre le programme
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={togglingProgramFlag === 'registrations'}
            onClick={() => handleToggleFlag('registrations')}
            className="rounded-xl text-xs font-bold"
          >
            {registrationsOpen ? 'Fermer les inscriptions' : 'Ouvrir les inscriptions'}
          </Button>
        </div>
      </div>

      {/* KPI GLOBAUX */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {[
          {
            label: 'Affiliés actifs / en attente',
            val: `${overview.counts.active} actifs · ${overview.counts.pending} en attente`,
            tone: 'text-brand-navy',
          },
          {
            label: 'Clics valides / Liens actifs',
            val: `${linksOverview?.stats.validClicks ?? 0} clics · ${
              linksOverview?.stats.activeLinks ?? 0
            } liens`,
            tone: 'text-brand-green',
          },
          {
            label: 'Ventes attribuées (payées)',
            val: `${part4Overview?.stats.totalAttributedSales ?? 0} (${
              part4Overview?.stats.paidAttributedSales ?? 0
            } payées)`,
            tone: 'text-emerald-700',
          },
          {
            label: 'Volume payé généré',
            val: `${(part4Overview?.stats.paidSalesVolumeFcfa ?? 0).toLocaleString(
              'fr-FR'
            )} FCFA`,
            tone: 'text-brand-navy',
          },
          {
            label: 'Commissions à valider',
            val: `${(
              part4Overview?.stats.awaitingValidationCommissionsFcfa ?? 0
            ).toLocaleString('fr-FR')} FCFA`,
            tone: 'text-amber-700',
          },
          {
            label: 'Validées / Disponibles / Payées',
            val: `${(
              (part4Overview?.stats.validatedCommissionsFcfa ?? 0) +
              (part4Overview?.stats.availableCommissionsFcfa ?? 0) +
              (part4Overview?.stats.paidCommissionsFcfa ?? 0)
            ).toLocaleString('fr-FR')} FCFA`,
            tone: 'text-emerald-700',
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block">
              {kpi.label}
            </span>
            <span className={`text-base sm:text-lg font-black block ${kpi.tone}`}>{kpi.val}</span>
          </div>
        ))}
      </div>

      {/* RACCOURCIS DE PILOTAGE */}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={() => onNavigateSection('registrations')}
          className="rounded-xl text-xs font-bold"
        >
          Inscriptions &amp; activations ({overview.counts.pending} en attente)
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onNavigateSection('eligibleProducts')}
          className="rounded-xl text-xs font-bold"
        >
          Catalogue ({part4Overview?.stats.eligibleOfferCount ?? 0}/
          {part4Overview?.stats.totalOfferCount ?? 0} éligibles)
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onNavigateSection('clicksTracking')}
          className="rounded-xl text-xs font-bold"
        >
          Suivi des clics ({linksOverview?.stats.suspiciousClicks ?? 0} suspects)
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onNavigateSection('commissionValidation')}
          className="rounded-xl text-xs font-bold"
        >
          Valider commissions ({part4Overview?.stats.awaitingValidationCount ?? 0})
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onNavigateSection('withdrawals')}
          className="rounded-xl text-xs font-bold"
        >
          Demandes de retrait
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onNavigateSection('activityLog')}
          className="rounded-xl text-xs font-bold"
        >
          Journal des activités
        </Button>
      </div>

      {/* EXPORTATION DES RAPPORTS CSV & PDF */}
      <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-black text-brand-navy flex items-center gap-2">
              <FileSpreadsheet size={16} className="text-brand-green" />
              Rapports et exportations du programme (CSV &amp; PDF)
            </h4>
            <p className="text-[11px] text-brand-navy/60">
              Filtrez les données par période, statut ou affilié puis téléchargez le rapport officiel en CSV ou PDF.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => loadReportPreview()}
            disabled={loadingReport}
            className="rounded-xl text-xs bg-white self-start"
          >
            <RefreshCw size={13} className={`mr-1.5 ${loadingReport ? 'animate-spin' : ''}`} />
            Actualiser l&apos;aperçu
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-bold text-brand-navy/70 mb-1">
              Type de rapport
            </label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as AdminAffiliateReportType)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-semibold text-brand-navy"
            >
              {REPORT_TYPES.map((rt) => (
                <option key={rt.id} value={rt.id}>
                  {rt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-brand-navy/70 mb-1">Période</label>
            <select
              value={reportPeriod}
              onChange={(e) => {
                const nextPeriod = e.target.value as AffiliateStatsPeriodPreset;
                setReportPeriod(nextPeriod);
                if (nextPeriod !== 'custom') loadReportPreview({ period: nextPeriod });
              }}
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-semibold text-brand-navy"
            >
              <option value="today">Aujourd&apos;hui</option>
              <option value="7d">7 derniers jours</option>
              <option value="30d">30 derniers jours</option>
              <option value="this_month">Mois en cours</option>
              <option value="last_month">Mois précédent</option>
              <option value="all">Tout l&apos;historique</option>
              <option value="custom">Période personnalisée</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-brand-navy/70 mb-1">
              Statut (optionnel)
            </label>
            <select
              value={reportStatus}
              onChange={(e) => {
                setReportStatus(e.target.value);
                loadReportPreview({ status: e.target.value });
              }}
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-semibold text-brand-navy"
            >
              <option value="all">Tous statuts</option>
              <option value="active">Actifs / Validées</option>
              <option value="pending">En attente</option>
              <option value="paid">Payées</option>
              <option value="suspicious">Suspects</option>
              <option value="cancelled">Annulées / Refusées</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-brand-navy/70 mb-1">
              Affilié (optionnel)
            </label>
            <select
              value={reportAffiliateId}
              onChange={(e) => {
                setReportAffiliateId(e.target.value);
                loadReportPreview({ affiliateId: e.target.value });
              }}
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-semibold text-brand-navy"
            >
              <option value="">Tous les affiliés</option>
              {overview.dossiers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} ({d.referralCode || d.status})
                </option>
              ))}
            </select>
          </div>
        </div>

        {reportPeriod === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5">
              <span className="font-bold text-brand-navy/70">Du :</span>
              <input
                type="date"
                value={reportStartDate}
                onChange={(e) => setReportStartDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="font-bold text-brand-navy/70">Au :</span>
              <input
                type="date"
                value={reportEndDate}
                onChange={(e) => setReportEndDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
              />
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => loadReportPreview({ period: 'custom' })}
              className="rounded-xl text-xs bg-white"
            >
              Appliquer
            </Button>
          </div>
        )}

        {reportPreview && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-white border border-slate-200">
              <span className="text-[10px] text-brand-navy/55 uppercase font-bold block">
                Clics (valides / total)
              </span>
              <strong className="text-brand-navy tabular-nums">
                {reportPreview.totals.validClicks} / {reportPreview.totals.totalClicks}
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-white border border-slate-200">
              <span className="text-[10px] text-brand-navy/55 uppercase font-bold block">
                Ventes payées / CA
              </span>
              <strong className="text-brand-navy tabular-nums">
                {reportPreview.totals.paidOrdersCount} ·{' '}
                {reportPreview.totals.attributedRevenueFcfa.toLocaleString('fr-FR')} FCFA
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-white border border-slate-200">
              <span className="text-[10px] text-brand-navy/55 uppercase font-bold block">
                Commissions validées
              </span>
              <strong className="text-emerald-700 tabular-nums">
                {reportPreview.totals.validatedCommissionsFcfa.toLocaleString('fr-FR')} FCFA
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-white border border-slate-200">
              <span className="text-[10px] text-brand-navy/55 uppercase font-bold block">
                Paiements versés
              </span>
              <strong className="text-brand-navy tabular-nums">
                {reportPreview.totals.payoutsCount} ·{' '}
                {reportPreview.totals.payoutsPaidFcfa.toLocaleString('fr-FR')} FCFA
              </strong>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <a
            href={csvUrl}
            download
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-navy text-white text-xs font-bold hover:opacity-95 transition-opacity"
          >
            <Download size={14} />
            Exporter en CSV ({REPORT_TYPES.find((r) => r.id === reportType)?.label})
          </a>
          <a
            href={pdfUrl}
            download
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-green text-white text-xs font-bold hover:opacity-95 transition-opacity"
          >
            <FileText size={14} />
            Exporter en PDF officiel
          </a>
        </div>
      </div>

      {/* DIFFUSION D'ANNONCES AUX AFFILIÉS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handlePublishAnnouncement}
          className="lg:col-span-6 p-5 rounded-2xl bg-white border border-slate-200 space-y-3.5 text-xs"
        >
          <div className="flex items-center gap-2">
            <Megaphone size={16} className="text-brand-green" />
            <h4 className="text-sm font-black text-brand-navy">
              Diffuser une annonce aux affiliés
            </h4>
          </div>
          <p className="text-[11px] text-brand-navy/60">
            L&apos;annonce apparaît immédiatement dans l&apos;espace affiliation des membres et déclenche une notification ciblée pour tous les affiliés actifs.
          </p>

          <div>
            <label className="block font-bold text-brand-navy mb-1">Titre de l&apos;annonce</label>
            <input
              type="text"
              value={announcementTitle}
              onChange={(e) => setAnnouncementTitle(e.target.value)}
              placeholder="Ex. : Nouveau produit éligible à 20% de commission !"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-brand-green"
            />
          </div>

          <div>
            <label className="block font-bold text-brand-navy mb-1">Priorité</label>
            <select
              value={announcementPriority}
              onChange={(e) => setAnnouncementPriority(e.target.value as 'info' | 'important')}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold text-brand-navy"
            >
              <option value="info">Information programme</option>
              <option value="important">Annonce importante</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-brand-navy mb-1">Message aux affiliés</label>
            <textarea
              rows={3}
              value={announcementMessage}
              onChange={(e) => setAnnouncementMessage(e.target.value)}
              placeholder="Rédigez votre communiqué, mise à jour de barème ou rappel..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-brand-green"
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={publishingAnnouncement}
              className="rounded-xl text-xs font-bold"
            >
              {publishingAnnouncement ? (
                <Loader2 size={13} className="mr-1.5 animate-spin" />
              ) : (
                <Send size={13} className="mr-1.5" />
              )}
              Publier l&apos;annonce
            </Button>
          </div>
        </form>

        <div className="lg:col-span-6 p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy/75 flex items-center gap-1.5">
              <BellRing size={14} className="text-brand-green" />
              Historique des annonces ({announcements.length})
            </h4>
            <button
              type="button"
              onClick={loadAnnouncements}
              className="text-[11px] font-bold text-brand-navy/65 hover:text-brand-navy"
            >
              Actualiser
            </button>
          </div>

          {loadingAnnouncements ? (
            <div className="py-6 flex items-center justify-center text-xs text-brand-navy/60">
              <Loader2 size={15} className="animate-spin mr-1.5 text-brand-green" />
              Chargement...
            </div>
          ) : announcements.length === 0 ? (
            <p className="text-xs text-brand-navy/55 py-4">
              Aucune annonce publiée pour le moment.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {announcements.map((ann) => (
                <div
                  key={ann.id}
                  className="p-3.5 rounded-xl bg-white border border-slate-200 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-brand-navy">{ann.title}</strong>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                        ann.priority === 'important'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-slate-100 text-brand-navy/75 border-slate-200'
                      }`}
                    >
                      {ann.priority === 'important' ? 'Important' : 'Info'}
                    </span>
                  </div>
                  <p className="text-[11px] text-brand-navy/75 leading-relaxed">{ann.message}</p>
                  <div className="text-[10px] text-brand-navy/50 flex items-center justify-between pt-1">
                    <span>{ann.recipientsCount} destinataire(s) notifié(s)</span>
                    <span>{new Date(ann.createdAt).toLocaleString('fr-FR')}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* TOP AFFILIÉS */}
      {part4Overview && part4Overview.topAffiliates.length > 0 && (
        <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy/70">
            Top affiliés (ventes &amp; commissions validées)
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {part4Overview.topAffiliates.slice(0, 6).map((aff) => (
              <div
                key={aff.affiliateId}
                className="p-3.5 rounded-xl bg-white border border-slate-200 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-brand-navy truncate">{aff.fullName}</strong>
                  <span className="px-2 py-0.5 rounded bg-brand-navy text-white text-[10px] font-bold">
                    {aff.referralCode}
                  </span>
                </div>
                <div className="text-[11px] text-brand-navy/65">
                  {aff.salesCount} vente(s) attribuée(s) · {aff.paidSalesCount} payée(s)
                </div>
                <div className="text-xs font-black text-emerald-700">
                  {aff.validatedCommissionFcfa.toLocaleString('fr-FR')} FCFA validés
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 2. INSCRIPTIONS & ACTIVATIONS (VALIDATION / REFUS MOTIVÉ)
 * ========================================================================== */

interface AdminRegistrationsPanelProps {
  dossiers: AffiliateDossier[];
  loading: boolean;
  submittingAction: boolean;
  programConfig: AffiliateProgramConfig | null;
  onApprove: (dossier: AffiliateDossier) => Promise<void>;
  onReject: (
    dossier: AffiliateDossier,
    reason: string,
    allowResubmission: boolean
  ) => Promise<void>;
  onInspectDossier: (dossierId: string) => void;
}

export const AdminRegistrationsPanel: React.FC<AdminRegistrationsPanelProps> = ({
  dossiers,
  loading,
  submittingAction,
  programConfig,
  onApprove,
  onReject,
  onInspectDossier,
}) => {
  const [filter, setFilter] = useState<'pending' | 'all' | 'active' | 'rejected'>('pending');
  const [search, setSearch] = useState('');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [allowResubmit, setAllowResubmit] = useState(true);

  const counts = useMemo(
    () => ({
      total: dossiers.length,
      pending: dossiers.filter((d) => d.status === 'pending').length,
      active: dossiers.filter((d) => d.status === 'active').length,
      rejected: dossiers.filter((d) => d.status === 'rejected').length,
    }),
    [dossiers]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dossiers.filter((d) => {
      if (filter !== 'all' && d.status !== filter) return false;
      if (!q) return true;
      return (
        d.fullName.toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q) ||
        d.phone.toLowerCase().includes(q) ||
        d.city.toLowerCase().includes(q) ||
        d.country.toLowerCase().includes(q) ||
        String(d.referralCode || '').toLowerCase().includes(q)
      );
    });
  }, [dossiers, filter, search]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'En attente de validation', val: counts.pending, tone: 'text-amber-700' },
          { label: 'Comptes activés', val: counts.active, tone: 'text-emerald-700' },
          { label: 'Candidatures refusées', val: counts.rejected, tone: 'text-red-700' },
          {
            label: 'Ouverture inscriptions',
            val: programConfig?.registrationsOpen === false ? 'Fermées' : 'Ouvertes',
            tone: programConfig?.registrationsOpen === false ? 'text-red-700' : 'text-brand-green',
          },
        ].map((card) => (
          <div key={card.label} className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block">
              {card.label}
            </span>
            <span className={`text-xl font-black mt-1 block ${card.tone}`}>{card.val}</span>
          </div>
        ))}
      </div>

      {programConfig?.acceptanceCriteriaText && (
        <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 text-xs text-blue-950 space-y-1">
          <strong className="flex items-center gap-1.5">
            <ClipboardCheck size={14} className="text-blue-700" />
            Critères d&apos;acceptation actifs
          </strong>
          <p className="text-[11px] text-blue-900/80 whitespace-pre-line">
            {programConfig.acceptanceCriteriaText}
          </p>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between bg-brand-grey/50 p-4 rounded-2xl border border-brand-grey">
        <div className="relative flex-1">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/45"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un candidat par nom, e-mail, ville ou code..."
            className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:border-brand-green"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'pending', label: `En attente (${counts.pending})` },
              { id: 'active', label: `Activées (${counts.active})` },
              { id: 'rejected', label: `Refusées (${counts.rejected})` },
              { id: 'all', label: `Toutes (${counts.total})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                filter === t.id
                  ? 'bg-brand-navy text-white border-brand-navy'
                  : 'bg-white text-brand-navy/75 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-10 flex items-center justify-center text-xs text-brand-navy/60">
          <Loader2 size={16} className="animate-spin mr-2 text-brand-green" />
          Chargement des candidatures...
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-brand-navy/60">
          Aucune demande d&apos;inscription dans cette catégorie.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((dossier) => (
            <div
              key={dossier.id}
              className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 space-y-3"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-sm text-brand-navy">{dossier.fullName}</strong>
                    <span
                      className={`px-2.5 py-0.5 rounded-lg border text-[10px] font-bold ${
                        dossier.status === 'pending'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : dossier.status === 'active'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : dossier.status === 'rejected'
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-slate-100 text-slate-700 border-slate-300'
                      }`}
                    >
                      {dossier.status === 'pending'
                        ? 'En attente'
                        : dossier.status === 'active'
                          ? 'Activé'
                          : dossier.status === 'rejected'
                            ? 'Refusée'
                            : 'Suspendu'}
                    </span>
                    {dossier.referralCode && (
                      <span className="px-2 py-0.5 rounded bg-brand-navy text-white text-[10px] font-bold">
                        {dossier.referralCode}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-brand-navy/65">
                    {dossier.email} · {dossier.phone} · {dossier.city}, {dossier.country}
                  </div>
                  <div className="text-[11px] text-brand-navy/70">
                    Paiement : <strong>{dossier.payoutMethod}</strong> ({dossier.mobileMoneyNumber})
                    {' · '}Demande du {new Date(dossier.appliedAt).toLocaleString('fr-FR')}
                  </div>
                  {dossier.rejectionReason && (
                    <div className="text-[11px] text-red-700">
                      Motif du refus : {dossier.rejectionReason}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {(dossier.status === 'pending' || dossier.status === 'rejected') && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={submittingAction}
                      onClick={() => onApprove(dossier)}
                      className="rounded-xl text-xs font-bold"
                    >
                      <CheckCircle2 size={13} className="mr-1" />
                      Valider et activer
                    </Button>
                  )}
                  {dossier.status === 'pending' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={submittingAction}
                      onClick={() => {
                        setRejectingId(rejectingId === dossier.id ? null : dossier.id);
                        setRejectReason('');
                        setAllowResubmit(true);
                      }}
                      className="rounded-xl text-xs font-bold border-red-200 text-red-700 hover:bg-red-50"
                    >
                      <XCircle size={13} className="mr-1" />
                      Refuser
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onInspectDossier(dossier.id)}
                    className="rounded-xl text-xs"
                  >
                    <Eye size={13} className="mr-1" />
                    Dossier complet
                  </Button>
                </div>
              </div>

              {rejectingId === dossier.id && (
                <div className="p-4 rounded-xl bg-red-50/60 border border-red-200 space-y-3 text-xs">
                  <label className="block font-bold text-red-900">
                    Motif obligatoire du refus (visible par le candidat)
                  </label>
                  <textarea
                    rows={2}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Indiquez la raison exacte du refus..."
                    className="w-full px-3 py-2 rounded-xl bg-white border border-red-200"
                  />
                  <label className="flex items-center gap-2 text-brand-navy cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowResubmit}
                      onChange={(e) => setAllowResubmit(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-brand-green"
                    />
                    <span>Autoriser une nouvelle candidature ultérieure</span>
                  </label>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setRejectingId(null)}
                      className="rounded-xl text-xs bg-white"
                    >
                      Annuler
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={submittingAction || rejectReason.trim().length < 3}
                      onClick={async () => {
                        await onReject(dossier, rejectReason.trim(), allowResubmit);
                        setRejectingId(null);
                      }}
                      className="rounded-xl text-xs font-bold"
                    >
                      Confirmer le refus
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 3. SUIVI DES CLICS & CONTRÔLE ANTI-FRAUDE
 * ========================================================================== */

interface AdminClicksTrackingPanelProps {
  linksOverview: AdminAffiliateLinksOverview | null;
  loading: boolean;
  onRefresh: () => void;
  onToggleLink: (link: AffiliateLinkRecord, nextActive: boolean) => void;
}

export const AdminClicksTrackingPanel: React.FC<AdminClicksTrackingPanelProps> = ({
  linksOverview,
  loading,
  onRefresh,
  onToggleLink,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'valid' | 'deduplicated' | 'suspicious'>(
    'all'
  );

  const clicks = linksOverview?.recentClicks || [];
  const filteredClicks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clicks.filter((clk) => {
      if (statusFilter === 'valid' && (!clk.isValidAttribution || clk.isSuspicious)) return false;
      if (statusFilter === 'suspicious' && !clk.isSuspicious) return false;
      if (statusFilter === 'deduplicated' && (clk.isValidAttribution || clk.isSuspicious)) {
        return false;
      }
      if (!q) return true;
      return (
        clk.referralCode.toLowerCase().includes(q) ||
        clk.affiliateCodeId.toLowerCase().includes(q) ||
        clk.targetName.toLowerCase().includes(q) ||
        clk.technicalHash.toLowerCase().includes(q) ||
        String(clk.suspiciousReason || '').toLowerCase().includes(q)
      );
    });
  }, [clicks, search, statusFilter]);

  const deduplicatedCount = useMemo(
    () => clicks.filter((c) => !c.isValidAttribution && !c.isSuspicious).length,
    [clicks]
  );

  const suspiciousLinks = useMemo(
    () => (linksOverview?.links || []).filter((l) => l.suspiciousFlag),
    [linksOverview]
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            label: 'Total clics suivis',
            val: linksOverview?.stats.totalClicks ?? clicks.length,
            tone: 'text-brand-navy',
          },
          {
            label: 'Clics valides',
            val: linksOverview?.stats.validClicks ?? 0,
            tone: 'text-emerald-700',
          },
          {
            label: 'Clics dédupliqués',
            val: deduplicatedCount,
            tone: 'text-slate-700',
          },
          {
            label: 'Clics suspects',
            val: linksOverview?.stats.suspiciousClicks ?? 0,
            tone: 'text-red-700',
          },
        ].map((st) => (
          <div key={st.label} className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block">
              {st.label}
            </span>
            <span className={`text-xl font-black mt-1 block tabular-nums ${st.tone}`}>
              {st.val}
            </span>
          </div>
        ))}
      </div>

      {suspiciousLinks.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2.5">
          <strong className="text-xs font-black text-amber-900 flex items-center gap-1.5">
            <ShieldAlert size={15} className="text-amber-700" />
            Liens signalés pour activité anormale ({suspiciousLinks.length})
          </strong>
          <div className="space-y-2">
            {suspiciousLinks.map((lnk) => (
              <div
                key={lnk.id}
                className="p-3 rounded-xl bg-white border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <strong className="text-brand-navy">
                    {lnk.referralCode} · {lnk.targetName}
                  </strong>
                  <p className="text-[11px] text-amber-800">
                    {lnk.suspiciousReason || 'Pic inhabituel de clics détecté'}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onToggleLink(lnk, !lnk.isActive)}
                  className="rounded-xl text-xs font-bold"
                >
                  {lnk.isActive ? 'Désactiver ce lien' : 'Réactiver ce lien'}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between bg-brand-grey/50 p-4 rounded-2xl border border-brand-grey">
        <div className="relative flex-1">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/45"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par code affilié, offre, empreinte ou alerte..."
            className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:border-brand-green"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `Tous (${clicks.length})` },
              { id: 'valid', label: 'Valides' },
              { id: 'deduplicated', label: 'Dédupliqués' },
              { id: 'suspicious', label: 'Suspects' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                statusFilter === f.id
                  ? 'bg-brand-navy text-white border-brand-navy'
                  : 'bg-white text-brand-navy/75 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={loading}
            className="rounded-xl text-xs bg-white"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          </Button>
        </div>
      </div>

      {filteredClicks.length === 0 ? (
        <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-brand-navy/60">
          Aucun clic enregistré ne correspond à vos critères.
        </div>
      ) : (
        <div className="overflow-x-auto bg-white rounded-2xl border border-slate-200">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-black uppercase tracking-wider text-brand-navy/60">
                <th className="py-3 px-3">Date &amp; heure</th>
                <th className="py-3 px-3">Code affilié</th>
                <th className="py-3 px-3">Offre ciblée</th>
                <th className="py-3 px-3">Statut</th>
                <th className="py-3 px-3">Motif / Observation</th>
                <th className="py-3 px-3">Empreinte technique</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredClicks.slice(0, 120).map((clk) => (
                <tr key={clk.id} className="hover:bg-slate-50/80">
                  <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-brand-navy/70">
                    {new Date(clk.createdAt).toLocaleString('fr-FR')}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded bg-brand-navy text-white text-[10px] font-bold">
                      {clk.referralCode}
                    </span>
                    <span className="block text-[10px] text-brand-navy/55 mt-0.5">
                      {clk.affiliateCodeId}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-brand-navy">{clk.targetName}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                        clk.isSuspicious
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : clk.isValidAttribution
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {clk.isSuspicious
                        ? 'Suspect'
                        : clk.isValidAttribution
                          ? 'Valide'
                          : 'Dédupliqué'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-[11px] text-brand-navy/70">
                    {clk.suspiciousReason || 'Attribution standard enregistrée'}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[10px] text-brand-navy/55">
                    {clk.technicalHash.slice(0, 14)}…
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 4. JOURNAL DES ACTIVITÉS ADMINISTRATIVES (AUDIT COMPLET)
 * ========================================================================== */

interface AdminActivityLogPanelProps {
  adminEmail: string;
}

const AUDIT_CATEGORY_OPTIONS: Array<{ id: 'all' | AffiliateAdminAuditCategory; label: string }> = [
  { id: 'all', label: 'Toutes activités' },
  { id: 'affiliate', label: 'Affiliés' },
  { id: 'offer', label: 'Catalogue' },
  { id: 'link', label: 'Liens' },
  { id: 'sale', label: 'Ventes' },
  { id: 'commission', label: 'Commissions' },
  { id: 'withdrawal', label: 'Retraits' },
  { id: 'config', label: 'Paramètres' },
  { id: 'announcement', label: 'Annonces' },
];

export const AdminActivityLogPanel: React.FC<AdminActivityLogPanelProps> = ({ adminEmail }) => {
  const [entries, setEntries] = useState<AffiliateAdminAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<'all' | AffiliateAdminAuditCategory>('all');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadLog = async (overrides?: {
    category?: 'all' | AffiliateAdminAuditCategory;
    search?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    const cat = overrides?.category ?? category;
    const q = overrides?.search ?? search;
    const sDate = overrides?.startDate ?? startDate;
    const eDate = overrides?.endDate ?? endDate;

    setLoading(true);
    setError(null);
    try {
      const list = await affiliationService.getAdminAuditLog({
        adminEmail,
        category: cat,
        search: q,
        startDate: sDate || undefined,
        endDate: eDate || undefined,
      });
      setEntries(list);
    } catch (err: any) {
      setError(err?.message || 'Impossible de charger le journal des activités.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLog();
  }, [adminEmail]);

  const csvUrl = affiliationService.getAdminAuditLogCsvUrl({
    adminEmail,
    category,
    search,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  });

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-2xl bg-brand-grey/50 border border-brand-grey space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="relative flex-1">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/45"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') loadLog();
              }}
              placeholder="Rechercher par action, cible, administrateur ou motif..."
              className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:border-brand-green"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-white border border-slate-200"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-white border border-slate-200"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => loadLog()}
              disabled={loading}
              className="rounded-xl text-xs bg-white font-bold"
            >
              <RefreshCw size={13} className={`mr-1 ${loading ? 'animate-spin' : ''}`} />
              Filtrer
            </Button>
            <a
              href={csvUrl}
              download
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-navy text-white text-xs font-bold"
            >
              <Download size={13} />
              CSV
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {AUDIT_CATEGORY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setCategory(opt.id);
                loadLog({ category: opt.id });
              }}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                category === opt.id
                  ? 'bg-brand-navy text-white border-brand-navy'
                  : 'bg-white text-brand-navy/75 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle size={15} />
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-10 flex items-center justify-center text-xs text-brand-navy/60">
          <Loader2 size={16} className="animate-spin mr-2 text-brand-green" />
          Chargement du journal d&apos;audit...
        </div>
      ) : entries.length === 0 ? (
        <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-brand-navy/60">
          Aucune action administrative enregistrée pour ces critères.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="p-4 rounded-2xl bg-white border border-slate-200 text-xs space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-brand-navy text-[10px] font-black uppercase">
                    {entry.category}
                  </span>
                  <strong className="text-brand-navy">{entry.actionLabel}</strong>
                </div>
                <span className="text-[11px] text-brand-navy/55">
                  {new Date(entry.createdAt).toLocaleString('fr-FR')}
                </span>
              </div>

              <div className="text-[11px] text-brand-navy/75 flex flex-wrap items-center gap-2">
                <span>
                  Cible : <strong>{entry.targetLabel}</strong>
                </span>
                {entry.previousValue && entry.newValue && (
                  <>
                    <span>·</span>
                    <span>
                      <span className="line-through text-slate-400 mr-1">
                        {entry.previousValue}
                      </span>
                      → <strong className="text-emerald-700">{entry.newValue}</strong>
                    </span>
                  </>
                )}
              </div>

              {entry.reason && (
                <div className="text-[11px] text-brand-navy/70 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100">
                  <strong>Motif / Détail :</strong> {entry.reason}
                </div>
              )}

              <div className="text-[10px] text-brand-navy/50 flex items-center gap-1.5">
                <ShieldCheck size={11} className="text-brand-green" />
                Administrateur : {entry.adminEmail}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
