import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BadgePercent,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  FileText,
  Handshake,
  History,
  LayoutDashboard,
  Link2,
  Loader2,
  Mail,
  MapPin,
  MessageSquarePlus,
  MousePointerClick,
  PackageCheck,
  Pencil,
  Phone,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Target,
  Trophy,
  UserCheck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { AffiliateChartsPanel } from '../affiliation/AffiliateChartsPanel';
import { AdminWithdrawalsPanel } from '../affiliation/AdminWithdrawalsPanel';
import {
  AdminActivityLogPanel,
  AdminClicksTrackingPanel,
  AdminProgramOverviewPanel,
  AdminRegistrationsPanel,
} from '../affiliation/AdminAffiliationPart9Panels';
import { affiliationService } from '../../lib/affiliationService';
import {
  AdminAffiliateActionType,
  AdminAffiliateCommissionRow,
  AdminAffiliateLinksOverview,
  AdminAffiliateOfferCatalogRow,
  AdminAffiliateOverview,
  AdminAffiliatePart4Overview,
  AdminAffiliatePart7OverviewPayload,
  AffiliateCommissionMode,
  AffiliateCommissionStatus,
  AffiliateDossier,
  AffiliateLeaderboardSortBy,
  AffiliateLinkRecord,
  AffiliateLinkTargetType,
  AffiliateOrderPaymentStatus,
  AffiliateProgramConfig,
  AffiliateStatsGranularity,
  AffiliateStatsPeriodPreset,
} from '../../types/sandrino';

export type AdminAffiliationSectionId =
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
  | 'activityLog';

interface AdminAffiliationTabProps {
  adminEmail: string;
  adminId?: string;
}

interface AdminAffiliationSectionDef {
  id: AdminAffiliationSectionId;
  label: string;
  title: string;
  subtitle: string;
  description: string;
  icon: React.ReactNode;
  plannedControls: string[];
}

const ADMIN_AFFILIATION_SECTIONS: AdminAffiliationSectionDef[] = [
  {
    id: 'overview',
    label: "Vue d'ensemble",
    title: "Vue d'ensemble",
    subtitle: 'Pilotage centralisé, annonces et rapports du programme SANDRINO AFFILIATION',
    description:
      'Synthèse en temps réel des affiliés actifs, clics, ventes attribuées, commissions, diffusion d’annonces et exports CSV/PDF.',
    icon: <LayoutDashboard size={17} />,
    plannedControls: [],
  },
  {
    id: 'affiliates',
    label: 'Gestion des affiliés',
    title: 'Gestion des affiliés',
    subtitle: 'Profils complets, recherche par code/ID, observations et modération',
    description:
      'Consultez tous les comptes affiliés, leurs coordonnées de paiement Mobile Money, ajoutez des commentaires internes et activez, suspendez ou réactivez chaque compte.',
    icon: <Users size={17} />,
    plannedControls: [],
  },
  {
    id: 'registrations',
    label: 'Inscriptions et activations',
    title: 'Inscriptions et activations',
    subtitle: 'Validation rapide ou refus motivé des demandes d’adhésion',
    description:
      'Examinez les candidatures en attente selon les critères du programme, activez les dossiers conformes ou refusez avec un motif explicite.',
    icon: <ClipboardCheck size={17} />,
    plannedControls: [],
  },
  {
    id: 'eligibleProducts',
    label: 'Catalogue des produits et services',
    title: 'Catalogue des produits et services',
    subtitle: 'Offres éligibles, commissions spécifiques, conditions et affiliés promoteurs',
    description:
      'Activez ou excluez chaque produit, service ou abonnement, personnalisez les barèmes et conditions de promotion et identifiez les affiliés qui promeuvent chaque offre.',
    icon: <PackageCheck size={17} />,
    plannedControls: [],
  },
  {
    id: 'links',
    label: "Liens et codes d'affiliation",
    title: "Liens et codes d'affiliation",
    subtitle: 'Codes personnels, liens générés par offre et modération des liens',
    description:
      'Consultez la liste des affiliés et de leurs codes attribués, recherchez par code ou produit, et désactivez ou réactivez chaque lien à tout moment.',
    icon: <Link2 size={17} />,
    plannedControls: [],
  },
  {
    id: 'clicksTracking',
    label: 'Suivi des clics',
    title: 'Suivi des clics',
    subtitle: 'Journal détaillé des clics, déduplication et détection d’activité suspecte',
    description:
      'Surveillez les clics valides, dédupliqués ou suspects par code affilié et par offre afin de protéger l’intégrité des attributions.',
    icon: <MousePointerClick size={17} />,
    plannedControls: [],
  },
  {
    id: 'attributedSales',
    label: 'Suivi des ventes',
    title: 'Suivi des ventes',
    subtitle: 'Traçabilité complète entre commandes clients, clics et affiliés',
    description:
      'Suivez ici les commandes réelles associées à un lien d’affiliation, filtrez par période ou statut et vérifiez manuellement les paiements Mobile Money.',
    icon: <ShoppingBag size={17} />,
    plannedControls: [],
  },
  {
    id: 'commissionValidation',
    label: 'Gestion des commissions',
    title: 'Gestion des commissions',
    subtitle: 'Calcul, validation, délai de sécurité, corrections et annulations',
    description:
      'Contrôlez, validez, débloquez, corrigez ou annulez les commissions liées aux commandes confirmées avec motif obligatoire et audit complet.',
    icon: <CheckCircle2 size={17} />,
    plannedControls: [],
  },
  {
    id: 'withdrawals',
    label: 'Demandes de retrait',
    title: 'Demandes de retrait',
    subtitle: 'Traitement, approbation et confirmation manuelle Mobile Money',
    description:
      'Consultez les demandes de retrait, vérifiez les soldes validés, approuvez ou refusez avec motif et confirmez manuellement chaque paiement Mobile Money.',
    icon: <Wallet size={17} />,
    plannedControls: [],
  },
  {
    id: 'payoutHistory',
    label: 'Historique des paiements',
    title: 'Historique des paiements',
    subtitle: 'Journal immuable des paiements Mobile Money versés aux affiliés',
    description:
      'Archive complète et immuable de l’ensemble des retraits payés aux affiliés avec reçus officiels, références Mobile Money, preuves et export CSV.',
    icon: <History size={17} />,
    plannedControls: [],
  },
  {
    id: 'programStats',
    label: 'Statistiques',
    title: 'Statistiques',
    subtitle: 'Performance globale, graphiques, classement et performances par affilié',
    description:
      'Analysez les performances globales et individuelles du programme sur la période de votre choix.',
    icon: <BarChart3 size={17} />,
    plannedControls: [],
  },
  {
    id: 'commissionConfig',
    label: 'Paramètres du programme',
    title: 'Paramètres du programme',
    subtitle: 'Activation globale, inscriptions, barèmes, conditions et règles d’attribution',
    description:
      'Activez ou mettez en pause le programme, ouvrez ou fermez les inscriptions, rédigez les conditions officielles et configurez les barèmes et seuils.',
    icon: <Settings size={17} />,
    plannedControls: [],
  },
  {
    id: 'activityLog',
    label: 'Journal des activités',
    title: 'Journal des activités',
    subtitle: 'Traçabilité immuable de toutes les actions administratives',
    description:
      'Consultez et exportez l’historique horodaté de chaque validation, modification de règle, paiement, annonce ou paramètre modifié par l’administration.',
    icon: <FileText size={17} />,
    plannedControls: [],
  },
];

