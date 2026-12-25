import React, { Suspense, lazy, useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { adminService, MemberProfile, AuditLog } from '../lib/adminService';
import { productService } from '../lib/productService';
import { serviceService } from '../lib/serviceService';
import { supportService } from '../lib/supportService';
import { deliveryService } from '../lib/deliveryService';
import { subscriptionService } from '../lib/subscriptionService';
import {
  PRODUCT_CATEGORIES,
  Product,
  ProductDigitalFile,
  ProductPreviewPage,
  Service,
  DEFAULT_PAYMENT_SETTINGS,
  PaymentSettings,
  Order,
  PaymentDeclaration,
  UserSubscription,
  sanitizeExternalPaymentUrl,
} from '../types/sandrino';
import { resolveMediaUrl } from '../lib/mediaAssets';
import { Button } from '../components/ui/Button';
import {
  LayoutDashboard,
  BarChart3,
  CreditCard,
  ShoppingBag,
  Briefcase,
  Crown,
  Users,
  MessageCircleQuestion,
  Settings,
  History,
  LogOut,
  ShieldCheck,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Menu,
  X,
  ArrowRight,
  Ban,
  Plus,
  Trash2,
  Upload,
  Image as ImageIcon,
  FileText,
  Edit3,
  Database,
  Phone,
  Bell,
  Eye,
  Gift,
  Server,
  Handshake,
  PlayCircle,
  BookOpen,
  Globe,
  Award,
  MessageCircle,
  Sparkles,
  Newspaper,
} from 'lucide-react';
function lazyTab<T extends Record<string, React.ComponentType<any>>, K extends keyof T>(
  loader: () => Promise<T>,
  exportName: K
): React.LazyExoticComponent<T[K]> {
  return lazy(async () => {
    const mod = await loader();
    return { default: mod[exportName] };
  });
}

const AdminSupportView = lazyTab(() => import('../components/admin/AdminSupportView'), 'AdminSupportView');
const AnalyticsView = lazyTab(() => import('../components/admin/AnalyticsView'), 'AnalyticsView');
const AdminDocsCatalogTab = lazyTab(() => import('../components/admin/AdminDocsCatalogTab'), 'AdminDocsCatalogTab');
const AdminDocsSubscriptionsTab = lazyTab(() => import('../components/admin/AdminDocsSubscriptionsTab'), 'AdminDocsSubscriptionsTab');
const AdminDocsPaymentsTab = lazyTab(() => import('../components/admin/AdminDocsPaymentsTab'), 'AdminDocsPaymentsTab');
const AdminNotificationsTab = lazyTab(() => import('../components/admin/AdminNotificationsTab'), 'AdminNotificationsTab');
const AdminMemberDetailModal = lazyTab(() => import('../components/admin/AdminMemberDetailModal'), 'AdminMemberDetailModal');
const AdminReferralLoyaltyTab = lazyTab(() => import('../components/admin/AdminReferralLoyaltyTab'), 'AdminReferralLoyaltyTab');
const AdminSystemControlTab = lazyTab(() => import('../components/admin/AdminSystemControlTab'), 'AdminSystemControlTab');
const AdminAffiliationTab = lazyTab(() => import('../components/admin/AdminAffiliationTab'), 'AdminAffiliationTab');
const AdminGrowthTab = lazyTab(() => import('../components/admin/AdminGrowthTab'), 'AdminGrowthTab');
const AdminRetentionTab = lazyTab(() => import('../components/admin/AdminRetentionTab'), 'AdminRetentionTab');
const AdminPlatformModulesTab = lazyTab(() => import('../components/admin/AdminPlatformModulesTab'), 'AdminPlatformModulesTab');

const TabLoadingFallback = () => (
  <div className="bg-white p-12 rounded-3xl border border-brand-grey text-center text-xs font-semibold text-brand-navy/60">
    <Loader2 size={22} className="animate-spin mx-auto text-brand-green mb-2" />
    Chargement du module...
  </div>
);

type AdminTab =
  | 'overview'
  | 'analytics'
  | 'notifications'
  | 'orders'
  | 'docsPayments'
  | 'products'
  | 'services'
  | 'growth'
  | 'retention'
  | 'platformModules'
  | 'docsCatalog'
  | 'subscriptions'
  | 'affiliation'
  | 'referrals'
  | 'members'
  | 'support'
  | 'paymentSettings'
  | 'systemControl'
  | 'logs';

const EMPTY_PREVIEW_PAGES: ProductPreviewPage[] = [
  { pageNumber: 1, imageUrl: '' },
  { pageNumber: 2, imageUrl: '' },
  { pageNumber: 3, imageUrl: '' },
];

const EMPTY_PRODUCT_FORM = {
  id: '',
  name: '',
  category: 'Développement Web',
  price: 10000,
  originalPrice: '' as string | number,
  format: 'Guide PDF + Templates',
  shortDescription: '',
  fullDescription: '',
  image: 'shop_banner',
  additionalImages: [] as string[],
  whatWillYouLearnText: 'Méthode complète étape par étape\nExemples pratiques et modèles prêts à l’emploi',
  advantagesText: 'Accès immédiat après validation\nFormat consultable sur téléphone et ordinateur',
  filePath: '',
  fileUrl: '',
  fileName: '',
  fileSize: 0,
  files: [] as ProductDigitalFile[],
  explanationVideoUrl: '',
  previewMediaUrl: '',
  externalPaymentUrl: '',
  certificateEnabled: false,
  certificateTitle: '',
  previewPages: EMPTY_PREVIEW_PAGES.map((p) => ({ ...p })),
};

export const AdminPage = () => {
  const { user, profile, signOut, isConfigured, hasCloudSession } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [members, setMembers] = useState<MemberProfile[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [declarations, setDeclarations] = useState<PaymentDeclaration[]>([]);
  const [products, setProducts] = useState<Product[]>(() =>
    productService.getLocalProductsSync()
  );
  const [services, setServices] = useState<Service[]>(() =>
    serviceService.getLocalServicesSync()
  );
  const [userSubscriptions, setUserSubscriptions] = useState<UserSubscription[]>([]);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(() =>
    deliveryService.getLocalPaymentSettingsSync()
  );
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditNowMs, setAuditNowMs] = useState<number>(() => Date.now());
  const [openSupportCount, setOpenSupportCount] = useState(0);
  const [pendingDocsPaymentsCount, setPendingDocsPaymentsCount] = useState(0);
  const [adminUnreadNotificationsCount, setAdminUnreadNotificationsCount] = useState(0);
  const [selectedMemberDetailId, setSelectedMemberDetailId] = useState<string | null>(null);

  const [memberSearch, setMemberSearch] = useState('');
  const [memberFilter, setMemberFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [declarationFilter, setDeclarationFilter] = useState<'all' | 'pending' | 'verified'>('all');
  const [confirmClearInactiveMembers, setConfirmClearInactiveMembers] = useState(false);
  const [confirmDeleteMemberId, setConfirmDeleteMemberId] = useState<string | null>(null);
  const [confirmClearVerifiedPayments, setConfirmClearVerifiedPayments] = useState(false);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);
  const [actionErrorMsg, setActionErrorMsg] = useState<string | null>(null);

  // Product Modal State
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);
  const [uploadingPreviewPage, setUploadingPreviewPage] = useState<1 | 2 | 3 | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productModalError, setProductModalError] = useState<string | null>(null);

  // SQL Guide Modal State
  const [sqlModalOpen, setSqlModalOpen] = useState(false);

  // Service create/edit form (avec couverture du service)
  const [serviceForm, setServiceForm] = useState({
    id: '',
    title: '',
    category: 'Développement Web',
    price: 50000,
    originalPrice: '' as string | number,
    duration: '7 jours',
    deliveryMode: 'Prestation directe & suivi',
    shortDescription: '',
    fullDescription: '',
    image: 'service_web_consulting',
    includedFeaturesText: 'Analyse initiale\nRéalisation complète\nSuivi post-livraison',
    idealFor: 'Entrepreneurs, porteurs de projets et professionnels.',
    whatsappGroupLink: '',
    externalPaymentUrl: '',
    certificateEnabled: false,
    certificateTitle: '',
  });
  const [uploadingServiceCover, setUploadingServiceCover] = useState(false);
  const [savingService, setSavingService] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setAuditNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const loadAdminData = async (background = false) => {
    if (!background) setRefreshing(true);
    const adminEmail = user?.email || 'petitsandrino1@gmail.com';
    try {
      const secondaryPromise = Promise.all([
        adminService.getAllSubscriptions().catch(() => [] as UserSubscription[]),
        adminService.getAuditLogs().catch(() => [] as AuditLog[]),
        supportService
          .getAllTicketsAdmin(adminEmail)
          .catch(() => ({ tickets: [], untreatedCount: 0, urgentCount: 0 })),
        subscriptionService.getAdminDocsPayments(adminEmail).catch(() => null),
        adminService.getAdminNotifications(adminEmail).catch(() => ({ items: [], unreadCount: 0 })),
      ]).then(([subsData, logsData, ticketsData, docsPaymentsOverview, adminNotifsRes]) => {
        setUserSubscriptions(subsData);
        setAuditLogs(logsData);
        setOpenSupportCount(ticketsData?.untreatedCount ?? 0);
        setPendingDocsPaymentsCount(docsPaymentsOverview?.pendingCount ?? 0);
        setAdminUnreadNotificationsCount(adminNotifsRes?.unreadCount ?? 0);
      });

      const [membersData, ordersData, declsData, prodsData, servsData, paySettingsData] =
        await Promise.all([
          adminService.getMembers(adminEmail),
          adminService.getAllOrders(),
          adminService.getAllPaymentDeclarations(),
          productService.getAllProducts(),
          serviceService.getAllServices(),
          adminService.getPaymentSettings(),
        ]);

      setMembers(membersData);
      setOrders(ordersData);
      setDeclarations(declsData);
      setProducts(prodsData);
      setServices(servsData);
      setPaymentSettings({ ...DEFAULT_PAYMENT_SETTINGS, ...paySettingsData });

      void secondaryPromise;
    } catch (err) {
      console.error('Error loading admin data:', err);
    } finally {
      if (!background) setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, [isConfigured]);

  useEffect(() => {
    if (actionSuccessMsg) {
      const timer = setTimeout(() => setActionSuccessMsg(null), 4500);
      return () => clearTimeout(timer);
    }
  }, [actionSuccessMsg]);

  useEffect(() => {
    if (actionErrorMsg) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [actionErrorMsg]);

  const handleToggleMemberStatus = async (member: MemberProfile) => {
    if (!user) {
      setActionErrorMsg('Session administrateur expirée. Reconnectez-vous sur /login.');
      return;
    }
    if (member.email.toLowerCase() === 'petitsandrino1@gmail.com') {
      setActionErrorMsg('Impossible de suspendre le compte propriétaire.');
      return;
    }

    const newStatus = member.status === 'active' ? 'suspended' : 'active';
    try {
      await adminService.toggleMemberStatus(member.id, newStatus, {
        id: user.id,
        email: user.email || 'admin',
      });
      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, status: newStatus } : m))
      );
      setActionSuccessMsg(
        `Le compte de ${member.full_name} est désormais ${newStatus === 'active' ? 'actif' : 'inactif (suspendu)'}.`
      );
      void loadAdminData(true);
    } catch (err: any) {
      setActionErrorMsg(err.message || 'Erreur lors de la mise à jour du statut membre.');
    }
  };

  const handleDeleteMember = async (member: MemberProfile) => {
    if (!user) return;
    try {
      await adminService.deleteMember(member, {
        id: user.id,
        email: user.email || 'petitsandrino1@gmail.com',
      });
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      setConfirmDeleteMemberId(null);
      setActionSuccessMsg(`Compte membre « ${member.full_name} » supprimé définitivement.`);
    } catch (err: any) {
      setActionErrorMsg(err.message || 'Erreur lors de la suppression du compte membre.');
    }
  };

  const handleDeleteAllInactiveMembers = async () => {
    if (!user) return;
    try {
      const deletedCount = await adminService.deleteAllInactiveMembers(members, {
        id: user.id,
        email: user.email || 'petitsandrino1@gmail.com',
      });
      setMembers((prev) =>
        prev.filter(
          (m) => m.status === 'active' || m.email.toLowerCase() === 'petitsandrino1@gmail.com'
        )
      );
      setConfirmClearInactiveMembers(false);
      setActionSuccessMsg(`${deletedCount} compte(s) membre(s) inactif(s) supprimé(s).`);
    } catch (err: any) {
      setActionErrorMsg(err.message || 'Erreur lors de la suppression groupée.');
    }
  };

  const handleValidateDeclaration = async (decl: PaymentDeclaration) => {
    if (!user) return;
    try {
      await adminService.validatePaymentDeclaration(decl, {
        id: user.id,
        email: user.email || 'petitsandrino1@gmail.com',
      });
      setDeclarations((prev) =>
        prev.map((d) => (d.id === decl.id ? { ...d, status: 'paid' } : d))
      );
      setOrders((prev) =>
        prev.map((o) =>
          o.id === decl.orderId || o.orderNumber === decl.orderNumber
            ? { ...o, paymentStatus: 'paid', orderStatus: 'delivered' }
            : o
        )
      );
      setActionSuccessMsg(`Paiement validé pour la commande ${decl.orderNumber}.`);
      void loadAdminData(true);
    } catch (err: any) {
      setActionErrorMsg(err.message || 'Erreur lors de la validation.');
    }
  };

  const handleRejectDeclaration = async (decl: PaymentDeclaration) => {
    if (!user) return;
    try {
      await adminService.rejectPaymentDeclaration(
        decl,
        'Référence non trouvée ou montant non concordant.',
        { id: user.id, email: user.email || 'petitsandrino1@gmail.com' }
      );
      setDeclarations((prev) =>
        prev.map((d) => (d.id === decl.id ? { ...d, status: 'rejected' } : d))
      );
      setOrders((prev) =>
        prev.map((o) =>
          o.id === decl.orderId || o.orderNumber === decl.orderNumber
            ? { ...o, paymentStatus: 'rejected', orderStatus: 'cancelled' }
            : o
        )
      );
      setActionSuccessMsg(`Déclaration ${decl.orderNumber} marquée comme vérifiée (refusée).`);
      void loadAdminData(true);
    } catch (err: any) {
      setActionErrorMsg(err.message || 'Erreur lors du refus.');
    }
  };

  const handleDeleteVerifiedDeclaration = async (decl: PaymentDeclaration) => {
    if (!user) return;
    try {
      await adminService.deleteVerifiedDeclaration(decl, {
        id: user.id,
        email: user.email || 'petitsandrino1@gmail.com',
      });
      setDeclarations((prev) => prev.filter((d) => d.id !== decl.id));
      setActionSuccessMsg(`Paiement déjà vérifié (${decl.orderNumber}) supprimé.`);
    } catch (err: any) {
      setActionErrorMsg(err.message || 'Erreur lors de la suppression du paiement.');
    }
  };

  const handleDeleteAllVerifiedDeclarations = async () => {
    if (!user) return;
    try {
      const deletedCount = await adminService.deleteAllVerifiedDeclarations(declarations, {
        id: user.id,
        email: user.email || 'petitsandrino1@gmail.com',
      });
      setDeclarations((prev) => prev.filter((d) => d.status === 'payment_declared'));
      setConfirmClearVerifiedPayments(false);
      setActionSuccessMsg(`${deletedCount} paiement(s) déjà vérifié(s) supprimé(s).`);
    } catch (err: any) {
      setActionErrorMsg(err.message || 'Erreur lors de la suppression des paiements.');
    }
  };

  const handleDeleteOrder = async (ord: Order) => {
    if (!user) return;
    setDeletingOrderId(ord.id);
    try {
      await adminService.deleteOrder(ord, {
        id: user.id,
        email: user.email || 'petitsandrino1@gmail.com',
      });
      setOrders((prev) => prev.filter((o) => o.id !== ord.id && o.orderNumber !== ord.orderNumber));
      setDeclarations((prev) =>
        prev.filter((d) => d.orderId !== ord.id && d.orderNumber !== ord.orderNumber)
      );
      setConfirmDeleteOrderId(null);
      setActionSuccessMsg(`Commande ${ord.orderNumber} supprimée définitivement.`);
    } catch (err: any) {
      setActionErrorMsg(err?.message || 'Erreur lors de la suppression de la commande.');
    } finally {
      setDeletingOrderId(null);
    }
  };

  // Product Modal Handlers
  const openCreateProductModal = () => {
    setProductForm({
      ...EMPTY_PRODUCT_FORM,
      id: `prod-${Date.now()}`,
      additionalImages: [],
      files: [],
      previewPages: EMPTY_PREVIEW_PAGES.map((p) => ({ ...p })),
    });
    setUploadStatusText(null);
    setProductModalError(null);
    setProductModalOpen(true);
  };

  const openEditProductModal = (prod: Product) => {
    const existingPages = Array.isArray(prod.previewPages) ? prod.previewPages : [];
    const normalizedPages: ProductPreviewPage[] = ([1, 2, 3] as const).map((num) => {
      const found = existingPages.find((p) => p.pageNumber === num);
      return {
        pageNumber: num,
        imageUrl: found?.imageUrl || '',
      };
    });
    const existingFiles: ProductDigitalFile[] =
      Array.isArray(prod.files) && prod.files.length > 0
        ? prod.files
        : prod.filePath || prod.fileUrl || prod.fileName
        ? [
            {
              id: `file-primary-${prod.id}`,
              fileName: prod.fileName || `${prod.name}.pdf`,
              filePath: prod.filePath || `products/${prod.id}.pdf`,
              ...(prod.fileUrl ? { fileUrl: prod.fileUrl } : {}),
              ...(prod.fileSize ? { fileSize: prod.fileSize } : {}),
            },
          ]
        : [];
    setProductForm({
      id: prod.id,
      name: prod.name,
      category: prod.category,
      price: prod.price,
      originalPrice: prod.originalPrice && prod.originalPrice > 0 ? prod.originalPrice : '',
      format: prod.format,
      shortDescription: prod.shortDescription,
      fullDescription: prod.fullDescription,
      image: prod.image || 'shop_banner',
      additionalImages: Array.isArray(prod.additionalImages) ? prod.additionalImages : [],
      whatWillYouLearnText: (prod.whatWillYouLearn || []).join('\n'),
      advantagesText: (prod.advantages || []).join('\n'),
      filePath: existingFiles[0]?.filePath || prod.filePath || '',
      fileUrl: existingFiles[0]?.fileUrl || prod.fileUrl || '',
      fileName: existingFiles[0]?.fileName || prod.fileName || '',
      fileSize: existingFiles[0]?.fileSize || prod.fileSize || 0,
      files: existingFiles,
      explanationVideoUrl: prod.explanationVideoUrl || '',
      previewMediaUrl: prod.previewMediaUrl || '',
      externalPaymentUrl: prod.externalPaymentUrl || '',
      certificateEnabled: Boolean(prod.certificateEnabled),
      certificateTitle: prod.certificateTitle || '',
      previewPages: normalizedPages,
    });
    setUploadStatusText(null);
    setProductModalError(null);
    setProductModalOpen(true);
  };

  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    e.target.value = '';
    if (selectedFiles.length === 0) return;
    setProductModalError(null);
    setUploadingCover(true);
    try {
      const targetId = productForm.id || `prod-${Date.now()}`;
      const uploadedUrls: string[] = [];
      for (let i = 0; i < selectedFiles.length; i += 1) {
        setUploadStatusText(
          `Envoi de l'image ${i + 1}/${selectedFiles.length}...`
        );
        const uploadedUrl = await productService.uploadProductCover(selectedFiles[i], targetId);
        uploadedUrls.push(uploadedUrl);
      }

      setProductForm((prev) => {
        const hasCustomMainCover =
          Boolean(prev.image) && prev.image !== 'shop_banner' && !prev.image.startsWith('product_');
        if (!hasCustomMainCover && uploadedUrls.length > 0) {
          const [first, ...rest] = uploadedUrls;
          const mergedGallery = Array.from(
            new Set([...prev.additionalImages, ...rest].filter((img) => img !== first))
          );
          return {
            ...prev,
            id: targetId,
            image: first,
            additionalImages: mergedGallery,
          };
        }
        const mergedGallery = Array.from(
          new Set([...prev.additionalImages, ...uploadedUrls].filter((img) => img !== prev.image))
        );
        return {
          ...prev,
          id: targetId,
          additionalImages: mergedGallery,
        };
      });
    } catch (err: any) {
      setProductModalError(err?.message || "Échec du téléversement de l'image.");
    } finally {
      setUploadingCover(false);
      setUploadStatusText(null);
    }
  };

  const handleSetMainCover = (imageUrl: string) => {
    setProductForm((prev) => {
      if (!imageUrl || prev.image === imageUrl) return prev;
      const previousMain =
        prev.image && prev.image !== 'shop_banner' ? [prev.image] : [];
      const nextGallery = Array.from(
        new Set([
          ...previousMain,
          ...prev.additionalImages.filter((img) => img !== imageUrl),
        ])
      );
      return {
        ...prev,
        image: imageUrl,
        additionalImages: nextGallery,
      };
    });
  };

  const handleRemoveProductImage = (imageUrl: string, isMain: boolean) => {
    setProductForm((prev) => {
      if (isMain) {
        const [nextMain, ...rest] = prev.additionalImages;
        return {
          ...prev,
          image: nextMain || 'shop_banner',
          additionalImages: rest,
        };
      }
      return {
        ...prev,
        additionalImages: prev.additionalImages.filter((img) => img !== imageUrl),
      };
    });
  };

  const handleDigitalFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    e.target.value = '';
    if (selectedFiles.length === 0) return;
    setProductModalError(null);
    setUploadingFile(true);
    try {
      const targetId = productForm.id || `prod-${Date.now()}`;
      const uploadedList: ProductDigitalFile[] = [];
      for (let i = 0; i < selectedFiles.length; i += 1) {
        const file = selectedFiles[i];
        setUploadStatusText(
          `Téléversement du fichier ${i + 1}/${selectedFiles.length} (${file.name})...`
        );
        const result = await productService.uploadProductFile(file, targetId);
        uploadedList.push(result);
      }

      setProductForm((prev) => {
        const nextFiles = [...prev.files, ...uploadedList];
        const primary = nextFiles[0];
        return {
          ...prev,
          id: targetId,
          files: nextFiles,
          filePath: primary?.filePath || '',
          fileUrl: primary?.fileUrl || '',
          fileName: primary?.fileName || '',
          fileSize: primary?.fileSize || 0,
        };
      });
    } catch (err: any) {
      setProductModalError(err?.message || 'Échec du téléversement du fichier du produit.');
    } finally {
      setUploadingFile(false);
      setUploadStatusText(null);
    }
  };

  const handleRemoveDigitalFile = (fileId: string) => {
    setProductForm((prev) => {
      const nextFiles = prev.files.filter((f) => f.id !== fileId);
      const primary = nextFiles[0];
      return {
        ...prev,
        files: nextFiles,
        filePath: primary?.filePath || '',
        fileUrl: primary?.fileUrl || '',
        fileName: primary?.fileName || '',
        fileSize: primary?.fileSize || 0,
      };
    });
  };

  const handlePreviewPageImageChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    pageNumber: 1 | 2 | 3
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProductModalError(null);
    setUploadingPreviewPage(pageNumber);
    try {
      const targetId = productForm.id || `prod-${Date.now()}`;
      const uploadedUrl = await productService.uploadProductPreviewImage(
        file,
        targetId,
        pageNumber
      );
      setProductForm((prev) => ({
        ...prev,
        id: targetId,
        previewPages: prev.previewPages.map((p) =>
          p.pageNumber === pageNumber ? { ...p, imageUrl: uploadedUrl } : p
        ),
      }));
    } catch (err: any) {
      setProductModalError(
        err?.message || `Échec du téléversement de l'image de la page ${pageNumber}.`
      );
    } finally {
      setUploadingPreviewPage(null);
    }
  };

  const updatePreviewPageField = (
    pageNumber: 1 | 2 | 3,
    field: 'title' | 'content' | 'imageUrl',
    value: string
  ) => {
    setProductForm((prev) => ({
      ...prev,
      previewPages: prev.previewPages.map((p) =>
        p.pageNumber === pageNumber ? { ...p, [field]: value } : p
      ),
    }));
  };

  const handleSaveProductModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim()) {
      setProductModalError('Veuillez saisir le titre du produit.');
      return;
    }

    const rawVideo = productForm.explanationVideoUrl.trim();
    if (rawVideo) {
      try {
        const parsed = new URL(rawVideo);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          setProductModalError('Le lien de la vidéo explicative doit commencer par http:// ou https://.');
          return;
        }
      } catch {
        setProductModalError("Le lien de la vidéo explicative n'est pas une URL valide.");
        return;
      }
    }

    const rawExternalPay = productForm.externalPaymentUrl.trim();
    const safeExternalPay = rawExternalPay ? sanitizeExternalPaymentUrl(rawExternalPay) : undefined;
    if (rawExternalPay && !safeExternalPay) {
      setProductModalError(
        'Le lien de paiement hors du Togo doit être une URL valide commençant par http:// ou https://.'
      );
      return;
    }

    setSavingProduct(true);
    setProductModalError(null);
    try {
      const productId = productForm.id || `prod-${Date.now()}`;
      const cleanedPreviewPages = productForm.previewPages
        .map((p) => ({
          pageNumber: p.pageNumber,
          ...(p.imageUrl?.trim() ? { imageUrl: p.imageUrl.trim() } : {}),
        }))
        .filter((p) => Boolean(p.imageUrl));

      const primaryFile = productForm.files[0];
      const item: Product = {
        id: productId,
        name: productForm.name.trim(),
        category: productForm.category,
        shortDescription:
          productForm.shortDescription.trim() || 'Ressource pratique complète proposée par SANDRINO.',
        fullDescription:
          productForm.fullDescription.trim() ||
          productForm.shortDescription.trim() ||
          'Ressource pratique complète proposée par SANDRINO.',
        price: Math.max(0, Number(productForm.price) || 0),
        originalPrice:
          Number(productForm.originalPrice) > 0
            ? Math.round(Number(productForm.originalPrice))
            : undefined,
        image: productForm.image || 'shop_banner',
        additionalImages:
          productForm.additionalImages.length > 0 ? productForm.additionalImages : undefined,
        format: productForm.format.trim() || 'PDF',
        whatWillYouLearn: productForm.whatWillYouLearnText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        advantages: productForm.advantagesText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        filePath: primaryFile?.filePath || productForm.filePath || undefined,
        fileUrl: primaryFile?.fileUrl || productForm.fileUrl || undefined,
        fileName: primaryFile?.fileName || productForm.fileName || undefined,
        fileSize: primaryFile?.fileSize || productForm.fileSize || undefined,
        files: productForm.files.length > 0 ? productForm.files : undefined,
        explanationVideoUrl: rawVideo || undefined,
        previewMediaUrl: productForm.previewMediaUrl.trim() || undefined,
        externalPaymentUrl: safeExternalPay,
        certificateEnabled: Boolean(productForm.certificateEnabled) || undefined,
        certificateTitle: productForm.certificateTitle.trim() || undefined,
        previewPages: cleanedPreviewPages.length > 0 ? cleanedPreviewPages : undefined,
      };
      await productService.saveProduct(item, user?.email || 'petitsandrino1@gmail.com');
      setProducts((prev) => {
        const exists = prev.some((p) => p.id === item.id);
        return exists ? prev.map((p) => (p.id === item.id ? item : p)) : [item, ...prev];
      });
      setProductModalOpen(false);
      setActionSuccessMsg(`Produit numérique « ${item.name} » enregistré dans la boutique.`);
    } catch (err: any) {
      setProductModalError(err?.message || "Erreur lors de l'enregistrement du produit.");
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    setActionErrorMsg(null);
    try {
      await productService.deleteProduct(id, user?.email || 'petitsandrino1@gmail.com');
      setProducts((prev) => prev.filter((p) => p.id !== id));
      setActionSuccessMsg('Produit supprimé du catalogue.');
    } catch (err: any) {
      setActionErrorMsg(err?.message || 'Impossible de supprimer ce produit.');
    }
  };

  const resetServiceForm = () => {
    setServiceForm({
      id: '',
      title: '',
      category: 'Développement Web',
      price: 50000,
      originalPrice: '' as string | number,
      duration: '7 jours',
      deliveryMode: 'Prestation directe & suivi',
      shortDescription: '',
      fullDescription: '',
      image: 'service_web_consulting',
      includedFeaturesText: 'Analyse initiale\nRéalisation complète\nSuivi post-livraison',
      idealFor: 'Entrepreneurs, porteurs de projets et professionnels.',
      whatsappGroupLink: '',
      externalPaymentUrl: '',
      certificateEnabled: false,
      certificateTitle: '',
    });
  };

  const handleEditService = (serv: Service) => {
    setServiceForm({
      id: serv.id,
      title: serv.title,
      category: serv.category,
      price: serv.price,
      originalPrice: serv.originalPrice && serv.originalPrice > 0 ? serv.originalPrice : '',
      duration: serv.duration,
      deliveryMode: serv.deliveryMode || 'Prestation directe & suivi',
      shortDescription: serv.shortDescription,
      fullDescription: serv.fullDescription,
      image: serv.image || 'service_web_consulting',
      includedFeaturesText: (serv.includedFeatures || []).join('\n'),
      idealFor: serv.idealFor || '',
      whatsappGroupLink: serv.whatsappGroupLink || '',
      externalPaymentUrl: serv.externalPaymentUrl || '',
      certificateEnabled: Boolean(serv.certificateEnabled),
      certificateTitle: serv.certificateTitle || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleServiceCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setActionErrorMsg(null);
    setUploadingServiceCover(true);
    try {
      const targetId = serviceForm.id || `serv-${Date.now()}`;
      const uploadedUrl = await serviceService.uploadServiceCover(file, targetId);
      setServiceForm((prev) => ({ ...prev, id: targetId, image: uploadedUrl }));
      setActionSuccessMsg('Couverture du service importée avec succès.');
    } catch (err: any) {
      setActionErrorMsg(err?.message || "Échec du téléversement de la couverture du service.");
    } finally {
      setUploadingServiceCover(false);
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceForm.title.trim()) return;
    const rawServicePayUrl = serviceForm.externalPaymentUrl.trim();
    const safeServicePayUrl = rawServicePayUrl
      ? sanitizeExternalPaymentUrl(rawServicePayUrl)
      : undefined;
    if (rawServicePayUrl && !safeServicePayUrl) {
      setActionErrorMsg(
        'Le lien de paiement hors du Togo doit être une URL valide commençant par http:// ou https://.'
      );
      return;
    }

    setSavingService(true);
    setActionErrorMsg(null);
    try {
      const isEditing = Boolean(serviceForm.id && services.some((s) => s.id === serviceForm.id));
      const serviceId = serviceForm.id || `serv-${Date.now()}`;
      const item: Service = {
        id: serviceId,
        title: serviceForm.title.trim(),
        category: serviceForm.category.trim() || 'Développement Web',
        shortDescription:
          serviceForm.shortDescription.trim() || 'Accompagnement professionnel sur mesure par SANDRINO.',
        fullDescription:
          serviceForm.fullDescription.trim() ||
          serviceForm.shortDescription.trim() ||
          'Accompagnement professionnel sur mesure par SANDRINO.',
        price: Math.max(0, Number(serviceForm.price) || 0),
        originalPrice:
          Number(serviceForm.originalPrice) > 0
            ? Math.round(Number(serviceForm.originalPrice))
            : undefined,
        duration: serviceForm.duration.trim() || '7 jours',
        deliveryMode: serviceForm.deliveryMode.trim() || 'Prestation directe & suivi',
        image: serviceForm.image || 'service_web_consulting',
        includedFeatures: serviceForm.includedFeaturesText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        idealFor: serviceForm.idealFor.trim() || 'Entrepreneurs, porteurs de projets et professionnels.',
        whatsappGroupLink: serviceForm.whatsappGroupLink.trim() || undefined,
        externalPaymentUrl: safeServicePayUrl,
        certificateEnabled: Boolean(serviceForm.certificateEnabled) || undefined,
        certificateTitle: serviceForm.certificateTitle.trim() || undefined,
      };
      await serviceService.saveService(item, user?.email || 'petitsandrino1@gmail.com');
      setServices((prev) => {
        const exists = prev.some((s) => s.id === item.id);
        return exists ? prev.map((s) => (s.id === item.id ? item : s)) : [item, ...prev];
      });
      resetServiceForm();
      setActionSuccessMsg(
        isEditing ? `Service « ${item.title} » mis à jour.` : `Service « ${item.title} » ajouté.`
      );
    } catch (err: any) {
      setActionErrorMsg(err?.message || "Impossible d'enregistrer ce service.");
    } finally {
      setSavingService(false);
    }
  };

  const handleDeleteService = async (id: string) => {
    setActionErrorMsg(null);
    try {
      await serviceService.deleteService(id, user?.email || 'petitsandrino1@gmail.com');
      setServices((prev) => prev.filter((s) => s.id !== id));
      if (serviceForm.id === id) {
        resetServiceForm();
      }
      setActionSuccessMsg('Service supprimé.');
    } catch (err: any) {
      setActionErrorMsg(err?.message || 'Impossible de supprimer ce service.');
    }
  };

  const handleSavePaymentSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setActionErrorMsg('Session administrateur expirée. Reconnectez-vous sur /login.');
      return;
    }
    setActionErrorMsg(null);
    try {
      await adminService.updatePaymentSettings(paymentSettings, {
        id: user.id,
        email: user.email || 'petitsandrino1@gmail.com',
      });
      setActionSuccessMsg(
        'Configuration Mobile Money (Mixx by Yas Togo, Flooz Togo et alertes) enregistrée.'
      );
    } catch (err: any) {
      setActionErrorMsg(
        err?.message || "Impossible d'enregistrer les paramètres Mobile Money."
      );
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const inactiveMembers = useMemo(
    () =>
      members.filter(
        (m) => m.status !== 'active' && m.email.toLowerCase() !== 'petitsandrino1@gmail.com'
      ),
    [members]
  );

  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      const matchesStatus =
        memberFilter === 'all'
          ? true
          : memberFilter === 'active'
          ? m.status === 'active'
          : m.status !== 'active';
      const q = memberSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        m.id.toLowerCase().includes(q) ||
        m.full_name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [members, memberSearch, memberFilter]);

  const verifiedDeclarations = useMemo(
    () => declarations.filter((d) => d.status === 'paid' || d.status === 'rejected'),
    [declarations]
  );

  const filteredDeclarations = useMemo(() => {
    if (declarationFilter === 'pending') {
      return declarations.filter((d) => d.status === 'payment_declared');
    }
    if (declarationFilter === 'verified') {
      return verifiedDeclarations;
    }
    return declarations;
  }, [declarations, declarationFilter, verifiedDeclarations]);

  const pendingDeclsCount = declarations.filter((d) => d.status === 'payment_declared').length;
  const totalValidatedRevenue = orders
    .filter((o) => o.paymentStatus === 'paid')
    .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: "Vue d'ensemble", icon: <LayoutDashboard size={18} /> },
    { id: 'analytics', label: 'Analytique', icon: <BarChart3 size={18} /> },
    { id: 'notifications', label: 'Notifications Admin', icon: <Bell size={18} />, badge: adminUnreadNotificationsCount },
    { id: 'orders', label: 'Commandes & Paiements', icon: <CreditCard size={18} />, badge: pendingDeclsCount },
    { id: 'docsPayments', label: 'Gestion paiements DOCS', icon: <CreditCard size={18} />, badge: pendingDocsPaymentsCount },
    { id: 'products', label: 'Boutique (Produits)', icon: <ShoppingBag size={18} />, badge: products.length },
    { id: 'services', label: 'Services', icon: <Briefcase size={18} />, badge: services.length },
    { id: 'growth', label: 'Croissance & Blog', icon: <Sparkles size={18} /> },
    { id: 'retention', label: 'Communauté & Fidélisation', icon: <Users size={18} /> },
    { id: 'platformModules', label: 'Nouveautés, Tests & Événements', icon: <Newspaper size={18} /> },
    { id: 'docsCatalog', label: 'SANDRINO DOCS', icon: <FileText size={18} /> },
    { id: 'subscriptions', label: 'Abonnements', icon: <Crown size={18} /> },
    { id: 'affiliation', label: 'SANDRINO AFFILIATION', icon: <Handshake size={18} /> },
    { id: 'referrals', label: 'Parrainage & Fidélité', icon: <Gift size={18} /> },
    { id: 'members', label: 'Membres', icon: <Users size={18} />, badge: members.length },
    { id: 'support', label: 'Support DOCS', icon: <MessageCircleQuestion size={18} />, badge: openSupportCount },
    { id: 'paymentSettings', label: 'Config. Mobile Money', icon: <Settings size={18} /> },
    { id: 'systemControl', label: 'Contrôle & Sauvegardes', icon: <Server size={18} /> },
    { id: 'logs', label: "Journal d'Audit", icon: <History size={18} /> },
  ];

  const activeNavLabel = navItems.find((i) => i.id === activeTab)?.label || "Vue d'ensemble";

  return (
    <div className="min-h-screen bg-brand-grey pb-20">
      {/* HEADER */}
      <div className="relative overflow-hidden bg-brand-navy text-white pt-10 pb-10 sm:pb-12 px-4 sm:px-6 border-b border-white/10">
        <div className="absolute inset-0 z-0 pointer-events-none select-none">
          <img
            src={resolveMediaUrl('domain_web_dev')}
            alt="Administration SANDRINO"
            referrerPolicy="no-referrer"
            decoding="async"
            className="h-full w-full object-cover opacity-20 scale-[1.02]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#071024]/92 via-[#0B1730]/82 to-[#0B1730]/96" />
        </div>
        <div className="relative z-10 mx-auto max-w-7xl flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <span className="inline-flex items-center gap-2 text-emerald-400 font-bold uppercase tracking-[0.2em] text-xs mb-2">
              <ShieldCheck size={14} />
              Administration SANDRINO
              {refreshing && <Loader2 size={12} className="animate-spin text-emerald-400 ml-1" />}
            </span>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight uppercase">
              ESPACE <span className="text-emerald-400">ADMINISTRATION</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 mt-1">
              Connecté en tant que <strong>{profile?.full_name || 'Administrateur SANDRINO'}</strong> · Session administrateur protégée
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              onClick={() => setActiveTab('notifications')}
              variant="outline"
              size="sm"
              className="rounded-xl border-white/25 text-white hover:bg-white/10 text-xs whitespace-nowrap shrink-0 tabular-nums"
            >
              <Bell size={15} className="mr-1.5 shrink-0 text-brand-green" />
              Alertes ({adminUnreadNotificationsCount})
            </Button>
            <Button
              type="button"
              onClick={() => setSqlModalOpen(true)}
              variant="outline"
              size="sm"
              className="rounded-xl border-white/25 text-white hover:bg-white/10 text-xs whitespace-nowrap shrink-0"
            >
              <Database size={15} className="mr-1.5 shrink-0 text-brand-green" />
              Voir le script SQL
            </Button>
            <Link to="/dashboard" className="shrink-0">
              <Button variant="secondary" size="sm" className="rounded-xl text-xs font-bold whitespace-nowrap shrink-0">
                Espace Membre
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

      {/* MAIN CONTENT */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 mt-8">
        {isConfigured && !hasCloudSession && (
          <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertCircle size={18} className="text-amber-600 shrink-0" />
              <span>
                <strong>Session cloud non active :</strong> pour que vos ajouts et modifications s&apos;enregistrent définitivement dans Supabase, déconnectez-vous puis reconnectez-vous.
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={async () => {
                await signOut();
                navigate('/login');
              }}
              className="rounded-xl text-xs font-bold shrink-0"
            >
              Se reconnecter maintenant
            </Button>
          </div>
        )}

        {actionSuccessMsg && (
          <div className="mb-6 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-3">
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            <span>{actionSuccessMsg}</span>
          </div>
        )}

        {actionErrorMsg && (
          <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertCircle size={18} className="text-red-600 shrink-0" />
              <span>{actionErrorMsg}</span>
            </div>
            <button onClick={() => setActionErrorMsg(null)} className="text-red-500 hover:text-red-700">
              <X size={16} />
            </button>
          </div>
        )}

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
            <div className="bg-white rounded-3xl p-4 border border-brand-grey shadow-sm sticky top-24 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl text-xs font-bold transition-all ${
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

          {/* Main Content */}
          <main className="flex-grow min-w-0">
            {activeTab === 'overview' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-2">
                      Revenus validés
                    </span>
                    <div className="text-2xl font-black text-brand-green tabular-nums">
                      {totalValidatedRevenue.toLocaleString('fr-FR')} FCFA
                    </div>
                    <button
                      onClick={() => setActiveTab('analytics')}
                      className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-brand-navy hover:text-brand-green"
                    >
                      Voir l&apos;analytique <ArrowRight size={13} />
                    </button>
                  </div>

                  <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-2">
                      Paiements à valider
                    </span>
                    <div className="text-2xl font-black text-brand-navy tabular-nums">
                      {pendingDeclsCount}
                    </div>
                    <button
                      onClick={() => setActiveTab('orders')}
                      className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-brand-green hover:underline"
                    >
                      Vérifier maintenant <ArrowRight size={13} />
                    </button>
                  </div>

                  <div className="bg-white p-6 rounded-3xl border border-brand-grey shadow-sm">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-2">
                      Membres inscrits
                    </span>
                    <div className="text-2xl font-black text-brand-navy tabular-nums">
                      {members.length}
                    </div>
                    <button
                      onClick={() => setActiveTab('members')}
                      className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-brand-green hover:underline"
                    >
                      Gérer les membres <ArrowRight size={13} />
                    </button>
                  </div>

                  <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/50 block mb-2">
                      Assistance ouverte
                    </span>
                    <div className="text-2xl font-black text-brand-navy tabular-nums">
                      {openSupportCount}
                    </div>
                    <button
                      onClick={() => setActiveTab('support')}
                      className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-brand-green hover:underline"
                    >
                      Répondre aux tickets <ArrowRight size={13} />
                    </button>
                  </div>
                </div>

                {/* NETTOYAGE & SUPPRESSION ADMIN */}
                <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-4">
                  <div>
                    <h2 className="text-lg font-black text-brand-navy uppercase tracking-tight">
                      Nettoyage &amp; Suppression Admin
                    </h2>
                    <p className="text-xs text-brand-navy/60 mt-1">
                      Supprimez rapidement les comptes membres inactifs et les paiements déjà vérifiés pour garder votre espace propre.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-5 rounded-2xl bg-brand-grey/40 border border-brand-grey flex items-center justify-between gap-4">
                      <div>
                        <div className="font-extrabold text-brand-navy text-sm">
                          Comptes membres inactifs ({inactiveMembers.length})
                        </div>
                        <p className="text-brand-navy/60 mt-0.5">
                          Comptes suspendus ou inactifs prêts à être supprimés.
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setMemberFilter('inactive');
                          setActiveTab('members');
                        }}
                        className="rounded-xl text-xs shrink-0"
                      >
                        Gérer / Supprimer
                      </Button>
                    </div>

                    <div className="p-5 rounded-2xl bg-brand-grey/40 border border-brand-grey flex items-center justify-between gap-4">
                      <div>
                        <div className="font-extrabold text-brand-navy text-sm">
                          Paiements déjà vérifiés ({verifiedDeclarations.length})
                        </div>
                        <p className="text-brand-navy/60 mt-0.5">
                          Déclarations déjà validées ou refusées à nettoyer.
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setDeclarationFilter('verified');
                          setActiveTab('orders');
                        }}
                        className="rounded-xl text-xs shrink-0"
                      >
                        Gérer / Supprimer
                      </Button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'analytics' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <Suspense fallback={<TabLoadingFallback />}>
                  <AnalyticsView
                    orders={orders}
                    declarations={declarations}
                    members={members}
                    subscriptions={userSubscriptions}
                  />
                </Suspense>
              </motion.div>
            )}

            {activeTab === 'orders' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
                    <div>
                      <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight mb-1">
                        Déclarations de Paiement Mobile Money ({declarations.length})
                      </h2>
                      <p className="text-xs text-brand-navy/60">
                        Validez les déclarations T-Money et Moov Money ou supprimez les paiements déjà vérifiés.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {verifiedDeclarations.length > 0 &&
                        (confirmClearVerifiedPayments ? (
                          <div className="flex items-center gap-2 bg-red-50 border border-red-200 px-3 py-1.5 rounded-xl text-xs">
                            <span className="font-bold text-red-700">
                              Supprimer {verifiedDeclarations.length} paiement(s) ?
                            </span>
                            <button
                              type="button"
                              onClick={handleDeleteAllVerifiedDeclarations}
                              className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700"
                            >
                              Confirmer
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmClearVerifiedPayments(false)}
                              className="px-2.5 py-1 rounded-lg bg-white text-brand-navy font-bold border border-brand-grey"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            onClick={() => setConfirmClearVerifiedPayments(true)}
                            variant="outline"
                            size="sm"
                            className="rounded-xl text-xs text-red-600 border-red-200 hover:bg-red-50"
                          >
                            <Trash2 size={14} className="mr-1.5" />
                            Supprimer les paiements déjà vérifiés ({verifiedDeclarations.length})
                          </Button>
                        ))}
                    </div>
                  </div>

                  {/* Filter tabs */}
                  <div className="flex flex-wrap items-center gap-2 mb-6">
                    {[
                      { id: 'all' as const, label: `Tous (${declarations.length})` },
                      { id: 'pending' as const, label: `À vérifier (${pendingDeclsCount})` },
                      { id: 'verified' as const, label: `Déjà vérifiés (${verifiedDeclarations.length})` },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setDeclarationFilter(f.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                          declarationFilter === f.id
                            ? 'bg-brand-navy text-white'
                            : 'bg-brand-grey text-brand-navy/70 hover:text-brand-navy'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {filteredDeclarations.length === 0 ? (
                    <p className="text-xs text-brand-navy/50 py-8 text-center">
                      Aucune déclaration de paiement dans cette catégorie.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {filteredDeclarations.map((decl) => (
                        <div
                          key={decl.id}
                          className="p-5 rounded-2xl bg-brand-grey/40 border border-brand-grey flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-black text-brand-navy">
                                {decl.orderNumber}
                              </span>
                              <span className="font-bold text-brand-green">{decl.paymentMethod}</span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                  decl.status === 'paid'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : decl.status === 'rejected'
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {decl.status === 'paid'
                                  ? 'Validé'
                                  : decl.status === 'rejected'
                                  ? 'Refusé'
                                  : 'À vérifier'}
                              </span>
                            </div>
                            <div className="text-brand-navy/80">
                              Expéditeur : <strong className="font-mono">{decl.senderPhone}</strong> · Montant :{' '}
                              <strong className="tabular-nums">
                                {decl.amountSent.toLocaleString('fr-FR')} FCFA
                              </strong>
                              {decl.transactionRef && ` · Réf: ${decl.transactionRef}`}
                            </div>
                            <div className="text-brand-navy/50">
                              {decl.userEmail || 'Membre'} · {decl.paymentDate}
                            </div>
                          </div>

                          {decl.status === 'payment_declared' ? (
                            <div className="flex items-center gap-2 shrink-0">
                              <Button
                                onClick={() => handleValidateDeclaration(decl)}
                                variant="secondary"
                                size="sm"
                                className="rounded-xl text-xs"
                              >
                                <CheckCircle2 size={14} className="mr-1.5" />
                                Valider &amp; Livrer
                              </Button>
                              <Button
                                onClick={() => handleRejectDeclaration(decl)}
                                variant="outline"
                                size="sm"
                                className="rounded-xl text-xs text-red-600 border-red-200 hover:bg-red-50"
                              >
                                Refuser
                              </Button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 shrink-0">
                              <Button
                                onClick={() => handleDeleteVerifiedDeclaration(decl)}
                                variant="outline"
                                size="sm"
                                className="rounded-xl text-xs text-red-600 border-red-200 hover:bg-red-50"
                              >
                                <Trash2 size={14} className="mr-1.5" />
                                Supprimer
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Gestion complète et suppression des commandes membres */}
                <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="text-lg font-black text-brand-navy uppercase tracking-tight">
                        Toutes les commandes membres ({orders.length})
                      </h3>
                      <p className="text-xs text-brand-navy/60 mt-1">
                        Consultez l&apos;ensemble des commandes passées et supprimez les commandes obsolètes ou annulées.
                      </p>
                    </div>
                    <div className="relative w-full sm:w-72">
                      <Search
                        size={15}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/40"
                      />
                      <input
                        type="text"
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        placeholder="Rechercher n° commande, produit..."
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-brand-grey/60 border border-brand-grey text-xs text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
                      />
                    </div>
                  </div>

                  {(() => {
                    const q = orderSearch.trim().toLowerCase();
                    const filteredOrders = orders.filter((ord) => {
                      if (!q) return true;
                      const titles = ord.items.map((i) => i.title).join(' ').toLowerCase();
                      return (
                        ord.orderNumber.toLowerCase().includes(q) ||
                        titles.includes(q) ||
                        (ord.userName || '').toLowerCase().includes(q) ||
                        (ord.paymentMethod || '').toLowerCase().includes(q)
                      );
                    });

                    if (filteredOrders.length === 0) {
                      return (
                        <p className="text-xs text-brand-navy/50 py-8 text-center">
                          Aucune commande enregistrée pour le moment.
                        </p>
                      );
                    }

                    return (
                      <div className="space-y-3">
                        {filteredOrders.map((ord) => (
                          <div
                            key={ord.id}
                            className="p-4 sm:p-5 rounded-2xl bg-brand-grey/40 border border-brand-grey flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono font-black text-brand-navy">
                                  {ord.orderNumber}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase ${
                                    ord.paymentStatus === 'paid'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : ord.paymentStatus === 'rejected'
                                      ? 'bg-red-100 text-red-800'
                                      : ord.paymentStatus === 'payment_declared'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {ord.paymentStatus === 'paid'
                                    ? 'Payé'
                                    : ord.paymentStatus === 'rejected'
                                    ? 'Refusé'
                                    : ord.paymentStatus === 'payment_declared'
                                    ? 'Déclaré'
                                    : 'En attente'}
                                </span>
                                {ord.paymentMethod && (
                                  <span className="font-semibold text-brand-navy/70">
                                    {ord.paymentMethod}
                                  </span>
                                )}
                              </div>
                              <p className="font-bold text-brand-navy truncate">
                                {ord.items.map((i) => i.title).join(', ')}
                              </p>
                              <p className="text-brand-navy/60">
                                {ord.userName || 'Membre SANDRINO'} ·{' '}
                                {new Date(ord.createdAt).toLocaleString('fr-FR')} ·{' '}
                                <strong className="tabular-nums text-brand-navy">
                                  {ord.totalAmount.toLocaleString('fr-FR')} FCFA
                                </strong>
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {(ord.paymentStatus === 'pending_payment' || ord.paymentStatus === 'payment_declared') && (() => {
                                const rawPhone = String(ord.paymentDetails?.senderPhone || '').replace(/\D/g, '');
                                const waMsg = encodeURIComponent(
                                  `Bonjour ${ord.userName || 'client'}, concernant votre commande SANDRINO ${ord.orderNumber} (${ord.totalAmount.toLocaleString('fr-FR')} FCFA), nous restons à votre disposition pour finaliser la validation de votre paiement.`
                                );
                                const waHref = rawPhone
                                  ? `https://wa.me/${rawPhone}?text=${waMsg}`
                                  : `https://wa.me/?text=${waMsg}`;
                                return (
                                  <a
                                    href={waHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap transition-colors"
                                  >
                                    <MessageCircle size={14} />
                                    Relancer WhatsApp
                                  </a>
                                );
                              })()}
                              {confirmDeleteOrderId === ord.id ? (
                                <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 px-2.5 py-1 rounded-xl">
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
                                  Supprimer la commande
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </motion.div>
            )}

            {activeTab === 'products' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                    <div>
                      <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                        Produits numériques ({products.length})
                      </h2>
                      <p className="text-xs text-brand-navy/60 mt-1">
                        Gérez les couvertures, fichiers numériques téléchargeables et fiches de la boutique.
                      </p>
                    </div>
                    <Button
                      onClick={openCreateProductModal}
                      variant="secondary"
                      size="sm"
                      className="rounded-xl text-xs font-bold shrink-0"
                    >
                      <Plus size={15} className="mr-1.5" />
                      Ajouter un produit numérique
                    </Button>
                  </div>

                  <div className="space-y-3">
                    {products.map((prod) => (
                      <div
                        key={prod.id}
                        className="p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                            <img
                            src={resolveMediaUrl(prod.image)}
                            alt={prod.name}
                            referrerPolicy="no-referrer"
                            className="w-16 h-auto max-h-20 rounded-xl object-contain bg-white shrink-0 border border-brand-grey"
                          />
                          <div className="min-w-0">
                            <div className="font-extrabold text-brand-navy text-sm break-words">
                              {prod.name}
                            </div>
                            <div className="text-brand-navy/60 mt-0.5">
                              {prod.category} · {prod.format} ·{' '}
                              {prod.originalPrice && prod.originalPrice > prod.price && (
                                <span className="line-through text-brand-navy/45 tabular-nums mr-1.5">
                                  {prod.originalPrice.toLocaleString('fr-FR')} FCFA
                                </span>
                              )}
                              <strong className="tabular-nums text-brand-green">
                                {prod.price.toLocaleString('fr-FR')} FCFA
                              </strong>
                            </div>
                            {prod.fileName && (
                              <div className="text-[11px] text-emerald-700 font-medium mt-0.5 flex items-center gap-1">
                                <FileText size={12} />
                                Fichier attaché : {prod.fileName}
                              </div>
                            )}
                            {(prod.explanationVideoUrl ||
                              prod.externalPaymentUrl ||
                              (prod.previewPages && prod.previewPages.some((p) => Boolean(p?.imageUrl)))) && (
                              <div className="text-[11px] text-brand-navy/60 font-medium mt-0.5 flex flex-wrap items-center gap-2">
                                {prod.externalPaymentUrl && (
                                  <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                    <Globe size={12} />
                                    Paiement hors Togo configuré
                                  </span>
                                )}
                                {prod.explanationVideoUrl && (
                                  <span className="inline-flex items-center gap-1 text-brand-green">
                                    <PlayCircle size={12} />
                                    Vidéo explicative configurée
                                  </span>
                                )}
                                {prod.previewPages &&
                                  prod.previewPages.filter((p) => Boolean(p?.imageUrl)).length > 0 && (
                                    <span className="inline-flex items-center gap-1 text-brand-navy/75">
                                      <BookOpen size={12} />
                                      Aperçu{' '}
                                      {prod.previewPages.filter((p) => Boolean(p?.imageUrl)).length}/3
                                      image(s)
                                    </span>
                                  )}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            onClick={() => openEditProductModal(prod)}
                            variant="outline"
                            size="sm"
                            className="rounded-xl text-xs"
                          >
                            <Edit3 size={14} className="mr-1" />
                            Modifier
                          </Button>
                          <button
                            onClick={() => handleDeleteProduct(prod.id)}
                            className="p-2 text-red-500 hover:bg-red-50 rounded-xl"
                            title="Supprimer"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'services' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm">
                  <div className="flex items-center justify-between gap-4 mb-5">
                    <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                      {serviceForm.id && services.some((s) => s.id === serviceForm.id)
                        ? 'Modifier le service sur mesure'
                        : 'Ajouter un service sur mesure'}
                    </h2>
                    {serviceForm.id && services.some((s) => s.id === serviceForm.id) && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={resetServiceForm}
                        className="rounded-xl text-xs"
                      >
                        Annuler la modification
                      </Button>
                    )}
                  </div>

                  <form onSubmit={handleSaveService} className="space-y-5 text-xs">
                    {/* Couverture du service */}
                    <div className="p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-3">
                      <div className="flex items-center gap-2 font-black uppercase tracking-wider text-brand-navy">
                        <ImageIcon size={15} className="text-brand-green" />
                        Couverture du service
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                        <img
                          src={resolveMediaUrl(serviceForm.image)}
                          alt="Aperçu couverture du service"
                          referrerPolicy="no-referrer"
                          className="w-32 h-auto max-h-36 rounded-xl object-contain bg-white border border-brand-grey shrink-0"
                        />
                        <div className="space-y-2 flex-grow">
                          <label className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-brand-navy text-white font-bold cursor-pointer hover:bg-brand-navy/90 transition-colors w-full sm:w-auto">
                            {uploadingServiceCover ? (
                              <Loader2 size={15} className="animate-spin" />
                            ) : (
                              <Upload size={15} />
                            )}
                            <span>Ajouter / Changer la couverture du service</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={handleServiceCoverChange}
                            />
                          </label>
                          <p className="text-[11px] text-brand-navy/55">
                            Formats acceptés : PNG, JPG, WEBP (max 10 Mo). La taille et les proportions exactes de votre couverture sont respectées sans recadrage.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="font-bold text-brand-navy/70 block mb-1">Nom du service *</label>
                        <input
                          required
                          type="text"
                          value={serviceForm.title}
                          onChange={(e) => setServiceForm({ ...serviceForm, title: e.target.value })}
                          placeholder="Ex: Création de Site Web Vitrine"
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey font-medium text-brand-navy"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-brand-navy/70 block mb-1">Catégorie</label>
                        <input
                          type="text"
                          value={serviceForm.category}
                          onChange={(e) => setServiceForm({ ...serviceForm, category: e.target.value })}
                          placeholder="Développement Web"
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey font-medium text-brand-navy"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-brand-navy/70 block mb-1">Tarif (FCFA) *</label>
                        <input
                          required
                          type="number"
                          min={0}
                          value={serviceForm.price}
                          onChange={(e) => setServiceForm({ ...serviceForm, price: Number(e.target.value) })}
                          placeholder="Tarif (FCFA)"
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey font-medium text-brand-navy font-mono"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-brand-navy/70 block mb-1">
                          Prix barré (FCFA, facultatif)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={serviceForm.originalPrice}
                          onChange={(e) =>
                            setServiceForm({ ...serviceForm, originalPrice: e.target.value })
                          }
                          placeholder="Ex: 75000"
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey font-medium text-brand-navy font-mono"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="font-bold text-brand-navy/70 block mb-1">Délai / Durée</label>
                        <input
                          type="text"
                          value={serviceForm.duration}
                          onChange={(e) => setServiceForm({ ...serviceForm, duration: e.target.value })}
                          placeholder="Ex: 7 à 14 jours"
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey font-medium text-brand-navy"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="font-bold text-brand-navy/70 block mb-1">Description courte</label>
                        <textarea
                          rows={2}
                          value={serviceForm.shortDescription}
                          onChange={(e) =>
                            setServiceForm({ ...serviceForm, shortDescription: e.target.value })
                          }
                          placeholder="Résumé du service (vos sauts de ligne sont conservés)..."
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey font-medium text-brand-navy"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="font-bold text-brand-navy/70 block mb-1">Description complète</label>
                        <textarea
                          rows={4}
                          value={serviceForm.fullDescription}
                          onChange={(e) =>
                            setServiceForm({ ...serviceForm, fullDescription: e.target.value })
                          }
                          placeholder="Présentation détaillée de la prestation (vos retours à la ligne sont conservés tels quels)..."
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey font-medium text-brand-navy"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="font-bold text-brand-navy/70 block mb-1">
                          Lien du groupe WhatsApp (suivi d&apos;accompagnement du membre)
                        </label>
                        <input
                          type="url"
                          value={serviceForm.whatsappGroupLink}
                          onChange={(e) =>
                            setServiceForm({ ...serviceForm, whatsappGroupLink: e.target.value })
                          }
                          placeholder="https://chat.whatsapp.com/..."
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey font-medium text-brand-navy"
                        />
                        <p className="text-[11px] text-brand-navy/55 mt-1">
                          Collez ici le lien d&apos;invitation vers votre groupe WhatsApp. Il sera communiqué au membre ayant commandé ce service pour suivre son accompagnement.
                        </p>
                      </div>
                      <div className="sm:col-span-2 p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                        <label className="font-black uppercase tracking-wider text-brand-navy flex items-center gap-2">
                          <Globe size={15} className="text-brand-green" />
                          Lien de paiement international — Clients hors du Togo (facultatif)
                        </label>
                        <input
                          type="url"
                          value={serviceForm.externalPaymentUrl}
                          onChange={(e) =>
                            setServiceForm({ ...serviceForm, externalPaymentUrl: e.target.value })
                          }
                          placeholder="https://pay.exemple.com/mon-service"
                          className="w-full px-4 py-3 rounded-2xl bg-white border border-brand-grey font-medium text-brand-navy focus:border-brand-green focus:outline-none"
                        />
                        <p className="text-[11px] text-brand-navy/65">
                          Collez votre lien de paiement international (FedaPay, Paystack, Stripe, PayPal, Chariow, Moneroo...) pour les clients situés hors du Togo. Il s&apos;affichera automatiquement sur la fiche service et au paiement.
                        </p>
                      </div>
                      <div className="sm:col-span-2 p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-2.5">
                        <label className="inline-flex items-center gap-2 font-black uppercase tracking-wider text-brand-navy cursor-pointer">
                          <input
                            type="checkbox"
                            checked={serviceForm.certificateEnabled}
                            onChange={(e) =>
                              setServiceForm({ ...serviceForm, certificateEnabled: e.target.checked })
                            }
                            className="rounded"
                          />
                          <Award size={15} className="text-brand-green" />
                          Délivrer une attestation PDF après paiement validé
                        </label>
                        {serviceForm.certificateEnabled && (
                          <input
                            type="text"
                            value={serviceForm.certificateTitle}
                            onChange={(e) =>
                              setServiceForm({ ...serviceForm, certificateTitle: e.target.value })
                            }
                            placeholder="Intitulé sur l'attestation (par défaut : titre du service)"
                            className="w-full px-4 py-2.5 rounded-xl bg-white border border-brand-grey font-medium text-brand-navy focus:border-brand-green focus:outline-none"
                          />
                        )}
                      </div>
                    </div>

                    <div>
                      <Button
                        type="submit"
                        disabled={savingService}
                        variant="secondary"
                        size="sm"
                        className="rounded-xl text-xs font-bold"
                      >
                        {savingService ? (
                          <Loader2 size={14} className="animate-spin mr-1.5" />
                        ) : (
                          <Plus size={14} className="mr-1.5" />
                        )}
                        {serviceForm.id && services.some((s) => s.id === serviceForm.id)
                          ? 'Enregistrer les modifications'
                          : 'Ajouter le service'}
                      </Button>
                    </div>
                  </form>
                </div>

                <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-3">
                  <h3 className="text-base font-black text-brand-navy uppercase mb-4">
                    Services disponibles ({services.length})
                  </h3>
                  {services.map((serv) => (
                    <div
                      key={serv.id}
                      className="p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <img
                          src={resolveMediaUrl(serv.image)}
                          alt={serv.title}
                          referrerPolicy="no-referrer"
                          className="w-20 h-auto max-h-20 rounded-xl object-contain bg-white shrink-0 border border-brand-grey"
                        />
                        <div className="min-w-0">
                          <div className="font-extrabold text-brand-navy text-sm break-words">{serv.title}</div>
                          <div className="text-brand-navy/60 mt-0.5">
                            {serv.category} · {serv.duration} ·{' '}
                            {serv.originalPrice && serv.originalPrice > serv.price && (
                              <span className="line-through text-brand-navy/45 tabular-nums mr-1.5">
                                {serv.originalPrice.toLocaleString('fr-FR')} FCFA
                              </span>
                            )}
                            <strong className="tabular-nums text-brand-green">
                              {serv.price.toLocaleString('fr-FR')} FCFA
                            </strong>
                            {serv.whatsappGroupLink ? ' · Groupe WhatsApp configuré' : ''}
                            {serv.externalPaymentUrl ? ' · Paiement hors Togo configuré' : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          onClick={() => handleEditService(serv)}
                          variant="outline"
                          size="sm"
                          className="rounded-xl text-xs"
                        >
                          <Edit3 size={14} className="mr-1" />
                          Modifier / Couverture
                        </Button>
                        <button
                          onClick={() => handleDeleteService(serv.id)}
                          className="p-2 text-red-500 hover:bg-red-50 rounded-xl"
                          title="Supprimer"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {activeTab === 'docsCatalog' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <Suspense fallback={<TabLoadingFallback />}>
                  <AdminDocsCatalogTab
                    adminEmail={user?.email || 'petitsandrino1@gmail.com'}
                    adminUser={{
                      id: user?.id || 'owner-admin-id',
                      email: user?.email || 'petitsandrino1@gmail.com',
                    }}
                    members={members}
                    orders={orders}
                    declarations={declarations}
                    onReloadAdminData={() => loadAdminData(true)}
                    onNotifySuccess={(msg) => setActionSuccessMsg(msg)}
                    onNotifyError={(msg) => setActionErrorMsg(msg)}
                  />
                </Suspense>
              </motion.div>
            )}

            {activeTab === 'docsPayments' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <Suspense fallback={<TabLoadingFallback />}>
                  <AdminDocsPaymentsTab
                    adminEmail={user?.email || 'petitsandrino1@gmail.com'}
                    onNotifySuccess={(msg) => setActionSuccessMsg(msg)}
                    onNotifyError={(msg) => setActionErrorMsg(msg)}
                    onDataChanged={() => loadAdminData(true)}
                    onOpenPaymentSettings={() => setActiveTab('paymentSettings')}
                    onOpenSubscriptions={() => setActiveTab('subscriptions')}
                  />
                </Suspense>
              </motion.div>
            )}

            {activeTab === 'subscriptions' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <Suspense fallback={<TabLoadingFallback />}>
                  <AdminDocsSubscriptionsTab
                    adminUser={{
                      id: user?.id || 'owner-admin-id',
                      email: user?.email || 'petitsandrino1@gmail.com',
                    }}
                    members={members}
                    onNotifySuccess={(msg) => {
                      setActionSuccessMsg(msg);
                      void loadAdminData(true);
                    }}
                    onNotifyError={(msg) => setActionErrorMsg(msg)}
                  />
                </Suspense>
              </motion.div>
            )}

            {activeTab === 'members' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
                    <div>
                      <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight">
                        Gestion des Membres ({members.length})
                      </h2>
                      <p className="text-xs text-brand-navy/60 mt-1">
                        Gérez les utilisateurs, activez, suspendez ou supprimez des comptes membres.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      {inactiveMembers.length > 0 &&
                        (confirmClearInactiveMembers ? (
                          <div className="flex items-center gap-2 bg-red-50 border border-red-200 px-3 py-1.5 rounded-xl text-xs">
                            <span className="font-bold text-red-700">
                              Supprimer {inactiveMembers.length} compte(s) inactif(s) ?
                            </span>
                            <button
                              type="button"
                              onClick={handleDeleteAllInactiveMembers}
                              className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700"
                            >
                              Confirmer
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmClearInactiveMembers(false)}
                              className="px-2.5 py-1 rounded-lg bg-white text-brand-navy font-bold border border-brand-grey"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            onClick={() => setConfirmClearInactiveMembers(true)}
                            variant="outline"
                            size="sm"
                            className="rounded-xl text-xs text-red-600 border-red-200 hover:bg-red-50 shrink-0"
                          >
                            <Trash2 size={14} className="mr-1.5" />
                            Supprimer les comptes inactifs ({inactiveMembers.length})
                          </Button>
                        ))}

                      <div className="relative w-full sm:w-72">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/30" size={16} />
                        <input
                          type="text"
                          value={memberSearch}
                          onChange={(e) => setMemberSearch(e.target.value)}
                          placeholder="Nom, e-mail, téléphone ou ID..."
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-brand-grey border border-brand-grey text-xs font-medium text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Filter pills */}
                  <div className="flex flex-wrap items-center gap-2 mb-6">
                    {[
                      { id: 'all' as const, label: `Tous (${members.length})` },
                      {
                        id: 'active' as const,
                        label: `Actifs (${members.filter((m) => m.status === 'active').length})`,
                      },
                      { id: 'inactive' as const, label: `Inactifs (${inactiveMembers.length})` },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setMemberFilter(f.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                          memberFilter === f.id
                            ? 'bg-brand-navy text-white'
                            : 'bg-brand-grey text-brand-navy/70 hover:text-brand-navy'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {filteredMembers.length === 0 ? (
                    <p className="text-xs text-brand-navy/50 py-8 text-center">
                      Aucun compte membre dans cette catégorie.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {filteredMembers.map((member) => (
                        <div
                          key={member.id}
                          className="p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-extrabold text-brand-navy text-sm">{member.full_name}</span>
                              <span className="text-[11px] font-semibold text-brand-navy/70">
                                {member.role === 'admin' ? 'Admin' : 'Membre'}
                              </span>
                              <span aria-hidden="true" className="text-brand-navy/30">·</span>
                              <span
                                className={`text-[11px] font-bold ${
                                  member.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {member.status === 'active' ? 'Actif' : 'Inactif'}
                              </span>
                            </div>
                            <p className="text-brand-navy/70">
                              {member.email.toLowerCase() === 'petitsandrino1@gmail.com'
                                ? 'Compte Administrateur protégé'
                                : member.email}
                              {member.phone ? ` · ${member.phone}` : ''}
                            </p>
                            <p className="text-[11px] font-mono tabular-nums text-brand-navy/55">
                              ID : {member.id} · Inscrit le {new Date(member.created_at).toLocaleDateString('fr-FR')}
                              {member.last_access_at
                                ? ` · Dernier accès : ${new Date(member.last_access_at).toLocaleString('fr-FR')}`
                                : ''}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Button
                              type="button"
                              onClick={() => setSelectedMemberDetailId(member.id)}
                              variant="outline"
                              size="sm"
                              className="rounded-xl text-xs whitespace-nowrap shrink-0"
                            >
                              <Eye size={14} className="mr-1.5 text-brand-green" />
                              Suivi 360°
                            </Button>

                            {member.email.toLowerCase() !== 'petitsandrino1@gmail.com' && (
                              <>
                                <Button
                                  onClick={() => handleToggleMemberStatus(member)}
                                  variant="outline"
                                  size="sm"
                                  className="rounded-xl text-xs whitespace-nowrap shrink-0"
                                >
                                  <Ban size={14} className="mr-1.5" />
                                  {member.status === 'active' ? 'Désactiver' : 'Réactiver'}
                                </Button>
                                {confirmDeleteMemberId === member.id ? (
                                  <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 px-2.5 py-1 rounded-xl">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteMember(member)}
                                      className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700"
                                    >
                                      Confirmer
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteMemberId(null)}
                                      className="px-2 py-1 rounded-lg bg-white text-brand-navy font-bold border border-brand-grey"
                                    >
                                      Annuler
                                    </button>
                                  </div>
                                ) : (
                                  <Button
                                    type="button"
                                    onClick={() => setConfirmDeleteMemberId(member.id)}
                                    variant="outline"
                                    size="sm"
                                    className="rounded-xl text-xs text-red-600 border-red-200 hover:bg-red-50 whitespace-nowrap shrink-0"
                                  >
                                    <Trash2 size={14} className="mr-1.5" />
                                    Supprimer
                                  </Button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {activeTab === 'affiliation' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <Suspense fallback={<TabLoadingFallback />}>
                  <AdminAffiliationTab
                    adminEmail={user?.email || 'petitsandrino1@gmail.com'}
                    adminId={user?.id}
                  />
                </Suspense>
              </motion.div>
            )}

            {activeTab === 'referrals' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <Suspense fallback={<TabLoadingFallback />}>
                  <AdminReferralLoyaltyTab adminEmail={user?.email || 'petitsandrino1@gmail.com'} />
                </Suspense>
              </motion.div>
            )}

            {activeTab === 'support' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <Suspense fallback={<TabLoadingFallback />}>
                  <AdminSupportView />
                </Suspense>
              </motion.div>
            )}

            {activeTab === 'systemControl' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <Suspense fallback={<TabLoadingFallback />}>
                  <AdminSystemControlTab adminEmail={user?.email || 'petitsandrino1@gmail.com'} />
                </Suspense>
              </motion.div>
            )}

            {activeTab === 'paymentSettings' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                <form onSubmit={handleSavePaymentSettings} className="space-y-6 text-xs">
                  {/* SECTION 1 : MIXX BY YAS TOGO */}
                  <div className="bg-white p-6 sm:p-8 rounded-3xl border border-amber-200 shadow-sm space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-brand-grey">
                      <div>
                        <span className="inline-block px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-black uppercase tracking-wider text-[10px] mb-1.5">
                          Opérateur 1 · Togo
                        </span>
                        <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                          Mixx by Yas Togo
                        </h2>
                      </div>
                      <label className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-brand-grey cursor-pointer font-bold text-brand-navy shrink-0">
                        <input
                          type="checkbox"
                          checked={paymentSettings.tmoneyEnabled}
                          onChange={(e) =>
                            setPaymentSettings({ ...paymentSettings, tmoneyEnabled: e.target.checked })
                          }
                          className="h-4 w-4 rounded text-brand-green focus:ring-brand-green"
                        />
                        <span>Activer Mixx by Yas Togo</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="font-bold text-brand-navy/70 block mb-1.5">Numéro Mixx by Yas Togo</label>
                        <input
                          type="text"
                          value={paymentSettings.tmoneyNumber}
                          onChange={(e) =>
                            setPaymentSettings({ ...paymentSettings, tmoneyNumber: e.target.value })
                          }
                          placeholder="Ex: +22892395727"
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey font-mono text-brand-navy"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-brand-navy/70 block mb-1.5">Nom du bénéficiaire Mixx by Yas Togo</label>
                        <input
                          type="text"
                          value={paymentSettings.tmoneyName}
                          onChange={(e) =>
                            setPaymentSettings({ ...paymentSettings, tmoneyName: e.target.value })
                          }
                          placeholder="Ex: Pétit SANDRINO"
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="font-bold text-brand-navy/70 block mb-1.5">
                        Instructions spécifiques pour les paiements Mixx by Yas Togo
                      </label>
                      <textarea
                        rows={3}
                        value={paymentSettings.tmoneyInstructions}
                        onChange={(e) =>
                          setPaymentSettings({ ...paymentSettings, tmoneyInstructions: e.target.value })
                        }
                        placeholder="Ex: Composez *145*1*montant*92395727# puis indiquez la référence reçue par SMS."
                        className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy leading-relaxed"
                      />
                    </div>
                  </div>

                  {/* SECTION 2 : FLOOZ TOGO */}
                  <div className="bg-white p-6 sm:p-8 rounded-3xl border border-blue-200 shadow-sm space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-brand-grey">
                      <div>
                        <span className="inline-block px-2.5 py-1 rounded-lg bg-blue-100 text-blue-900 font-black uppercase tracking-wider text-[10px] mb-1.5">
                          Opérateur 2 · Moov Africa Togo
                        </span>
                        <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                          Flooz Togo
                        </h2>
                      </div>
                      <label className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-brand-grey cursor-pointer font-bold text-brand-navy shrink-0">
                        <input
                          type="checkbox"
                          checked={paymentSettings.moovEnabled}
                          onChange={(e) =>
                            setPaymentSettings({ ...paymentSettings, moovEnabled: e.target.checked })
                          }
                          className="h-4 w-4 rounded text-brand-green focus:ring-brand-green"
                        />
                        <span>Activer Flooz Togo</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="font-bold text-brand-navy/70 block mb-1.5">Numéro Flooz Togo</label>
                        <input
                          type="text"
                          value={paymentSettings.moovNumber}
                          onChange={(e) =>
                            setPaymentSettings({ ...paymentSettings, moovNumber: e.target.value })
                          }
                          placeholder="Ex: +22892395727"
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey font-mono text-brand-navy"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-brand-navy/70 block mb-1.5">Nom du bénéficiaire Flooz Togo</label>
                        <input
                          type="text"
                          value={paymentSettings.moovName}
                          onChange={(e) =>
                            setPaymentSettings({ ...paymentSettings, moovName: e.target.value })
                          }
                          placeholder="Ex: Pétit SANDRINO"
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="font-bold text-brand-navy/70 block mb-1.5">
                        Instructions spécifiques pour les paiements Flooz Togo
                      </label>
                      <textarea
                        rows={3}
                        value={paymentSettings.moovInstructions}
                        onChange={(e) =>
                          setPaymentSettings({ ...paymentSettings, moovInstructions: e.target.value })
                        }
                        placeholder="Ex: Composez *155*1*1*92395727*montant# puis indiquez la référence de transaction."
                        className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy leading-relaxed"
                      />
                    </div>
                  </div>

                  {/* SECTION 3 : COMMUNICATION & ALERTES */}
                  <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
                    <div className="flex items-center gap-2.5 pb-4 border-b border-brand-grey">
                      <Phone size={18} className="text-brand-green" />
                      <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                        Alertes Paiement &amp; Support Client
                      </h2>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="font-bold text-brand-navy/70 block mb-1.5">Numéro WhatsApp officiel</label>
                        <input
                          type="text"
                          value={paymentSettings.whatsappNumber}
                          onChange={(e) =>
                            setPaymentSettings({ ...paymentSettings, whatsappNumber: e.target.value })
                          }
                          placeholder="+22892395727"
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey font-mono text-brand-navy"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-brand-navy/70 block mb-1.5">Numéro SMS d&apos;alerte rapide</label>
                        <input
                          type="text"
                          value={paymentSettings.smsAlertNumber}
                          onChange={(e) =>
                            setPaymentSettings({ ...paymentSettings, smsAlertNumber: e.target.value })
                          }
                          placeholder="+22873278696"
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey font-mono text-brand-navy"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-brand-navy/70 block mb-1.5">E-mail de support</label>
                        <input
                          type="email"
                          value={paymentSettings.supportEmail}
                          onChange={(e) =>
                            setPaymentSettings({ ...paymentSettings, supportEmail: e.target.value })
                          }
                          placeholder="contact@sandrino.tg"
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy"
                        />
                      </div>
                    </div>

                    <div className="pt-2">
                      <Button type="submit" variant="secondary" size="md" className="rounded-xl text-xs font-bold">
                        Enregistrer tous les paramètres de paiement
                      </Button>
                    </div>
                  </div>
                </form>
              </motion.div>
            )}

            {activeTab === 'growth' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <Suspense fallback={<TabLoadingFallback />}>
                  <AdminGrowthTab
                    adminEmail={user?.email || 'petitsandrino1@gmail.com'}
                    products={products}
                    services={services}
                    onNotifySuccess={(msg) => setActionSuccessMsg(msg)}
                    onNotifyError={(msg) => setActionErrorMsg(msg)}
                  />
                </Suspense>
              </motion.div>
            )}

            {activeTab === 'retention' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <Suspense fallback={<TabLoadingFallback />}>
                  <AdminRetentionTab
                    adminEmail={user?.email || 'petitsandrino1@gmail.com'}
                    onBack={() => setActiveTab('overview')}
                  />
                </Suspense>
              </motion.div>
            )}

            {activeTab === 'platformModules' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <Suspense fallback={<TabLoadingFallback />}>
                  <AdminPlatformModulesTab
                    adminEmail={user?.email || 'petitsandrino1@gmail.com'}
                    products={products}
                    services={services}
                    members={members}
                    onBack={() => setActiveTab('overview')}
                  />
                </Suspense>
              </motion.div>
            )}

            {activeTab === 'notifications' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <Suspense fallback={<TabLoadingFallback />}>
                  <AdminNotificationsTab
                    adminEmail={user?.email || 'petitsandrino1@gmail.com'}
                    onUnreadCountChange={setAdminUnreadNotificationsCount}
                  />
                </Suspense>
              </motion.div>
            )}

            {activeTab === 'logs' && (() => {
              const cutoff = auditNowMs - 24 * 60 * 60 * 1000;
              const visibleLogs = auditLogs.filter((log) => {
                const ts = Date.parse(log.created_at);
                return Number.isFinite(ts) && ts >= cutoff;
              });
              return (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm">
                  <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight mb-2">
                    Journal d’Audit
                  </h2>
                  <p className="text-xs text-brand-navy/60 mb-6">
                    Historique des validations et actions d&apos;administration des dernières 24 heures (effacé automatiquement après 24 h).
                  </p>

                  {visibleLogs.length > 0 ? (
                    <div className="space-y-3">
                      {visibleLogs.map((log) => (
                        <div
                          key={log.id}
                          className="p-4 rounded-2xl bg-brand-grey/30 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1">
                            <span className="font-bold text-brand-navy block">{log.action}</span>
                            <span className="text-[11px] text-brand-navy/60">
                              Par <strong>{log.admin_email}</strong> · Cible : {log.target_id}
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-brand-navy/40 shrink-0">
                            {new Date(log.created_at).toLocaleString('fr-FR')}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-14 px-4 bg-slate-50/50 rounded-2xl border border-dashed border-brand-grey">
                      <History size={30} className="text-brand-navy/30 mx-auto mb-3" />
                      <p className="text-xs text-brand-navy/55">Aucune action enregistrée au cours des dernières 24 heures.</p>
                    </div>
                  )}
                </div>
              </motion.div>
              );
            })()}
          </main>
        </div>
      </div>

      {/* MODAL : AJOUTER / MODIFIER UN PRODUIT NUMÉRIQUE */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 bg-brand-navy/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-[2rem] max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-brand-grey space-y-6">
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                {products.some((p) => p.id === productForm.id)
                  ? 'Modifier le produit numérique'
                  : 'Ajouter un produit numérique'}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="p-2 rounded-xl text-brand-navy/50 hover:bg-brand-grey"
              >
                <X size={20} />
              </button>
            </div>

            {productModalError && (
              <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2.5">
                <AlertCircle size={16} className="shrink-0" />
                <span>{productModalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProductModal} className="space-y-5 text-xs">
              {/* Couverture & Galerie d'images du produit */}
              <div className="p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-black uppercase tracking-wider text-brand-navy">
                    <ImageIcon size={15} className="text-brand-green" />
                    Couverture &amp; Images du produit
                  </div>
                  <span className="text-[11px] font-bold text-brand-navy/60">
                    {1 + productForm.additionalImages.length} image(s)
                  </span>
                </div>

                <div className="flex items-center gap-4">
                  <img
                    src={resolveMediaUrl(productForm.image)}
                    alt="Aperçu couverture"
                    referrerPolicy="no-referrer"
                    className="w-24 h-auto max-h-32 rounded-xl object-contain bg-white border border-brand-grey shrink-0"
                  />
                  <div className="space-y-2 flex-grow">
                    <label className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-brand-navy text-white font-bold cursor-pointer hover:bg-brand-navy/90 transition-colors w-full text-center">
                      {uploadingCover ? (
                        <Loader2 size={15} className="animate-spin shrink-0" />
                      ) : (
                        <Upload size={15} className="shrink-0" />
                      )}
                      <span>
                        {uploadingCover && uploadStatusText
                          ? uploadStatusText
                          : 'Ajouter couverture / plusieurs images'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="sr-only"
                        onChange={handleCoverFileChange}
                      />
                    </label>
                    <p className="text-[11px] text-brand-navy/55">
                      PNG, JPG, WEBP (max 10 Mo par image). La taille et les proportions exactes de votre couverture sont respectées sans recadrage.
                    </p>
                  </div>
                </div>

                {(productForm.image !== 'shop_banner' || productForm.additionalImages.length > 0) && (
                  <div className="pt-2 border-t border-brand-grey/80 space-y-2">
                    <p className="text-[11px] font-bold text-brand-navy/70">
                      Images enregistrées (cliquez « Principale » pour changer la couverture) :
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {productForm.image && productForm.image !== 'shop_banner' && (
                        <div className="relative rounded-xl overflow-hidden border-2 border-brand-green bg-white p-1.5 space-y-1.5">
                          <img
                            src={resolveMediaUrl(productForm.image)}
                            alt="Couverture principale"
                            referrerPolicy="no-referrer"
                            className="w-full h-24 object-contain bg-white rounded-lg"
                          />
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-black uppercase text-brand-green">
                              Principale
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveProductImage(productForm.image, true)}
                              className="p-1 rounded-lg text-red-500 hover:bg-red-50"
                              title="Retirer cette image"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      )}

                      {productForm.additionalImages.map((imgUrl, idx) => (
                        <div
                          key={`${imgUrl}-${idx}`}
                          className="relative rounded-xl overflow-hidden border border-brand-grey bg-white p-1.5 space-y-1.5"
                        >
                          <img
                            src={resolveMediaUrl(imgUrl)}
                            alt={`Image ${idx + 2}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-24 object-contain bg-white rounded-lg"
                          />
                          <div className="flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => handleSetMainCover(imgUrl)}
                              className="text-[10px] font-bold text-brand-navy hover:text-brand-green underline"
                            >
                              Principale
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveProductImage(imgUrl, false)}
                              className="p-1 rounded-lg text-red-500 hover:bg-red-50"
                              title="Retirer cette image"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Fichiers numériques téléchargeables (multi-fichiers) */}
              <div className="p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-black uppercase tracking-wider text-brand-navy">
                    <FileText size={15} className="text-brand-green" />
                    Fichiers numériques téléchargeables
                  </div>
                  <span className="text-[11px] font-bold text-brand-navy/60">
                    {productForm.files.length} fichier(s)
                  </span>
                </div>

                <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-white border border-dashed border-brand-navy/30 font-bold text-brand-navy cursor-pointer hover:border-brand-green transition-colors text-center">
                  {uploadingFile ? (
                    <Loader2 size={15} className="animate-spin text-brand-green shrink-0" />
                  ) : (
                    <Upload size={15} className="text-brand-green shrink-0" />
                  )}
                  <span>
                    {uploadingFile && uploadStatusText
                      ? uploadStatusText
                      : productForm.files.length > 0
                      ? 'Ajouter d’autres fichiers (Vidéo, Audio, PDF, ZIP...)'
                      : 'Téléverser des fichiers (Vidéo, Audio, PDF, ZIP, autres...)'}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="video/*,audio/*,image/*,.pdf,.zip,.rar,.7z,.epub,.docx,.doc,.xlsx,.xls,.pptx,.ppt,.txt,.csv,.mp4,.mov,.avi,.mkv,.webm,.m4v,.mp3,.wav,.ogg,.m4a,.aac,.flac"
                    className="sr-only"
                    onChange={handleDigitalFileChange}
                  />
                </label>

                {productForm.files.length > 0 && (
                  <div className="space-y-2">
                    {productForm.files.map((f, idx) => {
                      const sizeLabel = f.fileSize
                        ? f.fileSize >= 1024 * 1024
                          ? `${(f.fileSize / (1024 * 1024)).toFixed(2)} Mo`
                          : `${Math.max(1, Math.round(f.fileSize / 1024))} Ko`
                        : 'Taille inconnue';
                      return (
                        <div
                          key={f.id}
                          className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-white border border-brand-grey"
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <FileText size={15} className="text-brand-green shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-brand-navy truncate">
                                {f.fileName}
                              </p>
                              <p className="text-[10px] text-brand-navy/55">
                                {sizeLabel}
                                {idx === 0 ? ' · Fichier principal' : ''}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveDigitalFile(f.id)}
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 shrink-0"
                            title="Retirer ce fichier"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <p className="text-[11px] text-brand-navy/55">
                  Vendez des vidéos (MP4, MOV, WEBM...), audios (MP3, WAV, M4A...), PDF, archives ZIP ou tout autre fichier (max 50 Mo par fichier).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="font-bold text-brand-navy/70 block mb-1">Titre du produit *</label>
                  <input
                    required
                    type="text"
                    value={productForm.name}
                    onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                    placeholder="Ex: Guide Pratique de l'Entrepreneur Digital"
                    className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy"
                  />
                </div>
                <div>
                  <label className="font-bold text-brand-navy/70 block mb-1">Domaine / Catégorie</label>
                  <select
                    value={productForm.category}
                    onChange={(e) => setProductForm({ ...productForm, category: e.target.value })}
                    className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy"
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    {!PRODUCT_CATEGORIES.includes(productForm.category as any) &&
                      productForm.category && (
                        <option value={productForm.category}>{productForm.category}</option>
                      )}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-brand-navy/70 block mb-1">Format affiché</label>
                  <input
                    type="text"
                    value={productForm.format}
                    onChange={(e) => setProductForm({ ...productForm, format: e.target.value })}
                    placeholder="Ex: Vidéo MP4, Audio MP3, PDF + Templates..."
                    className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy"
                  />
                </div>
                <div>
                  <label className="font-bold text-brand-navy/70 block mb-1">Prix (FCFA) *</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={productForm.price}
                    onChange={(e) => setProductForm({ ...productForm, price: Number(e.target.value) })}
                    className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-brand-navy/70 block mb-1">
                    Prix barré (FCFA, facultatif)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={productForm.originalPrice}
                    onChange={(e) =>
                      setProductForm({ ...productForm, originalPrice: e.target.value })
                    }
                    placeholder="Ex: 15000"
                    className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-brand-navy/70 block mb-1">Description courte</label>
                  <textarea
                    rows={2}
                    value={productForm.shortDescription}
                    onChange={(e) => setProductForm({ ...productForm, shortDescription: e.target.value })}
                    placeholder="Résumé attractif affiché sur la boutique (vos sauts de ligne sont conservés)..."
                    className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-brand-navy/70 block mb-1">Description complète</label>
                  <textarea
                    rows={4}
                    value={productForm.fullDescription}
                    onChange={(e) => setProductForm({ ...productForm, fullDescription: e.target.value })}
                    placeholder="Présentation détaillée de la ressource (vos retours à la ligne sont conservés tels quels)..."
                    className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy"
                  />
                </div>
                <div>
                  <label className="font-bold text-brand-navy/70 block mb-1">
                    Ce que vous allez apprendre (1 par ligne)
                  </label>
                  <textarea
                    rows={3}
                    value={productForm.whatWillYouLearnText}
                    onChange={(e) => setProductForm({ ...productForm, whatWillYouLearnText: e.target.value })}
                    className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy"
                  />
                </div>
                <div>
                  <label className="font-bold text-brand-navy/70 block mb-1">
                    Avantages inclus (1 par ligne)
                  </label>
                  <textarea
                    rows={3}
                    value={productForm.advantagesText}
                    onChange={(e) => setProductForm({ ...productForm, advantagesText: e.target.value })}
                    className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-brand-navy"
                  />
                </div>
                <div className="sm:col-span-2 p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-2">
                  <label className="font-black uppercase tracking-wider text-brand-navy flex items-center gap-2">
                    <PlayCircle size={15} className="text-brand-green" />
                    Lien vers la vidéo explicative d&apos;utilisation (facultatif)
                  </label>
                  <input
                    type="url"
                    value={productForm.explanationVideoUrl}
                    onChange={(e) =>
                      setProductForm({ ...productForm, explanationVideoUrl: e.target.value })
                    }
                    placeholder="https://www.youtube.com/watch?v=... ou https://vimeo.com/..."
                    className="w-full px-4 py-3 rounded-2xl bg-white border border-brand-grey text-brand-navy focus:border-brand-green focus:outline-none"
                  />
                  <p className="text-[11px] text-brand-navy/55">
                    Collez le lien d&apos;une vidéo (YouTube, Vimeo, MP4 ou lien web) expliquant au client comment utiliser le produit avant achat.
                  </p>
                </div>

                <div className="sm:col-span-2 p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                  <label className="font-black uppercase tracking-wider text-brand-navy flex items-center gap-2">
                    <Globe size={15} className="text-brand-green" />
                    Lien de paiement international — Clients hors du Togo (facultatif)
                  </label>
                  <input
                    type="url"
                    value={productForm.externalPaymentUrl}
                    onChange={(e) =>
                      setProductForm({ ...productForm, externalPaymentUrl: e.target.value })
                    }
                    placeholder="https://pay.exemple.com/mon-produit"
                    className="w-full px-4 py-3 rounded-2xl bg-white border border-brand-grey text-brand-navy focus:border-brand-green focus:outline-none"
                  />
                  <p className="text-[11px] text-brand-navy/65">
                    Collez votre lien de paiement international (FedaPay, Paystack, Stripe, PayPal, Chariow, Moneroo...) pour permettre aux clients hors du Togo de payer en ligne.
                  </p>
                </div>

                <div className="sm:col-span-2 p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-2.5">
                  <label className="font-black uppercase tracking-wider text-brand-navy flex items-center gap-2">
                    <PlayCircle size={15} className="text-brand-green" />
                    Extrait audio ou vidéo à écouter / visionner avant achat (facultatif)
                  </label>
                  <input
                    type="url"
                    value={productForm.previewMediaUrl}
                    onChange={(e) =>
                      setProductForm({ ...productForm, previewMediaUrl: e.target.value })
                    }
                    placeholder="https://.../extrait.mp3 ou https://.../apercu.mp4"
                    className="w-full px-4 py-3 rounded-2xl bg-white border border-brand-grey text-brand-navy focus:border-brand-green focus:outline-none"
                  />
                  <p className="text-[11px] text-brand-navy/55">
                    Lien direct vers un fichier MP3/WAV/M4A ou MP4/WEBM qui s&apos;affichera dans le lecteur intégré sur la fiche produit.
                  </p>
                </div>

                <div className="sm:col-span-2 p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-2.5">
                  <label className="inline-flex items-center gap-2 font-black uppercase tracking-wider text-brand-navy cursor-pointer">
                    <input
                      type="checkbox"
                      checked={productForm.certificateEnabled}
                      onChange={(e) =>
                        setProductForm({ ...productForm, certificateEnabled: e.target.checked })
                      }
                      className="rounded"
                    />
                    <Award size={15} className="text-brand-green" />
                    Délivrer une attestation PDF après paiement validé
                  </label>
                  {productForm.certificateEnabled && (
                    <input
                      type="text"
                      value={productForm.certificateTitle}
                      onChange={(e) =>
                        setProductForm({ ...productForm, certificateTitle: e.target.value })
                      }
                      placeholder="Intitulé sur l'attestation (par défaut : titre du produit)"
                      className="w-full px-4 py-2.5 rounded-xl bg-white border border-brand-grey text-brand-navy focus:border-brand-green focus:outline-none"
                    />
                  )}
                </div>

                <div className="sm:col-span-2 p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-4">
                  <div>
                    <div className="flex items-center gap-2 font-black uppercase tracking-wider text-brand-navy">
                      <BookOpen size={15} className="text-brand-green" />
                      Aperçu des 3 premières pages (images uniquement)
                    </div>
                    <p className="text-[11px] text-brand-navy/55 mt-1">
                      Ajoutez uniquement les images des 3 premières pages. Aucune description texte ne sera affichée dans l&apos;aperçu client.
                    </p>
                  </div>

                  <div className="space-y-3">
                    {productForm.previewPages.map((page) => (
                      <div
                        key={page.pageNumber}
                        className="p-3.5 rounded-2xl bg-white border border-brand-grey space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-brand-navy uppercase text-[11px]">
                            Page {page.pageNumber} sur 3
                          </span>
                          <div className="flex items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-navy text-white text-[11px] font-bold cursor-pointer hover:bg-brand-navy/90">
                              {uploadingPreviewPage === page.pageNumber ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <Upload size={12} />
                              )}
                              <span>{page.imageUrl ? 'Changer image' : 'Ajouter image page'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="sr-only"
                                onChange={(e) => handlePreviewPageImageChange(e, page.pageNumber)}
                              />
                            </label>
                            {page.imageUrl && (
                              <button
                                type="button"
                                onClick={() => updatePreviewPageField(page.pageNumber, 'imageUrl', '')}
                                className="p-1.5 rounded-lg text-red-500 hover:bg-red-50"
                                title="Retirer l'image de cette page"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>

                        {page.imageUrl && (
                          <img
                            src={resolveMediaUrl(page.imageUrl)}
                            alt={`Aperçu page ${page.pageNumber}`}
                            referrerPolicy="no-referrer"
                            className="w-full max-w-[220px] h-auto max-h-[300px] rounded-xl object-contain border border-brand-grey bg-white"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setProductModalOpen(false)}
                  className="rounded-xl text-xs"
                >
                  Annuler
                </Button>
                <Button
                  type="submit"
                  disabled={savingProduct}
                  variant="secondary"
                  size="sm"
                  className="rounded-xl text-xs font-bold"
                >
                  {savingProduct ? (
                    <>
                      <Loader2 size={14} className="animate-spin mr-1.5" />
                      Enregistrement...
                    </>
                  ) : (
                    'Publier le produit'
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL : SCRIPT SQL SUPABASE */}
      {sqlModalOpen && (
        <div className="fixed inset-0 z-50 bg-brand-navy/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-[2rem] max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-brand-grey space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-black text-brand-navy uppercase tracking-tight">
                  Configuration Base de Données Supabase (SQL)
                </h2>
                <p className="text-xs text-brand-navy/60 mt-1">
                  Exécutez le script <code>supabase-schema.sql</code> dans le SQL Editor de votre projet Supabase pour activer les tables, buckets Storage (<code>digital-products</code>, <code>product-covers</code>, <code>private_receipts</code>) et le rôle propriétaire.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSqlModalOpen(false)}
                className="p-2 rounded-xl text-brand-navy/50 hover:bg-brand-grey"
              >
                <X size={20} />
              </button>
            </div>

            <pre className="p-4 rounded-2xl bg-brand-navy text-emerald-300 text-[11px] font-mono overflow-x-auto leading-relaxed">
{`-- Attribution automatique administrateur propriétaire :
update public.profiles
set role = 'admin'
where lower(email) = '<ADMIN_EMAIL>';`}
            </pre>

            <div className="text-xs text-brand-navy/70 space-y-1">
              <div>• Tables : <strong>profiles, orders, payment_declarations, purchased_products, subscriptions, member_notifications, payment_settings, admin_audit_logs, support_tickets, support_messages, support_internal_notes, support_faqs, products, subscription_plans, doc_drafts, generated_documents, doc_generation_logs, doc_presentation_models, pdf_exports, member_credit_accounts, credit_transactions, subscription_order_activations, doc_activity_logs, admin_docs_consultation_logs, admin_docs_action_logs, docs_payment_requests, admin_notifications, notification_settings</strong></div>
              <div>• Buckets Storage : <strong>digital-products (privé), private_receipts (privé), private_member_pdfs (privé), private_support_files (privé), product-covers (public)</strong></div>
            </div>

            <div className="flex justify-end">
              <Button variant="primary" size="sm" onClick={() => setSqlModalOpen(false)} className="rounded-xl text-xs">
                Fermer
              </Button>
            </div>
          </div>
        </div>
      )}

      {selectedMemberDetailId && (
        <Suspense fallback={null}>
          <AdminMemberDetailModal
            userId={selectedMemberDetailId}
            adminEmail={user?.email || 'petitsandrino1@gmail.com'}
            onClose={() => setSelectedMemberDetailId(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
