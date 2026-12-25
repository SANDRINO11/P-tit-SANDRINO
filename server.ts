import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  PRODUCTS,
  SERVICES,
  SUBSCRIPTION_PLANS,
  DEFAULT_DOCS_CATALOG,
  DEFAULT_DOC_PRESENTATION_MODELS,
  DocsCatalogData,
  DocDraft,
  DocPdfFormat,
  DocPresentationModel,
  ExportedPdfRecord,
  GeneratedDocument,
  DocGenerationLog,
  Order,
  PaymentDeclaration,
  getDefaultCustomizationForDoc,
  inferDocVisualFamily,
  isCoverSectionImage,
  calculateCreditsForPageCount,
  calculateMaxAffordablePages,
  MAX_DOCUMENT_PAGES,
} from './src/types/sandrino.js';
import {
  generateDocumentFromPromptWithGemini,
  generateDocumentWithGemini,
  generateSectionImagesForDocument,
  generateSingleRealImageForSlot,
  getAiProvidersStatus,
  isAiProviderConfigured,
  isGeminiConfigured,
  runAiAssistantWithGemini,
} from './server/geminiDocsEngine.js';
import {
  checkAiRateLimitAndQuota,
  getAdminAiStats,
  getAiConfig,
  getCreditCostForAssistantAction,
  getCreditsPerPage,
  getPublicAiConfig,
  isAiFeatureEnabled,
  listMemberAiHistory,
  recordAiHistory,
  updateAiConfig,
} from './server/aiAdminConfigEngine.js';
import {
  createAndStoreExtraDocExport,
  deleteExtraExportById,
  deleteExtraExportsForDoc,
  getAuthorizedExtraExportFile,
  listMemberExtraExports,
} from './server/docExportFormatsEngine.js';
import {
  deleteImagesByIds,
  deleteImagesForDoc,
  getAuthorizedDocImage,
  upsertCustomSectionImageFromDataUrl,
} from './server/docImagesEngine.js';
import {
  buildPdfFileName,
  generateDocumentPdfBuffer,
  generateDocumentPdfBufferWithMeta,
} from './server/pdfExportEngine.js';
import {
  addReview,
  deleteBlogArticle,
  deleteBundle,
  deletePromoCode,
  deleteReview,
  generateCertificatePdfBuffer,
  incrementPromoUsage,
  listBlogArticles,
  listBundles,
  listPromoCodes,
  listReviews,
  setReviewStatus,
  upsertBlogArticle,
  upsertBundle,
  upsertPromoCode,
  validatePromoCode,
} from './server/growthFeaturesEngine.js';
import {
  answerCommunityQuestion,
  assignDocToFolder,
  buildMemberRetentionSummary,
  claimWeeklyChallengeReward,
  createVaultFolder,
  deleteCommunityQuestion,
  deleteCommunityTip,
  deleteNewsletterSubscriber,
  deleteVaultFolder,
  generatePathCertificatePdf,
  getMemberPaths,
  getMemberVault,
  listCommunityAdmin,
  listCommunityPublic,
  listNewsletterSubscribers,
  recordStreakAction,
  submitCommunityQuestion,
  subscribeNewsletter,
  toggleFavoriteTemplate,
  toggleMemberPathStep,
  upsertCommunityTip,
} from './server/retentionEngine.js';
import {
  acquireUserGenerationLock,
  activateMemberPlanByAdmin,
  activateSubscriptionFromOrder,
  adjustMemberCreditsByAdmin,
  buildMemberCreditSummary,
  checkEligibilityForGeneration,
  consumeCreditOnGenerationSuccess,
  deleteMemberCreditAccount,
  extendMemberSubscriptionByAdmin,
  getAdminSubscriptionsOverview,
  getPlanById,
  getPlans,
  markPendingSubscriptionOrderRejected,
  registerPendingSubscriptionOrder,
  releaseUserGenerationLock,
  renewMemberSubscriptionByAdmin,
  setMemberSubscriptionStatusByAdmin,
  syncAuthoritativeSupabaseCreditAccount,
  upsertPlan,
  deletePlan,
} from './server/docsCreditsEngine.js';
import {
  addServerMemberNotification,
  broadcastFeatureAnnouncementToMembers,
  deleteReadServerMemberNotificationById,
  deleteReadServerMemberNotifications,
  DuplicateReferenceError,
  getDocsPaymentById,
  getPrivateReceiptForAuthorizedCaller,
  getServerPaymentSettings,
  listAllDocsPaymentsAdmin,
  listMemberDocsPayments,
  listServerMemberNotifications,
  markServerMemberNotificationsRead,
  rejectDocsPaymentByAdmin,
  submitDocsPaymentRequest,
  syncDocsPaymentStatusByOrderNumber,
  toggleServerMemberNotificationRead,
  updateServerPaymentSettings,
  validateDocsPaymentByAdmin,
} from './server/docsPaymentsEngine.js';
import {
  addAdminNotification,
  clearAllAdminNotifications,
  deleteMemberFromRegistry,
  deleteReadAdminNotificationById,
  deleteReadAdminNotifications,
  evaluateAdminSystemAlerts,
  evaluateMemberAlerts,
  getMemberRegistryRecord,
  getNotificationSettings,
  getUnreadAdminNotificationsCount,
  listAdminNotifications,
  listMembersRegistry,
  listMemberSupportMirror,
  markAllAdminNotificationsRead,
  mirrorSupportTicketCreated,
  toggleAdminNotificationRead,
  updateNotificationSettings,
  updateSupportMirrorStatus,
  upsertMemberRegistry,
} from './server/docsNotificationsEngine.js';
import {
  generateAffiliateProgramReportPdfBuffer,
  generateAffiliateWithdrawalReceiptPdfBuffer,
  generateValidatedPaymentReceiptPdfBuffer,
} from './server/receiptPdfEngine.js';
import {
  countAllDownloadEvents,
  listAdminDocsActions,
  listAdminDocsConsultations,
  listUserDocActivities,
  recordAdminDocsAction,
  recordAdminDocsConsultation,
  recordDocActivity,
} from './server/docsActivityEngine.js';
import {
  addInternalNoteAdmin,
  createSupportTicketServer,
  deleteAdminFaq,
  getAuthorizedSupportAttachment,
  getPublicFaqs,
  getSupportCommSettings,
  listAllAdminSupportTickets,
  listAdminFaqs,
  listMemberSupportTickets,
  listSupportMessagesForCaller,
  listSupportTicketsByUserForOverview,
  reorderAdminFaqs,
  replyToSupportTicketServer,
  updateSupportCommSettings,
  updateSupportTicketAdmin,
  upsertAdminFaq,
} from './server/docsSupportEngine.js';
import {
  applyManualRewardCorrectionByAdmin,
  bindReferralOnRegistration,
  ensureMemberReferralCode,
  evaluateMemberLoyaltyProgress,
  getAdminReferralLoyaltyOverview,
  getBestApplicableLoyaltyDiscount,
  getMemberReferralDashboard,
  getPublicReferralProgramPayload,
  markLoyaltyDiscountUsed,
  markReferralPendingPayment,
  processReferralRewardOnConfirmedPayment,
  recordCommunityParticipationAction,
  setLoyaltyDataProviders,
  suspendSponsorByAdmin,
  trackReferralClick,
  updateLoyaltyProgramConfig,
  updateReferralProgramConfig,
} from './server/referralLoyaltyEngine.js';
import {
  buildFullSystemBackupSnapshot,
  clearSystemErrors,
  recordSystemError,
  restoreSystemFromBackupSnapshot,
  runLiveSystemHealthAudit,
} from './server/systemControlEngine.js';
import {
  AffiliationEngineError,
  addAffiliateDossierCommentByAdmin,
  applyPartialRefundOnOrderByAdmin,
  attributeOrderToAffiliate,
  confirmAffiliateWithdrawalPaymentByAdmin,
  correctAffiliateCommissionByAdmin,
  createMemberWithdrawalRequest,
  declareOrderPaymentForAttribution,
  deleteAffiliatePersonalGoal,
  generateAdminAffiliateAuditCsv,
  generateAdminAffiliateReportsCsv,
  generateAffiliateLinkForMember,
  getAdminAffiliateAuditLog,
  getAdminAffiliatePart4Overview,
  getAdminAffiliatePart7Overview,
  getAdminAffiliateReports,
  getAdminWithdrawalsOverview,
  getAffiliateDossierForMember,
  getAffiliateLinksForMember,
  getAffiliateWithdrawalProofFile,
  getAffiliateWithdrawalReceiptData,
  getMemberAffiliationPart4Data,
  getMemberAffiliatePart7Dashboard,
  getMemberWithdrawalsData,
  isAuthorizedAdminEmail,
  listAffiliateAnnouncementsForAdmin,
  listAffiliateDossiersForAdmin,
  listAffiliateLinksForAdmin,
  publishAffiliateAnnouncementByAdmin,
  reloadAffiliateLinksStores,
  reloadAffiliationsStore,
  reviewAffiliateCommissionByAdmin,
  reviewAffiliateDossierByAdmin,
  reviewAffiliateWithdrawalByAdmin,
  setAffiliationCatalogProvider,
  submitAffiliateApplication,
  syncAffiliateCommissionOnPaymentStatus,
  toggleAffiliateLinkByAdmin,
  trackAffiliateClick,
  updateAffiliateConfigByAdmin,
  updateAffiliatePublicDisplayName,
  upsertAffiliateOfferRuleByAdmin,
  upsertAffiliatePersonalGoal,
} from './server/affiliationEngine.js';
import {
  deleteCourseAdmin,
  deleteEventAdmin,
  deleteFeaturedOfferRef,
  deleteNewsItem,
  deleteQuizAdmin,
  deleteSavedBusinessIdea,
  getNewsByIdPublic,
  gradeQuizSubmission,
  grantCourseAccessAdmin,
  listCoursesAdminOverview,
  listCoursesForMember,
  listEventsAdmin,
  listEventsPublic,
  listFeaturedRefsAdmin,
  listMemberEventRegistrations,
  listMemberQuizAttempts,
  listNewsAdmin,
  listNewsPublic,
  listQuizzesAdmin,
  listQuizzesPublic,
  listSavedBusinessIdeas,
  registerForEvent,
  reorderFeaturedOffers,
  resolveFeaturedOffers,
  revokeCourseAccessAdmin,
  saveBusinessIdea,
  toggleCourseLessonProgress,
  toggleFeaturedOfferRef,
  updateEventRegistrationStatusAdmin,
  upsertCourseAdmin,
  upsertEventAdmin,
  upsertFeaturedOfferRef,
  upsertNewsItem,
  upsertQuizAdmin,
} from './server/platformModulesEngine.js';
import {
  SUPPORTED_CURRENCIES,
  chatWithSandrinoAssistant,
  convertCurrencyLive,
  generateBusinessIdeasWithAi,
  generateFreeCreationWithAi,
  isGeminiKeyReady,
  type FreeCreationToolId,
} from './server/platformAiAndFxEngine.js';
import type {
  AdminDocsActionCategory,
  AdminDocsDashboardPayload,
  AdminDocsLibraryItem,
  AdminDocsLibraryOverview,
  AdminDocsMemberSummary,
  AdminMemberActivityDetail,
  AiAssistantActionId,
  DocLibraryStatus,
  MemberRegistryRecord,
  SupportTicketPriority,
  SupportTicketStatus,
} from './src/types/sandrino.js';

import {
  resolveDataDirPath,
  resolveDataFilePath,
} from './server/runtimePaths.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const CATALOG_FILE = resolveDataFilePath('.sandrino-catalog.json');
const DRAFTS_FILE = resolveDataFilePath('.sandrino-doc-drafts.json');
const GENERATED_DOCS_FILE = resolveDataFilePath('.sandrino-generated-docs.json');
const GEN_LOGS_FILE = resolveDataFilePath('.sandrino-doc-gen-logs.json');
const DOC_PRESENTATIONS_FILE = resolveDataFilePath('.sandrino-doc-presentations.json');
const PDF_EXPORTS_FILE = resolveDataFilePath('.sandrino-pdf-exports.json');
const PRIVATE_PDF_DIR = resolveDataDirPath('.sandrino-private-pdfs');
const ORDERS_FILE = resolveDataFilePath('.sandrino-orders.json');
const PAYMENT_DECLARATIONS_FILE = resolveDataFilePath('.sandrino-payment-declarations.json');

interface CatalogStore {
  products: typeof PRODUCTS;
  services: typeof SERVICES;
  docsCatalog: DocsCatalogData;
}

function readCatalogStore(): CatalogStore {
  try {
    if (fs.existsSync(CATALOG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CATALOG_FILE, 'utf-8'));
      const hasDocsCatalog =
        parsed.docsCatalog &&
        Array.isArray(parsed.docsCatalog.categories) &&
        Array.isArray(parsed.docsCatalog.templates);
      return {
        products: Array.isArray(parsed.products) ? parsed.products : PRODUCTS,
        services: Array.isArray(parsed.services) ? parsed.services : SERVICES,
        docsCatalog: hasDocsCatalog
          ? parsed.docsCatalog
          : DEFAULT_DOCS_CATALOG,
      };
    }
  } catch {
    // ignore corrupted cache file
  }
  return { products: PRODUCTS, services: SERVICES, docsCatalog: DEFAULT_DOCS_CATALOG };
}

function writeCatalogStore(store: CatalogStore): void {
  try {
    fs.writeFileSync(CATALOG_FILE, JSON.stringify(store), 'utf-8');
  } catch {
    // non-fatal
  }
}

function readDraftsStore(): DocDraft[] {
  try {
    if (fs.existsSync(DRAFTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DRAFTS_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        return parsed as DocDraft[];
      }
    }
  } catch {
    // ignore corrupted cache
  }
  return [];
}

function writeDraftsStore(drafts: DocDraft[]): void {
  try {
    fs.writeFileSync(DRAFTS_FILE, JSON.stringify(drafts), 'utf-8');
  } catch {
    // non-fatal
  }
}