function getAdminStatusBadge(status: AffiliateDossier['status']) {
  switch (status) {
    case 'pending':
      return {
        label: 'En attente',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'active':
      return {
        label: 'Affilié actif',
        className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      };
    case 'rejected':
      return {
        label: 'Refusée',
        className: 'bg-red-50 text-red-800 border-red-200',
      };
    case 'suspended':
      return {
        label: 'Suspendu',
        className: 'bg-slate-100 text-slate-800 border-slate-300',
      };
  }
}

export const AdminAffiliationTab: React.FC<AdminAffiliationTabProps> = ({
  adminEmail,
  adminId,
}) => {
  const [activeSection, setActiveSection] = useState<AdminAffiliationSectionId>('overview');
  const [overview, setOverview] = useState<AdminAffiliateOverview>({
    counts: { total: 0, pending: 0, active: 0, rejected: 0, suspended: 0 },
    dossiers: [],
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AffiliateDossier['status']>('all');
  const [selectedDossierId, setSelectedDossierId] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<AdminAffiliateActionType | null>(null);
  const [reasonInput, setReasonInput] = useState('');
  const [adminNoteInput, setAdminNoteInput] = useState('');
  const [allowResubmission, setAllowResubmission] = useState(true);
  const [submittingAction, setSubmittingAction] = useState(false);
  const [dossierCommentInput, setDossierCommentInput] = useState('');
  const [savingDossierComment, setSavingDossierComment] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Part 3 : Liens d'affiliation admin
  const [linksOverview, setLinksOverview] = useState<AdminAffiliateLinksOverview | null>(null);
  const [loadingLinksOverview, setLoadingLinksOverview] = useState(false);
  const [linksSearch, setLinksSearch] = useState('');
  const [linksFilter, setLinksFilter] = useState<'all' | 'active' | 'disabled' | 'suspicious'>(
    'all'
  );
  const [togglingLinkId, setTogglingLinkId] = useState<string | null>(null);

  // Part 4 : Configuration commissions, offres éligibles, ventes attribuées & validation
  const [part4Overview, setPart4Overview] = useState<AdminAffiliatePart4Overview | null>(null);
  const [loadingPart4, setLoadingPart4] = useState(false);
  const [configDraft, setConfigDraft] = useState<AffiliateProgramConfig | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  const [offerSearch, setOfferSearch] = useState('');
  const [offerTypeFilter, setOfferTypeFilter] = useState<
    'all' | Exclude<AffiliateLinkTargetType, 'general'>
  >('all');
  const [savingOfferKey, setSavingOfferKey] = useState<string | null>(null);
  const [editingOfferKey, setEditingOfferKey] = useState<string | null>(null);
  const [offerOverrideMode, setOfferOverrideMode] = useState<AffiliateCommissionMode>('percentage');
  const [offerOverrideValue, setOfferOverrideValue] = useState<string>('15');
  const [offerOverrideEnabled, setOfferOverrideEnabled] = useState<boolean>(false);
  const [offerPromotionConditions, setOfferPromotionConditions] = useState<string>('');
  const [expandedPromotingOfferKey, setExpandedPromotingOfferKey] = useState<string | null>(null);

  const [salesSearch, setSalesSearch] = useState('');
  const [salesPaymentFilter, setSalesPaymentFilter] = useState<
    | 'all'
    | 'pending_payment'
    | 'payment_declared'
    | 'payment_verifying'
    | 'paid'
    | 'cancelled'
    | 'refunded'
  >('all');
  const [salesPeriod, setSalesPeriod] = useState<'all' | 'today' | '7d' | '30d' | 'custom'>('all');
  const [salesDateFrom, setSalesDateFrom] = useState('');
  const [salesDateTo, setSalesDateTo] = useState('');
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);
  const [saleActionNote, setSaleActionNote] = useState('');
  const [saleActionTargetStatus, setSaleActionTargetStatus] = useState<
    'cancelled' | 'refunded' | null
  >(null);
  const [updatingSaleOrderNumber, setUpdatingSaleOrderNumber] = useState<string | null>(null);

  const [partialRefundOpen, setPartialRefundOpen] = useState(false);
  const [partialRefundAmount, setPartialRefundAmount] = useState('');
  const [partialRefundReason, setPartialRefundReason] = useState('');
  const [submittingPartialRefund, setSubmittingPartialRefund] = useState(false);

  const [commSearch, setCommSearch] = useState('');
  const [commStatusFilter, setCommStatusFilter] = useState<'all' | AffiliateCommissionStatus>(
    'all'
  );
  const [commPeriod, setCommPeriod] = useState<'all' | 'today' | '7d' | '30d' | 'custom'>('all');
  const [commDateFrom, setCommDateFrom] = useState('');
  const [commDateTo, setCommDateTo] = useState('');
  const [selectedCommissionId, setSelectedCommissionId] = useState<string | null>(null);
  const [rejectingCommissionId, setRejectingCommissionId] = useState<string | null>(null);
  const [commRejectReason, setCommRejectReason] = useState('');
  const [correctingCommissionId, setCorrectingCommissionId] = useState<string | null>(null);
  const [commCorrectAmount, setCommCorrectAmount] = useState('');
  const [commCorrectReason, setCommCorrectReason] = useState('');
  const [reviewingCommId, setReviewingCommId] = useState<string | null>(null);

  // Part 7 : Statistiques affiliation globales, graphiques, classement & suivi individuel
  const [part7Overview, setPart7Overview] = useState<AdminAffiliatePart7OverviewPayload | null>(
    null
  );
  const [loadingPart7, setLoadingPart7] = useState(false);
  const [part7Period, setPart7Period] = useState<AffiliateStatsPeriodPreset>('30d');
  const [part7Granularity, setPart7Granularity] = useState<AffiliateStatsGranularity>('day');
  const [part7CustomStart, setPart7CustomStart] = useState('');
  const [part7CustomEnd, setPart7CustomEnd] = useState('');
  const [part7LeaderboardSort, setPart7LeaderboardSort] =
    useState<AffiliateLeaderboardSortBy>('confirmed_sales_amount');
  const [part7AffiliateSearch, setPart7AffiliateSearch] = useState('');
  const [part7SelectedAffiliateId, setPart7SelectedAffiliateId] = useState<string>('');
  const [togglingFeature, setTogglingFeature] = useState<string | null>(null);

  const loadLinksOverview = async () => {
    setLoadingLinksOverview(true);
    try {
      const data = await affiliationService.getAdminLinksOverview(adminEmail);
      setLinksOverview(data);
    } catch (err: any) {
      if (err?.message) setErrorMsg(err.message);
    } finally {
      setLoadingLinksOverview(false);
    }
  };

  const loadPart4Overview = async () => {
    setLoadingPart4(true);
    try {
      const data = await affiliationService.getAdminPart4Overview(adminEmail);
      setPart4Overview(data);
      setConfigDraft(data.config);
    } catch (err: any) {
      if (err?.message) setErrorMsg(err.message);
    } finally {
      setLoadingPart4(false);
    }
  };

  const loadPart7Overview = async (overrides?: {
    period?: AffiliateStatsPeriodPreset;
    granularity?: AffiliateStatsGranularity;
    startDate?: string;
    endDate?: string;
    sortBy?: AffiliateLeaderboardSortBy;
    affiliateId?: string;
  }) => {
    const p = overrides?.period ?? part7Period;
    const g = overrides?.granularity ?? part7Granularity;
    const sDate = overrides?.startDate ?? part7CustomStart;
    const eDate = overrides?.endDate ?? part7CustomEnd;
    const sort = overrides?.sortBy ?? part7LeaderboardSort;
    const affId =
      overrides?.affiliateId !== undefined ? overrides.affiliateId : part7SelectedAffiliateId;
    if (p === 'custom' && (!sDate || !eDate)) return;

    setLoadingPart7(true);
    try {
      const data = await affiliationService.getAdminPart7Overview({
        adminEmail,
        period: p,
        granularity: g,
        startDate: p === 'custom' ? sDate : undefined,
        endDate: p === 'custom' ? eDate : undefined,
        sortBy: sort,
        affiliateId: affId || undefined,
      });
      setPart7Overview(data);
    } catch (err: any) {
      if (err?.message) setErrorMsg(err.message);
    } finally {
      setLoadingPart7(false);
    }
  };

  const loadDossiers = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [data] = await Promise.all([
        affiliationService.getAdminDossiers(adminEmail),
        loadLinksOverview(),
        loadPart4Overview(),
        loadPart7Overview(),
      ]);
      setOverview(data);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de charger les dossiers affiliés.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDossiers();
  }, [adminEmail]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configDraft) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSavingConfig(true);
    try {
      const saved = await affiliationService.updateAdminConfig(adminEmail, configDraft);
      setConfigDraft(saved);
      await loadPart4Overview();
      setSuccessMsg('Barème et configuration des commissions mis à jour avec succès.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de sauvegarder la configuration des commissions.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleOfferEligible = async (row: AdminAffiliateOfferCatalogRow) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSavingOfferKey(row.key);
    try {
      await affiliationService.upsertOfferRule({
        adminEmail,
        targetType: row.targetType,
        targetId: row.targetId,
        eligible: !row.eligible,
        useCustomCommission: row.useCustomCommission,
        commissionMode: row.commissionMode,
        commissionValue: row.commissionValue,
      });
      await loadPart4Overview();
      setSuccessMsg(
        !row.eligible
          ? `Offre "${row.targetName}" activée pour SANDRINO AFFILIATION.`
          : `Offre "${row.targetName}" exclue des commissions d’affiliation.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || "Impossible de modifier l'éligibilité de cette offre.");
    } finally {
      setSavingOfferKey(null);
    }
  };

  const handleOpenOfferEditor = (row: AdminAffiliateOfferCatalogRow) => {
    setEditingOfferKey(row.key);
    setOfferOverrideEnabled(row.useCustomCommission);
    setOfferOverrideMode(row.commissionMode);
    setOfferOverrideValue(String(row.commissionValue));
    setOfferPromotionConditions(row.promotionConditions || '');
  };

  const handleSaveOfferCustomRule = async (row: AdminAffiliateOfferCatalogRow) => {
    const parsedVal = Number(offerOverrideValue);
    if (offerOverrideEnabled && (!Number.isFinite(parsedVal) || parsedVal < 0)) {
      setErrorMsg('Saisissez une valeur de commission valide.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setSavingOfferKey(row.key);
    try {
      await affiliationService.upsertOfferRule({
        adminEmail,
        targetType: row.targetType,
        targetId: row.targetId,
        eligible: row.eligible,
        useCustomCommission: offerOverrideEnabled,
        commissionMode: offerOverrideMode,
        commissionValue: offerOverrideEnabled ? parsedVal : undefined,
        promotionConditions: offerPromotionConditions.trim(),
      });
      setEditingOfferKey(null);
      await loadPart4Overview();
      setSuccessMsg(`Règle et conditions mises à jour pour "${row.targetName}".`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de sauvegarder cette règle personnalisée.');
    } finally {
      setSavingOfferKey(null);
    }
  };

  const handleAddDossierComment = async (dossier: AffiliateDossier) => {
    const trimmed = dossierCommentInput.trim();
    if (trimmed.length < 2) {
      setErrorMsg('Veuillez saisir un commentaire administratif d’au moins 2 caractères.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setSavingDossierComment(true);
    try {
      const updated = await affiliationService.addAdminAffiliateComment({
        dossierId: dossier.id,
        comment: trimmed,
        adminEmail,
        adminId,
      });
      setOverview((prev) => ({
        ...prev,
        dossiers: prev.dossiers.map((d) => (d.id === updated.id ? updated : d)),
      }));
      setDossierCommentInput('');
      setSuccessMsg(`Observation ajoutée sur le dossier de ${updated.fullName}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || "Impossible d'ajouter ce commentaire.");
    } finally {
      setSavingDossierComment(false);
    }
  };

  const handleReviewCommission = async (
    comm: AdminAffiliateCommissionRow,
    action: 'approve' | 'reject' | 'cancel' | 'release'
  ) => {
    if (
      (action === 'reject' || action === 'cancel') &&
      commRejectReason.trim().length < 3
    ) {
      setErrorMsg('Veuillez saisir un motif précis (au moins 3 caractères).');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setReviewingCommId(comm.id);
    try {
      const updated = await affiliationService.reviewCommission({
        commissionId: comm.id,
        action,
        reason:
          action === 'reject' || action === 'cancel' ? commRejectReason.trim() : undefined,
        adminEmail,
      });
      setRejectingCommissionId(null);
      setCommRejectReason('');
      await loadPart4Overview();
      setSuccessMsg(
        action === 'approve'
          ? `Commission de ${updated.commissionAmount.toLocaleString('fr-FR')} FCFA validée (${updated.status}) pour ${comm.affiliateName}.`
          : action === 'release'
            ? `Commission de ${updated.commissionAmount.toLocaleString('fr-FR')} FCFA débloquée et disponible pour ${comm.affiliateName}.`
            : `Commission annulée pour ${comm.affiliateName}.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de traiter cette commission.');
    } finally {
      setReviewingCommId(null);
    }
  };

  const handleCorrectCommission = async (comm: AdminAffiliateCommissionRow) => {
    const parsedAmount = Math.round(Number(commCorrectAmount));
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setErrorMsg('Saisissez un montant FCFA valide (entier positif ou nul).');
      return;
    }
    if (commCorrectReason.trim().length < 3) {
      setErrorMsg('Veuillez saisir un motif précis de correction (au moins 3 caractères).');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setReviewingCommId(comm.id);
    try {
      const res = await affiliationService.correctCommission({
        commissionId: comm.id,
        newCommissionAmountFcfa: parsedAmount,
        reason: commCorrectReason.trim(),
        adminEmail,
      });
      setCorrectingCommissionId(null);
      setCommCorrectAmount('');
      setCommCorrectReason('');
      await loadPart4Overview();
      setSuccessMsg(
        res.adjustment
          ? `Correction enregistrée : une régularisation de ${res.adjustment.adjustmentAmountFcfa.toLocaleString('fr-FR')} FCFA a été ajoutée au grand livre.`
          : `Commission ajustée à ${res.commission.commissionAmount.toLocaleString('fr-FR')} FCFA.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de corriger cette commission.');
    } finally {
      setReviewingCommId(null);
    }
  };

  const filteredOffers = useMemo(() => {
    const list = part4Overview?.offerCatalog || [];
    const q = offerSearch.trim().toLowerCase();
    return list.filter((item) => {
      if (offerTypeFilter !== 'all' && item.targetType !== offerTypeFilter) return false;
      if (!q) return true;
      return (
        item.targetName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.targetId.toLowerCase().includes(q)
      );
    });
  }, [part4Overview, offerSearch, offerTypeFilter]);

  const filteredAttributedSales = useMemo(() => {
    const list = part4Overview?.attributedSales || [];
    const q = salesSearch.trim().toLowerCase();
    const now = new Date();
    const todayStartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    return list.filter((sale) => {
      const ps = sale.paymentStatus || 'pending_payment';
      if (salesPaymentFilter !== 'all') {
        if (salesPaymentFilter === 'cancelled') {
          if (ps !== 'cancelled' && ps !== 'rejected') return false;
        } else if (ps !== salesPaymentFilter) {
          return false;
        }
      }

      const saleMs = Date.parse(sale.attributedAt || sale.createdAt);
      if (salesPeriod === 'today' && Number.isFinite(saleMs) && saleMs < todayStartMs) {
        return false;
      }
      if (salesPeriod === '7d' && Number.isFinite(saleMs) && Date.now() - saleMs > 7 * 86_400_000) {
        return false;
      }
      if (salesPeriod === '30d' && Number.isFinite(saleMs) && Date.now() - saleMs > 30 * 86_400_000) {
        return false;
      }
      if (salesPeriod === 'custom') {
        if (salesDateFrom) {
          const fromMs = Date.parse(`${salesDateFrom}T00:00:00`);
          if (Number.isFinite(fromMs) && Number.isFinite(saleMs) && saleMs < fromMs) return false;
        }
        if (salesDateTo) {
          const toMs = Date.parse(`${salesDateTo}T23:59:59.999`);
          if (Number.isFinite(toMs) && Number.isFinite(saleMs) && saleMs > toMs) return false;
        }
      }

      if (!q) return true;
      return (
        sale.orderNumber.toLowerCase().includes(q) ||
        sale.orderId.toLowerCase().includes(q) ||
        sale.affiliateName.toLowerCase().includes(q) ||
        sale.affiliateEmail.toLowerCase().includes(q) ||
        sale.referralCode.toLowerCase().includes(q) ||
        (sale.itemsSummary || '').toLowerCase().includes(q)
      );
    });
  }, [part4Overview, salesSearch, salesPaymentFilter, salesPeriod, salesDateFrom, salesDateTo]);

  const selectedSale = useMemo(() => {
    if (!selectedSaleId) return null;
    return (part4Overview?.attributedSales || []).find((s) => s.id === selectedSaleId) || null;
  }, [part4Overview, selectedSaleId]);

  const handleUpdateSaleStatus = async (
    orderNumber: string,
    nextStatus: 'payment_verifying' | 'paid' | 'cancelled' | 'refunded',
    note?: string
  ) => {
    if ((nextStatus === 'cancelled' || nextStatus === 'refunded') && (!note || note.trim().length < 3)) {
      setErrorMsg('Saisissez un motif précis (au moins 3 caractères) pour annuler ou rembourser.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setUpdatingSaleOrderNumber(orderNumber);
    try {
      await affiliationService.updateAdminSalePaymentStatus({
        orderNumber,
        paymentStatus: nextStatus,
        note: note?.trim() || undefined,
        adminEmail,
      });
      setSaleActionTargetStatus(null);
      setSaleActionNote('');
      await loadPart4Overview();
      setSuccessMsg(`Statut de la commande ${orderNumber} mis à jour (${nextStatus}).`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de mettre à jour cette vente.');
    } finally {
      setUpdatingSaleOrderNumber(null);
    }
  };

  const handleApplyPartialRefund = async (orderNumber: string) => {
    const parsedRefund = Math.round(Number(partialRefundAmount));
    if (!Number.isFinite(parsedRefund) || parsedRefund <= 0) {
      setErrorMsg('Saisissez un montant remboursé supérieur à 0 FCFA.');
      return;
    }
    if (partialRefundReason.trim().length < 3) {
      setErrorMsg('Saisissez un motif précis (au moins 3 caractères) pour le remboursement partiel.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmittingPartialRefund(true);
    try {
      const res = await affiliationService.applyPartialRefund({
        orderNumber,
        refundedAmountFcfa: parsedRefund,
        reason: partialRefundReason.trim(),
        adminEmail,
      });
      setPartialRefundOpen(false);
      setPartialRefundAmount('');
      setPartialRefundReason('');
      await loadPart4Overview();
      setSuccessMsg(
        `Remboursement partiel appliqué sur ${orderNumber} (cumul remboursé : ${res.totalRefundedFcfa.toLocaleString('fr-FR')} FCFA · ${res.updatedCommissions} commission(s) ajustée(s)).`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible d’enregistrer ce remboursement partiel.');
    } finally {
      setSubmittingPartialRefund(false);
    }
  };

  const filteredCommissions = useMemo(() => {
    const list = part4Overview?.commissions || [];
    const q = commSearch.trim().toLowerCase();
    const now = new Date();
    const todayStartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    return list.filter((c) => {
      if (commStatusFilter !== 'all') {
        if (commStatusFilter === 'cancelled') {
          if (c.status !== 'cancelled' && c.status !== 'rejected') return false;
        } else if (c.status !== commStatusFilter) {
          return false;
        }
      }

      const cMs = Date.parse(c.createdAt);
      if (commPeriod === 'today' && Number.isFinite(cMs) && cMs < todayStartMs) {
        return false;
      }
      if (commPeriod === '7d' && Number.isFinite(cMs) && Date.now() - cMs > 7 * 86_400_000) {
        return false;
      }
      if (commPeriod === '30d' && Number.isFinite(cMs) && Date.now() - cMs > 30 * 86_400_000) {
        return false;
      }
      if (commPeriod === 'custom') {
        if (commDateFrom) {
          const fromMs = Date.parse(`${commDateFrom}T00:00:00`);
          if (Number.isFinite(fromMs) && Number.isFinite(cMs) && cMs < fromMs) return false;
        }
        if (commDateTo) {
          const toMs = Date.parse(`${commDateTo}T23:59:59.999`);
          if (Number.isFinite(toMs) && Number.isFinite(cMs) && cMs > toMs) return false;
        }
      }

      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.orderNumber.toLowerCase().includes(q) ||
        c.affiliateName.toLowerCase().includes(q) ||
        c.affiliateEmail.toLowerCase().includes(q) ||
        c.referralCode.toLowerCase().includes(q) ||
        c.targetName.toLowerCase().includes(q)
      );
    });
  }, [
    part4Overview,
    commSearch,
    commStatusFilter,
    commPeriod,
    commDateFrom,
    commDateTo,
  ]);

  const selectedCommission = useMemo(() => {
    if (!selectedCommissionId) return null;
    return (
      (part4Overview?.commissions || []).find((c) => c.id === selectedCommissionId) || null
    );
  }, [part4Overview, selectedCommissionId]);

  const handleExportCommissionsCsv = () => {
    const sanitizeCsvCell = (raw: unknown): string => {
      const str = String(raw ?? '').replace(/\r?\n/g, ' ');
      const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${formulaSafe.replace(/"/g, '""')}"`;
    };
    const headers = [
      'ID Commission',
      'Date Vente',
      'Commande',
      'Statut Paiement',
      'Affilie',
      'Email Affilie',
      'Code Affilie',
      'Offre',
      'Base Payee FCFA',
      'Regle Appliquee',
      'Commission FCFA',
      'Statut Commission',
      'Disponibilite',
      'Motif',
    ];
    const rows = filteredCommissions.map((c) => [
      c.id,
      new Date(c.createdAt).toISOString(),
      c.orderNumber,
      c.orderPaymentStatus || (c.paymentConfirmed ? 'paid' : 'pending'),
      c.affiliateName,
      c.affiliateEmail,
      c.referralCode,
      c.targetName,
      c.orderAmount,
      c.commissionMode === 'percentage'
        ? `${c.commissionRateOrFixed}%`
        : `${c.commissionRateOrFixed} FCFA fixe`,
      c.commissionAmount,
      c.status,
      c.availableAt || '',
      c.rejectionReason || '',
    ]);
    const csvContent =
      '\uFEFF' +
      [headers, ...rows].map((row) => row.map(sanitizeCsvCell).join(';')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sandrino-commissions-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleToggleAdminLink = async (link: AffiliateLinkRecord, nextActive: boolean) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setTogglingLinkId(link.id);
    try {
      await affiliationService.toggleAdminLink({
        linkId: link.id,
        isActive: nextActive,
        reason: nextActive
          ? undefined
          : 'Lien désactivé par l’administration SANDRINO',
        adminEmail,
      });
      await loadLinksOverview();
      setSuccessMsg(
        nextActive
          ? `Lien réactivé (${link.referralCode} · ${link.targetName}).`
          : `Lien désactivé (${link.referralCode} · ${link.targetName}).`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de modifier ce lien.');
    } finally {
      setTogglingLinkId(null);
    }
  };

  const filteredAdminLinks = useMemo(() => {
    const list = linksOverview?.links || [];
    const q = linksSearch.trim().toLowerCase();
    return list.filter((l) => {
      if (linksFilter === 'active' && !l.isActive) return false;
      if (linksFilter === 'disabled' && l.isActive) return false;
      if (linksFilter === 'suspicious' && !l.suspiciousFlag) return false;
      if (!q) return true;
      return (
        l.targetName.toLowerCase().includes(q) ||
        l.referralCode.toLowerCase().includes(q) ||
        l.affiliateCodeId.toLowerCase().includes(q) ||
        l.targetPath.toLowerCase().includes(q)
      );
    });
  }, [linksOverview, linksSearch, linksFilter]);

  const filteredDossiers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return overview.dossiers.filter((d) => {
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      if (!q) return true;
      return (
        d.fullName.toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q) ||
        d.phone.toLowerCase().includes(q) ||
        d.userId.toLowerCase().includes(q) ||
        d.id.toLowerCase().includes(q) ||
        d.city.toLowerCase().includes(q) ||
        d.country.toLowerCase().includes(q) ||
        d.mobileMoneyNumber.toLowerCase().includes(q) ||
        String(d.affiliateCodeId || '').toLowerCase().includes(q) ||
        String(d.referralCode || '').toLowerCase().includes(q)
      );
    });
  }, [overview.dossiers, searchQuery, statusFilter]);

  const selectedDossier = useMemo(() => {
    if (!selectedDossierId) return null;
    return overview.dossiers.find((d) => d.id === selectedDossierId) || null;
  }, [overview.dossiers, selectedDossierId]);

  const handleOpenAction = (dossier: AffiliateDossier, action: AdminAffiliateActionType) => {
    setSelectedDossierId(dossier.id);
    setActionMode(action);
    setReasonInput('');
    setAdminNoteInput(dossier.adminNote || '');
    setAllowResubmission(true);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleExecuteAction = async (
    dossier: AffiliateDossier,
    action: AdminAffiliateActionType
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmittingAction(true);
    try {
      const updated = await affiliationService.reviewDossier({
        dossierId: dossier.id,
        action,
        adminId,
        adminEmail,
        reason: reasonInput.trim() || undefined,
        adminNote: adminNoteInput.trim() || undefined,
        allowResubmission,
      });
      setOverview((prev) => {
        const nextList = prev.dossiers.map((d) => (d.id === updated.id ? updated : d));
        return {
          counts: {
            total: nextList.length,
            pending: nextList.filter((d) => d.status === 'pending').length,
            active: nextList.filter((d) => d.status === 'active').length,
            rejected: nextList.filter((d) => d.status === 'rejected').length,
            suspended: nextList.filter((d) => d.status === 'suspended').length,
          },
          dossiers: nextList,
        };
      });
      setActionMode(null);
      setReasonInput('');
      await loadLinksOverview();
      setSuccessMsg(
        action === 'approve'
          ? `Compte affilié activé pour ${updated.fullName} (Code : ${updated.referralCode || ''}).`
          : action === 'reject'
            ? `Demande refusée pour ${updated.fullName}.`
            : action === 'suspend'
              ? `Compte affilié suspendu pour ${updated.fullName}.`
              : `Compte affilié réactivé pour ${updated.fullName}.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de valider cette action.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const currentSection =
    ADMIN_AFFILIATION_SECTIONS.find((s) => s.id === activeSection) ||
    ADMIN_AFFILIATION_SECTIONS[0];

  return (
    <div className="space-y-6">
      {/* EN-TÊTE ADMIN SANDRINO AFFILIATION */}
      <div className="bg-brand-navy text-white p-6 sm:p-8 rounded-3xl border border-brand-navy shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-brand-green">
              <Handshake size={14} />
              Module Administration · Gestion des Affiliés
            </span>
            <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight">
              SANDRINO AFFILIATION
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Modération des candidatures et gestion des comptes affiliés pour{' '}
              <strong className="text-white">{adminEmail}</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadDossiers}
              disabled={loading}
              className="rounded-xl border-white/25 text-white hover:bg-white/10 text-xs font-bold whitespace-nowrap"
            >
              <RefreshCw size={13} className={`mr-1.5 ${loading ? 'animate-spin' : ''}`} />
              Actualiser
            </Button>

            <Link to="/affiliation" className="shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl border-white/25 text-white hover:bg-white/10 text-xs font-bold whitespace-nowrap"
              >
                Voir la page publique
                <ArrowRight size={14} className="ml-1.5" />
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* COMPTEURS RÉELS PARTIE 2 */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total dossiers', val: overview.counts.total, tone: 'text-brand-navy' },
          { label: 'En attente', val: overview.counts.pending, tone: 'text-amber-600' },
          { label: 'Affiliés actifs', val: overview.counts.active, tone: 'text-emerald-600' },
          { label: 'Refusées', val: overview.counts.rejected, tone: 'text-red-600' },
          { label: 'Suspendus', val: overview.counts.suspended, tone: 'text-slate-600' },
        ].map((item) => (
          <div
            key={item.label}
            className="bg-white p-4 rounded-2xl border border-brand-grey shadow-sm"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block">
              {item.label}
            </span>
            <span className={`text-2xl font-black mt-1 block ${item.tone}`}>{item.val}</span>
          </div>
        ))}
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

      {/* NAVIGATION DES 9 EMPLACEMENTS ADMIN */}
      <div className="bg-white p-4 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-6">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block mb-3">
            Emplacements d&apos;administration SANDRINO AFFILIATION
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {ADMIN_AFFILIATION_SECTIONS.map((sec) => {
              const isActive = sec.id === activeSection;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl text-left text-xs font-bold transition-all border ${
                    isActive
                      ? 'bg-brand-navy text-white border-brand-navy shadow-sm'
                      : 'bg-brand-grey/60 text-brand-navy/80 border-brand-grey hover:bg-brand-grey hover:text-brand-navy'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={
                        isActive ? 'text-brand-green shrink-0' : 'text-brand-navy/45 shrink-0'
                      }
                    >
                      {sec.icon}
                    </span>
                    <span className="truncate">{sec.label}</span>
                  </span>
                  {(sec.id === 'affiliates' || sec.id === 'registrations') &&
                    overview.counts.pending > 0 && (
                      <span className="px-2 py-0.5 rounded-lg bg-amber-500 text-white text-[10px] font-black shrink-0">
                        {overview.counts.pending}
                      </span>
                    )}
                  {sec.id === 'clicksTracking' &&
                    (linksOverview?.stats.suspiciousClicks ?? 0) > 0 && (
                      <span className="px-2 py-0.5 rounded-lg bg-red-600 text-white text-[10px] font-black shrink-0">
                        {linksOverview?.stats.suspiciousClicks}
                      </span>
                    )}
                  {sec.id === 'commissionValidation' &&
                    (part4Overview?.stats.awaitingValidationCount ?? 0) > 0 && (
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-black shrink-0">
                        {part4Overview?.stats.awaitingValidationCount}
                      </span>
                    )}
                </button>
              );
            })}
          </div>
        </div>

        {/* SECTION ACTIVE : GESTION DES AFFILIÉS */}
        {activeSection === 'affiliates' ? (
          <div className="space-y-5">
            {/* BARRE DE RECHERCHE & FILTRES */}
            <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between bg-brand-grey/50 p-4 rounded-2xl border border-brand-grey">
              <div className="relative flex-1">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/45"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher par nom, e-mail, identifiant, code affilié (ex. SAND-...) ou ville..."
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:border-brand-green"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `Tous (${overview.counts.total})` },
                    { id: 'pending', label: `En attente (${overview.counts.pending})` },
                    { id: 'active', label: `Actifs (${overview.counts.active})` },
                    { id: 'rejected', label: `Refusées (${overview.counts.rejected})` },
                    { id: 'suspended', label: `Suspendus (${overview.counts.suspended})` },
                  ] as Array<{ id: 'all' | AffiliateDossier['status']; label: string }>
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
            </div>

            {loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-brand-navy/60">
                <Loader2 size={16} className="animate-spin text-brand-green" />
                Chargement des dossiers affiliés...
              </div>
            ) : filteredDossiers.length === 0 ? (
              <div className="p-8 rounded-3xl bg-slate-50 border border-slate-200 text-center space-y-2">
                <Users size={28} className="mx-auto text-brand-navy/30" />
                <p className="text-sm font-bold text-brand-navy">
                  Aucun dossier affilié trouvé
                </p>
                <p className="text-xs text-brand-navy/60">
                  {overview.counts.total === 0
                    ? "Aucune demande d'adhésion au programme SANDRINO AFFILIATION n'a encore été soumise par un membre."
                    : 'Aucun dossier ne correspond à vos critères de recherche ou de filtre.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                {/* LISTE DES DOSSIERS */}
                <div className="xl:col-span-7 space-y-3">
                  {filteredDossiers.map((dossier) => {
                    const badge = getAdminStatusBadge(dossier.status);
                    const isSelected = selectedDossier?.id === dossier.id;
                    return (
                      <div
                        key={dossier.id}
                        className={`p-4 sm:p-5 rounded-2xl border transition-all space-y-3 ${
                          isSelected
                            ? 'bg-brand-grey/40 border-brand-navy shadow-sm'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-sm font-black text-brand-navy">
                                {dossier.fullName}
                              </h4>
                              <span
                                className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                              {dossier.referralCode && (
                                <span className="px-2 py-0.5 rounded bg-brand-navy text-white text-[10px] font-bold">
                                  {dossier.referralCode}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-brand-navy/65 mt-0.5">
                              {dossier.email} · {dossier.phone}
                            </p>
                          </div>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedDossierId(dossier.id);
                              setActionMode(null);
                            }}
                            className="rounded-xl text-xs"
                          >
                            <Eye size={13} className="mr-1" />
                            Dossier
                          </Button>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-brand-navy/70">
                          <span className="inline-flex items-center gap-1">
                            <MapPin size={12} className="text-brand-green" />
                            {dossier.city}, {dossier.country}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Smartphone size={12} className="text-brand-green" />
                            {dossier.payoutMethod} : <strong>{dossier.mobileMoneyNumber}</strong>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar size={12} className="text-brand-navy/45" />
                            Demande :{' '}
                            {new Date(dossier.appliedAt).toLocaleDateString('fr-FR', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>

                        {/* BOUTONS D'ACTION RAPIDES */}
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                          {(dossier.status === 'pending' || dossier.status === 'rejected') && (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={submittingAction}
                              onClick={() => handleExecuteAction(dossier, 'approve')}
                              className="rounded-xl text-xs font-bold"
                            >
                              <CheckCircle2 size={13} className="mr-1" />
                              Accepter et activer
                            </Button>
                          )}

                          {dossier.status === 'pending' && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenAction(dossier, 'reject')}
                              className="rounded-xl text-xs font-bold border-red-200 text-red-700 hover:bg-red-50"
                            >
                              <XCircle size={13} className="mr-1" />
                              Refuser
                            </Button>
                          )}

                          {dossier.status === 'active' && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenAction(dossier, 'suspend')}
                              className="rounded-xl text-xs font-bold border-amber-300 text-amber-800 hover:bg-amber-50"
                            >
                              <ShieldAlert size={13} className="mr-1" />
                              Suspendre
                            </Button>
                          )}

                          {dossier.status === 'suspended' && (
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={submittingAction}
                              onClick={() => handleExecuteAction(dossier, 'reactivate')}
                              className="rounded-xl text-xs font-bold"
                            >
                              <UserCheck size={13} className="mr-1" />
                              Réactiver
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* PANNEAU DÉTAIL + MODÉRATION + HISTORIQUE */}
                <div className="xl:col-span-5">
                  {selectedDossier ? (
                    <div className="p-5 sm:p-6 rounded-3xl bg-slate-50 border border-slate-200 space-y-5 sticky top-4">
                      <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50">
                            Détail complet · #{selectedDossier.id}
                          </span>
                          <h4 className="text-base font-black text-brand-navy mt-0.5">
                            {selectedDossier.fullName}
                          </h4>
                          <p className="text-[11px] text-brand-navy/60">
                            ID Membre : {selectedDossier.userId}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                            getAdminStatusBadge(selectedDossier.status).className
                          }`}
                        >
                          {getAdminStatusBadge(selectedDossier.status).label}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-white border border-slate-200">
                          <span className="text-[11px] text-brand-navy/50 flex items-center gap-1">
                            <Mail size={11} /> E-mail
                          </span>
                          <strong className="text-brand-navy break-all">
                            {selectedDossier.email}
                          </strong>
                        </div>
                        <div className="p-3 rounded-xl bg-white border border-slate-200">
                          <span className="text-[11px] text-brand-navy/50 flex items-center gap-1">
                            <Phone size={11} /> Téléphone
                          </span>
                          <strong className="text-brand-navy">{selectedDossier.phone}</strong>
                        </div>
                        <div className="p-3 rounded-xl bg-white border border-slate-200">
                          <span className="text-[11px] text-brand-navy/50 flex items-center gap-1">
                            <MapPin size={11} /> Résidence
                          </span>
                          <strong className="text-brand-navy">
                            {selectedDossier.city}, {selectedDossier.country}
                          </strong>
                        </div>
                        <div className="p-3 rounded-xl bg-white border border-slate-200">
                          <span className="text-[11px] text-brand-navy/50 flex items-center gap-1">
                            <Smartphone size={11} /> Mobile Money ({selectedDossier.payoutMethod})
                          </span>
                          <strong className="text-brand-navy">
                            {selectedDossier.mobileMoneyNumber}
                          </strong>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-white border border-slate-200 text-xs space-y-1.5">
                        {selectedDossier.affiliateCodeId && (
                          <div>
                            <span className="text-brand-navy/55">Identifiant affilié : </span>
                            <strong className="text-brand-navy">
                              {selectedDossier.affiliateCodeId}
                            </strong>
                          </div>
                        )}
                        {selectedDossier.referralCode && (
                          <div>
                            <span className="text-brand-navy/55">Code personnel : </span>
                            <strong className="text-brand-green">
                              {selectedDossier.referralCode}
                            </strong>
                          </div>
                        )}
                        <div>
                          <span className="text-brand-navy/55">Date de soumission : </span>
                          <strong className="text-brand-navy">
                            {new Date(selectedDossier.appliedAt).toLocaleString('fr-FR')}
                          </strong>
                        </div>
                        {selectedDossier.activatedAt && (
                          <div>
                            <span className="text-brand-navy/55">Date d&apos;activation : </span>
                            <strong className="text-emerald-700">
                              {new Date(selectedDossier.activatedAt).toLocaleString('fr-FR')}
                            </strong>
                          </div>
                        )}
                        {selectedDossier.adminEmail && (
                          <div>
                            <span className="text-brand-navy/55">Dernier administrateur : </span>
                            <strong className="text-brand-navy">
                              {selectedDossier.adminEmail}
                            </strong>
                          </div>
                        )}
                        {selectedDossier.rejectionReason && (
                          <div className="text-red-700">
                            <strong>Motif de refus :</strong> {selectedDossier.rejectionReason}
                          </div>
                        )}
                        {selectedDossier.suspensionReason && (
                          <div className="text-amber-800">
                            <strong>Motif de suspension :</strong>{' '}
                            {selectedDossier.suspensionReason}
                          </div>
                        )}
                      </div>

                      {/* FORMULAIRE MOTIF REFUS OU SUSPENSION */}
                      {(actionMode === 'reject' || actionMode === 'suspend') && (
                        <div className="p-4 rounded-2xl bg-white border border-red-200 space-y-3 text-xs">
                          <strong className="text-brand-navy block">
                            {actionMode === 'reject'
                              ? 'Refuser cette candidature'
                              : 'Suspendre cet affilié'}
                          </strong>
                          <div>
                            <label className="block font-bold text-brand-navy mb-1">
                              Motif obligatoire <span className="text-red-500">*</span>
                            </label>
                            <textarea
                              rows={3}
                              value={reasonInput}
                              onChange={(e) => setReasonInput(e.target.value)}
                              placeholder={
                                actionMode === 'reject'
                                  ? 'Précisez la raison du refus visible par le membre...'
                                  : 'Précisez la raison de la suspension...'
                              }
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-brand-green"
                            />
                          </div>

                          <div>
                            <label className="block font-bold text-brand-navy mb-1">
                              Note interne ou observation (optionnel)
                            </label>
                            <input
                              type="text"
                              value={adminNoteInput}
                              onChange={(e) => setAdminNoteInput(e.target.value)}
                              placeholder="Observation complémentaire..."
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-brand-green"
                            />
                          </div>

                          {actionMode === 'reject' && (
                            <label className="flex items-center gap-2 cursor-pointer text-brand-navy">
                              <input
                                type="checkbox"
                                checked={allowResubmission}
                                onChange={(e) => setAllowResubmission(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300 text-brand-green"
                              />
                              <span>Autoriser le membre à soumettre une nouvelle demande</span>
                            </label>
                          )}

                          <div className="flex items-center justify-end gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setActionMode(null)}
                              className="rounded-xl text-xs"
                            >
                              Annuler
                            </Button>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={submittingAction}
                              onClick={() => handleExecuteAction(selectedDossier, actionMode)}
                              className="rounded-xl text-xs font-bold"
                            >
                              {submittingAction ? (
                                <Loader2 size={13} className="mr-1 animate-spin" />
                              ) : null}
                              Confirmer
                            </Button>
                          </div>
                        </div>
                      )}

                      {/* COMMENTAIRES / OBSERVATIONS ADMINISTRATIVES SUR LE DOSSIER */}
                      <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3 text-xs">
                        <h5 className="text-xs font-black uppercase tracking-wider text-brand-navy/70 flex items-center gap-1.5">
                          <MessageSquarePlus size={13} className="text-brand-green" />
                          Observations &amp; commentaires administratifs ({(selectedDossier.adminComments || []).length})
                        </h5>
                        {(selectedDossier.adminComments || []).length > 0 && (
                          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                            {(selectedDossier.adminComments || []).map((cmt) => (
                              <div
                                key={cmt.id}
                                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] space-y-0.5"
                              >
                                <p className="text-brand-navy font-medium">{cmt.comment}</p>
                                <div className="text-[10px] text-brand-navy/50 flex items-center justify-between">
                                  <span>{cmt.adminEmail}</span>
                                  <span>{new Date(cmt.createdAt).toLocaleString('fr-FR')}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={dossierCommentInput}
                            onChange={(e) => setDossierCommentInput(e.target.value)}
                            placeholder="Ajouter une observation sur cet affilié..."
                            className="flex-1 px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-brand-green"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={savingDossierComment}
                            onClick={() => handleAddDossierComment(selectedDossier)}
                            className="rounded-xl text-xs font-bold shrink-0"
                          >
                            {savingDossierComment ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              'Ajouter'
                            )}
                          </Button>
                        </div>
                      </div>

                      {/* HISTORIQUE COMPLET DES CHANGEMENTS DE STATUT */}
                      <div className="space-y-2.5">
                        <h5 className="text-xs font-black uppercase tracking-wider text-brand-navy/65">
                          Historique des changements de statut
                        </h5>
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                          {selectedDossier.statusHistory.map((h) => (
                            <div
                              key={h.id}
                              className="p-3 rounded-xl bg-white border border-slate-200 text-[11px] space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <strong className="text-brand-navy">
                                  {h.previousStatus} → {h.newStatus}
                                </strong>
                                <span className="text-brand-navy/50">
                                  {new Date(h.createdAt).toLocaleString('fr-FR')}
                                </span>
                              </div>
                              <div className="text-brand-navy/70">
                                Par : {h.actorRole === 'admin' ? 'Administrateur' : 'Membre'}{' '}
                                {h.actorEmail ? `(${h.actorEmail})` : ''}
                              </div>
                              {h.reason && (
                                <div className="text-red-700 font-medium">Motif : {h.reason}</div>
                              )}
                              {h.note && <div className="text-brand-navy/65">{h.note}</div>}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-8 rounded-3xl bg-slate-50 border border-slate-200 text-center text-xs text-brand-navy/60">
                      Sélectionnez un dossier affilié pour consulter les informations complètes, ses motifs et l&apos;historique de validation.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : activeSection === 'links' ? (
          /* SECTION ACTIVE : PARTIE 3 LIENS D'AFFILIATION */
          <div className="space-y-6">
            {/* COMPTEURS LIENS & CLICS */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  label: 'Affiliés avec code',
                  val: linksOverview?.stats.totalActiveAffiliatesWithCodes ?? 0,
                  tone: 'text-emerald-700',
                },
                {
                  label: 'Liens créés',
                  val: linksOverview?.stats.totalLinks ?? 0,
                  tone: 'text-brand-navy',
                },
                {
                  label: 'Clics valides',
                  val: linksOverview?.stats.validClicks ?? 0,
                  tone: 'text-brand-green',
                },
                {
                  label: 'Clics suspects / Attrib. 30j',
                  val: `${linksOverview?.stats.suspiciousClicks ?? 0} / ${
                    linksOverview?.stats.preparedAttributions ?? 0
                  }`,
                  tone: 'text-amber-700',
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200"
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                    {stat.label}
                  </span>
                  <span className={`text-xl font-black mt-1 block ${stat.tone}`}>
                    {stat.val}
                  </span>
                </div>
              ))}
            </div>

            {/* BARRE RECHERCHE & FILTRES */}
            <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between bg-brand-grey/50 p-4 rounded-2xl border border-brand-grey">
              <div className="relative flex-1">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/45"
                />
                <input
                  type="text"
                  value={linksSearch}
                  onChange={(e) => setLinksSearch(e.target.value)}
                  placeholder="Rechercher par code personnel, ID affilié ou produit/service..."
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:border-brand-green"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Tous les liens' },
                    { id: 'active', label: 'Actifs' },
                    { id: 'disabled', label: 'Désactivés' },
                    { id: 'suspicious', label: 'Suspects' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLinksFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                      linksFilter === tab.id
                        ? 'bg-brand-navy text-white border-brand-navy'
                        : 'bg-white text-brand-navy/75 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* AFFILIÉS & CODES ATTRIBUÉS */}
            {linksOverview && linksOverview.affiliates.length > 0 && (
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy/70">
                  Affiliés et codes attribués ({linksOverview.affiliates.length})
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {linksOverview.affiliates
                    .filter((a) => {
                      const q = linksSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        a.fullName.toLowerCase().includes(q) ||
                        a.email.toLowerCase().includes(q) ||
                        String(a.referralCode || '').toLowerCase().includes(q) ||
                        String(a.affiliateCodeId || '').toLowerCase().includes(q)
                      );
                    })
                    .map((aff) => (
                      <div
                        key={aff.affiliateId}
                        className="p-3.5 rounded-xl bg-white border border-slate-200 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-brand-navy truncate">{aff.fullName}</strong>
                          <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                            {aff.referralCode || 'N/A'}
                          </span>
                        </div>
                        <div className="text-[11px] text-brand-navy/60 truncate">
                          {aff.affiliateCodeId} · {aff.email}
                        </div>
                        <div className="text-[11px] text-brand-navy/70 pt-1">
                          {aff.linksCount} lien(s) · {aff.clicksCount} clic(s)
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* LISTE DES LIENS CRÉÉS */}
            {loadingLinksOverview ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-brand-navy/60">
                <Loader2 size={16} className="animate-spin text-brand-green" />
                Chargement des liens d&apos;affiliation...
              </div>
            ) : filteredAdminLinks.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-brand-navy/60">
                Aucun lien d&apos;affiliation ne correspond à votre recherche.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredAdminLinks.map((link) => (
                  <div
                    key={link.id}
                    className={`p-4 sm:p-5 rounded-2xl border space-y-2.5 ${
                      link.suspiciousFlag
                        ? 'bg-amber-50/50 border-amber-300'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-lg bg-brand-navy text-white text-[11px] font-bold">
                            {link.referralCode}
                          </span>
                          <strong className="text-sm text-brand-navy">{link.targetName}</strong>
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                              link.isActive
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-red-50 text-red-700 border-red-200'
                            }`}
                          >
                            {link.isActive ? 'Lien actif' : 'Lien désactivé'}
                          </span>
                          {link.suspiciousFlag && (
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                              Activité suspecte
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-brand-navy/65 flex flex-wrap items-center gap-3">
                          <span>ID : {link.affiliateCodeId}</span>
                          <span>·</span>
                          <span>Cible : {link.targetPath}</span>
                          <span>·</span>
                          <span>
                            Créé le {new Date(link.createdAt).toLocaleDateString('fr-FR')}
                          </span>
                          <span>·</span>
                          <span>
                            Produit :{' '}
                            <strong>
                              {link.productAvailable === 'available'
                                ? 'Disponible'
                                : 'Indisponible'}
                            </strong>
                          </span>
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={togglingLinkId === link.id}
                        onClick={() => handleToggleAdminLink(link, !link.isActive)}
                        className={`rounded-xl text-xs font-bold shrink-0 ${
                          link.isActive
                            ? 'border-red-200 text-red-700 hover:bg-red-50'
                            : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                        }`}
                      >
                        {togglingLinkId === link.id ? (
                          <Loader2 size={13} className="mr-1 animate-spin" />
                        ) : (
                          <Power size={13} className="mr-1" />
                        )}
                        {link.isActive ? 'Désactiver' : 'Réactiver'}
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-brand-navy/75 pt-1">
                      <span>
                        Total clics : <strong>{link.clicksCount}</strong>
                      </span>
                      <span>
                        Clics valides : <strong className="text-emerald-700">{link.validClicksCount}</strong>
                      </span>
                      <span>
                        Clics bloqués/dédupliqués : <strong>{link.blockedClicksCount}</strong>
                      </span>
                      {link.suspiciousReason && (
                        <span className="text-amber-800 font-medium">
                          Alerte : {link.suspiciousReason}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* JOURNAL DES CLICS RÉCENTS & ATTRIBUTIONS PRÉPARÉES */}
            {linksOverview && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy/70">
                    Clics enregistrés récents ({linksOverview.recentClicks.length})
                  </h4>
                  {linksOverview.recentClicks.length === 0 ? (
                    <p className="text-xs text-brand-navy/55">Aucun clic enregistré.</p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {linksOverview.recentClicks.slice(0, 20).map((clk) => (
                        <div
                          key={clk.id}
                          className="p-3 rounded-xl bg-white border border-slate-200 text-[11px] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-brand-navy">
                              {clk.referralCode} · {clk.targetName}
                            </strong>
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                clk.isSuspicious
                                  ? 'bg-red-50 text-red-700'
                                  : clk.isValidAttribution
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {clk.isSuspicious
                                ? 'Suspect'
                                : clk.isValidAttribution
                                  ? 'Valide'
                                  : 'Dédupliqué/Bloqué'}
                            </span>
                          </div>
                          <div className="text-brand-navy/55 flex items-center justify-between">
                            <span>Empreinte : {clk.technicalHash.slice(0, 12)}…</span>
                            <span>{new Date(clk.createdAt).toLocaleString('fr-FR')}</span>
                          </div>
                          {clk.suspiciousReason && (
                            <div className="text-amber-800">{clk.suspiciousReason}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy/70">
                    Attributions préparées sur commandes ({linksOverview.recentAttributions.length})
                  </h4>
                  {linksOverview.recentAttributions.length === 0 ? (
                    <p className="text-xs text-brand-navy/55">
                      Aucune attribution préparée pour le moment.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {linksOverview.recentAttributions.slice(0, 20).map((attr) => (
                        <div
                          key={attr.id}
                          className="p-3 rounded-xl bg-white border border-slate-200 text-[11px] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-brand-navy">
                              Commande {attr.orderNumber}
                            </strong>
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold text-[10px]">
                              {attr.referralCode}
                            </span>
                          </div>
                          <div className="text-brand-navy/60 flex items-center justify-between">
                            <span>Fenêtre : {attr.attributionWindowDays} jours</span>
                            <span>{new Date(attr.attributedAt).toLocaleString('fr-FR')}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : activeSection === 'registrations' ? (
          <AdminRegistrationsPanel
            dossiers={overview.dossiers}
            loading={loading}
            submittingAction={submittingAction}
            programConfig={configDraft || part4Overview?.config || null}
            onApprove={async (dossier) => {
              await handleExecuteAction(dossier, 'approve');
            }}
            onReject={async (dossier, reason, allowResub) => {
              setErrorMsg(null);
              setSuccessMsg(null);
              setSubmittingAction(true);
              try {
                const updated = await affiliationService.reviewDossier({
                  dossierId: dossier.id,
                  action: 'reject',
                  adminId,
                  adminEmail,
                  reason,
                  allowResubmission: allowResub,
                });
                setOverview((prev) => {
                  const nextList = prev.dossiers.map((d) =>
                    d.id === updated.id ? updated : d
                  );
                  return {
                    counts: {
                      total: nextList.length,
                      pending: nextList.filter((d) => d.status === 'pending').length,
                      active: nextList.filter((d) => d.status === 'active').length,
                      rejected: nextList.filter((d) => d.status === 'rejected').length,
                      suspended: nextList.filter((d) => d.status === 'suspended').length,
                    },
                    dossiers: nextList,
                  };
                });
                setSuccessMsg(`Demande refusée pour ${updated.fullName}.`);
              } catch (err: any) {
                setErrorMsg(err?.message || 'Impossible de refuser cette demande.');
              } finally {
                setSubmittingAction(false);
              }
            }}
            onInspectDossier={(dossierId) => {
              setSelectedDossierId(dossierId);
              setActionMode(null);
              setActiveSection('affiliates');
            }}
          />
        ) : activeSection === 'clicksTracking' ? (
          <AdminClicksTrackingPanel
            linksOverview={linksOverview}
            loading={loadingLinksOverview}
            onRefresh={loadLinksOverview}
            onToggleLink={handleToggleAdminLink}
          />
        ) : activeSection === 'overview' ? (
          /* SECTION ACTIVE : VUE D'ENSEMBLE CONSOLIDÉE PARTIE 9 */
          <AdminProgramOverviewPanel
            adminEmail={adminEmail}
            adminId={adminId}
            overview={overview}
            linksOverview={linksOverview}
            part4Overview={part4Overview}
            configDraft={configDraft}
            onNavigateSection={(sec) => setActiveSection(sec)}
            onConfigUpdated={(nextCfg) => {
              setConfigDraft(nextCfg);
              loadPart4Overview();
            }}
            onFeedback={(type, msg) => {
              if (type === 'success') {
                setErrorMsg(null);
                setSuccessMsg(msg);
              } else {
                setSuccessMsg(null);
                setErrorMsg(msg);
              }
            }}
          />
        ) : activeSection === 'eligibleProducts' ? (
          /* SECTION ACTIVE : GESTION DES PRODUITS ÉLIGIBLES */
          <div className="space-y-5">
            <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between bg-brand-grey/50 p-4 rounded-2xl border border-brand-grey">
              <div className="relative flex-1">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/45"
                />
                <input
                  type="text"
                  value={offerSearch}
                  onChange={(e) => setOfferSearch(e.target.value)}
                  placeholder="Rechercher un produit, service ou abonnement..."
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:border-brand-green"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Tout le catalogue' },
                    { id: 'product', label: 'Produits & Ebooks' },
                    { id: 'service', label: 'Services' },
                    { id: 'subscription', label: 'Abonnements DOCS' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setOfferTypeFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                      offerTypeFilter === tab.id
                        ? 'bg-brand-navy text-white border-brand-navy'
                        : 'bg-white text-brand-navy/75 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {loadingPart4 ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-brand-navy/60">
                <Loader2 size={16} className="animate-spin text-brand-green" />
                Chargement du catalogue d&apos;offres...
              </div>
            ) : filteredOffers.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-brand-navy/60">
                Aucune offre ne correspond à votre recherche.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOffers.map((row) => {
                  const isEditing = editingOfferKey === row.key;
                  const isSaving = savingOfferKey === row.key;
                  return (
                    <div
                      key={row.key}
                      className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${
                        row.eligible
                          ? 'bg-white border-slate-200'
                          : 'bg-slate-50 border-slate-200/80 opacity-85'
                      }`}
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded-lg bg-brand-grey text-brand-navy text-[10px] font-bold uppercase">
                              {row.targetType === 'product'
                                ? 'Produit'
                                : row.targetType === 'service'
                                  ? 'Service'
                                  : 'Abonnement'}
                            </span>
                            <strong className="text-sm text-brand-navy">{row.targetName}</strong>
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${
                                row.eligible
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-red-50 text-red-700 border-red-200'
                              }`}
                            >
                              {row.eligible ? 'Éligible affiliation' : 'Exclu'}
                            </span>
                            {row.useCustomCommission && (
                              <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                Taux personnalisé
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-brand-navy/65 flex flex-wrap items-center gap-3">
                            <span>Catégorie : {row.category}</span>
                            <span>·</span>
                            <span>
                              Prix réel : <strong>{row.price.toLocaleString('fr-FR')} FCFA</strong>
                            </span>
                            <span>·</span>
                            <span>
                              Barème : <strong className="text-brand-green">{row.commissionLabel}</strong>
                            </span>
                            <span>·</span>
                            <span>
                              Ventes : <strong>{row.salesCount}</strong> (
                              {row.validatedCommissionFcfa.toLocaleString('fr-FR')} FCFA validés)
                            </span>
                            <span>·</span>
                            <span>
                              Affiliés promoteurs :{' '}
                              <strong>{(row.promotingAffiliates || []).length}</strong>
                            </span>
                          </div>
                          {row.promotionConditions && (
                            <div className="text-[11px] text-blue-900 bg-blue-50/80 border border-blue-200 px-2.5 py-1 rounded-lg">
                              <strong>Conditions de promotion :</strong> {row.promotionConditions}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {(row.promotingAffiliates || []).length > 0 && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setExpandedPromotingOfferKey(
                                  expandedPromotingOfferKey === row.key ? null : row.key
                                )
                              }
                              className="rounded-xl text-xs font-bold"
                            >
                              <Users size={13} className="mr-1" />
                              Promoteurs ({(row.promotingAffiliates || []).length})
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isSaving}
                            onClick={() =>
                              isEditing ? setEditingOfferKey(null) : handleOpenOfferEditor(row)
                            }
                            className="rounded-xl text-xs font-bold"
                          >
                            <BadgePercent size={13} className="mr-1" />
                            {isEditing ? 'Fermer' : 'Règle & conditions'}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isSaving}
                            onClick={() => handleToggleOfferEligible(row)}
                            className={`rounded-xl text-xs font-bold ${
                              row.eligible
                                ? 'border-red-200 text-red-700 hover:bg-red-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            {isSaving ? (
                              <Loader2 size={13} className="mr-1 animate-spin" />
                            ) : (
                              <Power size={13} className="mr-1" />
                            )}
                            {row.eligible ? 'Exclure' : 'Rendre éligible'}
                          </Button>
                        </div>
                      </div>

                      {expandedPromotingOfferKey === row.key &&
                        (row.promotingAffiliates || []).length > 0 && (
                          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                            <strong className="text-[11px] uppercase tracking-wider text-brand-navy/70 block">
                              Affiliés promouvant cette offre ({(row.promotingAffiliates || []).length})
                            </strong>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              {(row.promotingAffiliates || []).map((aff) => (
                                <div
                                  key={aff.affiliateId}
                                  className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <strong className="text-brand-navy block truncate">
                                      {aff.fullName}
                                    </strong>
                                    <span className="text-[10px] text-brand-navy/60">
                                      {aff.referralCode}
                                    </span>
                                  </div>
                                  <div className="text-right text-[10px] text-brand-navy/70 shrink-0">
                                    <div>{aff.clicksCount} clics</div>
                                    <div>{aff.salesCount} vente(s)</div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                      {isEditing && (
                        <div className="p-4 rounded-xl bg-brand-grey/50 border border-slate-200 space-y-3 text-xs">
                          <label className="flex items-center gap-2 font-bold text-brand-navy cursor-pointer">
                            <input
                              type="checkbox"
                              checked={offerOverrideEnabled}
                              onChange={(e) => setOfferOverrideEnabled(e.target.checked)}
                              className="h-4 w-4 rounded border-slate-300 text-brand-green"
                            />
                            <span>
                              Appliquer un barème spécifique à cette offre (sinon barème global par type)
                            </span>
                          </label>

                          {offerOverrideEnabled && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block font-bold text-brand-navy/75 mb-1">
                                  Mode de calcul
                                </label>
                                <select
                                  value={offerOverrideMode}
                                  onChange={(e) =>
                                    setOfferOverrideMode(e.target.value as AffiliateCommissionMode)
                                  }
                                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200"
                                >
                                  <option value="percentage">Pourcentage (%)</option>
                                  <option value="fixed">Montant fixe (FCFA)</option>
                                </select>
                              </div>
                              <div>
                                <label className="block font-bold text-brand-navy/75 mb-1">
                                  {offerOverrideMode === 'percentage'
                                    ? 'Taux (%)'
                                    : 'Montant fixe (FCFA)'}
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={offerOverrideMode === 'percentage' ? 90 : undefined}
                                  step={offerOverrideMode === 'percentage' ? 1 : 100}
                                  value={offerOverrideValue}
                                  onChange={(e) => setOfferOverrideValue(e.target.value)}
                                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200"
                                />
                              </div>
                            </div>
                          )}

                          <div>
                            <label className="block font-bold text-brand-navy/75 mb-1">
                              Conditions ou consignes de promotion (optionnel)
                            </label>
                            <textarea
                              rows={2}
                              value={offerPromotionConditions}
                              onChange={(e) => setOfferPromotionConditions(e.target.value)}
                              placeholder="Ex. : Présenter l'offre sans promesse financière exagérée..."
                              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200"
                            />
                          </div>

                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setEditingOfferKey(null)}
                              className="rounded-xl text-xs"
                            >
                              Annuler
                            </Button>
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={isSaving}
                              onClick={() => handleSaveOfferCustomRule(row)}
                              className="rounded-xl text-xs font-bold"
                            >
                              {isSaving && <Loader2 size={13} className="mr-1 animate-spin" />}
                              Enregistrer
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeSection === 'commissionConfig' ? (
          /* SECTION ACTIVE : CONFIGURATION DES COMMISSIONS */
          <form onSubmit={handleSaveConfig} className="space-y-6">
            {!configDraft ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-brand-navy/60">
                <Loader2 size={16} className="animate-spin text-brand-green" />
                Chargement de la configuration...
              </div>
            ) : (
              <>
                {/* GOUVERNANCE GÉNÉRALE DU PROGRAMME (PARTIE 9) */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 text-xs">
                  <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy/75">
                    Statut global et règles du programme SANDRINO AFFILIATION
                  </h4>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label className="p-3.5 rounded-xl bg-white border border-slate-200 flex items-start gap-2.5 cursor-pointer text-brand-navy">
                      <input
                        type="checkbox"
                        checked={configDraft.programEnabled !== false}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            programEnabled: e.target.checked,
                          })
                        }
                        className="h-4 w-4 mt-0.5 rounded border-slate-300 text-brand-green"
                      />
                      <span>
                        <strong className="block">Programme SANDRINO AFFILIATION actif</strong>
                        <span className="text-[11px] text-brand-navy/60">
                          Décochez pour mettre le programme en pause temporaire côté membres.
                        </span>
                      </span>
                    </label>

                    <label className="p-3.5 rounded-xl bg-white border border-slate-200 flex items-start gap-2.5 cursor-pointer text-brand-navy">
                      <input
                        type="checkbox"
                        checked={configDraft.registrationsOpen !== false}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            registrationsOpen: e.target.checked,
                          })
                        }
                        className="h-4 w-4 mt-0.5 rounded border-slate-300 text-brand-green"
                      />
                      <span>
                        <strong className="block">Autoriser les nouvelles inscriptions affiliés</strong>
                        <span className="text-[11px] text-brand-navy/60">
                          Décochez pour fermer temporairement le dépôt de nouvelles candidatures.
                        </span>
                      </span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-brand-navy/75 mb-1">
                        Critères d&apos;acceptation (affichés aux candidats)
                      </label>
                      <textarea
                        rows={3}
                        value={configDraft.acceptanceCriteriaText || ''}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            acceptanceCriteriaText: e.target.value,
                          })
                        }
                        placeholder="Précisez les critères d'acceptation des candidatures..."
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-brand-navy/75 mb-1">
                        Conditions générales du programme (affichées aux affiliés)
                      </label>
                      <textarea
                        rows={3}
                        value={configDraft.programTermsText || ''}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            programTermsText: e.target.value,
                          })
                        }
                        placeholder="Définissez les conditions officielles du programme d'affiliation..."
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <label className="block text-xs font-black uppercase tracking-wider text-brand-navy/70">
                      Mode de calcul global par défaut
                    </label>
                    <select
                      value={configDraft.defaultCommissionMode}
                      onChange={(e) =>
                        setConfigDraft({
                          ...configDraft,
                          defaultCommissionMode: e.target.value as AffiliateCommissionMode,
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-brand-navy"
                    >
                      <option value="percentage">Pourcentage du prix réel (%)</option>
                      <option value="fixed">Montant fixe par vente (FCFA)</option>
                    </select>
                    <p className="text-[11px] text-brand-navy/60">
                      Appliqué à toutes les offres éligibles sans règle personnalisée.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <label className="block text-xs font-black uppercase tracking-wider text-brand-navy/70">
                      Fenêtre d&apos;attribution (jours)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={configDraft.attributionWindowDays}
                      onChange={(e) =>
                        setConfigDraft({
                          ...configDraft,
                          attributionWindowDays: Number(e.target.value) || 30,
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-brand-navy"
                    />
                    <p className="text-[11px] text-brand-navy/60">
                      Durée de validité d&apos;un clic affilié avant la commande client.
                    </p>
                  </div>
                </div>

                {/* BARÈMES PAR CATÉGORIE */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                  <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy/75">
                    Taux en pourcentage (%) et montants fixes (FCFA) par type d&apos;offre
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                      <strong className="text-brand-navy block">Produits &amp; Ebooks</strong>
                      <div>
                        <label className="block text-[11px] text-brand-navy/65 mb-1">
                          Taux par défaut (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={90}
                          value={configDraft.productDefaultRate}
                          onChange={(e) =>
                            setConfigDraft({
                              ...configDraft,
                              productDefaultRate: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-brand-navy/65 mb-1">
                          Montant fixe par défaut (FCFA)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={100}
                          value={configDraft.productFixedAmountFcfa}
                          onChange={(e) =>
                            setConfigDraft({
                              ...configDraft,
                              productFixedAmountFcfa: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200"
                        />
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                      <strong className="text-brand-navy block">Services SANDRINO</strong>
                      <div>
                        <label className="block text-[11px] text-brand-navy/65 mb-1">
                          Taux par défaut (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={90}
                          value={configDraft.serviceDefaultRate}
                          onChange={(e) =>
                            setConfigDraft({
                              ...configDraft,
                              serviceDefaultRate: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-brand-navy/65 mb-1">
                          Montant fixe par défaut (FCFA)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={100}
                          value={configDraft.serviceFixedAmountFcfa}
                          onChange={(e) =>
                            setConfigDraft({
                              ...configDraft,
                              serviceFixedAmountFcfa: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200"
                        />
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                      <strong className="text-brand-navy block">Abonnements SANDRINO DOCS</strong>
                      <div>
                        <label className="block text-[11px] text-brand-navy/65 mb-1">
                          Taux par défaut (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={90}
                          value={configDraft.subscriptionDefaultRate}
                          onChange={(e) =>
                            setConfigDraft({
                              ...configDraft,
                              subscriptionDefaultRate: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-brand-navy/65 mb-1">
                          Montant fixe par défaut (FCFA)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={100}
                          value={configDraft.subscriptionFixedAmountFcfa}
                          onChange={(e) =>
                            setConfigDraft({
                              ...configDraft,
                              subscriptionFixedAmountFcfa: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <label className="block font-black uppercase tracking-wider text-brand-navy/70">
                      Délai de sécurité avant disponibilité (jours)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={configDraft.commissionSafetyDelayDays ?? 0}
                      onChange={(e) =>
                        setConfigDraft({
                          ...configDraft,
                          commissionSafetyDelayDays: Math.max(
                            0,
                            Math.min(90, Math.floor(Number(e.target.value) || 0))
                          ),
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 font-bold text-brand-navy"
                    />
                    <p className="text-[11px] text-brand-navy/60">
                      0 = disponible immédiatement après validation ; &gt;0 = reste « Validée » jusqu&apos;à expiration.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <label className="block font-black uppercase tracking-wider text-brand-navy/70">
                      Seuil minimum de retrait (FCFA — Partie 8)
                    </label>
                    <input
                      type="number"
                      min={500}
                      step={500}
                      value={configDraft.minWithdrawalAmountFcfa}
                      onChange={(e) =>
                        setConfigDraft({
                          ...configDraft,
                          minWithdrawalAmountFcfa: Number(e.target.value) || 2000,
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 font-bold text-brand-navy"
                    />
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center">
                    <label className="flex items-start gap-2.5 cursor-pointer text-brand-navy">
                      <input
                        type="checkbox"
                        checked={configDraft.autoValidateOnConfirmedPayment}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            autoValidateOnConfirmedPayment: e.target.checked,
                          })
                        }
                        className="h-4 w-4 mt-0.5 rounded border-slate-300 text-brand-green"
                      />
                      <span>
                        <strong className="block">
                          Validation automatique dès confirmation réelle du paiement
                        </strong>
                        <span className="text-[11px] text-brand-navy/65">
                          Sinon, la commission passe en « À valider » après paiement et attend votre approbation manuelle.
                        </span>
                      </span>
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-brand-navy/60">
                    {configDraft.updatedAt
                      ? `Dernière mise à jour : ${new Date(configDraft.updatedAt).toLocaleString(
                          'fr-FR'
                        )}`
                      : ''}
                  </span>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={savingConfig}
                    className="rounded-xl text-xs font-bold"
                  >
                    {savingConfig && <Loader2 size={14} className="mr-1.5 animate-spin" />}
                    Enregistrer le barème
                  </Button>
                </div>

                {/* HISTORIQUE DATÉ DES MODIFICATIONS DE RÈGLES & BARÈMES */}
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy/75 flex items-center gap-1.5">
                      <History size={14} className="text-brand-green" />
                      Historique des modifications de barèmes et règles (
                      {(part4Overview?.ruleHistory || []).length})
                    </h4>
                    <span className="text-[11px] text-brand-navy/55">
                      Les ventes passées conservent leur instantané de règle figé
                    </span>
                  </div>
                  {!part4Overview || (part4Overview.ruleHistory || []).length === 0 ? (
                    <p className="text-xs text-brand-navy/55">
                      Aucune modification de règle enregistrée pour le moment.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {part4Overview.ruleHistory.slice(0, 30).map((rh) => (
                        <div
                          key={rh.id}
                          className="p-3 rounded-xl bg-white border border-slate-200 text-[11px] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-brand-navy">{rh.targetLabel}</strong>
                            <span className="text-[10px] text-brand-navy/55">
                              {new Date(rh.createdAt).toLocaleString('fr-FR')}
                            </span>
                          </div>
                          <div className="text-brand-navy/70">
                            <span className="line-through text-slate-400 mr-1.5">
                              {rh.previousSummary}
                            </span>
                            → <strong className="text-emerald-800">{rh.newSummary}</strong>
                          </div>
                          <div className="text-[10px] text-brand-navy/50">
                            Modifié par : {rh.adminEmail}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </form>
        ) : activeSection === 'attributedSales' ? (
          /* SECTION ACTIVE : SUIVI DES VENTES AFFILIÉES (PARTIE 5) */
          <div className="space-y-5">
            <div className="bg-brand-grey/50 p-4 rounded-2xl border border-brand-grey space-y-3">
              <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
                <div className="relative flex-1">
                  <Search
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/45"
                  />
                  <input
                    type="text"
                    value={salesSearch}
                    onChange={(e) => setSalesSearch(e.target.value)}
                    placeholder="Rechercher par n° commande, affilié, code ou produit/service..."
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:border-brand-green"
                  />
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
                      onClick={() => setSalesPeriod(p.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                        salesPeriod === p.id
                          ? 'bg-brand-navy text-white border-brand-navy'
                          : 'bg-white text-brand-navy/75 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {salesPeriod === 'custom' && (
                <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                  <label className="flex items-center gap-1.5">
                    <span className="font-bold text-brand-navy/70">Du :</span>
                    <input
                      type="date"
                      value={salesDateFrom}
                      onChange={(e) => setSalesDateFrom(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span className="font-bold text-brand-navy/70">Au :</span>
                    <input
                      type="date"
                      value={salesDateTo}
                      onChange={(e) => setSalesDateTo(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                    />
                  </label>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `Toutes (${part4Overview?.stats.totalAttributedSales ?? 0})` },
                    { id: 'pending_payment', label: 'En attente paiement' },
                    { id: 'payment_declared', label: 'Paiement déclaré' },
                    { id: 'payment_verifying', label: 'En vérification' },
                    { id: 'paid', label: `Confirmées (${part4Overview?.stats.paidAttributedSales ?? 0})` },
                    { id: 'cancelled', label: 'Annulées' },
                    { id: 'refunded', label: 'Remboursées' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSalesPaymentFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                      salesPaymentFilter === tab.id
                        ? 'bg-brand-navy text-white border-brand-navy'
                        : 'bg-white text-brand-navy/75 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {loadingPart4 ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-brand-navy/60">
                <Loader2 size={16} className="animate-spin text-brand-green" />
                Chargement des ventes affiliées...
              </div>
            ) : filteredAttributedSales.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-brand-navy/60">
                Aucune vente affiliée ne correspond à vos filtres.
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className={`${selectedSale ? 'xl:col-span-7' : 'xl:col-span-12'} space-y-3`}>
                  {filteredAttributedSales.map((sale) => {
                    const ps: AffiliateOrderPaymentStatus =
                      sale.paymentStatus || 'pending_payment';
                    const badge =
                      ps === 'paid'
                        ? {
                            label: 'Paiement confirmé',
                            cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                          }
                        : ps === 'refunded'
                          ? {
                              label: 'Commande remboursée',
                              cls: 'bg-purple-50 text-purple-800 border-purple-200',
                            }
                          : ps === 'rejected' || ps === 'cancelled'
                            ? {
                                label: 'Commande annulée',
                                cls: 'bg-red-50 text-red-700 border-red-200',
                              }
                            : ps === 'payment_verifying'
                              ? {
                                  label: 'Paiement en vérification',
                                  cls: 'bg-blue-50 text-blue-800 border-blue-200',
                                }
                              : ps === 'payment_declared'
                                ? {
                                    label: 'Paiement déclaré',
                                    cls: 'bg-sky-50 text-sky-800 border-sky-200',
                                  }
                                : {
                                    label: 'En attente de paiement',
                                    cls: 'bg-amber-50 text-amber-800 border-amber-200',
                                  };
                    const isSelected = selectedSale?.id === sale.id;

                    return (
                      <div
                        key={sale.id}
                        className={`p-4 sm:p-5 rounded-2xl border space-y-2.5 transition-all ${
                          isSelected
                            ? 'bg-brand-grey/40 border-brand-navy shadow-sm'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-sm text-brand-navy">
                              Commande {sale.orderNumber}
                            </strong>
                            <span className="px-2 py-0.5 rounded-lg bg-brand-navy text-white text-[10px] font-bold">
                              {sale.referralCode}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-lg border text-[10px] font-bold ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-black text-brand-navy tabular-nums">
                              {(sale.totalAmount ?? 0).toLocaleString('fr-FR')} FCFA
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedSaleId(isSelected ? null : sale.id);
                                setSaleActionTargetStatus(null);
                                setSaleActionNote('');
                              }}
                              className="rounded-xl text-[11px]"
                            >
                              <Eye size={12} className="mr-1" />
                              Détails
                            </Button>
                          </div>
                        </div>

                        <div className="text-xs text-brand-navy/75">
                          <strong>Affilié :</strong> {sale.affiliateName} ({sale.affiliateEmail})
                          {sale.paymentMethod ? ` · ${sale.paymentMethod}` : ''}
                          {sale.transactionRef ? ` · Réf ${sale.transactionRef}` : ''}
                        </div>
                        <div className="text-xs text-brand-navy/70">
                          <strong>Offres commandées :</strong> {sale.itemsSummary || 'Offre SANDRINO'}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-brand-navy/60 pt-1 border-t border-slate-100">
                          <span>
                            Commissions associées :{' '}
                            <strong className="text-brand-navy">
                              {sale.commissionTotalFcfa.toLocaleString('fr-FR')} FCFA
                            </strong>{' '}
                            ({sale.commissionsCount} ligne(s))
                          </span>
                          <span>
                            Attribuée le {new Date(sale.attributedAt).toLocaleString('fr-FR')}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {selectedSale && (
                  <div className="xl:col-span-5">
                    <div className="p-5 sm:p-6 rounded-3xl bg-slate-50 border border-slate-200 space-y-4 sticky top-4">
                      <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50">
                            Détail attribution · #{selectedSale.id}
                          </span>
                          <h4 className="text-base font-black text-brand-navy mt-0.5">
                            Commande {selectedSale.orderNumber}
                          </h4>
                          <p className="text-[11px] text-brand-navy/60">
                            ID commande : {selectedSale.orderId}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedSaleId(null)}
                          className="text-xs font-bold text-brand-navy/60 hover:text-brand-navy"
                        >
                          Fermer
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <div className="p-3 rounded-xl bg-white border border-slate-200">
                          <span className="text-[10px] text-brand-navy/55 block">Code affilié</span>
                          <strong className="text-brand-navy">{selectedSale.referralCode}</strong>
                          <span className="block text-[10px] text-brand-navy/50">
                            ID : {selectedSale.affiliateCodeId || '—'}
                          </span>
                        </div>
                        <div className="p-3 rounded-xl bg-white border border-slate-200">
                          <span className="text-[10px] text-brand-navy/55 block">Lien suivi</span>
                          <strong className="text-brand-navy break-all">{selectedSale.linkId}</strong>
                        </div>
                        <div className="p-3 rounded-xl bg-white border border-slate-200">
                          <span className="text-[10px] text-brand-navy/55 block">Clic initial</span>
                          <strong className="text-brand-navy">
                            {new Date(
                              selectedSale.initialClickAt || selectedSale.attributedAt
                            ).toLocaleString('fr-FR')}
                          </strong>
                        </div>
                        <div className="p-3 rounded-xl bg-white border border-slate-200">
                          <span className="text-[10px] text-brand-navy/55 block">Fenêtre active</span>
                          <strong className="text-brand-navy">
                            {selectedSale.attributionWindowDays} jours
                          </strong>
                        </div>
                        {(selectedSale.paymentMethod || selectedSale.transactionRef) && (
                          <div className="sm:col-span-2 p-3 rounded-xl bg-white border border-slate-200">
                            <span className="text-[10px] text-brand-navy/55 block">
                              Paiement Mobile Money
                            </span>
                            <strong className="text-brand-navy">
                              {selectedSale.paymentMethod || 'Mobile Money'}
                              {selectedSale.transactionRef
                                ? ` · Réf : ${selectedSale.transactionRef}`
                                : ''}
                            </strong>
                          </div>
                        )}
                        {(selectedSale.refundedAmount ?? 0) > 0 && (
                          <div className="sm:col-span-2 p-3 rounded-xl bg-purple-50 border border-purple-200 text-purple-900">
                            <span className="text-[10px] font-bold uppercase block">
                              Montant remboursé cumulé
                            </span>
                            <strong>
                              {(selectedSale.refundedAmount ?? 0).toLocaleString('fr-FR')} FCFA sur{' '}
                              {(selectedSale.totalAmount ?? 0).toLocaleString('fr-FR')} FCFA
                            </strong>
                          </div>
                        )}
                      </div>

                      {/* CONTRÔLES MANUELS DE VÉRIFICATION MOBILE MONEY */}
                      <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
                        <span className="text-[11px] font-black uppercase tracking-wider text-brand-navy/70 block">
                          Vérification manuelle Mobile Money
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {selectedSale.paymentStatus !== 'paid' &&
                            selectedSale.paymentStatus !== 'cancelled' &&
                            selectedSale.paymentStatus !== 'refunded' && (
                              <>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={updatingSaleOrderNumber === selectedSale.orderNumber}
                                  onClick={() =>
                                    handleUpdateSaleStatus(
                                      selectedSale.orderNumber,
                                      'payment_verifying'
                                    )
                                  }
                                  className="rounded-xl text-[11px] font-bold"
                                >
                                  Passer en vérification
                                </Button>
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  disabled={updatingSaleOrderNumber === selectedSale.orderNumber}
                                  onClick={() =>
                                    handleUpdateSaleStatus(selectedSale.orderNumber, 'paid')
                                  }
                                  className="rounded-xl text-[11px] font-bold"
                                >
                                  <CheckCircle2 size={12} className="mr-1" />
                                  Confirmer paiement
                                </Button>
                              </>
                            )}
                          {selectedSale.paymentStatus === 'paid' && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setPartialRefundOpen(!partialRefundOpen);
                                setSaleActionTargetStatus(null);
                                setPartialRefundAmount('');
                                setPartialRefundReason('');
                              }}
                              className="rounded-xl text-[11px] font-bold border-purple-200 text-purple-800 hover:bg-purple-50"
                            >
                              <RotateCcw size={12} className="mr-1" />
                              Remboursement partiel
                            </Button>
                          )}
                          {selectedSale.paymentStatus !== 'cancelled' &&
                            selectedSale.paymentStatus !== 'refunded' && (
                              <>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSaleActionTargetStatus('cancelled');
                                    setPartialRefundOpen(false);
                                    setSaleActionNote('');
                                  }}
                                  className="rounded-xl text-[11px] font-bold border-red-200 text-red-700 hover:bg-red-50"
                                >
                                  Annuler
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSaleActionTargetStatus('refunded');
                                    setPartialRefundOpen(false);
                                    setSaleActionNote('');
                                  }}
                                  className="rounded-xl text-[11px] font-bold border-purple-200 text-purple-700 hover:bg-purple-50"
                                >
                                  Rembourser (100%)
                                </Button>
                              </>
                            )}
                        </div>

                        {partialRefundOpen && (
                          <div className="p-3 rounded-xl bg-purple-50/70 border border-purple-200 space-y-2 text-xs">
                            <label className="block font-bold text-purple-900">
                              Montant du remboursement partiel (FCFA)
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={partialRefundAmount}
                              onChange={(e) => setPartialRefundAmount(e.target.value)}
                              placeholder="Ex. : 5000"
                              className="w-full px-3 py-2 rounded-xl bg-white border border-purple-200"
                            />
                            <input
                              type="text"
                              value={partialRefundReason}
                              onChange={(e) => setPartialRefundReason(e.target.value)}
                              placeholder="Motif obligatoire du remboursement partiel..."
                              className="w-full px-3 py-2 rounded-xl bg-white border border-purple-200"
                            />
                            <div className="flex justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setPartialRefundOpen(false)}
                                className="rounded-xl text-[11px]"
                              >
                                Fermer
                              </Button>
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={submittingPartialRefund}
                                onClick={() => handleApplyPartialRefund(selectedSale.orderNumber)}
                                className="rounded-xl text-[11px] font-bold"
                              >
                                {submittingPartialRefund && (
                                  <Loader2 size={12} className="mr-1 animate-spin" />
                                )}
                                Appliquer
                              </Button>
                            </div>
                          </div>
                        )}

                        {saleActionTargetStatus && (
                          <div className="p-3 rounded-xl bg-red-50/70 border border-red-200 space-y-2 text-xs">
                            <label className="block font-bold text-red-900">
                              Motif obligatoire (
                              {saleActionTargetStatus === 'refunded' ? 'Remboursement' : 'Annulation'}
                              )
                            </label>
                            <input
                              type="text"
                              value={saleActionNote}
                              onChange={(e) => setSaleActionNote(e.target.value)}
                              placeholder="Ex. : Transfert Mobile Money non reçu / remboursement client..."
                              className="w-full px-3 py-2 rounded-xl bg-white border border-red-200"
                            />
                            <div className="flex justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setSaleActionTargetStatus(null)}
                                className="rounded-xl text-[11px]"
                              >
                                Fermer
                              </Button>
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={updatingSaleOrderNumber === selectedSale.orderNumber}
                                onClick={() =>
                                  handleUpdateSaleStatus(
                                    selectedSale.orderNumber,
                                    saleActionTargetStatus,
                                    saleActionNote
                                  )
                                }
                                className="rounded-xl text-[11px] font-bold"
                              >
                                Confirmer
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* TIMELINE D'HISTORIQUE */}
                      <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2.5">
                        <span className="text-[11px] font-black uppercase tracking-wider text-brand-navy/70 block">
                          Journal des changements de statut
                        </span>
                        {!selectedSale.statusHistory || selectedSale.statusHistory.length === 0 ? (
                          <p className="text-[11px] text-brand-navy/55">
                            Statut initial : {selectedSale.paymentStatus || 'payment_declared'} (
                            {new Date(selectedSale.attributedAt).toLocaleString('fr-FR')})
                          </p>
                        ) : (
                          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                            {selectedSale.statusHistory.map((h) => (
                              <div
                                key={h.id}
                                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] space-y-0.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <strong className="text-brand-navy">
                                    {h.previousStatus ? `${h.previousStatus} → ` : ''}
                                    {h.newStatus}
                                  </strong>
                                  <span className="text-[10px] text-brand-navy/55">
                                    {new Date(h.createdAt).toLocaleString('fr-FR')}
                                  </span>
                                </div>
                                {h.note && <div className="text-brand-navy/75">{h.note}</div>}
                                <div className="text-[10px] text-brand-navy/50">
                                  Acteur : {h.actorRole}
                                  {h.actorEmail ? ` (${h.actorEmail})` : ''}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : activeSection === 'commissionValidation' ? (
          /* SECTION ACTIVE : PARTIE 6 — GESTION DES COMMISSIONS */
          <div className="space-y-5">
            {/* TOTAUX GLOBAUX */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                {
                  label: 'Total généré',
                  val: `${(part4Overview?.walletSummary?.totalGeneratedFcfa ?? 0).toLocaleString('fr-FR')} FCFA`,
                  tone: 'text-brand-navy',
                },
                {
                  label: 'À valider',
                  val: `${(part4Overview?.stats.awaitingValidationCommissionsFcfa ?? 0).toLocaleString('fr-FR')} FCFA`,
                  tone: 'text-blue-700',
                },
                {
                  label: 'Validées (délai)',
                  val: `${(part4Overview?.stats.validatedCommissionsFcfa ?? 0).toLocaleString('fr-FR')} FCFA`,
                  tone: 'text-teal-700',
                },
                {
                  label: 'Disponibles',
                  val: `${(part4Overview?.stats.availableCommissionsFcfa ?? 0).toLocaleString('fr-FR')} FCFA`,
                  tone: 'text-emerald-700',
                },
                {
                  label: 'Payées',
                  val: `${(part4Overview?.stats.paidCommissionsFcfa ?? 0).toLocaleString('fr-FR')} FCFA`,
                  tone: 'text-slate-700',
                },
                {
                  label: 'Ajustements',
                  val: `${(part4Overview?.stats.negativeAdjustmentsFcfa ?? 0).toLocaleString('fr-FR')} FCFA`,
                  tone: 'text-red-700',
                },
              ].map((st) => (
                <div key={st.label} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                    {st.label}
                  </span>
                  <span className={`text-sm sm:text-base font-black mt-1 block tabular-nums ${st.tone}`}>
                    {st.val}
                  </span>
                </div>
              ))}
            </div>

            {/* BARRE RECHERCHE, PÉRIODE, STATUTS & EXPORT CSV */}
            <div className="bg-brand-grey/50 p-4 rounded-2xl border border-brand-grey space-y-3">
              <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
                <div className="relative flex-1">
                  <Search
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/45"
                  />
                  <input
                    type="text"
                    value={commSearch}
                    onChange={(e) => setCommSearch(e.target.value)}
                    placeholder="Rechercher par ID, commande, affilié, e-mail, code ou offre..."
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:border-brand-green"
                  />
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
                      onClick={() => setCommPeriod(p.id)}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                        commPeriod === p.id
                          ? 'bg-brand-navy text-white border-brand-navy'
                          : 'bg-white text-brand-navy/75 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleExportCommissionsCsv}
                    disabled={filteredCommissions.length === 0}
                    className="rounded-xl text-[11px] font-bold bg-white ml-1"
                  >
                    <Download size={12} className="mr-1" />
                    Exporter CSV
                  </Button>
                </div>
              </div>

              {commPeriod === 'custom' && (
                <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                  <label className="flex items-center gap-1.5">
                    <span className="font-bold text-brand-navy/70">Du :</span>
                    <input
                      type="date"
                      value={commDateFrom}
                      onChange={(e) => setCommDateFrom(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span className="font-bold text-brand-navy/70">Au :</span>
                    <input
                      type="date"
                      value={commDateTo}
                      onChange={(e) => setCommDateTo(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                    />
                  </label>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Toutes' },
                    { id: 'awaiting_validation', label: 'À valider' },
                    { id: 'validated', label: 'Validées (délai)' },
                    { id: 'available', label: 'Disponibles' },
                    { id: 'withdrawing', label: 'En retrait' },
                    { id: 'paid', label: 'Payées' },
                    { id: 'cancelled', label: 'Annulées' },
                    { id: 'cancelled_refund', label: 'Remboursées' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCommStatusFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                      commStatusFilter === tab.id
                        ? 'bg-brand-navy text-white border-brand-navy'
                        : 'bg-white text-brand-navy/75 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {loadingPart4 ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-brand-navy/60">
                <Loader2 size={16} className="animate-spin text-brand-green" />
                Chargement des commissions...
              </div>
            ) : filteredCommissions.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-brand-navy/60">
                Aucune commission trouvée pour ce filtre.
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className={`${selectedCommission ? 'xl:col-span-7' : 'xl:col-span-12'} space-y-3`}>
                  {filteredCommissions.map((comm) => {
                    const canApprove =
                      comm.paymentConfirmed && comm.status === 'awaiting_validation';
                    const canRelease = comm.status === 'validated';
                    const canCorrect =
                      comm.status !== 'cancelled' &&
                      comm.status !== 'cancelled_refund' &&
                      comm.status !== 'rejected';
                    const canCancel =
                      comm.status !== 'paid' &&
                      comm.status !== 'cancelled' &&
                      comm.status !== 'cancelled_refund' &&
                      comm.status !== 'rejected';
                    const isBusy = reviewingCommId === comm.id;
                    const isSelected = selectedCommission?.id === comm.id;
                    const wasModified =
                      typeof comm.originalCommissionAmount === 'number' &&
                      comm.originalCommissionAmount !== comm.commissionAmount;

                    const statusChip =
                      comm.status === 'available'
                        ? {
                            label: 'Disponible',
                            cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                          }
                        : comm.status === 'validated'
                          ? {
                              label: 'Validée (délai)',
                              cls: 'bg-teal-50 text-teal-800 border-teal-200',
                            }
                          : comm.status === 'withdrawing'
                            ? {
                                label: 'En retrait',
                                cls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
                              }
                            : comm.status === 'paid'
                              ? {
                                  label: 'Payée',
                                  cls: 'bg-slate-800 text-white border-slate-800',
                                }
                              : comm.status === 'awaiting_validation'
                                ? {
                                    label: 'À valider',
                                    cls: 'bg-blue-50 text-blue-800 border-blue-200',
                                  }
                                : comm.status === 'cancelled_refund'
                                  ? {
                                      label: 'Remboursée',
                                      cls: 'bg-purple-50 text-purple-800 border-purple-200',
                                    }
                                  : comm.status === 'pending_payment'
                                    ? {
                                        label: 'Attente paiement',
                                        cls: 'bg-amber-50 text-amber-800 border-amber-200',
                                      }
                                    : comm.status === 'rejected'
                                      ? {
                                          label: 'Refusée',
                                          cls: 'bg-red-50 text-red-700 border-red-200',
                                        }
                                      : {
                                          label: 'Annulée',
                                          cls: 'bg-slate-100 text-slate-700 border-slate-300',
                                        };

                    return (
                      <div
                        key={comm.id}
                        className={`p-4 sm:p-5 rounded-2xl border space-y-3 transition-all ${
                          isSelected
                            ? 'bg-brand-grey/40 border-brand-navy shadow-sm'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <strong className="text-sm text-brand-navy">{comm.targetName}</strong>
                              <span
                                className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${statusChip.cls}`}
                              >
                                {statusChip.label}
                              </span>
                              <span className="px-2 py-0.5 rounded-lg bg-brand-grey text-brand-navy text-[10px] font-bold">
                                {comm.orderNumber} · {comm.referralCode}
                              </span>
                            </div>
                            <div className="text-[11px] text-brand-navy/65">
                              Affilié : <strong>{comm.affiliateName}</strong> ({comm.affiliateEmail}) ·
                              Base : {comm.orderAmount.toLocaleString('fr-FR')} FCFA · Barème :{' '}
                              {comm.commissionMode === 'percentage'
                                ? `${comm.commissionRateOrFixed}%`
                                : `${comm.commissionRateOrFixed.toLocaleString('fr-FR')} FCFA fixe`}
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="text-right">
                              {wasModified && (
                                <span className="block text-[10px] text-slate-400 line-through tabular-nums">
                                  {comm.originalCommissionAmount?.toLocaleString('fr-FR')} FCFA
                                </span>
                              )}
                              <strong className="text-base font-black text-emerald-700 tabular-nums">
                                {comm.commissionAmount.toLocaleString('fr-FR')} FCFA
                              </strong>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setSelectedCommissionId(isSelected ? null : comm.id)
                              }
                              className="rounded-xl text-[11px]"
                            >
                              <Eye size={12} className="mr-1" />
                              Détails
                            </Button>
                          </div>
                        </div>

                        {!comm.paymentConfirmed &&
                          comm.status !== 'cancelled' &&
                          comm.status !== 'cancelled_refund' &&
                          comm.status !== 'rejected' && (
                            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-center gap-2">
                              <Clock size={14} className="shrink-0" />
                              <span>
                                Paiement client non confirmé — validation bloquée jusqu&apos;à confirmation réelle.
                              </span>
                            </div>
                          )}

                        {comm.rejectionReason && (
                          <div className="text-[11px] text-red-700 font-medium">
                            Motif : {comm.rejectionReason}
                          </div>
                        )}

                        {(canApprove || canRelease || canCorrect || canCancel) && (
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                            {canApprove && (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => handleReviewCommission(comm, 'approve')}
                                className="rounded-xl text-xs font-bold"
                              >
                                {isBusy ? (
                                  <Loader2 size={13} className="mr-1 animate-spin" />
                                ) : (
                                  <CheckCircle2 size={13} className="mr-1" />
                                )}
                                Valider
                              </Button>
                            )}

                            {canRelease && (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => handleReviewCommission(comm, 'release')}
                                className="rounded-xl text-xs font-bold"
                              >
                                <CheckCircle2 size={13} className="mr-1" />
                                Débloquer
                              </Button>
                            )}

                            {canCorrect && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => {
                                  if (correctingCommissionId === comm.id) {
                                    setCorrectingCommissionId(null);
                                  } else {
                                    setCorrectingCommissionId(comm.id);
                                    setRejectingCommissionId(null);
                                    setCommCorrectAmount(String(comm.commissionAmount));
                                    setCommCorrectReason('');
                                  }
                                }}
                                className="rounded-xl text-xs font-bold"
                              >
                                <Pencil size={12} className="mr-1" />
                                Corriger
                              </Button>
                            )}

                            {canCancel && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => {
                                  setRejectingCommissionId(
                                    rejectingCommissionId === comm.id ? null : comm.id
                                  );
                                  setCorrectingCommissionId(null);
                                  setCommRejectReason('');
                                }}
                                className="rounded-xl text-xs font-bold border-red-200 text-red-700 hover:bg-red-50"
                              >
                                <XCircle size={13} className="mr-1" />
                                Refuser / Annuler
                              </Button>
                            )}
                          </div>
                        )}

                        {correctingCommissionId === comm.id && (
                          <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2 text-xs">
                            <label className="block font-bold text-amber-900">
                              Correction manuelle du montant (FCFA)
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                type="number"
                                min={0}
                                value={commCorrectAmount}
                                onChange={(e) => setCommCorrectAmount(e.target.value)}
                                placeholder="Nouveau montant FCFA"
                                className="px-3 py-2 rounded-xl bg-white border border-amber-200 font-bold"
                              />
                              <input
                                type="text"
                                value={commCorrectReason}
                                onChange={(e) => setCommCorrectReason(e.target.value)}
                                placeholder="Motif obligatoire de la correction..."
                                className="sm:col-span-2 px-3 py-2 rounded-xl bg-white border border-amber-200"
                              />
                            </div>
                            {comm.status === 'paid' && (
                              <p className="text-[11px] text-amber-900">
                                Commission déjà payée : l&apos;historique du versement est préservé et toute baisse génère une retenue au grand livre.
                              </p>
                            )}
                            <div className="flex justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setCorrectingCommissionId(null)}
                                className="rounded-xl text-xs"
                              >
                                Fermer
                              </Button>
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => handleCorrectCommission(comm)}
                                className="rounded-xl text-xs font-bold"
                              >
                                Appliquer la correction
                              </Button>
                            </div>
                          </div>
                        )}

                        {rejectingCommissionId === comm.id && (
                          <div className="p-3.5 rounded-xl bg-red-50/60 border border-red-200 space-y-2 text-xs">
                            <label className="block font-bold text-red-800">
                              Motif obligatoire du refus / de l&apos;annulation
                            </label>
                            <input
                              type="text"
                              value={commRejectReason}
                              onChange={(e) => setCommRejectReason(e.target.value)}
                              placeholder="Ex. : Commande annulée, paiement non reçu ou irrégularité..."
                              className="w-full px-3 py-2 rounded-xl bg-white border border-red-200"
                            />
                            <div className="flex justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setRejectingCommissionId(null)}
                                className="rounded-xl text-xs"
                              >
                                Fermer
                              </Button>
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => handleReviewCommission(comm, 'cancel')}
                                className="rounded-xl text-xs font-bold"
                              >
                                Confirmer l&apos;annulation
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {selectedCommission && (
                  <div className="xl:col-span-5">
                    <div className="p-5 sm:p-6 rounded-3xl bg-slate-50 border border-slate-200 space-y-4 sticky top-4">
                      <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50">
                            Détail commission · #{selectedCommission.id}
                          </span>
                          <h4 className="text-base font-black text-brand-navy mt-0.5">
                            {selectedCommission.targetName}
                          </h4>
                          <p className="text-[11px] text-brand-navy/60">
                            Commande {selectedCommission.orderNumber} (
                            {selectedCommission.orderPaymentStatus || 'paid'})
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedCommissionId(null)}
                          className="text-xs font-bold text-brand-navy/60 hover:text-brand-navy"
                        >
                          Fermer
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <div className="p-3 rounded-xl bg-white border border-slate-200">
                          <span className="text-[10px] text-brand-navy/55 block">Affilié</span>
                          <strong className="text-brand-navy">
                            {selectedCommission.affiliateName}
                          </strong>
                          <span className="block text-[10px] text-brand-navy/55 truncate">
                            {selectedCommission.referralCode} · {selectedCommission.affiliateEmail}
                          </span>
                        </div>
                        <div className="p-3 rounded-xl bg-white border border-slate-200">
                          <span className="text-[10px] text-brand-navy/55 block">Règle figée</span>
                          <strong className="text-brand-navy">
                            {selectedCommission.commissionMode === 'percentage'
                              ? `${selectedCommission.commissionRateOrFixed}%`
                              : `${selectedCommission.commissionRateOrFixed.toLocaleString('fr-FR')} FCFA fixe`}
                          </strong>
                          <span className="block text-[10px] text-brand-navy/55">
                            Base : {selectedCommission.orderAmount.toLocaleString('fr-FR')} FCFA
                          </span>
                        </div>
                        <div className="p-3 rounded-xl bg-white border border-slate-200">
                          <span className="text-[10px] text-brand-navy/55 block">Montant net</span>
                          <strong className="text-emerald-700">
                            {selectedCommission.commissionAmount.toLocaleString('fr-FR')} FCFA
                          </strong>
                          {typeof selectedCommission.originalCommissionAmount === 'number' &&
                            selectedCommission.originalCommissionAmount !==
                              selectedCommission.commissionAmount && (
                              <span className="block text-[10px] text-brand-navy/50">
                                Initial :{' '}
                                {selectedCommission.originalCommissionAmount.toLocaleString('fr-FR')}{' '}
                                FCFA
                              </span>
                            )}
                        </div>
                        <div className="p-3 rounded-xl bg-white border border-slate-200">
                          <span className="text-[10px] text-brand-navy/55 block">
                            Disponibilité / Validation
                          </span>
                          <strong className="text-brand-navy">
                            {selectedCommission.availableAt
                              ? new Date(selectedCommission.availableAt).toLocaleDateString('fr-FR')
                              : 'En attente'}
                          </strong>
                          {selectedCommission.validatedBy && (
                            <span className="block text-[10px] text-brand-navy/55 truncate">
                              Par {selectedCommission.validatedBy}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2.5">
                        <span className="text-[11px] font-black uppercase tracking-wider text-brand-navy/70 block">
                          Journal d&apos;audit de la commission
                        </span>
                        {!selectedCommission.auditHistory ||
                        selectedCommission.auditHistory.length === 0 ? (
                          <p className="text-[11px] text-brand-navy/55">
                            Créée le{' '}
                            {new Date(selectedCommission.createdAt).toLocaleString('fr-FR')}
                          </p>
                        ) : (
                          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                            {selectedCommission.auditHistory.map((ev) => (
                              <div
                                key={ev.id}
                                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] space-y-0.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <strong className="text-brand-navy">
                                    {ev.previousStatus ? `${ev.previousStatus} → ` : ''}
                                    {ev.newStatus} ({ev.newAmountFcfa.toLocaleString('fr-FR')} FCFA)
                                  </strong>
                                  <span className="text-[10px] text-brand-navy/55">
                                    {new Date(ev.createdAt).toLocaleString('fr-FR')}
                                  </span>
                                </div>
                                {ev.reason && (
                                  <div className="text-brand-navy/75">{ev.reason}</div>
                                )}
                                <div className="text-[10px] text-brand-navy/50">
                                  {ev.actorRole === 'admin' ? 'Admin' : 'Système'}
                                  {ev.actorEmail ? ` (${ev.actorEmail})` : ''}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {part4Overview && (part4Overview.adjustments || []).length > 0 && (
              <div className="p-5 rounded-2xl bg-red-50/70 border border-red-200 space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-red-900 flex items-center gap-1.5">
                  <ShieldAlert size={14} className="text-red-600" />
                  Grand livre des régularisations ({part4Overview.adjustments.length})
                </h4>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {part4Overview.adjustments.map((adj) => (
                    <div
                      key={adj.id}
                      className="p-3 rounded-xl bg-white border border-red-200/80 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <strong className="text-brand-navy">
                          {adj.targetName} ({adj.orderNumber})
                        </strong>
                        <p className="text-[11px] text-brand-navy/70">{adj.reason}</p>
                      </div>
                      <strong className="text-red-700 tabular-nums shrink-0">
                        {adj.adjustmentAmountFcfa.toLocaleString('fr-FR')} FCFA
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : activeSection === 'programStats' ? (
          /* SECTION ACTIVE PARTIE 7 : STATISTIQUES AFFILIATION COMPLÈTES */
          <div className="space-y-6">
            {/* CONTRÔLES ADMINISTRATIFS DES FONCTIONNALITÉS PARTIE 7 */}
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-black text-brand-navy flex items-center gap-2">
                  <Settings size={15} className="text-brand-green" />
                  Options d&apos;affichage côté affiliés
                </h4>
                <p className="text-[11px] text-brand-navy/60 mt-0.5">
                  Activez ou désactivez à tout moment les objectifs personnels (motivationnels) et le classement public dans l&apos;espace membre.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={togglingFeature === 'goals'}
                  onClick={async () => {
                    setTogglingFeature('goals');
                    setErrorMsg(null);
                    try {
                      const nextVal = !(
                        part7Overview?.config.personalGoalsEnabled ??
                        configDraft?.personalGoalsEnabled ??
                        true
                      );
                      const saved = await affiliationService.updateAdminConfig(adminEmail, {
                        personalGoalsEnabled: nextVal,
                      });
                      setConfigDraft(saved);
                      await loadPart7Overview();
                      setSuccessMsg(
                        nextVal
                          ? 'Objectifs personnels activés pour les affiliés.'
                          : 'Objectifs personnels désactivés pour les affiliés.'
                      );
                    } catch (err: any) {
                      setErrorMsg(err?.message || 'Modification impossible.');
                    } finally {
                      setTogglingFeature(null);
                    }
                  }}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
                    (part7Overview?.config.personalGoalsEnabled ?? true)
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <Target size={14} />
                  Objectifs personnels :{' '}
                  {(part7Overview?.config.personalGoalsEnabled ?? true) ? 'Activés' : 'Désactivés'}
                </button>

                <button
                  type="button"
                  disabled={togglingFeature === 'leaderboard'}
                  onClick={async () => {
                    setTogglingFeature('leaderboard');
                    setErrorMsg(null);
                    try {
                      const nextVal = !(
                        part7Overview?.config.publicLeaderboardEnabled ??
                        configDraft?.publicLeaderboardEnabled ??
                        true
                      );
                      const saved = await affiliationService.updateAdminConfig(adminEmail, {
                        publicLeaderboardEnabled: nextVal,
                      });
                      setConfigDraft(saved);
                      await loadPart7Overview();
                      setSuccessMsg(
                        nextVal
                          ? 'Classement public des affiliés activé.'
                          : 'Classement public des affiliés masqué côté membres.'
                      );
                    } catch (err: any) {
                      setErrorMsg(err?.message || 'Modification impossible.');
                    } finally {
                      setTogglingFeature(null);
                    }
                  }}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
                    (part7Overview?.config.publicLeaderboardEnabled ?? true)
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  <Trophy size={14} />
                  Classement public :{' '}
                  {(part7Overview?.config.publicLeaderboardEnabled ?? true)
                    ? 'Activé'
                    : 'Masqué'}
                </button>
              </div>
            </div>

            {/* COMPTEURS GLOBAUX DES AFFILIÉS & ACTIVITÉ PÉRIODE */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                {
                  label: 'Affiliés inscrits',
                  val: String(part7Overview?.counts.totalAffiliates ?? overview.counts.total),
                  sub: `${part7Overview?.counts.activeAffiliates ?? overview.counts.active} actif(s) · ${part7Overview?.counts.suspendedAffiliates ?? overview.counts.suspended} suspendu(s)`,
                  tone: 'text-brand-navy',
                },
                {
                  label: 'Clics enregistrés',
                  val: String(part7Overview?.kpis.totalClicks ?? linksOverview?.stats.totalClicks ?? 0),
                  sub: `${part7Overview?.kpis.validClicks ?? 0} valides · ${part7Overview?.kpis.uniqueVisitorsCount ?? 0} visiteur(s)`,
                  tone: 'text-brand-navy',
                },
                {
                  label: 'Commandes / Ventes confirmées',
                  val: `${part7Overview?.kpis.confirmedSalesCount ?? 0} / ${
                    part7Overview?.kpis.attributedOrdersCount ?? 0
                  }`,
                  sub: `Conversion : ${part7Overview?.kpis.conversionRatePercent ?? 0}% · ${
                    part7Overview?.kpis.pendingPaymentOrdersCount ?? 0
                  } en attente`,
                  tone: 'text-brand-green',
                },
                {
                  label: 'CA affilié confirmé',
                  val: `${(part7Overview?.kpis.confirmedSalesVolumeFcfa ?? 0).toLocaleString(
                    'fr-FR'
                  )} FCFA`,
                  sub: `${part7Overview?.kpis.cancelledOrdersCount ?? 0} commande(s) annulée(s) / remb.`,
                  tone: 'text-emerald-700',
                },
              ].map((st) => (
                <div key={st.label} className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                    {st.label}
                  </span>
                  <span className={`text-lg font-black mt-1 block tabular-nums ${st.tone}`}>
                    {st.val}
                  </span>
                  <span className="text-[11px] text-brand-navy/60 block mt-0.5">{st.sub}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {[
                {
                  label: 'Commissions générées',
                  val: `${(part7Overview?.kpis.totalCommissionsGeneratedFcfa ?? 0).toLocaleString(
                    'fr-FR'
                  )} FCFA`,
                  tone: 'text-brand-navy',
                },
                {
                  label: 'En attente de validation',
                  val: `${(part7Overview?.kpis.awaitingValidationFcfa ?? 0).toLocaleString(
                    'fr-FR'
                  )} FCFA`,
                  tone: 'text-amber-700',
                },
                {
                  label: 'Validées (délai sécurité)',
                  val: `${(part7Overview?.kpis.validatedFcfa ?? 0).toLocaleString('fr-FR')} FCFA`,
                  tone: 'text-blue-700',
                },
                {
                  label: 'Disponibles (retrait)',
                  val: `${(part7Overview?.kpis.netWithdrawableFcfa ?? 0).toLocaleString(
                    'fr-FR'
                  )} FCFA`,
                  tone: 'text-emerald-700',
                },
                {
                  label: 'Déjà payées / Annulées',
                  val: `${(part7Overview?.kpis.paidFcfa ?? 0).toLocaleString('fr-FR')} / ${(
                    part7Overview?.kpis.cancelledCommissionsFcfa ?? 0
                  ).toLocaleString('fr-FR')} FCFA`,
                  tone: 'text-slate-700',
                },
              ].map((st) => (
                <div key={st.label} className="p-3.5 rounded-2xl bg-white border border-slate-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/55 block">
                    {st.label}
                  </span>
                  <span className={`text-sm sm:text-base font-black mt-1 block tabular-nums ${st.tone}`}>
                    {st.val}
                  </span>
                </div>
              ))}
            </div>

            {/* GRAPHIQUES GLOBAUX & FILTRES TEMPORELS */}
            <AffiliateChartsPanel
              title="Évolution globale du programme"
              subtitle="Clics, commandes attribuées, ventes confirmées et commissions générées sur la période."
              period={part7Period}
              granularity={part7Granularity}
              customStartDate={part7CustomStart}
              customEndDate={part7CustomEnd}
              onChangePeriod={(p) => {
                setPart7Period(p);
                if (p !== 'custom') {
                  loadPart7Overview({ period: p });
                }
              }}
              onChangeGranularity={(g) => {
                setPart7Granularity(g);
                loadPart7Overview({ granularity: g });
              }}
              onChangeCustomStartDate={setPart7CustomStart}
              onChangeCustomEndDate={setPart7CustomEnd}
              onApplyCustomRange={() => loadPart7Overview({ period: 'custom' })}
              onRefresh={() => loadPart7Overview()}
              loading={loadingPart7}
              hasAnyActivityInRange={Boolean(part7Overview?.hasAnyActivityInRange)}
              timeSeries={part7Overview?.timeSeries || []}
            />

            {/* CLASSEMENT DES AFFILIÉS & OFFRES PERFORMANTES */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy/80 flex items-center gap-1.5">
                    <Trophy size={14} className="text-amber-500" />
                    Classement des affiliés (ventes confirmées)
                  </h4>
                  <select
                    value={part7LeaderboardSort}
                    onChange={(e) => {
                      const nextSort = e.target.value as AffiliateLeaderboardSortBy;
                      setPart7LeaderboardSort(nextSort);
                      loadPart7Overview({ sortBy: nextSort });
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-brand-navy"
                  >
                    <option value="confirmed_sales_amount">Volume confirmé (FCFA)</option>
                    <option value="confirmed_sales_count">Nombre ventes confirmées</option>
                    <option value="commissions_generated">Commissions générées</option>
                  </select>
                </div>

                {!part7Overview || part7Overview.leaderboard.length === 0 ? (
                  <p className="text-xs text-brand-navy/55 py-3">
                    Aucune vente confirmée classée sur cette période.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                    {part7Overview.leaderboard.map((aff) => (
                      <button
                        type="button"
                        key={`${aff.rank}-${aff.referralCode}`}
                        onClick={() => {
                          if (aff.affiliateId) {
                            setPart7SelectedAffiliateId(aff.affiliateId);
                            loadPart7Overview({ affiliateId: aff.affiliateId });
                          }
                        }}
                        className="w-full text-left p-3 rounded-xl bg-white border border-slate-200 hover:border-brand-green/60 text-xs flex items-center justify-between gap-2 transition-colors"
                      >
                        <div>
                          <strong className="text-brand-navy">
                            #{aff.rank} · {aff.displayName}
                          </strong>
                          <div className="text-[11px] text-brand-navy/60">
                            {aff.referralCode} · {aff.confirmedSalesCount} vente(s) confirmée(s)
                          </div>
                        </div>
                        <div className="text-right tabular-nums">
                          <strong className="text-brand-navy block">
                            {aff.confirmedSalesVolumeFcfa.toLocaleString('fr-FR')} FCFA
                          </strong>
                          <span className="text-[10px] font-bold text-emerald-700">
                            {aff.commissionsGeneratedFcfa.toLocaleString('fr-FR')} FCFA comm.
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy/80 flex items-center gap-1.5">
                  <Award size={14} className="text-brand-green" />
                  Offres les plus performantes
                </h4>
                {!part7Overview || part7Overview.bestOffers.length === 0 ? (
                  <p className="text-xs text-brand-navy/55 py-3">
                    Aucune activité enregistrée sur les offres pour cette période.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                    {part7Overview.bestOffers.slice(0, 12).map((off) => (
                      <div
                        key={`${off.targetType}:${off.targetId}`}
                        className="p-3 rounded-xl bg-white border border-slate-200 text-xs flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <strong className="text-brand-navy block truncate">
                            {off.targetName}
                          </strong>
                          <div className="text-[11px] text-brand-navy/60">
                            {off.clicksCount} clics · {off.attributedOrdersCount} cmd ·{' '}
                            {off.confirmedSalesCount} confirmée(s)
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <strong className="text-brand-navy block">
                            {off.confirmedSalesVolumeFcfa.toLocaleString('fr-FR')} FCFA
                          </strong>
                          <span className="text-[10px] font-bold text-emerald-700">
                            {off.commissionsGeneratedFcfa.toLocaleString('fr-FR')} FCFA comm.
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* SUIVI DES PERFORMANCES INDIVIDUELLES PAR AFFILIÉ */}
            <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-black text-brand-navy flex items-center gap-2">
                    <Users size={16} className="text-brand-green" />
                    Performances individuelles des affiliés
                  </h4>
                  <p className="text-[11px] text-brand-navy/60">
                    Cliquez sur un affilié pour inspecter son détail complet sur la période sélectionnée.
                  </p>
                </div>
                <div className="relative">
                  <Search
                    size={13}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-brand-navy/40"
                  />
                  <input
                    type="text"
                    value={part7AffiliateSearch}
                    onChange={(e) => setPart7AffiliateSearch(e.target.value)}
                    placeholder="Rechercher un affilié ou code..."
                    className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-brand-navy"
                  />
                </div>
              </div>

              {part7Overview?.selectedAffiliateDetail && (
                <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong className="text-sm text-brand-navy">
                        Détail : {part7Overview.selectedAffiliateDetail.fullName}
                      </strong>
                      <span className="text-xs text-brand-navy/65 block">
                        {part7Overview.selectedAffiliateDetail.email} · Code{' '}
                        {part7Overview.selectedAffiliateDetail.referralCode || 'N/A'} (
                        {part7Overview.selectedAffiliateDetail.affiliateCodeId || 'N/A'})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPart7SelectedAffiliateId('');
                        loadPart7Overview({ affiliateId: '' });
                      }}
                      className="text-xs font-bold text-brand-navy/70 hover:text-brand-navy underline"
                    >
                      Fermer le détail
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                    {[
                      {
                        label: 'Clics / Visiteurs',
                        val: `${part7Overview.selectedAffiliateDetail.totalClicks} (${part7Overview.selectedAffiliateDetail.uniqueVisitorsCount} vis.)`,
                      },
                      {
                        label: 'Ventes confirmées',
                        val: `${part7Overview.selectedAffiliateDetail.confirmedSalesCount} / ${part7Overview.selectedAffiliateDetail.attributedOrdersCount}`,
                      },
                      {
                        label: 'Taux conversion',
                        val: `${part7Overview.selectedAffiliateDetail.conversionRatePercent}%`,
                      },
                      {
                        label: 'CA confirmé',
                        val: `${part7Overview.selectedAffiliateDetail.confirmedSalesVolumeFcfa.toLocaleString(
                          'fr-FR'
                        )} FCFA`,
                      },
                      {
                        label: 'Commissions générées',
                        val: `${part7Overview.selectedAffiliateDetail.totalCommissionsGeneratedFcfa.toLocaleString(
                          'fr-FR'
                        )} FCFA`,
                      },
                    ].map((it) => (
                      <div key={it.label} className="p-2.5 rounded-xl bg-white border border-emerald-200">
                        <span className="text-[10px] font-bold text-brand-navy/55 uppercase block">
                          {it.label}
                        </span>
                        <strong className="text-brand-navy tabular-nums">{it.val}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-brand-navy/55">
                      <th className="py-2 pr-3">Affilié</th>
                      <th className="py-2 px-2">Statut</th>
                      <th className="py-2 px-2 text-right">Clics</th>
                      <th className="py-2 px-2 text-right">Confirmées / Attr.</th>
                      <th className="py-2 px-2 text-right">Conv.</th>
                      <th className="py-2 px-2 text-right">CA confirmé</th>
                      <th className="py-2 px-2 text-right">Commissions</th>
                      <th className="py-2 pl-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(part7Overview?.affiliatesPerformance || [])
                      .filter((row) => {
                        const q = part7AffiliateSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          row.fullName.toLowerCase().includes(q) ||
                          row.email.toLowerCase().includes(q) ||
                          row.referralCode.toLowerCase().includes(q)
                        );
                      })
                      .map((row) => {
                        const badge = getAdminStatusBadge(row.status);
                        return (
                          <tr key={row.affiliateId} className="hover:bg-slate-50">
                            <td className="py-2.5 pr-3">
                              <strong className="text-brand-navy block">{row.fullName}</strong>
                              <span className="text-[11px] text-brand-navy/55">
                                {row.referralCode || 'Sans code'} · {row.email}
                              </span>
                            </td>
                            <td className="py-2.5 px-2">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-lg text-[10px] font-bold border ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </td>
                            <td className="py-2.5 px-2 text-right tabular-nums">{row.totalClicks}</td>
                            <td className="py-2.5 px-2 text-right tabular-nums font-semibold">
                              {row.confirmedSalesCount} / {row.attributedOrdersCount}
                            </td>
                            <td className="py-2.5 px-2 text-right tabular-nums">
                              {row.conversionRatePercent}%
                            </td>
                            <td className="py-2.5 px-2 text-right tabular-nums font-bold text-brand-navy">
                              {row.confirmedSalesVolumeFcfa.toLocaleString('fr-FR')} FCFA
                            </td>
                            <td className="py-2.5 px-2 text-right tabular-nums font-black text-emerald-700">
                              {row.totalCommissionsGeneratedFcfa.toLocaleString('fr-FR')} FCFA
                            </td>
                            <td className="py-2.5 pl-2 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setPart7SelectedAffiliateId(row.affiliateId);
                                  loadPart7Overview({ affiliateId: row.affiliateId });
                                }}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-brand-navy hover:bg-slate-50"
                              >
                                Inspecter
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : activeSection === 'activityLog' ? (
          <AdminActivityLogPanel adminEmail={adminEmail} />
        ) : (
          <AdminWithdrawalsPanel
            adminEmail={adminEmail}
            mode={activeSection === 'payoutHistory' ? 'payoutHistory' : 'withdrawals'}
            onUpdated={() => {
              loadPart4Overview();
              loadPart7Overview();
            }}
          />
        )}

        {/* RAPPEL SÉCURITÉ */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-start gap-3 text-xs text-brand-navy/75">
          <ShieldCheck size={17} className="text-brand-green shrink-0 mt-0.5" />
          <span>
            <strong>Sécurité et autorisations :</strong> l&apos;accès à cette section reste strictement réservé à l&apos;administrateur autorisé de SANDRINO. Toute activation, refus, suspension ou réactivation est journalisée avec identité et horodatage.
          </span>
        </div>
      </div>
    </div>
  );
};
