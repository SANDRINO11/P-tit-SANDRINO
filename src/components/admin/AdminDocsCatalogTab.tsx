import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Ban,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Edit3,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  FolderOpen,
  FolderPlus,
  History,
  LayoutDashboard,
  ListChecks,
  Loader2,
  Lock,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  AI_ASSISTANT_ACTIONS,
  AI_AVAILABLE_MODELS,
  AI_SMART_DOC_TYPES,
  AdminAiStatsPayload,
  AdminDocGenStats,
  AdminDocsActionCategory,
  AdminDocsDashboardPayload,
  AdminDocsLibraryItem,
  AdminDocsLibraryOverview,
  AdminPdfExportStats,
  AiAssistantActionId,
  AiAssistantTone,
  AiModelId,
  AiModuleConfig,
  AiThinkingChoice,
  CreditTransaction,
  CreditTransactionType,
  CustomDocFieldDef,
  CustomDocFieldType,
  DEFAULT_AI_MODULE_CONFIG,
  DOC_ACCENT_PALETTE,
  DocAccessLevel,
  DocCategory,
  DocFontChoice,
  DocIconKey,
  DocLibraryStatus,
  DocPresentationModel,
  DocsCatalogData,
  DocTemplate,
  MemberCreditAccount,
  Order,
  PaymentDeclaration,
  SubscriptionPlan,
  formatCreditsCount,
  formatDaysCount,
  normalizeSubscriptionPlan,
} from '../../types/sandrino';
import {
  DOC_ICON_OPTIONS,
  docsCatalogService,
  slugifyDocId,
} from '../../lib/docsCatalogService';
import { docGenerationService } from '../../lib/docGenerationService';
import { docPresentationService } from '../../lib/docPresentationService';
import { docPdfService, formatFileSizeLabel } from '../../lib/docPdfService';
import { docActivityService } from '../../lib/docActivityService';
import { docsAiService } from '../../lib/docsAiService';
import { getDefaultFieldsForTemplate } from '../../lib/docFormSchemas';
import { subscriptionService } from '../../lib/subscriptionService';
import { adminService, MemberProfile } from '../../lib/adminService';
import { DocIcon } from '../docs/DocIcon';
import { Button } from '../ui/Button';

interface AdminDocsCatalogTabProps {
  adminEmail: string;
  adminUser?: { id: string; email: string };
  members?: MemberProfile[];
  orders?: Order[];
  declarations?: PaymentDeclaration[];
  onReloadAdminData?: () => Promise<void>;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}

type DocsAdminSection =
  | 'dashboard'
  | 'members'
  | 'subscriptions'
  | 'credits'
  | 'documents'
  | 'templates'
  | 'ai'
  | 'finances'
  | 'logs';

const EMPTY_TEMPLATE_FORM = {
  originalId: '',
  id: '',
  name: '',
  categoryId: 'emploi-carriere',
  description: '',
  iconKey: 'file-text' as DocIconKey,
  isActive: true,
  accessLevel: 'all' as DocAccessLevel,
  sortOrder: 1,
};

const EMPTY_CATEGORY_FORM = {
  originalId: '',
  id: '',
  code: '',
  name: '',
  description: '',
  sortOrder: 1,
};

interface FinanceDocsRow {
  orderNumber: string;
  orderId: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  planName: string;
  planId?: string;
  amount: number;
  status: 'confirmed' | 'pending' | 'rejected';
  paymentMethod?: string;
  senderPhone?: string;
  transactionRef?: string;
  createdAt: string;
  declaration?: PaymentDeclaration;
}