function readGeneratedDocsStore(): GeneratedDocument[] {
  try {
    if (fs.existsSync(GENERATED_DOCS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(GENERATED_DOCS_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        return parsed as GeneratedDocument[];
      }
    }
  } catch {
    // ignore
  }
  return [];
}

function writeGeneratedDocsStore(docs: GeneratedDocument[]): void {
  try {
    fs.writeFileSync(GENERATED_DOCS_FILE, JSON.stringify(docs), 'utf-8');
  } catch {
    // non-fatal
  }
}

function rehydrateGeneratedDocFromSnapshot(
  docId: string,
  cleanUserId: string,
  snapshot: unknown
): GeneratedDocument | undefined {
  if (!snapshot || typeof snapshot !== 'object') return undefined;
  const candidate = snapshot as Partial<GeneratedDocument>;
  if (!candidate.id || candidate.id !== docId) return undefined;
  if (!candidate.userId || candidate.userId !== cleanUserId) return undefined;
  const restored: GeneratedDocument = {
    id: candidate.id,
    draftId: String(candidate.draftId || ''),
    idempotencyKey: String(candidate.idempotencyKey || `rehydrated-${candidate.id}`),
    userId: candidate.userId,
    userEmail: candidate.userEmail,
    userName: candidate.userName,
    templateId: String(candidate.templateId || 'document'),
    templateName: String(candidate.templateName || candidate.title || 'Document'),
    categoryId: String(candidate.categoryId || 'general'),
    categoryName: String(candidate.categoryName || 'Document'),
    title: String(candidate.title || candidate.templateName || 'Document'),
    sourceData:
      candidate.sourceData && typeof candidate.sourceData === 'object' ? candidate.sourceData : {},
    generatedContent: String(candidate.generatedContent || ''),
    disclaimerNote: candidate.disclaimerNote,
    status: 'generated',
    modelUsed: String(candidate.modelUsed || 'gemini-2.5-flash'),
    visualModelId: String(candidate.visualModelId || 'classic-exec'),
    presentationSettings: candidate.presentationSettings,
    sectionImages: Array.isArray(candidate.sectionImages) ? candidate.sectionImages : [],
    pageCount: typeof candidate.pageCount === 'number' ? candidate.pageCount : 1,
    creditsConsumed:
      typeof candidate.creditsConsumed === 'number' ? candidate.creditsConsumed : 0,
    createdAt: String(candidate.createdAt || new Date().toISOString()),
    updatedAt: String(candidate.updatedAt || new Date().toISOString()),
  };
  generatedDocsStore = [restored, ...generatedDocsStore.filter((d) => d.id !== restored.id)];
  writeGeneratedDocsStore(generatedDocsStore);
  return restored;
}

function resolveAuthoritativeGeneratedDoc(
  docId: string,
  cleanUserId: string,
  snapshot: unknown
): GeneratedDocument | undefined {
  const inMemory = generatedDocsStore.find((d) => d.id === docId);
  if (!inMemory) {
    return rehydrateGeneratedDocFromSnapshot(docId, cleanUserId, snapshot);
  }
  if (!snapshot || typeof snapshot !== 'object') {
    return inMemory;
  }
  const candidate = snapshot as Partial<GeneratedDocument>;
  if (candidate.id !== docId || candidate.userId !== cleanUserId) {
    return inMemory;
  }

  const memTs = Date.parse(inMemory.updatedAt || inMemory.createdAt || '') || 0;
  const snapTs = Date.parse(String(candidate.updatedAt || candidate.createdAt || '')) || 0;
  const memImgById = new Map((inMemory.sectionImages || []).map((img) => [img.id, img]));
  const snapImages = Array.isArray(candidate.sectionImages)
    ? candidate.sectionImages.map((img) => {
        if (!img.dataUrl && memImgById.get(img.id)?.dataUrl) {
          return { ...img, dataUrl: memImgById.get(img.id)!.dataUrl };
        }
        return img;
      })
    : undefined;

  const snapHasCoverUpload = Boolean(
    snapImages?.some((img) => isCoverSectionImage(img) && img.source === 'custom-upload')
  );
  const memHasCoverUpload = Boolean(
    (inMemory.sectionImages || []).some(
      (img) => isCoverSectionImage(img) && img.source === 'custom-upload'
    )
  );
  const snapImageIdsDiffer =
    Array.isArray(snapImages) &&
    (snapImages.length !== (inMemory.sectionImages || []).length ||
      snapImages.some((img, idx) => img.id !== (inMemory.sectionImages || [])[idx]?.id));

  if (snapTs > memTs || (snapTs >= memTs && snapImageIdsDiffer) || (snapHasCoverUpload && !memHasCoverUpload)) {
    const merged: GeneratedDocument = {
      ...inMemory,
      title: typeof candidate.title === 'string' && candidate.title.trim() ? candidate.title : inMemory.title,
      generatedContent:
        typeof candidate.generatedContent === 'string'
          ? candidate.generatedContent
          : inMemory.generatedContent,
      visualModelId:
        typeof candidate.visualModelId === 'string' && candidate.visualModelId
          ? candidate.visualModelId
          : inMemory.visualModelId,
      presentationSettings:
        candidate.presentationSettings && typeof candidate.presentationSettings === 'object'
          ? candidate.presentationSettings
          : inMemory.presentationSettings,
      sectionImages: snapImages !== undefined ? snapImages : inMemory.sectionImages,
      updatedAt: String(candidate.updatedAt || inMemory.updatedAt || new Date().toISOString()),
    };
    generatedDocsStore = generatedDocsStore.map((d) => (d.id === merged.id ? merged : d));
    writeGeneratedDocsStore(generatedDocsStore);
    return merged;
  }

  return inMemory;
}

function readGenLogsStore(): DocGenerationLog[] {
  try {
    if (fs.existsSync(GEN_LOGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(GEN_LOGS_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        return parsed as DocGenerationLog[];
      }
    }
  } catch {
    // ignore
  }
  return [];
}

function writeGenLogsStore(logs: DocGenerationLog[]): void {
  try {
    fs.writeFileSync(GEN_LOGS_FILE, JSON.stringify(logs), 'utf-8');
  } catch {
    // non-fatal
  }
}

function readDocPresentationsStore(): DocPresentationModel[] {
  try {
    if (fs.existsSync(DOC_PRESENTATIONS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DOC_PRESENTATIONS_FILE, 'utf-8'));
      if (Array.isArray(parsed) && parsed.length > 0) {
        const existingIds = new Set(parsed.map((m: DocPresentationModel) => m.id));
        const missing = DEFAULT_DOC_PRESENTATION_MODELS.filter((m) => !existingIds.has(m.id));
        return [...parsed, ...missing];
      }
    }
  } catch {
    // ignore
  }
  writeDocPresentationsStore(DEFAULT_DOC_PRESENTATION_MODELS);
  return DEFAULT_DOC_PRESENTATION_MODELS;
}

function writeDocPresentationsStore(models: DocPresentationModel[]): void {
  try {
    fs.writeFileSync(DOC_PRESENTATIONS_FILE, JSON.stringify(models), 'utf-8');
  } catch {
    // non-fatal
  }
}

function readPdfExportsStore(): ExportedPdfRecord[] {
  try {
    if (fs.existsSync(PDF_EXPORTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PDF_EXPORTS_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        return parsed as ExportedPdfRecord[];
      }
    }
  } catch {
    // ignore
  }
  return [];
}

function writePdfExportsStore(records: ExportedPdfRecord[]): void {
  try {
    fs.writeFileSync(PDF_EXPORTS_FILE, JSON.stringify(records), 'utf-8');
  } catch {
    // non-fatal
  }
}

function ensurePrivatePdfDir(): void {
  if (!fs.existsSync(PRIVATE_PDF_DIR)) {
    fs.mkdirSync(PRIVATE_PDF_DIR, { recursive: true, mode: 0o700 });
  }
}

function resolvePrivatePdfPath(relativePath: string): string | null {
  const cleaned = String(relativePath || '').replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('..')) return null;
  const resolved = path.resolve(PRIVATE_PDF_DIR, cleaned);
  if (!resolved.startsWith(PRIVATE_PDF_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function readOrdersStore(): Order[] {
  try {
    if (fs.existsSync(ORDERS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ORDERS_FILE, 'utf-8'));
      if (Array.isArray(parsed)) return parsed as Order[];
    }
  } catch {
    // ignore
  }
  return [];
}

function writeOrdersStore(items: Order[]): void {
  try {
    fs.writeFileSync(ORDERS_FILE, JSON.stringify(items), 'utf-8');
  } catch {
    // non-fatal
  }
}

function readPaymentDeclarationsStore(): PaymentDeclaration[] {
  try {
    if (fs.existsSync(PAYMENT_DECLARATIONS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PAYMENT_DECLARATIONS_FILE, 'utf-8'));
      if (Array.isArray(parsed)) return parsed as PaymentDeclaration[];
    }
  } catch {
    // ignore
  }
  return [];
}

function writePaymentDeclarationsStore(items: PaymentDeclaration[]): void {
  try {
    fs.writeFileSync(PAYMENT_DECLARATIONS_FILE, JSON.stringify(items), 'utf-8');
  } catch {
    // non-fatal
  }
}

let catalogStore: CatalogStore = readCatalogStore();
let draftsStore: DocDraft[] = readDraftsStore();
let generatedDocsStore: GeneratedDocument[] = readGeneratedDocsStore();
let genLogsStore: DocGenerationLog[] = readGenLogsStore();
let docPresentationsStore: DocPresentationModel[] = readDocPresentationsStore();
let pdfExportsStore: ExportedPdfRecord[] = readPdfExportsStore();
let ordersStore: Order[] = readOrdersStore();
let paymentDeclarationsStore: PaymentDeclaration[] = readPaymentDeclarationsStore();

let supabaseReachableCache: { url: string; reachable: boolean; checkedAt: number } | null = null;

function stripWrappingQuotesAndSpaces(raw?: string): string {
  return String(raw || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .replace(/^['"`]+|['"`]+$/g, '')
    .trim();
}

function normalizeSupabaseUrlServer(raw?: string): string {
  let cleaned = stripWrappingQuotesAndSpaces(raw);
  if (!cleaned) return '';

  const dashboardMatch = cleaned.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
  if (dashboardMatch && dashboardMatch[1]) {
    return `https://${dashboardMatch[1]}.supabase.co`;
  }

  if (!/^https?:\/\//i.test(cleaned) && cleaned.includes('.supabase.')) {
    cleaned = `https://${cleaned.replace(/^\/+/, '')}`;
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // ignore malformed URL
  }
  return cleaned.replace(/\/+$/, '');
}

function normalizeSupabaseAnonKeyServer(raw?: string): string {
  return stripWrappingQuotesAndSpaces(raw)
    .replace(/^Bearer\s+/i, '')
    .replace(/\s+/g, '');
}

function resolveSupabaseServerConfig(): { url: string; anonKey: string; configured: boolean } {
  const rawUrl =
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    '';
  const rawAnonKey =
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';
  const url = normalizeSupabaseUrlServer(rawUrl);
  const anonKey = normalizeSupabaseAnonKeyServer(rawAnonKey);
  const configured = Boolean(
    url &&
      anonKey &&
      /^https?:\/\/[^/]+/i.test(url) &&
      !url.includes('your-project-id.supabase.co') &&
      anonKey !== 'your-anon-key'
  );
  return { url, anonKey, configured };
}

function resolvePublicAppUrl(req?: express.Request): string | undefined {
  const explicitAppUrl = stripWrappingQuotesAndSpaces(process.env.APP_URL);
  if (explicitAppUrl && /^https?:\/\//i.test(explicitAppUrl)) {
    return explicitAppUrl.replace(/\/+$/, '');
  }

  const vercelHost = stripWrappingQuotesAndSpaces(
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
      process.env.VERCEL_BRANCH_URL ||
      process.env.VERCEL_URL
  );
  if (vercelHost) {
    const withProto = /^https?:\/\//i.test(vercelHost) ? vercelHost : `https://${vercelHost}`;
    return withProto.replace(/\/+$/, '');
  }

  if (req) {
    const fwdHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim();
    const fwdProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .split(',')[0]
      .trim();
    if (
      fwdHost &&
      !fwdHost.startsWith('localhost') &&
      !fwdHost.startsWith('127.0.0.1') &&
      !fwdHost.startsWith('0.0.0.0')
    ) {
      return `${fwdProto === 'http' ? 'http' : 'https'}://${fwdHost}`.replace(/\/+$/, '');
    }

    const originHeader = stripWrappingQuotesAndSpaces(req.headers.origin);
    if (
      originHeader &&
      /^https?:\/\/[^/]+/i.test(originHeader) &&
      !originHeader.includes('localhost') &&
      !originHeader.includes('127.0.0.1')
    ) {
      return originHeader.replace(/\/+$/, '');
    }

    const refererHeader = stripWrappingQuotesAndSpaces(req.headers.referer);
    if (refererHeader) {
      try {
        const refUrl = new URL(refererHeader);
        if (
          (refUrl.protocol === 'https:' || refUrl.protocol === 'http:') &&
          refUrl.hostname !== 'localhost' &&
          refUrl.hostname !== '127.0.0.1'
        ) {
          return refUrl.origin;
        }
      } catch {
        // ignore invalid referer
      }
    }
  }

  return undefined;
}

function extractBearerTokenFromReq(req: express.Request): string {
  const authHeader = String(req.headers.authorization || '').trim();
  if (!/^Bearer\s+/i.test(authHeader)) return '';
  return authHeader.replace(/^Bearer\s+/i, '').trim();
}

async function hydrateCreditsFromSupabaseForReq(
  req: express.Request,
  userEmail?: string,
  userName?: string
): Promise<void> {
  const token = extractBearerTokenFromReq(req);
  const { url, anonKey, configured } = resolveSupabaseServerConfig();
  if (!token || !configured) return;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/ensure_member_credit_account_rpc`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_user_email: userEmail || null,
        p_user_name: userName || null,
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const row = await res.json().catch(() => null);
      if (row && row.user_id) {
        syncAuthoritativeSupabaseCreditAccount(row);
      }
    }
  } catch {
    // non-fatal
  }
}

async function consumeCreditsInSupabaseForReq(
  req: express.Request,
  params: {
    credits: number;
    reason: string;
    docId?: string;
    docTitle?: string;
    userEmail?: string;
    userName?: string;
  }
): Promise<void> {
  const token = extractBearerTokenFromReq(req);
  const { url, anonKey, configured } = resolveSupabaseServerConfig();
  if (!token || !configured || params.credits <= 0) return;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/consume_member_doc_credits_rpc`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_credits: params.credits,
        p_reason: params.reason,
        p_doc_id: params.docId || null,
        p_doc_title: params.docTitle || null,
        p_user_email: params.userEmail || null,
        p_user_name: params.userName || null,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const row = await res.json().catch(() => null);
      if (row && row.user_id) {
        syncAuthoritativeSupabaseCreditAccount(row);
      }
    }
  } catch {
    // non-fatal
  }
}

function sanitizeHttpUrlServer(raw: unknown): string | undefined {
  const clean = stripWrappingQuotesAndSpaces(String(raw || ''));
  if (!clean) return undefined;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // ignore malformed URL
  }
  return undefined;
}

async function isSupabaseServerReachable(
  supabaseUrl?: string,
  supabaseAnonKey?: string
): Promise<boolean> {
  const cleanUrl = normalizeSupabaseUrlServer(supabaseUrl);
  const cleanKey = normalizeSupabaseAnonKeyServer(supabaseAnonKey);
  if (!cleanUrl || cleanUrl.includes('your-project-id.supabase.co')) {
    return false;
  }
  const now = Date.now();
  if (
    supabaseReachableCache &&
    supabaseReachableCache.url === cleanUrl &&
    now - supabaseReachableCache.checkedAt < 30_000
  ) {
    return supabaseReachableCache.reachable;
  }
  try {
    const res = await fetch(`${cleanUrl}/auth/v1/health`, {
      headers: cleanKey ? { apikey: cleanKey } : undefined,
      signal: AbortSignal.timeout(3000),
    });
    const reachable = res.status < 500;
    supabaseReachableCache = { url: cleanUrl, reachable, checkedAt: now };
    return reachable;
  } catch {
    supabaseReachableCache = { url: cleanUrl, reachable: false, checkedAt: now };
    return false;
  }
}

const apiRateBuckets = new Map<string, { count: number; resetAt: number }>();

function applyRouteRateLimit(
  req: express.Request,
  res: express.Response,
  bucketPrefix: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = fwd || req.socket.remoteAddress || 'unknown';
  const key = `${bucketPrefix}:${ip}`;
  const now = Date.now();
  const existing = apiRateBuckets.get(key);
  if (!existing || now > existing.resetAt) {
    apiRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) {
    res.status(429).json({
      ok: false,
      error: 'Trop de requêtes effectuées. Merci de patienter quelques instants avant de réessayer.',
    });
    return false;
  }
  existing.count += 1;
  return true;
}

function escapeHtmlServer(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function createServerApp(): Promise<express.Express> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '15mb' }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');

    if (req.path.startsWith('/api/')) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
      if (!req.path.startsWith('/api/doc-images/')) {
        res.setHeader('Cache-Control', 'private, no-store');
      }
    }

    if (req.path === '/api/docs-payments/submit') {
      if (!applyRouteRateLimit(req, res, 'pay_submit', 12, 10 * 60_000)) return;
    } else if (req.path.startsWith('/api/support/tickets')) {
      if (!applyRouteRateLimit(req, res, 'support', 20, 10 * 60_000)) return;
    } else if (req.path === '/api/referrals/track-click' || req.path === '/api/referrals/bind') {
      if (!applyRouteRateLimit(req, res, 'referral', 40, 10 * 60_000)) return;
    } else if (req.path === '/api/orders/notify' || req.path === '/api/orders/verify-price') {
      if (!applyRouteRateLimit(req, res, 'orders', 40, 10 * 60_000)) return;
    } else if (req.path === '/api/affiliation/apply') {
      if (!applyRouteRateLimit(req, res, 'affiliation_apply', 10, 10 * 60_000)) return;
    } else if (req.path === '/api/affiliation/track-click') {
      if (!applyRouteRateLimit(req, res, 'affiliation_click', 60, 10 * 60_000)) return;
    } else if (req.path === '/api/affiliation/links/generate') {
      if (!applyRouteRateLimit(req, res, 'affiliation_gen', 40, 10 * 60_000)) return;
    } else if (req.path === '/api/affiliation/attribute-order') {
      if (!applyRouteRateLimit(req, res, 'affiliation_attr', 30, 10 * 60_000)) return;
    }
    next();
  });

  setLoyaltyDataProviders({
    getDocCount: (uid) => generatedDocsStore.filter((d) => d.userId === uid).length,
    getPaidOrdersCount: (uid) =>
      listAllDocsPaymentsAdmin().items.filter((p) => p.userId === uid && p.status === 'validated')
        .length,
  });

  setAffiliationCatalogProvider(() => ({
    products: catalogStore.products,
    services: catalogStore.services,
    plans: getPlans(false),
  }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.get('/api/supabase-status', async (req, res) => {
    const { url: supabaseUrl, anonKey: supabaseAnonKey, configured } =
      resolveSupabaseServerConfig();
    const shouldProbe = req.query.probe === '1';
    const reachable = configured
      ? shouldProbe
        ? await isSupabaseServerReachable(supabaseUrl, supabaseAnonKey)
        : true
      : false;
    res.set('Cache-Control', 'no-store');
    res.json({
      configured,
      reachable,
      ...(configured && supabaseUrl && supabaseAnonKey
        ? { publicConfig: { url: supabaseUrl, anonKey: supabaseAnonKey } }
        : {}),
    });
  });

  // Dynamic Catalog endpoints (synced with Admin additions/edits/deletions)
  app.get('/api/products', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ items: catalogStore.products });
  });

  app.put('/api/products', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const items = req.body?.items;
    if (!Array.isArray(items)) {
      res.status(400).json({ ok: false, error: 'Invalid items array' });
      return;
    }

    const sanitizePreviewImageUrl = (raw: unknown): string | undefined => {
      const clean = String(raw || '').trim();
      if (!clean) return undefined;
      if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(clean)) {
        return clean;
      }
      return sanitizeHttpUrlServer(clean);
    };

    const sanitizedProducts = items.map((item: any) => {
      if (!item || typeof item !== 'object') return item;
      const safeVideoUrl = sanitizeHttpUrlServer(item.explanationVideoUrl);
      const safeExternalPaymentUrl = sanitizeHttpUrlServer(item.externalPaymentUrl);
      const safeAdditionalImages = Array.isArray(item.additionalImages)
        ? Array.from(
            new Set(
              item.additionalImages
                .map((img: unknown) => sanitizePreviewImageUrl(img))
                .filter((u: string | undefined): u is string => Boolean(u))
            )
          ).slice(0, 15)
        : undefined;
      const safeFiles = Array.isArray(item.files)
        ? item.files
            .map((f: any, idx: number) => {
              if (!f || typeof f !== 'object') return null;
              const filePath = String(f.filePath || '').trim().slice(0, 400);
              const fileName = String(f.fileName || `fichier-${idx + 1}`).trim().slice(0, 200);
              const rawFileUrl = String(f.fileUrl || '').trim();
              const fileUrl =
                rawFileUrl.startsWith('data:')
                  ? rawFileUrl
                  : sanitizeHttpUrlServer(rawFileUrl);
              if (!filePath && !fileUrl) return null;
              return {
                id: String(f.id || `file-${idx + 1}`).slice(0, 100),
                fileName,
                filePath: filePath || `products/${item.id}/${fileName}`,
                ...(fileUrl ? { fileUrl } : {}),
                ...(Number(f.fileSize) > 0 ? { fileSize: Number(f.fileSize) } : {}),
                ...(f.mimeType ? { mimeType: String(f.mimeType).slice(0, 120) } : {}),
              };
            })
            .filter((f: any): f is NonNullable<typeof f> => Boolean(f))
            .slice(0, 30)
        : undefined;
      const rawPages = Array.isArray(item.previewPages) ? item.previewPages : [];
      const seenPageNums = new Set<number>();
      const safePreviewPages = rawPages
        .map((page: any, idx: number) => {
          if (!page || typeof page !== 'object') return null;
          const rawNum = Number(page.pageNumber) || idx + 1;
          const pageNum = rawNum === 1 || rawNum === 2 || rawNum === 3 ? rawNum : null;
          if (!pageNum || seenPageNums.has(pageNum)) return null;
          seenPageNums.add(pageNum);
          const title = String(page.title || '').trim().slice(0, 160);
          const content = String(page.content || '').trim().slice(0, 5000);
          const imageUrl = sanitizePreviewImageUrl(page.imageUrl);
          if (!title && !content && !imageUrl) return null;
          return {
            pageNumber: pageNum as 1 | 2 | 3,
            ...(title ? { title } : {}),
            ...(content ? { content } : {}),
            ...(imageUrl ? { imageUrl } : {}),
          };
        })
        .filter((p: any): p is NonNullable<typeof p> => Boolean(p))
        .sort((a: any, b: any) => a.pageNumber - b.pageNumber)
        .slice(0, 3);

      const rawOriginal = Number(item.originalPrice);
      const safeOriginalPrice =
        Number.isFinite(rawOriginal) && rawOriginal > 0 ? Math.round(rawOriginal) : undefined;
      const safePreviewMediaUrl = sanitizeHttpUrlServer(item.previewMediaUrl);
      return {
        ...item,
        originalPrice: safeOriginalPrice,
        additionalImages: safeAdditionalImages && safeAdditionalImages.length > 0 ? safeAdditionalImages : undefined,
        files: safeFiles && safeFiles.length > 0 ? safeFiles : undefined,
        explanationVideoUrl: safeVideoUrl,
        previewMediaUrl: safePreviewMediaUrl,
        certificateEnabled: Boolean(item.certificateEnabled),
        certificateTitle: item.certificateTitle ? String(item.certificateTitle).trim().slice(0, 140) : undefined,
        externalPaymentUrl: safeExternalPaymentUrl,
        previewPages: safePreviewPages.length > 0 ? safePreviewPages : undefined,
      };
    });

    catalogStore = { ...catalogStore, products: sanitizedProducts };
    writeCatalogStore(catalogStore);
    res.json({ ok: true, items: catalogStore.products });
  });

  app.get('/api/services', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ items: catalogStore.services });
  });

  app.put('/api/services', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const items = req.body?.items;
    if (!Array.isArray(items)) {
      res.status(400).json({ ok: false, error: 'Invalid items array' });
      return;
    }
    const sanitizedServices = items.map((item: any) => {
      if (!item || typeof item !== 'object') return item;
      const safeWa = sanitizeHttpUrlServer(item.whatsappGroupLink);
      const safeExternalPaymentUrl = sanitizeHttpUrlServer(item.externalPaymentUrl);
      const rawOriginal = Number(item.originalPrice);
      const safeOriginalPrice =
        Number.isFinite(rawOriginal) && rawOriginal > 0 ? Math.round(rawOriginal) : undefined;
      return {
        ...item,
        originalPrice: safeOriginalPrice,
        whatsappGroupLink: safeWa,
        certificateEnabled: Boolean(item.certificateEnabled),
        certificateTitle: item.certificateTitle ? String(item.certificateTitle).trim().slice(0, 140) : undefined,
        externalPaymentUrl: safeExternalPaymentUrl,
      };
    });
    catalogStore = { ...catalogStore, services: sanitizedServices };
    writeCatalogStore(catalogStore);
    res.json({ ok: true, items: catalogStore.services });
  });

  // ── Avis vérifiés ──────────────────────────────────────────────────────────
  app.get('/api/reviews', (req, res) => {
    const adminEmail = String(req.query?.adminEmail || '').trim().toLowerCase();
    const includeHidden = req.query?.includeHidden === '1' && adminEmail === 'petitsandrino1@gmail.com';
    const targetType =
      req.query?.targetType === 'product' || req.query?.targetType === 'service'
        ? req.query.targetType
        : undefined;
    const targetId = req.query?.targetId ? String(req.query.targetId) : undefined;
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, items: listReviews({ targetType, targetId, includeHidden }) });
  });

  app.post('/api/reviews', (req, res) => {
    const { targetType, targetId, userId, userName, rating, comment, verifiedPurchase } = req.body || {};
    if ((targetType !== 'product' && targetType !== 'service') || !targetId || !userId || !String(comment || '').trim()) {
      res.status(400).json({ ok: false, error: 'Champs de l’avis incomplets.' });
      return;
    }
    const item = addReview({
      targetType,
      targetId: String(targetId),
      userId: String(userId),
      userName: String(userName || 'Client vérifié'),
      rating: Number(rating) || 5,
      comment: String(comment),
      verifiedPurchase: Boolean(verifiedPurchase),
    });
    res.json({ ok: true, item, allItems: listReviews({ includeHidden: true }) });
  });

  app.patch('/api/reviews/:id', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const status = req.body?.status === 'hidden' ? 'hidden' : 'approved';
    const updated = setReviewStatus(req.params.id, status);
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Avis introuvable.' });
      return;
    }
    res.json({ ok: true, item: updated, allItems: listReviews({ includeHidden: true }) });
  });

  app.delete('/api/reviews/:id', (req, res) => {
    const adminEmail = String(req.query?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    deleteReview(req.params.id);
    res.json({ ok: true, allItems: listReviews({ includeHidden: true }) });
  });

  // ── Codes promo & ventes flash ─────────────────────────────────────────────
  app.get('/api/promo-codes', (req, res) => {
    const adminEmail = String(req.query?.adminEmail || '').trim().toLowerCase();
    const includeInactive = req.query?.includeInactive === '1' && adminEmail === 'petitsandrino1@gmail.com';
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, items: listPromoCodes(includeInactive) });
  });

  app.post('/api/promo-codes/validate', (req, res) => {
    const result = validatePromoCode(String(req.body?.code || ''), Number(req.body?.amount) || 0);
    res.json(result);
  });

  app.post('/api/promo-codes', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const item = upsertPromoCode(req.body || {});
      res.json({ ok: true, item, allItems: listPromoCodes(true) });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Code promo invalide.' });
    }
  });

  app.post('/api/promo-codes/consume', (req, res) => {
    incrementPromoUsage(String(req.body?.code || ''));
    res.json({ ok: true });
  });

  app.delete('/api/promo-codes/:id', (req, res) => {
    const adminEmail = String(req.query?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    deletePromoCode(req.params.id);
    res.json({ ok: true, allItems: listPromoCodes(true) });
  });

  // ── Packs / Offres groupées ────────────────────────────────────────────────
  app.get('/api/bundles', (req, res) => {
    const includeInactive = req.query?.includeInactive === '1';
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, items: listBundles(includeInactive) });
  });

  app.post('/api/bundles', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const item = upsertBundle(req.body || {});
      res.json({ ok: true, item, allItems: listBundles(true) });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Pack invalide.' });
    }
  });

  app.delete('/api/bundles/:id', (req, res) => {
    const adminEmail = String(req.query?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    deleteBundle(req.params.id);
    res.json({ ok: true, allItems: listBundles(true) });
  });

  // ── Blog / Conseils gratuits ───────────────────────────────────────────────
  app.get('/api/blog', (req, res) => {
    const includeDrafts = req.query?.includeDrafts === '1';
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, items: listBlogArticles(includeDrafts) });
  });

  app.post('/api/blog', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const item = upsertBlogArticle(req.body || {});
      res.json({ ok: true, item, allItems: listBlogArticles(true) });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Article invalide.' });
    }
  });

  app.delete('/api/blog/:id', (req, res) => {
    const adminEmail = String(req.query?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    deleteBlogArticle(req.params.id);
    res.json({ ok: true, allItems: listBlogArticles(true) });
  });

  // ── Certificats / Attestations PDF ─────────────────────────────────────────
  app.post('/api/certificates/pdf', async (req, res) => {
    try {
      const { memberName, title, categoryLabel, orderNumber, completedDate } = req.body || {};
      const cleanTitle = String(title || '').trim();
      const cleanOrder = String(orderNumber || '').trim();
      if (!cleanTitle || !cleanOrder) {
        res.status(400).json({ ok: false, error: 'Informations d’attestation incomplètes.' });
        return;
      }
      const dateStr =
        completedDate && String(completedDate).trim()
          ? String(completedDate).trim()
          : new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
      const code = `SND-${cleanOrder.replace(/[^A-Z0-9]/gi, '').slice(-8).toUpperCase()}-${new Date().getFullYear()}`;
      const pdfBuf = await generateCertificatePdfBuffer({
        memberName: String(memberName || 'Membre SANDRINO').trim(),
        title: cleanTitle,
        categoryLabel: String(categoryLabel || 'Formation & Accompagnement SANDRINO').trim(),
        orderNumber: cleanOrder,
        completedDate: dateStr,
        verificationCode: code,
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="attestation-sandrino-${code}.pdf"`);
      res.send(pdfBuf);
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Erreur génération PDF.' });
    }
  });

  // SANDRINO DOCS Catalog endpoints
  app.get('/api/docs-catalog', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ catalog: catalogStore.docsCatalog });
  });

  app.put('/api/docs-catalog', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const catalog = req.body?.catalog;
    if (!catalog || !Array.isArray(catalog.categories) || !Array.isArray(catalog.templates)) {
      res.status(400).json({ ok: false, error: 'Invalid docs catalog payload' });
      return;
    }
    catalogStore = { ...catalogStore, docsCatalog: catalog };
    writeCatalogStore(catalogStore);
    recordAdminDocsAction({
      adminEmail,
      category: 'template',
      action: 'Mise à jour du catalogue et des champs de modèles SANDRINO DOCS',
      targetId: 'docs_catalog',
      targetLabel: `${catalog.categories.length} catégories · ${catalog.templates.length} modèles`,
      details: 'Modèles, descriptions, catégories ou champs du formulaire mis à jour',
    });
    res.json({ ok: true, catalog: catalogStore.docsCatalog });
  });

  // SANDRINO DOCS Member Drafts (strictly isolated per userId)
  app.get('/api/doc-drafts', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Missing userId' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    const items = draftsStore
      .filter((d) => d.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ items });
  });

  app.get('/api/doc-drafts/:id', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Missing userId' });
      return;
    }
    const found = draftsStore.find((d) => d.id === req.params.id);
    if (!found) {
      res.status(404).json({ ok: false, error: 'Brouillon introuvable' });
      return;
    }
    if (found.userId !== userId) {
      res.status(403).json({ ok: false, error: 'Accès non autorisé à ce document privé.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({ draft: found });
  });

  app.put('/api/doc-drafts/:id', (req, res) => {
    const draft = req.body?.draft as DocDraft | undefined;
    if (!draft || !draft.id || !draft.userId || !draft.templateId) {
      res.status(400).json({ ok: false, error: 'Invalid draft payload' });
      return;
    }
    if (draft.id !== req.params.id) {
      res.status(400).json({ ok: false, error: 'Draft ID mismatch' });
      return;
    }
    const existing = draftsStore.find((d) => d.id === req.params.id);
    if (existing && existing.userId !== draft.userId) {
      res.status(403).json({ ok: false, error: 'Modification non autorisée sur ce document privé.' });
      return;
    }

    draftsStore = existing
      ? draftsStore.map((d) => (d.id === draft.id ? draft : d))
      : [draft, ...draftsStore];
    writeDraftsStore(draftsStore);

    const draftLabel = draft.customTitle?.trim() || draft.templateName;
    if (!existing) {
      recordDocActivity({
        userId: draft.userId,
        userEmail: draft.userEmail,
        action: 'create_draft',
        targetType: 'draft',
        targetId: draft.id,
        documentName: draftLabel,
        templateId: draft.templateId,
        templateName: draft.templateName,
        categoryName: draft.categoryName,
        details: `Brouillon initialisé (${draft.templateName})`,
      });
    } else if (
      draft.customTitle !== undefined &&
      draft.customTitle.trim() !== (existing.customTitle || existing.templateName).trim()
    ) {
      recordDocActivity({
        userId: draft.userId,
        userEmail: draft.userEmail,
        action: 'rename',
        targetType: 'draft',
        targetId: draft.id,
        documentName: draftLabel,
        templateId: draft.templateId,
        templateName: draft.templateName,
        categoryName: draft.categoryName,
        details: `Renommé depuis « ${existing.customTitle || existing.templateName} »`,
      });
    } else if (req.body?.trackActivity !== false) {
      recordDocActivity({
        userId: draft.userId,
        userEmail: draft.userEmail,
        action: 'edit',
        targetType: 'draft',
        targetId: draft.id,
        documentName: draftLabel,
        templateId: draft.templateId,
        templateName: draft.templateName,
        categoryName: draft.categoryName,
        details: 'Mise à jour du formulaire enregistré',
      });
    }

    res.json({ ok: true, draft });
  });

  app.delete('/api/doc-drafts/:id', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Missing userId' });
      return;
    }
    const existing = draftsStore.find((d) => d.id === req.params.id);
    if (!existing) {
      res.json({ ok: true });
      return;
    }
    if (existing.userId !== userId) {
      res.status(403).json({ ok: false, error: 'Suppression non autorisée sur ce document privé.' });
      return;
    }
    draftsStore = draftsStore.filter((d) => d.id !== req.params.id);
    writeDraftsStore(draftsStore);

    recordDocActivity({
      userId,
      userEmail: existing.userEmail,
      action: 'delete',
      targetType: 'draft',
      targetId: existing.id,
      documentName: existing.customTitle || existing.templateName,
      templateId: existing.templateId,
      templateName: existing.templateName,
      categoryName: existing.categoryName,
      details: 'Brouillon supprimé par le membre',
    });

    res.json({ ok: true });
  });

  // SANDRINO DOCS — AI Status, Assistant & Document Generation (PARTIES 4 & 13)
  app.get('/api/docs-ai/status', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    const providers = getAiProvidersStatus();
    res.json(getPublicAiConfig(providers.any, { gemini: providers.gemini, groq: providers.groq }));
  });

  app.post('/api/docs-ai/generate', async (req, res) => {
    const {
      draftId,
      idempotencyKey,
      userId,
      userEmail,
      userName,
      templateId,
      templateName,
      categoryId,
      categoryName,
      sourceData,
      includeImages,
      customCoverDataUrl,
      maxTargetPages: requestedMaxPages,
    } = req.body || {};

    if (!userId || !templateId || !templateName || !sourceData || typeof sourceData !== 'object') {
      res.status(400).json({
        ok: false,
        errorCode: 'INVALID_REQUEST',
        error: 'Informations de génération incomplètes.',
      });
      return;
    }

    if (!isAiFeatureEnabled('generation')) {
      res.status(403).json({
        ok: false,
        errorCode: 'FEATURE_DISABLED',
        error: "La génération automatique de documents par IA est temporairement désactivée par l'administration.",
      });
      return;
    }

    // Deduplication: return existing document if already generated for same idempotencyKey & userId
    if (idempotencyKey) {
      const existing = generatedDocsStore.find(
        (d) => d.userId === userId && d.idempotencyKey === idempotencyKey
      );
      if (existing) {
        const creditSummary = buildMemberCreditSummary(userId, userEmail, userName);
        res.json({ ok: true, document: existing, deduplicated: true, creditSummary });
        return;
      }
    }

    const now = new Date().toISOString();
    const startedMs = Date.now();
    const cfg = getAiConfig();
    const creditsPerPage = getCreditsPerPage();

    await hydrateCreditsFromSupabaseForReq(req, userEmail, userName);

    // Vérification d'éligibilité & solde minimum (1 page) AVANT limitation de fréquence & appel IA
    const eligibility = checkEligibilityForGeneration({
      userId,
      userEmail,
      userName,
      requiredCredits: creditsPerPage,
    });

    if (!eligibility.allowed) {
      const statusCode = eligibility.errorCode === 'NO_CREDITS' ? 402 : 403;
      res.status(statusCode).json({
        ok: false,
        errorCode: eligibility.errorCode,
        error: eligibility.errorMessage,
        creditSummary: eligibility.summary,
      });
      return;
    }

    const creditsAvail = eligibility.summary.account.creditsAvailable;
    const maxAffordablePages = calculateMaxAffordablePages(creditsAvail, creditsPerPage);
    const docVisualFamilyPreview = inferDocVisualFamily(templateId, categoryId || '');
    const explicitRequestedPages =
      typeof requestedMaxPages === 'number' && requestedMaxPages >= 1
        ? Math.min(MAX_DOCUMENT_PAGES, Math.floor(requestedMaxPages))
        : null;

    if (explicitRequestedPages !== null) {
      const explicitRequiredCredits = calculateCreditsForPageCount(
        explicitRequestedPages,
        creditsPerPage
      );
      if (explicitRequiredCredits > creditsAvail) {
        res.status(402).json({
          ok: false,
          errorCode: 'PAGE_CREDITS_EXCEEDED',
          error: `Un document de ${explicitRequestedPages} pages nécessite ${explicitRequiredCredits} crédit(s) (${creditsPerPage} crédit(s) / tranche de 10 pages), mais ton solde disponible est de ${creditsAvail} crédit(s).`,
          requiredCredits: explicitRequiredCredits,
          creditSummary: eligibility.summary,
        });
        return;
      }
    }

    const defaultAutoPages = ['cv', 'facture'].includes(docVisualFamilyPreview)
      ? Math.min(3, maxAffordablePages)
      : Math.min(12, maxAffordablePages);
    const targetMaxPages = Math.min(
      explicitRequestedPages ?? defaultAutoPages,
      maxAffordablePages,
      MAX_DOCUMENT_PAGES
    );

    const rateCheck = checkAiRateLimitAndQuota({
      userId,
      promptSignature: `gen:${templateId}:${JSON.stringify(sourceData).slice(0, 120)}`,
    });
    if (!rateCheck.allowed) {
      res.status(429).json({
        ok: false,
        errorCode: rateCheck.errorCode,
        error: rateCheck.errorMessage,
      });
      return;
    }

    if (!acquireUserGenerationLock(userId)) {
      res.status(409).json({
        ok: false,
        errorCode: 'GENERATION_IN_PROGRESS',
        error:
          "Une génération de document est déjà en cours pour votre compte. Patientez quelques secondes avant d'en lancer une nouvelle.",
      });
      return;
    }

    try {
      if (!isAiProviderConfigured()) {
        const errorMsg =
          "Le service de génération par intelligence artificielle est momentanément indisponible. Aucun crédit n'a été déduit. Merci de réessayer plus tard ou de contacter l'assistance.";
        recordSystemError({
          category: 'ai',
          severity: 'warning',
          source: 'POST /api/docs-ai/generate',
          errorCode: 'AI_NOT_CONFIGURED',
          message: "Service IA non configuré côté serveur (GEMINI_API_KEY et GROQ_API_KEY absentes).",
          userId,
        });
        const logEntry: DocGenerationLog = {
          id: `genlog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          userId,
          userEmail,
          userName,
          templateId,
          templateName,
          categoryName: categoryName || 'SANDRINO DOCS',
          status: 'error',
          errorCode: 'AI_NOT_CONFIGURED',
          errorMessage: errorMsg,
          createdAt: now,
        };
        genLogsStore = [logEntry, ...genLogsStore].slice(0, 300);
        writeGenLogsStore(genLogsStore);

        recordAiHistory({
          userId,
          userEmail,
          userName,
          mode: 'document_generation',
          actionId: 'generation',
          actionLabel: `Génération : ${templateName}`,
          templateId,
          templateName,
          categoryName: categoryName || 'SANDRINO DOCS',
          promptSummary: `${templateName} (${categoryName || 'SANDRINO DOCS'})`,
          creditsConsumed: 0,
          status: 'error',
          errorCode: 'AI_NOT_CONFIGURED',
          errorMessage: errorMsg,
          modelUsed: cfg.activeModel,
          durationMs: Date.now() - startedMs,
        });

        addServerMemberNotification({
          userId,
          type: 'doc_failed',
          category: 'documents',
          title: `Échec de génération (${templateName})`,
          message: errorMsg,
        });
        addAdminNotification({
          type: 'doc_generation_error',
          title: `Erreur IA : ${templateName}`,
          message: `${userName || userEmail || userId} — ${errorMsg}`,
          targetUserId: userId,
          targetUserName: userName,
          targetUserEmail: userEmail,
          referenceId: logEntry.id,
        });

        res.status(503).json({
          ok: false,
          errorCode: 'AI_NOT_CONFIGURED',
          error: errorMsg,
          creditSummary: eligibility.summary,
        });
        return;
      }

      const aiResult = await generateDocumentWithGemini({
        templateId,
        templateName,
        categoryId: categoryId || '',
        categoryName: categoryName || 'SANDRINO DOCS',
        sourceData,
        maxTargetPages: targetMaxPages,
      });

      const docId = `gendoc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const defaultPresentation = getDefaultCustomizationForDoc(
        templateId,
        categoryId || '',
        docPresentationsStore,
        aiResult.content
      );

      const docFamily = inferDocVisualFamily(templateId, categoryId || '');
      const hasCustomCover =
        typeof customCoverDataUrl === 'string' &&
        /^data:image\/(png|jpeg|jpg|webp|gif|bmp);base64,/i.test(customCoverDataUrl.trim());
      const shouldGenerateImages =
        includeImages !== false &&
        cfg.enableSectionImages &&
        docFamily !== 'cv' &&
        docFamily !== 'facture';

      let customCoverImageRecord: ReturnType<typeof upsertCustomSectionImageFromDataUrl> | null =
        null;
      if (hasCustomCover) {
        try {
          customCoverImageRecord = upsertCustomSectionImageFromDataUrl({
            userId,
            generatedDocId: docId,
            sectionHeading: '__COVER__',
            sectionIndex: -1,
            caption: '',
            imageDataUrl: customCoverDataUrl.trim(),
          });
        } catch (covErr: any) {
          console.warn('[DOCS][CustomCover] Skipped invalid custom cover:', covErr?.message || covErr);
        }
      }

      const aiGeneratedImages = shouldGenerateImages
        ? await generateSectionImagesForDocument({
            userId,
            generatedDocId: docId,
            docTitle: aiResult.title,
            content: aiResult.content,
            accentColor: defaultPresentation.accentColor,
            maxImages: cfg.maxImagesPerDocument || 6,
            skipCoverImage: Boolean(customCoverImageRecord),
          }).catch((imgErr: any) => {
            console.warn('[DOCS][SectionImages] Skipped after error:', imgErr?.message || imgErr);
            return [];
          })
        : [];

      const sectionImages = customCoverImageRecord
        ? [
            customCoverImageRecord,
            ...aiGeneratedImages.filter((img) => !isCoverSectionImage(img)),
          ]
        : aiGeneratedImages;

      const resolvedIdemKey =
        idempotencyKey || `${userId}:${draftId || templateId}:${Date.now()}`;

      const doc: GeneratedDocument = {
        id: docId,
        draftId: draftId || `draft-${templateId}-${Date.now()}`,
        idempotencyKey: resolvedIdemKey,
        userId,
        userEmail,
        userName,
        templateId,
        templateName,
        categoryId: categoryId || '',
        categoryName: categoryName || 'SANDRINO DOCS',
        title: aiResult.title,
        sourceData,
        generatedContent: aiResult.content,
        disclaimerNote: aiResult.disclaimerNote,
        status: 'generated',
        modelUsed: aiResult.modelUsed,
        visualModelId: defaultPresentation.visualModelId,
        presentationSettings: defaultPresentation,
        sectionImages,
        createdAt: now,
        updatedAt: now,
      };

      const presentationModel =
        docPresentationsStore.find(
          (m) => m.id === (doc.presentationSettings?.visualModelId || doc.visualModelId)
        ) || null;

      const initialPdfMeta = await generateDocumentPdfBufferWithMeta({
        doc,
        presentationModel,
        pageFormat: 'A4',
      });
      let pageCount = initialPdfMeta.pageCount;
      let requiredCost = calculateCreditsForPageCount(pageCount, creditsPerPage);

      if (
        requiredCost > creditsAvail &&
        maxAffordablePages >= 1 &&
        pageCount <= maxAffordablePages + Math.max(3, Math.ceil(maxAffordablePages * 0.15))
      ) {
        const compactPresentation = {
          ...(doc.presentationSettings || defaultPresentation),
          fontSize: 'compact' as const,
          lineSpacing: 'compact' as const,
          margins: 'narrow' as const,
        };
        const compactDoc: GeneratedDocument = {
          ...doc,
          presentationSettings: compactPresentation,
        };
        const fittedMeta = await generateDocumentPdfBufferWithMeta({
          doc: compactDoc,
          presentationModel,
          pageFormat: 'A4',
        });
        const fittedCost = calculateCreditsForPageCount(fittedMeta.pageCount, creditsPerPage);
        if (fittedCost <= creditsAvail) {
          doc.presentationSettings = compactPresentation;
          pageCount = fittedMeta.pageCount;
          requiredCost = fittedCost;
        }
      }

      if (requiredCost > creditsAvail) {
        if (sectionImages.length > 0) {
          deleteImagesByIds(
            sectionImages.map((img) => img.id),
            userId
          );
        }
        const errorMsg = `Ce document généré comporte ${pageCount} page(s) (${requiredCost} crédit(s) requis — tarif : ${creditsPerPage} crédit(s) pour 1 à 10 pages, ${
          creditsPerPage * 2
        } pour 11 à 20 pages, ainsi de suite), mais ton solde disponible est de ${creditsAvail} crédit(s). Aucun crédit n'a été déduit.`;
        recordAiHistory({
          userId,
          userEmail,
          userName,
          mode: 'document_generation',
          actionId: 'generation',
          actionLabel: `Génération : ${templateName}`,
          templateId,
          templateName,
          categoryName: categoryName || 'SANDRINO DOCS',
          promptSummary: `${templateName} (${pageCount} pages)`,
          pageCount,
          imagesCount: 0,
          creditsConsumed: 0,
          status: 'error',
          errorCode: 'PAGE_CREDITS_EXCEEDED',
          errorMessage: errorMsg,
          modelUsed: aiResult.modelUsed,
          inputTokens: aiResult.inputTokens,
          outputTokens: aiResult.outputTokens,
          totalTokens: aiResult.totalTokens,
          estimatedCostUsd: aiResult.estimatedCostUsd,
          durationMs: Date.now() - startedMs,
        });
        res.status(402).json({
          ok: false,
          errorCode: 'PAGE_CREDITS_EXCEEDED',
          error: errorMsg,
          pageCount,
          requiredCredits: requiredCost,
          creditSummary: eligibility.summary,
        });
        return;
      }

      doc.pageCount = pageCount;
      doc.creditsConsumed = requiredCost;

      generatedDocsStore = [doc, ...generatedDocsStore];
      writeGeneratedDocsStore(generatedDocsStore);

      // Déduction atomique proportionnelle au nombre réel de pages UNIQUEMENT après succès
      const { amountDeducted, summary: localCreditSummary } = consumeCreditOnGenerationSuccess({
        userId,
        userEmail,
        userName,
        idempotencyKey: resolvedIdemKey,
        documentId: doc.id,
        documentTitle: doc.title,
        cost: requiredCost,
      });

      if (amountDeducted > 0) {
        await consumeCreditsInSupabaseForReq(req, {
          credits: amountDeducted,
          reason: `Génération IA : ${doc.title}`,
          docId: doc.id,
          docTitle: doc.title,
          userEmail,
          userName,
        });
      }
      const updatedCreditSummary =
        amountDeducted > 0
          ? buildMemberCreditSummary(userId, userEmail, userName)
          : localCreditSummary;

      const successLog: DocGenerationLog = {
        id: `genlog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        userId,
        userEmail,
        userName,
        templateId,
        templateName,
        categoryName: categoryName || 'SANDRINO DOCS',
        status: 'success',
        generatedDocId: doc.id,
        createdAt: now,
      };
      genLogsStore = [successLog, ...genLogsStore].slice(0, 300);
      writeGenLogsStore(genLogsStore);

      recordAiHistory({
        userId,
        userEmail,
        userName,
        mode: 'document_generation',
        actionId: 'generation',
        actionLabel: `Génération : ${templateName}`,
        templateId,
        templateName,
        categoryName: categoryName || 'SANDRINO DOCS',
        promptSummary: `${templateName} — ${Object.values(sourceData).filter((v) => typeof v === 'string' && v.trim()).slice(0, 3).join(' · ') || 'Formulaire guidé'}`,
        responsePreview: aiResult.content.slice(0, 200),
        generatedDocId: doc.id,
        pageCount,
        imagesCount: sectionImages.length,
        creditsConsumed: amountDeducted,
        status: 'success',
        modelUsed: aiResult.modelUsed,
        inputTokens: aiResult.inputTokens,
        outputTokens: aiResult.outputTokens,
        totalTokens: aiResult.totalTokens,
        estimatedCostUsd: aiResult.estimatedCostUsd,
        durationMs: Date.now() - startedMs,
      });

      recordDocActivity({
        userId,
        userEmail,
        userName,
        action: 'generate_success',
        targetType: 'generated_doc',
        targetId: doc.id,
        documentName: doc.title || doc.templateName,
        templateId: doc.templateId,
        templateName: doc.templateName,
        categoryName: doc.categoryName,
        details: `Document généré (${pageCount} page(s)${sectionImages.length > 0 ? `, ${sectionImages.length} illustration(s)` : ''})`,
      });

      addServerMemberNotification({
        userId,
        type: 'doc_generated',
        category: 'documents',
        title: `Document créé : ${doc.title || doc.templateName}`,
        message: `Votre document « ${doc.title || doc.templateName} » (${pageCount} page(s)) a été généré et sauvegardé dans votre espace membre.`,
        dedupeKey: `member:doc-gen:${doc.id}`,
      });

      if (amountDeducted > 0) {
        addServerMemberNotification({
          userId,
          type: 'credits_consumed',
          category: 'credits',
          title: `${amountDeducted} crédit${amountDeducted > 1 ? 's' : ''} consommé${amountDeducted > 1 ? 's' : ''}`,
          message: `${amountDeducted} crédit(s) utilisé(s) pour « ${doc.title || doc.templateName} » (${pageCount} page(s)). Solde restant : ${updatedCreditSummary.account.creditsAvailable} crédit(s).`,
          dedupeKey: `member:cred-use:${doc.id}`,
        });
      }

      evaluateMemberAlerts({
        account: updatedCreditSummary.account,
        emitMemberNotification: addServerMemberNotification,
      });

      const loyaltyEval = evaluateMemberLoyaltyProgress({
        userId,
        userEmail,
        userName,
        reason: 'document_generated',
      });
      const finalCreditSummary =
        loyaltyEval.newlyGrantedRules.length > 0 || loyaltyEval.tierUpgraded
          ? buildMemberCreditSummary(userId, userEmail, userName)
          : updatedCreditSummary;

      res.json({
        ok: true,
        document: doc,
        deduplicated: false,
        pageCount,
        creditsDeducted: amountDeducted,
        creditSummary: finalCreditSummary,
        loyaltyRewardsGranted: loyaltyEval.newlyGrantedRules,
      });
    } catch (err: any) {
      const errorCode = err?.code || 'AI_GENERATION_FAILED';
      const errorMsg =
        (err?.message || "Une erreur s'est produite lors de la génération automatique du document.") +
        " Aucun crédit n'a été déduit.";

      const errLog: DocGenerationLog = {
        id: `genlog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        userId,
        userEmail,
        userName,
        templateId,
        templateName,
        categoryName: categoryName || 'SANDRINO DOCS',
        status: 'error',
        errorCode,
        errorMessage: errorMsg,
        createdAt: now,
      };
      genLogsStore = [errLog, ...genLogsStore].slice(0, 300);
      writeGenLogsStore(genLogsStore);

      recordAiHistory({
        userId,
        userEmail,
        userName,
        mode: 'document_generation',
        actionId: 'generation',
        actionLabel: `Génération : ${templateName}`,
        templateId,
        templateName,
        categoryName: categoryName || 'SANDRINO DOCS',
        promptSummary: templateName,
        creditsConsumed: 0,
        status: 'error',
        errorCode,
        errorMessage: errorMsg,
        modelUsed: getAiConfig().activeModel,
        durationMs: Date.now() - startedMs,
      });

      addServerMemberNotification({
        userId,
        type: 'doc_failed',
        category: 'documents',
        title: `Échec de génération (${templateName})`,
        message: errorMsg,
      });
      addAdminNotification({
        type: 'doc_generation_error',
        title: `Erreur de génération (${templateName})`,
        message: `${userName || userEmail || userId} — [${errorCode}] ${errorMsg}`,
        targetUserId: userId,
        targetUserName: userName,
        targetUserEmail: userEmail,
        referenceId: errLog.id,
      });

      res.status(502).json({
        ok: false,
        errorCode,
        error: errorMsg,
      });
    } finally {
      releaseUserGenerationLock(userId);
    }
  });

  // SANDRINO DOCS PARTIE 13 — Génération intelligente libre à partir d'instructions françaises
  app.post('/api/docs-ai/prompt-document', async (req, res) => {
    const {
      idempotencyKey,
      userId,
      userEmail,
      userName,
      docTypeId,
      templateName,
      categoryId,
      categoryName,
      customTitle,
      prompt,
      tone,
      language,
      referenceText,
      referenceFile,
      includeImages,
      customCoverDataUrl,
      maxTargetPages: requestedMaxPages,
    } = req.body || {};

    const cleanUserId = String(userId || '').trim();
    const cleanPrompt = String(prompt || '').trim();
    const cleanTypeId = String(docTypeId || 'auto').trim();

    if (!cleanUserId || cleanPrompt.length < 10) {
      res.status(400).json({
        ok: false,
        errorCode: 'INVALID_REQUEST',
        error: 'Décris ton besoin en au moins 10 caractères pour générer un document.',
      });
      return;
    }

    const cfg = getAiConfig();
    if (!isAiFeatureEnabled('promptDocument')) {
      res.status(403).json({
        ok: false,
        errorCode: 'FEATURE_DISABLED',
        error: "La création intelligente libre par IA est temporairement désactivée par l'administration.",
      });
      return;
    }

    if (cleanPrompt.length > cfg.maxInputChars) {
      res.status(400).json({
        ok: false,
        errorCode: 'INPUT_TOO_LONG',
        error: `Tes instructions dépassent la limite autorisée (${cfg.maxInputChars} caractères).`,
      });
      return;
    }

    if (referenceFile && typeof referenceFile === 'object') {
      const allowedMimes = new Set([
        'image/png',
        'image/jpeg',
        'image/webp',
        'application/pdf',
      ]);
      if (!allowedMimes.has(String(referenceFile.mimeType || ''))) {
        res.status(400).json({
          ok: false,
          errorCode: 'INVALID_FILE_TYPE',
          error: 'Format de fichier joint non supporté (PDF, PNG, JPG, WEBP ou TXT uniquement).',
        });
        return;
      }
      const b64 = String(referenceFile.base64 || '');
      const estimatedBytes = Math.ceil((b64.length * 3) / 4);
      if (estimatedBytes > cfg.maxFileBytes) {
        res.status(400).json({
          ok: false,
          errorCode: 'FILE_TOO_LARGE',
          error: `Le fichier joint dépasse la limite autorisée (${Math.round(cfg.maxFileBytes / (1024 * 1024))} Mo).`,
        });
        return;
      }
    }

    if (idempotencyKey) {
      const existing = generatedDocsStore.find(
        (d) => d.userId === cleanUserId && d.idempotencyKey === idempotencyKey
      );
      if (existing) {
        const creditSummary = buildMemberCreditSummary(cleanUserId, userEmail, userName);
        res.json({ ok: true, document: existing, deduplicated: true, creditSummary });
        return;
      }
    }

    const startedMs = Date.now();
    const creditsPerPage = getCreditsPerPage();

    await hydrateCreditsFromSupabaseForReq(req, userEmail, userName);

    const eligibility = checkEligibilityForGeneration({
      userId: cleanUserId,
      userEmail,
      userName,
      requiredCredits: creditsPerPage,
    });

    if (!eligibility.allowed) {
      res.status(eligibility.errorCode === 'NO_CREDITS' ? 402 : 403).json({
        ok: false,
        errorCode: eligibility.errorCode,
        error: eligibility.errorMessage,
        creditSummary: eligibility.summary,
      });
      return;
    }

    const creditsAvail = eligibility.summary.account.creditsAvailable;
    const maxAffordablePages = calculateMaxAffordablePages(creditsAvail, creditsPerPage);
    const explicitRequestedPages =
      typeof requestedMaxPages === 'number' && requestedMaxPages >= 1
        ? Math.min(MAX_DOCUMENT_PAGES, Math.floor(requestedMaxPages))
        : null;

    if (explicitRequestedPages !== null) {
      const explicitRequiredCredits = calculateCreditsForPageCount(
        explicitRequestedPages,
        creditsPerPage
      );
      if (explicitRequiredCredits > creditsAvail) {
        res.status(402).json({
          ok: false,
          errorCode: 'PAGE_CREDITS_EXCEEDED',
          error: `Un document de ${explicitRequestedPages} pages nécessite ${explicitRequiredCredits} crédit(s) (${creditsPerPage} crédit(s) / tranche de 10 pages), mais ton solde disponible est de ${creditsAvail} crédit(s).`,
          requiredCredits: explicitRequiredCredits,
          creditSummary: eligibility.summary,
        });
        return;
      }
    }

    const promptPageMatch = cleanPrompt.match(/\b(\d{1,3})\s*pages?\b/i);
    const promptAskedPages = promptPageMatch ? Number(promptPageMatch[1]) : null;
    const promptVisualFamily = inferDocVisualFamily(
      cleanTypeId,
      typeof categoryId === 'string' ? categoryId : ''
    );
    const inferredAutoPages =
      promptAskedPages && promptAskedPages >= 1
        ? Math.min(MAX_DOCUMENT_PAGES, promptAskedPages)
        : ['cv', 'facture'].includes(promptVisualFamily)
        ? Math.min(3, maxAffordablePages)
        : Math.min(12, maxAffordablePages);

    const targetMaxPages = Math.min(
      explicitRequestedPages ?? inferredAutoPages,
      maxAffordablePages,
      MAX_DOCUMENT_PAGES
    );

    const rateCheck = checkAiRateLimitAndQuota({
      userId: cleanUserId,
      promptSignature: `promptdoc:${cleanTypeId}:${cleanPrompt.slice(0, 120)}`,
    });
    if (!rateCheck.allowed) {
      res.status(429).json({
        ok: false,
        errorCode: rateCheck.errorCode,
        error: rateCheck.errorMessage,
      });
      return;
    }

    if (!acquireUserGenerationLock(cleanUserId)) {
      res.status(409).json({
        ok: false,
        errorCode: 'GENERATION_IN_PROGRESS',
        error: 'Une génération IA est déjà en cours pour ton compte. Patientez quelques secondes.',
      });
      return;
    }

    try {
      if (!isAiProviderConfigured()) {
        const errMsg =
          "Le service d'intelligence artificielle est momentanément indisponible. Aucun crédit n'a été déduit. Merci de réessayer plus tard.";
        recordSystemError({
          category: 'ai',
          severity: 'warning',
          source: 'POST /api/docs-ai/prompt-document',
          errorCode: 'AI_NOT_CONFIGURED',
          message: "Service IA non configuré côté serveur (GEMINI_API_KEY et GROQ_API_KEY absentes).",
          userId: cleanUserId,
        });
        recordAiHistory({
          userId: cleanUserId,
          userEmail,
          userName,
          mode: 'prompt_document',
          actionId: 'promptDocument',
          actionLabel: `Création IA libre (${cleanTypeId})`,
          templateId: cleanTypeId,
          templateName: cleanTypeId,
          promptSummary: cleanPrompt,
          creditsConsumed: 0,
          status: 'error',
          errorCode: 'AI_NOT_CONFIGURED',
          errorMessage: errMsg,
          modelUsed: cfg.activeModel,
          durationMs: Date.now() - startedMs,
        });
        res.status(503).json({
          ok: false,
          errorCode: 'AI_NOT_CONFIGURED',
          error: errMsg,
          creditSummary: eligibility.summary,
        });
        return;
      }

      const aiResult = await generateDocumentFromPromptWithGemini({
        docTypeId: cleanTypeId,
        templateName: typeof templateName === 'string' ? templateName : undefined,
        categoryId: typeof categoryId === 'string' ? categoryId : undefined,
        categoryName: typeof categoryName === 'string' ? categoryName : undefined,
        customTitle,
        prompt: cleanPrompt,
        tone,
        language,
        referenceText,
        referenceFile:
          referenceFile && typeof referenceFile === 'object'
            ? {
                mimeType: String(referenceFile.mimeType || ''),
                base64: String(referenceFile.base64 || ''),
                fileName: String(referenceFile.fileName || referenceFile.name || 'piece-jointe'),
              }
            : undefined,
        maxTargetPages: targetMaxPages,
      });

      const docId = `gendoc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const defaultPresentation = getDefaultCustomizationForDoc(
        aiResult.templateId,
        aiResult.categoryId,
        docPresentationsStore,
        aiResult.content
      );

      const docFamily = inferDocVisualFamily(aiResult.templateId, aiResult.categoryId);
      const hasCustomCover =
        typeof customCoverDataUrl === 'string' &&
        /^data:image\/(png|jpeg|jpg|webp|gif|bmp);base64,/i.test(customCoverDataUrl.trim());
      const shouldGenerateImages =
        includeImages !== false &&
        cfg.enableSectionImages &&
        docFamily !== 'cv' &&
        docFamily !== 'facture';

      let customCoverImageRecord: ReturnType<typeof upsertCustomSectionImageFromDataUrl> | null =
        null;
      if (hasCustomCover) {
        try {
          customCoverImageRecord = upsertCustomSectionImageFromDataUrl({
            userId: cleanUserId,
            generatedDocId: docId,
            sectionHeading: '__COVER__',
            sectionIndex: -1,
            caption: '',
            imageDataUrl: customCoverDataUrl.trim(),
          });
        } catch (covErr: any) {
          console.warn('[DOCS][PromptCustomCover] Skipped invalid custom cover:', covErr?.message || covErr);
        }
      }

      const aiGeneratedImages = shouldGenerateImages
        ? await generateSectionImagesForDocument({
            userId: cleanUserId,
            generatedDocId: docId,
            docTitle: aiResult.title,
            content: aiResult.content,
            accentColor: defaultPresentation.accentColor,
            maxImages: cfg.maxImagesPerDocument || 6,
            skipCoverImage: Boolean(customCoverImageRecord),
          }).catch((imgErr: any) => {
            console.warn('[DOCS][PromptSectionImages] Skipped after error:', imgErr?.message || imgErr);
            return [];
          })
        : [];

      const sectionImages = customCoverImageRecord
        ? [
            customCoverImageRecord,
            ...aiGeneratedImages.filter((img) => !isCoverSectionImage(img)),
          ]
        : aiGeneratedImages;

      const resolvedIdemKey =
        idempotencyKey || `${cleanUserId}:prompt:${aiResult.templateId}:${Date.now()}`;
      const now = new Date().toISOString();

      const doc: GeneratedDocument = {
        id: docId,
        draftId: `prompt-${aiResult.templateId}-${Date.now()}`,
        idempotencyKey: resolvedIdemKey,
        userId: cleanUserId,
        userEmail,
        userName,
        templateId: aiResult.templateId,
        templateName: aiResult.templateName,
        categoryId: aiResult.categoryId,
        categoryName: aiResult.categoryName,
        title: aiResult.title,
        sourceData: {
          mode: 'assistant_prompt_document',
          prompt: cleanPrompt,
          tone: tone || cfg.defaultTone,
          language: language || cfg.defaultLanguage,
        },
        generatedContent: aiResult.content,
        disclaimerNote: aiResult.disclaimerNote,
        status: 'generated',
        modelUsed: aiResult.modelUsed,
        visualModelId: defaultPresentation.visualModelId,
        presentationSettings: defaultPresentation,
        sectionImages,
        createdAt: now,
        updatedAt: now,
      };

      const presentationModel =
        docPresentationsStore.find(
          (m) => m.id === (doc.presentationSettings?.visualModelId || doc.visualModelId)
        ) || null;

      const initialPdfMeta = await generateDocumentPdfBufferWithMeta({
        doc,
        presentationModel,
        pageFormat: 'A4',
      });
      let pageCount = initialPdfMeta.pageCount;
      let requiredCost = calculateCreditsForPageCount(pageCount, creditsPerPage);

      if (
        requiredCost > creditsAvail &&
        maxAffordablePages >= 1 &&
        pageCount <= maxAffordablePages + Math.max(3, Math.ceil(maxAffordablePages * 0.15))
      ) {
        const compactPresentation = {
          ...(doc.presentationSettings || defaultPresentation),
          fontSize: 'compact' as const,
          lineSpacing: 'compact' as const,
          margins: 'narrow' as const,
        };
        const compactDoc: GeneratedDocument = {
          ...doc,
          presentationSettings: compactPresentation,
        };
        const fittedMeta = await generateDocumentPdfBufferWithMeta({
          doc: compactDoc,
          presentationModel,
          pageFormat: 'A4',
        });
        const fittedCost = calculateCreditsForPageCount(fittedMeta.pageCount, creditsPerPage);
        if (fittedCost <= creditsAvail) {
          doc.presentationSettings = compactPresentation;
          pageCount = fittedMeta.pageCount;
          requiredCost = fittedCost;
        }
      }

      if (requiredCost > creditsAvail) {
        if (sectionImages.length > 0) {
          deleteImagesByIds(
            sectionImages.map((img) => img.id),
            cleanUserId
          );
        }
        const errMsg = `Ce document généré comporte ${pageCount} page(s) (${requiredCost} crédit(s) requis — tarif : ${creditsPerPage} crédit(s) pour 1 à 10 pages, ${
          creditsPerPage * 2
        } pour 11 à 20 pages, ainsi de suite), mais ton solde disponible est de ${creditsAvail} crédit(s). Aucun crédit n'a été déduit.`;
        recordAiHistory({
          userId: cleanUserId,
          userEmail,
          userName,
          mode: 'prompt_document',
          actionId: 'promptDocument',
          actionLabel: `Création IA : ${aiResult.templateName}`,
          templateId: aiResult.templateId,
          templateName: aiResult.templateName,
          categoryName: aiResult.categoryName,
          promptSummary: `${cleanPrompt} (${pageCount} pages)`,
          pageCount,
          imagesCount: 0,
          creditsConsumed: 0,
          status: 'error',
          errorCode: 'PAGE_CREDITS_EXCEEDED',
          errorMessage: errMsg,
          modelUsed: aiResult.modelUsed,
          inputTokens: aiResult.inputTokens,
          outputTokens: aiResult.outputTokens,
          totalTokens: aiResult.totalTokens,
          estimatedCostUsd: aiResult.estimatedCostUsd,
          durationMs: Date.now() - startedMs,
        });
        res.status(402).json({
          ok: false,
          errorCode: 'PAGE_CREDITS_EXCEEDED',
          error: errMsg,
          pageCount,
          requiredCredits: requiredCost,
          creditSummary: eligibility.summary,
        });
        return;
      }

      doc.pageCount = pageCount;
      doc.creditsConsumed = requiredCost;

      generatedDocsStore = [doc, ...generatedDocsStore];
      writeGeneratedDocsStore(generatedDocsStore);

      const { amountDeducted, summary: localCreditSummary } = consumeCreditOnGenerationSuccess({
        userId: cleanUserId,
        userEmail,
        userName,
        idempotencyKey: resolvedIdemKey,
        documentId: doc.id,
        documentTitle: doc.title,
        cost: requiredCost,
      });

      if (amountDeducted > 0) {
        await consumeCreditsInSupabaseForReq(req, {
          credits: amountDeducted,
          reason: `Création IA : ${doc.title}`,
          docId: doc.id,
          docTitle: doc.title,
          userEmail,
          userName,
        });
      }
      const updatedCreditSummary =
        amountDeducted > 0
          ? buildMemberCreditSummary(cleanUserId, userEmail, userName)
          : localCreditSummary;

      recordAiHistory({
        userId: cleanUserId,
        userEmail,
        userName,
        mode: 'prompt_document',
        actionId: 'promptDocument',
        actionLabel: `Création IA : ${aiResult.templateName}`,
        templateId: aiResult.templateId,
        templateName: aiResult.templateName,
        categoryName: aiResult.categoryName,
        promptSummary: cleanPrompt,
        responsePreview: aiResult.content.slice(0, 200),
        generatedDocId: doc.id,
        pageCount,
        imagesCount: sectionImages.length,
        creditsConsumed: amountDeducted,
        status: 'success',
        modelUsed: aiResult.modelUsed,
        inputTokens: aiResult.inputTokens,
        outputTokens: aiResult.outputTokens,
        totalTokens: aiResult.totalTokens,
        estimatedCostUsd: aiResult.estimatedCostUsd,
        durationMs: Date.now() - startedMs,
      });

      recordDocActivity({
        userId: cleanUserId,
        userEmail,
        userName,
        action: 'generate_success',
        targetType: 'generated_doc',
        targetId: doc.id,
        documentName: doc.title,
        templateId: doc.templateId,
        templateName: doc.templateName,
        categoryName: doc.categoryName,
        details: `Document créé avec vos idées (${pageCount} page(s)${sectionImages.length > 0 ? `, ${sectionImages.length} illustration(s)` : ''})`,
      });

      addServerMemberNotification({
        userId: cleanUserId,
        type: 'doc_generated',
        category: 'documents',
        title: `Document créé par l'Assistant IA : ${doc.title}`,
        message: `Votre document « ${doc.title} » (${pageCount} page(s)) a été généré et enregistré dans Mes documents.`,
        dedupeKey: `member:doc-gen:${doc.id}`,
      });

      if (amountDeducted > 0) {
        addServerMemberNotification({
          userId: cleanUserId,
          type: 'credits_consumed',
          category: 'credits',
          title: `${amountDeducted} crédit${amountDeducted > 1 ? 's' : ''} consommé${amountDeducted > 1 ? 's' : ''}`,
          message: `${amountDeducted} crédit(s) utilisé(s) pour « ${doc.title} » (${pageCount} page(s)). Solde restant : ${updatedCreditSummary.account.creditsAvailable} crédit(s).`,
          dedupeKey: `member:cred-use:${doc.id}`,
        });
      }

      const loyaltyEval = evaluateMemberLoyaltyProgress({
        userId: cleanUserId,
        userEmail,
        userName,
        reason: 'prompt_document_generated',
      });
      const finalCreditSummary =
        loyaltyEval.newlyGrantedRules.length > 0 || loyaltyEval.tierUpgraded
          ? buildMemberCreditSummary(cleanUserId, userEmail, userName)
          : updatedCreditSummary;

      res.json({
        ok: true,
        document: doc,
        pageCount,
        creditsDeducted: amountDeducted,
        creditSummary: finalCreditSummary,
        loyaltyRewardsGranted: loyaltyEval.newlyGrantedRules,
      });
    } catch (err: any) {
      const errorCode = err?.code || 'AI_GENERATION_FAILED';
      const errorMsg =
        (err?.message || "Erreur lors de la création intelligente par l'IA.") +
        " Aucun crédit n'a été déduit.";

      recordAiHistory({
        userId: cleanUserId,
        userEmail,
        userName,
        mode: 'prompt_document',
        actionId: 'promptDocument',
        actionLabel: `Création IA (${cleanTypeId})`,
        templateId: cleanTypeId,
        templateName: cleanTypeId,
        promptSummary: cleanPrompt,
        creditsConsumed: 0,
        status: 'error',
        errorCode,
        errorMessage: errorMsg,
        modelUsed: cfg.activeModel,
        durationMs: Date.now() - startedMs,
      });

      res.status(502).json({ ok: false, errorCode, error: errorMsg });
    } finally {
      releaseUserGenerationLock(cleanUserId);
    }
  });

  // SANDRINO DOCS PARTIE 13 — Assistant rédactionnel IA intégré (9 actions en français)
  app.post('/api/docs-ai/assist', async (req, res) => {
    const {
      idempotencyKey,
      userId,
      userEmail,
      userName,
      actionId,
      text,
      instructions,
      tone,
      targetLanguage,
      docId,
      docTitle,
    } = req.body || {};

    const cleanUserId = String(userId || '').trim();
    const cleanAction = String(actionId || '') as AiAssistantActionId;
    const cleanText = String(text || '').trim();

    const validActions = new Set<AiAssistantActionId>([
      'draft',
      'spellcheck',
      'improve',
      'rephrase',
      'outline',
      'structured_content',
      'tone',
      'summarize',
      'translate',
    ]);

    if (!cleanUserId || !validActions.has(cleanAction) || cleanText.length < 3) {
      res.status(400).json({
        ok: false,
        errorCode: 'INVALID_REQUEST',
        error: 'Action IA invalide ou texte trop court (minimum 3 caractères).',
      });
      return;
    }

    const cfg = getAiConfig();
    if (!isAiFeatureEnabled(cleanAction)) {
      res.status(403).json({
        ok: false,
        errorCode: 'FEATURE_DISABLED',
        error: "Cette fonctionnalité de l'assistant IA est temporairement désactivée par l'administration.",
      });
      return;
    }

    if (cleanText.length > cfg.maxInputChars) {
      res.status(400).json({
        ok: false,
        errorCode: 'INPUT_TOO_LONG',
        error: `Le texte dépasse la limite configurée (${cfg.maxInputChars} caractères).`,
      });
      return;
    }

    const startedMs = Date.now();
    const actionCost = getCreditCostForAssistantAction(cleanAction);

    await hydrateCreditsFromSupabaseForReq(req, userEmail, userName);

    const eligibility = checkEligibilityForGeneration({
      userId: cleanUserId,
      userEmail,
      userName,
      requiredCredits: actionCost,
    });

    if (!eligibility.allowed) {
      res.status(eligibility.errorCode === 'NO_CREDITS' ? 402 : 403).json({
        ok: false,
        errorCode: eligibility.errorCode,
        error: eligibility.errorMessage,
        creditSummary: eligibility.summary,
      });
      return;
    }

    const rateCheck = checkAiRateLimitAndQuota({
      userId: cleanUserId,
      promptSignature: `assist:${cleanAction}:${cleanText.slice(0, 120)}`,
    });
    if (!rateCheck.allowed) {
      res.status(429).json({
        ok: false,
        errorCode: rateCheck.errorCode,
        error: rateCheck.errorMessage,
      });
      return;
    }

    if (!acquireUserGenerationLock(cleanUserId)) {
      res.status(409).json({
        ok: false,
        errorCode: 'GENERATION_IN_PROGRESS',
        error: "Une opération IA est déjà en cours pour votre compte. Patientez quelques secondes.",
      });
      return;
    }

    try {

      if (!isAiProviderConfigured()) {
        const errMsg =
          "Le service d'intelligence artificielle est momentanément indisponible. Aucun crédit n'a été déduit.";
        recordSystemError({
          category: 'ai',
          severity: 'warning',
          source: 'POST /api/docs-ai/assist',
          errorCode: 'AI_NOT_CONFIGURED',
          message: "Service IA non configuré côté serveur (GEMINI_API_KEY et GROQ_API_KEY absentes).",
          userId: cleanUserId,
        });
        recordAiHistory({
          userId: cleanUserId,
          userEmail,
          userName,
          mode: 'assistant',
          actionId: cleanAction,
          actionLabel: `Assistant : ${cleanAction}`,
          generatedDocId: docId || undefined,
          promptSummary: `${cleanAction} — ${cleanText}`,
          creditsConsumed: 0,
          status: 'error',
          errorCode: 'AI_NOT_CONFIGURED',
          errorMessage: errMsg,
          modelUsed: cfg.activeModel,
          durationMs: Date.now() - startedMs,
        });
        res.status(503).json({
          ok: false,
          errorCode: 'AI_NOT_CONFIGURED',
          error: errMsg,
          creditSummary: eligibility.summary,
        });
        return;
      }

      const aiRes = await runAiAssistantWithGemini({
        actionId: cleanAction,
        text: cleanText,
        instructions,
        tone,
        targetLanguage,
        docTitle,
      });

      const resolvedIdemKey =
        idempotencyKey || `${cleanUserId}:assist:${cleanAction}:${Date.now()}`;

      const { amountDeducted, summary: localCreditSummary } = consumeCreditOnGenerationSuccess({
        userId: cleanUserId,
        userEmail,
        userName,
        idempotencyKey: resolvedIdemKey,
        documentId: docId || `assist-${Date.now()}`,
        documentTitle: docTitle || `Assistant IA (${cleanAction})`,
        cost: actionCost,
      });

      if (amountDeducted > 0) {
        await consumeCreditsInSupabaseForReq(req, {
          credits: amountDeducted,
          reason: `Assistant IA (${cleanAction})`,
          docId: docId || undefined,
          docTitle: docTitle || `Assistant IA (${cleanAction})`,
          userEmail,
          userName,
        });
      }
      const updatedCreditSummary =
        amountDeducted > 0
          ? buildMemberCreditSummary(cleanUserId, userEmail, userName)
          : localCreditSummary;

      const histEntry = recordAiHistory({
        userId: cleanUserId,
        userEmail,
        userName,
        mode: 'assistant',
        actionId: cleanAction,
        actionLabel: `Assistant : ${cleanAction}`,
        generatedDocId: docId || undefined,
        promptSummary: instructions ? `${instructions} | ${cleanText}` : cleanText,
        responsePreview: aiRes.resultText.slice(0, 200),
        creditsConsumed: amountDeducted,
        status: 'success',
        modelUsed: aiRes.modelUsed,
        inputTokens: aiRes.inputTokens,
        outputTokens: aiRes.outputTokens,
        totalTokens: aiRes.totalTokens,
        estimatedCostUsd: aiRes.estimatedCostUsd,
        durationMs: Date.now() - startedMs,
      });

      recordDocActivity({
        userId: cleanUserId,
        userEmail,
        userName,
        action: 'ai_assistant',
        targetType: 'ai_request',
        targetId: histEntry.id,
        documentName: docTitle || `Assistant (${cleanAction})`,
        details: `Action IA « ${cleanAction} » exécutée (${amountDeducted} crédit${amountDeducted > 1 ? 's' : ''})`,
      });

      res.json({
        ok: true,
        resultText: aiRes.resultText,
        modelUsed: aiRes.modelUsed,
        creditsDeducted: amountDeducted,
        creditSummary: updatedCreditSummary,
        historyEntry: histEntry,
      });
    } catch (err: any) {
      const errorCode = err?.code || 'AI_GENERATION_FAILED';
      const errorMsg =
        (err?.message || "Erreur lors du traitement par l'assistant IA.") +
        " Aucun crédit n'a été déduit.";

      recordAiHistory({
        userId: cleanUserId,
        userEmail,
        userName,
        mode: 'assistant',
        actionId: cleanAction,
        actionLabel: `Assistant : ${cleanAction}`,
        generatedDocId: docId || undefined,
        promptSummary: cleanText,
        creditsConsumed: 0,
        status: 'error',
        errorCode,
        errorMessage: errorMsg,
        modelUsed: cfg.activeModel,
        durationMs: Date.now() - startedMs,
      });

      res.status(502).json({ ok: false, errorCode, error: errorMsg });
    } finally {
      releaseUserGenerationLock(cleanUserId);
    }
  });

  // SANDRINO DOCS PARTIE 13 — Historique personnel des demandes IA (isolé par userId)
  app.get('/api/docs-ai/history', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, items: listMemberAiHistory(userId) });
  });

  // SANDRINO DOCS PARTIE 13 — Administration IA & Statistiques (Admin uniquement)
  app.get('/api/admin/docs-ai/config', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({
      ok: true,
      aiConfigured: isAiProviderConfigured(),
      config: getAiConfig(),
    });
  });

  app.put('/api/admin/docs-ai/config', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const updated = updateAiConfig(adminEmail, req.body?.config || {});
      recordAdminDocsAction({
        adminEmail,
        category: 'ai_config',
        action: 'Mise à jour de la configuration IA SANDRINO DOCS',
        targetId: 'ai_module_config',
        targetLabel: updated.activeModel,
        details: `Modèle ${updated.activeModel} · Thinking ${updated.thinkingLevel} · Limite ${updated.rateLimitPerMinute}/min`,
      });
      res.json({
        ok: true,
        aiConfigured: isAiProviderConfigured(),
        config: updated,
      });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Configuration invalide.' });
    }
  });

  app.get('/api/admin/docs-ai/stats', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({
      ok: true,
      ...getAdminAiStats(isAiProviderConfigured()),
    });
  });

  // Member Generated Documents (strictly isolated per userId)
  app.get('/api/generated-docs', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Missing userId' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    const items = generatedDocsStore
      .filter((d) => d.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ items });
  });

  app.get('/api/generated-docs/:id', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Missing userId' });
      return;
    }
    const found = generatedDocsStore.find((d) => d.id === req.params.id);
    if (!found) {
      res.status(404).json({ ok: false, error: 'Document généré introuvable' });
      return;
    }
    if (found.userId !== userId) {
      res.status(403).json({ ok: false, error: 'Accès non autorisé à ce document privé.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({ document: found });
  });

  app.put('/api/generated-docs/:id', (req, res) => {
    const {
      userId,
      title,
      generatedContent,
      visualModelId,
      presentationSettings,
    } = req.body || {};

    const cleanUserId = String(userId || '').trim();
    if (!cleanUserId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }

    const existing = resolveAuthoritativeGeneratedDoc(
      req.params.id,
      cleanUserId,
      req.body?.documentSnapshot
    );
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Document généré introuvable.' });
      return;
    }
    if (existing.userId !== cleanUserId) {
      res.status(403).json({
        ok: false,
        error: 'Modification non autorisée sur ce document privé.',
      });
      return;
    }

    const cleanTitle = typeof title === 'string' && title.trim() ? title.trim() : existing.title;
    const isRenameAction =
      req.body?.action === 'rename' ||
      (cleanTitle !== existing.title &&
        generatedContent === undefined &&
        visualModelId === undefined &&
        presentationSettings === undefined);

    const updatedDoc: GeneratedDocument = {
      ...existing,
      title: cleanTitle,
      generatedContent:
        typeof generatedContent === 'string' ? generatedContent : existing.generatedContent,
      visualModelId:
        typeof visualModelId === 'string' && visualModelId
          ? visualModelId
          : existing.visualModelId,
      presentationSettings:
        presentationSettings && typeof presentationSettings === 'object'
          ? presentationSettings
          : existing.presentationSettings,
      updatedAt: new Date().toISOString(),
    };

    generatedDocsStore = generatedDocsStore.map((d) =>
      d.id === updatedDoc.id ? updatedDoc : d
    );
    writeGeneratedDocsStore(generatedDocsStore);

    // Synchroniser documentName sur les exports PDF liés si le document a été renommé
    if (cleanTitle !== existing.title) {
      let pdfChanged = false;
      pdfExportsStore = pdfExportsStore.map((rec) => {
        if (rec.generatedDocId === updatedDoc.id && rec.userId === cleanUserId) {
          pdfChanged = true;
          return {
            ...rec,
            documentName: cleanTitle,
            docUpdatedAt: updatedDoc.updatedAt,
          };
        }
        return rec;
      });
      if (pdfChanged) writePdfExportsStore(pdfExportsStore);
    }

    recordDocActivity({
      userId: cleanUserId,
      userEmail: updatedDoc.userEmail,
      userName: updatedDoc.userName,
      action: isRenameAction ? 'rename' : 'edit',
      targetType: 'generated_doc',
      targetId: updatedDoc.id,
      documentName: updatedDoc.title || updatedDoc.templateName,
      templateId: updatedDoc.templateId,
      templateName: updatedDoc.templateName,
      categoryName: updatedDoc.categoryName,
      details: isRenameAction
        ? `Renommé depuis « ${existing.title} »`
        : 'Contenu ou mise en page enregistré(e)',
    });

    res.json({ ok: true, document: updatedDoc });
  });

  app.delete('/api/generated-docs/:id', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Missing userId' });
      return;
    }
    const existing = generatedDocsStore.find((d) => d.id === req.params.id);
    if (!existing) {
      res.json({ ok: true, deletedPdfCount: 0 });
      return;
    }
    if (existing.userId !== userId) {
      res.status(403).json({ ok: false, error: 'Suppression non autorisée sur ce document privé.' });
      return;
    }

    // Supprimer également les fichiers PDF associés sur le disque et leurs métadonnées
    const linkedPdfs = pdfExportsStore.filter(
      (r) => r.generatedDocId === existing.id && r.userId === userId
    );
    for (const rec of linkedPdfs) {
      const absPath = resolvePrivatePdfPath(rec.storagePath);
      if (absPath && fs.existsSync(absPath)) {
        try {
          fs.unlinkSync(absPath);
        } catch {
          // non-fatal
        }
      }
    }
    if (linkedPdfs.length > 0) {
      pdfExportsStore = pdfExportsStore.filter(
        (r) => !(r.generatedDocId === existing.id && r.userId === userId)
      );
      writePdfExportsStore(pdfExportsStore);
    }

    deleteExtraExportsForDoc(existing.id, userId);
    deleteImagesForDoc(existing.id, userId);

    generatedDocsStore = generatedDocsStore.filter((d) => d.id !== req.params.id);
    writeGeneratedDocsStore(generatedDocsStore);

    recordDocActivity({
      userId,
      userEmail: existing.userEmail,
      userName: existing.userName,
      action: 'delete',
      targetType: 'generated_doc',
      targetId: existing.id,
      documentName: existing.title || existing.templateName,
      templateId: existing.templateId,
      templateName: existing.templateName,
      categoryName: existing.categoryName,
      details:
        linkedPdfs.length > 0
          ? `Document et ${linkedPdfs.length} fichier(s) PDF associé(s) supprimés`
          : 'Document supprimé définitivement',
    });

    res.json({
      ok: true,
      deletedPdfCount: linkedPdfs.length,
      deletedPdfIds: linkedPdfs.map((r) => r.id),
      deletedStoragePaths: linkedPdfs.map((r) => r.storagePath),
    });
  });

  // Images vectorielles rasterisées associées aux parties d'un document (contrôle propriétaire strict)
  app.get('/api/doc-images/:imageId', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    const result = getAuthorizedDocImage(req.params.imageId, userId);
    if (result.status !== 200 || !result.buffer || !result.record) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.setHeader('Content-Type', result.record.mimeType || 'image/png');
    res.setHeader('Content-Length', String(result.buffer.length));
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(result.buffer);
  });

  // Upload / Collage direct d'une image par le membre avant téléchargement (couverture ou partie ##)
  app.post('/api/generated-docs/:id/images/upload', (req, res) => {
    const cleanUserId = String(req.body?.userId || '').trim();
    const sectionHeading = String(req.body?.sectionHeading || '').trim();
    const sectionIndex = Number(req.body?.sectionIndex ?? -1);
    const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim() : undefined;
    const imageDataUrl = String(req.body?.imageDataUrl || '').trim();

    if (!cleanUserId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    const existing = resolveAuthoritativeGeneratedDoc(
      req.params.id,
      cleanUserId,
      req.body?.documentSnapshot
    );
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Document introuvable.' });
      return;
    }
    if (existing.userId !== cleanUserId) {
      res.status(403).json({ ok: false, error: 'Accès non autorisé à ce document privé.' });
      return;
    }
    if (!sectionHeading || !imageDataUrl) {
      res.status(400).json({ ok: false, error: 'Emplacement et image requis.' });
      return;
    }

    try {
      const savedImg = upsertCustomSectionImageFromDataUrl({
        userId: cleanUserId,
        generatedDocId: existing.id,
        sectionHeading,
        sectionIndex: Number.isFinite(sectionIndex) ? sectionIndex : -1,
        caption,
        imageDataUrl,
      });

      const currentImages = Array.isArray(existing.sectionImages) ? existing.sectionImages : [];
      const isCoverSlot = isCoverSectionImage(savedImg);
      const removedImages = currentImages.filter((img) =>
        isCoverSlot
          ? isCoverSectionImage(img)
          : img.sectionHeading.toLowerCase() === savedImg.sectionHeading.toLowerCase() ||
            (savedImg.sectionIndex >= 0 && img.sectionIndex === savedImg.sectionIndex)
      );
      if (removedImages.length > 0) {
        deleteImagesByIds(
          removedImages.map((img) => img.id),
          cleanUserId
        );
      }
      const removedIdSet = new Set(removedImages.map((img) => img.id));
      const nextImages = [
        ...currentImages.filter((img) => !removedIdSet.has(img.id)),
        savedImg,
      ].sort((a, b) => a.sectionIndex - b.sectionIndex);

      const updatedDoc: GeneratedDocument = {
        ...existing,
        sectionImages: nextImages,
        presentationSettings: existing.presentationSettings
          ? { ...existing.presentationSettings, includeSectionImages: true }
          : existing.presentationSettings,
        updatedAt: new Date().toISOString(),
      };

      generatedDocsStore = generatedDocsStore.map((d) =>
        d.id === updatedDoc.id ? updatedDoc : d
      );
      writeGeneratedDocsStore(generatedDocsStore);

      res.json({ ok: true, image: savedImg, document: updatedDoc });
    } catch (err: any) {
      res.status(400).json({
        ok: false,
        error: err?.message || "Impossible d'enregistrer cette image.",
      });
    }
  });

  // Génération réelle d'une image par l'IA pour un emplacement précis (couverture ou section)
  app.post('/api/generated-docs/:id/images/regenerate', async (req, res) => {
    const cleanUserId = String(req.body?.userId || '').trim();
    const sectionHeading = String(req.body?.sectionHeading || '').trim();
    const sectionIndex = Number(req.body?.sectionIndex ?? -1);
    const excerpt = typeof req.body?.excerpt === 'string' ? req.body.excerpt : undefined;
    const bullets = Array.isArray(req.body?.bullets)
      ? req.body.bullets.map((b: unknown) => String(b)).slice(0, 8)
      : [];

    if (!cleanUserId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    const existing = resolveAuthoritativeGeneratedDoc(
      req.params.id,
      cleanUserId,
      req.body?.documentSnapshot
    );
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Document introuvable.' });
      return;
    }
    if (existing.userId !== cleanUserId) {
      res.status(403).json({ ok: false, error: 'Accès non autorisé à ce document privé.' });
      return;
    }
    if (!sectionHeading) {
      res.status(400).json({ ok: false, error: 'Emplacement cible requis.' });
      return;
    }
    if (!isGeminiConfigured()) {
      res.status(503).json({
        ok: false,
        error:
          'Le moteur Gemini Image n’est pas configuré. Importez ou collez votre propre image PNG/JPG/WEBP directement.',
      });
      return;
    }

    try {
      const savedImg = await generateSingleRealImageForSlot({
        userId: cleanUserId,
        generatedDocId: existing.id,
        docTitle: existing.title || existing.templateName,
        sectionHeading,
        sectionIndex: Number.isFinite(sectionIndex) ? sectionIndex : -1,
        excerpt,
        bullets,
        accentColor: existing.presentationSettings?.accentColor,
      });

      if (!savedImg) {
        res.status(502).json({
          ok: false,
          error:
            'L’IA n’a pas pu générer cette image pour le moment ; importez ou collez votre propre image PNG/JPG ci-dessous.',
        });
        return;
      }

      const currentImages = Array.isArray(existing.sectionImages) ? existing.sectionImages : [];
      const isCoverSlot = isCoverSectionImage(savedImg);
      const removedImages = currentImages.filter((img) =>
        isCoverSlot
          ? isCoverSectionImage(img)
          : img.sectionHeading.toLowerCase() === savedImg.sectionHeading.toLowerCase() ||
            (savedImg.sectionIndex >= 0 && img.sectionIndex === savedImg.sectionIndex)
      );
      if (removedImages.length > 0) {
        deleteImagesByIds(
          removedImages.map((img) => img.id),
          cleanUserId
        );
      }
      const removedIdSet = new Set(removedImages.map((img) => img.id));
      const nextImages = [
        ...currentImages.filter((img) => !removedIdSet.has(img.id)),
        savedImg,
      ].sort((a, b) => a.sectionIndex - b.sectionIndex);

      const updatedDoc: GeneratedDocument = {
        ...existing,
        sectionImages: nextImages,
        presentationSettings: existing.presentationSettings
          ? { ...existing.presentationSettings, includeSectionImages: true }
          : existing.presentationSettings,
        updatedAt: new Date().toISOString(),
      };

      generatedDocsStore = generatedDocsStore.map((d) =>
        d.id === updatedDoc.id ? updatedDoc : d
      );
      writeGeneratedDocsStore(generatedDocsStore);

      res.json({ ok: true, image: savedImg, document: updatedDoc });
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        error:
          err?.message ||
          'L’IA n’a pas pu générer cette image pour le moment ; importez ou collez votre propre image PNG/JPG ci-dessous.',
      });
    }
  });

  // Suppression d'une image de document par le membre propriétaire
  app.delete('/api/generated-docs/:id/images/:imageId', (req, res) => {
    const cleanUserId = String(req.query.userId || req.body?.userId || '').trim();
    if (!cleanUserId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    const existing = resolveAuthoritativeGeneratedDoc(
      req.params.id,
      cleanUserId,
      req.body?.documentSnapshot
    );
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Document introuvable.' });
      return;
    }
    if (existing.userId !== cleanUserId) {
      res.status(403).json({ ok: false, error: 'Accès non autorisé à ce document privé.' });
      return;
    }

    deleteImagesByIds([req.params.imageId], cleanUserId);

    const nextImages = (existing.sectionImages || []).filter(
      (img) => img.id !== req.params.imageId
    );
    const updatedDoc: GeneratedDocument = {
      ...existing,
      sectionImages: nextImages,
      updatedAt: new Date().toISOString(),
    };
    generatedDocsStore = generatedDocsStore.map((d) =>
      d.id === updatedDoc.id ? updatedDoc : d
    );
    writeGeneratedDocsStore(generatedDocsStore);

    res.json({ ok: true, document: updatedDoc });
  });

  // Visual Presentation Models (PARTIE 5)
  app.get('/api/doc-presentations', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ models: docPresentationsStore });
  });

  app.put('/api/doc-presentations', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const models = req.body?.models;
    if (!Array.isArray(models)) {
      res.status(400).json({ ok: false, error: 'Liste de modèles de présentation invalide.' });
      return;
    }
    docPresentationsStore = models;
    writeDocPresentationsStore(docPresentationsStore);
    recordAdminDocsAction({
      adminEmail,
      category: 'presentation',
      action: 'Mise à jour des modèles de présentation visuelle',
      targetId: 'doc_presentations',
      targetLabel: `${models.length} modèle(s) visuels`,
      details: 'Activation, polices ou couleurs par défaut actualisées',
    });
    res.json({ ok: true, models: docPresentationsStore });
  });

  // Admin Generation Monitoring (owner admin verification)
  app.get('/api/admin/doc-generations', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    const isAuthorized = adminEmail === 'petitsandrino1@gmail.com';
    if (!isAuthorized) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }

    res.set('Cache-Control', 'no-store');
    const countsByTemplate = new Map<string, { templateId: string; templateName: string; count: number }>();
    generatedDocsStore.forEach((doc) => {
      const prev = countsByTemplate.get(doc.templateId);
      if (prev) {
        prev.count += 1;
      } else {
        countsByTemplate.set(doc.templateId, {
          templateId: doc.templateId,
          templateName: doc.templateName,
          count: 1,
        });
      }
    });

    const totalErrors = genLogsStore.filter((l) => l.status === 'error').length;

    res.json({
      aiConfigured: isAiProviderConfigured(),
      totalGenerated: generatedDocsStore.length,
      totalErrors,
      byTemplate: Array.from(countsByTemplate.values()).sort((a, b) => b.count - a.count),
      logs: genLogsStore,
    });
  });

  // ==========================================
  // SANDRINO DOCS — EXPORTATION PDF PRIVÉE (PARTIE 6)
  // ==========================================
  app.post('/api/generated-docs/:id/export-pdf', async (req, res) => {
    const {
      userId,
      pageFormat,
      title,
      generatedContent,
      visualModelId,
      presentationSettings,
    } = req.body || {};

    const cleanUserId = String(userId || '').trim();
    if (!cleanUserId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }

    const existing = resolveAuthoritativeGeneratedDoc(
      req.params.id,
      cleanUserId,
      req.body?.documentSnapshot
    );
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Document introuvable.' });
      return;
    }
    if (existing.userId !== cleanUserId) {
      res.status(403).json({
        ok: false,
        error: 'Accès non autorisé à ce document privé.',
      });
      return;
    }

    const now = new Date().toISOString();
    const hasEdits =
      typeof title === 'string' ||
      typeof generatedContent === 'string' ||
      typeof visualModelId === 'string' ||
      (presentationSettings && typeof presentationSettings === 'object');

    const targetDoc: GeneratedDocument = hasEdits
      ? {
          ...existing,
          title: typeof title === 'string' && title.trim() ? title.trim() : existing.title,
          generatedContent:
            typeof generatedContent === 'string'
              ? generatedContent
              : existing.generatedContent,
          visualModelId:
            typeof visualModelId === 'string' && visualModelId
              ? visualModelId
              : existing.visualModelId,
          presentationSettings:
            presentationSettings && typeof presentationSettings === 'object'
              ? presentationSettings
              : existing.presentationSettings,
          updatedAt: now,
        }
      : existing;

    if (hasEdits) {
      generatedDocsStore = generatedDocsStore.map((d) =>
        d.id === targetDoc.id ? targetDoc : d
      );
      writeGeneratedDocsStore(generatedDocsStore);
    }

    const safeFormat: DocPdfFormat =
      pageFormat === 'A5' || pageFormat === 'Letter' ? pageFormat : 'A4';

    const presentationModel =
      docPresentationsStore.find(
        (m) => m.id === (targetDoc.presentationSettings?.visualModelId || targetDoc.visualModelId)
      ) || null;

    try {
      const { buffer: pdfBuffer, pageCount } = await generateDocumentPdfBufferWithMeta({
        doc: targetDoc,
        presentationModel,
        pageFormat: safeFormat,
      });

      if (targetDoc.pageCount !== pageCount) {
        targetDoc.pageCount = pageCount;
        generatedDocsStore = generatedDocsStore.map((d) =>
          d.id === targetDoc.id ? targetDoc : d
        );
        writeGeneratedDocsStore(generatedDocsStore);
      }

      const exportId = `pdfexp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const fileName = buildPdfFileName(targetDoc);
      const safeUserFolder = cleanUserId.replace(/[^a-zA-Z0-9_-]/g, '_');
      const relativeStoragePath = `${safeUserFolder}/${exportId}.pdf`;
      const absPath = resolvePrivatePdfPath(relativeStoragePath);

      if (!absPath) {
        res.status(500).json({ ok: false, error: 'Chemin de stockage PDF invalide.' });
        return;
      }

      ensurePrivatePdfDir();
      fs.mkdirSync(path.dirname(absPath), { recursive: true, mode: 0o700 });
      fs.writeFileSync(absPath, pdfBuffer, { mode: 0o600 });

      const exportRecord: ExportedPdfRecord = {
        id: exportId,
        generatedDocId: targetDoc.id,
        userId: cleanUserId,
        userEmail: targetDoc.userEmail,
        userName: targetDoc.userName,
        templateId: targetDoc.templateId,
        templateName: targetDoc.templateName,
        categoryName: targetDoc.categoryName,
        documentName: targetDoc.title || targetDoc.templateName,
        fileName,
        pageFormat: safeFormat,
        fileSize: pdfBuffer.length,
        storagePath: relativeStoragePath,
        docCreatedAt: targetDoc.createdAt,
        docUpdatedAt: targetDoc.updatedAt || targetDoc.createdAt,
        exportedAt: now,
      };

      pdfExportsStore = [exportRecord, ...pdfExportsStore];
      writePdfExportsStore(pdfExportsStore);

      recordDocActivity({
        userId: cleanUserId,
        userEmail: targetDoc.userEmail,
        userName: targetDoc.userName,
        action: 'export_pdf',
        targetType: 'pdf_export',
        targetId: exportRecord.id,
        documentName: exportRecord.documentName,
        templateId: targetDoc.templateId,
        templateName: targetDoc.templateName,
        categoryName: targetDoc.categoryName,
        details: `Exporté en PDF (${safeFormat}) — ${exportRecord.fileName}`,
      });

      res.json({
        ok: true,
        exportRecord,
        document: targetDoc,
      });
    } catch (err: any) {
      recordSystemError({
        category: 'pdf',
        source: 'POST /api/generated-docs/:id/export-pdf',
        message: err?.message || 'Erreur lors de la génération PDF.',
        userId: cleanUserId,
      });
      res.status(500).json({
        ok: false,
        error: 'Erreur lors de la génération du fichier PDF. Merci de réessayer.',
      });
    }
  });

  app.get('/api/pdf-exports', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Missing userId' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    const items = pdfExportsStore
      .filter((r) => r.userId === userId)
      .sort((a, b) => b.exportedAt.localeCompare(a.exportedAt));
    res.json({ items });
  });

  app.get('/api/pdf-exports/:exportId/download', async (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }

    const record = pdfExportsStore.find((r) => r.id === req.params.exportId);
    if (!record) {
      res.status(404).json({ ok: false, error: 'Fichier PDF exporté introuvable.' });
      return;
    }
    if (record.userId !== userId) {
      res.status(403).json({
        ok: false,
        error: 'Accès refusé : ce fichier PDF appartient à un autre compte membre.',
      });
      return;
    }

    const absPath = resolvePrivatePdfPath(record.storagePath);
    let pdfBuffer: Buffer | null = null;

    if (absPath && fs.existsSync(absPath)) {
      pdfBuffer = fs.readFileSync(absPath);
    } else {
      // Fallback si le fichier temporaire a été purgé : régénération fidèle depuis le document membre
      const sourceDoc = generatedDocsStore.find(
        (d) => d.id === record.generatedDocId && d.userId === userId
      );
      if (sourceDoc) {
        const presentationModel =
          docPresentationsStore.find(
            (m) =>
              m.id ===
              (sourceDoc.presentationSettings?.visualModelId || sourceDoc.visualModelId)
          ) || null;
        pdfBuffer = await generateDocumentPdfBuffer({
          doc: sourceDoc,
          presentationModel,
          pageFormat: record.pageFormat,
        });
      }
    }

    if (!pdfBuffer) {
      res.status(404).json({ ok: false, error: 'Fichier PDF introuvable sur le serveur.' });
      return;
    }

    if (String(req.query.fromExport || '') !== '1') {
      recordDocActivity({
        userId,
        userEmail: record.userEmail,
        userName: record.userName,
        action: 'download_pdf',
        targetType: 'pdf_export',
        targetId: record.id,
        documentName: record.documentName,
        templateId: record.templateId,
        templateName: record.templateName,
        categoryName: record.categoryName,
        details: `Téléchargement du fichier ${record.fileName}`,
      });
    }

    const safeFileName = record.fileName.replace(/["\\\r\n]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.setHeader('Content-Length', String(pdfBuffer.length));
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(pdfBuffer);
  });

  app.delete('/api/pdf-exports/:exportId', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Missing userId' });
      return;
    }
    const existing = pdfExportsStore.find((r) => r.id === req.params.exportId);
    if (!existing) {
      res.json({ ok: true });
      return;
    }
    if (existing.userId !== userId) {
      res.status(403).json({ ok: false, error: 'Suppression non autorisée sur ce fichier PDF privé.' });
      return;
    }
    const absPath = resolvePrivatePdfPath(existing.storagePath);
    if (absPath && fs.existsSync(absPath)) {
      try {
        fs.unlinkSync(absPath);
      } catch {
        // non-fatal
      }
    }
    pdfExportsStore = pdfExportsStore.filter((r) => r.id !== req.params.exportId);
    writePdfExportsStore(pdfExportsStore);

    recordDocActivity({
      userId,
      userEmail: existing.userEmail,
      userName: existing.userName,
      action: 'delete',
      targetType: 'pdf_export',
      targetId: existing.id,
      documentName: existing.documentName,
      templateId: existing.templateId,
      templateName: existing.templateName,
      categoryName: existing.categoryName,
      details: `Fichier PDF supprimé (${existing.fileName})`,
    });

    res.json({ ok: true });
  });

  app.get('/api/admin/pdf-exports', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');

    const activeMemberIds = new Set<string>();
    draftsStore.forEach((d) => d.userId && activeMemberIds.add(d.userId));
    generatedDocsStore.forEach((d) => d.userId && activeMemberIds.add(d.userId));
    pdfExportsStore.forEach((r) => r.userId && activeMemberIds.add(r.userId));

    const countsByTemplate = new Map<
      string,
      { templateId: string; templateName: string; count: number }
    >();
    pdfExportsStore.forEach((rec) => {
      const prev = countsByTemplate.get(rec.templateId);
      if (prev) {
        prev.count += 1;
      } else {
        countsByTemplate.set(rec.templateId, {
          templateId: rec.templateId,
          templateName: rec.templateName,
          count: 1,
        });
      }
    });

    const sortedExports = [...pdfExportsStore].sort((a, b) =>
      b.exportedAt.localeCompare(a.exportedAt)
    );

    res.json({
      totalExported: sortedExports.length,
      activeDocsMembersCount: activeMemberIds.size,
      byTemplate: Array.from(countsByTemplate.values()).sort((a, b) => b.count - a.count),
      exports: sortedExports,
    });
  });

  // ==========================================
  // SANDRINO DOCS — EXPORTS MULTI-FORMATS DOCX & TXT RÉELS (PARTIE 13)
  // ==========================================
  app.post('/api/generated-docs/:id/export-file', async (req, res) => {
    const {
      userId,
      format,
      pageFormat,
      title,
      generatedContent,
      visualModelId,
      presentationSettings,
    } = req.body || {};

    const cleanUserId = String(userId || '').trim();
    if (!cleanUserId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    if (format !== 'docx' && format !== 'txt') {
      res.status(400).json({ ok: false, error: 'Format supporté ici : docx ou txt.' });
      return;
    }

    const existing = resolveAuthoritativeGeneratedDoc(
      req.params.id,
      cleanUserId,
      req.body?.documentSnapshot
    );
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Document introuvable.' });
      return;
    }
    if (existing.userId !== cleanUserId) {
      res.status(403).json({
        ok: false,
        error: 'Accès non autorisé à ce document privé.',
      });
      return;
    }

    const now = new Date().toISOString();
    const hasEdits =
      typeof title === 'string' ||
      typeof generatedContent === 'string' ||
      typeof visualModelId === 'string' ||
      (presentationSettings && typeof presentationSettings === 'object');

    const targetDoc: GeneratedDocument = hasEdits
      ? {
          ...existing,
          title: typeof title === 'string' && title.trim() ? title.trim() : existing.title,
          generatedContent:
            typeof generatedContent === 'string' ? generatedContent : existing.generatedContent,
          visualModelId:
            typeof visualModelId === 'string' && visualModelId
              ? visualModelId
              : existing.visualModelId,
          presentationSettings:
            presentationSettings && typeof presentationSettings === 'object'
              ? presentationSettings
              : existing.presentationSettings,
          updatedAt: now,
        }
      : existing;

    if (hasEdits) {
      generatedDocsStore = generatedDocsStore.map((d) =>
        d.id === targetDoc.id ? targetDoc : d
      );
      writeGeneratedDocsStore(generatedDocsStore);
    }

    const presentationModel =
      docPresentationsStore.find(
        (m) => m.id === (targetDoc.presentationSettings?.visualModelId || targetDoc.visualModelId)
      ) || null;

    try {
      const exportRecord = await createAndStoreExtraDocExport({
        doc: targetDoc,
        userId: cleanUserId,
        format,
        pageFormat,
        presentationModel,
      });

      recordDocActivity({
        userId: cleanUserId,
        userEmail: targetDoc.userEmail,
        userName: targetDoc.userName,
        action: format === 'docx' ? 'export_docx' : 'export_txt',
        targetType: 'doc_file_export',
        targetId: exportRecord.id,
        documentName: exportRecord.documentName,
        templateId: targetDoc.templateId,
        templateName: targetDoc.templateName,
        categoryName: targetDoc.categoryName,
        details: `Exporté en ${format.toUpperCase()} — ${exportRecord.fileName}`,
      });

      res.json({ ok: true, exportRecord, document: targetDoc });
    } catch (err: any) {
      recordSystemError({
        category: format === 'docx' ? 'docx' : 'server',
        source: 'POST /api/generated-docs/:id/export-file',
        message: err?.message || `Échec export ${format.toUpperCase()}`,
        userId: cleanUserId,
      });
      res.status(500).json({
        ok: false,
        error: `Impossible de générer le fichier ${format.toUpperCase()}. Merci de réessayer.`,
      });
    }
  });

  app.get('/api/doc-file-exports', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Missing userId' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, items: listMemberExtraExports(userId) });
  });

  app.get('/api/doc-file-exports/:exportId/download', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    const result = getAuthorizedExtraExportFile(req.params.exportId, userId);
    if (result.status !== 200 || !result.record || !result.buffer) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }

    if (String(req.query.fromExport || '') !== '1') {
      recordDocActivity({
        userId,
        userEmail: result.record.userEmail,
        userName: result.record.userName,
        action: result.record.format === 'docx' ? 'download_docx' : 'download_txt',
        targetType: 'doc_file_export',
        targetId: result.record.id,
        documentName: result.record.documentName,
        templateId: result.record.templateId,
        templateName: result.record.templateName,
        categoryName: result.record.categoryName,
        details: `Téléchargement du fichier ${result.record.fileName}`,
      });
    }

    const safeFileName = result.record.fileName.replace(/["\\\r\n]/g, '_');
    res.setHeader('Content-Type', result.record.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.setHeader('Content-Length', String(result.buffer.length));
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(result.buffer);
  });

  app.delete('/api/doc-file-exports/:exportId', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Missing userId' });
      return;
    }
    const ok = deleteExtraExportById(req.params.exportId, userId);
    if (!ok) {
      res.status(403).json({ ok: false, error: 'Suppression non autorisée sur ce fichier privé.' });
      return;
    }
    res.json({ ok: true });
  });

  // ==========================================
  // SANDRINO DOCS — HISTORIQUE & BIBLIOTHÈQUE ADMIN (PARTIE 8)
  // ==========================================
  app.get('/api/doc-activities', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, items: listUserDocActivities(userId) });
  });

  app.get('/api/admin/docs-library-overview', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }

    const search = String(req.query.search || '').trim();
    const q = search.toLowerCase();
    res.set('Cache-Control', 'no-store');

    const pdfsByDocId = new Map<string, number>();
    pdfExportsStore.forEach((rec) => {
      pdfsByDocId.set(rec.generatedDocId, (pdfsByDocId.get(rec.generatedDocId) || 0) + 1);
    });

    const genItems: AdminDocsLibraryItem[] = generatedDocsStore.map((d) => {
      const pdfCount = pdfsByDocId.get(d.id) || 0;
      const latestExport = pdfExportsStore.find((r) => r.generatedDocId === d.id);
      const updatedMs = d.updatedAt ? Date.parse(d.updatedAt) : Date.parse(d.createdAt);
      const createdMs = Date.parse(d.createdAt);
      const wasModifiedAfterCreate = !Number.isNaN(updatedMs) && !Number.isNaN(createdMs) && updatedMs - createdMs > 1500;
      const exportMs = latestExport ? Date.parse(latestExport.exportedAt) : 0;

      let status: DocLibraryStatus = 'genere';
      if (pdfCount > 0) {
        status = wasModifiedAfterCreate && updatedMs > exportMs + 1500 ? 'modifie' : 'exporte_pdf';
      } else if (wasModifiedAfterCreate) {
        status = 'modifie';
      }

      return {
        id: d.id,
        kind: 'generated_doc',
        userId: d.userId,
        userEmail: d.userEmail,
        userName: d.userName,
        title: d.title || d.templateName,
        templateId: d.templateId,
        templateName: d.templateName,
        categoryId: d.categoryId,
        categoryName: d.categoryName,
        status,
        hasPdf: pdfCount > 0,
        pdfCount,
        creditsConsumed: 1,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt || d.createdAt,
      };
    });

    const generatedDraftIds = new Set(
      generatedDocsStore.map((d) => d.draftId).filter((id): id is string => Boolean(id))
    );
    const standaloneDrafts = draftsStore.filter((d) => !generatedDraftIds.has(d.id));

    const draftItems: AdminDocsLibraryItem[] = standaloneDrafts.map((d) => ({
      id: d.id,
      kind: 'draft',
      userId: d.userId,
      userEmail: d.userEmail,
      title: d.customTitle || d.templateName,
      templateId: d.templateId,
      templateName: d.templateName,
      categoryId: d.categoryId,
      categoryName: d.categoryName,
      status: 'brouillon',
      hasPdf: false,
      pdfCount: 0,
      creditsConsumed: 0,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    }));

    const allItems = [...genItems, ...draftItems].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );

    const filteredItems = q
      ? allItems.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.templateName.toLowerCase().includes(q) ||
            item.categoryName.toLowerCase().includes(q) ||
            (item.userEmail || '').toLowerCase().includes(q) ||
            (item.userName || '').toLowerCase().includes(q) ||
            item.userId.toLowerCase().includes(q)
        )
      : allItems;

    const byTemplateMap = new Map<
      string,
      { templateId: string; templateName: string; categoryName: string; count: number }
    >();
    const byCategoryMap = new Map<string, number>();
    const memberMap = new Map<string, AdminDocsMemberSummary>();

    allItems.forEach((item) => {
      const tplPrev = byTemplateMap.get(item.templateId);
      if (tplPrev) {
        tplPrev.count += 1;
      } else {
        byTemplateMap.set(item.templateId, {
          templateId: item.templateId,
          templateName: item.templateName,
          categoryName: item.categoryName,
          count: 1,
        });
      }

      byCategoryMap.set(item.categoryName, (byCategoryMap.get(item.categoryName) || 0) + 1);

      const mPrev = memberMap.get(item.userId) || {
        userId: item.userId,
        userEmail: item.userEmail,
        userName: item.userName,
        draftsCount: 0,
        generatedCount: 0,
        exportsCount: 0,
        lastActivityAt: item.updatedAt,
      };
      if (item.userEmail && !mPrev.userEmail) mPrev.userEmail = item.userEmail;
      if (item.userName && !mPrev.userName) mPrev.userName = item.userName;
      if (item.kind === 'draft') mPrev.draftsCount += 1;
      else mPrev.generatedCount += 1;
      mPrev.exportsCount += item.pdfCount;
      if (item.updatedAt > mPrev.lastActivityAt) mPrev.lastActivityAt = item.updatedAt;
      memberMap.set(item.userId, mPrev);
    });

    const filteredMembers = Array.from(memberMap.values())
      .filter((m) =>
        !q
          ? true
          : (m.userEmail || '').toLowerCase().includes(q) ||
            (m.userName || '').toLowerCase().includes(q) ||
            m.userId.toLowerCase().includes(q)
      )
      .sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));

    const recentErrors = genLogsStore.filter((l) => l.status === 'error');

    // Journaliser obligatoirement chaque consultation administrative
    recordAdminDocsConsultation({
      adminEmail,
      action: q ? 'recherche_membre_ou_document_docs' : 'consultation_bibliotheque_docs',
      query: search || undefined,
      resultsCount: filteredItems.length,
    });

    const overview: AdminDocsLibraryOverview = {
      totalDocumentsCreated: allItems.length,
      totalGeneratedDocs: generatedDocsStore.length,
      totalDrafts: standaloneDrafts.length,
      totalPdfExports: pdfExportsStore.length,
      totalErrors: recentErrors.length,
      activeMembersCount: memberMap.size,
      byTemplate: Array.from(byTemplateMap.values()).sort((a, b) => b.count - a.count),
      byCategory: Array.from(byCategoryMap.entries())
        .map(([categoryName, count]) => ({ categoryName, count }))
        .sort((a, b) => b.count - a.count),
      members: filteredMembers,
      items: filteredItems,
      recentErrors,
      consultationLogs: listAdminDocsConsultations(),
    };

    res.json({ ok: true, overview });
  });

  // ==========================================
  // SANDRINO DOCS — ABONNEMENTS & CRÉDITS (PARTIE 7)
  // ==========================================
  app.get('/api/subscriptions', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    const includeInactive =
      String(req.query.includeInactive || '') === 'true' &&
      adminEmail === 'petitsandrino1@gmail.com';
    res.set('Cache-Control', 'no-store');
    res.json({ items: getPlans(includeInactive) });
  });

  app.get('/api/docs-credits/me', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    const userEmail = String(req.query.userEmail || '').trim() || undefined;
    const userName = String(req.query.userName || '').trim() || undefined;
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    upsertMemberRegistry({
      userId,
      email: userEmail,
      fullName: userName,
      isRegistration: false,
    });
    const summary = buildMemberCreditSummary(userId, userEmail, userName);
    evaluateMemberAlerts({
      account: summary.account,
      emitMemberNotification: addServerMemberNotification,
    });
    res.json({ ok: true, summary });
  });

  app.post('/api/docs-credits/pending-order', (req, res) => {
    const {
      orderId,
      orderNumber,
      userId,
      userEmail,
      userName,
      planId,
      amount,
      paymentMethod,
    } = req.body || {};
    if (!orderNumber || !userId || !planId) {
      res.status(400).json({ ok: false, error: 'Données de commande incomplètes.' });
      return;
    }
    const pending = registerPendingSubscriptionOrder({
      orderId: String(orderId || orderNumber),
      orderNumber: String(orderNumber),
      userId: String(userId),
      userEmail,
      userName,
      planId: String(planId),
      amount: Number(amount) || 0,
      paymentMethod,
    });
    res.json({ ok: true, pending });
  });

  // Admin: Créer ou mettre à jour une formule SANDRINO DOCS
  app.post('/api/admin/subscription-plans', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const plan = req.body?.plan;
    if (!plan || !plan.id || !plan.name) {
      res.status(400).json({ ok: false, error: 'Identifiant et nom de formule requis.' });
      return;
    }
    const saved = upsertPlan(plan);
    recordAdminDocsAction({
      adminEmail,
      category: 'subscription',
      action: `Formule configurée : ${saved.name}`,
      targetId: saved.id,
      targetLabel: saved.name,
      details: `${saved.price} FCFA · ${saved.credits} crédits · ${saved.billingCycle}`,
    });
    res.json({ ok: true, plan: saved, plans: getPlans(true) });
  });

  app.put('/api/admin/subscription-plans', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const plan = req.body?.plan;
    if (!plan || !plan.id || !plan.name) {
      res.status(400).json({ ok: false, error: 'Identifiant et nom de formule requis.' });
      return;
    }
    const saved = upsertPlan(plan);
    recordAdminDocsAction({
      adminEmail,
      category: 'subscription',
      action: `Formule mise à jour : ${saved.name}`,
      targetId: saved.id,
      targetLabel: saved.name,
      details: `${saved.price} FCFA · ${saved.credits} crédits · ${saved.isActive ? 'Active' : 'Désactivée'}`,
    });
    res.json({ ok: true, plan: saved, plans: getPlans(true) });
  });

  app.delete('/api/admin/subscription-plans/:id', (req, res) => {
    const adminEmail = String(req.query?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const planId = String(req.params.id || '').trim();
    if (!planId || planId === 'free') {
      res.status(400).json({ ok: false, error: 'La formule gratuite par défaut ne peut pas être supprimée.' });
      return;
    }
    deletePlan(planId);
    recordAdminDocsAction({
      adminEmail,
      category: 'subscription',
      action: `Formule supprimée : ${planId}`,
      targetId: planId,
      targetLabel: planId,
    });
    res.json({ ok: true, plans: getPlans(true) });
  });

  // Admin: Vue d'ensemble abonnements & crédits
  app.get('/api/admin/docs-subscriptions', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, overview: getAdminSubscriptionsOverview() });
  });

  // Admin: Activer une formule payante suite à validation réelle du paiement
  app.post('/api/admin/docs-subscriptions/activate-from-order', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const { orderId, orderNumber, userId, userEmail, userName, planId } = req.body || {};
    if (!orderNumber || !userId || !planId) {
      res.status(400).json({ ok: false, error: 'Paramètres de commande incomplets.' });
      return;
    }
    try {
      const result = activateSubscriptionFromOrder({
        adminEmail,
        orderId: String(orderId || orderNumber),
        orderNumber: String(orderNumber),
        userId: String(userId),
        userEmail,
        userName,
        planId: String(planId),
      });
      if (!result.alreadyActivated) {
        syncDocsPaymentStatusByOrderNumber({
          orderNumber: String(orderNumber),
          status: 'validated',
          adminEmail,
        });
        processReferralRewardOnConfirmedPayment({
          orderNumber: String(orderNumber),
          userId: String(userId),
          userEmail,
          userName,
          planId: result.plan.id,
          planName: result.plan.name,
          planPrice: result.plan.price,
          amountPaid: result.plan.price,
          adminEmail,
        });
        recordAdminDocsAction({
          adminEmail,
          category: 'finance',
          action: `Paiement confirmé et formule activée (${result.plan.name})`,
          targetId: String(userId),
          targetLabel: userName || userEmail || String(userId),
          details: `Commande ${orderNumber} · +${result.plan.credits} crédits · ${result.plan.price} FCFA`,
        });
      }
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Activation impossible.' });
    }
  });

  app.post('/api/admin/docs-subscriptions/reject-order', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const { orderNumber, reason } = req.body || {};
    if (orderNumber) {
      markPendingSubscriptionOrderRejected(String(orderNumber));
      syncDocsPaymentStatusByOrderNumber({
        orderNumber: String(orderNumber),
        status: 'rejected',
        adminEmail,
        reason: reason ? String(reason) : 'Référence ou montant non vérifié',
      });
      recordAdminDocsAction({
        adminEmail,
        category: 'finance',
        action: `Paiement d'abonnement refusé (${orderNumber})`,
        targetId: String(orderNumber),
        targetLabel: String(orderNumber),
        reason: reason ? String(reason) : 'Référence ou montant non vérifié',
      });
    }
    res.json({ ok: true });
  });

  // Admin: Ajouter ou retirer manuellement des crédits avec justification obligatoire
  app.post('/api/admin/docs-credits/adjust', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const { userId, userEmail, userName, delta, reason } = req.body || {};
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Membre cible requis.' });
      return;
    }
    try {
      const summary = adjustMemberCreditsByAdmin({
        adminEmail,
        userId: String(userId),
        userEmail,
        userName,
        delta: Number(delta),
        reason: String(reason || ''),
      });
      const qty = Math.trunc(Number(delta));
      recordAdminDocsAction({
        adminEmail,
        category: 'credits',
        action: `Ajustement manuel des crédits (${qty > 0 ? `+${qty}` : qty})`,
        targetId: String(userId),
        targetLabel: userName || userEmail || String(userId),
        reason: String(reason || '').trim(),
        details: `Nouveau solde : ${summary.account.creditsAvailable} crédit(s)`,
      });
      if (qty > 0) {
        addServerMemberNotification({
          userId: String(userId),
          type: 'credits_added',
          category: 'credits',
          title: `+${qty} crédit${qty > 1 ? 's' : ''} ajouté${qty > 1 ? 's' : ''} par l'administration`,
          message: `L'administration vous a attribué +${qty} crédit(s) (${String(reason || '').trim()}). Nouveau solde : ${summary.account.creditsAvailable} crédit(s).`,
        });
      }
      res.json({ ok: true, summary });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Ajustement impossible.' });
    }
  });

  // Admin: Suspendre ou réactiver l'abonnement d'un membre
  app.post('/api/admin/docs-subscriptions/status', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const { userId, userEmail, userName, status, reason } = req.body || {};
    if (!userId || (status !== 'active' && status !== 'suspended')) {
      res.status(400).json({ ok: false, error: 'Statut ou membre invalide.' });
      return;
    }
    try {
      const summary = setMemberSubscriptionStatusByAdmin({
        adminEmail,
        userId: String(userId),
        userEmail,
        userName,
        status,
        reason: String(reason || ''),
      });
      recordAdminDocsAction({
        adminEmail,
        category: 'subscription',
        action:
          status === 'suspended'
            ? 'Abonnement SANDRINO DOCS suspendu'
            : 'Abonnement SANDRINO DOCS réactivé',
        targetId: String(userId),
        targetLabel: userName || userEmail || String(userId),
        reason: String(reason || '').trim(),
      });
      addServerMemberNotification({
        userId: String(userId),
        type: status === 'suspended' ? 'info' : 'subscription_activated',
        category: 'abonnements',
        title:
          status === 'suspended'
            ? 'Abonnement SANDRINO DOCS suspendu'
            : 'Abonnement SANDRINO DOCS réactivé',
        message:
          status === 'suspended'
            ? `Votre abonnement a été temporairement suspendu par l'administration (${String(reason || '').trim()}).`
            : `Votre abonnement SANDRINO DOCS a été réactivé par l'administration.`,
      });
      res.json({ ok: true, summary });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Modification impossible.' });
    }
  });

  // Admin: Prolonger un abonnement (+N jours)
  app.post('/api/admin/docs-subscriptions/extend', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const { userId, userEmail, userName, extraDays, reason } = req.body || {};
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Membre cible requis.' });
      return;
    }
    try {
      const summary = extendMemberSubscriptionByAdmin({
        adminEmail,
        userId: String(userId),
        userEmail,
        userName,
        extraDays: Number(extraDays),
        reason: String(reason || ''),
      });
      recordAdminDocsAction({
        adminEmail,
        category: 'subscription',
        action: `Prolongation abonnement (+${Math.trunc(Number(extraDays))} jours)`,
        targetId: String(userId),
        targetLabel: userName || userEmail || String(userId),
        reason: String(reason || '').trim(),
        details: summary.account.expiresAt
          ? `Nouvelle expiration : ${new Date(summary.account.expiresAt).toLocaleDateString('fr-FR')}`
          : undefined,
      });
      addServerMemberNotification({
        userId: String(userId),
        type: 'subscription_activated',
        category: 'abonnements',
        title: `Abonnement prolongé (+${Math.trunc(Number(extraDays))} jours)`,
        message: summary.account.expiresAt
          ? `Votre abonnement ${summary.account.planName} a été prolongé jusqu'au ${new Date(summary.account.expiresAt).toLocaleDateString('fr-FR')}.`
          : `Votre abonnement ${summary.account.planName} a été prolongé de ${Math.trunc(Number(extraDays))} jours.`,
      });
      res.json({ ok: true, summary });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Prolongation impossible.' });
    }
  });

  // Admin: Renouveler un abonnement (réinitialisation période + crédits de la formule)
  app.post('/api/admin/docs-subscriptions/renew', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const { userId, userEmail, userName, planId, reason } = req.body || {};
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Membre cible requis.' });
      return;
    }
    try {
      const result = renewMemberSubscriptionByAdmin({
        adminEmail,
        userId: String(userId),
        userEmail,
        userName,
        planId: planId ? String(planId) : undefined,
        reason: String(reason || ''),
      });
      recordAdminDocsAction({
        adminEmail,
        category: 'subscription',
        action: `Renouvellement abonnement (${result.plan.name})`,
        targetId: String(userId),
        targetLabel: userName || userEmail || String(userId),
        reason: String(reason || '').trim(),
        details: `+${result.plan.credits} crédits · Solde : ${result.summary.account.creditsAvailable}`,
      });
      addServerMemberNotification({
        userId: String(userId),
        type: 'subscription_activated',
        category: 'abonnements',
        title: `Abonnement renouvelé : ${result.plan.name}`,
        message: `Votre abonnement ${result.plan.name} a été renouvelé par l'administration.`,
      });
      if (result.plan.credits > 0) {
        addServerMemberNotification({
          userId: String(userId),
          type: 'credits_added',
          category: 'credits',
          title: `+${result.plan.credits} crédits ajoutés`,
          message: `+${result.plan.credits} crédits attribués suite au renouvellement. Nouveau solde : ${result.summary.account.creditsAvailable} crédit(s).`,
        });
      }
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Renouvellement impossible.' });
    }
  });

  // Admin: Activer manuellement une formule d'abonnement pour un membre
  app.post('/api/admin/docs-subscriptions/activate-manual', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const { userId, userEmail, userName, planId, reason } = req.body || {};
    if (!userId || !planId) {
      res.status(400).json({ ok: false, error: 'Membre et formule requis.' });
      return;
    }
    try {
      const result = activateMemberPlanByAdmin({
        adminEmail,
        userId: String(userId),
        userEmail,
        userName,
        planId: String(planId),
        reason: String(reason || ''),
      });
      recordAdminDocsAction({
        adminEmail,
        category: 'subscription',
        action: `Activation manuelle formule (${result.plan.name})`,
        targetId: String(userId),
        targetLabel: userName || userEmail || String(userId),
        reason: String(reason || '').trim(),
        details: `+${result.plan.credits} crédits attribués`,
      });
      addServerMemberNotification({
        userId: String(userId),
        type: 'subscription_activated',
        category: 'abonnements',
        title: `Formule activée : ${result.plan.name}`,
        message: `L'administration a activé votre formule ${result.plan.name} (+${result.plan.credits} crédits).`,
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Activation impossible.' });
    }
  });

  // Admin: Tableau de bord complet et unifié SANDRINO DOCS (PARTIE 9)
  app.get('/api/admin/docs-full-dashboard', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');

    const subsOverview = getAdminSubscriptionsOverview();

    const pdfsByDocId = new Map<string, number>();
    pdfExportsStore.forEach((rec) => {
      pdfsByDocId.set(rec.generatedDocId, (pdfsByDocId.get(rec.generatedDocId) || 0) + 1);
    });

    const genItems: AdminDocsLibraryItem[] = generatedDocsStore.map((d) => {
      const pdfCount = pdfsByDocId.get(d.id) || 0;
      const latestExport = pdfExportsStore.find((r) => r.generatedDocId === d.id);
      const updatedMs = d.updatedAt ? Date.parse(d.updatedAt) : Date.parse(d.createdAt);
      const createdMs = Date.parse(d.createdAt);
      const wasModifiedAfterCreate =
        !Number.isNaN(updatedMs) && !Number.isNaN(createdMs) && updatedMs - createdMs > 1500;
      const exportMs = latestExport ? Date.parse(latestExport.exportedAt) : 0;

      let status: DocLibraryStatus = 'genere';
      if (pdfCount > 0) {
        status = wasModifiedAfterCreate && updatedMs > exportMs + 1500 ? 'modifie' : 'exporte_pdf';
      } else if (wasModifiedAfterCreate) {
        status = 'modifie';
      }

      return {
        id: d.id,
        kind: 'generated_doc',
        userId: d.userId,
        userEmail: d.userEmail,
        userName: d.userName,
        title: d.title || d.templateName,
        templateId: d.templateId,
        templateName: d.templateName,
        categoryId: d.categoryId,
        categoryName: d.categoryName,
        status,
        hasPdf: pdfCount > 0,
        pdfCount,
        creditsConsumed:
          typeof d.creditsConsumed === 'number'
            ? d.creditsConsumed
            : calculateCreditsForPageCount(d.pageCount || 1, getCreditsPerPage()),
        createdAt: d.createdAt,
        updatedAt: d.updatedAt || d.createdAt,
      };
    });

    const generatedDraftIds = new Set(
      generatedDocsStore.map((d) => d.draftId).filter((id): id is string => Boolean(id))
    );
    const standaloneDrafts = draftsStore.filter((d) => !generatedDraftIds.has(d.id));

    const draftItems: AdminDocsLibraryItem[] = standaloneDrafts.map((d) => ({
      id: d.id,
      kind: 'draft',
      userId: d.userId,
      userEmail: d.userEmail,
      title: d.customTitle || d.templateName,
      templateId: d.templateId,
      templateName: d.templateName,
      categoryId: d.categoryId,
      categoryName: d.categoryName,
      status: 'brouillon',
      hasPdf: false,
      pdfCount: 0,
      creditsConsumed: 0,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    }));

    const allItems = [...genItems, ...draftItems].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );

    const byTemplateMap = new Map<
      string,
      { templateId: string; templateName: string; categoryName: string; count: number }
    >();
    const byCategoryMap = new Map<string, number>();
    const memberMap = new Map<string, AdminDocsMemberSummary>();

    allItems.forEach((item) => {
      const tplPrev = byTemplateMap.get(item.templateId);
      if (tplPrev) tplPrev.count += 1;
      else {
        byTemplateMap.set(item.templateId, {
          templateId: item.templateId,
          templateName: item.templateName,
          categoryName: item.categoryName,
          count: 1,
        });
      }
      byCategoryMap.set(item.categoryName, (byCategoryMap.get(item.categoryName) || 0) + 1);

      const mPrev = memberMap.get(item.userId) || {
        userId: item.userId,
        userEmail: item.userEmail,
        userName: item.userName,
        draftsCount: 0,
        generatedCount: 0,
        exportsCount: 0,
        lastActivityAt: item.updatedAt,
      };
      if (item.userEmail && !mPrev.userEmail) mPrev.userEmail = item.userEmail;
      if (item.userName && !mPrev.userName) mPrev.userName = item.userName;
      if (item.kind === 'draft') mPrev.draftsCount += 1;
      else mPrev.generatedCount += 1;
      mPrev.exportsCount += item.pdfCount;
      if (item.updatedAt > mPrev.lastActivityAt) mPrev.lastActivityAt = item.updatedAt;
      memberMap.set(item.userId, mPrev);
    });

    const recentErrors = genLogsStore.filter((l) => l.status === 'error');
    const docsMemberIds = new Set<string>();
    subsOverview.accounts.forEach((a) => a.userId && docsMemberIds.add(a.userId));
    draftsStore.forEach((d) => d.userId && docsMemberIds.add(d.userId));
    generatedDocsStore.forEach((d) => d.userId && docsMemberIds.add(d.userId));
    pdfExportsStore.forEach((p) => p.userId && docsMemberIds.add(p.userId));

    const totalCreditsUsed = subsOverview.accounts.reduce(
      (sum, a) => sum + (Number(a.creditsUsed) || 0),
      0
    );
    const totalCreditsAvailable = subsOverview.accounts.reduce(
      (sum, a) => sum + (Number(a.creditsAvailable) || 0),
      0
    );
    const activeSubscriptionsCount = subsOverview.accounts.filter(
      (a) => a.status === 'active'
    ).length;
    const expiredSubscriptionsCount = subsOverview.accounts.filter(
      (a) => a.status === 'expired'
    ).length;
    const suspendedSubscriptionsCount = subsOverview.accounts.filter(
      (a) => a.status === 'suspended'
    ).length;
    const pendingOrdersCount = subsOverview.pendingOrders.filter(
      (o) => o.status === 'pending'
    ).length;
    const confirmedDocsRevenueServer = subsOverview.pendingOrders
      .filter((o) => o.status === 'activated')
      .reduce((sum, o) => sum + (Number(o.amount) || 0), 0);

    const downloadEvents = countAllDownloadEvents();
    const totalDownloadedDocs = pdfExportsStore.length + downloadEvents;

    const libraryOverview: AdminDocsLibraryOverview = {
      totalDocumentsCreated: allItems.length,
      totalGeneratedDocs: generatedDocsStore.length,
      totalDrafts: standaloneDrafts.length,
      totalPdfExports: pdfExportsStore.length,
      totalErrors: recentErrors.length,
      activeMembersCount: memberMap.size,
      byTemplate: Array.from(byTemplateMap.values()).sort((a, b) => b.count - a.count),
      byCategory: Array.from(byCategoryMap.entries())
        .map(([categoryName, count]) => ({ categoryName, count }))
        .sort((a, b) => b.count - a.count),
      members: Array.from(memberMap.values()).sort((a, b) =>
        b.lastActivityAt.localeCompare(a.lastActivityAt)
      ),
      items: allItems,
      recentErrors,
      consultationLogs: listAdminDocsConsultations(),
    };

    const docsPaymentsOverview = listAllDocsPaymentsAdmin();

    const payload: AdminDocsDashboardPayload = {
      totalDocsMembers: docsMemberIds.size,
      totalDocumentsCreated: allItems.length,
      totalGeneratedDocs: generatedDocsStore.length,
      totalDrafts: standaloneDrafts.length,
      totalPdfExports: pdfExportsStore.length,
      totalDownloadedDocs,
      activeSubscriptionsCount,
      expiredSubscriptionsCount,
      suspendedSubscriptionsCount,
      totalCreditsUsed,
      totalCreditsAvailable,
      pendingOrdersCount,
      confirmedDocsRevenueServer,
      aiConfigured: isAiProviderConfigured(),
      totalErrors: recentErrors.length,
      plans: subsOverview.plans,
      accounts: subsOverview.accounts,
      pendingOrders: subsOverview.pendingOrders,
      docsPayments: docsPaymentsOverview.items,
      creditTransactions: subsOverview.transactions,
      libraryOverview,
      actionLogs: listAdminDocsActions(),
    };

    res.json({ ok: true, dashboard: payload });
  });

  // ==========================================
  // SANDRINO DOCS — SYSTÈME DE PAIEMENT MANUEL MOBILE MONEY (PARTIE 10)
  // ==========================================
  app.get('/api/payment-settings', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, settings: getServerPaymentSettings() });
  });

  app.put('/api/admin/payment-settings', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const nextSettings = req.body?.settings;
    if (!nextSettings || typeof nextSettings !== 'object') {
      res.status(400).json({ ok: false, error: 'Configuration Mobile Money invalide.' });
      return;
    }
    const saved = updateServerPaymentSettings(nextSettings);
    recordAdminDocsAction({
      adminEmail,
      category: 'finance',
      action: 'Configuration Mobile Money (Flooz / Mixx by Yas) mise à jour',
      targetId: 'payment_settings',
      targetLabel: 'Paramètres Mobile Money',
      details: `Mixx: ${saved.tmoneyEnabled ? saved.tmoneyNumber : 'désactivé'} · Flooz: ${saved.moovEnabled ? saved.moovNumber : 'désactivé'}`,
    });
    res.json({ ok: true, settings: saved });
  });

  app.post('/api/docs-payments/submit', (req, res) => {
    const body = req.body || {};
    try {
      const cleanUserId = String(body.userId || '').trim();
      const planId = String(body.planId || '').trim();
      const applicableDiscount =
        body.applyLoyaltyDiscount !== false && cleanUserId && planId
          ? getBestApplicableLoyaltyDiscount(cleanUserId, planId)
          : null;

      const payment = submitDocsPaymentRequest({
        orderNumber: body.orderNumber,
        userId: cleanUserId,
        userEmail: body.userEmail,
        userName: body.userName,
        payerName: String(body.payerName || ''),
        senderPhone: String(body.senderPhone || ''),
        planId,
        amountPaid: Number(body.amountPaid),
        paymentMethod: String(body.paymentMethod || ''),
        transactionRef: String(body.transactionRef || ''),
        paymentDate: body.paymentDate,
        receiptBase64: body.receiptBase64,
        receiptFileName: body.receiptFileName,
        receiptMimeType: body.receiptMimeType,
        loyaltyDiscountPercent: applicableDiscount?.discountPercent,
        loyaltyDiscountLabel: applicableDiscount?.label,
      });

      if (applicableDiscount) {
        markLoyaltyDiscountUsed(cleanUserId, applicableDiscount.id, payment.orderNumber);
      }

      markReferralPendingPayment({
        userId: payment.userId,
        paymentId: payment.id,
        planId: payment.planId,
        planName: payment.planName,
      });

      res.json({ ok: true, payment });
    } catch (err: any) {
      if (err instanceof DuplicateReferenceError) {
        res.status(409).json({ ok: false, error: err.message });
        return;
      }
      res.status(400).json({ ok: false, error: err?.message || 'Soumission du paiement impossible.' });
    }
  });

  app.get('/api/docs-payments/me', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, items: listMemberDocsPayments(userId) });
  });

  app.get('/api/member-notifications', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, items: listServerMemberNotifications(userId) });
  });

  app.post('/api/member-notifications/read', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    markServerMemberNotificationsRead(userId);
    res.json({ ok: true });
  });

  app.get('/api/admin/docs-payments', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, overview: listAllDocsPaymentsAdmin() });
  });

  app.post('/api/admin/docs-payments/:id/validate', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const result = validateDocsPaymentByAdmin({
        paymentId: req.params.id,
        adminEmail,
      });
      let referralReward: ReturnType<typeof processReferralRewardOnConfirmedPayment> | undefined;
      let affiliateSync: ReturnType<typeof syncAffiliateCommissionOnPaymentStatus> | undefined;
      if (!result.alreadyValidated) {
        referralReward = processReferralRewardOnConfirmedPayment({
          paymentId: result.payment.id,
          orderNumber: result.payment.orderNumber,
          userId: result.payment.userId,
          userEmail: result.payment.userEmail,
          userName: result.payment.userName || result.payment.payerName,
          planId: result.plan.id,
          planName: result.plan.name,
          planPrice: result.plan.price,
          amountPaid: result.payment.amountPaid,
          adminEmail,
        });
        affiliateSync = syncAffiliateCommissionOnPaymentStatus({
          orderNumber: result.payment.orderNumber,
          paymentStatus: 'paid',
          amountPaid: result.payment.amountPaid,
          adminEmail,
        });
        recordAdminDocsAction({
          adminEmail,
          category: 'finance',
          action: `Paiement DOCS validé (${result.payment.id}) · ${result.plan.name}`,
          targetId: result.payment.userId,
          targetLabel: result.payment.payerName || result.payment.userEmail || result.payment.userId,
          details: `${result.payment.paymentMethod} · Réf ${result.payment.transactionRef} · +${result.plan.credits} crédits · ${result.payment.amountExpected ?? result.plan.price} FCFA`,
        });
      }
      res.json({ ok: true, ...result, referralReward, affiliateSync });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Validation du paiement impossible.' });
    }
  });

  app.post('/api/admin/docs-payments/:id/reject', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const payment = rejectDocsPaymentByAdmin({
        paymentId: req.params.id,
        adminEmail,
        rejectionReason: String(req.body?.rejectionReason || ''),
      });
      const affiliateSync = syncAffiliateCommissionOnPaymentStatus({
        orderNumber: payment.orderNumber,
        paymentStatus: 'rejected',
        adminEmail,
      });
      recordAdminDocsAction({
        adminEmail,
        category: 'finance',
        action: `Paiement DOCS refusé (${payment.id})`,
        targetId: payment.userId,
        targetLabel: payment.payerName || payment.userEmail || payment.userId,
        reason: payment.rejectionReason,
        details: `${payment.paymentMethod} · Réf ${payment.transactionRef}`,
      });
      res.json({ ok: true, payment, affiliateSync });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Refus du paiement impossible.' });
    }
  });

  app.get('/api/docs-payments/:id/receipt', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    const userId = String(req.query.userId || '').trim();
    try {
      const receipt = getPrivateReceiptForAuthorizedCaller({
        paymentId: req.params.id,
        callerAdminEmail: adminEmail,
        callerUserId: userId,
      });
      res.set('Cache-Control', 'no-store');
      res.set('Content-Type', receipt.mimeType);
      res.set('Content-Disposition', `inline; filename="${receipt.fileName.replace(/"/g, '')}"`);
      res.sendFile(receipt.filePath);
    } catch (err: any) {
      if (err?.message === 'FORBIDDEN') {
        res.status(403).json({ ok: false, error: 'Accès non autorisé à ce justificatif privé.' });
        return;
      }
      res.status(404).json({ ok: false, error: 'Justificatif introuvable.' });
    }
  });

  // ==========================================
  // SANDRINO DOCS — PARTIE 11 : NOTIFICATIONS, FACTURES PDF & SUIVI 360°
  // ==========================================
  app.post('/api/members/track', (req, res) => {
    const { userId, fullName, email, phone, role, status, isRegistration, referralCode, fingerprint } = req.body || {};
    const cleanId = String(userId || '').trim();
    if (!cleanId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    const result = upsertMemberRegistry({
      userId: cleanId,
      fullName: fullName ? String(fullName) : undefined,
      email: email ? String(email) : undefined,
      phone: phone ? String(phone) : undefined,
      role: role === 'admin' ? 'admin' : 'member',
      status: status === 'suspended' ? 'suspended' : 'active',
      isRegistration: Boolean(isRegistration),
    });

    ensureMemberReferralCode(cleanId, result.record.fullName, result.record.email);

    let referralBinding: ReturnType<typeof bindReferralOnRegistration> | undefined;
    if (referralCode && String(referralCode).trim()) {
      const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
      const clientIp = fwd || req.socket.remoteAddress || '';
      referralBinding = bindReferralOnRegistration({
        sponsorCode: String(referralCode),
        refereeUserId: cleanId,
        refereeName: result.record.fullName,
        refereeEmail: result.record.email,
        refereePhone: result.record.phone,
        clientIp,
        fingerprint: fingerprint ? String(fingerprint) : undefined,
        isNewRegistration: Boolean(isRegistration || result.createdNow),
      });
    }

    res.json({
      ok: true,
      member: result.record,
      createdNow: result.createdNow,
      referralBinding,
    });
  });

  app.post('/api/support-events', (req, res) => {
    const body = req.body || {};
    if (body.action === 'status_update' && body.ticketId && body.status) {
      updateSupportMirrorStatus(String(body.ticketId), body.status);
      res.json({ ok: true });
      return;
    }
    const ticketNumber = String(body.ticketNumber || '').trim();
    const senderEmail = String(body.senderEmail || '').trim();
    const subject = String(body.subject || '').trim();
    if (!ticketNumber || !senderEmail || !subject) {
      res.status(400).json({ ok: false, error: 'Données du ticket incomplètes.' });
      return;
    }
    const nowIso = new Date().toISOString();
    mirrorSupportTicketCreated({
      id: String(body.id || ticketNumber),
      ticketNumber,
      userId: body.userId ? String(body.userId) : null,
      senderName: String(body.senderName || 'Membre SANDRINO'),
      senderEmail,
      senderPhone: body.senderPhone ? String(body.senderPhone) : undefined,
      category: String(body.category || 'support'),
      subject,
      status:
        body.status === 'in_progress' || body.status === 'answered' || body.status === 'closed'
          ? body.status
          : 'new',
      createdAt: String(body.createdAt || nowIso),
      updatedAt: String(body.updatedAt || nowIso),
    });
    res.json({ ok: true });
  });

  app.post('/api/member-notifications/:id/toggle', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    const desiredRead = typeof req.body?.isRead === 'boolean' ? req.body.isRead : undefined;
    try {
      const updated = toggleServerMemberNotificationRead(userId, req.params.id, desiredRead);
      if (!updated) {
        res.status(404).json({ ok: false, error: 'Notification introuvable.' });
        return;
      }
      res.json({ ok: true, notification: updated });
    } catch (err: any) {
      if (err?.message === 'FORBIDDEN') {
        res.status(403).json({ ok: false, error: 'Accès non autorisé à cette notification privée.' });
        return;
      }
      res.status(400).json({ ok: false, error: 'Modification impossible.' });
    }
  });

  app.delete('/api/member-notifications/read', (req, res) => {
    const userId = String(req.body?.userId || req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    const result = deleteReadServerMemberNotifications(userId);
    res.json({
      ok: true,
      deletedCount: result.deletedCount,
      items: result.remaining,
    });
  });

  app.delete('/api/member-notifications/:id', (req, res) => {
    const userId = String(req.body?.userId || req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    try {
      const result = deleteReadServerMemberNotificationById(userId, req.params.id);
      if (!result.deleted) {
        res.status(404).json({ ok: false, error: 'Notification introuvable.' });
        return;
      }
      res.json({ ok: true, deleted: true });
    } catch (err: any) {
      if (err?.message === 'FORBIDDEN') {
        res.status(403).json({ ok: false, error: 'Accès non autorisé à cette notification privée.' });
        return;
      }
      if (err?.message === 'ONLY_READ_DELETABLE') {
        res.status(400).json({
          ok: false,
          error: 'Seules les notifications déjà lues peuvent être supprimées.',
        });
        return;
      }
      res.status(400).json({ ok: false, error: 'Suppression impossible.' });
    }
  });

  // Génération & téléchargement du REÇU PDF OFFICIEL (strictement bloqué si paiement non confirmé)
  app.get('/api/docs-payments/:id/invoice-pdf', async (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    const userId = String(req.query.userId || '').trim();
    const isAdmin = adminEmail === 'petitsandrino1@gmail.com';

    const payment = getDocsPaymentById(req.params.id);
    if (!payment) {
      res.status(404).json({ ok: false, error: 'Paiement introuvable.' });
      return;
    }

    const isOwner = Boolean(userId && userId === payment.userId);
    if (!isAdmin && !isOwner) {
      res.status(403).json({
        ok: false,
        error: 'Accès refusé : ce reçu appartient à un autre compte membre.',
      });
      return;
    }

    if (payment.status !== 'validated') {
      res.status(403).json({
        ok: false,
        error:
          'Aucun reçu PDF ne peut être généré pour un paiement non confirmé (en attente ou refusé).',
      });
      return;
    }

    try {
      const pdfBuffer = await generateValidatedPaymentReceiptPdfBuffer(payment);
      const safeNum = (payment.receiptNumber || payment.id).replace(/[^A-Za-z0-9-_]/g, '_');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="recu-${safeNum}.pdf"`);
      res.setHeader('Content-Length', String(pdfBuffer.length));
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(pdfBuffer);
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        error: err?.message || 'Erreur lors de la génération du reçu PDF.',
      });
    }
  });

  app.get('/api/admin/notifications', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    const subsOverview = getAdminSubscriptionsOverview();
    const paymentsOverview = listAllDocsPaymentsAdmin();
    evaluateAdminSystemAlerts({
      accounts: subsOverview.accounts,
      pendingPayments: paymentsOverview.items,
      emitMemberNotification: addServerMemberNotification,
    });
    const items = listAdminNotifications();
    const unreadCount = getUnreadAdminNotificationsCount();
    res.json({ ok: true, items, unreadCount });
  });

  app.post('/api/admin/notifications/:id/toggle', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const desiredRead = typeof req.body?.isRead === 'boolean' ? req.body.isRead : undefined;
    const updated = toggleAdminNotificationRead(req.params.id, desiredRead);
    if (!updated) {
      res.status(404).json({ ok: false, error: 'Notification introuvable.' });
      return;
    }
    res.json({
      ok: true,
      notification: updated,
      unreadCount: getUnreadAdminNotificationsCount(),
    });
  });

  app.post('/api/admin/notifications/read-all', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    markAllAdminNotificationsRead();
    res.json({ ok: true, unreadCount: 0 });
  });

  app.delete('/api/admin/notifications/read', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const result = deleteReadAdminNotifications();
    res.json({
      ok: true,
      deletedCount: result.deletedCount,
      items: result.remaining,
      unreadCount: getUnreadAdminNotificationsCount(),
    });
  });

  app.delete('/api/admin/notifications/all', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const result = clearAllAdminNotifications();
    res.json({
      ok: true,
      deletedCount: result.deletedCount,
      items: [],
      unreadCount: 0,
    });
  });

  app.delete('/api/admin/notifications/:id', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const result = deleteReadAdminNotificationById(req.params.id);
      if (!result.deleted) {
        res.status(404).json({ ok: false, error: 'Notification introuvable.' });
        return;
      }
      res.json({
        ok: true,
        deleted: true,
        unreadCount: getUnreadAdminNotificationsCount(),
      });
    } catch (err: any) {
      if (err?.message === 'ONLY_READ_DELETABLE') {
        res.status(400).json({
          ok: false,
          error: 'Seules les notifications déjà lues peuvent être supprimées.',
        });
        return;
      }
      res.status(400).json({ ok: false, error: 'Suppression impossible.' });
    }
  });

  app.post('/api/admin/notifications/broadcast-feature', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const title = String(req.body?.title || '').trim();
    const message = String(req.body?.message || '').trim();
    if (title.length < 3 || message.length < 5) {
      res.status(400).json({ ok: false, error: 'Titre et message de l’annonce requis.' });
      return;
    }
    const subs = getAdminSubscriptionsOverview();
    const regMembers = listMembersRegistry();
    const allMemberIds = new Set<string>();
    regMembers.forEach((m) => m.userId && allMemberIds.add(m.userId));
    subs.accounts.forEach((a) => a.userId && allMemberIds.add(a.userId));
    generatedDocsStore.forEach((d) => d.userId && allMemberIds.add(d.userId));

    const sentCount = broadcastFeatureAnnouncementToMembers({
      title,
      message,
      userIds: Array.from(allMemberIds),
    });

    recordAdminDocsAction({
      adminEmail,
      category: 'member',
      action: `Annonce nouveauté SANDRINO DOCS diffusée (${sentCount} membre(s))`,
      targetId: 'broadcast_feature',
      targetLabel: title,
      details: message.slice(0, 140),
    });

    res.json({ ok: true, sentCount });
  });

  app.get('/api/admin/notification-settings', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, settings: getNotificationSettings() });
  });

  app.put('/api/admin/notification-settings', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const nextSettings = req.body?.settings;
    if (!nextSettings || typeof nextSettings !== 'object') {
      res.status(400).json({ ok: false, error: 'Paramètres de notification invalides.' });
      return;
    }
    const saved = updateNotificationSettings(nextSettings, adminEmail);
    recordAdminDocsAction({
      adminEmail,
      category: 'member',
      action: 'Mise à jour des paramètres de notifications SANDRINO DOCS',
      targetId: 'notification_settings',
      targetLabel: 'Centre de notifications',
    });
    res.json({ ok: true, settings: saved });
  });

  app.get('/api/admin/members-registry', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    const registry = listMembersRegistry();
    const byId = new Map<string, MemberRegistryRecord>();
    registry.forEach((r) => byId.set(r.userId, r));

    const subs = getAdminSubscriptionsOverview();
    subs.accounts.forEach((acc) => {
      if (!byId.has(acc.userId)) {
        const emailLower = (acc.userEmail || '').toLowerCase();
        byId.set(acc.userId, {
          userId: acc.userId,
          fullName: acc.userName || emailLower.split('@')[0] || 'Membre SANDRINO',
          email: emailLower,
          role: emailLower === 'petitsandrino1@gmail.com' ? 'admin' : 'member',
          status: acc.status === 'suspended' ? 'suspended' : 'active',
          registeredAt: acc.activatedAt || acc.updatedAt,
          lastAccessAt: acc.updatedAt,
        });
      }
    });

    res.json({
      ok: true,
      members: Array.from(byId.values()).sort((a, b) =>
        b.lastAccessAt.localeCompare(a.lastAccessAt)
      ),
    });
  });

  app.delete('/api/admin/members/:userId', (req, res) => {
    const adminEmail = String(
      req.query.adminEmail || req.body?.adminEmail || ''
    )
      .trim()
      .toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }

    const targetUserId = String(req.params.userId || '').trim();
    if (!targetUserId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }

    const regRecord = getMemberRegistryRecord(targetUserId);
    const subs = getAdminSubscriptionsOverview();
    const creditAcc = subs.accounts.find((a) => a.userId === targetUserId);
    const targetEmail = (regRecord?.email || creditAcc?.userEmail || '').toLowerCase();
    const targetLabel = regRecord?.fullName || creditAcc?.userName || targetEmail || targetUserId;

    if (targetEmail === 'petitsandrino1@gmail.com') {
      res.status(403).json({
        ok: false,
        error: 'Impossible de supprimer le compte propriétaire.',
      });
      return;
    }

    const removedFromRegistry = deleteMemberFromRegistry(targetUserId);
    const removedFromCredits = deleteMemberCreditAccount(targetUserId);

    recordAdminDocsAction({
      adminEmail,
      category: 'member',
      action: `Suppression du compte membre : ${targetLabel}`,
      targetId: targetUserId,
      targetLabel,
      details: targetEmail ? `Email : ${targetEmail}` : undefined,
    });

    res.json({
      ok: true,
      deletedUserId: targetUserId,
      removedFromRegistry,
      removedFromCredits,
    });
  });

  app.get('/api/admin/members/:userId/activity', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }

    const targetUserId = String(req.params.userId || '').trim();
    if (!targetUserId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }

    res.set('Cache-Control', 'no-store');
    const regRecord = getMemberRegistryRecord(targetUserId);
    const creditSummary = buildMemberCreditSummary(
      targetUserId,
      regRecord?.email,
      regRecord?.fullName
    );
    const plan = getPlanById(creditSummary.account.planId);

    const memberRecord: MemberRegistryRecord = regRecord || {
      userId: targetUserId,
      fullName: creditSummary.account.userName || creditSummary.account.userEmail || targetUserId,
      email: creditSummary.account.userEmail || '',
      phone: undefined,
      role:
        (creditSummary.account.userEmail || '').toLowerCase() === 'petitsandrino1@gmail.com'
          ? 'admin'
          : 'member',
      status: creditSummary.account.status === 'suspended' ? 'suspended' : 'active',
      registeredAt: creditSummary.account.activatedAt || creditSummary.account.updatedAt,
      lastAccessAt: creditSummary.account.updatedAt,
    };

    const userGenDocs = generatedDocsStore
      .filter((d) => d.userId === targetUserId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const userDrafts = draftsStore.filter((d) => d.userId === targetUserId);
    const userExports = pdfExportsStore.filter((r) => r.userId === targetUserId);
    const payments = listMemberDocsPayments(targetUserId);
    const mirrorTickets = listMemberSupportMirror(targetUserId, memberRecord.email);
    const engineTickets = listSupportTicketsByUserForOverview(targetUserId);
    const seenTk = new Set(mirrorTickets.map((t) => t.ticketNumber));
    const supportTickets = [
      ...mirrorTickets,
      ...engineTickets
        .filter((t) => !seenTk.has(t.ticketNumber))
        .map((t) => ({
          id: t.id,
          ticketNumber: t.ticketNumber,
          userId: t.userId,
          senderName: t.senderName,
          senderEmail: t.senderEmail,
          senderPhone: t.senderPhone,
          category: t.category,
          subject: t.subject,
          status: (t.status === 'resolved' ? 'closed' : t.status === 'pending' ? 'in_progress' : t.status) as 'new' | 'in_progress' | 'answered' | 'closed',
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
        })),
    ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    let daysUntilExpiry: number | null = null;
    if (creditSummary.account.expiresAt) {
      const expMs = Date.parse(creditSummary.account.expiresAt);
      if (!Number.isNaN(expMs)) {
        daysUntilExpiry = Math.ceil((expMs - Date.now()) / (24 * 60 * 60 * 1000));
      }
    }

    const subsOverview = getAdminSubscriptionsOverview();
    const userOrders = subsOverview.pendingOrders.filter((o) => o.userId === targetUserId);
    const subscriptionHistory = [
      ...userOrders.map((o) => ({
        id: o.orderId,
        planName: o.planName,
        amount: o.amount,
        status: o.status,
        date: o.createdAt,
        expiresAt:
          o.planId === creditSummary.account.planId && o.status === 'activated'
            ? creditSummary.account.expiresAt
            : null,
      })),
      ...creditSummary.transactions
        .filter((t) =>
          ['grant_free', 'admin_activate', 'admin_renew', 'admin_extend', 'suspend', 'reactivate'].includes(
            t.type
          )
        )
        .map((t) => ({
          id: t.id,
          planName: t.planName || creditSummary.account.planName,
          amount: 0,
          status: t.type,
          date: t.createdAt,
          expiresAt: creditSummary.account.expiresAt,
          reason: t.reason,
        })),
    ].sort((a, b) => b.date.localeCompare(a.date));

    recordAdminDocsAction({
      adminEmail,
      category: 'consultation',
      action: `Consultation du suivi 360° membre`,
      targetId: targetUserId,
      targetLabel: memberRecord.fullName || memberRecord.email || targetUserId,
    });

    const detail: AdminMemberActivityDetail = {
      member: memberRecord,
      creditSummary,
      currentPlanPrice: plan?.price ?? 0,
      currentPlanCredits: plan?.credits ?? creditSummary.account.creditsTotal,
      currentPlanValidityDays: plan?.validityDays ?? null,
      daysUntilExpiry,
      generatedDocsCount: userGenDocs.length,
      draftsCount: userDrafts.length,
      pdfExportsCount: userExports.length,
      recentDocuments: userGenDocs.slice(0, 15).map((d) => ({
        id: d.id,
        title: d.title || d.templateName,
        templateName: d.templateName,
        categoryName: d.categoryName,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt || d.createdAt,
      })),
      payments,
      subscriptionHistory,
      creditTransactions: creditSummary.transactions,
      supportTickets,
    };

    res.json({ ok: true, detail });
  });

  // Admin: Journal des actions administratives SANDRINO DOCS (PARTIE 9)
  app.get('/api/admin/docs-actions', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, items: listAdminDocsActions() });
  });

  app.post('/api/admin/docs-actions', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const { category, action, targetId, targetLabel, reason, details } = req.body || {};
    if (!action || typeof action !== 'string') {
      res.status(400).json({ ok: false, error: 'Libellé d’action requis.' });
      return;
    }
    const validCategories: AdminDocsActionCategory[] = [
      'subscription',
      'credits',
      'member',
      'finance',
      'template',
      'presentation',
      'consultation',
    ];
    const safeCategory: AdminDocsActionCategory = validCategories.includes(category)
      ? category
      : 'consultation';

    const item = recordAdminDocsAction({
      adminEmail,
      category: safeCategory,
      action,
      targetId,
      targetLabel,
      reason,
      details,
    });
    res.json({ ok: true, item });
  });

  // ============================================================================
  // PARTIE 12 : SERVICE CLIENT, ASSISTANCE, RÉCLAMATIONS, MESSAGERIE & FAQ
  // ============================================================================

  app.get('/api/support/settings', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, settings: getSupportCommSettings() });
  });

  app.put('/api/admin/support/settings', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    try {
      const updated = updateSupportCommSettings(adminEmail, req.body?.settings || {});
      recordAdminDocsAction({
        adminEmail,
        category: 'consultation',
        action: 'Mise à jour des paramètres Support & WhatsApp',
        targetId: 'support_comm_settings',
        targetLabel: updated.whatsappNumber || 'WhatsApp désactivé',
      });
      res.json({ ok: true, settings: updated });
    } catch (err: any) {
      if (err?.message === 'FORBIDDEN') {
        res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
        return;
      }
      res.status(400).json({ ok: false, error: err?.message || 'Erreur de mise à jour.' });
    }
  });

  // FAQ (publique & administration)
  app.get('/api/support/faq', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, items: getPublicFaqs() });
  });

  app.get('/api/admin/support/faq', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    try {
      res.set('Cache-Control', 'no-store');
      res.json({ ok: true, items: listAdminFaqs(adminEmail) });
    } catch {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
  });

  app.post('/api/admin/support/faq', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    try {
      const item = upsertAdminFaq(adminEmail, req.body || {});
      recordAdminDocsAction({
        adminEmail,
        category: 'consultation',
        action: 'Ajout d’une question FAQ SANDRINO DOCS',
        targetId: item.id,
        targetLabel: item.question,
      });
      res.json({ ok: true, item });
    } catch (err: any) {
      if (err?.message === 'FORBIDDEN') {
        res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
        return;
      }
      res.status(400).json({ ok: false, error: err?.message || 'Données FAQ invalides.' });
    }
  });

  app.put('/api/admin/support/faq/:id', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    try {
      const item = upsertAdminFaq(adminEmail, { ...(req.body || {}), id: req.params.id });
      recordAdminDocsAction({
        adminEmail,
        category: 'consultation',
        action: 'Modification d’une question FAQ SANDRINO DOCS',
        targetId: item.id,
        targetLabel: item.question,
      });
      res.json({ ok: true, item });
    } catch (err: any) {
      if (err?.message === 'FORBIDDEN') {
        res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
        return;
      }
      res.status(400).json({ ok: false, error: err?.message || 'Modification impossible.' });
    }
  });

  app.delete('/api/admin/support/faq/:id', (req, res) => {
    const adminEmail = String(req.query.adminEmail || req.body?.adminEmail || '').trim().toLowerCase();
    try {
      const deleted = deleteAdminFaq(adminEmail, req.params.id);
      if (!deleted) {
        res.status(404).json({ ok: false, error: 'Question FAQ introuvable.' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
  });

  app.post('/api/admin/support/faq/reorder', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
    try {
      const items = reorderAdminFaqs(adminEmail, orderedIds);
      res.json({ ok: true, items });
    } catch {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
  });

  // Demandes & Réclamations (Membres & Visiteurs)
  app.get('/api/support/tickets', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    const viewerUserId = String(req.query.viewerUserId || '').trim();
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    const isAdmin = adminEmail === 'petitsandrino1@gmail.com';
    if (!isAdmin && (!viewerUserId || viewerUserId !== userId)) {
      res.status(403).json({
        ok: false,
        error: 'Accès refusé : vous ne pouvez consulter que vos propres demandes.',
      });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, tickets: listMemberSupportTickets(userId) });
  });

  app.post('/api/support/tickets', (req, res) => {
    try {
      const body = req.body || {};
      // Protection anti-spam (honeypot invisible)
      if (body.website && String(body.website).trim() !== '') {
        res.status(400).json({ ok: false, error: 'Requête rejetée.' });
        return;
      }
      const requestedUserId = body.userId ? String(body.userId).trim() : null;
      const callerUserId = body.callerUserId ? String(body.callerUserId).trim() : null;
      const adminEmail = body.adminEmail ? String(body.adminEmail).trim().toLowerCase() : '';
      const isAdmin = adminEmail === 'petitsandrino1@gmail.com';
      if (requestedUserId && !isAdmin && callerUserId !== requestedUserId) {
        res.status(403).json({
          ok: false,
          error: 'Accès refusé : identifiant de session non concordant.',
        });
        return;
      }

      const result = createSupportTicketServer({
        userId: requestedUserId,
        senderName: String(body.senderName || ''),
        senderEmail: String(body.senderEmail || ''),
        senderPhone: body.senderPhone ? String(body.senderPhone) : undefined,
        category: String(body.category || "Demande d'information"),
        subject: String(body.subject || ''),
        message: String(body.message || ''),
        transactionRef: body.transactionRef ? String(body.transactionRef) : undefined,
        orderId: body.orderId ? String(body.orderId) : undefined,
        attachment: body.attachment || null,
      });
      res.json({ ok: true, ticket: result.ticket, message: result.message });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Impossible de créer la demande.' });
    }
  });

  app.get('/api/support/tickets/:id/messages', (req, res) => {
    const userId = String(req.query.userId || '').trim() || undefined;
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase() || undefined;
    try {
      res.set('Cache-Control', 'no-store');
      const messages = listSupportMessagesForCaller({
        ticketId: req.params.id,
        callerUserId: userId,
        callerAdminEmail: adminEmail,
      });
      res.json({ ok: true, messages });
    } catch (err: any) {
      if (err?.message === 'NOT_FOUND') {
        res.status(404).json({ ok: false, error: 'Demande introuvable.' });
        return;
      }
      res.status(403).json({
        ok: false,
        error: "Accès refusé : cette conversation appartient à un autre compte.",
      });
    }
  });

  app.post('/api/support/tickets/:id/messages', (req, res) => {
    const body = req.body || {};
    try {
      const result = replyToSupportTicketServer({
        ticketId: req.params.id,
        callerUserId: body.userId ? String(body.userId).trim() : undefined,
        callerAdminEmail: body.adminEmail ? String(body.adminEmail).trim().toLowerCase() : undefined,
        senderName: String(body.senderName || ''),
        message: String(body.message || ''),
        attachment: body.attachment || null,
      });
      if (body.adminEmail) {
        recordAdminDocsAction({
          adminEmail: String(body.adminEmail).trim().toLowerCase(),
          category: 'consultation',
          action: `Réponse support envoyée (${result.ticket.ticketNumber})`,
          targetId: result.ticket.id,
          targetLabel: result.ticket.subject,
        });
      }
      res.json({ ok: true, ticket: result.ticket, message: result.message });
    } catch (err: any) {
      if (err?.message === 'FORBIDDEN') {
        res.status(403).json({
          ok: false,
          error: 'Accès refusé : impossible de modifier ou répondre à une demande tierce.',
        });
        return;
      }
      if (err?.message === 'NOT_FOUND') {
        res.status(404).json({ ok: false, error: 'Demande introuvable.' });
        return;
      }
      res.status(400).json({ ok: false, error: err?.message || 'Erreur lors de la réponse.' });
    }
  });

  app.get('/api/support/attachments/:attachmentId', (req, res) => {
    const userId = String(req.query.userId || '').trim() || undefined;
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase() || undefined;
    try {
      const file = getAuthorizedSupportAttachment({
        attachmentId: req.params.attachmentId,
        callerUserId: userId,
        callerAdminEmail: adminEmail,
      });
      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('Cache-Control', 'private, no-store');
      const safeFileName = String(file.fileName || 'piece-jointe').replace(/["\r\n]/g, '_');
      res.setHeader('Content-Disposition', `inline; filename="${safeFileName}"`);
      res.sendFile(file.filePath);
    } catch (err: any) {
      if (err?.message === 'FORBIDDEN') {
        res.status(403).json({ ok: false, error: 'Accès refusé à cette pièce jointe.' });
        return;
      }
      res.status(404).json({ ok: false, error: 'Pièce jointe introuvable.' });
    }
  });

  // Administration Support DOCS
  app.get('/api/admin/support/tickets', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    try {
      res.set('Cache-Control', 'no-store');
      const data = listAllAdminSupportTickets(adminEmail);
      res.json({ ok: true, ...data });
    } catch {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
  });

  app.patch('/api/admin/support/tickets/:id', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    try {
      const ticket = updateSupportTicketAdmin({
        adminEmail,
        ticketId: req.params.id,
        status: req.body?.status as SupportTicketStatus | undefined,
        priority: req.body?.priority as SupportTicketPriority | undefined,
      });
      recordAdminDocsAction({
        adminEmail,
        category: 'consultation',
        action: `Mise à jour support (${ticket.ticketNumber})`,
        targetId: ticket.id,
        targetLabel: `Statut: ${ticket.status} · Priorité: ${ticket.priority}`,
      });
      res.json({ ok: true, ticket });
    } catch (err: any) {
      if (err?.message === 'FORBIDDEN') {
        res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
        return;
      }
      if (err?.message === 'NOT_FOUND') {
        res.status(404).json({ ok: false, error: 'Demande introuvable.' });
        return;
      }
      res.status(400).json({ ok: false, error: err?.message || 'Mise à jour impossible.' });
    }
  });

  app.post('/api/admin/support/tickets/:id/notes', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    try {
      const note = addInternalNoteAdmin({
        adminEmail,
        authorName: String(req.body?.authorName || 'Administration SANDRINO'),
        ticketId: req.params.id,
        content: String(req.body?.content || ''),
      });
      res.json({ ok: true, note });
    } catch (err: any) {
      if (err?.message === 'FORBIDDEN') {
        res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
        return;
      }
      if (err?.message === 'NOT_FOUND') {
        res.status(404).json({ ok: false, error: 'Demande introuvable.' });
        return;
      }
      res.status(400).json({ ok: false, error: err?.message || 'Impossible d’ajouter la note.' });
    }
  });

  // Canonical price verification endpoint (supports dynamically added products, services & plans)
  app.post('/api/orders/verify-price', (req, res) => {
    const { type, id } = req.body || {};
    let basePrice: number | null = null;
    let title = '';

    if (type === 'product') {
      const found = catalogStore.products.find((p) => p.id === id);
      if (found) {
        basePrice = found.price;
        title = found.name;
      }
    } else if (type === 'service') {
      const found = catalogStore.services.find((s) => s.id === id);
      if (found) {
        basePrice = found.price;
        title = found.title;
      }
    } else if (type === 'subscription') {
      const found = getPlanById(String(id || '')) || SUBSCRIPTION_PLANS.find((p) => p.id === id);
      if (found && found.isActive !== false) {
        basePrice = found.price;
        title = found.name;
      }
    }

    if (basePrice === null) {
      res.status(404).json({ ok: false, error: 'Article introuvable dans le catalogue canonique.' });
      return;
    }

    res.json({
      ok: true,
      title,
      basePrice,
      finalPrice: basePrice,
    });
  });

  // ==========================================
  // COMMANDES & DÉCLARATIONS (PERSISTANCE SERVEUR + SUPPRESSION MEMBRE/ADMIN)
  // ==========================================
  app.get('/api/orders', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    const userId = String(req.query.userId || '').trim();
    res.set('Cache-Control', 'no-store');

    if (adminEmail === 'petitsandrino1@gmail.com') {
      res.json({
        ok: true,
        orders: [...ordersStore].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        declarations: [...paymentDeclarationsStore].sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        ),
      });
      return;
    }

    if (!userId) {
      res.status(403).json({ ok: false, error: 'Accès privé refusé.' });
      return;
    }

    res.json({
      ok: true,
      orders: ordersStore
        .filter((o) => o.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      declarations: paymentDeclarationsStore
        .filter((d) => d.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    });
  });

  app.post('/api/orders', (req, res) => {
    const incoming = req.body?.order as Order | undefined;
    if (!incoming || !incoming.id || !incoming.userId || !incoming.orderNumber) {
      res.status(400).json({ ok: false, error: 'Données de commande incomplètes.' });
      return;
    }
    const existingIdx = ordersStore.findIndex(
      (o) => o.id === incoming.id || o.orderNumber === incoming.orderNumber
    );
    if (existingIdx !== -1) {
      ordersStore[existingIdx] = { ...ordersStore[existingIdx], ...incoming };
    } else {
      ordersStore.unshift(incoming);
    }
    writeOrdersStore(ordersStore);
    res.json({ ok: true, order: incoming });
  });

  app.post('/api/payment-declarations', (req, res) => {
    const decl = req.body?.declaration as PaymentDeclaration | undefined;
    if (!decl || !decl.id || !decl.userId || !decl.orderNumber) {
      res.status(400).json({ ok: false, error: 'Déclaration de paiement incomplète.' });
      return;
    }
    const existingIdx = paymentDeclarationsStore.findIndex((d) => d.id === decl.id);
    if (existingIdx !== -1) {
      paymentDeclarationsStore[existingIdx] = { ...paymentDeclarationsStore[existingIdx], ...decl };
    } else {
      paymentDeclarationsStore.unshift(decl);
    }
    writePaymentDeclarationsStore(paymentDeclarationsStore);

    const now = new Date().toISOString();
    let orderChanged = false;
    ordersStore = ordersStore.map((o) => {
      if (o.id === decl.orderId || o.orderNumber === decl.orderNumber) {
        orderChanged = true;
        return {
          ...o,
          paymentStatus: 'payment_declared',
          paymentMethod: decl.paymentMethod,
          paymentDetails: {
            senderPhone: decl.senderPhone,
            transactionRef: decl.transactionRef,
            paymentDate: decl.paymentDate,
            receiptUrl: decl.receiptUrl,
          },
          updatedAt: now,
        };
      }
      return o;
    });
    if (orderChanged) writeOrdersStore(ordersStore);

    res.json({ ok: true, declaration: decl });
  });

  app.patch('/api/orders/:orderId/status', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const orderId = String(req.params.orderId || '').trim();
    const orderNumber = String(req.body?.orderNumber || '').trim();
    const now = new Date().toISOString();

    let found = false;
    ordersStore = ordersStore.map((o) => {
      if (o.id === orderId || (orderNumber && o.orderNumber === orderNumber)) {
        found = true;
        return {
          ...o,
          ...(req.body?.orderStatus ? { orderStatus: req.body.orderStatus } : {}),
          ...(req.body?.paymentStatus ? { paymentStatus: req.body.paymentStatus } : {}),
          updatedAt: now,
        };
      }
      return o;
    });
    if (found) writeOrdersStore(ordersStore);

    if (req.body?.declarationId && (req.body?.paymentStatus === 'paid' || req.body?.paymentStatus === 'rejected')) {
      paymentDeclarationsStore = paymentDeclarationsStore.map((d) =>
        d.id === req.body.declarationId
          ? {
              ...d,
              status: req.body.paymentStatus,
              adminNote:
                typeof req.body?.adminNote === 'string' && req.body.adminNote
                  ? req.body.adminNote
                  : 'Vérifié par Administration SANDRINO',
            }
          : d
      );
      writePaymentDeclarationsStore(paymentDeclarationsStore);
    }

    res.json({ ok: true });
  });

  app.delete('/api/orders/:orderId', (req, res) => {
    const orderId = String(req.params.orderId || '').trim();
    const adminEmail = String(req.query.adminEmail || req.body?.adminEmail || '').trim().toLowerCase();
    const userId = String(req.query.userId || req.body?.userId || '').trim();
    const isAdmin = adminEmail === 'petitsandrino1@gmail.com';

    if (!isAdmin && !userId) {
      res.status(403).json({ ok: false, error: 'Autorisation requise pour supprimer cette commande.' });
      return;
    }

    const target = ordersStore.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (target && !isAdmin && target.userId !== userId) {
      res.status(403).json({ ok: false, error: 'Vous ne pouvez supprimer que vos propres commandes.' });
      return;
    }

    const matchedOrderNumber = target?.orderNumber || String(req.query.orderNumber || '').trim();
    ordersStore = ordersStore.filter(
      (o) =>
        o.id !== orderId &&
        (!matchedOrderNumber || o.orderNumber !== matchedOrderNumber) &&
        (isAdmin || o.id !== orderId)
    );
    writeOrdersStore(ordersStore);

    paymentDeclarationsStore = paymentDeclarationsStore.filter(
      (d) =>
        d.orderId !== orderId &&
        (!matchedOrderNumber || d.orderNumber !== matchedOrderNumber)
    );
    writePaymentDeclarationsStore(paymentDeclarationsStore);

    if (isAdmin) {
      recordAdminDocsAction({
        adminEmail,
        category: 'finance',
        action: `Suppression de commande (${matchedOrderNumber || orderId})`,
        targetId: orderId,
        targetLabel: matchedOrderNumber || orderId,
      });
    }

    res.json({ ok: true });
  });

  app.delete('/api/admin/payment-declarations', (req, res) => {
    const adminEmail = String(req.query.adminEmail || req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const before = paymentDeclarationsStore.length;
    paymentDeclarationsStore = paymentDeclarationsStore.filter(
      (d) => d.status !== 'paid' && d.status !== 'rejected'
    );
    writePaymentDeclarationsStore(paymentDeclarationsStore);
    res.json({ ok: true, deletedCount: before - paymentDeclarationsStore.length });
  });

  app.delete('/api/admin/payment-declarations/:id', (req, res) => {
    const adminEmail = String(req.query.adminEmail || req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    paymentDeclarationsStore = paymentDeclarationsStore.filter((d) => d.id !== req.params.id);
    writePaymentDeclarationsStore(paymentDeclarationsStore);
    res.json({ ok: true });
  });

  // Order alert notification endpoint
  app.post('/api/orders/notify', (req, res) => {
    const { orderNumber, amount, paymentMethod, senderPhone } = req.body || {};
    if (!orderNumber) {
      res.status(400).json({ ok: false, error: 'Missing orderNumber' });
      return;
    }
    res.json({
      ok: true,
      receivedAt: new Date().toISOString(),
      orderNumber,
      amount,
      paymentMethod,
      senderPhone,
      whatsappTarget: '+22892395727',
      smsTarget: '+22873278696',
    });
  });

  // Transactional confirmation email (Resend / SendGrid — admin only + escaped HTML)
  app.post('/api/orders/send-confirmation-email', async (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const { to, customerName, orderNumber, amount, paymentMethod } = req.body || {};
    if (!to || !orderNumber) {
      res.status(400).json({ ok: false, error: 'Missing recipient or orderNumber' });
      return;
    }

    const provider = (process.env.EMAIL_PROVIDER || 'resend').toLowerCase();
    const resendKey = process.env.RESEND_API_KEY?.trim();
    const sendgridKey = process.env.SENDGRID_API_KEY?.trim();
    const fromEmail = process.env.EMAIL_FROM?.trim() || 'SANDRINO <noreply@sandrino.app>';
    const rawContact = process.env.ADMIN_CONTACT_EMAIL?.trim() || '';
    const replyTo =
      rawContact && rawContact.toLowerCase() !== 'petitsandrino1@gmail.com'
        ? rawContact
        : 'contact@sandrino.tg';
    const appUrl = resolvePublicAppUrl(req) || 'http://localhost:3000';

    const safeCustomerName = escapeHtmlServer(String(customerName || 'Membre SANDRINO'));
    const safeOrderNumber = escapeHtmlServer(String(orderNumber));
    const safePaymentMethod = escapeHtmlServer(String(paymentMethod || 'Mobile Money'));
    const safeReplyTo = escapeHtmlServer(replyTo);

    const subject = `Paiement confirmé — Commande ${String(orderNumber).replace(/[\r\n]/g, '')} | SANDRINO`;
    const html = `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#0B1730">
        <h2 style="color:#16A36A;">Paiement validé avec succès</h2>
        <p>Bonjour <strong>${safeCustomerName}</strong>,</p>
        <p>Votre paiement de <strong>${Number(amount || 0).toLocaleString('fr-FR')} FCFA</strong> via <strong>${safePaymentMethod}</strong> pour la commande <strong>${safeOrderNumber}</strong> a été validé.</p>
        <p>Vos ressources numériques et avantages sont désormais accessibles dans votre Espace Membre :</p>
        <p><a href="${appUrl}/dashboard" style="display:inline-block;padding:12px 20px;background:#16A36A;color:#fff;text-decoration:none;border-radius:8px;font-weight:bold;">Accéder à mon Espace Membre</a></p>
        <p style="font-size:12px;color:#64748b;margin-top:24px;">Support SANDRINO : ${safeReplyTo} · WhatsApp : +22892395727</p>
      </div>
    `;

    try {
      if (provider === 'sendgrid' && sendgridKey) {
        const sgRes = await fetch('https://api.sendgrid.com/v3/mail/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${sendgridKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            personalizations: [{ to: [{ email: to }] }],
            from: { email: fromEmail.replace(/.*<|>.*$/g, '') || 'noreply@sandrino.app', name: 'SANDRINO' },
            reply_to: { email: replyTo },
            subject,
            content: [{ type: 'text/html', value: html }],
          }),
        });
        res.json({ ok: sgRes.ok, sent: sgRes.ok, provider: 'sendgrid' });
        return;
      }

      if (resendKey) {
        const rsRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [to],
            reply_to: replyTo,
            subject,
            html,
          }),
        });
        res.json({ ok: rsRes.ok, sent: rsRes.ok, provider: 'resend' });
        return;
      }

      res.json({
        ok: true,
        sent: false,
        reason: 'EMAIL_NOT_CONFIGURED',
      });
    } catch (err: any) {
      recordSystemError({
        category: 'email',
        source: 'POST /api/orders/send-confirmation-email',
        message: err?.message || 'Échec envoi e-mail de confirmation.',
      });
      res.status(500).json({ ok: false, error: "Échec de l'envoi de l'e-mail de confirmation." });
    }
  });

  // ==========================================
  // SANDRINO DOCS — PARTIE 14 : PARRAINAGE, FIDÉLITÉ & RÉCOMPENSES
  // ==========================================
  app.get('/api/referral-program/public', (req, res) => {
    const refCode = req.query.ref ? String(req.query.ref) : undefined;
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, data: getPublicReferralProgramPayload(refCode) });
  });

  app.post('/api/referrals/track-click', (req, res) => {
    const code = String(req.body?.code || '').trim();
    const visitorToken = req.body?.visitorToken ? String(req.body.visitorToken) : undefined;
    const preview = trackReferralClick(code, visitorToken);
    res.json({ ok: true, preview });
  });

  app.post('/api/referrals/bind', (req, res) => {
    const { sponsorCode, refereeUserId, refereeName, refereeEmail, refereePhone, fingerprint, isNewRegistration } =
      req.body || {};
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const clientIp = fwd || req.socket.remoteAddress || '';
    const outcome = bindReferralOnRegistration({
      sponsorCode: String(sponsorCode || ''),
      refereeUserId: String(refereeUserId || ''),
      refereeName: refereeName ? String(refereeName) : undefined,
      refereeEmail: refereeEmail ? String(refereeEmail) : undefined,
      refereePhone: refereePhone ? String(refereePhone) : undefined,
      clientIp,
      fingerprint: fingerprint ? String(fingerprint) : undefined,
      isNewRegistration: Boolean(isNewRegistration),
    });
    res.json({ ok: outcome.bound || outcome.reasonCode === 'already_bound', ...outcome });
  });

  app.get('/api/referrals/me', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    const userEmail = req.query.userEmail ? String(req.query.userEmail) : undefined;
    const userName = req.query.userName ? String(req.query.userName) : undefined;
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, dashboard: getMemberReferralDashboard(userId, userEmail, userName) });
  });

  app.get('/api/loyalty/discount-preview', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    const planId = req.query.planId ? String(req.query.planId) : undefined;
    if (!userId) {
      res.json({ ok: true, discount: null });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, discount: getBestApplicableLoyaltyDiscount(userId, planId) });
  });

  app.post('/api/loyalty/community-action', (req, res) => {
    const { userId, userEmail, userName, actionType } = req.body || {};
    const cleanId = String(userId || '').trim();
    if (!cleanId) {
      res.status(400).json({ ok: false, error: 'Identifiant membre requis.' });
      return;
    }
    const result = recordCommunityParticipationAction({
      userId: cleanId,
      userEmail: userEmail ? String(userEmail) : undefined,
      userName: userName ? String(userName) : undefined,
      actionType: String(actionType || 'share'),
    });
    res.json({ ok: true, ...result });
  });

  app.get('/api/admin/referral-loyalty', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, overview: getAdminReferralLoyaltyOverview() });
  });

  app.put('/api/admin/referral-config', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const config = updateReferralProgramConfig(req.body?.config || {}, adminEmail);
    recordAdminDocsAction({
      adminEmail,
      category: 'finance',
      action: 'Configuration du programme de parrainage mise à jour',
      targetLabel: config.enabled ? 'Programme actif' : 'Programme désactivé',
      details: `Parrain: +${config.sponsorBonusCredits} · Filleul: +${config.refereeBonusCredits} · Validité: ${config.bonusValidityDays ?? 'illimitée'} j`,
    });
    res.json({ ok: true, config });
  });

  app.put('/api/admin/loyalty-config', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const config = updateLoyaltyProgramConfig(req.body?.config || {}, adminEmail);
    recordAdminDocsAction({
      adminEmail,
      category: 'finance',
      action: 'Configuration du programme de fidélité mise à jour',
      targetLabel: config.enabled ? 'Fidélité active' : 'Fidélité désactivée',
      details: `${config.tiers.length} niveaux · ${config.rules.length} règles configurées`,
    });
    res.json({ ok: true, config });
  });

  app.post('/api/admin/referrals/:sponsorUserId/suspend', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const codeRecord = suspendSponsorByAdmin({
        adminEmail,
        sponsorUserId: req.params.sponsorUserId,
        suspended: Boolean(req.body?.suspended),
        reason: String(req.body?.reason || ''),
      });
      recordAdminDocsAction({
        adminEmail,
        category: 'member',
        action: codeRecord.suspended ? 'Compte parrain suspendu (anti-fraude)' : 'Compte parrain réactivé',
        targetId: codeRecord.userId,
        targetLabel: codeRecord.userName || codeRecord.code,
        reason: String(req.body?.reason || ''),
      });
      res.json({ ok: true, codeRecord });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Action impossible.' });
    }
  });

  app.post('/api/admin/rewards/manual-adjust', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const result = applyManualRewardCorrectionByAdmin({
        adminEmail,
        userId: String(req.body?.userId || ''),
        creditsDelta: Number(req.body?.creditsDelta || 0),
        validityDays:
          req.body?.validityDays === null || req.body?.validityDays === ''
            ? null
            : req.body?.validityDays !== undefined
            ? Number(req.body.validityDays)
            : undefined,
        perkLabel: req.body?.perkLabel ? String(req.body.perkLabel) : undefined,
        discountPercent: req.body?.discountPercent ? Number(req.body.discountPercent) : undefined,
        reason: String(req.body?.reason || ''),
      });
      recordAdminDocsAction({
        adminEmail,
        category: 'credits',
        action: 'Correction manuelle récompense / bonus',
        targetId: String(req.body?.userId || ''),
        reason: String(req.body?.reason || ''),
        details: `Crédits: ${req.body?.creditsDelta || 0} · Réduction: ${req.body?.discountPercent || 0}%`,
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Correction impossible.' });
    }
  });

  // ==========================================
  // SANDRINO AFFILIATION — PARTIE 2 : INSCRIPTION ET ACTIVATION DES AFFILIÉS
  // ==========================================
  app.get('/api/affiliation/me', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    const viewerUserId = String(req.query.viewerUserId || '').trim();
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!userId) {
      res.status(401).json({
        ok: false,
        error: 'Connexion requise pour consulter votre dossier d’affiliation.',
      });
      return;
    }
    if (!isAuthorizedAdminEmail(adminEmail) && (!viewerUserId || viewerUserId !== userId)) {
      res.status(403).json({
        ok: false,
        error: 'Accès refusé : vous ne pouvez consulter que votre propre dossier affilié.',
      });
      return;
    }
    try {
      res.set('Cache-Control', 'no-store');
      const result = getAffiliateDossierForMember(userId);
      res.json({ ok: true, ...result });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de charger votre dossier affilié.',
      });
    }
  });

  app.post('/api/affiliation/apply', (req, res) => {
    const callerUserId = String(req.body?.callerUserId || '').trim();
    const targetUserId = String(req.body?.userId || '').trim();
    if (!targetUserId) {
      res.status(401).json({
        ok: false,
        error: 'Connexion membre requise pour soumettre une demande d’affiliation.',
      });
      return;
    }
    if (!callerUserId || callerUserId !== targetUserId) {
      res.status(403).json({
        ok: false,
        error: 'Action interdite : vous ne pouvez soumettre une demande que pour votre propre compte.',
      });
      return;
    }
    try {
      const result = submitAffiliateApplication(req.body || {});
      res.status(201).json({ ok: true, ...result });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible d’enregistrer votre demande d’affiliation.',
      });
    }
  });

  app.all('/api/affiliation/status', (_req, res) => {
    res.status(403).json({
      ok: false,
      error: 'Action interdite : seul un administrateur autorisé peut activer ou modifier un statut affilié.',
    });
  });

  app.get('/api/admin/affiliation/dossiers', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const overview = listAffiliateDossiersForAdmin(adminEmail, {
        search: String(req.query.search || ''),
        status: String(req.query.status || 'all'),
      });
      res.set('Cache-Control', 'no-store');
      res.json({ ok: true, overview });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({ ok: false, error: err?.message || 'Chargement impossible.' });
    }
  });

  app.post('/api/admin/affiliation/dossiers/:id/review', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({
        ok: false,
        error: 'Action interdite : accès administrateur requis pour valider un affilié.',
      });
      return;
    }
    try {
      const dossier = reviewAffiliateDossierByAdmin({
        dossierId: String(req.params.id || ''),
        action: req.body?.action,
        adminId: req.body?.adminId ? String(req.body.adminId) : undefined,
        adminEmail,
        reason: req.body?.reason ? String(req.body.reason) : undefined,
        adminNote: req.body?.adminNote ? String(req.body.adminNote) : undefined,
        allowResubmission: Boolean(req.body?.allowResubmission),
      });
      res.json({ ok: true, dossier });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Action administrative impossible.',
      });
    }
  });

  // ==========================================
  // SANDRINO AFFILIATION — PARTIE 3 : LIENS PERSONNELS, CLICS & PRÉPARATION ATTRIBUTION
  // ==========================================
  app.get('/api/affiliation/links/me', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    const viewerUserId = String(req.query.viewerUserId || '').trim();
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!userId) {
      res.status(401).json({
        ok: false,
        error: 'Connexion requise pour accéder à vos liens d’affiliation.',
      });
      return;
    }
    if (!isAuthorizedAdminEmail(adminEmail) && (!viewerUserId || viewerUserId !== userId)) {
      res.status(403).json({
        ok: false,
        error: 'Accès refusé : vous ne pouvez consulter que vos propres liens d’affiliation.',
      });
      return;
    }
    try {
      res.set('Cache-Control', 'no-store');
      const payload = getAffiliateLinksForMember(userId);
      res.json({ ok: true, ...payload });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de charger vos liens d’affiliation.',
      });
    }
  });

  app.post('/api/affiliation/links/generate', (req, res) => {
    const callerUserId = String(req.body?.callerUserId || '').trim();
    const userId = String(req.body?.userId || '').trim();
    if (!userId) {
      res.status(401).json({
        ok: false,
        error: 'Connexion membre requise pour générer un lien d’affiliation.',
      });
      return;
    }
    if (!callerUserId || callerUserId !== userId) {
      res.status(403).json({
        ok: false,
        error: 'Action interdite : vous ne pouvez pas générer de lien pour un autre membre.',
      });
      return;
    }
    if (req.body?.referralCode || req.body?.affiliateCodeId) {
      res.status(403).json({
        ok: false,
        error: 'Action interdite : vous ne pouvez pas modifier ou choisir un code personnel.',
      });
      return;
    }
    try {
      const link = generateAffiliateLinkForMember({
        userId,
        targetType: req.body?.targetType,
        targetId: String(req.body?.targetId || ''),
      });
      res.status(201).json({ ok: true, link });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de générer ce lien d’affiliation.',
      });
    }
  });

  app.all('/api/affiliation/code', (_req, res) => {
    res.status(403).json({
      ok: false,
      error:
        'Action interdite : un affilié ne peut pas modifier son identifiant personnel ou choisir le code d’un autre membre.',
    });
  });

  app.post('/api/affiliation/track-click', (req, res) => {
    const ip =
      String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const result = trackAffiliateClick({
      code: String(req.body?.code || ''),
      pathname: req.body?.pathname ? String(req.body.pathname) : undefined,
      targetType: req.body?.targetType ? String(req.body.targetType) : undefined,
      targetId: req.body?.targetId ? String(req.body.targetId) : undefined,
      visitorToken: req.body?.visitorToken ? String(req.body.visitorToken) : undefined,
      viewerUserId: req.body?.viewerUserId ? String(req.body.viewerUserId) : undefined,
      ip,
      userAgent: req.headers['user-agent'] ? String(req.headers['user-agent']) : undefined,
      dnt: req.headers.dnt ? String(req.headers.dnt) : undefined,
    });
    res.json(result);
  });

  app.post('/api/affiliation/attribute-order', (req, res) => {
    const callerUserId = String(req.body?.callerUserId || '').trim();
    const buyerUserId = String(req.body?.buyerUserId || '').trim();
    if (!buyerUserId) {
      res.status(401).json({ ok: false, error: 'Connexion acheteur requise.' });
      return;
    }
    if (!callerUserId || callerUserId !== buyerUserId) {
      res.status(403).json({
        ok: false,
        error: 'Identité acheteur invalide pour l’attribution.',
      });
      return;
    }
    try {
      const attribution = attributeOrderToAffiliate({
        orderId: String(req.body?.orderId || ''),
        orderNumber: String(req.body?.orderNumber || ''),
        buyerUserId,
        buyerEmail: req.body?.buyerEmail ? String(req.body.buyerEmail) : undefined,
        buyerPhone: req.body?.buyerPhone ? String(req.body.buyerPhone) : undefined,
        affiliateCode: String(req.body?.affiliateCode || ''),
        linkId: req.body?.linkId ? String(req.body.linkId) : undefined,
        visitorToken: req.body?.visitorToken ? String(req.body.visitorToken) : undefined,
        attributedAtHint: req.body?.attributedAtHint
          ? String(req.body.attributedAtHint)
          : undefined,
        initialPaymentStatus:
          req.body?.initialPaymentStatus === 'pending_payment'
            ? 'pending_payment'
            : 'payment_declared',
        paymentMethod: req.body?.paymentMethod ? String(req.body.paymentMethod) : undefined,
        transactionRef: req.body?.transactionRef ? String(req.body.transactionRef) : undefined,
        items: Array.isArray(req.body?.items) ? req.body.items : undefined,
        totalAmount:
          req.body?.totalAmount !== undefined ? Number(req.body.totalAmount) : undefined,
      });
      res.status(201).json({ ok: true, attribution });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Attribution de commande impossible.',
      });
    }
  });

  app.post('/api/affiliation/orders/declare-payment', (req, res) => {
    const callerUserId = String(req.body?.callerUserId || '').trim();
    const buyerUserId = String(req.body?.buyerUserId || '').trim();
    if (!buyerUserId) {
      res.status(401).json({ ok: false, error: 'Connexion acheteur requise.' });
      return;
    }
    if (!callerUserId || callerUserId !== buyerUserId) {
      res.status(403).json({
        ok: false,
        error: 'Action interdite : vous ne pouvez déclarer un paiement que pour votre propre commande.',
      });
      return;
    }
    try {
      const attribution = declareOrderPaymentForAttribution({
        orderNumber: String(req.body?.orderNumber || ''),
        buyerUserId,
        paymentMethod: req.body?.paymentMethod ? String(req.body.paymentMethod) : undefined,
        transactionRef: req.body?.transactionRef ? String(req.body.transactionRef) : undefined,
      });
      res.json({ ok: true, attribution });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Mise à jour du paiement impossible.',
      });
    }
  });

  app.all('/api/affiliation/orders/update-affiliate', (_req, res) => {
    res.status(403).json({
      ok: false,
      error:
        'Action interdite : l’attribution affiliée d’une commande est définitive et ne peut être modifiée ni forcée par un utilisateur.',
    });
  });

  app.get('/api/admin/affiliation/links', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const overview = listAffiliateLinksForAdmin(adminEmail, {
        search: String(req.query.search || ''),
        status: String(req.query.status || 'all'),
      });
      res.set('Cache-Control', 'no-store');
      res.json({ ok: true, overview });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({ ok: false, error: err?.message || 'Chargement impossible.' });
    }
  });

  app.post('/api/admin/affiliation/links/:linkId/toggle', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const link = toggleAffiliateLinkByAdmin({
        linkId: String(req.params.linkId || ''),
        isActive: Boolean(req.body?.isActive),
        reason: req.body?.reason ? String(req.body.reason) : undefined,
        adminEmail,
      });
      res.json({ ok: true, link });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({ ok: false, error: err?.message || 'Modification impossible.' });
    }
  });

  // ==========================================
  // SANDRINO AFFILIATION — PARTIE 4 : PRODUITS ÉLIGIBLES, COMMISSIONS & VENTES ATTRIBUÉES
  // ==========================================
  app.get('/api/affiliation/part4/me', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    const viewerUserId = String(req.query.viewerUserId || '').trim();
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!userId) {
      res.status(401).json({
        ok: false,
        error: 'Connexion requise pour consulter vos ventes et commissions.',
      });
      return;
    }
    if (!isAuthorizedAdminEmail(adminEmail) && (!viewerUserId || viewerUserId !== userId)) {
      res.status(403).json({
        ok: false,
        error: 'Accès refusé : vous ne pouvez consulter que vos propres ventes et commissions.',
      });
      return;
    }
    try {
      res.set('Cache-Control', 'no-store');
      const data = getMemberAffiliationPart4Data(userId);
      res.json({ ok: true, data });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de charger vos commissions d’affiliation.',
      });
    }
  });

  app.all('/api/affiliation/commissions/validate', (_req, res) => {
    res.status(403).json({
      ok: false,
      error:
        'Action interdite : seul un administrateur autorisé peut valider ou modifier une commission.',
    });
  });

  app.all('/api/affiliation/commissions/modify', (_req, res) => {
    res.status(403).json({
      ok: false,
      error:
        'Action interdite : seul un administrateur autorisé peut modifier ou corriger une commission.',
    });
  });

  app.all('/api/affiliation/commissions/update', (_req, res) => {
    res.status(403).json({
      ok: false,
      error:
        'Action interdite : seul un administrateur autorisé peut mettre à jour une commission.',
    });
  });

  app.get('/api/admin/affiliation/part4/overview', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      res.set('Cache-Control', 'no-store');
      const overview = getAdminAffiliatePart4Overview(adminEmail);
      res.json({ ok: true, overview });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({ ok: false, error: err?.message || 'Chargement impossible.' });
    }
  });

  app.put('/api/admin/affiliation/config', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const config = updateAffiliateConfigByAdmin({
        adminEmail,
        config: req.body?.config || {},
      });
      res.json({ ok: true, config });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de mettre à jour la configuration.',
      });
    }
  });

  app.put('/api/admin/affiliation/offer-rules', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const rule = upsertAffiliateOfferRuleByAdmin({
        adminEmail,
        targetType: req.body?.targetType,
        targetId: String(req.body?.targetId || ''),
        eligible: Boolean(req.body?.eligible),
        useCustomCommission: Boolean(req.body?.useCustomCommission),
        commissionMode: req.body?.commissionMode,
        commissionValue:
          req.body?.commissionValue !== undefined
            ? Number(req.body.commissionValue)
            : undefined,
        promotionConditions:
          req.body?.promotionConditions !== undefined
            ? String(req.body.promotionConditions)
            : undefined,
      });
      res.json({ ok: true, rule });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de mettre à jour cette offre.',
      });
    }
  });

  app.post('/api/admin/affiliation/commissions/:id/review', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({
        ok: false,
        error: 'Action interdite : accès administrateur requis pour valider une commission.',
      });
      return;
    }
    try {
      const rawAction = String(req.body?.action || '').trim();
      const action: 'approve' | 'reject' | 'cancel' | 'release' =
        rawAction === 'approve' ||
        rawAction === 'reject' ||
        rawAction === 'cancel' ||
        rawAction === 'release'
          ? rawAction
          : ('invalid' as any);
      const commission = reviewAffiliateCommissionByAdmin({
        commissionId: String(req.params.id || ''),
        action,
        reason: req.body?.reason ? String(req.body.reason) : undefined,
        adminEmail,
      });
      res.json({ ok: true, commission });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Validation de la commission impossible.',
      });
    }
  });

  app.post('/api/admin/affiliation/commissions/:id/correct', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({
        ok: false,
        error: 'Action interdite : accès administrateur requis pour corriger une commission.',
      });
      return;
    }
    try {
      const result = correctAffiliateCommissionByAdmin({
        commissionId: String(req.params.id || ''),
        newCommissionAmountFcfa: Number(req.body?.newCommissionAmountFcfa),
        reason: String(req.body?.reason || ''),
        adminEmail,
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Correction de la commission impossible.',
      });
    }
  });

  app.post('/api/admin/affiliation/orders/sync-payment', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const rawStatus = String(req.body?.paymentStatus || '').trim();
      const paymentStatus:
        | 'payment_verifying'
        | 'paid'
        | 'rejected'
        | 'cancelled'
        | 'refunded' =
        rawStatus === 'paid' ||
        rawStatus === 'payment_verifying' ||
        rawStatus === 'cancelled' ||
        rawStatus === 'refunded'
          ? rawStatus
          : 'rejected';
      const syncResult = syncAffiliateCommissionOnPaymentStatus({
        orderNumber: String(req.body?.orderNumber || ''),
        paymentStatus,
        amountPaid:
          req.body?.amountPaid !== undefined ? Number(req.body.amountPaid) : undefined,
        note: req.body?.note ? String(req.body.note) : undefined,
        adminEmail,
      });
      res.json({ ok: true, ...syncResult });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Synchronisation du paiement impossible.',
      });
    }
  });

  app.post('/api/admin/affiliation/orders/partial-refund', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const result = applyPartialRefundOnOrderByAdmin({
        orderNumber: String(req.body?.orderNumber || ''),
        refundedAmountFcfa: Number(req.body?.refundedAmountFcfa),
        reason: String(req.body?.reason || ''),
        adminEmail,
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Remboursement partiel impossible.',
      });
    }
  });

  // ==========================================
  // SANDRINO AFFILIATION — PARTIE 7 : TABLEAU DE BORD, STATISTIQUES, OBJECTIFS & CLASSEMENT
  // ==========================================
  app.get('/api/affiliation/part7/me', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    const viewerUserId = String(req.query.viewerUserId || '').trim();
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!userId) {
      res.status(401).json({
        ok: false,
        error: 'Connexion requise pour consulter votre tableau de bord d’affiliation.',
      });
      return;
    }
    if (!isAuthorizedAdminEmail(adminEmail) && (!viewerUserId || viewerUserId !== userId)) {
      res.status(403).json({
        ok: false,
        error: 'Accès refusé : vous ne pouvez consulter que vos propres statistiques d’affiliation.',
      });
      return;
    }
    try {
      res.set('Cache-Control', 'no-store');
      const dashboard = getMemberAffiliatePart7Dashboard({
        userId,
        period: req.query.period ? String(req.query.period) : undefined,
        startDate: req.query.startDate ? String(req.query.startDate) : undefined,
        endDate: req.query.endDate ? String(req.query.endDate) : undefined,
        granularity: req.query.granularity ? String(req.query.granularity) : undefined,
        sortBy: req.query.sortBy ? String(req.query.sortBy) : undefined,
      });
      res.json({ ok: true, dashboard });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de charger votre tableau de bord d’affiliation.',
      });
    }
  });

  app.post('/api/affiliation/part7/goals', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    const viewerUserId = String(req.body?.viewerUserId || '').trim();
    if (!userId) {
      res.status(401).json({ ok: false, error: 'Connexion requise.' });
      return;
    }
    if (!viewerUserId || viewerUserId !== userId) {
      res.status(403).json({
        ok: false,
        error: 'Accès refusé : action non autorisée sur un autre compte.',
      });
      return;
    }
    try {
      const goal = upsertAffiliatePersonalGoal({
        userId,
        goalId: req.body?.goalId ? String(req.body.goalId) : undefined,
        title: String(req.body?.title || ''),
        metric: req.body?.metric,
        targetValue: Number(req.body?.targetValue),
        periodLabel: req.body?.periodLabel ? String(req.body.periodLabel) : undefined,
      });
      res.json({ ok: true, goal });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible d’enregistrer cet objectif personnel.',
      });
    }
  });

  app.delete('/api/affiliation/part7/goals/:id', (req, res) => {
    const userId = String(req.query.userId || req.body?.userId || '').trim();
    const viewerUserId = String(req.query.viewerUserId || req.body?.viewerUserId || '').trim();
    if (!userId) {
      res.status(401).json({ ok: false, error: 'Connexion requise.' });
      return;
    }
    if (!viewerUserId || viewerUserId !== userId) {
      res.status(403).json({
        ok: false,
        error: 'Accès refusé : action non autorisée sur un autre compte.',
      });
      return;
    }
    try {
      const result = deleteAffiliatePersonalGoal({
        userId,
        goalId: String(req.params.id || ''),
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de supprimer cet objectif personnel.',
      });
    }
  });

  app.put('/api/affiliation/part7/display-name', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    const viewerUserId = String(req.body?.viewerUserId || '').trim();
    if (!userId) {
      res.status(401).json({ ok: false, error: 'Connexion requise.' });
      return;
    }
    if (!viewerUserId || viewerUserId !== userId) {
      res.status(403).json({
        ok: false,
        error: 'Accès refusé : vous ne pouvez modifier que votre propre profil.',
      });
      return;
    }
    try {
      const result = updateAffiliatePublicDisplayName({
        userId,
        publicDisplayName: String(req.body?.publicDisplayName || ''),
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Mise à jour du nom public impossible.',
      });
    }
  });

  app.get('/api/admin/affiliation/part7/overview', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      res.set('Cache-Control', 'no-store');
      const overview = getAdminAffiliatePart7Overview({
        adminEmail,
        period: req.query.period ? String(req.query.period) : undefined,
        startDate: req.query.startDate ? String(req.query.startDate) : undefined,
        endDate: req.query.endDate ? String(req.query.endDate) : undefined,
        granularity: req.query.granularity ? String(req.query.granularity) : undefined,
        sortBy: req.query.sortBy ? String(req.query.sortBy) : undefined,
        affiliateId: req.query.affiliateId ? String(req.query.affiliateId) : undefined,
      });
      res.json({ ok: true, overview });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de charger les statistiques affiliation.',
      });
    }
  });

  // ==========================================
  // SANDRINO AFFILIATION — PARTIE 8 : DEMANDES DE RETRAIT & PAIEMENTS DES AFFILIÉS
  // ==========================================
  app.get('/api/affiliation/withdrawals/me', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    const viewerUserId = String(req.query.viewerUserId || '').trim();
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!userId) {
      res.status(401).json({
        ok: false,
        error: 'Connexion requise pour consulter vos demandes de retrait.',
      });
      return;
    }
    if (!isAuthorizedAdminEmail(adminEmail) && (!viewerUserId || viewerUserId !== userId)) {
      res.status(403).json({
        ok: false,
        error: 'Accès refusé : vous ne pouvez consulter que vos propres retraits.',
      });
      return;
    }
    try {
      res.set('Cache-Control', 'no-store');
      const data = getMemberWithdrawalsData(userId);
      res.json({ ok: true, data });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de charger vos retraits.',
      });
    }
  });

  app.post('/api/affiliation/withdrawals', async (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    const viewerUserId = String(req.body?.viewerUserId || '').trim();
    if (!userId) {
      res.status(401).json({ ok: false, error: 'Connexion requise.' });
      return;
    }
    if (!viewerUserId || viewerUserId !== userId) {
      res.status(403).json({
        ok: false,
        error: 'Accès refusé : vous ne pouvez demander un retrait que pour votre propre compte.',
      });
      return;
    }
    try {
      const withdrawal = await createMemberWithdrawalRequest({
        userId,
        amountFcfa: Number(req.body?.amountFcfa),
        payoutMethod: String(req.body?.payoutMethod || ''),
        mobileMoneyNumber: String(req.body?.mobileMoneyNumber || ''),
        accountHolderName: String(req.body?.accountHolderName || ''),
        comment: req.body?.comment ? String(req.body.comment) : undefined,
        rawBody: req.body && typeof req.body === 'object' ? req.body : undefined,
      });
      res.json({ ok: true, withdrawal });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible d’enregistrer votre demande de retrait.',
      });
    }
  });

  app.get('/api/affiliation/withdrawals/:id/receipt', async (req, res) => {
    const viewerUserId = String(req.query.viewerUserId || req.query.userId || '').trim();
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    const format = String(req.query.format || 'pdf').trim().toLowerCase();
    if (!viewerUserId && !isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({
        ok: false,
        error: 'Authentification ou accès administrateur requis pour ce reçu.',
      });
      return;
    }
    try {
      const receipt = getAffiliateWithdrawalReceiptData({
        withdrawalId: String(req.params.id || ''),
        viewerUserId: viewerUserId || undefined,
        adminEmail: adminEmail || undefined,
      });
      if (format === 'json') {
        res.set('Cache-Control', 'private, no-store');
        res.json({ ok: true, receipt });
        return;
      }
      const pdfBuffer = await generateAffiliateWithdrawalReceiptPdfBuffer(receipt);
      const safeNum = receipt.receiptNumber.replace(/[^A-Za-z0-9-_]/g, '_');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="recu-${safeNum}.pdf"`);
      res.setHeader('Content-Length', String(pdfBuffer.length));
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(pdfBuffer);
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de générer ce reçu de retrait.',
      });
    }
  });

  app.get('/api/affiliation/withdrawals/:id/proof', (req, res) => {
    const viewerUserId = String(req.query.viewerUserId || req.query.userId || '').trim();
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!viewerUserId && !isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({
        ok: false,
        error: 'Authentification ou accès administrateur requis pour ce justificatif.',
      });
      return;
    }
    try {
      const proof = getAffiliateWithdrawalProofFile({
        withdrawalId: String(req.params.id || ''),
        viewerUserId: viewerUserId || undefined,
        adminEmail: adminEmail || undefined,
      });
      res.set('Cache-Control', 'private, no-store');
      res.set('Content-Type', proof.mimeType);
      res.set('Content-Disposition', `inline; filename="${proof.fileName.replace(/"/g, '')}"`);
      res.sendFile(proof.filePath);
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Justificatif introuvable.',
      });
    }
  });

  app.get('/api/admin/affiliation/withdrawals', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      res.set('Cache-Control', 'no-store');
      const overview = getAdminWithdrawalsOverview({
        adminEmail,
        search: req.query.search ? String(req.query.search) : undefined,
        status: req.query.status ? String(req.query.status) : undefined,
        period: req.query.period ? String(req.query.period) : undefined,
        startDate: req.query.startDate ? String(req.query.startDate) : undefined,
        endDate: req.query.endDate ? String(req.query.endDate) : undefined,
      });
      res.json({ ok: true, overview });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de charger les demandes de retrait.',
      });
    }
  });

  app.post('/api/admin/affiliation/withdrawals/:id/review', async (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({
        ok: false,
        error: 'Action interdite : accès administrateur requis pour traiter un retrait.',
      });
      return;
    }
    try {
      const rawAction = String(req.body?.action || '').trim();
      const action: 'processing' | 'approve' | 'reject' | 'cancel' =
        rawAction === 'processing' ||
        rawAction === 'approve' ||
        rawAction === 'reject' ||
        rawAction === 'cancel'
          ? rawAction
          : ('invalid' as any);
      const withdrawal = await reviewAffiliateWithdrawalByAdmin({
        withdrawalId: String(req.params.id || ''),
        action,
        reason: req.body?.reason ? String(req.body.reason) : undefined,
        adminNote: req.body?.adminNote ? String(req.body.adminNote) : undefined,
        adminEmail,
      });
      res.json({ ok: true, withdrawal });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Traitement du retrait impossible.',
      });
    }
  });

  app.post('/api/admin/affiliation/withdrawals/:id/confirm-payment', async (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({
        ok: false,
        error: 'Action interdite : seul l’administrateur autorisé peut confirmer un paiement.',
      });
      return;
    }
    try {
      const withdrawal = await confirmAffiliateWithdrawalPaymentByAdmin({
        withdrawalId: String(req.params.id || ''),
        amountPaidFcfa: Number(req.body?.amountPaidFcfa),
        payoutMethodUsed: String(req.body?.payoutMethodUsed || ''),
        beneficiaryNumberUsed: String(req.body?.beneficiaryNumberUsed || ''),
        paidAt: String(req.body?.paidAt || ''),
        transactionRef: req.body?.transactionRef ? String(req.body.transactionRef) : undefined,
        proofBase64: req.body?.proofBase64 ? String(req.body.proofBase64) : undefined,
        proofFileName: req.body?.proofFileName ? String(req.body.proofFileName) : undefined,
        proofMimeType: req.body?.proofMimeType ? String(req.body.proofMimeType) : undefined,
        adminComment: req.body?.adminComment ? String(req.body.adminComment) : undefined,
        adminEmail,
      });
      res.json({ ok: true, withdrawal });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Confirmation du paiement manuel impossible.',
      });
    }
  });

  // ==========================================
  // SANDRINO AFFILIATION — PARTIE 9 : ADMINISTRATION COMPLÈTE, ANNONCES, AUDIT & RAPPORTS
  // ==========================================
  app.post('/api/admin/affiliation/dossiers/:id/comment', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const dossier = addAffiliateDossierCommentByAdmin({
        dossierId: String(req.params.id || ''),
        comment: String(req.body?.comment || ''),
        adminEmail,
        adminId: req.body?.adminId ? String(req.body.adminId) : undefined,
      });
      res.json({ ok: true, dossier });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible d’ajouter le commentaire administratif.',
      });
    }
  });

  app.get('/api/admin/affiliation/announcements', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      res.set('Cache-Control', 'no-store');
      const announcements = listAffiliateAnnouncementsForAdmin(adminEmail);
      res.json({ ok: true, announcements });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de charger les annonces.',
      });
    }
  });

  app.post('/api/admin/affiliation/announcements', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const announcement = publishAffiliateAnnouncementByAdmin({
        title: String(req.body?.title || ''),
        message: String(req.body?.message || ''),
        priority: req.body?.priority === 'important' ? 'important' : 'info',
        adminEmail,
        adminId: req.body?.adminId ? String(req.body.adminId) : undefined,
      });
      res.json({ ok: true, announcement });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de publier l’annonce affiliée.',
      });
    }
  });

  app.get('/api/admin/affiliation/audit-log', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const filters = {
        adminEmail,
        category: req.query.category ? String(req.query.category) : undefined,
        search: req.query.search ? String(req.query.search) : undefined,
        startDate: req.query.startDate ? String(req.query.startDate) : undefined,
        endDate: req.query.endDate ? String(req.query.endDate) : undefined,
      };
      const format = String(req.query.format || 'json').trim().toLowerCase();
      if (format === 'csv') {
        const csv = generateAdminAffiliateAuditCsv(filters);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="sandrino-affiliation-journal-${new Date().toISOString().slice(0, 10)}.csv"`
        );
        res.setHeader('Cache-Control', 'private, no-store');
        res.send(csv);
        return;
      }
      res.set('Cache-Control', 'no-store');
      const entries = getAdminAffiliateAuditLog(filters);
      res.json({ ok: true, entries });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de charger le journal d’activités.',
      });
    }
  });

  app.get('/api/admin/affiliation/reports', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      res.set('Cache-Control', 'no-store');
      const report = getAdminAffiliateReports({
        adminEmail,
        period: req.query.period ? String(req.query.period) : undefined,
        startDate: req.query.startDate ? String(req.query.startDate) : undefined,
        endDate: req.query.endDate ? String(req.query.endDate) : undefined,
        status: req.query.status ? String(req.query.status) : undefined,
        affiliateId: req.query.affiliateId ? String(req.query.affiliateId) : undefined,
      });
      res.json({ ok: true, report });
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible de générer le rapport affiliation.',
      });
    }
  });

  app.get('/api/admin/affiliation/reports/export', async (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const format = String(req.query.format || 'csv').trim().toLowerCase();
      const rawType = String(req.query.reportType || 'summary').trim();
      const reportType: import('./src/types/sandrino.js').AdminAffiliateReportType =
        rawType === 'affiliates' ||
        rawType === 'registrations' ||
        rawType === 'clicks' ||
        rawType === 'sales' ||
        rawType === 'commissions' ||
        rawType === 'withdrawals' ||
        rawType === 'payouts'
          ? rawType
          : 'summary';
      const baseFilters = {
        adminEmail,
        period: req.query.period ? String(req.query.period) : undefined,
        startDate: req.query.startDate ? String(req.query.startDate) : undefined,
        endDate: req.query.endDate ? String(req.query.endDate) : undefined,
        status: req.query.status ? String(req.query.status) : undefined,
        affiliateId: req.query.affiliateId ? String(req.query.affiliateId) : undefined,
      };
      const dateTag = new Date().toISOString().slice(0, 10);
      if (format === 'pdf') {
        const report = getAdminAffiliateReports(baseFilters);
        const pdfBuffer = await generateAffiliateProgramReportPdfBuffer(report, reportType);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="rapport-sandrino-affiliation-${reportType}-${dateTag}.pdf"`
        );
        res.setHeader('Content-Length', String(pdfBuffer.length));
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(pdfBuffer);
        return;
      }
      const csv = generateAdminAffiliateReportsCsv({
        ...baseFilters,
        reportType,
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="rapport-sandrino-affiliation-${reportType}-${dateTag}.csv"`
      );
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(csv);
    } catch (err: any) {
      const code = err instanceof AffiliationEngineError ? err.statusCode : 400;
      res.status(code).json({
        ok: false,
        error: err?.message || 'Impossible d’exporter ce rapport affiliation.',
      });
    }
  });

  // ==========================================
  // SANDRINO DOCS — PARTIE 15 : CONTRÔLE SYSTÈME, SAUVEGARDES & AUDIT PRODUCTION
  // ==========================================
  app.get('/api/admin/system/health-audit', async (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    const {
      url: supabaseUrl,
      anonKey: supabaseAnonKey,
      configured: supabaseConfigured,
    } = resolveSupabaseServerConfig();
    const supabaseReachable = supabaseConfigured
      ? await isSupabaseServerReachable(supabaseUrl, supabaseAnonKey)
      : false;

    const audit = await runLiveSystemHealthAudit({
      generatedDocsCount: generatedDocsStore.length,
      genLogs: genLogsStore,
      aiConfigured: isAiProviderConfigured(),
      aiConfig: getAiConfig(),
      supabaseStatus: {
        configured: supabaseConfigured,
        reachable: supabaseReachable,
      },
      resolvedAppUrl: resolvePublicAppUrl(req),
    });
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, audit });
  });

  app.get('/api/admin/system/backup', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const snapshot = buildFullSystemBackupSnapshot(adminEmail);
      recordAdminDocsAction({
        adminEmail,
        category: 'member',
        action: 'Sauvegarde complète des données SANDRINO & SANDRINO DOCS générée',
        targetLabel: `${Object.keys(snapshot.files).length} fichier(s) de données`,
        details: `Empreinte SHA-256 : ${snapshot.checksumSha256.slice(0, 16)}...`,
      });
      const stamp = snapshot.createdAt.replace(/[:.]/g, '-');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="sandrino-backup-${stamp}.json"`
      );
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(JSON.stringify(snapshot, null, 2));
    } catch (err: any) {
      recordSystemError({
        category: 'database',
        source: 'GET /api/admin/system/backup',
        message: err?.message || 'Échec de génération de sauvegarde.',
      });
      res.status(500).json({ ok: false, error: 'Impossible de générer la sauvegarde.' });
    }
  });

  app.post('/api/admin/system/restore', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    try {
      const result = restoreSystemFromBackupSnapshot({
        adminEmail,
        snapshot: req.body?.snapshot,
      });
      catalogStore = readCatalogStore();
      draftsStore = readDraftsStore();
      generatedDocsStore = readGeneratedDocsStore();
      genLogsStore = readGenLogsStore();
      docPresentationsStore = readDocPresentationsStore();
      pdfExportsStore = readPdfExportsStore();
      reloadAffiliationsStore();
      reloadAffiliateLinksStores();

      recordAdminDocsAction({
        adminEmail,
        category: 'member',
        action: 'Restauration des données depuis une sauvegarde vérifiée',
        targetLabel: `${result.restoredCount} fichier(s) restaurés`,
        details: `Sauvegarde de sécurité préalable créée le ${result.preRestoreBackupCreatedAt}`,
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      recordSystemError({
        category: 'database',
        severity: 'critical',
        source: 'POST /api/admin/system/restore',
        message: err?.message || 'Échec de restauration de sauvegarde.',
      });
      res.status(400).json({
        ok: false,
        error: err?.message || 'Impossible de restaurer cette sauvegarde.',
      });
    }
  });

  app.post('/api/admin/system/errors/clear', (req, res) => {
    const adminEmail = String(req.body?.adminEmail || '').trim().toLowerCase();
    if (adminEmail !== 'petitsandrino1@gmail.com') {
      res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      return;
    }
    clearSystemErrors();
    res.json({ ok: true });
  });

  // ── RETENTION ECOSYSTEM (OUTILS, COFFRE-FORT, DÉFIS, COMMUNAUTÉ, NEWSLETTER, PARCOURS 30 J) ──
  app.get('/api/retention/vault', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) return res.status(400).json({ ok: false, error: 'userId requis' });
    res.json({ ok: true, vault: getMemberVault(userId) });
  });

  app.post('/api/retention/vault/folders', (req, res) => {
    try {
      const userId = String(req.body?.userId || '').trim();
      const name = String(req.body?.name || '').trim();
      if (!userId) return res.status(400).json({ ok: false, error: 'userId requis' });
      res.json({ ok: true, vault: createVaultFolder(userId, name) });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Erreur création dossier' });
    }
  });

  app.delete('/api/retention/vault/folders/:folderId', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) return res.status(400).json({ ok: false, error: 'userId requis' });
    res.json({ ok: true, vault: deleteVaultFolder(userId, req.params.folderId) });
  });

  app.post('/api/retention/vault/assign', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    const docId = String(req.body?.docId || '').trim();
    const folderId = req.body?.folderId ? String(req.body.folderId).trim() : null;
    if (!userId || !docId) return res.status(400).json({ ok: false, error: 'Paramètres requis' });
    res.json({ ok: true, vault: assignDocToFolder(userId, docId, folderId) });
  });

  app.post('/api/retention/vault/favorites', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    const templateId = String(req.body?.templateId || '').trim();
    if (!userId || !templateId) return res.status(400).json({ ok: false, error: 'Paramètres requis' });
    res.json({ ok: true, vault: toggleFavoriteTemplate(userId, templateId) });
  });

  app.get('/api/retention/summary', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) return res.status(400).json({ ok: false, error: 'userId requis' });
    res.json({ ok: true, summary: buildMemberRetentionSummary(userId) });
  });

  app.post('/api/retention/action', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    const action = String(req.body?.action || '').trim();
    if (!userId || !['tool', 'tip', 'vault', 'path'].includes(action)) {
      return res.status(400).json({ ok: false, error: 'Paramètres invalides' });
    }
    recordStreakAction(userId, action as 'tool' | 'tip' | 'vault' | 'path');
    res.json({ ok: true });
  });

  app.post('/api/retention/weekly-reward', (req, res) => {
    try {
      const userId = String(req.body?.userId || '').trim();
      if (!userId) return res.status(400).json({ ok: false, error: 'userId requis' });
      const reward = claimWeeklyChallengeReward(userId);
      res.json({ ok: true, ...reward });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Impossible de réclamer la récompense' });
    }
  });

  app.get('/api/retention/community', (_req, res) => {
    res.json({ ok: true, ...listCommunityPublic() });
  });

  app.post('/api/retention/community/questions', (req, res) => {
    try {
      const q = submitCommunityQuestion({
        authorName: String(req.body?.authorName || 'Visiteur'),
        authorUserId: req.body?.authorUserId ? String(req.body.authorUserId) : undefined,
        question: String(req.body?.question || ''),
      });
      res.json({ ok: true, question: q });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Erreur envoi question' });
    }
  });

  app.get('/api/admin/retention/community', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    res.json({ ok: true, ...listCommunityAdmin() });
  });

  app.post('/api/admin/retention/tips', (req, res) => {
    try {
      const adminEmail = String(req.body?.adminEmail || '').trim();
      if (!isAuthorizedAdminEmail(adminEmail)) {
        return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      }
      const tip = upsertCommunityTip(req.body?.tip || {});
      res.json({ ok: true, tip });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Erreur sauvegarde astuce' });
    }
  });

  app.delete('/api/admin/retention/tips/:id', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    res.json({ ok: deleteCommunityTip(req.params.id) });
  });

  app.post('/api/admin/retention/questions/answer', (req, res) => {
    try {
      const adminEmail = String(req.body?.adminEmail || '').trim();
      if (!isAuthorizedAdminEmail(adminEmail)) {
        return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
      }
      const question = answerCommunityQuestion({
        id: String(req.body?.id || ''),
        answer: String(req.body?.answer || ''),
        publish: Boolean(req.body?.publish),
      });
      res.json({ ok: true, question });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Erreur réponse question' });
    }
  });

  app.delete('/api/admin/retention/questions/:id', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    res.json({ ok: deleteCommunityQuestion(req.params.id) });
  });

  app.post('/api/retention/newsletter', (req, res) => {
    try {
      const out = subscribeNewsletter(String(req.body?.email || ''), req.body?.name);
      res.json({ ok: true, ...out });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Erreur inscription newsletter' });
    }
  });

  app.get('/api/admin/retention/newsletter', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    res.json({ ok: true, items: listNewsletterSubscribers() });
  });

  app.delete('/api/admin/retention/newsletter', (req, res) => {
    const adminEmail = String(req.query.adminEmail || '').trim();
    if (!isAuthorizedAdminEmail(adminEmail)) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    const email = String(req.query.email || '').trim();
    res.json({ ok: deleteNewsletterSubscriber(email) });
  });

  app.get('/api/retention/paths', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) return res.status(400).json({ ok: false, error: 'userId requis' });
    res.json({ ok: true, ...getMemberPaths(userId) });
  });

  app.post('/api/retention/paths/toggle', (req, res) => {
    try {
      const userId = String(req.body?.userId || '').trim();
      const pathId = String(req.body?.pathId || '').trim();
      const stepId = String(req.body?.stepId || '').trim();
      if (!userId || !pathId || !stepId) {
        return res.status(400).json({ ok: false, error: 'Paramètres requis' });
      }
      res.json({ ok: true, ...toggleMemberPathStep(userId, pathId, stepId) });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Erreur mise à jour parcours' });
    }
  });

  app.get('/api/retention/paths/certificate', async (req, res) => {
    try {
      const userId = String(req.query.userId || '').trim();
      const pathId = String(req.query.pathId || '').trim();
      const memberName = String(req.query.memberName || 'Membre SANDRINO').trim();
      if (!userId || !pathId) {
        return res.status(400).json({ ok: false, error: 'Paramètres requis' });
      }
      const pdf = await generatePathCertificatePdf({ userId, pathId, memberName });
      const safeFileSlug = pathId.replace(/[^a-zA-Z0-9_-]/g, '') || 'parcours';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="attestation-parcours-${safeFileSlug}.pdf"`);
      res.send(pdf);
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Attestation indisponible' });
    }
  });

  // ── 9 NEW SANDRINO PLATFORM MODULES ──────────────────────────────────────────
  const getPlatformAdminEmail = (req: express.Request): string =>
    String(
      req.headers['x-admin-email'] ||
        req.query.adminEmail ||
        req.body?.adminEmail ||
        ''
    ).trim();

  const buildSandrinoAssistantContext = (): string => {
    const activeProducts = (catalogStore.products || [])
      .filter((p) => Boolean(p && p.id && p.name))
      .slice(0, 40)
      .map(
        (p) =>
          `- Produit : ${p.name} | Catégorie : ${p.category || 'Boutique'} | Prix : ${Number(p.price || 0).toLocaleString('fr-FR')} FCFA | Détails : ${String(p.shortDescription || '').slice(0, 140)} | Lien : /shop/${p.id}`
      );
    const activeServices = (catalogStore.services || [])
      .filter((s) => Boolean(s && s.id && s.title))
      .slice(0, 30)
      .map(
        (s) =>
          `- Service : ${s.title} | Catégorie : ${s.category || 'Service'} | Prix : ${Number(s.price || 0).toLocaleString('fr-FR')} FCFA | Détails : ${String(s.shortDescription || '').slice(0, 140)} | Lien : /services/${s.id}`
      );
    const featured = resolveFeaturedOffers(
      catalogStore.products,
      catalogStore.services,
      false
    )
      .slice(0, 12)
      .map(
        (o) =>
          `- Offre à la une : ${o.title} (${o.itemType === 'product' ? 'Produit' : 'Service'}) | Prix : ${o.price.toLocaleString('fr-FR')} FCFA | Lien : ${o.href}`
      );
    const news = listNewsPublic()
      .slice(0, 8)
      .map((n) => `- [${n.category}] ${n.title} : ${n.summary}`);
    const upcomingEvents = listEventsPublic()
      .upcoming.slice(0, 8)
      .map(
        (e) =>
          `- Événement : ${e.title} | Date : ${new Date(e.startsAt).toLocaleString('fr-FR')} | Tarif : ${e.isFree ? 'Gratuit' : `${e.priceFcfa.toLocaleString('fr-FR')} FCFA`} | Intervenant : ${e.speaker || 'SANDRINO'}`
      );
    const quizzes = listQuizzesPublic()
      .slice(0, 10)
      .map(
        (q) =>
          `- Test : ${q.title} | Catégorie : ${q.category} | Niveau : ${q.difficulty} | ${q.questionCount} questions`
      );
    const faqs = getPublicFaqs()
      .slice(0, 12)
      .map((f: any) => `Question : ${f.question}\nRéponse : ${f.answer}`);

    return [
      'Présentation et sections réelles de SANDRINO :',
      '- Boutique (/shop) : guides, ressources et produits numériques livrés après validation du paiement.',
      '- Services (/services) : accompagnements et prestations professionnelles avec tarifs réels affichés.',
      '- SANDRINO DOCS (/docs) : service payant par crédits et formules (/subscriptions) pour générer des documents professionnels complets exportables.',
      '- Outils gratuits (/outils) : calculateur de marge FCFA, générateur de signature e-mail HTML, générateur de bio WhatsApp et réseaux, mini-facturier imprimable, et 6 outils de création IA gratuits (lettre pro, lettre de motivation, description pro, texte commercial, message pro, présentation personnelle) qui ne consomment aucun crédit SANDRINO DOCS.',
      '- Générateur d’idées business (/idees-business) : propose 3 idées structurées selon le domaine, le budget, les compétences, le pays et l’objectif (estimations indicatives sans garantie de revenus) avec sauvegarde dans l’espace membre (/dashboard?tab=idees).',
      '- Tests et évaluations (/tests) : QCM classés par catégorie et difficulté avec chronomètre, correction serveur, explications et historique dans l’espace membre (/dashboard?tab=tests).',
      '- Convertisseur de devises (/convertisseur) : taux de change réels en direct (FCFA XOF/XAF, EUR, USD, GBP, CHF, etc.) avec date et heure de mise à jour.',
      '- Tableau des nouveautés (/nouveautes) : dernières annonces, nouveaux produits et nouvelles formations publiés par l’administration.',
      '- Offres à la une (/offres) : sélection officielle mise à jour automatiquement depuis le catalogue réel.',
      '- Événements et webinaires (/evenements) : sessions à venir et passées avec inscription en ligne et lien d’accès débloqué après confirmation.',
      '- Formations (/dashboard?tab=formations) : suivi de progression par modules et leçons pour les membres autorisés.',
      '- SANDRINO AFFILIATION (/affiliation) : programme permettant de partager des liens traqués directement vers les produits, services ou formules.',
      '- Parrainage et fidélité (/parrainage) : programme de parrainage et récompenses.',
      '- Communauté et astuces (/communaute), Blog (/blog), Support et contact (/contact ou /dashboard?tab=support).',
      '- Paiement : au Togo, les clients suivent les instructions Mobile Money affichées lors du paiement (/checkout). Hors du Togo, les clients utilisent le lien de paiement externe affiché sur la page de paiement.',
      '',
      'Produits actifs :',
      activeProducts.length ? activeProducts.join('\n') : 'Aucun produit actif actuellement.',
      '',
      'Services actifs :',
      activeServices.length ? activeServices.join('\n') : 'Aucun service actif actuellement.',
      '',
      'Offres à la une :',
      featured.length ? featured.join('\n') : 'Aucune offre mise à la une actuellement.',
      '',
      'Nouveautés publiées :',
      news.length ? news.join('\n') : 'Aucune nouveauté publiée actuellement.',
      '',
      'Événements à venir :',
      upcomingEvents.length ? upcomingEvents.join('\n') : 'Aucun événement programmé actuellement.',
      '',
      'Tests disponibles :',
      quizzes.length ? quizzes.join('\n') : 'Aucun test publié actuellement.',
      '',
      'FAQ publique :',
      faqs.length ? faqs.join('\n\n') : 'Aucune FAQ publique disponible.',
    ].join('\n');
  };

  // Module 1 — Tableau des nouveautés
  app.get('/api/platform/news', (req, res) => {
    const category = String(req.query.category || '').trim();
    res.json({ ok: true, items: listNewsPublic(category || undefined) });
  });

  app.get('/api/platform/news/:id', (req, res) => {
    const item = getNewsByIdPublic(String(req.params.id || ''));
    if (!item) return res.status(404).json({ ok: false, error: 'Annonce introuvable.' });
    res.json({ ok: true, item });
  });

  app.get('/api/admin/platform/news', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    res.json({ ok: true, items: listNewsAdmin() });
  });

  app.post('/api/admin/platform/news', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    try {
      const item = upsertNewsItem(req.body || {});
      res.json({ ok: true, item });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Impossible d’enregistrer l’annonce.' });
    }
  });

  app.delete('/api/admin/platform/news/:id', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    const deleted = deleteNewsItem(String(req.params.id || ''));
    if (!deleted) return res.status(404).json({ ok: false, error: 'Annonce introuvable.' });
    res.json({ ok: true });
  });

  // Module 2 — Offres à la une
  app.get('/api/platform/featured-offers', (_req, res) => {
    res.json({
      ok: true,
      items: resolveFeaturedOffers(catalogStore.products, catalogStore.services, false),
    });
  });

  app.get('/api/admin/platform/featured-offers', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    res.json({
      ok: true,
      refs: listFeaturedRefsAdmin(),
      items: resolveFeaturedOffers(catalogStore.products, catalogStore.services, true),
    });
  });

  app.post('/api/admin/platform/featured-offers', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    try {
      const itemType = req.body?.itemType === 'service' ? 'service' : 'product';
      const itemId = String(req.body?.itemId || '').trim();
      const exists =
        itemType === 'product'
          ? catalogStore.products.some((p) => String(p.id) === itemId)
          : catalogStore.services.some((s) => String(s.id) === itemId);
      if (!exists) {
        return res.status(404).json({ ok: false, error: 'Offre introuvable dans le catalogue existant.' });
      }
      const ref = upsertFeaturedOfferRef({
        itemType,
        itemId,
        active: req.body?.active,
        sortOrder: req.body?.sortOrder,
      });
      res.json({
        ok: true,
        ref,
        items: resolveFeaturedOffers(catalogStore.products, catalogStore.services, true),
      });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Erreur lors de la mise à la une.' });
    }
  });

  app.put('/api/admin/platform/featured-offers/reorder', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    const orderedIds = Array.isArray(req.body?.orderedRefIds)
      ? req.body.orderedRefIds.map(String)
      : [];
    reorderFeaturedOffers(orderedIds);
    res.json({
      ok: true,
      items: resolveFeaturedOffers(catalogStore.products, catalogStore.services, true),
    });
  });

  app.patch('/api/admin/platform/featured-offers/:id', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    const updated = toggleFeaturedOfferRef(
      String(req.params.id || ''),
      Boolean(req.body?.active)
    );
    if (!updated) return res.status(404).json({ ok: false, error: 'Référence introuvable.' });
    res.json({
      ok: true,
      ref: updated,
      items: resolveFeaturedOffers(catalogStore.products, catalogStore.services, true),
    });
  });

  app.delete('/api/admin/platform/featured-offers/:id', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    const deleted = deleteFeaturedOfferRef(String(req.params.id || ''));
    if (!deleted) return res.status(404).json({ ok: false, error: 'Référence introuvable.' });
    res.json({ ok: true });
  });

  // Module 3 — Outils gratuits de création IA (ne consomme aucun crédit SANDRINO DOCS)
  app.get('/api/platform/ai/status', (_req, res) => {
    res.json({ ok: true, configured: isGeminiKeyReady() });
  });

  app.post('/api/platform/ai/free-create', async (req, res) => {
    try {
      const toolId = String(req.body?.toolId || '').trim() as FreeCreationToolId;
      const result = await generateFreeCreationWithAi({
        toolId,
        context: String(req.body?.context || ''),
        tone: req.body?.tone ? String(req.body.tone) : undefined,
        senderName: req.body?.senderName ? String(req.body.senderName) : undefined,
        recipient: req.body?.recipient ? String(req.body.recipient) : undefined,
      });
      res.json({ ok: true, ...result, docsCreditsUsed: 0 });
    } catch (e: any) {
      const status = /non configurée|aucune clé ia|n’est détectée/i.test(String(e?.message || '')) ? 503 : 400;
      res.status(status).json({ ok: false, error: e?.message || 'Erreur de génération.' });
    }
  });

  // Module 4 — Générateur d'idées business & sauvegarde membre
  app.post('/api/platform/ai/business-ideas', async (req, res) => {
    try {
      const result = await generateBusinessIdeasWithAi({
        domain: String(req.body?.domain || ''),
        budget: String(req.body?.budget || ''),
        skills: String(req.body?.skills || ''),
        country: String(req.body?.country || ''),
        goal: String(req.body?.goal || ''),
      });
      res.json({ ok: true, ...result });
    } catch (e: any) {
      const status = /non configurée|aucune clé ia|n’est détectée/i.test(String(e?.message || '')) ? 503 : 400;
      res.status(status).json({ ok: false, error: e?.message || 'Erreur lors de la génération.' });
    }
  });

  app.get('/api/platform/business-ideas', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) return res.status(400).json({ ok: false, error: 'userId requis.' });
    res.json({ ok: true, items: listSavedBusinessIdeas(userId) });
  });

  app.post('/api/platform/business-ideas', (req, res) => {
    try {
      const userId = String(req.body?.userId || '').trim();
      const item = saveBusinessIdea(userId, req.body?.inputs, req.body?.idea);
      res.json({ ok: true, item });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Sauvegarde impossible.' });
    }
  });

  app.delete('/api/platform/business-ideas/:id', (req, res) => {
    const userId = String(req.query.userId || req.body?.userId || '').trim();
    if (!userId) return res.status(400).json({ ok: false, error: 'userId requis.' });
    const deleted = deleteSavedBusinessIdea(userId, String(req.params.id || ''));
    if (!deleted) return res.status(404).json({ ok: false, error: 'Idée introuvable.' });
    res.json({ ok: true });
  });

  // Module 5 — Tests & évaluations
  app.get('/api/platform/quizzes', (req, res) => {
    const category = String(req.query.category || '').trim();
    res.json({ ok: true, items: listQuizzesPublic(category || undefined) });
  });

  app.post('/api/platform/quizzes/submit', (req, res) => {
    try {
      const result = gradeQuizSubmission({
        quizId: String(req.body?.quizId || ''),
        answers: req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {},
        durationSeconds: Number(req.body?.durationSeconds || 0),
        userId: req.body?.userId ? String(req.body.userId) : undefined,
        userName: req.body?.userName ? String(req.body.userName) : undefined,
      });
      res.json({ ok: true, ...result });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Impossible de corriger ce test.' });
    }
  });

  app.get('/api/platform/quizzes/attempts', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId) return res.status(400).json({ ok: false, error: 'userId requis.' });
    res.json({ ok: true, items: listMemberQuizAttempts(userId) });
  });

  app.get('/api/admin/platform/quizzes', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    res.json({ ok: true, items: listQuizzesAdmin() });
  });

  app.post('/api/admin/platform/quizzes', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    try {
      const item = upsertQuizAdmin(req.body || {});
      res.json({ ok: true, item });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Impossible d’enregistrer le test.' });
    }
  });

  app.delete('/api/admin/platform/quizzes/:id', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    const deleted = deleteQuizAdmin(String(req.params.id || ''));
    if (!deleted) return res.status(404).json({ ok: false, error: 'Test introuvable.' });
    res.json({ ok: true });
  });

  // Module 6 — Convertisseur de devises (taux réels ExchangeRate-API)
  app.get('/api/platform/currencies', (_req, res) => {
    res.json({ ok: true, currencies: SUPPORTED_CURRENCIES });
  });

  app.get('/api/platform/convert', async (req, res) => {
    try {
      const result = await convertCurrencyLive({
        from: String(req.query.from || 'EUR'),
        to: String(req.query.to || 'XOF'),
        amount: Number(req.query.amount ?? 1),
      });
      res.json({ ok: true, ...result });
    } catch (e: any) {
      const isExternal = /indisponible|invalide/i.test(String(e?.message || ''));
      res.status(isExternal ? 503 : 400).json({
        ok: false,
        error: e?.message || 'Conversion temporairement indisponible.',
      });
    }
  });

  // Module 7 — Espace de progression des formations
  app.get('/api/platform/courses', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    res.json({ ok: true, items: listCoursesForMember(userId, ordersStore) });
  });

  app.post('/api/platform/courses/toggle-lesson', (req, res) => {
    try {
      const userId = String(req.body?.userId || '').trim();
      const courseId = String(req.body?.courseId || '').trim();
      const lessonId = String(req.body?.lessonId || '').trim();
      if (!userId || !courseId || !lessonId) {
        return res.status(400).json({ ok: false, error: 'Paramètres manquants.' });
      }
      const items = toggleCourseLessonProgress({
        userId,
        courseId,
        lessonId,
        orders: ordersStore,
      });
      res.json({ ok: true, items });
    } catch (e: any) {
      res.status(403).json({ ok: false, error: e?.message || 'Mise à jour impossible.' });
    }
  });

  app.get('/api/admin/platform/courses', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    res.json({ ok: true, ...listCoursesAdminOverview() });
  });

  app.post('/api/admin/platform/courses', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    try {
      const item = upsertCourseAdmin(req.body || {});
      res.json({ ok: true, item });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Impossible d’enregistrer la formation.' });
    }
  });

  app.delete('/api/admin/platform/courses/:id', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    const deleted = deleteCourseAdmin(String(req.params.id || ''));
    if (!deleted) return res.status(404).json({ ok: false, error: 'Formation introuvable.' });
    res.json({ ok: true });
  });

  app.post('/api/admin/platform/courses/grant', (req, res) => {
    const adminEmail = getPlatformAdminEmail(req);
    if (!isAuthorizedAdminEmail(adminEmail)) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    const courseId = String(req.body?.courseId || '').trim();
    const userId = String(req.body?.userId || '').trim();
    if (!courseId || !userId) {
      return res.status(400).json({ ok: false, error: 'Formation et membre requis.' });
    }
    const grant = grantCourseAccessAdmin({
      courseId,
      userId,
      userEmail: req.body?.userEmail ? String(req.body.userEmail).trim() : undefined,
      grantedBy: adminEmail,
    });
    res.json({ ok: true, grant });
  });

  app.delete('/api/admin/platform/courses/grant/:grantId', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    const deleted = revokeCourseAccessAdmin(String(req.params.grantId || ''));
    if (!deleted) return res.status(404).json({ ok: false, error: 'Accès introuvable.' });
    res.json({ ok: true });
  });

  // Module 8 — Événements & webinaires
  app.get('/api/platform/events', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    const email = String(req.query.email || '').trim();
    res.json({ ok: true, ...listEventsPublic(userId || undefined, email || undefined) });
  });

  app.post('/api/platform/events/register', (req, res) => {
    try {
      const result = registerForEvent({
        eventId: String(req.body?.eventId || ''),
        userId: req.body?.userId ? String(req.body.userId) : undefined,
        fullName: String(req.body?.fullName || ''),
        email: String(req.body?.email || ''),
        phone: req.body?.phone ? String(req.body.phone) : undefined,
      });
      if (!result.alreadyRegistered) {
        try {
          addAdminNotification({
            type: 'support_ticket',
            title: `Nouvelle inscription : ${result.eventTitle}`,
            message: `${result.registration.fullName} (${result.registration.email}) — Statut : ${
              result.registration.status === 'confirmed' ? 'Confirmé' : 'Paiement à valider'
            }`,
            targetUserId: result.registration.userId,
            targetUserName: result.registration.fullName,
            targetUserEmail: result.registration.email,
            referenceId: result.registration.id,
          });
        } catch {
          // non-blocking notification
        }
      }
      res.json({ ok: true, ...result });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Inscription impossible.' });
    }
  });

  app.get('/api/platform/events/my', (req, res) => {
    const userId = String(req.query.userId || '').trim();
    const email = String(req.query.email || '').trim();
    if (!userId && !email) {
      return res.status(400).json({ ok: false, error: 'Identifiant requis.' });
    }
    res.json({ ok: true, items: listMemberEventRegistrations(userId, email || undefined) });
  });

  app.get('/api/admin/platform/events', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    res.json({ ok: true, ...listEventsAdmin() });
  });

  app.post('/api/admin/platform/events', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    try {
      const item = upsertEventAdmin(req.body || {});
      res.json({ ok: true, item });
    } catch (e: any) {
      res.status(400).json({ ok: false, error: e?.message || 'Impossible d’enregistrer l’événement.' });
    }
  });

  app.delete('/api/admin/platform/events/:id', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    const deleted = deleteEventAdmin(String(req.params.id || ''));
    if (!deleted) return res.status(404).json({ ok: false, error: 'Événement introuvable.' });
    res.json({ ok: true });
  });

  app.patch('/api/admin/platform/events/registrations/:id', (req, res) => {
    if (!isAuthorizedAdminEmail(getPlatformAdminEmail(req))) {
      return res.status(403).json({ ok: false, error: 'Accès administrateur requis.' });
    }
    const status = req.body?.status === 'pending_payment' ? 'pending_payment' : 'confirmed';
    const updated = updateEventRegistrationStatusAdmin(String(req.params.id || ''), status);
    if (!updated) return res.status(404).json({ ok: false, error: 'Inscription introuvable.' });
    res.json({ ok: true, registration: updated });
  });

  // Module 9 — Assistant intelligent SANDRINO
  app.post('/api/platform/assistant', async (req, res) => {
    try {
      const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
      const knowledgeContext = buildSandrinoAssistantContext();
      const result = await chatWithSandrinoAssistant({ messages, knowledgeContext });
      res.json({ ok: true, ...result });
    } catch (e: any) {
      const status = /non configurée|aucune clé ia|n’est détectée/i.test(String(e?.message || '')) ? 503 : 400;
      res.status(status).json({
        ok: false,
        error: e?.message || 'L’assistant est temporairement indisponible.',
      });
    }
  });

  // Kill-switch routes to cleanly unregister any previously installed PWA service worker
  // and wipe cached bundles containing the removed install button.
  const killSwitchSwScript = `self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    } catch {}
    try { await self.registration.unregister(); } catch {}
    try {
      const clients = await self.clients.matchAll({ type: 'window' });
      for (const client of clients) { client.navigate(client.url); }
    } catch {}
  })());
});`;
  app.get(['/sw.js', '/dev-sw.js'], (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Service-Worker-Allowed', '/');
    res.send(killSwitchSwScript);
  });
  app.get('/registerSW.js', (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.send('// PWA disabled');
  });
  app.get('/manifest.webmanifest', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.status(404).end();
  });

  if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL && !process.env.VERCEL_ENV) {
    const vitePkg = ['vi', 'te'].join('');
    const { createServer: createViteServer } = await import(vitePkg);
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.all('/api/*', (_req, res) => {
      res.status(404).json({ ok: false, error: 'Route API introuvable.' });
    });
    const distDir = fs.existsSync(path.resolve(__dirname, 'dist'))
      ? path.resolve(__dirname, 'dist')
      : path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(
        '/assets',
        express.static(path.join(distDir, 'assets'), {
          maxAge: '1y',
          immutable: true,
        })
      );
      app.use(
        express.static(distDir, {
          maxAge: '10m',
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('index.html')) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            }
          },
        })
      );
      app.get('*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.use(
    (
      err: any,
      req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      recordSystemError({
        category: 'server',
        severity: 'error',
        source: `${req.method} ${req.path}`,
        message: err?.message || 'Erreur interne serveur inattendue.',
      });
      if (res.headersSent) return;
      res.status(Number(err?.status) || 500).json({
        ok: false,
        error:
          req.path.startsWith('/api/')
            ? err?.message || 'Une erreur interne est survenue sur le serveur.'
            : 'Erreur interne du serveur.',
      });
    }
  );

  return app;
}

const isVercelServerless = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);

if (!isVercelServerless) {
  createServerApp()
    .then((app) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`SANDRINO server listening on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}
