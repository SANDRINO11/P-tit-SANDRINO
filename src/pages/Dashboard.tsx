import React, { Suspense, lazy, useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { deliveryService } from '../lib/deliveryService';
import { docDraftsService } from '../lib/docDraftsService';
import { docGenerationService } from '../lib/docGenerationService';
import { docPdfService } from '../lib/docPdfService';
import { docActivityService } from '../lib/docActivityService';
import { docsAiService } from '../lib/docsAiService';
import { subscriptionService } from '../lib/subscriptionService';
import { serviceService } from '../lib/serviceService';
import { productService } from '../lib/productService';
import { growthFeaturesService } from '../lib/growthFeaturesService';
import {
  AiRequestHistoryEntry,
  Order,
  OrderItem,
  PurchasedProduct,
  MemberNotification,
  DocDraft,
  DocActivityEvent,
  DocFileExportRecord,
  ExportedPdfRecord,
  GeneratedDocument,
  MemberCreditSummary,
  DocsPaymentRequest,
  Product,
  Service,
  SubscriptionPlan,
  SUBSCRIPTION_PLANS,
} from '../types/sandrino';
import { resolveMediaUrl } from '../lib/mediaAssets';
import { Button } from '../components/ui/Button';
import {
  LayoutDashboard,
  ShoppingBag,
  Download,
  Bell,
  User as UserIcon,
  HelpCircle,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Phone,
  Mail,
  ShieldCheck,
  Loader2,
  Menu,
  X,
  ArrowRight,
  Clock,
  FileText,
  Coins,
  Crown,
  Calendar,
  CreditCard,
  Eye,
  XCircle,
  History,
  AlertTriangle,
  Gift,
  Handshake,
  MessageCircle,
  ExternalLink,
  Trash2,
  Award,
  Folder,
  Compass,
  RefreshCw,
  GraduationCap,
  ClipboardCheck,
  Lightbulb,
  CalendarDays,
} from 'lucide-react';
function lazyDashTab<T extends Record<string, React.ComponentType<any>>, K extends keyof T>(
  loader: () => Promise<T>,
  exportName: K
): React.LazyExoticComponent<T[K]> {
  return lazy(async () => {
    const mod = await loader();
    return { default: mod[exportName] };
  });
}

const MemberSupportView = lazyDashTab(() => import('../components/dashboard/MemberSupportView'), 'MemberSupportView');
const MemberDocsLibrary = lazyDashTab(() => import('../components/dashboard/MemberDocsLibrary'), 'MemberDocsLibrary');
const MemberNotificationCenter = lazyDashTab(() => import('../components/dashboard/MemberNotificationCenter'), 'MemberNotificationCenter');
const MemberPersonalHistory = lazyDashTab(() => import('../components/dashboard/MemberPersonalHistory'), 'MemberPersonalHistory');
const MemberReferralLoyaltyTab = lazyDashTab(() => import('../components/dashboard/MemberReferralLoyaltyTab'), 'MemberReferralLoyaltyTab');
const MemberAffiliationTab = lazyDashTab(() => import('../components/dashboard/MemberAffiliationTab'), 'MemberAffiliationTab');
const MemberVaultTab = lazyDashTab(() => import('../components/dashboard/MemberVaultTab'), 'MemberVaultTab');
const MemberPathsTab = lazyDashTab(() => import('../components/dashboard/MemberPathsTab'), 'MemberPathsTab');
const MemberRetentionPanel = lazyDashTab(() => import('../components/dashboard/MemberRetentionPanel'), 'MemberRetentionPanel');
const MemberCoursesTab = lazyDashTab(() => import('../components/dashboard/MemberCoursesTab'), 'MemberCoursesTab');
const MemberExtrasTab = lazyDashTab(() => import('../components/dashboard/MemberExtrasTab'), 'MemberExtrasTab');

const DashTabFallback = () => (
  <div className="bg-white p-10 rounded-3xl border border-brand-grey text-center text-xs font-semibold text-brand-navy/60">
    <Loader2 size={20} className="animate-spin mx-auto text-brand-green mb-2" />
    Chargement...
  </div>
);

type TabType =
  | 'dashboard'
  | 'docs'
  | 'formations'
  | 'tests'
  | 'idees'
  | 'evenements'
  | 'vault'
  | 'paths'
  | 'affiliation'
  | 'referrals'
  | 'history'
  | 'orders'
  | 'downloads'
  | 'notifications'
  | 'profile'
  | 'support';

const VALID_DASHBOARD_TABS: TabType[] = [
  'dashboard',
  'docs',
  'formations',
  'tests',
  'idees',
  'evenements',
  'vault',
  'paths',
  'affiliation',
  'referrals',
  'history',
  'orders',
  'downloads',
  'notifications',
  'profile',
  'support',
];

export const Dashboard = () => {
  const { user, profile, signOut, refreshProfile, updateLocalProfile, isConfigured } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialTabParam = searchParams.get('tab') as TabType | null;
  const [activeTab, setActiveTab] = useState<TabType>(() =>
    initialTabParam && VALID_DASHBOARD_TABS.includes(initialTabParam)
      ? initialTabParam
      : 'dashboard'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const tabParam = searchParams.get('tab') as TabType | null;
    if (tabParam && VALID_DASHBOARD_TABS.includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const [orders, setOrders] = useState<Order[]>([]);
  const [downloads, setDownloads] = useState<PurchasedProduct[]>([]);
  const [notifications, setNotifications] = useState<MemberNotification[]>([]);
  const [docDrafts, setDocDrafts] = useState<DocDraft[]>([]);
  const [generatedDocs, setGeneratedDocs] = useState<GeneratedDocument[]>([]);
  const [pdfExports, setPdfExports] = useState<ExportedPdfRecord[]>([]);
  const [extraExports, setExtraExports] = useState<DocFileExportRecord[]>([]);
  const [aiHistory, setAiHistory] = useState<AiRequestHistoryEntry[]>([]);
  const [docActivities, setDocActivities] = useState<DocActivityEvent[]>([]);
  const [creditSummary, setCreditSummary] = useState<MemberCreditSummary | null>(null);
  const [docsPlans, setDocsPlans] = useState<SubscriptionPlan[]>(SUBSCRIPTION_PLANS);
  const [docsPayments, setDocsPayments] = useState<DocsPaymentRequest[]>([]);
  const [receiptPreviewPayment, setReceiptPreviewPayment] = useState<DocsPaymentRequest | null>(null);
  const [servicesCatalog, setServicesCatalog] = useState<Service[]>([]);
  const [productsCatalog, setProductsCatalog] = useState<Product[]>([]);
  const [downloadingCertKey, setDownloadingCertKey] = useState<string | null>(null);
  const [downloadingReceiptId, setDownloadingReceiptId] = useState<string | null>(null);
  const [receiptDownloadError, setReceiptDownloadError] = useState<string | null>(null);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [orderActionMsg, setOrderActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loadingData, setLoadingData] = useState(true);

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [profileSuccessMsg, setProfileSuccessMsg] = useState<string | null>(null);
  const [profileErrorMsg, setProfileErrorMsg] = useState<string | null>(null);

  const loadMemberData = async () => {
    if (!user) return;
    const cachedServices = serviceService.getLocalServicesSync();
    if (cachedServices.length > 0 && servicesCatalog.length === 0) {
      setServicesCatalog(cachedServices);
    }

    const corePromise = Promise.allSettled([
      deliveryService.getMemberOrders(user.id).then((ords) => setOrders(ords)),
      deliveryService.getPurchasedProducts(user.id).then((prods) => setDownloads(prods)),
      deliveryService.getNotifications(user.id).then((notifs) => setNotifications(notifs)),
      docGenerationService.listUserGeneratedDocs(user.id).then((genDocs) => setGeneratedDocs(genDocs)),
      subscriptionService
        .getMemberCreditSummary(
          user.id,
          user.email || undefined,
          profile?.full_name || undefined
        )
        .then((credits) => setCreditSummary(credits)),
    ]);

    const secondaryPromise = Promise.allSettled([
      docDraftsService.listUserDrafts(user.id).then((drafts) => setDocDrafts(drafts)),
      docPdfService.listUserPdfExports(user.id).then((exportedPdfs) => setPdfExports(exportedPdfs)),
      docsAiService.listMemberExtraExports(user.id).then((exportedExtras) => setExtraExports(exportedExtras)),
      docsAiService.listMemberAiHistory(user.id).then((memberAiHist) => setAiHistory(memberAiHist)),
      docActivityService.listUserActivities(user.id).then((activities) => setDocActivities(activities)),
      subscriptionService.getMemberDocsPayments(user.id).then((memberPayments) => setDocsPayments(memberPayments)),
      subscriptionService.getAllPlans(false).then((allPlans) => {
        if (allPlans.length > 0) setDocsPlans(allPlans);
      }),
      serviceService.getAllServices().then((allServices) => {
        if (allServices.length > 0) setServicesCatalog(allServices);
      }),
      productService.getAllProducts().then((allProducts) => {
        if (allProducts.length > 0) setProductsCatalog(allProducts);
      }),
    ]);

    try {
      await corePromise;
    } finally {
      setLoadingData(false);
    }
    await secondaryPromise;
  };

  useEffect(() => {
    loadMemberData();
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    const onDraftsUpdate = () => {
      docDraftsService.listUserDrafts(user.id).then(setDocDrafts);
      docActivityService.listUserActivities(user.id).then(setDocActivities);
    };
    const onGeneratedUpdate = () => {
      docGenerationService.listUserGeneratedDocs(user.id).then(setGeneratedDocs);
      docActivityService.listUserActivities(user.id).then(setDocActivities);
      docsAiService.listMemberAiHistory(user.id).then(setAiHistory);
    };
    const onPdfExportsUpdate = () => {
      docPdfService.listUserPdfExports(user.id).then(setPdfExports);
      docActivityService.listUserActivities(user.id).then(setDocActivities);
    };
    const onExtraExportsUpdate = () => {
      docsAiService.listMemberExtraExports(user.id).then(setExtraExports);
      docActivityService.listUserActivities(user.id).then(setDocActivities);
    };
    const onAiHistoryUpdate = () => {
      docsAiService.listMemberAiHistory(user.id).then(setAiHistory);
      docActivityService.listUserActivities(user.id).then(setDocActivities);
    };
    const onActivitiesUpdate = () => {
      docActivityService.listUserActivities(user.id).then(setDocActivities);
    };
    const onCreditsUpdate = () => {
      subscriptionService
        .getMemberCreditSummary(
          user.id,
          user.email || undefined,
          profile?.full_name || undefined
        )
        .then(setCreditSummary);
      subscriptionService.getMemberDocsPayments(user.id).then(setDocsPayments);
      deliveryService.getNotifications(user.id).then(setNotifications);
    };
    window.addEventListener('sandrino:doc-drafts-updated', onDraftsUpdate);
    window.addEventListener('sandrino:generated-docs-updated', onGeneratedUpdate);
    window.addEventListener('sandrino:pdf-exports-updated', onPdfExportsUpdate);
    window.addEventListener('sandrino:extra-exports-updated', onExtraExportsUpdate);
    window.addEventListener('sandrino:ai-history-updated', onAiHistoryUpdate);
    window.addEventListener('sandrino:doc-activities-updated', onActivitiesUpdate);
    window.addEventListener('sandrino:credits-updated', onCreditsUpdate);
    return () => {
      window.removeEventListener('sandrino:doc-drafts-updated', onDraftsUpdate);
      window.removeEventListener('sandrino:generated-docs-updated', onGeneratedUpdate);
      window.removeEventListener('sandrino:pdf-exports-updated', onPdfExportsUpdate);
      window.removeEventListener('sandrino:extra-exports-updated', onExtraExportsUpdate);
      window.removeEventListener('sandrino:ai-history-updated', onAiHistoryUpdate);
      window.removeEventListener('sandrino:doc-activities-updated', onActivitiesUpdate);
      window.removeEventListener('sandrino:credits-updated', onCreditsUpdate);
    };
  }, [user?.id, profile?.full_name]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      setPhone(profile.phone || '');
    }
  }, [profile]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setIsUpdatingProfile(true);
    setProfileSuccessMsg(null);
    setProfileErrorMsg(null);

    try {
      if (!isConfigured) {
        updateLocalProfile({
          full_name: fullName.trim(),
          phone: phone.trim(),
        });
        setProfileSuccessMsg('Vos informations ont été mises à jour avec succès.');
        return;
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          phone: phone.trim(),
        })
        .eq('id', user.id);

      if (error) throw error;

      await refreshProfile();
      setProfileSuccessMsg('Vos informations ont été mises à jour avec succès.');
    } catch (err: any) {
      setProfileErrorMsg(err.message || 'Impossible de mettre à jour le profil.');
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const handleMarkNotificationsRead = async () => {
    if (!user) return;
    await deliveryService.markAllNotificationsRead(user.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const handleToggleNotificationRead = async (notificationId: string, nextRead: boolean) => {
    if (!user) return;
    const savedState = await deliveryService.toggleNotificationRead(user.id, notificationId, nextRead);
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, isRead: savedState } : n))
    );
  };

  const handleDeleteReadNotifications = async (): Promise<number> => {
    if (!user) return 0;
    const readInState = notifications.filter((n) => n.isRead).length;
    const deletedCount = await deliveryService.deleteReadNotifications(user.id);
    setNotifications((prev) => prev.filter((n) => !n.isRead));
    return Math.max(deletedCount, readInState);
  };

  const handleDeleteSingleReadNotification = async (notificationId: string) => {
    if (!user) return;
    await deliveryService.deleteReadNotificationById(user.id, notificationId);
    setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
  };

  const handleDownloadOfficialReceiptPdf = async (pay: DocsPaymentRequest) => {
    if (!user || pay.status !== 'validated') return;
    setReceiptDownloadError(null);
    setDownloadingReceiptId(pay.id);
    try {
      await subscriptionService.downloadPaymentReceiptPdf(
        pay.id,
        { userId: user.id },
        pay.receiptNumber
      );
    } catch (err: any) {
      setReceiptDownloadError(
        err?.message || 'Impossible de télécharger le reçu PDF pour ce paiement.'
      );
    } finally {
      setDownloadingReceiptId(null);
    }
  };

  const handleDeleteOrder = async (ord: Order) => {
    if (!user) return;
    setDeletingOrderId(ord.id);
    setOrderActionMsg(null);
    try {
      await deliveryService.deleteOrder(ord, user.id);
      setOrders((prev) =>
        prev.filter((o) => o.id !== ord.id && o.orderNumber !== ord.orderNumber)
      );
      setConfirmDeleteOrderId(null);
      setOrderActionMsg({
        type: 'success',
        text: `Commande ${ord.orderNumber} supprimée de votre historique.`,
      });
    } catch (err: any) {
      setOrderActionMsg({
        type: 'error',
        text: err?.message || 'Impossible de supprimer cette commande.',
      });
    } finally {
      setDeletingOrderId(null);
    }
  };

  const handleDownloadCertificate = async (ord: Order, item: OrderItem, certTitle: string) => {
    const key = `${ord.id}:${item.id}`;
    setDownloadingCertKey(key);
    setOrderActionMsg(null);
    try {
      await growthFeaturesService.downloadCertificatePdf({
        memberName: profile?.full_name || ord.userName || user?.email?.split('@')[0] || 'Membre SANDRINO',
        title: certTitle,
        categoryLabel: item.type === 'service' ? 'Prestation & Accompagnement' : 'Ressource & Formation Numérique',
        orderNumber: ord.orderNumber,
        completedDate: new Date(ord.createdAt).toLocaleDateString('fr-FR'),
      });
    } catch (err: any) {
      setOrderActionMsg({
        type: 'error',
        text: err?.message || "Impossible de générer l'attestation PDF pour le moment.",
      });
    } finally {
      setDownloadingCertKey(null);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const generatedDraftIds = new Set(
    generatedDocs.map((d) => d.draftId).filter((id): id is string => Boolean(id))
  );
  const standaloneDraftsCount = docDrafts.filter((d) => !generatedDraftIds.has(d.id)).length;
  const totalMemberDocs = generatedDocs.length + standaloneDraftsCount;

  const currentPlanConfig = creditSummary
    ? docsPlans.find((p) => p.id === creditSummary.account.planId) ||
      SUBSCRIPTION_PLANS.find((p) => p.id === creditSummary.account.planId)
    : undefined;

  const daysUntilExpiry = (() => {
    if (!creditSummary?.account.expiresAt) return null;
    const expMs = Date.parse(creditSummary.account.expiresAt);
    if (Number.isNaN(expMs)) return null;
    return Math.ceil((expMs - Date.now()) / (24 * 60 * 60 * 1000));
  })();

  const navItems: Array<{ id: TabType; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'dashboard', label: 'Tableau de bord', icon: <LayoutDashboard size={18} /> },
    { id: 'docs', label: 'Mes documents', icon: <FileText size={18} />, badge: totalMemberDocs },
    { id: 'formations', label: 'Mes formations', icon: <GraduationCap size={18} /> },
    { id: 'tests', label: 'Mes tests', icon: <ClipboardCheck size={18} /> },
    { id: 'idees', label: 'Idées business', icon: <Lightbulb size={18} /> },
    { id: 'evenements', label: 'Mes événements', icon: <CalendarDays size={18} /> },
    { id: 'vault', label: 'Coffre-fort & Favoris', icon: <Folder size={18} /> },
    { id: 'paths', label: 'Parcours 30 jours', icon: <Compass size={18} /> },
    { id: 'affiliation', label: 'Mon affiliation', icon: <Handshake size={18} /> },
    { id: 'referrals', label: 'Mon parrainage', icon: <Gift size={18} /> },
    { id: 'history', label: 'Mon historique', icon: <History size={18} /> },
    { id: 'orders', label: 'Mes commandes', icon: <ShoppingBag size={18} />, badge: orders.length },
    { id: 'downloads', label: 'Mes téléchargements', icon: <Download size={18} />, badge: downloads.length },
    { id: 'notifications', label: 'Notifications', icon: <Bell size={18} />, badge: unreadCount },
    { id: 'profile', label: 'Mon profil', icon: <UserIcon size={18} /> },
    { id: 'support', label: 'Assistance et support', icon: <HelpCircle size={18} /> },
  ];

  const activeNavLabel = navItems.find((i) => i.id === activeTab)?.label || 'Tableau de bord';
  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'Membre';
  const isOwnerOrAdmin =
    profile?.role === 'admin' || user?.email?.toLowerCase() === 'petitsandrino1@gmail.com';

  const renderPaymentBadge = (status: Order['paymentStatus']) => {
    switch (status) {
      case 'paid':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 size={12} />
            Payé &amp; Validé
          </span>
        );
      case 'payment_declared':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
            <Clock size={12} />
            En cours de vérification
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
            <AlertCircle size={12} />
            À vérifier
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
            En attente de paiement
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-brand-grey pb-20">
      {/* HEADER BAR */}
      <div className="relative overflow-hidden bg-brand-navy text-white pt-10 pb-10 sm:pb-12 px-4 sm:px-6 border-b border-white/10">
        <div className="absolute inset-0 z-0 pointer-events-none select-none">
          <img
            src={resolveMediaUrl('hero_learning')}
            alt="Espace membre SANDRINO"
            referrerPolicy="no-referrer"
            decoding="async"
            className="h-full w-full object-cover opacity-20 scale-[1.02]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#071024]/92 via-[#0B1730]/82 to-[#0B1730]/96" />
        </div>
        <div className="relative z-10 mx-auto max-w-7xl flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <span className="text-emerald-400 font-bold uppercase tracking-[0.2em] text-xs mb-2 block">
              Espace Personnel Sécurisé
            </span>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight uppercase">
              BIENVENUE, <span className="text-emerald-400">{displayName}</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 mt-1">
              {isOwnerOrAdmin ? (
                <>Session Administrateur protégée · Espace personnel sécurisé</>
              ) : (
                <>
                  Connecté avec <strong>{user?.email}</strong>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isOwnerOrAdmin && (
              <Link to="/admin" className="shrink-0">
                <Button variant="secondary" size="sm" className="rounded-xl text-xs font-bold whitespace-nowrap shrink-0">
                  <ShieldCheck size={16} className="mr-2 shrink-0" />
                  Espace Administration
                </Button>
              </Link>
            )}
            <Link to="/shop" className="shrink-0">
              <Button variant="secondary" size="sm" className="rounded-xl text-xs font-bold whitespace-nowrap shrink-0">
                <ShoppingBag size={16} className="mr-2 shrink-0" />
                Explorer la boutique
              </Button>
            </Link>
            <Button
              onClick={handleSignOut}
              variant="outline"
              size="sm"
              className="rounded-xl border-white/20 text-white hover:bg-white/10 text-xs whitespace-nowrap shrink-0"
            >
              <LogOut size={16} className="mr-2 shrink-0" />
              Déconnexion
            </Button>
          </div>
        </div>
      </div>

      {/* MAIN CONTENT SHELL */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 mt-8">
        {/* Mobile Tab Switcher */}
        <div className="lg:hidden mb-6">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="w-full p-4 bg-white rounded-2xl border border-brand-grey flex items-center justify-between text-brand-navy font-bold text-sm shadow-sm"
          >
            <span className="flex items-center gap-3">
              <Menu size={18} className="text-brand-green" />
              Rubrique : {activeNavLabel}
            </span>
            {mobileMenuOpen ? <X size={18} /> : <ArrowRight size={18} />}
          </button>

          {mobileMenuOpen && (
            <div className="mt-2 p-3 bg-white rounded-2xl border border-brand-grey shadow-lg space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-xs font-bold transition-all ${
                    activeTab === item.id
                      ? 'bg-brand-green text-white'
                      : 'text-brand-navy hover:bg-brand-grey'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    {item.icon}
                    {item.label}
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-brand-navy/10 text-[10px] font-black">
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col lg:flex-row gap-8">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:block w-72 shrink-0">
            <div className="bg-white rounded-3xl p-4 border border-brand-grey shadow-sm sticky top-24 space-y-1.5">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl text-xs font-bold transition-all ${
                    activeTab === item.id
                      ? 'bg-brand-navy text-white shadow-md'
                      : 'text-brand-navy/70 hover:bg-brand-grey hover:text-brand-navy'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className={activeTab === item.id ? 'text-brand-green' : 'text-brand-navy/40'}>
                      {item.icon}
                    </span>
                    {item.label}
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        activeTab === item.id
                          ? 'bg-brand-green text-white'
                          : 'bg-brand-grey text-brand-navy'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </aside>

          {/* Main Tab Area */}
          <main className="flex-grow min-w-0">
            {loadingData ? (
              <div className="bg-white p-14 rounded-3xl border border-brand-grey text-center">
                <Loader2 className="animate-spin text-brand-green mx-auto mb-3" size={28} />
                <p className="text-xs font-bold text-brand-navy/60">Chargement de votre espace...</p>
              </div>
            ) : (
              <>
                {activeTab === 'dashboard' && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                    {(() => {
                      const pendingOrders = orders.filter((o) => o.paymentStatus === 'pending_payment');
                      const isExpiringSoon =
                        daysUntilExpiry !== null &&
                        daysUntilExpiry > 0 &&
                        daysUntilExpiry <= 7 &&
                        creditSummary?.effectiveStatus === 'active';
                      const isLowCredits =
                        Boolean(creditSummary) && (creditSummary?.account.creditsAvailable ?? 0) <= 1;
                      if (pendingOrders.length === 0 && !isExpiringSoon && !isLowCredits) return null;

                      return (
                        <div className="p-5 rounded-3xl bg-amber-50 border border-amber-200 space-y-3">
                          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-900">
                            <AlertTriangle size={16} className="text-amber-600 shrink-0" />
                            Rappels importants
                          </div>
                          <div className="space-y-2.5 text-xs text-amber-950">
                            {pendingOrders.slice(0, 2).map((po) => (
                              <div
                                key={po.id}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/80 rounded-2xl px-4 py-3 border border-amber-200/80"
                              >
                                <span>
                                  Commande <strong className="font-mono">{po.orderNumber}</strong> en attente de paiement ({po.totalAmount.toLocaleString('fr-FR')} FCFA).
                                </span>
                                <Link
                                  to={`/checkout?order=${encodeURIComponent(po.orderNumber)}`}
                                  className="inline-flex items-center gap-1 font-extrabold text-brand-green hover:underline shrink-0"
                                >
                                  Finaliser le paiement <ArrowRight size={13} />
                                </Link>
                              </div>
                            ))}
                            {isExpiringSoon && creditSummary?.account.expiresAt && (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/80 rounded-2xl px-4 py-3 border border-amber-200/80">
                                <span>
                                  Votre abonnement <strong>{creditSummary.account.planName}</strong> expire dans{' '}
                                  <strong>{daysUntilExpiry} jour{daysUntilExpiry && daysUntilExpiry > 1 ? 's' : ''}</strong>{' '}
                                  ({new Date(creditSummary.account.expiresAt).toLocaleDateString('fr-FR')}).
                                </span>
                                <Link
                                  to="/subscriptions"
                                  className="inline-flex items-center gap-1 font-extrabold text-brand-green hover:underline shrink-0"
                                >
                                  Renouveler <ArrowRight size={13} />
                                </Link>
                              </div>
                            )}
                            {isLowCredits && !isExpiringSoon && creditSummary && (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/80 rounded-2xl px-4 py-3 border border-amber-200/80">
                                <span>
                                  Solde SANDRINO DOCS faible :{' '}
                                  <strong>{creditSummary.account.creditsAvailable} crédit(s)</strong> restant(s).
                                </span>
                                <Link
                                  to="/subscriptions"
                                  className="inline-flex items-center gap-1 font-extrabold text-brand-green hover:underline shrink-0"
                                >
                                  Recharger mes crédits <ArrowRight size={13} />
                                </Link>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                      <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-1">
                          Mes commandes
                        </span>
                        <div className="text-3xl font-black text-brand-navy tabular-nums">
                          {orders.length}
                        </div>
                        <button
                          onClick={() => setActiveTab('orders')}
                          className="mt-3 text-xs font-bold text-brand-green hover:underline inline-flex items-center gap-1"
                        >
                          Voir l&apos;historique <ArrowRight size={13} />
                        </button>
                      </div>

                      <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-1">
                          Ressources débloquées
                        </span>
                        <div className="text-3xl font-black text-brand-navy tabular-nums">
                          {downloads.length}
                        </div>
                        <button
                          onClick={() => setActiveTab('downloads')}
                          className="mt-3 text-xs font-bold text-brand-green hover:underline inline-flex items-center gap-1"
                        >
                          Télécharger mes fichiers <ArrowRight size={13} />
                        </button>
                      </div>

                      <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-1">
                          Crédits SANDRINO DOCS
                        </span>
                        <div className="flex items-baseline gap-2">
                          <div className="text-3xl font-black text-brand-green tabular-nums">
                            {creditSummary ? creditSummary.account.creditsAvailable : '—'}
                          </div>
                          <span className="text-xs font-semibold text-brand-navy/60 truncate">
                            {creditSummary?.account.planName || 'Formule Gratuite'}
                          </span>
                        </div>
                        {creditSummary && (
                          <div className="text-[11px] text-brand-navy/60 tabular-nums mt-1">
                            Achetés :{' '}
                            <strong>
                              {creditSummary.account.purchasedCreditsAvailable ?? creditSummary.account.creditsAvailable}
                            </strong>{' '}
                            · Bonus : <strong>{creditSummary.account.bonusCreditsAvailable ?? 0}</strong>
                          </div>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                          <button
                            onClick={() => setActiveTab('docs')}
                            className="text-xs font-bold text-brand-green hover:underline inline-flex items-center gap-1"
                          >
                            Gérer mes crédits <ArrowRight size={13} />
                          </button>
                          <button
                            onClick={() => setActiveTab('referrals')}
                            className="text-xs font-bold text-brand-navy hover:text-brand-green inline-flex items-center gap-1"
                          >
                            <Gift size={12} className="text-brand-green" />
                            Mon parrainage
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                        <h2 className="text-lg font-black text-brand-navy uppercase tracking-tight">
                          Actions rapides
                        </h2>
                        <div className="flex flex-wrap items-center gap-4">
                          <button
                            type="button"
                            onClick={() => setActiveTab('affiliation')}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-navy hover:text-brand-green"
                          >
                            <Handshake size={14} className="text-brand-green" />
                            Mon espace SANDRINO AFFILIATION
                            <ArrowRight size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveTab('referrals')}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-green hover:underline"
                          >
                            <Gift size={14} />
                            Gagner des crédits bonus via le parrainage
                            <ArrowRight size={13} />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                        <Link
                          to="/docs/catalogue"
                          className="p-5 rounded-2xl bg-brand-navy text-white border border-brand-navy hover:border-brand-green transition-all"
                        >
                          <FileText size={20} className="text-brand-green mb-3" />
                          <div className="font-extrabold text-sm">SANDRINO DOCS</div>
                          <p className="text-xs text-slate-300 mt-1">
                            Préparer un CV, facture, e-book ou lettre.
                          </p>
                        </Link>
                        <button
                          type="button"
                          onClick={() => setActiveTab('affiliation')}
                          className="text-left p-5 rounded-2xl bg-emerald-50 border border-emerald-200 hover:border-brand-green hover:bg-white transition-all"
                        >
                          <Handshake size={20} className="text-brand-green mb-3" />
                          <div className="font-extrabold text-sm text-brand-navy">
                            SANDRINO AFFILIATION
                          </div>
                          <p className="text-xs text-brand-navy/70 mt-1">
                            Recommander nos offres et gagner des commissions FCFA.
                          </p>
                        </button>
                        <Link
                          to="/shop"
                          className="p-5 rounded-2xl bg-brand-grey/50 border border-brand-grey hover:border-brand-green/40 hover:bg-white transition-all"
                        >
                          <ShoppingBag size={20} className="text-brand-green mb-3" />
                          <div className="font-extrabold text-sm text-brand-navy">Boutique Numérique</div>
                          <p className="text-xs text-brand-navy/65 mt-1">
                            Guides, kits web et manuels pratiques.
                          </p>
                        </Link>
                        <Link
                          to="/services"
                          className="p-5 rounded-2xl bg-brand-grey/50 border border-brand-grey hover:border-brand-green/40 hover:bg-white transition-all"
                        >
                          <ShieldCheck size={20} className="text-brand-green mb-3" />
                          <div className="font-extrabold text-sm text-brand-navy">Services Pro</div>
                          <p className="text-xs text-brand-navy/65 mt-1">
                            Sites web &amp; accompagnement personnalisé.
                          </p>
                        </Link>
                        <button
                          type="button"
                          onClick={() => setActiveTab('support')}
                          className="text-left p-5 rounded-2xl bg-brand-grey/50 border border-brand-grey hover:border-brand-green/40 hover:bg-white transition-all"
                        >
                          <HelpCircle size={20} className="text-brand-green mb-3" />
                          <div className="font-extrabold text-sm text-brand-navy">Assistance Directe</div>
                          <p className="text-xs text-brand-navy/65 mt-1">
                            Échanger avec notre équipe ou suivre un ticket.
                          </p>
                        </button>
                      </div>
                    </div>

                    {user?.id && (
                      <Suspense fallback={<DashTabFallback />}>
                        <MemberRetentionPanel
                          userId={user.id}
                          daysUntilExpiry={daysUntilExpiry}
                          orders={orders}
                        />
                      </Suspense>
                    )}
                  </motion.div>
                )}

                {activeTab === 'vault' && user?.id && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <Suspense fallback={<DashTabFallback />}>
                      <MemberVaultTab
                        userId={user.id}
                        generatedDocs={generatedDocs}
                        onBack={() => setActiveTab('dashboard')}
                      />
                    </Suspense>
                  </motion.div>
                )}

                {activeTab === 'paths' && user?.id && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <Suspense fallback={<DashTabFallback />}>
                      <MemberPathsTab
                        userId={user.id}
                        memberName={displayName}
                        onBack={() => setActiveTab('dashboard')}
                      />
                    </Suspense>
                  </motion.div>
                )}

                {activeTab === 'formations' && user?.id && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <Suspense fallback={<DashTabFallback />}>
                      <MemberCoursesTab
                        userId={user.id}
                        onBack={() => setActiveTab('dashboard')}
                      />
                    </Suspense>
                  </motion.div>
                )}

                {(activeTab === 'tests' || activeTab === 'idees' || activeTab === 'evenements') && user?.id && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <Suspense fallback={<DashTabFallback />}>
                      <MemberExtrasTab
                        mode={activeTab}
                        userId={user.id}
                        userEmail={user.email}
                        onBack={() => setActiveTab('dashboard')}
                      />
                    </Suspense>
                  </motion.div>
                )}

                {activeTab === 'docs' && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                    {/* Abonnement & Crédits SANDRINO DOCS (PARTIE 7) */}
                    {creditSummary && (
                      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-brand-grey">
                          <div>
                            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-green inline-flex items-center gap-1.5 mb-1">
                              <Crown size={14} />
                              Abonnement &amp; Crédits SANDRINO DOCS
                            </span>
                            <div className="flex flex-wrap items-center gap-2.5">
                              <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                                {creditSummary.account.planName}
                              </h2>
                              <span
                                className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold uppercase ${
                                  creditSummary.effectiveStatus === 'active'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : creditSummary.effectiveStatus === 'suspended'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {creditSummary.effectiveStatus === 'active'
                                  ? 'Actif'
                                  : creditSummary.effectiveStatus === 'suspended'
                                  ? 'Suspendu'
                                  : creditSummary.effectiveStatus === 'expired'
                                  ? 'Expiré'
                                  : 'Crédits épuisés'}
                              </span>
                            </div>
                          </div>

                          <Link to="/subscriptions" className="w-full sm:w-auto block min-w-0">
                            <Button variant="secondary" size="sm" className="w-full sm:w-auto rounded-xl text-xs font-bold sm:whitespace-nowrap">
                              <Coins size={14} className="mr-1.5 shrink-0" />
                              Formules &amp; Crédits
                            </Button>
                          </Link>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                          <div className="p-4 rounded-2xl bg-brand-navy text-white">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 block mb-1">
                              Forfait &amp; Prix
                            </span>
                            <div className="text-sm font-black text-white truncate">
                              {creditSummary.account.planName}
                            </div>
                            <div className="text-lg font-black text-brand-green tabular-nums mt-0.5">
                              {currentPlanConfig ? `${currentPlanConfig.price.toLocaleString('fr-FR')} FCFA` : 'Gratuit'}
                            </div>
                          </div>

                          <div className="p-4 rounded-2xl bg-brand-grey/50 border border-brand-grey">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/55 block mb-1">
                              Crédits (Initiaux / Utilisés / Restants)
                            </span>
                            <div className="flex items-baseline gap-2 mt-1">
                              <span className="text-2xl font-black text-brand-green tabular-nums">
                                {creditSummary.account.creditsAvailable}
                              </span>
                              <span className="text-[11px] font-bold text-brand-navy/70">restant(s)</span>
                            </div>
                            <div className="text-[11px] text-brand-navy/65 tabular-nums mt-1 space-y-0.5">
                              <div>
                                Initiaux : <strong>{creditSummary.account.creditsTotal}</strong> · Utilisés :{' '}
                                <strong>{creditSummary.account.creditsUsed}</strong>
                              </div>
                              <div>
                                Achetés :{' '}
                                <strong>
                                  {creditSummary.account.purchasedCreditsAvailable ?? creditSummary.account.creditsAvailable}
                                </strong>{' '}
                                · Bonus : <strong>{creditSummary.account.bonusCreditsAvailable ?? 0}</strong>
                              </div>
                            </div>
                          </div>

                          <div className="p-4 rounded-2xl bg-brand-grey/50 border border-brand-grey">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/55 block mb-1 flex items-center gap-1">
                              <Calendar size={11} />
                              Début &amp; Expiration
                            </span>
                            <div className="text-xs font-bold text-brand-navy space-y-1 mt-1 tabular-nums">
                              <div>
                                Début : {new Date(creditSummary.account.activatedAt).toLocaleDateString('fr-FR')}
                              </div>
                              <div className="text-brand-navy/75">
                                {creditSummary.account.expiresAt
                                  ? `Expire le : ${new Date(creditSummary.account.expiresAt).toLocaleDateString('fr-FR')}`
                                  : 'Validité : Usage unique'}
                              </div>
                            </div>
                          </div>

                          <div className="p-4 rounded-2xl bg-brand-grey/50 border border-brand-grey">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/55 block mb-1">
                              Statut du suivi
                            </span>
                            <div className="text-base font-black text-brand-navy mt-1">
                              {creditSummary.effectiveStatus === 'active'
                                ? 'Abonnement actif'
                                : creditSummary.effectiveStatus === 'suspended'
                                ? 'Suspendu'
                                : creditSummary.effectiveStatus === 'expired'
                                ? 'Expiré'
                                : 'Crédits épuisés'}
                            </div>
                            <div className="text-[11px] text-brand-navy/65 mt-0.5">
                              {daysUntilExpiry !== null
                                ? daysUntilExpiry <= 0
                                  ? 'Échéance dépassée'
                                  : `${daysUntilExpiry} jour${daysUntilExpiry > 1 ? 's' : ''} restant${daysUntilExpiry > 1 ? 's' : ''}`
                                : 'Sans échéance calendaire'}
                            </div>
                          </div>
                        </div>

                        {daysUntilExpiry !== null &&
                          daysUntilExpiry > 0 &&
                          daysUntilExpiry <= 7 &&
                          creditSummary.effectiveStatus === 'active' && (
                            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex items-start gap-2.5">
                                <AlertTriangle size={16} className="text-amber-700 shrink-0 mt-0.5" />
                                <div>
                                  <strong className="block">
                                    Votre abonnement expire {daysUntilExpiry <= 1 ? "aujourd'hui" : `dans ${daysUntilExpiry} jours`} !
                                  </strong>
                                  <span>
                                    Échéance le {new Date(creditSummary.account.expiresAt!).toLocaleDateString('fr-FR')}. Renouvelez votre formule à temps pour éviter toute interruption.
                                  </span>
                                </div>
                              </div>
                              <Link to="/subscriptions" className="shrink-0">
                                <Button variant="secondary" size="sm" className="rounded-xl text-xs">
                                  Renouveler
                                </Button>
                              </Link>
                            </div>
                          )}

                        {creditSummary.blockReason && (
                          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <span>{creditSummary.blockReason}</span>
                            <Link to="/subscriptions" className="shrink-0">
                              <Button variant="primary" size="sm" className="rounded-xl text-xs">
                                Renouveler maintenant
                              </Button>
                            </Link>
                          </div>
                        )}

                        {creditSummary.pendingOrders.length > 0 && (
                          <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 text-amber-950 text-xs space-y-1">
                            <div className="font-bold flex items-center gap-1.5">
                              <Clock size={14} className="text-amber-700" />
                              Souscription en attente de validation manuelle :
                            </div>
                            {creditSummary.pendingOrders.map((po) => (
                              <div key={po.orderNumber}>
                                • <strong>{po.planName}</strong> ({po.amount.toLocaleString('fr-FR')} FCFA) · Commande{' '}
                                <span className="font-mono">{po.orderNumber}</span> — En attente de confirmation par l&apos;administration.
                              </div>
                            ))}
                          </div>
                        )}

                        {creditSummary.transactions.length > 0 && (
                          <div className="space-y-2.5 pt-2">
                            <h3 className="text-xs font-black uppercase tracking-wider text-brand-navy/70">
                              Historique de consommation et d&apos;opérations
                            </h3>
                            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                              {creditSummary.transactions.slice(0, 15).map((tx) => (
                                <div
                                  key={tx.id}
                                  className="px-4 py-2.5 rounded-xl bg-brand-grey/40 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <span className="font-semibold text-brand-navy block truncate">
                                      {tx.reason}
                                    </span>
                                    <span className="text-[11px] text-brand-navy/55">
                                      {new Date(tx.createdAt).toLocaleString('fr-FR')}
                                    </span>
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
                                    <span className="text-[11px] text-brand-navy/60 font-mono">
                                      Solde : {tx.balanceAfter}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Historique complet des paiements Mobile Money SANDRINO DOCS (PARTIE 10) */}
                    {user && (
                      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-brand-grey">
                          <div>
                            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-green inline-flex items-center gap-1.5 mb-1">
                              <CreditCard size={14} />
                              Transactions Mobile Money · SANDRINO DOCS
                            </span>
                            <h3 className="text-lg font-black text-brand-navy uppercase tracking-tight">
                              Historique de mes paiements ({docsPayments.length})
                            </h3>
                          </div>
                          <Link to="/subscriptions" className="shrink-0">
                            <Button variant="outline" size="sm" className="rounded-xl text-xs font-bold">
                              Nouvelle souscription
                            </Button>
                          </Link>
                        </div>

                        {notifications.some((n) => !n.isRead && n.type === 'payment_validated') && (
                          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-2.5">
                              <CheckCircle2 size={16} className="text-emerald-700 shrink-0 mt-0.5" />
                              <div>
                                <strong className="block text-emerald-900">
                                  Paiement confirmé et crédits activés !
                                </strong>
                                <span>
                                  {notifications.find((n) => !n.isRead && n.type === 'payment_validated')?.message}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={handleMarkNotificationsRead}
                              className="text-[11px] font-bold text-emerald-800 hover:underline shrink-0"
                            >
                              Marquer comme lu
                            </button>
                          </div>
                        )}

                        {receiptDownloadError && (
                          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-center gap-2">
                            <AlertCircle size={15} className="shrink-0" />
                            <span>{receiptDownloadError}</span>
                          </div>
                        )}

                        {docsPayments.length === 0 ? (
                          <div className="p-6 rounded-2xl bg-brand-grey/40 border border-dashed border-brand-grey text-center text-xs text-brand-navy/65">
                            Aucun paiement Mobile Money soumis pour SANDRINO DOCS pour le moment.
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {docsPayments.map((pay) => (
                              <div
                                key={pay.id}
                                className="p-4 sm:p-5 rounded-2xl bg-brand-grey/35 border border-brand-grey space-y-3 text-xs"
                              >
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-brand-grey/80">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono font-black text-brand-navy">
                                      {pay.id}
                                    </span>
                                    {pay.receiptNumber && pay.status === 'validated' && (
                                      <span className="font-mono text-[11px] font-bold text-emerald-800">
                                        · {pay.receiptNumber}
                                      </span>
                                    )}
                                    {pay.status === 'validated' ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                                        <CheckCircle2 size={12} />
                                        Confirmé
                                      </span>
                                    ) : pay.status === 'rejected' ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-red-100 text-red-800 text-[11px] font-bold">
                                        <XCircle size={12} />
                                        Refusé
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-800 text-[11px] font-bold">
                                        <Clock size={12} />
                                        En attente
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-sm font-black text-brand-navy tabular-nums">
                                    {pay.amountPaid.toLocaleString('fr-FR')} FCFA
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[11px]">
                                  <div>
                                    <span className="text-brand-navy/50 font-semibold block">Membre &amp; Payeur</span>
                                    <strong className="text-brand-navy">{pay.payerName || pay.userName || pay.userEmail || pay.userId}</strong>
                                    <div className="font-mono text-brand-navy/65">{pay.senderPhone}</div>
                                  </div>
                                  <div>
                                    <span className="text-brand-navy/50 font-semibold block">Formule choisie</span>
                                    <strong className="text-brand-navy">{pay.planName}</strong>
                                    <div className="text-brand-green font-bold">+{pay.creditsToGrant} crédits</div>
                                  </div>
                                  <div>
                                    <span className="text-brand-navy/50 font-semibold block">Moyen &amp; Référence</span>
                                    <strong className="text-brand-navy">{pay.paymentMethod}</strong>
                                    <div className="font-mono text-brand-navy/80">Réf : {pay.transactionRef}</div>
                                  </div>
                                  <div>
                                    <span className="text-brand-navy/50 font-semibold block">Dates &amp; Validation</span>
                                    <div>Soumis : {new Date(pay.submittedAt).toLocaleString('fr-FR')}</div>
                                    <div>
                                      {pay.validatedAt
                                        ? `Traité : ${new Date(pay.validatedAt).toLocaleString('fr-FR')}`
                                        : 'En attente de traitement'}
                                    </div>
                                    {pay.validatedBy && (
                                      <div className="text-brand-navy/70 truncate">
                                        Admin : <strong>{pay.validatedBy}</strong>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {pay.status === 'rejected' && pay.rejectionReason && (
                                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-[11px]">
                                    <strong>Motif du refus :</strong> {pay.rejectionReason}
                                  </div>
                                )}

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                  <span className="text-[11px] text-brand-navy/55">
                                    {pay.status === 'validated'
                                      ? 'Paiement confirmé : reçu officiel disponible.'
                                      : 'Reçu officiel indisponible tant que le paiement n’est pas confirmé par l’administration.'}
                                  </span>
                                  <div className="flex flex-wrap items-center gap-2">
                                    {pay.hasReceipt && (
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setReceiptPreviewPayment(pay)}
                                        className="rounded-xl text-[11px]"
                                      >
                                        <Eye size={13} className="mr-1.5" />
                                        Voir le justificatif
                                      </Button>
                                    )}
                                    {pay.status === 'validated' && (
                                      <Button
                                        type="button"
                                        variant="secondary"
                                        size="sm"
                                        disabled={downloadingReceiptId === pay.id}
                                        onClick={() => handleDownloadOfficialReceiptPdf(pay)}
                                        className="rounded-xl text-[11px]"
                                      >
                                        {downloadingReceiptId === pay.id ? (
                                          <Loader2 size={13} className="animate-spin mr-1.5" />
                                        ) : (
                                          <Download size={13} className="mr-1.5" />
                                        )}
                                        Télécharger reçu PDF
                                      </Button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Bibliothèque personnelle & Historique MES DOCUMENTS (PARTIES 8 & 13) */}
                    {user && (
                      <Suspense fallback={<DashTabFallback />}>
                        <MemberDocsLibrary
                          userId={user.id}
                          creditSummary={creditSummary}
                          generatedDocs={generatedDocs}
                          docDrafts={docDrafts}
                          pdfExports={pdfExports}
                          extraExports={extraExports}
                          activities={docActivities}
                          onRefreshAll={loadMemberData}
                        />
                      </Suspense>
                    )}

                    {receiptPreviewPayment && user && (
                      <div className="fixed inset-0 z-50 bg-brand-navy/75 backdrop-blur-sm flex items-center justify-center p-4">
                        <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-brand-grey space-y-4">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h3 className="text-base font-black text-brand-navy uppercase">
                                Reçu de paiement · {receiptPreviewPayment.id}
                              </h3>
                              <p className="text-xs text-brand-navy/65">
                                {receiptPreviewPayment.paymentMethod} · Réf. {receiptPreviewPayment.transactionRef}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setReceiptPreviewPayment(null)}
                              className="p-2 rounded-xl text-brand-navy/50 hover:bg-brand-grey"
                            >
                              <X size={18} />
                            </button>
                          </div>

                          <div className="rounded-2xl bg-brand-grey/40 border border-brand-grey p-3 max-h-[65vh] overflow-auto flex items-center justify-center">
                            {receiptPreviewPayment.receiptMimeType?.includes('pdf') ? (
                              <iframe
                                title={`Reçu ${receiptPreviewPayment.id}`}
                                src={subscriptionService.getDocsReceiptUrl(receiptPreviewPayment.id, {
                                  userId: user.id,
                                })}
                                className="w-full h-96 rounded-xl border-0"
                              />
                            ) : (
                              <img
                                src={subscriptionService.getDocsReceiptUrl(receiptPreviewPayment.id, {
                                  userId: user.id,
                                })}
                                alt={`Justificatif ${receiptPreviewPayment.transactionRef}`}
                                className="max-h-[58vh] w-auto rounded-xl object-contain"
                              />
                            )}
                          </div>

                          <div className="flex justify-end">
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => setReceiptPreviewPayment(null)}
                              className="rounded-xl text-xs"
                            >
                              Fermer
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}

                {activeTab === 'affiliation' && user && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <Suspense fallback={<DashTabFallback />}>
                      <MemberAffiliationTab
                        userId={user.id}
                        userEmail={user.email || undefined}
                        userName={profile?.full_name || undefined}
                        userPhone={profile?.phone || undefined}
                      />
                    </Suspense>
                  </motion.div>
                )}

                {activeTab === 'referrals' && user && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <Suspense fallback={<DashTabFallback />}>
                      <MemberReferralLoyaltyTab
                        userId={user.id}
                        userEmail={user.email || undefined}
                        userName={profile?.full_name || undefined}
                      />
                    </Suspense>
                  </motion.div>
                )}

                {activeTab === 'history' && user && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <Suspense fallback={<DashTabFallback />}>
                      <MemberPersonalHistory
                        userId={user.id}
                        generatedDocs={generatedDocs}
                        pdfExports={pdfExports}
                        extraExports={extraExports}
                        aiHistory={aiHistory}
                        docActivities={docActivities}
                        docsPayments={docsPayments}
                        creditSummary={creditSummary}
                        notifications={notifications}
                      />
                    </Suspense>
                  </motion.div>
                )}

                {activeTab === 'orders' && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                        <div>
                          <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                            Historique de vos commandes ({orders.length})
                          </h2>
                          <p className="text-xs text-brand-navy/60 mt-1">
                            Suivez l&apos;état de validation de vos paiements Mobile Money ou supprimez une commande.
                          </p>
                        </div>
                        <Link to="/shop">
                          <Button variant="secondary" size="sm" className="rounded-xl text-xs">
                            Nouvelle commande
                          </Button>
                        </Link>
                      </div>

                      {orderActionMsg && (
                        <div
                          className={`mb-5 p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
                            orderActionMsg.type === 'success'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : 'bg-red-50 border-red-200 text-red-900'
                          }`}
                        >
                          {orderActionMsg.type === 'success' ? (
                            <CheckCircle2 size={15} className="text-brand-green shrink-0" />
                          ) : (
                            <AlertCircle size={15} className="text-red-600 shrink-0" />
                          )}
                          <span>{orderActionMsg.text}</span>
                        </div>
                      )}

                      {orders.length === 0 ? (
                        <div className="text-center py-14 border border-dashed border-brand-grey rounded-2xl">
                          <ShoppingBag size={36} className="text-brand-navy/25 mx-auto mb-3" />
                          <p className="text-sm font-bold text-brand-navy mb-2">
                            Vous n&apos;avez pas encore passé de commande.
                          </p>
                          <Link to="/shop">
                            <Button variant="primary" size="sm" className="rounded-xl text-xs">
                              Découvrir la boutique
                            </Button>
                          </Link>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {orders.map((ord) => {
                            const serviceLinks = ord.items
                              .filter((item) => item.type === 'service')
                              .map((item) => {
                                const matched = servicesCatalog.find((s) => s.id === item.id);
                                const rawLink = String(matched?.whatsappGroupLink || '').trim();
                                const safeLink = /^https?:\/\//i.test(rawLink) ? rawLink : '';
                                return { title: item.title, safeLink };
                              })
                              .filter((x) => Boolean(x.safeLink));

                            const certificateItems =
                              ord.paymentStatus === 'paid'
                                ? ord.items
                                    .map((item) => {
                                      if (item.type === 'service') {
                                        const matched = servicesCatalog.find((s) => s.id === item.id);
                                        if (!matched?.certificateEnabled) return null;
                                        return {
                                          item,
                                          certTitle: matched.certificateTitle || item.title,
                                        };
                                      }
                                      if (item.type === 'product') {
                                        const matched = productsCatalog.find((p) => p.id === item.id);
                                        if (!matched?.certificateEnabled) return null;
                                        return {
                                          item,
                                          certTitle: matched.certificateTitle || item.title,
                                        };
                                      }
                                      return null;
                                    })
                                    .filter((x): x is { item: OrderItem; certTitle: string } => Boolean(x))
                                : [];

                            return (
                              <div
                                key={ord.id}
                                className="p-5 rounded-2xl bg-brand-grey/40 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                              >
                                <div className="space-y-1.5">
                                  <div className="flex items-center gap-2.5 flex-wrap">
                                    <span className="font-mono text-xs font-black text-brand-navy">
                                      {ord.orderNumber}
                                    </span>
                                    {renderPaymentBadge(ord.paymentStatus)}
                                  </div>
                                  <div className="text-sm font-bold text-brand-navy">
                                    {ord.items.map((i) => i.title).join(', ')}
                                  </div>
                                  <div className="text-[11px] text-brand-navy/60">
                                    {new Date(ord.createdAt).toLocaleDateString('fr-FR')} ·{' '}
                                    {ord.paymentMethod || 'Mobile Money'}
                                  </div>
                                  {serviceLinks.length > 0 && ord.paymentStatus === 'paid' && (
                                    <div className="flex flex-wrap gap-2 pt-1.5">
                                      {serviceLinks.map((sl, idx) => (
                                        <a
                                          key={idx}
                                          href={sl.safeLink}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold transition-colors"
                                        >
                                          <MessageCircle size={13} />
                                          Suivi groupe WhatsApp ({sl.title})
                                          <ExternalLink size={11} />
                                        </a>
                                      ))}
                                    </div>
                                  )}
                                  {serviceLinks.length > 0 && ord.paymentStatus !== 'paid' && (
                                    <div className="text-[11px] text-amber-700 font-semibold pt-1">
                                      Lien du groupe WhatsApp d&apos;accompagnement débloqué dès validation du paiement.
                                    </div>
                                  )}
                                  {certificateItems.length > 0 && (
                                    <div className="flex flex-wrap gap-2 pt-1.5">
                                      {certificateItems.map(({ item, certTitle }) => {
                                        const certKey = `${ord.id}:${item.id}`;
                                        const isBusy = downloadingCertKey === certKey;
                                        return (
                                          <button
                                            key={certKey}
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleDownloadCertificate(ord, item, certTitle)}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-navy hover:bg-brand-navy/90 text-white text-[11px] font-extrabold transition-colors disabled:opacity-60"
                                          >
                                            {isBusy ? (
                                              <Loader2 size={13} className="animate-spin text-emerald-400" />
                                            ) : (
                                              <Award size={13} className="text-emerald-400" />
                                            )}
                                            Attestation PDF ({certTitle})
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-3 shrink-0">
                                  <div className="text-right">
                                    <div className="text-base font-black text-brand-navy tabular-nums">
                                      {ord.totalAmount.toLocaleString('fr-FR')} FCFA
                                    </div>
                                  </div>
                                  {ord.paymentStatus === 'pending_payment' && (
                                    <Link to={`/checkout?order=${encodeURIComponent(ord.orderNumber)}`}>
                                      <Button variant="secondary" size="sm" className="rounded-xl text-xs whitespace-nowrap">
                                        Déclarer paiement
                                      </Button>
                                    </Link>
                                  )}
                                  {confirmDeleteOrderId === ord.id ? (
                                    <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 px-2.5 py-1 rounded-xl text-xs">
                                      <button
                                        type="button"
                                        disabled={deletingOrderId === ord.id}
                                        onClick={() => handleDeleteOrder(ord)}
                                        className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700 disabled:opacity-60"
                                      >
                                        {deletingOrderId === ord.id ? 'Suppression...' : 'Confirmer'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteOrderId(null)}
                                        className="px-2 py-1 rounded-lg bg-white text-brand-navy font-bold border border-brand-grey"
                                      >
                                        Annuler
                                      </button>
                                    </div>
                                  ) : (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => setConfirmDeleteOrderId(ord.id)}
                                      className="rounded-xl text-xs text-red-600 border-red-200 hover:bg-red-50 whitespace-nowrap"
                                    >
                                      <Trash2 size={14} className="mr-1.5" />
                                      Supprimer
                                    </Button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}

                {activeTab === 'downloads' && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm">
                      <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight mb-2">
                        Vos Ressources Numériques ({downloads.length})
                      </h2>
                      <p className="text-xs text-brand-navy/60 mb-6">
                        Téléchargez à tout moment les guides et kits débloqués après validation de paiement.
                      </p>

                      {downloads.length === 0 ? (
                        <div className="text-center py-14 border border-dashed border-brand-grey rounded-2xl">
                          <Download size={36} className="text-brand-navy/25 mx-auto mb-3" />
                          <p className="text-sm font-bold text-brand-navy mb-2">
                            Aucun document numérique disponible pour le moment.
                          </p>
                          <p className="text-xs text-brand-navy/60 mb-5">
                            Dès qu&apos;une commande de ressource est validée, vos fichiers apparaissent ici.
                          </p>
                          <Link to="/shop">
                            <Button variant="secondary" size="sm" className="rounded-xl text-xs">
                              Voir les guides &amp; kits
                            </Button>
                          </Link>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          {downloads.map((item) => {
                            const itemFiles =
                              Array.isArray(item.files) && item.files.length > 0 ? item.files : [];
                            const hasMultipleFiles = itemFiles.length > 1;
                            return (
                              <div
                                key={item.id}
                                className="p-5 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-4"
                              >
                                <div className="flex items-center gap-4">
                                  <img
                                    src={resolveMediaUrl(item.image)}
                                    alt={item.productName}
                                    referrerPolicy="no-referrer"
                                    className="w-16 h-auto max-h-20 rounded-xl object-contain bg-white border border-brand-grey shrink-0"
                                  />
                                  <div className="min-w-0 flex-grow">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-brand-green block">
                                      {item.format || 'PDF'}
                                      {hasMultipleFiles ? ` · ${itemFiles.length} fichiers` : ''}
                                    </span>
                                    <h3 className="text-sm font-extrabold text-brand-navy truncate">
                                      {item.productName}
                                    </h3>
                                    <p className="text-[11px] text-brand-navy/55 mt-0.5">
                                      Débloqué le {new Date(item.purchaseDate).toLocaleDateString('fr-FR')}
                                    </p>
                                  </div>
                                  {!hasMultipleFiles && (
                                    <Button
                                      onClick={() =>
                                        deliveryService.downloadProductResource(item, itemFiles[0])
                                      }
                                      variant="secondary"
                                      size="sm"
                                      className="rounded-xl text-xs shrink-0"
                                    >
                                      <Download size={14} className="mr-1.5" />
                                      Télécharger
                                    </Button>
                                  )}
                                </div>

                                {hasMultipleFiles && (
                                  <div className="pt-3 border-t border-brand-grey space-y-2">
                                    {itemFiles.map((file) => {
                                      const sizeLabel = file.fileSize
                                        ? file.fileSize >= 1024 * 1024
                                          ? `${(file.fileSize / (1024 * 1024)).toFixed(2)} Mo`
                                          : `${Math.max(1, Math.round(file.fileSize / 1024))} Ko`
                                        : '';
                                      return (
                                        <div
                                          key={file.id}
                                          className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white border border-brand-grey"
                                        >
                                          <div className="min-w-0">
                                            <p className="text-xs font-bold text-brand-navy truncate">
                                              {file.fileName}
                                            </p>
                                            {sizeLabel && (
                                              <p className="text-[10px] text-brand-navy/55">
                                                {sizeLabel}
                                              </p>
                                            )}
                                          </div>
                                          <Button
                                            onClick={() =>
                                              deliveryService.downloadProductResource(item, file)
                                            }
                                            variant="secondary"
                                            size="sm"
                                            className="rounded-lg text-[11px] px-3 py-1.5 h-auto shrink-0"
                                          >
                                            <Download size={12} className="mr-1" />
                                            Télécharger
                                          </Button>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                <div className="pt-2.5 border-t border-brand-grey/70 flex items-center gap-1.5 text-[11px] font-bold text-brand-green">
                                  <RefreshCw size={12} className="shrink-0" />
                                  <span>Mises à jour gratuites à vie incluses</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}

                {activeTab === 'notifications' && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <Suspense fallback={<DashTabFallback />}>
                      <MemberNotificationCenter
                        notifications={notifications}
                        onToggleRead={handleToggleNotificationRead}
                        onMarkAllRead={handleMarkNotificationsRead}
                        onDeleteReadNotifications={handleDeleteReadNotifications}
                        onDeleteReadNotification={handleDeleteSingleReadNotification}
                      />
                    </Suspense>
                  </motion.div>
                )}

                {activeTab === 'profile' && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm">
                      <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight mb-2">
                        Informations Personnelles
                      </h2>
                      <p className="text-xs text-brand-navy/60 mb-8">
                        Mettez à jour vos coordonnées de contact associées à votre compte membre.
                      </p>

                      {profileSuccessMsg && (
                        <div className="mb-6 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5">
                          <CheckCircle2 size={16} className="shrink-0" />
                          <span>{profileSuccessMsg}</span>
                        </div>
                      )}

                      {profileErrorMsg && (
                        <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2.5">
                          <AlertCircle size={16} className="shrink-0" />
                          <span>{profileErrorMsg}</span>
                        </div>
                      )}

                      <form onSubmit={handleUpdateProfile} className="space-y-6 max-w-xl">
                        <div className="space-y-2">
                          <label className="text-xs font-bold uppercase tracking-wider text-brand-navy/60">
                            Adresse E-mail (non modifiable)
                          </label>
                          <div className="relative">
                            <Mail
                              className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-navy/30"
                              size={16}
                            />
                            <input
                              type={isOwnerOrAdmin ? 'text' : 'email'}
                              disabled
                              value={isOwnerOrAdmin ? 'Compte Administrateur protégé (confidentiel)' : (user?.email || '')}
                              className="w-full pl-11 pr-4 py-3.5 bg-slate-100 border border-slate-200 rounded-2xl text-sm font-medium text-brand-navy/60 cursor-not-allowed"
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-xs font-bold uppercase tracking-wider text-brand-navy/60">
                            Nom Complet
                          </label>
                          <div className="relative">
                            <UserIcon
                              className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-navy/30"
                              size={16}
                            />
                            <input
                              required
                              type="text"
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              placeholder="Ex: Pétit SANDRINO"
                              className="w-full pl-11 pr-4 py-3.5 bg-brand-grey border border-brand-grey rounded-2xl text-sm font-medium text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-xs font-bold uppercase tracking-wider text-brand-navy/60">
                            Numéro de téléphone
                          </label>
                          <div className="relative">
                            <Phone
                              className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-navy/30"
                              size={16}
                            />
                            <input
                              type="tel"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="+22892395727"
                              className="w-full pl-11 pr-4 py-3.5 bg-brand-grey border border-brand-grey rounded-2xl text-sm font-medium text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
                            />
                          </div>
                        </div>

                        <Button
                          type="submit"
                          disabled={isUpdatingProfile}
                          variant="secondary"
                          size="lg"
                          className="rounded-2xl px-8"
                        >
                          {isUpdatingProfile ? (
                            <>
                              <Loader2 size={16} className="animate-spin mr-2" />
                              Enregistrement...
                            </>
                          ) : (
                            'Enregistrer les modifications'
                          )}
                        </Button>
                      </form>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'support' && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <Suspense fallback={<DashTabFallback />}>
                      <MemberSupportView orders={orders} />
                    </Suspense>
                  </motion.div>
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