export const AdminDocsCatalogTab = ({
  adminEmail,
  adminUser,
  members = [],
  orders = [],
  declarations = [],
  onReloadAdminData,
  onNotifySuccess,
  onNotifyError,
}: AdminDocsCatalogTabProps) => {
  const effectiveAdmin = useMemo(
    () => ({
      id: adminUser?.id || 'owner-admin-id',
      email: adminUser?.email || adminEmail || 'petitsandrino1@gmail.com',
    }),
    [adminUser, adminEmail]
  );

  const [section, setSection] = useState<DocsAdminSection>('dashboard');
  const [dashboard, setDashboard] = useState<AdminDocsDashboardPayload | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);

  // Catalogue, modèles & champs
  const [catalog, setCatalog] = useState<DocsCatalogData>(() =>
    docsCatalogService.getLocalCatalogSync()
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategoryId, setFilterCategoryId] = useState<string>('all');
  const [templateForm, setTemplateForm] = useState(EMPTY_TEMPLATE_FORM);
  const [editingCustomFields, setEditingCustomFields] = useState<CustomDocFieldDef[]>([]);
  const [showFieldsEditor, setShowFieldsEditor] = useState(false);
  const [categoryForm, setCategoryForm] = useState(EMPTY_CATEGORY_FORM);
  const [showCategoryPanel, setShowCategoryPanel] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateViewMode, setTemplateViewMode] = useState<'catalog' | 'presentations'>('catalog');

  const [presentationModels, setPresentationModels] = useState<DocPresentationModel[]>(() =>
    docPresentationService.getLocalModelsSync()
  );
  const [savingPresentations, setSavingPresentations] = useState(false);

  // Documents & Suivi IA / PDF
  const [docSubMode, setDocSubMode] = useState<'list' | 'ai_logs' | 'pdf_exports'>('list');
  const [libraryOverview, setLibraryOverview] = useState<AdminDocsLibraryOverview | null>(null);
  const [loadingLibrary, setLoadingLibrary] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');
  const [docStatusFilter, setDocStatusFilter] = useState<'all' | DocLibraryStatus>('all');
  const [docKindFilter, setDocKindFilter] = useState<'all' | 'generated_doc' | 'draft'>('all');
  const [docTypeFilter, setDocTypeFilter] = useState<string>('all');
  const [genStats, setGenStats] = useState<AdminDocGenStats | null>(null);
  const [pdfStats, setPdfStats] = useState<AdminPdfExportStats | null>(null);

  // Membres DOCS
  const [memberSearch, setMemberSearch] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState<
    'all' | 'active' | 'expired' | 'suspended'
  >('all');
  const [inspectedUserId, setInspectedUserId] = useState<string | null>(null);

  // Abonnements & Crédits actions
  const [subFilter, setSubFilter] = useState<
    'all' | 'free' | 'paid' | 'active' | 'expired' | 'suspended'
  >('all');
  const [subSearch, setSubSearch] = useState('');
  const [expandedSubUserId, setExpandedSubUserId] = useState<string | null>(null);
  const [extendDays, setExtendDays] = useState<number>(30);
  const [selectedPlanIdForAction, setSelectedPlanIdForAction] = useState<string>('docs-standard');
  const [actionReason, setActionReason] = useState<string>('');
  const [creditDelta, setCreditDelta] = useState<number>(1);
  const [creditReason, setCreditReason] = useState<string>('');
  const [creditTxFilter, setCreditTxFilter] = useState<
    'all' | 'consume' | 'manual' | 'subscription' | 'free'
  >('all');
  const [processingAction, setProcessingAction] = useState(false);

  // Configuration formules
  const [showPlanConfig, setShowPlanConfig] = useState(false);
  const [draftPlans, setDraftPlans] = useState<Record<string, SubscriptionPlan>>({});
  const [savingPlanId, setSavingPlanId] = useState<string | null>(null);
  const [newPlan, setNewPlan] = useState({
    name: '',
    price: 1000,
    credits: 10,
    validityDays: 30,
    description: '',
    isHighlighted: false,
  });
  const [showNewPlanForm, setShowNewPlanForm] = useState(false);

  // Finances DOCS
  const [financeFilter, setFinanceFilter] = useState<'all' | 'pending' | 'confirmed' | 'rejected'>(
    'all'
  );
  const [processingFinanceOrder, setProcessingFinanceOrder] = useState<string | null>(null);

  // Journal Admin
  const [logCategoryFilter, setLogCategoryFilter] = useState<'all' | AdminDocsActionCategory>('all');
  const [logSearch, setLogSearch] = useState('');

  // PARTIE 13 : IA & Paramètres Assistant IA
  const [aiStats, setAiStats] = useState<AdminAiStatsPayload | null>(null);
  const [draftAiConfig, setDraftAiConfig] = useState<AiModuleConfig>(DEFAULT_AI_MODULE_CONFIG);
  const [savingAiConfig, setSavingAiConfig] = useState(false);

  const loadAllDocsAdminData = async (silent = false) => {
    if (!silent) setLoadingDashboard(true);
    try {
      const secondaryPromise = Promise.all([
        docGenerationService.getAdminGenerationStats(effectiveAdmin.email).catch(() => null),
        docPdfService.getAdminPdfExportStats(effectiveAdmin.email).catch(() => null),
        docsAiService.getAdminAiStats(effectiveAdmin.email).catch(() => null),
      ]).then(([genData, pdfData, aiStatsData]) => {
        if (genData) setGenStats(genData);
        if (pdfData) setPdfStats(pdfData);
        if (aiStatsData) {
          setAiStats(aiStatsData);
          setDraftAiConfig(aiStatsData.config);
        }
      });

      const [dashData, subOverview, catalogData, modelsData] = await Promise.all([
        docActivityService.getAdminDocsFullDashboard(effectiveAdmin.email).catch(() => null),
        subscriptionService.getAdminSubscriptionsOverview(effectiveAdmin.email).catch(() => null),
        docsCatalogService.getCatalog().catch(() => null),
        docPresentationService.listModels().catch(() => null),
      ]);

      if (dashData || subOverview) {
        const mergedPlans =
          subOverview?.plans && subOverview.plans.length > 0
            ? subOverview.plans
            : dashData?.plans || [];
        const mergedAccounts =
          subOverview?.accounts && subOverview.accounts.length > 0
            ? subOverview.accounts
            : dashData?.accounts || [];
        const mergedTxs =
          subOverview?.transactions && subOverview.transactions.length > 0
            ? subOverview.transactions
            : dashData?.creditTransactions || [];

        const nextDash: AdminDocsDashboardPayload = {
          ...(dashData || {
            totalDocsMembers: mergedAccounts.length,
            totalDocumentsCreated: 0,
            totalGeneratedDocs: 0,
            totalDrafts: 0,
            totalPdfExports: 0,
            totalDownloadedDocs: 0,
            activeSubscriptionsCount: mergedAccounts.filter((a) => a.status === 'active').length,
            expiredSubscriptionsCount: mergedAccounts.filter((a) => a.status === 'expired').length,
            suspendedSubscriptionsCount: mergedAccounts.filter((a) => a.status === 'suspended').length,
            totalCreditsUsed: mergedAccounts.reduce((s, a) => s + a.creditsUsed, 0),
            totalCreditsAvailable: mergedAccounts.reduce((s, a) => s + a.creditsAvailable, 0),
            pendingOrdersCount: subOverview?.pendingOrders.length || 0,
            confirmedDocsRevenueServer: 0,
            aiConfigured: true,
            totalErrors: 0,
            plans: mergedPlans,
            accounts: mergedAccounts,
            pendingOrders: subOverview?.pendingOrders || [],
            creditTransactions: mergedTxs,
            libraryOverview: {
              totalDocumentsCreated: 0,
              totalGeneratedDocs: 0,
              totalDrafts: 0,
              totalPdfExports: 0,
              totalErrors: 0,
              activeMembersCount: 0,
              byTemplate: [],
              byCategory: [],
              members: [],
              items: [],
              recentErrors: [],
              consultationLogs: [],
            },
            actionLogs: [],
          }),
          plans: mergedPlans,
          accounts: mergedAccounts,
          creditTransactions: mergedTxs,
          pendingOrders:
            subOverview?.pendingOrders && subOverview.pendingOrders.length > 0
              ? subOverview.pendingOrders
              : dashData?.pendingOrders || [],
        };

        setDashboard(nextDash);
        if (nextDash.libraryOverview) setLibraryOverview(nextDash.libraryOverview);
        const planMap: Record<string, SubscriptionPlan> = {};
        mergedPlans.forEach((p) => {
          planMap[p.id] = { ...p };
        });
        setDraftPlans(planMap);
      }
      if (catalogData) setCatalog(catalogData);
      if (modelsData && modelsData.length > 0) setPresentationModels(modelsData);

      void secondaryPromise;
    } finally {
      if (!silent) setLoadingDashboard(false);
    }
  };

  const handleSaveAiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAiConfig(true);
    try {
      const res = await docsAiService.updateAdminAiConfig(effectiveAdmin.email, draftAiConfig);
      setDraftAiConfig(res.config);
      onNotifySuccess('Paramètres de l’Assistant IA SANDRINO DOCS enregistrés.');
      void loadAllDocsAdminData(true);
    } catch (err: any) {
      onNotifyError(err?.message || 'Impossible de sauvegarder la configuration IA.');
    } finally {
      setSavingAiConfig(false);
    }
  };

  useEffect(() => {
    loadAllDocsAdminData();
    const onCreditsUpdated = () => loadAllDocsAdminData(true);
    window.addEventListener('sandrino:credits-updated', onCreditsUpdated);
    return () => window.removeEventListener('sandrino:credits-updated', onCreditsUpdated);
  }, [effectiveAdmin.email]);

  const refreshLibraryConsultation = async (searchOverride?: string) => {
    setLoadingLibrary(true);
    try {
      const ov = await docActivityService.getAdminDocsLibraryOverview(
        effectiveAdmin.email,
        searchOverride !== undefined ? searchOverride : librarySearch
      );
      if (ov) setLibraryOverview(ov);
    } finally {
      setLoadingLibrary(false);
    }
  };

  // Fusion réelle des comptes crédits serveur + profils membres connus
  const mergedMemberAccounts = useMemo<MemberCreditAccount[]>(() => {
    const byId = new Map<string, MemberCreditAccount>();
    (dashboard?.accounts || []).forEach((acc) => {
      byId.set(acc.userId, { ...acc });
    });

    members.forEach((m) => {
      const existing = byId.get(m.id);
      if (existing) {
        byId.set(m.id, {
          ...existing,
          userEmail: existing.userEmail || m.email,
          userName: existing.userName || m.full_name,
        });
      }
    });

    return Array.from(byId.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [dashboard?.accounts, members]);

  const docsDocuments = useMemo<AdminDocsLibraryItem[]>(() => {
    return libraryOverview?.items || dashboard?.libraryOverview.items || [];
  }, [libraryOverview, dashboard?.libraryOverview]);

  // Réconciliation financière réelle des commandes d'abonnements DOCS
  const financeRows = useMemo<FinanceDocsRow[]>(() => {
    const rowsByOrderNumber = new Map<string, FinanceDocsRow>();

    const declByOrderNumber = new Map<string, PaymentDeclaration>();
    declarations.forEach((d) => {
      if (!declByOrderNumber.has(d.orderNumber)) {
        declByOrderNumber.set(d.orderNumber, d);
      }
    });

    orders.forEach((o) => {
      const subItems = (o.items || []).filter((i) => i.type === 'subscription');
      if (subItems.length === 0) return;
      const decl = declByOrderNumber.get(o.orderNumber);
      const status: FinanceDocsRow['status'] =
        o.paymentStatus === 'paid'
          ? 'confirmed'
          : o.paymentStatus === 'rejected'
          ? 'rejected'
          : 'pending';

      rowsByOrderNumber.set(o.orderNumber, {
        orderNumber: o.orderNumber,
        orderId: o.id,
        userId: o.userId,
        userName: o.userName || decl?.userName,
        userEmail: o.userEmail || decl?.userEmail,
        planName: subItems.map((s) => s.title).join(', '),
        planId: subItems[0]?.id,
        amount: subItems.reduce((sum, s) => sum + (Number(s.price) || 0) * (s.quantity || 1), 0) || o.totalAmount,
        status,
        paymentMethod: o.paymentMethod || decl?.paymentMethod,
        senderPhone: o.paymentDetails?.senderPhone || decl?.senderPhone,
        transactionRef: o.paymentDetails?.transactionRef || decl?.transactionRef,
        createdAt: o.createdAt,
        declaration: decl,
      });
    });

    // Inclure également les commandes enregistrées côté serveur si absentes du cache local
    (dashboard?.pendingOrders || []).forEach((po) => {
      const existing = rowsByOrderNumber.get(po.orderNumber);
      const mappedStatus: FinanceDocsRow['status'] =
        po.status === 'activated'
          ? 'confirmed'
          : po.status === 'rejected'
          ? 'rejected'
          : 'pending';
      if (!existing) {
        const decl = declByOrderNumber.get(po.orderNumber);
        rowsByOrderNumber.set(po.orderNumber, {
          orderNumber: po.orderNumber,
          orderId: po.orderId,
          userId: po.userId,
          userName: po.userName || decl?.userName,
          userEmail: po.userEmail || decl?.userEmail,
          planName: po.planName,
          planId: po.planId,
          amount: Number(po.amount) || 0,
          status: mappedStatus,
          paymentMethod: po.paymentMethod || decl?.paymentMethod,
          senderPhone: decl?.senderPhone,
          transactionRef: decl?.transactionRef,
          createdAt: po.createdAt,
          declaration: decl,
        });
      } else if (existing.status === 'pending' && mappedStatus === 'confirmed') {
        existing.status = 'confirmed';
      }
    });

    return Array.from(rowsByOrderNumber.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }, [orders, declarations, dashboard?.pendingOrders]);

  const financeSummary = useMemo(() => {
    const confirmed = financeRows.filter((r) => r.status === 'confirmed');
    const pending = financeRows.filter((r) => r.status === 'pending');
    const rejected = financeRows.filter((r) => r.status === 'rejected');
    return {
      confirmedCount: confirmed.length,
      confirmedRevenue: confirmed.reduce((s, r) => s + (Number(r.amount) || 0), 0),
      pendingCount: pending.length,
      pendingAmount: pending.reduce((s, r) => s + (Number(r.amount) || 0), 0),
      rejectedCount: rejected.length,
      rejectedAmount: rejected.reduce((s, r) => s + (Number(r.amount) || 0), 0),
    };
  }, [financeRows]);

  const filteredFinanceRows = useMemo(() => {
    if (financeFilter === 'all') return financeRows;
    return financeRows.filter((r) => r.status === financeFilter);
  }, [financeRows, financeFilter]);

  // Liste unifiée des membres utilisant SANDRINO DOCS
  const docsMembersRows = useMemo(() => {
    const memberDocsMap = new Map<
      string,
      { total: number; generated: number; drafts: number; pdfs: number; lastDocAt?: string }
    >();
    docsDocuments.forEach((doc) => {
      const prev = memberDocsMap.get(doc.userId) || {
        total: 0,
        generated: 0,
        drafts: 0,
        pdfs: 0,
      };
      prev.total += 1;
      if (doc.kind === 'generated_doc') prev.generated += 1;
      else prev.drafts += 1;
      prev.pdfs += doc.pdfCount || 0;
      if (!prev.lastDocAt || doc.updatedAt > prev.lastDocAt) {
        prev.lastDocAt = doc.updatedAt;
      }
      memberDocsMap.set(doc.userId, prev);
    });

    const profileById = new Map<string, MemberProfile>();
    members.forEach((m) => profileById.set(m.id, m));

    const q = memberSearch.trim().toLowerCase();
    return mergedMemberAccounts
      .map((acc) => {
        const profile = profileById.get(acc.userId);
        const docStats = memberDocsMap.get(acc.userId) || {
          total: 0,
          generated: 0,
          drafts: 0,
          pdfs: 0,
        };
        return {
          account: acc,
          profile,
          docStats,
        };
      })
      .filter((row) => {
        if (memberStatusFilter !== 'all' && row.account.status !== memberStatusFilter) {
          return false;
        }
        if (!q) return true;
        return (
          (row.account.userName || row.profile?.full_name || '').toLowerCase().includes(q) ||
          (row.account.userEmail || row.profile?.email || '').toLowerCase().includes(q) ||
          (row.profile?.phone || '').toLowerCase().includes(q) ||
          row.account.userId.toLowerCase().includes(q)
        );
      });
  }, [mergedMemberAccounts, docsDocuments, members, memberSearch, memberStatusFilter]);

  const inspectedMemberRow = useMemo(() => {
    if (!inspectedUserId) return null;
    const row =
      docsMembersRows.find((r) => r.account.userId === inspectedUserId) || null;
    if (!row) return null;
    const memberDocs = docsDocuments.filter((d) => d.userId === inspectedUserId);
    const memberTxs = (dashboard?.creditTransactions || []).filter(
      (tx) => tx.userId === inspectedUserId
    );
    return { ...row, memberDocs, memberTxs };
  }, [inspectedUserId, docsMembersRows, docsDocuments, dashboard?.creditTransactions]);

  // Actions Abonnements & Crédits
  const handleAdjustCredits = async (acc: MemberCreditAccount, sign: 1 | -1) => {
    const reason = creditReason.trim();
    if (!reason) {
      onNotifyError('Une justification écrite est obligatoire pour modifier les crédits.');
      return;
    }
    const qty = Math.max(1, Math.trunc(Math.abs(creditDelta || 0)));
    setProcessingAction(true);
    try {
      const summary = await subscriptionService.adjustMemberCredits({
        adminEmail: effectiveAdmin.email,
        userId: acc.userId,
        userEmail: acc.userEmail,
        userName: acc.userName,
        delta: sign * qty,
        reason,
      });
      void adminService
        .logAudit({
          action: `Crédits DOCS ${sign > 0 ? `+${qty}` : `-${qty}`} pour ${acc.userEmail || acc.userId}`,
          target_type: 'subscription',
          target_id: acc.userId,
          admin_id: effectiveAdmin.id,
          admin_email: effectiveAdmin.email,
          details: { delta: sign * qty, reason },
        })
        .catch(() => {});
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              accounts: prev.accounts.some((a) => a.userId === summary.account.userId)
                ? prev.accounts.map((a) =>
                    a.userId === summary.account.userId ? summary.account : a
                  )
                : [summary.account, ...prev.accounts],
              creditTransactions: [
                ...summary.transactions.filter(
                  (t) => !prev.creditTransactions.some((pt) => pt.id === t.id)
                ),
                ...prev.creditTransactions,
              ],
            }
          : prev
      );
      onNotifySuccess(
        `${sign > 0 ? `+${qty}` : `-${qty}`} crédit(s) appliqué(s) à ${acc.userName || acc.userEmail || acc.userId}.`
      );
      setCreditReason('');
      void loadAllDocsAdminData(true);
    } catch (err: any) {
      onNotifyError(err?.message || "Impossible d'ajuster les crédits.");
    } finally {
      setProcessingAction(false);
    }
  };

  const handleToggleSubscriptionStatus = async (acc: MemberCreditAccount) => {
    const targetStatus = acc.status === 'suspended' ? 'active' : 'suspended';
    const reason =
      actionReason.trim() ||
      (targetStatus === 'active' ? 'Réactivation administrative de l’accès SANDRINO DOCS' : '');
    if (!reason) {
      onNotifyError('Veuillez saisir une justification obligatoire pour suspendre l’abonnement.');
      return;
    }
    setProcessingAction(true);
    try {
      const summary = await subscriptionService.setMemberSubscriptionStatus({
        adminEmail: effectiveAdmin.email,
        userId: acc.userId,
        userEmail: acc.userEmail,
        userName: acc.userName,
        status: targetStatus,
        reason,
      });
      void adminService
        .logAudit({
          action: `Abonnement DOCS ${targetStatus === 'suspended' ? 'suspendu' : 'réactivé'} (${acc.userEmail || acc.userId})`,
          target_type: 'subscription',
          target_id: acc.userId,
          admin_id: effectiveAdmin.id,
          admin_email: effectiveAdmin.email,
          details: { status: targetStatus, reason },
        })
        .catch(() => {});
      setDashboard((prev) =>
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
        `Accès SANDRINO DOCS ${targetStatus === 'suspended' ? 'suspendu' : 'réactivé'} pour ${acc.userName || acc.userEmail || acc.userId}.`
      );
      setActionReason('');
      void loadAllDocsAdminData(true);
    } catch (err: any) {
      onNotifyError(err?.message || 'Impossible de modifier le statut.');
    } finally {
      setProcessingAction(false);
    }
  };

  const handleExtendSubscription = async (acc: MemberCreditAccount) => {
    const reason = actionReason.trim();
    if (!reason) {
      onNotifyError('Veuillez saisir une justification pour prolonger cet abonnement.');
      return;
    }
    const days = Math.max(1, Math.trunc(Number(extendDays) || 0));
    setProcessingAction(true);
    try {
      const summary = await subscriptionService.extendMemberSubscription({
        adminEmail: effectiveAdmin.email,
        userId: acc.userId,
        userEmail: acc.userEmail,
        userName: acc.userName,
        extraDays: days,
        reason,
      });
      void adminService
        .logAudit({
          action: `Prolongation abonnement DOCS (+${days} jours) pour ${acc.userEmail || acc.userId}`,
          target_type: 'subscription',
          target_id: acc.userId,
          admin_id: effectiveAdmin.id,
          admin_email: effectiveAdmin.email,
          details: { extraDays: days, reason },
        })
        .catch(() => {});
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              accounts: prev.accounts.map((a) =>
                a.userId === summary.account.userId ? summary.account : a
              ),
            }
          : prev
      );
      onNotifySuccess(`Abonnement prolongé de +${days} jour(s).`);
      setActionReason('');
      void loadAllDocsAdminData(true);
    } catch (err: any) {
      onNotifyError(err?.message || 'Prolongation impossible.');
    } finally {
      setProcessingAction(false);
    }
  };

  const handleRenewSubscription = async (acc: MemberCreditAccount, planId?: string) => {
    const reason = actionReason.trim();
    if (!reason) {
      onNotifyError('Veuillez saisir une justification pour renouveler cet abonnement.');
      return;
    }
    setProcessingAction(true);
    try {
      const summary = await subscriptionService.renewMemberSubscription({
        adminEmail: effectiveAdmin.email,
        userId: acc.userId,
        userEmail: acc.userEmail,
        userName: acc.userName,
        planId: planId || acc.planId,
        reason,
      });
      void adminService
        .logAudit({
          action: `Renouvellement abonnement DOCS (${planId || acc.planId}) pour ${acc.userEmail || acc.userId}`,
          target_type: 'subscription',
          target_id: acc.userId,
          admin_id: effectiveAdmin.id,
          admin_email: effectiveAdmin.email,
          details: { planId: planId || acc.planId, reason },
        })
        .catch(() => {});
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              accounts: prev.accounts.map((a) =>
                a.userId === summary.account.userId ? summary.account : a
              ),
            }
          : prev
      );
      onNotifySuccess(`Abonnement renouvelé pour ${acc.userName || acc.userEmail || acc.userId}.`);
      setActionReason('');
      void loadAllDocsAdminData(true);
    } catch (err: any) {
      onNotifyError(err?.message || 'Renouvellement impossible.');
    } finally {
      setProcessingAction(false);
    }
  };

  const handleActivateManualPlan = async (acc: MemberCreditAccount) => {
    const reason = actionReason.trim();
    if (!reason) {
      onNotifyError("Veuillez saisir une justification pour activer manuellement une formule.");
      return;
    }
    setProcessingAction(true);
    try {
      const summary = await subscriptionService.activateMemberPlanManually({
        adminEmail: effectiveAdmin.email,
        userId: acc.userId,
        userEmail: acc.userEmail,
        userName: acc.userName,
        planId: selectedPlanIdForAction,
        reason,
      });
      void adminService
        .logAudit({
          action: `Activation manuelle formule (${selectedPlanIdForAction}) pour ${acc.userEmail || acc.userId}`,
          target_type: 'subscription',
          target_id: acc.userId,
          admin_id: effectiveAdmin.id,
          admin_email: effectiveAdmin.email,
          details: { planId: selectedPlanIdForAction, reason },
        })
        .catch(() => {});
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              accounts: prev.accounts.some((a) => a.userId === summary.account.userId)
                ? prev.accounts.map((a) =>
                    a.userId === summary.account.userId ? summary.account : a
                  )
                : [summary.account, ...prev.accounts],
            }
          : prev
      );
      onNotifySuccess(
        `Formule activée pour ${acc.userName || acc.userEmail || acc.userId}.`
      );
      setActionReason('');
      void loadAllDocsAdminData(true);
    } catch (err: any) {
      onNotifyError(err?.message || "Impossible d'activer la formule.");
    } finally {
      setProcessingAction(false);
    }
  };

  // Actions Paiements Finances DOCS
  const handleValidateFinanceRow = async (row: FinanceDocsRow) => {
    setProcessingFinanceOrder(row.orderNumber);
    try {
      if (row.declaration) {
        await adminService.validatePaymentDeclaration(row.declaration, effectiveAdmin);
      } else if (row.planId) {
        await subscriptionService.activateFromValidatedOrder({
          adminEmail: effectiveAdmin.email,
          orderId: row.orderId,
          orderNumber: row.orderNumber,
          userId: row.userId,
          userEmail: row.userEmail,
          userName: row.userName,
          planId: row.planId,
        });
      }
      onNotifySuccess(`Paiement ${row.orderNumber} confirmé et crédits activés.`);
      if (onReloadAdminData) void onReloadAdminData();
      void loadAllDocsAdminData(true);
    } catch (err: any) {
      onNotifyError(err?.message || 'Erreur lors de la validation du paiement.');
    } finally {
      setProcessingFinanceOrder(null);
    }
  };

  const handleRejectFinanceRow = async (row: FinanceDocsRow) => {
    setProcessingFinanceOrder(row.orderNumber);
    try {
      const reason = 'Référence ou montant non vérifié dans le suivi Mobile Money.';
      if (row.declaration) {
        await adminService.rejectPaymentDeclaration(row.declaration, reason, effectiveAdmin);
      } else {
        await subscriptionService.rejectSubscriptionOrder(row.orderNumber, effectiveAdmin.email);
      }
      onNotifySuccess(`Paiement ${row.orderNumber} marqué comme refusé.`);
      if (onReloadAdminData) void onReloadAdminData();
      void loadAllDocsAdminData(true);
    } catch (err: any) {
      onNotifyError(err?.message || 'Erreur lors du refus du paiement.');
    } finally {
      setProcessingFinanceOrder(null);
    }
  };

  // Config Formules
  const handleSavePlan = async (planId: string) => {
    const draft = draftPlans[planId];
    if (!draft) return;
    setSavingPlanId(planId);
    try {
      const saved = await subscriptionService.savePlan(
        normalizeSubscriptionPlan(draft),
        effectiveAdmin.email
      );
      setDashboard((prev) =>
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
      onNotifySuccess(`Formule « ${saved.name} » enregistrée.`);
      void loadAllDocsAdminData(true);
    } catch (err: any) {
      onNotifyError(err?.message || 'Erreur lors de la sauvegarde.');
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
          description: newPlan.description.trim() || 'Formule SANDRINO DOCS.',
          features: [
            `${formatCreditsCount(safeCredits)} de ${safeCredits > 1 ? 'documents' : 'document'} par IA`,
            `Valable ${formatDaysCount(safeValidity)} après activation`,
            'Édition et export PDF illimités',
          ],
          isHighlighted: newPlan.isHighlighted,
          sortOrder: (dashboard?.plans.length || 4) + 1,
        }),
        effectiveAdmin.email
      );
      setDashboard((prev) =>
        prev ? { ...prev, plans: [...prev.plans, created] } : prev
      );
      setDraftPlans((prev) => ({ ...prev, [created.id]: { ...created } }));
      setShowNewPlanForm(false);
      setNewPlan({
        name: '',
        price: 1000,
        credits: 10,
        validityDays: 30,
        description: '',
        isHighlighted: false,
      });
      onNotifySuccess(`Nouvelle formule « ${created.name} » créée.`);
      void loadAllDocsAdminData(true);
    } catch (err: any) {
      onNotifyError(err?.message || 'Impossible de créer la formule.');
    } finally {
      setSavingPlanId(null);
    }
  };

  // Gestion Modèles & Champs de Formulaire
  const sortedCategories = useMemo(
    () => [...catalog.categories].sort((a, b) => a.sortOrder - b.sortOrder),
    [catalog.categories]
  );

  const categoryMap = useMemo(() => {
    const map: Record<string, DocCategory> = {};
    sortedCategories.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [sortedCategories]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.templates
      .filter((t) => {
        const matchCat = filterCategoryId === 'all' || t.categoryId === filterCategoryId;
        const matchQuery =
          !q ||
          t.name.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q);
        return matchCat && matchQuery;
      })
      .sort((a, b) => {
        const catA = categoryMap[a.categoryId]?.sortOrder || 99;
        const catB = categoryMap[b.categoryId]?.sortOrder || 99;
        if (catA !== catB) return catA - catB;
        return a.sortOrder - b.sortOrder;
      });
  }, [catalog.templates, filterCategoryId, searchQuery, categoryMap]);

  const handleEditTemplate = (doc: DocTemplate) => {
    setTemplateForm({
      originalId: doc.id,
      id: doc.id,
      name: doc.name,
      categoryId: doc.categoryId,
      description: doc.description,
      iconKey: doc.iconKey,
      isActive: doc.isActive,
      accessLevel: doc.accessLevel,
      sortOrder: doc.sortOrder,
    });
    const baseFields =
      Array.isArray(doc.customFields) && doc.customFields.length > 0
        ? doc.customFields
        : getDefaultFieldsForTemplate(doc);
    setEditingCustomFields(baseFields.map((f) => ({ ...f })));
    setShowFieldsEditor(true);
    setTemplateViewMode('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenFieldsForNewTemplate = () => {
    const previewTemplate: DocTemplate = {
      id: templateForm.id || 'nouveau-modele',
      categoryId: templateForm.categoryId,
      name: templateForm.name || 'Nouveau modèle',
      description: templateForm.description || '',
      iconKey: templateForm.iconKey,
      isActive: templateForm.isActive,
      accessLevel: templateForm.accessLevel,
      sortOrder: templateForm.sortOrder,
    };
    if (editingCustomFields.length === 0) {
      setEditingCustomFields(getDefaultFieldsForTemplate(previewTemplate));
    }
    setShowFieldsEditor((v) => !v);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = templateForm.name.trim();
    if (!trimmedName) {
      onNotifyError('Veuillez saisir le nom du modèle de document.');
      return;
    }

    const generatedId = templateForm.originalId || slugifyDocId(templateForm.id || trimmedName);
    if (!generatedId) {
      onNotifyError('Impossible de générer un identifiant unique valide.');
      return;
    }

    if (!templateForm.originalId && catalog.templates.some((t) => t.id === generatedId)) {
      onNotifyError(`Un modèle avec l'identifiant « ${generatedId} » existe déjà.`);
      return;
    }

    const cleanedFields = showFieldsEditor
      ? editingCustomFields
          .filter((f) => f.label.trim() && f.name.trim())
          .map((f) => ({
            ...f,
            name: slugifyDocId(f.name) || slugifyDocId(f.label) || `champ_${Date.now()}`,
            label: f.label.trim(),
          }))
      : catalog.templates.find((t) => t.id === templateForm.originalId)?.customFields;

    setSavingTemplate(true);
    try {
      const nextTemplate: DocTemplate = {
        id: generatedId,
        categoryId: templateForm.categoryId || sortedCategories[0]?.id || 'emploi-carriere',
        name: trimmedName,
        description:
          templateForm.description.trim() ||
          `Modèle structuré pour préparer un(e) ${trimmedName}.`,
        iconKey: templateForm.iconKey,
        isActive: templateForm.isActive,
        accessLevel: templateForm.accessLevel,
        sortOrder: Number(templateForm.sortOrder) || 1,
        customFields: cleanedFields && cleanedFields.length > 0 ? cleanedFields : undefined,
      };

      const updated = await docsCatalogService.saveTemplate(nextTemplate, effectiveAdmin.email);
      setCatalog(updated);
      setTemplateForm({
        ...EMPTY_TEMPLATE_FORM,
        categoryId: nextTemplate.categoryId,
        sortOrder:
          updated.templates.filter((t) => t.categoryId === nextTemplate.categoryId).length + 1,
      });
      setEditingCustomFields([]);
      setShowFieldsEditor(false);
      onNotifySuccess(
        templateForm.originalId
          ? `Modèle « ${nextTemplate.name} » et ses champs enregistrés.`
          : `Modèle « ${nextTemplate.name} » ajouté au catalogue SANDRINO DOCS.`
      );
    } catch (err: any) {
      onNotifyError(err?.message || 'Impossible de sauvegarder le modèle.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = categoryForm.name.trim();
    if (!trimmedName) {
      onNotifyError('Veuillez saisir le nom de la catégorie.');
      return;
    }
    const catId = categoryForm.originalId || slugifyDocId(categoryForm.id || trimmedName);
    if (!catId) {
      onNotifyError('Identifiant de catégorie invalide.');
      return;
    }
    try {
      const nextCat: DocCategory = {
        id: catId,
        code: (categoryForm.code.trim() || String.fromCharCode(65 + sortedCategories.length)).toUpperCase(),
        name: trimmedName,
        description: categoryForm.description.trim() || `Documents de la catégorie ${trimmedName}.`,
        sortOrder: Number(categoryForm.sortOrder) || sortedCategories.length + 1,
      };
      const updated = await docsCatalogService.saveCategory(nextCat, effectiveAdmin.email);
      setCatalog(updated);
      setCategoryForm(EMPTY_CATEGORY_FORM);
      onNotifySuccess(`Catégorie « ${nextCat.code}. ${nextCat.name} » enregistrée.`);
    } catch (err: any) {
      onNotifyError(err?.message || 'Impossible de sauvegarder la catégorie.');
    }
  };

  const handleSavePresentationModels = async (overrideModels?: DocPresentationModel[]) => {
    setSavingPresentations(true);
    try {
      const targetModels = overrideModels || presentationModels;
      const updated = await docPresentationService.saveModels(
        targetModels,
        effectiveAdmin.email
      );
      setPresentationModels(updated);
      onNotifySuccess('Modèles de présentation visuelle enregistrés.');
    } catch (err: any) {
      onNotifyError(err?.message || 'Erreur lors de la sauvegarde des présentations.');
    } finally {
      setSavingPresentations(false);
    }
  };

  const handleTogglePresentationActive = async (modelId: string) => {
    const nextModels = presentationModels.map((m) =>
      m.id === modelId ? { ...m, isActive: !m.isActive } : m
    );
    setPresentationModels(nextModels);
    await handleSavePresentationModels(nextModels);
  };

  // Listes filtrées Abonnements, Crédits, Documents, Logs
  const filteredSubscriptions = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    return mergedMemberAccounts.filter((acc) => {
      if (subFilter === 'free' && acc.planId !== 'free') return false;
      if (subFilter === 'paid' && acc.planId === 'free') return false;
      if (subFilter === 'active' && acc.status !== 'active') return false;
      if (subFilter === 'expired' && acc.status !== 'expired') return false;
      if (subFilter === 'suspended' && acc.status !== 'suspended') return false;
      if (!q) return true;
      return (
        (acc.userName || '').toLowerCase().includes(q) ||
        (acc.userEmail || '').toLowerCase().includes(q) ||
        acc.planName.toLowerCase().includes(q) ||
        acc.userId.toLowerCase().includes(q)
      );
    });
  }, [mergedMemberAccounts, subFilter, subSearch]);

  const filteredCreditTransactions = useMemo(() => {
    const txs = dashboard?.creditTransactions || [];
    if (creditTxFilter === 'all') return txs;
    if (creditTxFilter === 'consume') return txs.filter((t) => t.type === 'consume_generation');
    if (creditTxFilter === 'manual')
      return txs.filter((t) => t.type === 'admin_add' || t.type === 'admin_deduct');
    if (creditTxFilter === 'free') return txs.filter((t) => t.type === 'grant_free');
    return txs.filter((t) =>
      ['purchase_activation', 'admin_extend', 'admin_renew', 'admin_activate', 'suspend', 'reactivate'].includes(
        t.type
      )
    );
  }, [dashboard?.creditTransactions, creditTxFilter]);

  const filteredDocuments = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    return docsDocuments.filter((item) => {
      if (docKindFilter !== 'all' && item.kind !== docKindFilter) return false;
      if (docStatusFilter !== 'all' && item.status !== docStatusFilter) return false;
      if (docTypeFilter !== 'all' && item.templateId !== docTypeFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.templateName.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q) ||
        (item.userName || '').toLowerCase().includes(q) ||
        (item.userEmail || '').toLowerCase().includes(q) ||
        item.userId.toLowerCase().includes(q)
      );
    });
  }, [docsDocuments, librarySearch, docKindFilter, docStatusFilter, docTypeFilter]);

  const filteredActionLogs = useMemo(() => {
    const logs = dashboard?.actionLogs || [];
    const q = logSearch.trim().toLowerCase();
    return logs.filter((log) => {
      if (logCategoryFilter !== 'all' && log.category !== logCategoryFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        (log.targetLabel || '').toLowerCase().includes(q) ||
        (log.reason || '').toLowerCase().includes(q) ||
        log.adminEmail.toLowerCase().includes(q)
      );
    });
  }, [dashboard?.actionLogs, logCategoryFilter, logSearch]);

  const uniqueDocTypesInUse = useMemo(() => {
    const map = new Map<string, string>();
    docsDocuments.forEach((d) => map.set(d.templateId, d.templateName));
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [docsDocuments]);

  const paidRevenueDisplay = Math.max(
    financeSummary.confirmedRevenue,
    dashboard?.confirmedDocsRevenueServer || 0
  );
  const pendingPaymentsDisplay = Math.max(
    financeSummary.pendingCount,
    dashboard?.pendingOrdersCount || 0
  );

  const navTabs: Array<{
    id: DocsAdminSection;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Tableau de bord', icon: <LayoutDashboard size={14} /> },
    {
      id: 'members',
      label: 'Membres DOCS',
      icon: <Users size={14} />,
      badge: mergedMemberAccounts.length,
    },
    {
      id: 'subscriptions',
      label: 'Abonnements',
      icon: <Crown size={14} />,
      badge: dashboard?.activeSubscriptionsCount,
    },
    { id: 'credits', label: 'Crédits', icon: <Coins size={14} /> },
    {
      id: 'documents',
      label: 'Documents',
      icon: <FolderOpen size={14} />,
      badge: docsDocuments.length,
    },
    {
      id: 'templates',
      label: 'Modèles & Champs',
      icon: <ListChecks size={14} />,
      badge: catalog.templates.length,
    },
    {
      id: 'ai',
      label: 'Assistant IA & Config',
      icon: <Sparkles size={14} />,
      badge: aiStats?.totalRequests ? aiStats.totalRequests : undefined,
    },
    {
      id: 'finances',
      label: 'Finances DOCS',
      icon: <Wallet size={14} />,
      badge: pendingPaymentsDisplay > 0 ? pendingPaymentsDisplay : undefined,
    },
    {
      id: 'logs',
      label: 'Journal Admin',
      icon: <History size={14} />,
      badge: dashboard?.actionLogs.length,
    },
  ];

  const txTypeLabel = (type: CreditTransactionType) => {
    switch (type) {
      case 'consume_generation':
        return 'Crédit consommé';
      case 'grant_free':
        return 'Découverte gratuite';
      case 'purchase_activation':
        return 'Achat activé';
      case 'admin_add':
        return 'Ajout manuel';
      case 'admin_deduct':
        return 'Retrait manuel';
      case 'admin_extend':
        return 'Prolongation';
      case 'admin_renew':
        return 'Renouvellement';
      case 'admin_activate':
        return 'Activation admin';
      case 'suspend':
        return 'Suspension';
      case 'reactivate':
        return 'Réactivation';
    }
  };

  return (
    <div className="space-y-6">
      {/* EN-TÊTE COCKPIT SANDRINO DOCS */}
      <div className="bg-brand-navy text-white p-6 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-brand-green mb-1">
            <ShieldCheck size={14} />
            Administration Complète · SANDRINO DOCS
          </span>
          <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight">
            Pilotage des Membres, Crédits, Modèles &amp; Finances
          </h2>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loadingDashboard}
          onClick={() => loadAllDocsAdminData()}
          className="rounded-xl border-white/25 text-white hover:bg-white/10 text-xs whitespace-nowrap shrink-0 self-start sm:self-center"
        >
          <RefreshCw size={14} className={`mr-1.5 ${loadingDashboard ? 'animate-spin' : ''}`} />
          Actualiser les données
        </Button>
      </div>

      {/* BARRE DE NAVIGATION INTERNE (8 MODULES) */}
      <div className="bg-white p-2 rounded-2xl border border-brand-grey shadow-sm flex items-center gap-1.5 overflow-x-auto">
        {navTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSection(t.id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
              section === t.id
                ? 'bg-brand-navy text-white'
                : 'text-brand-navy/75 hover:bg-brand-grey'
            }`}
          >
            <span className={section === t.id ? 'text-brand-green' : ''}>{t.icon}</span>
            <span>{t.label}</span>
            {t.badge !== undefined && (
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums ${
                  section === t.id
                    ? 'bg-brand-green text-white'
                    : 'bg-brand-grey text-brand-navy'
                }`}
              >
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {loadingDashboard && !dashboard ? (
        <div className="bg-white p-14 rounded-3xl border border-brand-grey text-center">
          <Loader2 size={28} className="animate-spin text-brand-green mx-auto mb-3" />
          <p className="text-xs font-semibold text-brand-navy/65">
            Chargement du module d&apos;administration SANDRINO DOCS...
          </p>
        </div>
      ) : null}

      {/* ===================================================================
          1. TABLEAU DE BORD DOCS
      ==================================================================== */}
      {section === 'dashboard' && dashboard && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <div className="flex items-center justify-between text-brand-navy/55 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Membres utilisant DOCS
                </span>
                <Users size={16} className="text-brand-green" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-brand-navy tabular-nums">
                {Math.max(dashboard.totalDocsMembers, mergedMemberAccounts.length)}
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1">
                Comptes membres initialisés sur DOCS
              </p>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <div className="flex items-center justify-between text-brand-navy/55 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Créations de documents
                </span>
                <FileText size={16} className="text-brand-green" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-brand-navy tabular-nums">
                {dashboard.totalDocumentsCreated}
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1 tabular-nums">
                {dashboard.totalGeneratedDocs} générés IA · {dashboard.totalDrafts} brouillons
              </p>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <div className="flex items-center justify-between text-brand-navy/55 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Documents téléchargés
                </span>
                <FileDown size={16} className="text-brand-green" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-brand-navy tabular-nums">
                {dashboard.totalDownloadedDocs}
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1 tabular-nums">
                {dashboard.totalPdfExports} fichier(s) PDF généré(s)
              </p>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <div className="flex items-center justify-between text-brand-navy/55 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Chiffre d&apos;affaires DOCS
                </span>
                <TrendingUp size={16} className="text-brand-green" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-brand-green tabular-nums">
                {paidRevenueDisplay.toLocaleString('fr-FR')} FCFA
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1">
                Paiements confirmés uniquement
              </p>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <div className="flex items-center justify-between text-brand-navy/55 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Abonnements actifs
                </span>
                <Crown size={16} className="text-brand-green" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-brand-green tabular-nums">
                {dashboard.activeSubscriptionsCount}
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1">
                {dashboard.suspendedSubscriptionsCount} suspendu(s)
              </p>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <div className="flex items-center justify-between text-brand-navy/55 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Abonnements expirés
                </span>
                <Clock size={16} className="text-amber-600" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-amber-700 tabular-nums">
                {dashboard.expiredSubscriptionsCount}
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1">
                À prolonger ou renouveler
              </p>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <div className="flex items-center justify-between text-brand-navy/55 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Crédits utilisés
                </span>
                <Coins size={16} className="text-brand-green" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-brand-navy tabular-nums">
                {dashboard.totalCreditsUsed}
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1 tabular-nums">
                {dashboard.totalCreditsAvailable} crédit(s) encore disponible(s)
              </p>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <div className="flex items-center justify-between text-brand-navy/55 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Paiements en attente
                </span>
                <Wallet size={16} className="text-amber-600" />
              </div>
              <div
                className={`text-2xl sm:text-3xl font-black tabular-nums ${
                  pendingPaymentsDisplay > 0 ? 'text-amber-700' : 'text-brand-navy'
                }`}
              >
                {pendingPaymentsDisplay}
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1">
                {pendingPaymentsDisplay > 0
                  ? 'À vérifier avant activation'
                  : 'Aucun paiement en attente'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-brand-navy uppercase flex items-center gap-2">
                  <Activity size={16} className="text-brand-green" />
                  Modèles les plus créés
                </h3>
                <button
                  type="button"
                  onClick={() => setSection('documents')}
                  className="text-xs font-bold text-brand-green hover:underline"
                >
                  Voir les documents →
                </button>
              </div>
              {dashboard.libraryOverview.byTemplate.length === 0 ? (
                <p className="text-xs text-brand-navy/55 py-4">
                  Aucun document créé pour le moment sur SANDRINO DOCS.
                </p>
              ) : (
                <div className="space-y-2">
                  {dashboard.libraryOverview.byTemplate.slice(0, 6).map((tpl) => (
                    <div
                      key={tpl.templateId}
                      className="p-3 rounded-2xl bg-brand-grey/40 border border-brand-grey flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-brand-navy truncate">{tpl.templateName}</div>
                        <div className="text-[11px] text-brand-navy/60">{tpl.categoryName}</div>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-brand-navy text-white font-black tabular-nums shrink-0">
                        {tpl.count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-brand-navy uppercase flex items-center gap-2">
                  <History size={16} className="text-brand-green" />
                  Dernières actions administratives
                </h3>
                <button
                  type="button"
                  onClick={() => setSection('logs')}
                  className="text-xs font-bold text-brand-green hover:underline"
                >
                  Journal complet →
                </button>
              </div>
              {dashboard.actionLogs.length === 0 ? (
                <p className="text-xs text-brand-navy/55 py-4">
                  Aucune action administrative SANDRINO DOCS enregistrée pour le moment.
                </p>
              ) : (
                <div className="space-y-2">
                  {dashboard.actionLogs.slice(0, 6).map((log) => (
                    <div
                      key={log.id}
                      className="p-3 rounded-2xl bg-brand-grey/40 border border-brand-grey flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-brand-navy">{log.action}</div>
                        <div className="text-[11px] text-brand-navy/60 truncate">
                          {log.targetLabel ? `Cible : ${log.targetLabel} · ` : ''}
                          {log.adminEmail}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-brand-navy/55 shrink-0 tabular-nums">
                        {new Date(log.createdAt).toLocaleDateString('fr-FR')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          2. GESTION DES MEMBRES DOCS
      ==================================================================== */}
      {section === 'members' && (
        <div className="space-y-6">
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-black text-brand-navy uppercase tracking-tight">
                  Membres utilisant SANDRINO DOCS ({docsMembersRows.length})
                </h3>
                <p className="text-xs text-brand-navy/60 mt-1">
                  Profils membres existants, historique de créations, abonnement, solde de crédits et contrôle d&apos;accès DOCS.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative">
                  <Search
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/40"
                  />
                  <input
                    type="search"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Rechercher nom, e-mail, téléphone..."
                    className="pl-9 pr-4 py-2.5 rounded-xl bg-brand-grey text-xs font-medium text-brand-navy w-full sm:w-64"
                  />
                </div>
                <select
                  value={memberStatusFilter}
                  onChange={(e) =>
                    setMemberStatusFilter(
                      e.target.value as 'all' | 'active' | 'expired' | 'suspended'
                    )
                  }
                  className="px-3.5 py-2.5 rounded-xl bg-brand-grey text-xs font-bold text-brand-navy"
                >
                  <option value="all">Tous les statuts DOCS</option>
                  <option value="active">Actifs</option>
                  <option value="expired">Expirés</option>
                  <option value="suspended">Suspendus</option>
                </select>
              </div>
            </div>

            {docsMembersRows.length === 0 ? (
              <p className="text-xs text-brand-navy/55 py-10 text-center">
                Aucun membre trouvé pour ce filtre.
              </p>
            ) : (
              <div className="space-y-3">
                {docsMembersRows.map(({ account, profile, docStats }) => {
                  const isInspected = inspectedUserId === account.userId;
                  return (
                    <div
                      key={account.userId}
                      className="p-4 sm:p-5 rounded-2xl bg-brand-grey/35 border border-brand-grey space-y-4 text-xs"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-extrabold text-sm text-brand-navy">
                              {account.userName || profile?.full_name || account.userEmail || account.userId}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                account.status === 'active'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : account.status === 'suspended'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              DOCS {account.status === 'active' ? 'Actif' : account.status === 'suspended' ? 'Suspendu' : 'Expiré'}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-brand-navy text-white text-[10px] font-bold">
                              {account.planName}
                            </span>
                          </div>
                          <p className="text-brand-navy/70">
                            {account.userEmail || profile?.email || account.userId}
                            {profile?.phone && profile.phone !== 'N/A' ? ` · ${profile.phone}` : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                          <div className="px-3 py-1.5 rounded-xl bg-white border border-brand-grey text-center">
                            <span className="text-[10px] text-brand-navy/50 block">Documents</span>
                            <strong className="text-brand-navy tabular-nums">{docStats.total}</strong>
                          </div>
                          <div className="px-3 py-1.5 rounded-xl bg-white border border-brand-grey text-center">
                            <span className="text-[10px] text-brand-navy/50 block">Utilisés</span>
                            <strong className="text-brand-navy tabular-nums">
                              {account.creditsUsed}
                            </strong>
                          </div>
                          <div className="px-3 py-1.5 rounded-xl bg-brand-navy text-white text-center">
                            <span className="text-[10px] text-slate-300 block">Solde</span>
                            <strong className="text-brand-green tabular-nums">
                              {account.creditsAvailable}
                            </strong>
                          </div>
                          <Button
                            type="button"
                            variant={isInspected ? 'secondary' : 'outline'}
                            size="sm"
                            onClick={() => {
                              setInspectedUserId(isInspected ? null : account.userId);
                              setCreditReason('');
                              setActionReason('');
                            }}
                            className="rounded-xl text-xs whitespace-nowrap"
                          >
                            {isInspected ? 'Fermer fiche' : 'Détails & Actions'}
                          </Button>
                        </div>
                      </div>

                      {isInspected && inspectedMemberRow && (
                        <div className="pt-4 border-t border-brand-grey space-y-4">
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            {/* Ajustement crédits */}
                            <div className="p-4 rounded-2xl bg-white border border-brand-grey space-y-3">
                              <h4 className="font-black text-brand-navy uppercase flex items-center gap-1.5">
                                <Coins size={14} className="text-brand-green" />
                                Ajouter ou retirer des crédits manuellement
                              </h4>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <input
                                  type="number"
                                  min={1}
                                  value={creditDelta}
                                  onChange={(e) =>
                                    setCreditDelta(Math.max(1, Number(e.target.value) || 1))
                                  }
                                  className="px-3 py-2 rounded-xl bg-brand-grey font-mono font-bold text-brand-navy"
                                />
                                <input
                                  type="text"
                                  value={creditReason}
                                  onChange={(e) => setCreditReason(e.target.value)}
                                  placeholder="Justification obligatoire *"
                                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-brand-grey text-brand-navy"
                                />
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  disabled={processingAction}
                                  onClick={() => handleAdjustCredits(account, 1)}
                                  className="rounded-xl text-xs"
                                >
                                  Ajouter +{creditDelta}
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={processingAction}
                                  onClick={() => handleAdjustCredits(account, -1)}
                                  className="rounded-xl text-xs text-red-600 border-red-200 hover:bg-red-50"
                                >
                                  Retirer -{creditDelta}
                                </Button>
                              </div>
                            </div>

                            {/* Suspendre / Réactiver accès DOCS */}
                            <div className="p-4 rounded-2xl bg-white border border-brand-grey space-y-3">
                              <h4 className="font-black text-brand-navy uppercase flex items-center gap-1.5">
                                <ShieldCheck size={14} className="text-brand-green" />
                                Contrôle d&apos;accès SANDRINO DOCS
                              </h4>
                              <p className="text-[11px] text-brand-navy/65">
                                Début : {new Date(account.activatedAt).toLocaleDateString('fr-FR')} ·{' '}
                                {account.expiresAt
                                  ? `Expiration : ${new Date(account.expiresAt).toLocaleDateString('fr-FR')}`
                                  : 'Validité unique'}
                              </p>
                              <input
                                type="text"
                                value={actionReason}
                                onChange={(e) => setActionReason(e.target.value)}
                                placeholder="Motif (obligatoire pour suspendre)..."
                                className="w-full px-3 py-2 rounded-xl bg-brand-grey text-brand-navy"
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={processingAction}
                                onClick={() => handleToggleSubscriptionStatus(account)}
                                className={`rounded-xl text-xs ${
                                  account.status === 'suspended'
                                    ? 'text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                                    : 'text-red-600 border-red-200 hover:bg-red-50'
                                }`}
                              >
                                <Ban size={13} className="mr-1.5" />
                                {account.status === 'suspended'
                                  ? 'Réactiver accès DOCS'
                                  : 'Suspendre accès DOCS'}
                              </Button>
                            </div>
                          </div>

                          {/* Historique des créations du membre (métadonnées uniquement) */}
                          <div className="p-4 rounded-2xl bg-white border border-brand-grey space-y-2.5">
                            <h4 className="font-black text-brand-navy uppercase">
                              Historique des créations du membre ({inspectedMemberRow.memberDocs.length})
                            </h4>
                            {inspectedMemberRow.memberDocs.length === 0 ? (
                              <p className="text-[11px] text-brand-navy/55">
                                Aucun document créé par ce membre pour le moment.
                              </p>
                            ) : (
                              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                                {inspectedMemberRow.memberDocs.map((d) => (
                                  <div
                                    key={`${d.kind}-${d.id}`}
                                    className="p-2.5 rounded-xl bg-brand-grey/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]"
                                  >
                                    <div>
                                      <strong className="text-brand-navy">{d.title}</strong> ·{' '}
                                      <span>{d.templateName}</span> ·{' '}
                                      <span className="font-bold text-brand-green">
                                        {d.creditsConsumed} crédit{d.creditsConsumed > 1 ? 's' : ''}
                                      </span>
                                    </div>
                                    <span className="text-brand-navy/60 tabular-nums">
                                      {d.status} · {new Date(d.createdAt).toLocaleDateString('fr-FR')}
                                    </span>
                                  </div>
                                ))}
                              </div>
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
        </div>
      )}

      {/* ===================================================================
          3. GESTION DES ABONNEMENTS
      ==================================================================== */}
      {section === 'subscriptions' && (
        <div className="space-y-6">
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-black text-brand-navy uppercase tracking-tight">
                  Abonnements SANDRINO DOCS ({filteredSubscriptions.length})
                </h3>
                <p className="text-xs text-brand-navy/60 mt-1">
                  Activez, suspendez, prolongez (+jours) ou renouvelez les abonnements gratuits et payants des membres.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowPlanConfig((v) => !v)}
                  className="rounded-xl text-xs whitespace-nowrap"
                >
                  <Edit3 size={14} className="mr-1.5" />
                  {showPlanConfig ? 'Masquer formules & tarifs' : 'Configurer les formules'}
                </Button>
              </div>
            </div>

            {/* Filtres */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all' as const, label: 'Tous' },
                  { id: 'free' as const, label: 'Gratuits' },
                  { id: 'paid' as const, label: 'Payants' },
                  { id: 'active' as const, label: 'Actifs' },
                  { id: 'expired' as const, label: 'Expirés' },
                  { id: 'suspended' as const, label: 'Suspendus' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSubFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                      subFilter === f.id
                        ? 'bg-brand-navy text-white'
                        : 'bg-brand-grey text-brand-navy/75 hover:text-brand-navy'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/40"
                />
                <input
                  type="search"
                  value={subSearch}
                  onChange={(e) => setSubSearch(e.target.value)}
                  placeholder="Filtrer membre ou formule..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl bg-brand-grey text-xs font-medium text-brand-navy"
                />
              </div>
            </div>

            {filteredSubscriptions.length === 0 ? (
              <p className="text-xs text-brand-navy/55 py-10 text-center">
                Aucun abonnement correspondant à ce filtre.
              </p>
            ) : (
              <div className="space-y-3">
                {filteredSubscriptions.map((acc) => {
                  const isOpen = expandedSubUserId === acc.userId;
                  const isFree = acc.planId === 'free';
                  return (
                    <div
                      key={acc.userId}
                      className="p-4 sm:p-5 rounded-2xl bg-brand-grey/35 border border-brand-grey space-y-4 text-xs"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-extrabold text-sm text-brand-navy">
                              {acc.userName || acc.userEmail || accountFallbackName(acc.userId)}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-brand-navy text-white text-[10px] font-bold">
                              {acc.planName}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                isFree ? 'bg-slate-200 text-slate-700' : 'bg-emerald-50 text-brand-green border border-emerald-200'
                              }`}
                            >
                              {isFree ? 'Gratuit' : 'Payant'}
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
                          <p className="text-brand-navy/70 tabular-nums">
                            {acc.userEmail || acc.userId} · Début :{' '}
                            <strong>{new Date(acc.activatedAt).toLocaleDateString('fr-FR')}</strong> · Fin :{' '}
                            <strong>
                              {acc.expiresAt
                                ? new Date(acc.expiresAt).toLocaleDateString('fr-FR')
                                : 'Unique'}
                            </strong>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                          <div className="px-3 py-1.5 rounded-xl bg-brand-navy text-white text-center">
                            <span className="text-[10px] text-slate-300 block">Disponibles</span>
                            <strong className="text-brand-green tabular-nums">
                              {acc.creditsAvailable}
                            </strong>
                          </div>
                          <Button
                            type="button"
                            variant={isOpen ? 'secondary' : 'outline'}
                            size="sm"
                            onClick={() => {
                              setExpandedSubUserId(isOpen ? null : acc.userId);
                              setActionReason('');
                              setSelectedPlanIdForAction(
                                acc.planId === 'free' ? 'docs-decouverte' : acc.planId
                              );
                            }}
                            className="rounded-xl text-xs whitespace-nowrap"
                          >
                            {isOpen ? 'Fermer' : 'Activer / Prolonger / Renouveler'}
                          </Button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="pt-4 border-t border-brand-grey space-y-4">
                          <div>
                            <label className="font-bold text-brand-navy/75 block mb-1">
                              Justification administrative (obligatoire pour toute modification) *
                            </label>
                            <input
                              type="text"
                              value={actionReason}
                              onChange={(e) => setActionReason(e.target.value)}
                              placeholder="Ex: Renouvellement confirmé, geste commercial, régularisation..."
                              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-brand-grey text-brand-navy"
                            />
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            {/* Activer une formule */}
                            <div className="p-3.5 rounded-2xl bg-white border border-brand-grey space-y-2.5">
                              <span className="font-black text-brand-navy uppercase block">
                                Activer / Changer de formule
                              </span>
                              <select
                                value={selectedPlanIdForAction}
                                onChange={(e) => setSelectedPlanIdForAction(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-brand-grey text-brand-navy font-semibold"
                              >
                                {(dashboard?.plans || []).map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name} ({p.credits} crédits · {p.price} FCFA)
                                  </option>
                                ))}
                              </select>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={processingAction}
                                onClick={() => handleActivateManualPlan(acc)}
                                className="rounded-xl text-xs w-full"
                              >
                                <CheckCircle2 size={13} className="mr-1.5" />
                                Activer cette formule
                              </Button>
                            </div>

                            {/* Prolonger (+N jours) */}
                            <div className="p-3.5 rounded-2xl bg-white border border-brand-grey space-y-2.5">
                              <span className="font-black text-brand-navy uppercase block">
                                Prolonger la validité (jours)
                              </span>
                              <input
                                type="number"
                                min={1}
                                max={3650}
                                value={extendDays}
                                onChange={(e) =>
                                  setExtendDays(Math.max(1, Number(e.target.value) || 1))
                                }
                                className="w-full px-3 py-2 rounded-xl bg-brand-grey font-mono font-bold text-brand-navy"
                              />
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={processingAction}
                                onClick={() => handleExtendSubscription(acc)}
                                className="rounded-xl text-xs w-full"
                              >
                                <CalendarPlus size={13} className="mr-1.5" />
                                Prolonger de +{extendDays} j
                              </Button>
                            </div>

                            {/* Renouveler / Suspendre */}
                            <div className="p-3.5 rounded-2xl bg-white border border-brand-grey space-y-2.5">
                              <span className="font-black text-brand-navy uppercase block">
                                Renouvellement &amp; Statut
                              </span>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={processingAction}
                                onClick={() => handleRenewSubscription(acc, selectedPlanIdForAction)}
                                className="rounded-xl text-xs w-full"
                              >
                                <RefreshCw size={13} className="mr-1.5" />
                                Renouveler l&apos;abonnement
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={processingAction}
                                onClick={() => handleToggleSubscriptionStatus(acc)}
                                className={`rounded-xl text-xs w-full ${
                                  acc.status === 'suspended'
                                    ? 'text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                                    : 'text-red-600 border-red-200 hover:bg-red-50'
                                }`}
                              >
                                <Ban size={13} className="mr-1.5" />
                                {acc.status === 'suspended'
                                  ? 'Réactiver'
                                  : 'Suspendre'}
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Configuration des formules & tarifs */}
          {showPlanConfig && (
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-brand-navy uppercase">
                    Configuration des formules &amp; tarifs ({dashboard?.plans.length || 0})
                  </h3>
                  <p className="text-xs text-brand-navy/60">
                    Modifiez les prix (FCFA), crédits inclus, durée ou créez une nouvelle formule.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowNewPlanForm((v) => !v)}
                  className="rounded-xl text-xs"
                >
                  <Plus size={14} className="mr-1.5" />
                  Nouvelle formule
                </Button>
              </div>

              {showNewPlanForm && (
                <form
                  onSubmit={handleCreatePlan}
                  className="p-5 rounded-2xl bg-brand-navy text-white space-y-4 text-xs"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <input
                      required
                      type="text"
                      value={newPlan.name}
                      onChange={(e) => setNewPlan({ ...newPlan, name: e.target.value })}
                      placeholder="Nom de la formule *"
                      className="px-3 py-2.5 rounded-xl bg-white text-brand-navy font-semibold"
                    />
                    <input
                      required
                      type="number"
                      min={0}
                      value={newPlan.price}
                      onChange={(e) => setNewPlan({ ...newPlan, price: Number(e.target.value) })}
                      placeholder="Prix FCFA"
                      className="px-3 py-2.5 rounded-xl bg-white text-brand-navy font-mono"
                    />
                    <input
                      required
                      type="number"
                      min={1}
                      value={newPlan.credits}
                      onChange={(e) => setNewPlan({ ...newPlan, credits: Number(e.target.value) })}
                      placeholder="Crédits"
                      className="px-3 py-2.5 rounded-xl bg-white text-brand-navy font-mono"
                    />
                    <input
                      required
                      type="number"
                      min={1}
                      value={newPlan.validityDays}
                      onChange={(e) =>
                        setNewPlan({ ...newPlan, validityDays: Number(e.target.value) })
                      }
                      placeholder="Validité (jours)"
                      className="px-3 py-2.5 rounded-xl bg-white text-brand-navy font-mono"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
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
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(dashboard?.plans || []).map((plan) => {
                  const draft = draftPlans[plan.id] || plan;
                  return (
                    <div
                      key={plan.id}
                      className="p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={draft.name}
                          onChange={(e) =>
                            setDraftPlans((prev) => ({
                              ...prev,
                              [plan.id]: { ...draft, name: e.target.value },
                            }))
                          }
                          className="font-bold text-brand-navy bg-white px-3 py-1.5 rounded-xl border border-brand-grey w-full"
                        />
                        <label className="inline-flex items-center gap-1.5 font-bold shrink-0">
                          <input
                            type="checkbox"
                            checked={draft.isActive}
                            onChange={(e) =>
                              setDraftPlans((prev) => ({
                                ...prev,
                                [plan.id]: { ...draft, isActive: e.target.checked },
                              }))
                            }
                            className="rounded text-brand-green"
                          />
                          <span>{draft.isActive ? 'Active' : 'Off'}</span>
                        </label>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block font-bold text-brand-navy/60 mb-1">Prix (FCFA)</label>
                          <input
                            type="number"
                            min={0}
                            value={draft.price}
                            onChange={(e) =>
                              setDraftPlans((prev) => ({
                                ...prev,
                                [plan.id]: { ...draft, price: Math.max(0, Number(e.target.value)) },
                              }))
                            }
                            className="w-full px-2.5 py-2 rounded-xl bg-white border border-brand-grey font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-brand-navy/60 mb-1">Crédits</label>
                          <input
                            type="number"
                            min={0}
                            value={draft.credits}
                            onChange={(e) =>
                              setDraftPlans((prev) => ({
                                ...prev,
                                [plan.id]: { ...draft, credits: Math.max(0, Math.floor(Number(e.target.value))) },
                              }))
                            }
                            className="w-full px-2.5 py-2 rounded-xl bg-white border border-brand-grey font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-brand-navy/60 mb-1">Validité (j)</label>
                          <input
                            type="number"
                            min={1}
                            disabled={Boolean(draft.isSingleUse)}
                            value={draft.isSingleUse ? '' : draft.validityDays ?? 30}
                            placeholder={draft.isSingleUse ? 'Unique' : '30'}
                            onChange={(e) =>
                              setDraftPlans((prev) => ({
                                ...prev,
                                [plan.id]: {
                                  ...draft,
                                  validityDays: Math.max(1, Math.floor(Number(e.target.value))),
                                },
                              }))
                            }
                            className="w-full px-2.5 py-2 rounded-xl bg-white border border-brand-grey font-mono disabled:bg-slate-100"
                          />
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        value={draft.description || ''}
                        onChange={(e) =>
                          setDraftPlans((prev) => ({
                            ...prev,
                            [plan.id]: { ...draft, description: e.target.value },
                          }))
                        }
                        placeholder="Description affichée..."
                        className="w-full px-2.5 py-2 rounded-xl bg-white border border-brand-grey text-brand-navy"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-1.5 text-brand-navy/70 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(draft.isSingleUse)}
                            onChange={(e) =>
                              setDraftPlans((prev) => ({
                                ...prev,
                                [plan.id]: {
                                  ...draft,
                                  isSingleUse: e.target.checked,
                                  validityDays: e.target.checked ? null : draft.validityDays || 30,
                                },
                              }))
                            }
                            className="rounded text-brand-green"
                          />
                          Utilisation unique
                        </label>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={savingPlanId === plan.id}
                          onClick={() => handleSavePlan(plan.id)}
                          className="rounded-xl text-xs"
                        >
                          <Save size={13} className="mr-1" />
                          Sauver
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================
          4. GESTION DES CRÉDITS
      ==================================================================== */}
      {section === 'credits' && dashboard && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-1">
                Total crédits utilisés
              </span>
              <div className="text-2xl font-black text-brand-navy tabular-nums">
                {dashboard.totalCreditsUsed}
              </div>
            </div>
            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-1">
                Crédits disponibles (tous membres)
              </span>
              <div className="text-2xl font-black text-brand-green tabular-nums">
                {dashboard.totalCreditsAvailable}
              </div>
            </div>
            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-1">
                Opérations enregistrées
              </span>
              <div className="text-2xl font-black text-brand-navy tabular-nums">
                {dashboard.creditTransactions.length}
              </div>
            </div>
          </div>

          {/* Ajustement rapide par membre */}
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-4">
            <h3 className="text-base font-black text-brand-navy uppercase">
              Soldes crédits par membre &amp; ajustement manuel ({mergedMemberAccounts.length})
            </h3>
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {mergedMemberAccounts.map((acc) => (
                <div
                  key={acc.userId}
                  className="p-4 rounded-2xl bg-brand-grey/35 border border-brand-grey flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-extrabold text-brand-navy">
                      {acc.userName || acc.userEmail || acc.userId}{' '}
                      <span className="text-brand-navy/55 font-normal">({acc.planName})</span>
                    </div>
                    <div className="text-[11px] text-brand-navy/65 tabular-nums mt-0.5">
                      Attribués : <strong>{acc.creditsTotal}</strong> · Utilisés :{' '}
                      <strong>{acc.creditsUsed}</strong> · Disponibles :{' '}
                      <strong className="text-brand-green">{acc.creditsAvailable}</strong>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setInspectedUserId(acc.userId);
                        setSection('members');
                      }}
                      className="rounded-xl text-xs whitespace-nowrap"
                    >
                      Ajouter / Retirer crédits
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Historique des opérations sur crédits */}
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-brand-navy uppercase">
                  Historique des opérations de crédits ({filteredCreditTransactions.length})
                </h3>
                <p className="text-xs text-brand-navy/60 mt-0.5">
                  Identifie précisément chaque crédit consommé par génération de document, chaque ajout/retrait manuel et chaque renouvellement.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all' as const, label: 'Toutes' },
                  { id: 'consume' as const, label: 'Consommés (IA)' },
                  { id: 'manual' as const, label: 'Manuels (+/-)' },
                  { id: 'subscription' as const, label: 'Abonnements' },
                  { id: 'free' as const, label: 'Gratuits' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCreditTxFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                      creditTxFilter === f.id
                        ? 'bg-brand-navy text-white'
                        : 'bg-brand-grey text-brand-navy/75'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredCreditTransactions.length === 0 ? (
              <p className="text-xs text-brand-navy/55 py-8 text-center">
                Aucune opération dans cette catégorie.
              </p>
            ) : (
              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {filteredCreditTransactions.map((tx: CreditTransaction) => (
                  <div
                    key={tx.id}
                    className="p-3.5 rounded-2xl bg-brand-grey/35 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-white border border-brand-grey text-[10px] font-bold uppercase text-brand-navy">
                          {txTypeLabel(tx.type)}
                        </span>
                        <span className="font-bold text-brand-navy">{tx.reason}</span>
                      </div>
                      <div className="text-[11px] text-brand-navy/65">
                        Membre : <strong>{tx.userName || tx.userEmail || tx.userId}</strong>
                        {tx.actorEmail ? ` · Acteur : ${tx.actorEmail}` : ''} ·{' '}
                        <span className="tabular-nums">
                          {new Date(tx.createdAt).toLocaleString('fr-FR')}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 tabular-nums">
                      <span
                        className={`font-black ${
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
      )}

      {/* ===================================================================
          5. GESTION DES DOCUMENTS (MÉTADONNÉES + CONFIDENTIALITÉ)
      ==================================================================== */}
      {section === 'documents' && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-brand-navy/5 border border-brand-navy/15 text-xs text-brand-navy/85 flex items-start gap-2.5">
            <Lock size={16} className="text-brand-green shrink-0 mt-0.5" />
            <span>
              <strong>Confidentialité des documents privés :</strong> seuls les métadonnées (titre, type, membre, dates, statut, exports PDF et crédits consommés) sont affichées aux administrateurs autorisés. Le texte privé des documents reste strictement protégé et chaque consultation est enregistrée.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'list' as const, label: `Documents (${filteredDocuments.length})` },
              {
                id: 'ai_logs' as const,
                label: `Suivi IA & Erreurs (${genStats?.totalErrors || 0} err.)`,
              },
              {
                id: 'pdf_exports' as const,
                label: `Exports PDF (${pdfStats?.totalExported || 0})`,
              },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setDocSubMode(m.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                  docSubMode === m.id
                    ? 'bg-brand-navy text-white'
                    : 'bg-white border border-brand-grey text-brand-navy/75'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {docSubMode === 'list' && (
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    refreshLibraryConsultation(librarySearch);
                  }}
                  className="flex flex-wrap gap-2"
                >
                  <div className="relative">
                    <Search
                      size={15}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/40"
                    />
                    <input
                      type="search"
                      value={librarySearch}
                      onChange={(e) => setLibrarySearch(e.target.value)}
                      placeholder="Titre, membre ou e-mail..."
                      className="pl-9 pr-4 py-2.5 rounded-xl bg-brand-grey text-xs font-medium text-brand-navy w-60"
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    disabled={loadingLibrary}
                    className="rounded-xl text-xs"
                  >
                    Consulter / Journaliser
                  </Button>
                </form>

                <div className="flex flex-wrap gap-2">
                  <select
                    value={docKindFilter}
                    onChange={(e) =>
                      setDocKindFilter(e.target.value as 'all' | 'generated_doc' | 'draft')
                    }
                    className="px-3 py-2 rounded-xl bg-brand-grey text-xs font-bold text-brand-navy"
                  >
                    <option value="all">Générés &amp; Brouillons</option>
                    <option value="generated_doc">Documents générés (1 crédit)</option>
                    <option value="draft">Brouillons (0 crédit)</option>
                  </select>

                  <select
                    value={docStatusFilter}
                    onChange={(e) => setDocStatusFilter(e.target.value as 'all' | DocLibraryStatus)}
                    className="px-3 py-2 rounded-xl bg-brand-grey text-xs font-bold text-brand-navy"
                  >
                    <option value="all">Tous les statuts</option>
                    <option value="brouillon">Brouillon</option>
                    <option value="genere">Généré</option>
                    <option value="modifie">Modifié</option>
                    <option value="exporte_pdf">Exporté PDF</option>
                  </select>

                  <select
                    value={docTypeFilter}
                    onChange={(e) => setDocTypeFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-brand-grey text-xs font-bold text-brand-navy"
                  >
                    <option value="all">Tous les types</option>
                    {uniqueDocTypesInUse.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredDocuments.length === 0 ? (
                <p className="text-xs text-brand-navy/55 py-10 text-center">
                  Aucun document enregistré pour ces filtres.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                  {filteredDocuments.map((item) => (
                    <div
                      key={`${item.kind}-${item.id}`}
                      className="p-4 rounded-2xl bg-brand-grey/35 border border-brand-grey flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-sm text-brand-navy truncate">
                            {item.title}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-white border border-brand-grey text-[10px] font-bold uppercase text-brand-navy">
                            {item.status === 'exporte_pdf'
                              ? 'Exporté en PDF'
                              : item.status === 'modifie'
                              ? 'Modifié'
                              : item.status === 'genere'
                              ? 'Généré IA'
                              : 'Brouillon'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                              item.creditsConsumed > 0
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {item.creditsConsumed} crédit{item.creditsConsumed > 1 ? 's' : ''} consommé
                            {item.creditsConsumed > 1 ? 's' : ''}
                          </span>
                        </div>
                        <p className="text-brand-navy/75">
                          Type : <strong>{item.templateName}</strong> ({item.categoryName}) · Membre :{' '}
                          <strong>{item.userName || item.userEmail || item.userId}</strong>
                        </p>
                      </div>

                      <div className="text-[11px] text-brand-navy/60 shrink-0 md:text-right tabular-nums">
                        <div>Créé : {new Date(item.createdAt).toLocaleString('fr-FR')}</div>
                        {item.pdfCount > 0 && (
                          <div className="font-bold text-brand-green">
                            {item.pdfCount} export(s) PDF
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {docSubMode === 'ai_logs' && genStats && (
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-4">
              <h3 className="text-base font-black text-brand-navy uppercase flex items-center gap-2">
                <Sparkles size={16} className="text-brand-green" />
                Journal des générations IA ({genStats.logs.length})
              </h3>
              {!genStats.aiConfigured && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                  Service IA en attente de configuration serveur (variable <strong>GEMINI_API_KEY</strong>).
                </div>
              )}
              {genStats.logs.length === 0 ? (
                <p className="text-xs text-brand-navy/55 py-6 text-center">
                  Aucune tentative de génération IA enregistrée.
                </p>
              ) : (
                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {genStats.logs.map((log) => (
                    <div
                      key={log.id}
                      className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                        log.status === 'success'
                          ? 'bg-emerald-50/40 border-emerald-200'
                          : 'bg-red-50/60 border-red-200'
                      }`}
                    >
                      <div>
                        <strong className="text-brand-navy">{log.templateName}</strong> ·{' '}
                        <span>{log.userEmail || log.userId}</span>
                        {log.errorMessage && (
                          <p className="text-red-700 font-medium mt-0.5">{log.errorMessage}</p>
                        )}
                      </div>
                      <span className="text-[11px] text-brand-navy/60 tabular-nums shrink-0">
                        {log.status === 'success' ? 'Succès' : log.errorCode || 'Erreur'} ·{' '}
                        {new Date(log.createdAt).toLocaleString('fr-FR')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {docSubMode === 'pdf_exports' && pdfStats && (
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-4">
              <h3 className="text-base font-black text-brand-navy uppercase flex items-center gap-2">
                <FileDown size={16} className="text-brand-green" />
                Fichiers PDF exportés ({pdfStats.exports.length})
              </h3>
              {pdfStats.exports.length === 0 ? (
                <p className="text-xs text-brand-navy/55 py-6 text-center">
                  Aucun export PDF enregistré.
                </p>
              ) : (
                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {pdfStats.exports.map((rec) => (
                    <div
                      key={rec.id}
                      className="p-3.5 rounded-2xl bg-brand-grey/35 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <strong className="text-brand-navy">{rec.documentName}</strong> ·{' '}
                        <span>{rec.pageFormat}</span> ·{' '}
                        <span>{formatFileSizeLabel(rec.fileSize)}</span>
                        <div className="text-[11px] text-brand-navy/65">
                          {rec.templateName} · {rec.userEmail || rec.userId}
                        </div>
                      </div>
                      <span className="text-[11px] text-brand-navy/60 tabular-nums shrink-0">
                        {new Date(rec.exportedAt).toLocaleString('fr-FR')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================
          6. GESTION DES MODÈLES & CHAMPS DE FORMULAIRE + PRÉSENTATIONS
      ==================================================================== */}
      {section === 'templates' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTemplateViewMode('catalog')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                templateViewMode === 'catalog'
                  ? 'bg-brand-navy text-white'
                  : 'bg-white border border-brand-grey text-brand-navy/75'
              }`}
            >
              Modèles &amp; Champs du formulaire ({catalog.templates.length})
            </button>
            <button
              type="button"
              onClick={() => setTemplateViewMode('presentations')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                templateViewMode === 'presentations'
                  ? 'bg-brand-navy text-white'
                  : 'bg-white border border-brand-grey text-brand-navy/75'
              }`}
            >
              <Palette size={14} className={templateViewMode === 'presentations' ? 'text-brand-green' : ''} />
              Modèles visuels ({presentationModels.filter((m) => m.isActive).length}/{presentationModels.length})
            </button>
          </div>

          {templateViewMode === 'presentations' ? (
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-black text-brand-navy uppercase">
                    Présentations visuelles de mise en page
                  </h3>
                  <p className="text-xs text-brand-navy/60 mt-1">
                    Activez ou ajustez les présentations (CV, Lettres, Factures, Rapports), polices et couleurs par défaut.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={savingPresentations}
                  onClick={() => handleSavePresentationModels()}
                  className="rounded-xl text-xs shrink-0"
                >
                  {savingPresentations ? 'Enregistrement...' : 'Enregistrer les présentations'}
                </Button>
              </div>
              <div className="space-y-3">
                {presentationModels.map((model) => (
                  <div
                    key={model.id}
                    className={`p-4 rounded-2xl border space-y-3 text-xs ${
                      model.isActive
                        ? 'bg-brand-grey/35 border-brand-grey'
                        : 'bg-slate-100 border-slate-200 opacity-75'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-brand-navy text-white font-bold uppercase text-[10px]">
                          {model.family}
                        </span>
                        <code className="text-[11px] font-mono text-brand-navy/70">{model.id}</code>
                      </div>
                      <button
                        type="button"
                        disabled={savingPresentations}
                        onClick={() => void handleTogglePresentationActive(model.id)}
                        className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold ${
                          model.isActive
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-slate-200 border-slate-300 text-slate-700'
                        }`}
                      >
                        {model.isActive ? 'Actif' : 'Désactivé'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        value={model.name}
                        onChange={(e) =>
                          setPresentationModels((prev) =>
                            prev.map((m) =>
                              m.id === model.id ? { ...m, name: e.target.value } : m
                            )
                          )
                        }
                        className="px-3 py-2 rounded-xl bg-white border border-brand-grey font-bold text-brand-navy"
                      />
                      <select
                        value={model.defaultFont}
                        onChange={(e) =>
                          setPresentationModels((prev) =>
                            prev.map((m) =>
                              m.id === model.id
                                ? { ...m, defaultFont: e.target.value as DocFontChoice }
                                : m
                            )
                          )
                        }
                        className="px-3 py-2 rounded-xl bg-white border border-brand-grey text-brand-navy"
                      >
                        <option value="sans">Moderne (Sans)</option>
                        <option value="serif">Classique (Serif)</option>
                        <option value="editorial">Éditoriale</option>
                        <option value="clean">Épurée</option>
                      </select>
                      <select
                        value={model.defaultAccentColor}
                        onChange={(e) =>
                          setPresentationModels((prev) =>
                            prev.map((m) =>
                              m.id === model.id
                                ? { ...m, defaultAccentColor: e.target.value }
                                : m
                            )
                          )
                        }
                        className="px-3 py-2 rounded-xl bg-white border border-brand-grey text-brand-navy"
                      >
                        {DOC_ACCENT_PALETTE.map((sw) => (
                          <option key={sw.hex} value={sw.hex}>
                            {sw.label} ({sw.hex})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              {/* Formulaire d'ajout / édition de modèle + éditeur de champs requis */}
              <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-black text-brand-navy uppercase">
                      {templateForm.originalId
                        ? `Modifier le modèle : ${templateForm.name}`
                        : 'Ajouter un modèle de document'}
                    </h3>
                    <p className="text-xs text-brand-navy/60 mt-0.5">
                      Configurez le titre, la catégorie, la description, l&apos;accessibilité et les champs requis du formulaire membre.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowCategoryPanel((v) => !v)}
                      className="rounded-xl text-xs"
                    >
                      <FolderPlus size={14} className="mr-1.5" />
                      {showCategoryPanel ? 'Masquer catégories' : 'Organiser catégories'}
                    </Button>
                    {templateForm.originalId && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setTemplateForm(EMPTY_TEMPLATE_FORM);
                          setEditingCustomFields([]);
                          setShowFieldsEditor(false);
                        }}
                        className="rounded-xl text-xs"
                      >
                        <X size={14} className="mr-1" />
                        Annuler
                      </Button>
                    )}
                  </div>
                </div>

                <form onSubmit={handleSaveTemplate} className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="font-bold text-brand-navy/70 block mb-1">
                        Nom du modèle *
                      </label>
                      <input
                        required
                        type="text"
                        value={templateForm.name}
                        onChange={(e) =>
                          setTemplateForm((prev) => ({
                            ...prev,
                            name: e.target.value,
                            id: prev.originalId ? prev.id : slugifyDocId(e.target.value),
                          }))
                        }
                        placeholder="Ex: Attestation de stage"
                        className="w-full px-4 py-2.5 rounded-2xl bg-brand-grey font-medium text-brand-navy"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-brand-navy/70 block mb-1">Identifiant</label>
                      <input
                        type="text"
                        disabled={Boolean(templateForm.originalId)}
                        value={templateForm.id}
                        onChange={(e) =>
                          setTemplateForm({ ...templateForm, id: slugifyDocId(e.target.value) })
                        }
                        className="w-full px-4 py-2.5 rounded-2xl bg-brand-grey font-mono text-brand-navy disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-brand-navy/70 block mb-1">Catégorie</label>
                      <select
                        value={templateForm.categoryId}
                        onChange={(e) =>
                          setTemplateForm({ ...templateForm, categoryId: e.target.value })
                        }
                        className="w-full px-4 py-2.5 rounded-2xl bg-brand-grey font-medium text-brand-navy"
                      >
                        {sortedCategories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.code}. {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-bold text-brand-navy/70 block mb-1">Icône</label>
                      <select
                        value={templateForm.iconKey}
                        onChange={(e) =>
                          setTemplateForm({
                            ...templateForm,
                            iconKey: e.target.value as DocIconKey,
                          })
                        }
                        className="w-full px-4 py-2.5 rounded-2xl bg-brand-grey text-brand-navy"
                      >
                        {DOC_ICON_OPTIONS.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-bold text-brand-navy/70 block mb-1">
                        Accessibilité
                      </label>
                      <select
                        value={templateForm.accessLevel}
                        onChange={(e) =>
                          setTemplateForm({
                            ...templateForm,
                            accessLevel: e.target.value as DocAccessLevel,
                          })
                        }
                        className="w-full px-4 py-2.5 rounded-2xl bg-brand-grey text-brand-navy"
                      >
                        <option value="all">Public &amp; membres</option>
                        <option value="members_only">Membres connectés uniquement</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-bold text-brand-navy/70 block mb-1">Ordre</label>
                      <input
                        type="number"
                        min={1}
                        value={templateForm.sortOrder}
                        onChange={(e) =>
                          setTemplateForm({
                            ...templateForm,
                            sortOrder: Number(e.target.value) || 1,
                          })
                        }
                        className="w-full px-4 py-2.5 rounded-2xl bg-brand-grey font-mono text-brand-navy"
                      />
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="font-bold text-brand-navy/70 block mb-1">
                        Description *
                      </label>
                      <input
                        required
                        type="text"
                        value={templateForm.description}
                        onChange={(e) =>
                          setTemplateForm({ ...templateForm, description: e.target.value })
                        }
                        placeholder="Courte description affichée dans le catalogue..."
                        className="w-full px-4 py-2.5 rounded-2xl bg-brand-grey text-brand-navy"
                      />
                    </div>
                  </div>

                  {/* Éditeur de champs requis du formulaire */}
                  <div className="p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-black text-brand-navy uppercase">
                          Champs requis du formulaire intelligent
                        </span>
                        <p className="text-[11px] text-brand-navy/60">
                          Personnalisez les champs demandés au membre avant la génération IA.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleOpenFieldsForNewTemplate}
                        className="rounded-xl text-xs"
                      >
                        <ListChecks size={13} className="mr-1.5" />
                        {showFieldsEditor
                          ? `Masquer l'éditeur (${editingCustomFields.length})`
                          : 'Configurer les champs du formulaire'}
                      </Button>
                    </div>

                    {showFieldsEditor && (
                      <div className="space-y-2.5 pt-2">
                        {editingCustomFields.map((field, idx) => (
                          <div
                            key={`${field.name}-${idx}`}
                            className="p-3 rounded-xl bg-white border border-brand-grey grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                          >
                            <input
                              type="text"
                              value={field.label}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditingCustomFields((prev) =>
                                  prev.map((f, i) =>
                                    i === idx ? { ...f, label: val } : f
                                  )
                                );
                              }}
                              placeholder="Libellé du champ *"
                              className="sm:col-span-4 px-2.5 py-2 rounded-lg bg-brand-grey font-semibold text-brand-navy"
                            />
                            <input
                              type="text"
                              value={field.name}
                              onChange={(e) => {
                                const val = slugifyDocId(e.target.value);
                                setEditingCustomFields((prev) =>
                                  prev.map((f, i) => (i === idx ? { ...f, name: val } : f))
                                );
                              }}
                              placeholder="identifiant"
                              className="sm:col-span-3 px-2.5 py-2 rounded-lg bg-brand-grey font-mono text-brand-navy"
                            />
                            <select
                              value={field.type}
                              onChange={(e) => {
                                const val = e.target.value as CustomDocFieldType;
                                setEditingCustomFields((prev) =>
                                  prev.map((f, i) => (i === idx ? { ...f, type: val } : f))
                                );
                              }}
                              className="sm:col-span-2 px-2 py-2 rounded-lg bg-brand-grey text-brand-navy"
                            >
                              <option value="text">Texte</option>
                              <option value="textarea">Zone texte</option>
                              <option value="date">Date</option>
                              <option value="number">Nombre</option>
                              <option value="email">E-mail</option>
                              <option value="tel">Téléphone</option>
                            </select>
                            <label className="sm:col-span-2 inline-flex items-center gap-1.5 font-bold text-brand-navy cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(field.required)}
                                onChange={(e) =>
                                  setEditingCustomFields((prev) =>
                                    prev.map((f, i) =>
                                      i === idx ? { ...f, required: e.target.checked } : f
                                    )
                                  )
                                }
                                className="rounded text-brand-green"
                              />
                              <span>Requis</span>
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingCustomFields((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="sm:col-span-1 p-1.5 text-red-500 hover:bg-red-50 rounded-lg justify-self-end"
                              title="Retirer ce champ"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}

                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setEditingCustomFields((prev) => [
                                ...prev,
                                {
                                  name: `champ-${prev.length + 1}`,
                                  label: `Nouveau champ ${prev.length + 1}`,
                                  type: 'text',
                                  required: true,
                                  colSpan: 1,
                                },
                              ])
                            }
                            className="rounded-xl text-xs"
                          >
                            <Plus size={13} className="mr-1" />
                            Ajouter un champ
                          </Button>
                          {templateForm.originalId && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                const orig = catalog.templates.find(
                                  (t) => t.id === templateForm.originalId
                                );
                                if (orig) {
                                  setEditingCustomFields(
                                    getDefaultFieldsForTemplate({ ...orig, customFields: undefined })
                                  );
                                }
                              }}
                              className="rounded-xl text-xs"
                            >
                              <RotateCcw size={13} className="mr-1" />
                              Champs par défaut
                            </Button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <label className="inline-flex items-center gap-2 font-bold text-brand-navy cursor-pointer">
                      <input
                        type="checkbox"
                        checked={templateForm.isActive}
                        onChange={(e) =>
                          setTemplateForm({ ...templateForm, isActive: e.target.checked })
                        }
                        className="rounded text-brand-green"
                      />
                      <span>Modèle actif et visible dans le catalogue</span>
                    </label>
                    <Button
                      type="submit"
                      disabled={savingTemplate}
                      variant="secondary"
                      size="sm"
                      className="rounded-xl text-xs"
                    >
                      <Save size={14} className="mr-1.5" />
                      {templateForm.originalId
                        ? 'Enregistrer le modèle'
                        : 'Ajouter au catalogue'}
                    </Button>
                  </div>
                </form>
              </div>

              {showCategoryPanel && (
                <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-base font-black text-brand-navy uppercase">
                      Catégories SANDRINO DOCS ({sortedCategories.length})
                    </h3>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        const updated = await docsCatalogService.resetToDefaults(
                          effectiveAdmin.email
                        );
                        setCatalog(updated);
                        onNotifySuccess('Catalogue réinitialisé.');
                      }}
                      className="rounded-xl text-xs"
                    >
                      <RotateCcw size={13} className="mr-1.5" />
                      Réinitialiser
                    </Button>
                  </div>

                  <form
                    onSubmit={handleSaveCategory}
                    className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs bg-brand-grey/40 p-4 rounded-2xl"
                  >
                    <input
                      type="text"
                      placeholder="Code (ex: G)"
                      value={categoryForm.code}
                      onChange={(e) => setCategoryForm({ ...categoryForm, code: e.target.value })}
                      className="px-3 py-2 rounded-xl bg-white border border-brand-grey font-bold text-brand-navy"
                    />
                    <input
                      required
                      type="text"
                      placeholder="Nom catégorie *"
                      value={categoryForm.name}
                      onChange={(e) =>
                        setCategoryForm((prev) => ({
                          ...prev,
                          name: e.target.value,
                          id: prev.originalId ? prev.id : slugifyDocId(e.target.value),
                        }))
                      }
                      className="px-3 py-2 rounded-xl bg-white border border-brand-grey text-brand-navy"
                    />
                    <input
                      type="text"
                      placeholder="Description"
                      value={categoryForm.description}
                      onChange={(e) =>
                        setCategoryForm({ ...categoryForm, description: e.target.value })
                      }
                      className="px-3 py-2 rounded-xl bg-white border border-brand-grey text-brand-navy"
                    />
                    <Button type="submit" variant="primary" size="sm" className="rounded-xl text-xs">
                      {categoryForm.originalId ? 'Mettre à jour' : 'Ajouter catégorie'}
                    </Button>
                  </form>

                  <div className="space-y-2">
                    {sortedCategories.map((cat) => (
                      <div
                        key={cat.id}
                        className="p-3 rounded-2xl bg-brand-grey/35 border border-brand-grey flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <strong className="text-brand-navy">
                            {cat.code}. {cat.name}
                          </strong>
                          <p className="text-brand-navy/60">{cat.description}</p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setCategoryForm({
                              originalId: cat.id,
                              id: cat.id,
                              code: cat.code,
                              name: cat.name,
                              description: cat.description,
                              sortOrder: cat.sortOrder,
                            })
                          }
                          className="rounded-xl text-xs"
                        >
                          Modifier
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Liste des modèles */}
              <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <h3 className="text-base font-black text-brand-navy uppercase">
                    Modèles du catalogue ({filteredTemplates.length})
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Rechercher modèle..."
                      className="px-3.5 py-2 rounded-xl bg-brand-grey text-xs text-brand-navy"
                    />
                    <select
                      value={filterCategoryId}
                      onChange={(e) => setFilterCategoryId(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-brand-grey text-xs font-bold text-brand-navy"
                    >
                      <option value="all">Toutes catégories</option>
                      {sortedCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code}. {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {filteredTemplates.map((doc) => {
                    const cat = categoryMap[doc.categoryId];
                    return (
                      <div
                        key={doc.id}
                        className={`p-4 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs ${
                          doc.isActive
                            ? 'bg-brand-grey/35 border-brand-grey'
                            : 'bg-slate-100 border-slate-200 opacity-75'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="h-9 w-9 rounded-xl bg-brand-navy text-white flex items-center justify-center shrink-0">
                            <DocIcon iconKey={doc.iconKey} size={16} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-extrabold text-sm text-brand-navy">
                                {doc.name}
                              </span>
                              <code className="px-1.5 py-0.5 rounded bg-white border border-brand-grey text-[10px] font-mono text-brand-navy/65">
                                {doc.id}
                              </code>
                              {Array.isArray(doc.customFields) && doc.customFields.length > 0 && (
                                <span className="px-2 py-0.5 rounded bg-emerald-50 text-brand-green border border-emerald-200 text-[10px] font-bold">
                                  {doc.customFields.length} champs configurés
                                </span>
                              )}
                            </div>
                            <p className="text-brand-navy/65 mt-0.5 line-clamp-1">{doc.description}</p>
                            <p className="text-[11px] font-bold text-brand-green mt-0.5">
                              {cat ? `${cat.code}. ${cat.name}` : doc.categoryId}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              const updated = await docsCatalogService.toggleTemplateActive(
                                doc.id,
                                effectiveAdmin.email
                              );
                              setCatalog(updated);
                              onNotifySuccess(
                                doc.isActive
                                  ? `Modèle « ${doc.name} » désactivé.`
                                  : `Modèle « ${doc.name} » activé.`
                              );
                            }}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-[11px] font-bold ${
                              doc.isActive
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                : 'bg-slate-200 border-slate-300 text-slate-700'
                            }`}
                          >
                            {doc.isActive ? <Eye size={13} /> : <EyeOff size={13} />}
                            {doc.isActive ? 'Actif' : 'Inactif'}
                          </button>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleEditTemplate(doc)}
                            className="rounded-xl text-xs whitespace-nowrap"
                          >
                            <Edit3 size={13} className="mr-1" />
                            Modifier &amp; Champs
                          </Button>

                          <button
                            type="button"
                            onClick={async () => {
                              const updated = await docsCatalogService.deleteTemplate(
                                doc.id,
                                effectiveAdmin.email
                              );
                              setCatalog(updated);
                              onNotifySuccess(`Modèle « ${doc.name} » supprimé.`);
                            }}
                            className="p-2 text-red-500 hover:bg-red-50 rounded-xl"
                            title="Supprimer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ===================================================================
          6B. ASSISTANT IA, PARAMÈTRES & STATISTIQUES (PARTIE 13)
      ==================================================================== */}
      {section === 'ai' && (
        <div className="space-y-6">
          {/* Statistiques réelles d'utilisation IA */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-1">
                Appels IA totaux
              </span>
              <div className="text-2xl font-black text-brand-navy tabular-nums">
                {aiStats?.totalRequests ?? 0}
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1 tabular-nums">
                {aiStats?.totalSuccess ?? 0} succès · {aiStats?.totalErrors ?? 0} erreur(s)
              </p>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-1">
                Générations documents
              </span>
              <div className="text-2xl font-black text-brand-green tabular-nums">
                {aiStats?.totalDocumentGenerations ?? 0}
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1">
                Formulaires &amp; création libre
              </p>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-1">
                Assistant rédactionnel
              </span>
              <div className="text-2xl font-black text-brand-navy tabular-nums">
                {aiStats?.totalAssistantRequests ?? 0}
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1">
                Corrections, résumés, traductions
              </p>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-1">
                Crédits IA consommés
              </span>
              <div className="text-2xl font-black text-brand-navy tabular-nums">
                {aiStats?.totalCreditsConsumed ?? 0}
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1">
                Débits confirmés uniquement
              </p>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-1">
                Coût technique estimé
              </span>
              <div className="text-2xl font-black text-brand-navy tabular-nums">
                {aiStats && aiStats.estimatedTechnicalCostUsd !== null
                  ? `$${aiStats.estimatedTechnicalCostUsd.toFixed(4)}`
                  : 'Non disponible'}
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1 tabular-nums">
                {aiStats && (aiStats.totalInputTokens > 0 || aiStats.totalOutputTokens > 0)
                  ? `${aiStats.totalInputTokens.toLocaleString('fr-FR')} in / ${aiStats.totalOutputTokens.toLocaleString('fr-FR')} out`
                  : 'Basé sur les tokens API réels'}
              </p>
            </div>
          </div>

          {/* Statut secret serveur en lecture seule (aucun champ clé API dans le navigateur) */}
          <div
            className={`p-4 sm:p-5 rounded-3xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
              aiStats?.aiConfigured
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <Lock size={16} className="shrink-0 mt-0.5" />
              <div>
                <p className="font-extrabold uppercase tracking-wider">
                  Fournisseur IA : Google Gemini ·{' '}
                  {aiStats?.aiConfigured
                    ? 'Clé serveur GEMINI_API_KEY active'
                    : 'Clé serveur GEMINI_API_KEY absente'}
                </p>
                <p className="text-[11px] opacity-80 mt-0.5">
                  La clé API reste strictement stockée côté serveur (Settings &gt; Secrets). Aucune clé secrète n&apos;est exposée ou modifiable depuis le navigateur.
                </p>
              </div>
            </div>
          </div>

          {/* Formulaire complet de configuration IA */}
          <form
            onSubmit={handleSaveAiConfig}
            className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-brand-grey">
              <div>
                <h3 className="text-lg font-black text-brand-navy uppercase flex items-center gap-2">
                  <Sparkles size={18} className="text-brand-green" />
                  Paramètres du moteur IA &amp; tarification crédits
                </h3>
                <p className="text-xs text-brand-navy/60 mt-0.5">
                  Contrôle le modèle actif, le niveau de raisonnement, les quotas de sécurité, les fonctionnalités activées et le coût en crédits.
                </p>
              </div>
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                disabled={savingAiConfig}
                className="rounded-xl text-xs whitespace-nowrap shrink-0"
              >
                {savingAiConfig ? (
                  <>
                    <Loader2 size={14} className="animate-spin mr-1.5" />
                    Enregistrement...
                  </>
                ) : (
                  <>
                    <Save size={14} className="mr-1.5" />
                    Enregistrer la config IA
                  </>
                )}
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div>
                <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
                  Modèle Gemini actif
                </label>
                <select
                  value={draftAiConfig.activeModel}
                  onChange={(e) =>
                    setDraftAiConfig((c) => ({
                      ...c,
                      activeModel: e.target.value as AiModelId,
                    }))
                  }
                  className="w-full px-3 py-2.5 rounded-xl bg-brand-grey font-bold text-brand-navy border border-brand-grey"
                >
                  {AI_AVAILABLE_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
                  Niveau de réflexion
                </label>
                <select
                  value={draftAiConfig.thinkingLevel}
                  onChange={(e) =>
                    setDraftAiConfig((c) => ({
                      ...c,
                      thinkingLevel: e.target.value as AiThinkingChoice,
                    }))
                  }
                  className="w-full px-3 py-2.5 rounded-xl bg-brand-grey font-bold text-brand-navy border border-brand-grey"
                >
                  <option value="LOW">LOW (Rapide)</option>
                  <option value="MEDIUM">MEDIUM (Équilibré)</option>
                  <option value="HIGH">HIGH (Approfondi)</option>
                </select>
              </div>

              <div>
                <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
                  Ton par défaut
                </label>
                <select
                  value={draftAiConfig.defaultTone}
                  onChange={(e) =>
                    setDraftAiConfig((c) => ({
                      ...c,
                      defaultTone: e.target.value as AiAssistantTone,
                    }))
                  }
                  className="w-full px-3 py-2.5 rounded-xl bg-brand-grey font-bold text-brand-navy border border-brand-grey"
                >
                  <option value="formel">Formel</option>
                  <option value="commercial">Commercial</option>
                  <option value="diplomatique">Diplomatique</option>
                  <option value="concis">Concis</option>
                  <option value="persuasif">Persuasif</option>
                  <option value="academique">Académique</option>
                </select>
              </div>

              <div>
                <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
                  Langue par défaut
                </label>
                <input
                  type="text"
                  value={draftAiConfig.defaultLanguage}
                  onChange={(e) =>
                    setDraftAiConfig((c) => ({ ...c, defaultLanguage: e.target.value }))
                  }
                  className="w-full px-3 py-2.5 rounded-xl bg-brand-grey font-bold text-brand-navy border border-brand-grey"
                />
              </div>
            </div>

            {/* Limites anti-abus & Sécurité */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs pt-2 border-t border-brand-grey">
              <div>
                <label className="font-bold text-brand-navy/70 block mb-1">
                  Req / minute (membre)
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={draftAiConfig.rateLimitPerMinute}
                  onChange={(e) =>
                    setDraftAiConfig((c) => ({
                      ...c,
                      rateLimitPerMinute: Number(e.target.value) || 1,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-brand-grey font-mono font-bold text-brand-navy"
                />
              </div>
              <div>
                <label className="font-bold text-brand-navy/70 block mb-1">
                  Quota quotidien / membre
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={draftAiConfig.dailyLimitPerUser}
                  onChange={(e) =>
                    setDraftAiConfig((c) => ({
                      ...c,
                      dailyLimitPerUser: Number(e.target.value) || 1,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-brand-grey font-mono font-bold text-brand-navy"
                />
              </div>
              <div>
                <label className="font-bold text-brand-navy/70 block mb-1">
                  Délai min (secondes)
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={draftAiConfig.cooldownSeconds}
                  onChange={(e) =>
                    setDraftAiConfig((c) => ({
                      ...c,
                      cooldownSeconds: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-brand-grey font-mono font-bold text-brand-navy"
                />
              </div>
              <div>
                <label className="font-bold text-brand-navy/70 block mb-1">
                  Max caractères texte
                </label>
                <input
                  type="number"
                  min={500}
                  max={40000}
                  step={500}
                  value={draftAiConfig.maxInputChars}
                  onChange={(e) =>
                    setDraftAiConfig((c) => ({
                      ...c,
                      maxInputChars: Number(e.target.value) || 12000,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-brand-grey font-mono font-bold text-brand-navy"
                />
              </div>
              <div>
                <label className="font-bold text-brand-navy/70 block mb-1">
                  Max fichier joint (Mo)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={Math.round(draftAiConfig.maxFileBytes / (1024 * 1024))}
                  onChange={(e) =>
                    setDraftAiConfig((c) => ({
                      ...c,
                      maxFileBytes: Math.min(10, Math.max(1, Number(e.target.value) || 4)) * 1024 * 1024,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-brand-grey font-mono font-bold text-brand-navy"
                />
              </div>
              <div>
                <label className="font-bold text-brand-navy/70 block mb-1">
                  Timeout API (ms)
                </label>
                <input
                  type="number"
                  min={8000}
                  max={120000}
                  step={1000}
                  value={draftAiConfig.requestTimeoutMs}
                  onChange={(e) =>
                    setDraftAiConfig((c) => ({
                      ...c,
                      requestTimeoutMs: Number(e.target.value) || 60000,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-brand-grey font-mono font-bold text-brand-navy"
                />
              </div>
            </div>

            {/* Tarification par page & Illustrations par partie */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-2 border-t border-brand-grey items-end">
              <div>
                <label className="font-bold text-brand-navy/70 block mb-1">
                  Crédits / tranche de 10 pages (1–10 p. = 1, 11–20 p. = 2...)
                </label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={draftAiConfig.creditsPerPage ?? 1}
                  onChange={(e) =>
                    setDraftAiConfig((c) => ({
                      ...c,
                      creditsPerPage: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-brand-grey font-mono font-bold text-brand-navy"
                />
              </div>

              <div>
                <label className="font-bold text-brand-navy/70 block mb-1">
                  Max illustrations IA / document
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={draftAiConfig.maxImagesPerDocument ?? 6}
                  onChange={(e) =>
                    setDraftAiConfig((c) => ({
                      ...c,
                      maxImagesPerDocument: Math.max(1, Math.min(12, Number(e.target.value) || 6)),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-brand-grey font-mono font-bold text-brand-navy"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-brand-navy cursor-pointer pb-2">
                <input
                  type="checkbox"
                  checked={draftAiConfig.enableSectionImages !== false}
                  onChange={(e) =>
                    setDraftAiConfig((c) => ({ ...c, enableSectionImages: e.target.checked }))
                  }
                  className="h-4 w-4 rounded text-brand-green shrink-0"
                />
                <span>
                  Intégrer des illustrations vectorielles par partie (hors CV &amp; factures)
                </span>
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-brand-navy cursor-pointer">
              <input
                type="checkbox"
                checked={draftAiConfig.enableLegalDisclaimer}
                onChange={(e) =>
                  setDraftAiConfig((c) => ({ ...c, enableLegalDisclaimer: e.target.checked }))
                }
                className="h-4 w-4 rounded text-brand-green"
              />
              <span>
                Afficher l&apos;avertissement de relecture professionnelle sur les contrats, factures et documents juridiques/administratifs
              </span>
            </label>

            {/* Activation par fonctionnalité + Coût en crédits par action */}
            <div className="space-y-3 pt-3 border-t border-brand-grey">
              <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy">
                Fonctionnalités IA activées &amp; Coût par action (en crédits)
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="p-3 rounded-2xl bg-brand-grey/45 border border-brand-grey flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-bold text-brand-navy">
                    Génération guidée via formulaires du catalogue
                  </span>
                  <input
                    type="checkbox"
                    checked={draftAiConfig.enabledFeatures.generation}
                    onChange={(e) =>
                      setDraftAiConfig((c) => ({
                        ...c,
                        enabledFeatures: { ...c.enabledFeatures, generation: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 rounded text-brand-green"
                  />
                </label>

                <label className="p-3 rounded-2xl bg-brand-grey/45 border border-brand-grey flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-bold text-brand-navy">
                    Création intelligente libre par instructions françaises
                  </span>
                  <input
                    type="checkbox"
                    checked={draftAiConfig.enabledFeatures.promptDocument}
                    onChange={(e) =>
                      setDraftAiConfig((c) => ({
                        ...c,
                        enabledFeatures: { ...c.enabledFeatures, promptDocument: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 rounded text-brand-green"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                {AI_ASSISTANT_ACTIONS.map((act) => (
                  <div
                    key={act.id}
                    className="p-3 rounded-2xl bg-brand-grey/35 border border-brand-grey flex items-center justify-between gap-2"
                  >
                    <label className="inline-flex items-center gap-2 font-bold text-brand-navy cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={draftAiConfig.enabledFeatures[act.id] !== false}
                        onChange={(e) =>
                          setDraftAiConfig((c) => ({
                            ...c,
                            enabledFeatures: { ...c.enabledFeatures, [act.id]: e.target.checked },
                          }))
                        }
                        className="h-4 w-4 rounded text-brand-green shrink-0"
                      />
                      <span className="truncate">{act.label}</span>
                    </label>
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="number"
                        min={0}
                        max={50}
                        aria-label={`Coût crédits pour ${act.label}`}
                        value={draftAiConfig.featureCreditCosts[act.id] ?? act.defaultCost}
                        onChange={(e) =>
                          setDraftAiConfig((c) => ({
                            ...c,
                            featureCreditCosts: {
                              ...c.featureCreditCosts,
                              [act.id]: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                            },
                          }))
                        }
                        className="w-14 px-2 py-1 rounded-lg bg-white border border-slate-200 font-mono font-bold text-center text-brand-navy"
                      />
                      <span className="text-[10px] text-brand-navy/60 font-bold">cr.</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Coûts personnalisés par type de document intelligent */}
            <div className="space-y-3 pt-3 border-t border-brand-grey">
              <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy">
                Coût en crédits par type de document (défaut : 1 crédit)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {AI_SMART_DOC_TYPES.map((dt) => (
                  <div
                    key={dt.id}
                    className="px-3 py-2.5 rounded-xl bg-brand-grey/35 border border-brand-grey flex items-center justify-between gap-2"
                  >
                    <span className="font-bold text-brand-navy truncate">{dt.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="number"
                        min={0}
                        max={50}
                        aria-label={`Coût crédits pour ${dt.label}`}
                        value={draftAiConfig.templateCreditCosts[dt.id] ?? dt.defaultCreditCost}
                        onChange={(e) =>
                          setDraftAiConfig((c) => ({
                            ...c,
                            templateCreditCosts: {
                              ...c.templateCreditCosts,
                              [dt.id]: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                            },
                          }))
                        }
                        className="w-14 px-2 py-1 rounded-lg bg-white border border-slate-200 font-mono font-bold text-center text-brand-navy"
                      />
                      <span className="text-[10px] text-brand-navy/60 font-bold">cr.</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </form>

          {/* Top Types, Top Actions, Membres actifs & Historique IA récent */}
          {aiStats && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy">
                  Documents les plus demandés à l&apos;IA
                </h4>
                {aiStats.topDocTypes.length === 0 ? (
                  <p className="text-xs text-brand-navy/55">Aucune génération IA enregistrée.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {aiStats.topDocTypes.slice(0, 8).map((item) => (
                      <div
                        key={item.templateId}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-brand-grey/40"
                      >
                        <span className="font-bold text-brand-navy truncate">{item.templateName}</span>
                        <span className="font-black text-brand-green tabular-nums">{item.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy">
                  Actions Assistant les plus utilisées
                </h4>
                {aiStats.topActions.length === 0 ? (
                  <p className="text-xs text-brand-navy/55">Aucune action d&apos;assistant enregistrée.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {aiStats.topActions.slice(0, 8).map((act) => (
                      <div
                        key={act.actionId}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-brand-grey/40"
                      >
                        <span className="font-bold text-brand-navy truncate">{act.actionLabel}</span>
                        <span className="font-black text-brand-green tabular-nums">{act.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-brand-navy">
                  Membres les plus actifs sur l&apos;IA
                </h4>
                {aiStats.topMembers.length === 0 ? (
                  <p className="text-xs text-brand-navy/55">Aucun membre actif pour le moment.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {aiStats.topMembers.slice(0, 8).map((m) => (
                      <div
                        key={m.userId}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-brand-grey/40"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-brand-navy truncate">
                            {m.userName || m.userEmail || m.userId}
                          </div>
                          <div className="text-[10px] text-brand-navy/60 tabular-nums">
                            {m.creditsConsumed} crédit(s) consommé(s)
                          </div>
                        </div>
                        <span className="font-black text-brand-navy tabular-nums">
                          {m.requestsCount} req.
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {aiStats && aiStats.recentHistory.length > 0 && (
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-4">
              <h4 className="text-sm font-black uppercase tracking-wider text-brand-navy">
                Journal récent des requêtes IA ({aiStats.recentHistory.length})
              </h4>
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1 text-xs">
                {aiStats.recentHistory.slice(0, 40).map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3.5 rounded-2xl bg-brand-grey/35 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            entry.status === 'success'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {entry.status === 'success' ? 'Succès' : 'Échec'}
                        </span>
                        <span className="font-extrabold text-brand-navy">{entry.actionLabel}</span>
                        <span className="text-brand-navy/60">
                          · {entry.userName || entry.userEmail || entry.userId}
                        </span>
                      </div>
                      <p className="text-brand-navy/70 truncate">{entry.promptSummary}</p>
                    </div>
                    <div className="text-right shrink-0 font-mono text-[11px] text-brand-navy/65 tabular-nums">
                      <div>
                        {typeof entry.pageCount === 'number' && entry.pageCount > 0 && (
                          <span>{entry.pageCount} p. · </span>
                        )}
                        {typeof entry.imagesCount === 'number' && entry.imagesCount > 0 && (
                          <span>{entry.imagesCount} img · </span>
                        )}
                        {entry.creditsConsumed} cr. · {entry.durationMs} ms
                      </div>
                      <div>{new Date(entry.createdAt).toLocaleString('fr-FR')}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================
          7. GESTION FINANCIÈRE DOCS
      ==================================================================== */}
      {section === 'finances' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-1">
                Chiffre d&apos;affaires DOCS
              </span>
              <div className="text-2xl font-black text-brand-green tabular-nums">
                {paidRevenueDisplay.toLocaleString('fr-FR')} FCFA
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1">
                Uniquement paiements confirmés
              </p>
            </div>
            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-1">
                Paiements confirmés
              </span>
              <div className="text-2xl font-black text-brand-navy tabular-nums">
                {financeSummary.confirmedCount}
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1 tabular-nums">
                {financeSummary.confirmedRevenue.toLocaleString('fr-FR')} FCFA
              </p>
            </div>
            <div className="bg-white p-5 rounded-3xl border border-amber-200 shadow-sm">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 block mb-1">
                Paiements en attente
              </span>
              <div className="text-2xl font-black text-amber-700 tabular-nums">
                {pendingPaymentsDisplay}
              </div>
              <p className="text-[11px] text-amber-800/80 mt-1 tabular-nums">
                {financeSummary.pendingAmount.toLocaleString('fr-FR')} FCFA non comptabilisés
              </p>
            </div>
            <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-1">
                Paiements refusés
              </span>
              <div className="text-2xl font-black text-red-600 tabular-nums">
                {financeSummary.rejectedCount}
              </div>
              <p className="text-[11px] text-brand-navy/60 mt-1 tabular-nums">
                {financeSummary.rejectedAmount.toLocaleString('fr-FR')} FCFA
              </p>
            </div>
          </div>

          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-brand-navy uppercase">
                  Transactions d&apos;abonnements SANDRINO DOCS ({filteredFinanceRows.length})
                </h3>
                <p className="text-xs text-brand-navy/60 mt-0.5">
                  Aucun paiement en attente n&apos;est considéré comme confirmé avant validation manuelle réelle.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all' as const, label: 'Toutes' },
                  { id: 'pending' as const, label: `En attente (${financeSummary.pendingCount})` },
                  { id: 'confirmed' as const, label: `Confirmées (${financeSummary.confirmedCount})` },
                  { id: 'rejected' as const, label: `Refusées (${financeSummary.rejectedCount})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFinanceFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                      financeFilter === f.id
                        ? 'bg-brand-navy text-white'
                        : 'bg-brand-grey text-brand-navy/75'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredFinanceRows.length === 0 ? (
              <div className="py-10 text-center text-xs text-brand-navy/55 bg-brand-grey/30 rounded-2xl border border-dashed border-brand-grey">
                Aucune transaction d&apos;abonnement SANDRINO DOCS pour ce filtre.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredFinanceRows.map((row) => (
                  <div
                    key={row.orderNumber}
                    className={`p-4 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs ${
                      row.status === 'confirmed'
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : row.status === 'rejected'
                        ? 'bg-red-50/40 border-red-200'
                        : 'bg-amber-50/60 border-amber-200'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-black text-brand-navy">
                          {row.orderNumber}
                        </span>
                        <span className="font-extrabold text-brand-navy">{row.planName}</span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                            row.status === 'confirmed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : row.status === 'rejected'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {row.status === 'confirmed'
                            ? 'Confirmé'
                            : row.status === 'rejected'
                            ? 'Refusé'
                            : 'En attente'}
                        </span>
                      </div>
                      <p className="text-brand-navy/75">
                        Membre : <strong>{row.userName || row.userEmail || row.userId}</strong> ·{' '}
                        <strong className="tabular-nums text-brand-green">
                          {row.amount.toLocaleString('fr-FR')} FCFA
                        </strong>
                        {row.paymentMethod ? ` · ${row.paymentMethod}` : ''}
                        {row.senderPhone ? ` · Tél : ${row.senderPhone}` : ''}
                        {row.transactionRef ? ` · Réf : ${row.transactionRef}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span className="text-[11px] text-brand-navy/55 tabular-nums mr-1">
                        {new Date(row.createdAt).toLocaleDateString('fr-FR')}
                      </span>
                      {row.status === 'pending' && (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={processingFinanceOrder === row.orderNumber}
                            onClick={() => handleValidateFinanceRow(row)}
                            className="rounded-xl text-xs whitespace-nowrap"
                          >
                            <CheckCircle2 size={13} className="mr-1" />
                            Valider
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={processingFinanceOrder === row.orderNumber}
                            onClick={() => handleRejectFinanceRow(row)}
                            className="rounded-xl text-xs text-red-600 border-red-200 hover:bg-red-50 whitespace-nowrap"
                          >
                            <Ban size={13} className="mr-1" />
                            Refuser
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================
          8. HISTORIQUE ET ACTIVITÉS ADMINISTRATIVES
      ==================================================================== */}
      {section === 'logs' && dashboard && (
        <div className="space-y-6">
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-black text-brand-navy uppercase">
                  Journal complet des activités administratives ({filteredActionLogs.length})
                </h3>
                <p className="text-xs text-brand-navy/60 mt-1">
                  Traçabilité chronologique des activations, prolongations, renouvellements, crédits, paiements, modifications de modèles et consultations.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="search"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Rechercher action, cible, motif..."
                  className="px-3.5 py-2 rounded-xl bg-brand-grey text-xs text-brand-navy w-56"
                />
                <select
                  value={logCategoryFilter}
                  onChange={(e) =>
                    setLogCategoryFilter(e.target.value as 'all' | AdminDocsActionCategory)
                  }
                  className="px-3 py-2 rounded-xl bg-brand-grey text-xs font-bold text-brand-navy"
                >
                  <option value="all">Toutes catégories</option>
                  <option value="subscription">Abonnements</option>
                  <option value="credits">Crédits</option>
                  <option value="finance">Finances</option>
                  <option value="template">Modèles &amp; Champs</option>
                  <option value="presentation">Présentations</option>
                  <option value="ai_config">Configuration IA</option>
                  <option value="member">Membres</option>
                  <option value="consultation">Consultations</option>
                </select>
              </div>
            </div>

            {filteredActionLogs.length === 0 ? (
              <div className="py-10 text-center text-xs text-brand-navy/55 bg-brand-grey/30 rounded-2xl border border-dashed border-brand-grey">
                <AlertCircle size={22} className="mx-auto mb-2 text-brand-navy/35" />
                Aucune activité administrative enregistrée pour ce filtre.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {filteredActionLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-4 rounded-2xl bg-brand-grey/35 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-brand-navy text-white text-[10px] font-bold uppercase">
                          {log.category}
                        </span>
                        <span className="font-extrabold text-brand-navy">{log.action}</span>
                      </div>
                      <p className="text-[11px] text-brand-navy/70">
                        Admin : <strong>{log.adminEmail}</strong>
                        {log.targetLabel ? ` · Cible : ${log.targetLabel}` : ''}
                        {log.reason ? ` · Motif : ${log.reason}` : ''}
                        {log.details ? ` · ${log.details}` : ''}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono text-brand-navy/55 tabular-nums shrink-0">
                      {new Date(log.createdAt).toLocaleString('fr-FR')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-4">
            <h3 className="text-sm font-black text-brand-navy uppercase flex items-center gap-2">
              <Eye size={16} className="text-brand-green" />
              Journal des consultations de la bibliothèque privée ({dashboard.libraryOverview.consultationLogs.length})
            </h3>
            {dashboard.libraryOverview.consultationLogs.length === 0 ? (
              <p className="text-xs text-brand-navy/55">
                Aucune consultation de bibliothèque enregistrée.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {dashboard.libraryOverview.consultationLogs.slice(0, 30).map((clog) => (
                  <div
                    key={clog.id}
                    className="p-3 rounded-2xl bg-brand-grey/35 border border-brand-grey flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <strong className="text-brand-navy">
                        {clog.query ? `Recherche : « ${clog.query} »` : 'Consultation bibliothèque DOCS'}
                      </strong>{' '}
                      · <span>{clog.adminEmail}</span> ·{' '}
                      <span className="tabular-nums">{clog.resultsCount} résultat(s)</span>
                    </div>
                    <span className="text-[10px] font-mono text-brand-navy/55 tabular-nums shrink-0">
                      {new Date(clog.createdAt).toLocaleString('fr-FR')}
                    </span>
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

function accountFallbackName(userId: string): string {
  return `Membre ${userId.slice(0, 8)}`;
}
