export interface ProductPreviewPage {
  pageNumber: 1 | 2 | 3;
  title?: string;
  content?: string;
  imageUrl?: string;
}

export interface ProductDigitalFile {
  id: string;
  fileName: string;
  filePath: string;
  fileUrl?: string;
  fileSize?: number;
  mimeType?: string;
}

export const PRODUCT_CATEGORIES = [
  'Développement Web',
  'Entrepreneuriat',
  'Développement Personnel',
  'Bien-être',
  'Formation et Apprentissage',
  'Vidéos',
  'Audio',
  'Autres',
] as const;

export interface Product {
  id: string;
  name: string;
  category: string;
  shortDescription: string;
  fullDescription: string;
  price: number;
  originalPrice?: number;
  image: string;
  additionalImages?: string[];
  format: string;
  whatWillYouLearn: string[];
  advantages: string[];
  fileUrl?: string;
  filePath?: string;
  fileName?: string;
  fileSize?: number;
  files?: ProductDigitalFile[];
  explanationVideoUrl?: string;
  previewMediaUrl?: string;
  certificateEnabled?: boolean;
  certificateTitle?: string;
  externalPaymentUrl?: string;
  previewPages?: ProductPreviewPage[];
}

export interface Service {
  id: string;
  title: string;
  category: string;
  shortDescription: string;
  fullDescription: string;
  price: number;
  originalPrice?: number;
  duration: string;
  deliveryMode: string;
  image: string;
  includedFeatures: string[];
  idealFor: string;
  whatsappGroupLink?: string;
  certificateEnabled?: boolean;
  certificateTitle?: string;
  externalPaymentUrl?: string;
}

export interface ReviewItem {
  id: string;
  targetType: 'product' | 'service';
  targetId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  status: 'approved' | 'hidden';
  createdAt: string;
}

export interface PromoCodeItem {
  id: string;
  code: string;
  label: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minAmount?: number;
  maxUses?: number;
  usedCount: number;
  expiresAt?: string;
  isFlashSale?: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface ProductBundleItem {
  type: 'product' | 'service';
  id: string;
  title: string;
  price: number;
}

export interface ProductBundle {
  id: string;
  title: string;
  description: string;
  image: string;
  price: number;
  originalPrice: number;
  items: ProductBundleItem[];
  isActive: boolean;
  createdAt: string;
}

export interface BlogArticle {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  coverImage?: string;
  authorName: string;
  readTimeMinutes: number;
  ctaLabel?: string;
  ctaHref?: string;
  isPublished: boolean;
  publishedAt: string;
  updatedAt: string;
}

export interface CartItem {
  type: 'product' | 'service';
  id: string;
  title: string;
  price: number;
  originalPrice?: number;
  image?: string;
  format?: string;
  quantity: number;
}

export interface FavoriteItem {
  type: 'product' | 'service';
  id: string;
  title: string;
  price: number;
  image?: string;
  category?: string;
}

export interface PaymentSettings {
  tmoneyEnabled: boolean;
  tmoneyNumber: string;
  tmoneyName: string;
  tmoneyInstructions: string;
  moovEnabled: boolean;
  moovNumber: string;
  moovName: string;
  moovInstructions: string;
  whatsappNumber: string;
  smsAlertNumber: string;
  supportEmail: string;
}

export type OrderStatus = 'pending' | 'processing' | 'delivered' | 'cancelled';

export type PaymentStatus = 'pending_payment' | 'payment_declared' | 'paid' | 'rejected';

export interface OrderItem {
  id: string;
  title: string;
  type: 'product' | 'service' | 'subscription';
  price: number;
  quantity: number;
  image?: string;
  format?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  items: OrderItem[];
  totalAmount: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod?: string;
  paymentDetails?: {
    senderPhone?: string;
    transactionRef?: string;
    paymentDate?: string;
    receiptUrl?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface PaymentDeclaration {
  id: string;
  orderId: string;
  orderNumber: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  paymentMethod: string;
  senderPhone: string;
  amountSent: number;
  transactionRef?: string;
  paymentDate: string;
  receiptUrl?: string;
  status: 'payment_declared' | 'paid' | 'rejected';
  adminNote?: string;
  createdAt: string;
}

export interface PurchasedProduct {
  id: string;
  userId: string;
  productId: string;
  productName: string;
  category: string;
  image: string;
  format: string;
  orderId: string;
  fileAvailable: boolean;
  filePath?: string;
  fileUrl?: string;
  fileName?: string;
  files?: ProductDigitalFile[];
  purchaseDate: string;
}

export type MemberNotificationCategory =
  | 'paiements'
  | 'abonnements'
  | 'credits'
  | 'documents'
  | 'nouveautes'
  | 'support'
  | 'parrainage'
  | 'fidelite'
  | 'affiliation';

export type MemberNotificationType =
  | 'info'
  | 'payment_validated'
  | 'payment_rejected'
  | 'subscription_activated'
  | 'subscription_expiring_soon'
  | 'subscription_expired'
  | 'credits_added'
  | 'credits_consumed'
  | 'credits_exhausted'
  | 'doc_generated'
  | 'doc_failed'
  | 'feature_announcement'
  | 'order_update'
  | 'support_reply'
  | 'referral_joined'
  | 'referral_reward_earned'
  | 'bonus_credits_added'
  | 'loyalty_goal_reached'
  | 'loyalty_tier_upgraded'
  | 'affiliate_applied'
  | 'affiliate_approved'
  | 'affiliate_rejected'
  | 'affiliate_suspended'
  | 'affiliate_reactivated'
  | 'affiliate_link_enabled'
  | 'affiliate_link_disabled'
  | 'affiliate_sale_attributed'
  | 'affiliate_commission_validated'
  | 'affiliate_commission_rejected'
  | 'affiliate_withdrawal_requested'
  | 'affiliate_withdrawal_approved'
  | 'affiliate_withdrawal_rejected'
  | 'affiliate_withdrawal_cancelled'
  | 'affiliate_withdrawal_paid'
  | 'affiliate_announcement';

export interface MemberNotification {
  id: string;
  userId: string;
  orderId?: string;
  type: MemberNotificationType;
  category?: MemberNotificationCategory;
  title: string;
  message: string;
  isRead: boolean;
  dedupeKey?: string;
  createdAt: string;
}

export interface UserSubscription {
  id: string;
  userId: string;
  planId: string;
  planName: string;
  price: number;
  status: 'active' | 'expired' | 'cancelled';
  startDate: string;
  expiryDate: string | null;
  features: string[];
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  price: number;
  credits: number;
  validityDays: number | null;
  isSingleUse?: boolean;
  isActive: boolean;
  billingCycle: string;
  description: string;
  features: string[];
  isHighlighted?: boolean;
  sortOrder?: number;
  externalPaymentUrl?: string;
}

export type DocSubscriptionStatus = 'active' | 'expired' | 'suspended';

export type BonusCreditSource =
  | 'referral_sponsor'
  | 'referral_referee'
  | 'loyalty'
  | 'admin_manual';

export interface BonusCreditGrant {
  id: string;
  source: BonusCreditSource;
  amount: number;
  remaining: number;
  reason: string;
  referralId?: string;
  orderNumber?: string;
  expiresAt: string | null;
  createdAt: string;
}

export interface MemberCreditAccount {
  userId: string;
  userEmail?: string;
  userName?: string;
  planId: string;
  planName: string;
  status: DocSubscriptionStatus;
  creditsTotal: number;
  creditsUsed: number;
  creditsAvailable: number;
  purchasedCreditsAvailable?: number;
  bonusCreditsAvailable?: number;
  bonusCreditsTotal?: number;
  bonusCreditsUsed?: number;
  bonusGrants?: BonusCreditGrant[];
  freeGrantedOnce: boolean;
  activatedAt: string;
  expiresAt: string | null;
  suspendedReason?: string;
  updatedAt: string;
}

export type CreditTransactionType =
  | 'grant_free'
  | 'purchase_activation'
  | 'consume_generation'
  | 'admin_add'
  | 'admin_deduct'
  | 'admin_extend'
  | 'admin_renew'
  | 'admin_activate'
  | 'suspend'
  | 'reactivate'
  | 'bonus_referral'
  | 'bonus_loyalty'
  | 'bonus_expired'
  | 'bonus_admin_adjust';

export interface CreditTransaction {
  id: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  type: CreditTransactionType;
  amount: number; // +N, -1, or 0 for status change
  balanceAfter: number;
  planId?: string;
  planName?: string;
  orderNumber?: string;
  documentId?: string;
  documentTitle?: string;
  reason: string;
  actorEmail?: string;
  createdAt: string;
}

export interface PendingSubscriptionOrder {
  orderId: string;
  orderNumber: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  planId: string;
  planName: string;
  amount: number;
  paymentMethod?: string;
  status: 'pending' | 'activated' | 'rejected';
  createdAt: string;
}

export interface MemberCreditSummary {
  account: MemberCreditAccount;
  effectiveStatus: DocSubscriptionStatus | 'exhausted';
  canGenerate: boolean;
  blockReason?: string;
  pendingOrders: PendingSubscriptionOrder[];
  transactions: CreditTransaction[];
}

export interface AdminDocsSubscriptionsOverview {
  plans: SubscriptionPlan[];
  accounts: MemberCreditAccount[];
  pendingOrders: PendingSubscriptionOrder[];
  transactions: CreditTransaction[];
}

export const PRODUCTS: Product[] = [];
export const SERVICES: Service[] = [];

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  tmoneyEnabled: true,
  tmoneyNumber: '+22892395727',
  tmoneyName: 'Pétit SANDRINO',
  tmoneyInstructions:
    'Composez *145*1*montant*92395727# sur votre téléphone Togocom, validez avec votre code secret puis indiquez la référence reçue par SMS.',
  moovEnabled: true,
  moovNumber: '+22892395727',
  moovName: 'Pétit SANDRINO',
  moovInstructions:
    "Composez *155*1*1*92395727*montant# sur votre ligne Moov Africa, confirmez l'envoi puis notez la référence de transaction.",
  whatsappNumber: '+22892395727',
  smsAlertNumber: '+22873278696',
  supportEmail: 'contact@sandrino.tg',
};

export function formatCreditsCount(credits: number): string {
  const n = Math.max(0, Math.floor(Number(credits) || 0));
  return `${n} création${n > 1 ? 's' : ''}`;
}

export function formatDaysCount(days: number): string {
  const n = Math.max(1, Math.floor(Number(days) || 1));
  return `${n} jour${n > 1 ? 's' : ''}`;
}

export function formatPlanValidityLabel(
  plan: Pick<SubscriptionPlan, 'validityDays' | 'isSingleUse'>
): string {
  if (plan.isSingleUse || !plan.validityDays || plan.validityDays <= 0) {
    return 'Une seule utilisation';
  }
  return `Valable ${formatDaysCount(plan.validityDays)} après activation`;
}

export function normalizeSubscriptionPlanFeatures(
  plan: Pick<SubscriptionPlan, 'credits' | 'validityDays' | 'isSingleUse' | 'features'>
): string[] {
  const credits = Math.max(0, Math.floor(Number(plan.credits) || 0));
  const rawFeatures = Array.isArray(plan.features) ? plan.features : [];
  const docWord = credits > 1 ? 'documents' : 'document';

  return rawFeatures.map((line) => {
    const trimmed = String(line || '').trim();
    if (!trimmed) return trimmed;

    // Auto-sync generated credit bullet lines to match plan.credits with proper French grammar
    if (/^\d+\s+cr[ée]ations?(?:\s+de\s+documents?)?\s+par\s+IA$/i.test(trimmed)) {
      return `${formatCreditsCount(credits)} de ${docWord} par IA`;
    }
    if (/^\d+\s+cr[ée]ations?\s+de\s+documents?\s+inclus(?:e|es)?$/i.test(trimmed)) {
      return `${formatCreditsCount(credits)} de ${docWord} incluse${credits > 1 ? 's' : ''}`;
    }
    if (/^\d+\s+cr[ée]ations?\s+inclus(?:e|es)?$/i.test(trimmed)) {
      return `${formatCreditsCount(credits)} incluse${credits > 1 ? 's' : ''}`;
    }
    if (/^\d+\s+cr[ée]dits?(?:\s+inclus)?$/i.test(trimmed)) {
      return `${credits} crédit${credits > 1 ? 's' : ''} inclus`;
    }

    // Auto-sync generated validity bullet lines to match plan.validityDays / isSingleUse
    if (/^Valable\s+\d+\s+jours?(?:\s+apr[èe]s\s+activation)?$/i.test(trimmed)) {
      return formatPlanValidityLabel(plan);
    }

    // Fix any stray singular/plural mistakes inside custom lines
    return trimmed
      .replace(/\b1\s+cr[ée]ations\b/gi, '1 création')
      .replace(/\b1\s+cr[ée]dits\b/gi, '1 crédit')
      .replace(/\b1\s+jours\b/gi, '1 jour')
      .replace(/\b1\s+documents\b/gi, '1 document');
  }).filter(Boolean);
}

export function normalizeSubscriptionPlan(plan: SubscriptionPlan): SubscriptionPlan {
  const isSingleUse = Boolean(plan.isSingleUse);
  const validityDays =
    isSingleUse || plan.validityDays === null || plan.validityDays === undefined
      ? null
      : Math.max(1, Math.floor(Number(plan.validityDays) || 1));
  const credits = Math.max(0, Math.floor(Number(plan.credits) || 0));
  const billingCycle = isSingleUse || !validityDays
    ? 'Une seule utilisation'
    : formatDaysCount(validityDays);

  return {
    ...plan,
    price: Math.max(0, Number(plan.price) || 0),
    credits,
    validityDays,
    isSingleUse: isSingleUse || validityDays === null,
    billingCycle,
    features: normalizeSubscriptionPlanFeatures({
      credits,
      validityDays,
      isSingleUse: isSingleUse || validityDays === null,
      features: plan.features,
    }),
  };
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'free',
    name: 'Offre gratuite',
    price: 0,
    credits: 1,
    validityDays: null,
    isSingleUse: true,
    isActive: true,
    billingCycle: 'Une seule utilisation',
    description: 'Accès découverte pour tester la création d’un document SANDRINO DOCS assistée par IA.',
    features: [
      '1 création de document incluse',
      'Accès découverte au catalogue complet',
      'Édition, personnalisation et export PDF inclus',
      'Valable une seule fois par compte membre',
    ],
    isHighlighted: false,
    sortOrder: 1,
  },
  {
    id: 'docs-decouverte',
    name: 'Offre Starter',
    price: 500,
    credits: 5,
    validityDays: 30,
    isSingleUse: false,
    isActive: true,
    billingCycle: '30 jours',
    description: 'Idéale pour préparer tes candidatures, lettres officielles et factures ponctuelles.',
    features: [
      '5 créations de documents par IA',
      'Valable 30 jours après activation',
      'Édition illimitée & export PDF sans crédit supplémentaire',
      'Conservation permanente dans votre Espace Membre',
    ],
    isHighlighted: false,
    sortOrder: 2,
  },
  {
    id: 'docs-standard',
    name: 'Offre Standard',
    price: 2000,
    credits: 20,
    validityDays: 30,
    isSingleUse: false,
    isActive: true,
    billingCycle: '30 jours',
    description: 'La formule la plus équilibrée pour entrepreneurs, étudiants et professionnels actifs.',
    features: [
      '20 créations de documents par IA',
      'Valable 30 jours après activation',
      'Tous les modèles : CV, Business Plan, Factures, E-books',
      'Édition, prévisualisation A4 & exports PDF illimités',
    ],
    isHighlighted: true,
    sortOrder: 3,
  },
  {
    id: 'docs-premium',
    name: 'Offre Premium',
    price: 5000,
    credits: 50,
    validityDays: 30,
    isSingleUse: false,
    isActive: true,
    billingCycle: '30 jours',
    description: 'Volume maximal pour formateurs, cabinets, créateurs d’e-books et structures.',
    features: [
      '50 créations de documents par IA',
      'Valable 30 jours après activation',
      'Accès prioritaire à tous les formats & présentations',
      'Exports PDF multi-formats (A4, A5, Letter) illimités',
    ],
    isHighlighted: false,
    sortOrder: 4,
  },
];

// ==========================================
// SANDRINO DOCS — CATALOGUE DES DOCUMENTS
// ==========================================

export type DocAccessLevel = 'all' | 'members_only';

export type DocIconKey =
  | 'file-text'
  | 'briefcase'
  | 'user-check'
  | 'mail'
  | 'award'
  | 'graduation-cap'
  | 'trending-up'
  | 'megaphone'
  | 'receipt'
  | 'calculator'
  | 'file-check'
  | 'presentation'
  | 'clipboard'
  | 'alert-circle'
  | 'shield-check'
  | 'calendar'
  | 'handshake'
  | 'heart'
  | 'book-open'
  | 'layers'
  | 'sparkles'
  | 'mic'
  | 'user';

export interface DocCategory {
  id: string;
  code: string;
  name: string;
  description: string;
  sortOrder: number;
}

export type CustomDocFieldType =
  | 'text'
  | 'email'
  | 'tel'
  | 'date'
  | 'number'
  | 'textarea'
  | 'select';

export interface CustomDocFieldDef {
  name: string;
  label: string;
  type: CustomDocFieldType;
  required?: boolean;
  placeholder?: string;
  options?: string[];
  colSpan?: 1 | 2;
}

export interface DocTemplate {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  iconKey: DocIconKey;
  isActive: boolean;
  accessLevel: DocAccessLevel;
  sortOrder: number;
  customFields?: CustomDocFieldDef[];
}

export interface DocsCatalogData {
  categories: DocCategory[];
  templates: DocTemplate[];
}

export const DEFAULT_DOC_CATEGORIES: DocCategory[] = [
  {
    id: 'emploi-carriere',
    code: 'A',
    name: 'Emploi et carrière',
    description: 'Documents essentiels pour candidater, évoluer ou gérer votre parcours professionnel.',
    sortOrder: 1,
  },
  {
    id: 'entrepreneuriat-business',
    code: 'B',
    name: 'Entrepreneuriat et business',
    description: 'Outils de structuration, gestion commerciale et présentation pour porteurs de projets et entreprises.',
    sortOrder: 2,
  },
  {
    id: 'documents-administratifs',
    code: 'C',
    name: 'Documents administratifs',
    description: 'Courriers officiels et demandes formelles pour vos démarches administratives ou partenariales.',
    sortOrder: 3,
  },
  {
    id: 'etudes-formation',
    code: 'D',
    name: 'Études et formation',
    description: 'Rapports, exposés et dossiers académiques structurés pour étudiants et apprenants.',
    sortOrder: 4,
  },
  {
    id: 'documents-personnels',
    code: 'E',
    name: 'Documents personnels',
    description: 'Textes sur mesure pour vos prises de parole, présentations individuelles et correspondances privées.',
    sortOrder: 5,
  },
  {
    id: 'ebook-formations',
    code: 'F',
    name: 'E-book et formations',
    description: 'Livres numériques, programmes pédagogiques, supports de cours et guides pratiques prêts à structurer.',
    sortOrder: 6,
  },
];

export const DEFAULT_DOC_TEMPLATES: DocTemplate[] = [
  // A. EMPLOI ET CARRIÈRE
  {
    id: 'cv-professionnel',
    categoryId: 'emploi-carriere',
    name: 'CV professionnel',
    description: 'Présente ton parcours, tes compétences et tes expériences de manière claire et structurée.',
    iconKey: 'user-check',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 1,
  },
  {
    id: 'lettre-motivation',
    categoryId: 'emploi-carriere',
    name: 'Lettre de motivation',
    description: 'Explique ton intérêt pour un poste ou une formation et valorise tes atouts.',
    iconKey: 'sparkles',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 2,
  },
  {
    id: 'lettre-demande-emploi',
    categoryId: 'emploi-carriere',
    name: "Lettre de demande d'emploi",
    description: 'Rédige une candidature formelle et professionnelle auprès d’un recruteur ou d’une entreprise.',
    iconKey: 'briefcase',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 3,
  },
  {
    id: 'lettre-demission',
    categoryId: 'emploi-carriere',
    name: 'Lettre de démission',
    description: 'Annonce ton départ d’un poste dans les règles avec un ton respectueux et précis.',
    iconKey: 'mail',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 4,
  },
  {
    id: 'lettre-recommandation',
    categoryId: 'emploi-carriere',
    name: 'Lettre de recommandation',
    description: 'Appuie le profil d’un collaborateur, étudiant ou partenaire avec des faits concrets.',
    iconKey: 'award',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 5,
  },
  {
    id: 'lettre-demande-stage',
    categoryId: 'emploi-carriere',
    name: 'Lettre de demande de stage',
    description: 'Formule une demande de stage académique ou professionnel convaincante.',
    iconKey: 'graduation-cap',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 6,
  },

  // B. ENTREPRENEURIAT ET BUSINESS
  {
    id: 'business-plan',
    categoryId: 'entrepreneuriat-business',
    name: 'Business plan',
    description: 'Structure ton modèle économique, ton marché, ta stratégie et tes prévisions de projet.',
    iconKey: 'trending-up',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 1,
  },
  {
    id: 'plan-marketing',
    categoryId: 'entrepreneuriat-business',
    name: 'Plan marketing',
    description: 'Définis tes objectifs commerciaux, ta cible, ton positionnement et tes canaux d’action.',
    iconKey: 'megaphone',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 2,
  },
  {
    id: 'facture',
    categoryId: 'entrepreneuriat-business',
    name: 'Facture',
    description: 'Prépare une facture claire avec mentions légales, prestations et montants détaillés.',
    iconKey: 'receipt',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 3,
  },
  {
    id: 'devis',
    categoryId: 'entrepreneuriat-business',
    name: 'Devis',
    description: 'Présente une estimation chiffrée et professionnelle à ton client avant prestation.',
    iconKey: 'calculator',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 4,
  },
  {
    id: 'recu-paiement',
    categoryId: 'entrepreneuriat-business',
    name: 'Reçu de paiement',
    description: 'Atteste officiellement la réception d’un règlement avec date, référence et montant.',
    iconKey: 'file-check',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 5,
  },
  {
    id: 'presentation-projet',
    categoryId: 'entrepreneuriat-business',
    name: 'Présentation de projet',
    description: 'Expose l’objectif, la valeur ajoutée et la feuille de route de ton initiative.',
    iconKey: 'presentation',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 6,
  },
  {
    id: 'plan-affaires-simplifie',
    categoryId: 'entrepreneuriat-business',
    name: "Plan d'affaires simplifié",
    description: 'Synthétise l’essentiel de ton activité naissante sur un format direct et exploitable.',
    iconKey: 'layers',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 7,
  },

  // C. DOCUMENTS ADMINISTRATIFS
  {
    id: 'lettre-demande',
    categoryId: 'documents-administratifs',
    name: 'Lettre de demande',
    description: 'Adresse une requête officielle ou administrative formulée avec clarté et courtoisie.',
    iconKey: 'clipboard',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 1,
  },
  {
    id: 'lettre-reclamation',
    categoryId: 'documents-administratifs',
    name: 'Lettre de réclamation',
    description: 'Signale un litige, un retard ou une anomalie en exposant les faits et la solution attendue.',
    iconKey: 'alert-circle',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 2,
  },
  {
    id: 'lettre-autorisation',
    categoryId: 'documents-administratifs',
    name: "Lettre d'autorisation",
    description: 'Accorde formellement un accord ou une délégation à une tierce personne ou organisation.',
    iconKey: 'shield-check',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 3,
  },
  {
    id: 'lettre-invitation',
    categoryId: 'documents-administratifs',
    name: "Lettre d'invitation",
    description: 'Invite officiellement un intervenant, un partenaire ou un participant à un événement.',
    iconKey: 'calendar',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 4,
  },
  {
    id: 'lettre-demande-partenariat',
    categoryId: 'documents-administratifs',
    name: 'Lettre de demande de partenariat',
    description: 'Propose une collaboration gagnant-gagnant à une entreprise, association ou institution.',
    iconKey: 'handshake',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 5,
  },
  {
    id: 'lettre-remerciement',
    categoryId: 'documents-administratifs',
    name: 'Lettre de remerciement',
    description: 'Exprime ta gratitude de manière professionnelle après un entretien, soutien ou projet.',
    iconKey: 'heart',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 6,
  },

  // D. ÉTUDES ET FORMATION
  {
    id: 'rapport-stage',
    categoryId: 'etudes-formation',
    name: 'Rapport de stage',
    description: 'Organise la présentation de l’organisme d’accueil, tes missions réalisées et ton bilan.',
    iconKey: 'book-open',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 1,
  },
  {
    id: 'rapport-activite',
    categoryId: 'etudes-formation',
    name: "Rapport d'activité",
    description: 'Rends compte des actions menées, des résultats obtenus et des perspectives sur une période.',
    iconKey: 'file-text',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 2,
  },
  {
    id: 'expose',
    categoryId: 'etudes-formation',
    name: 'Exposé',
    description: 'Prépare un développement structuré avec introduction, axes d’analyse et conclusion.',
    iconKey: 'presentation',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 3,
  },
  {
    id: 'resume-document',
    categoryId: 'etudes-formation',
    name: 'Résumé de document',
    description: 'Condense les idées clés d’un texte, cours ou ouvrage en points clairs et fidèles.',
    iconKey: 'layers',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 4,
  },
  {
    id: 'lettre-demande-bourse',
    categoryId: 'etudes-formation',
    name: 'Lettre de demande de bourse',
    description: 'Défends ton projet d’études et ta motivation auprès d’un comité d’attribution.',
    iconKey: 'graduation-cap',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 5,
  },
  {
    id: 'projet-academique',
    categoryId: 'etudes-formation',
    name: 'Projet académique',
    description: 'Formalise ta problématique, tes objectifs et la méthodologie d’un travail universitaire.',
    iconKey: 'clipboard',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 6,
  },

  // E. DOCUMENTS PERSONNELS
  {
    id: 'lettre-personnelle',
    categoryId: 'documents-personnels',
    name: 'Lettre personnelle',
    description: 'Rédige un courrier soigné et sincère adapté à une situation privée ou familiale.',
    iconKey: 'mail',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 1,
  },
  {
    id: 'discours',
    categoryId: 'documents-personnels',
    name: 'Discours',
    description: 'Prépare une prise de parole fluide et marquante pour une cérémonie ou un événement.',
    iconKey: 'mic',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 2,
  },
  {
    id: 'biographie',
    categoryId: 'documents-personnels',
    name: 'Biographie',
    description: 'Raconte ton parcours ou celui d’une personnalité avec cohérence et mise en valeur.',
    iconKey: 'book-open',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 3,
  },
  {
    id: 'presentation-personnelle',
    categoryId: 'documents-personnels',
    name: 'Présentation personnelle',
    description: 'Présente ton profil, tes valeurs et tes ambitions en quelques paragraphes efficaces.',
    iconKey: 'user',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 4,
  },
  {
    id: 'lettre-felicitations',
    categoryId: 'documents-personnels',
    name: 'Lettre de félicitations',
    description: 'Adresse des vœux chaleureux pour une réussite, promotion, diplôme ou événement heureux.',
    iconKey: 'award',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 5,
  },
  {
    id: 'lettre-condoleances',
    categoryId: 'documents-personnels',
    name: 'Lettre de condoléances',
    description: 'Exprime ton soutien et ta sympathie avec tact et respect dans un moment difficile.',
    iconKey: 'heart',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 6,
  },

  // F. E-BOOK ET FORMATIONS
  {
    id: 'e-book-complet',
    categoryId: 'ebook-formations',
    name: 'E-book',
    description: 'Structure un livre numérique complet avec promesse, public cible et plan détaillé par chapitres.',
    iconKey: 'book-open',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 1,
  },
  {
    id: 'programme-formation',
    categoryId: 'ebook-formations',
    name: 'Programme de formation',
    description: 'Définis les objectifs pédagogiques, prérequis, modules et modalités de ta formation.',
    iconKey: 'graduation-cap',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 2,
  },
  {
    id: 'support-cours',
    categoryId: 'ebook-formations',
    name: 'Support de formation / Cours',
    description: 'Organise les leçons, notions clés et exercices pratiques pour accompagner tes apprenants.',
    iconKey: 'layers',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 3,
  },
  {
    id: 'guide-pratique-pdf',
    categoryId: 'ebook-formations',
    name: 'Guide pratique numérique',
    description: 'Prépare un guide étape par étape centré sur des solutions concrètes et applicables.',
    iconKey: 'file-text',
    isActive: true,
    accessLevel: 'all',
    sortOrder: 4,
  },
];

export const DEFAULT_DOCS_CATALOG: DocsCatalogData = {
  categories: DEFAULT_DOC_CATEGORIES,
  templates: DEFAULT_DOC_TEMPLATES,
};

export type DocDraftStatus = 'brouillon' | 'en_preparation' | 'pret_pour_generation';

export interface DocDraft {
  id: string;
  userId: string;
  userEmail?: string;
  templateId: string;
  templateName: string;
  customTitle?: string;
  categoryId: string;
  categoryName: string;
  status: DocDraftStatus;
  createdAt: string;
  updatedAt: string;
  data: Record<string, any>;
}

// ==========================================
// SANDRINO DOCS — GÉNÉRATION IA (PARTIE 4)
// ==========================================

export type DocVisualFamily = 'cv' | 'lettre' | 'facture' | 'rapport';

export type DocFontChoice = 'sans' | 'serif' | 'editorial' | 'clean';
export type DocFontSizeChoice = 'compact' | 'standard' | 'comfortable';
export type DocHeadingStyle = 'standard' | 'uppercase-accent' | 'bordered';
export type DocLineSpacingChoice = 'compact' | 'normal' | 'relaxed';
export type DocTextAlignChoice = 'left' | 'justify';
export type DocMarginsChoice = 'narrow' | 'standard' | 'wide';
export type DocLayoutVariant =
  | 'cv-classic'
  | 'cv-modern'
  | 'cv-professional'
  | 'cv-minimal'
  | 'lettre-admin'
  | 'lettre-pro'
  | 'lettre-elegant'
  | 'facture-pro'
  | 'facture-commercial'
  | 'facture-minimal'
  | 'rapport-academic'
  | 'rapport-pro'
  | 'rapport-structured';

export interface DocPresentationModel {
  id: string;
  family: DocVisualFamily;
  name: string;
  description: string;
  layoutVariant: DocLayoutVariant;
  defaultFont: DocFontChoice;
  defaultAccentColor: string;
  isActive: boolean;
  sortOrder: number;
}

export interface DocSectionImage {
  id: string;
  sectionHeading: string;
  sectionIndex: number;
  caption: string;
  mimeType: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
  source: 'gemini-image' | 'gemini-vector' | 'editorial-render' | 'custom-upload';
  dataUrl?: string;
  createdAt: string;
}

export function isCoverSectionImage(
  img?: Pick<DocSectionImage, 'sectionHeading' | 'sectionIndex'> | null
): boolean {
  if (!img) return false;
  const normHeading = String(img.sectionHeading || '')
    .trim()
    .toLowerCase();
  return (
    img.sectionHeading === '__COVER__' ||
    img.sectionIndex < 0 ||
    normHeading === 'couverture'
  );
}

export function selectCoverSectionImage(
  sectionImages?: DocSectionImage[] | null
): DocSectionImage | null {
  if (!Array.isArray(sectionImages) || sectionImages.length === 0) return null;
  const coverCandidates = sectionImages.filter((img) => isCoverSectionImage(img));
  if (coverCandidates.length === 0) return null;
  return (
    coverCandidates.find((img) => img.source === 'custom-upload') ||
    coverCandidates[0]
  );
}

export interface DocCustomizationSettings {
  visualModelId: string;
  fontFamily: DocFontChoice;
  fontSize: DocFontSizeChoice;
  headingStyle: DocHeadingStyle;
  lineSpacing: DocLineSpacingChoice;
  textAlign: DocTextAlignChoice;
  margins: DocMarginsChoice;
  accentColor: string;
  pageBackgroundColor?: string;
  textColor?: string;
  showPageNumbers?: boolean;
  includeCoverPage?: boolean;
  sectionPageBreaks?: boolean;
  includeSectionImages?: boolean;
  coverSubtitle?: string;
  coverAuthor?: string;
  authorName?: string;
  authorEmail?: string;
  authorPhone?: string;
  authorAddress?: string;
  logoDataUrl?: string;
}

export interface GeneratedDocument {
  id: string;
  draftId: string;
  idempotencyKey: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  templateId: string;
  templateName: string;
  categoryId: string;
  categoryName: string;
  title: string;
  sourceData: Record<string, any>;
  generatedContent: string;
  disclaimerNote?: string;
  status: 'generated';
  modelUsed: string;
  visualModelId?: string;
  presentationSettings?: DocCustomizationSettings;
  sectionImages?: DocSectionImage[];
  pageCount?: number;
  creditsConsumed?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface DocGenerationLog {
  id: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  templateId: string;
  templateName: string;
  categoryName: string;
  status: 'success' | 'error';
  errorCode?: string;
  errorMessage?: string;
  generatedDocId?: string;
  createdAt: string;
}

export interface AdminDocGenStats {
  aiConfigured: boolean;
  totalGenerated: number;
  totalErrors: number;
  byTemplate: Array<{ templateId: string; templateName: string; count: number }>;
  logs: DocGenerationLog[];
}

export const DOC_ACCENT_PALETTE: Array<{ label: string; hex: string }> = [
  { label: 'Bleu Marine SANDRINO', hex: '#0B1730' },
  { label: 'Vert SANDRINO', hex: '#16A36A' },
  { label: 'Bleu Corporate', hex: '#1E3A8A' },
  { label: 'Émeraude Sobre', hex: '#0F766E' },
  { label: 'Anthracite', hex: '#334155' },
  { label: 'Bordeaux Classique', hex: '#7C2D12' },
];

export const DOC_PAGE_BACKGROUND_PALETTE: Array<{ label: string; hex: string }> = [
  { label: 'Blanc pur', hex: '#FFFFFF' },
  { label: 'Ivoire doux', hex: '#FFFDF7' },
  { label: 'Crème éditoriale', hex: '#FAF6EE' },
  { label: 'Bleu glacier', hex: '#F4F8FC' },
  { label: 'Vert sauge', hex: '#F2FAF6' },
  { label: 'Gris perle', hex: '#F3F5F8' },
  { label: 'Lavande pâle', hex: '#F6F4FC' },
];

export const DOC_TEXT_COLOR_PALETTE: Array<{ label: string; hex: string }> = [
  { label: 'Noir encre', hex: '#0F172A' },
  { label: 'Ardoise', hex: '#334155' },
  { label: 'Bleu nuit', hex: '#0B1730' },
  { label: 'Sépia foncé', hex: '#3B2F2F' },
  { label: 'Blanc cassé', hex: '#F8FAFC' },
];

export function isDarkHexColor(hex?: string): boolean {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.52;
}

export function resolveReadableDocTextColor(pageBgHex?: string, preferredTextHex?: string): string {
  const safeBg = /^#[0-9a-fA-F]{6}$/.test(pageBgHex || '') ? pageBgHex! : '#FFFFFF';
  const safeText = /^#[0-9a-fA-F]{6}$/.test(preferredTextHex || '') ? preferredTextHex! : '#1E293B';
  const bgDark = isDarkHexColor(safeBg);
  const textDark = isDarkHexColor(safeText);
  if (bgDark && textDark) return '#F8FAFC';
  if (!bgDark && !textDark) return '#1E293B';
  return safeText;
}

export const DEFAULT_DOC_PRESENTATION_MODELS: DocPresentationModel[] = [
  // CV
  {
    id: 'cv-classique',
    family: 'cv',
    name: 'Modèle classique',
    description: 'En-tête centré traditionnel, filets fins et hiérarchie sobre adaptée à tous les secteurs.',
    layoutVariant: 'cv-classic',
    defaultFont: 'serif',
    defaultAccentColor: '#0B1730',
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 'cv-moderne',
    family: 'cv',
    name: 'Modèle moderne',
    description: 'Bandeau de tête contrasté avec colonne latérale dédiée aux coordonnées, compétences et langues.',
    layoutVariant: 'cv-modern',
    defaultFont: 'sans',
    defaultAccentColor: '#16A36A',
    isActive: true,
    sortOrder: 2,
  },
  {
    id: 'cv-professionnel',
    family: 'cv',
    name: 'Modèle professionnel',
    description: 'Présentation exécutive structurée avec titres soulignés et mise en avant des réalisations.',
    layoutVariant: 'cv-professional',
    defaultFont: 'clean',
    defaultAccentColor: '#0B1730',
    isActive: true,
    sortOrder: 3,
  },
  {
    id: 'cv-minimaliste',
    family: 'cv',
    name: 'Modèle minimaliste',
    description: 'Mise en page épurée à grands espaces blancs pour une lecture directe et rapide.',
    layoutVariant: 'cv-minimal',
    defaultFont: 'clean',
    defaultAccentColor: '#334155',
    isActive: true,
    sortOrder: 4,
  },

  // LETTRES
  {
    id: 'lettre-administratif',
    family: 'lettre',
    name: 'Modèle administratif',
    description: 'Disposition officielle soignée avec mise en valeur de l’objet et corps structuré.',
    layoutVariant: 'lettre-admin',
    defaultFont: 'serif',
    defaultAccentColor: '#0B1730',
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 'lettre-professionnel',
    family: 'lettre',
    name: 'Modèle professionnel',
    description: 'Bandeau supérieur discret, typographie contemporaine et présentation nette pour recruteurs ou partenaires.',
    layoutVariant: 'lettre-pro',
    defaultFont: 'sans',
    defaultAccentColor: '#16A36A',
    isActive: true,
    sortOrder: 2,
  },
  {
    id: 'lettre-simple-elegant',
    family: 'lettre',
    name: 'Modèle simple et élégant',
    description: 'Interligne généreux, marges confortables et sobriété idéale pour lettres personnelles et formelles.',
    layoutVariant: 'lettre-elegant',
    defaultFont: 'editorial',
    defaultAccentColor: '#334155',
    isActive: true,
    sortOrder: 3,
  },

  // FACTURES, DEVIS ET REÇUS
  {
    id: 'facture-professionnel',
    family: 'facture',
    name: 'Modèle professionnel',
    description: 'En-tête comptable structuré, tableaux alignés et mise en évidence claire des montants.',
    layoutVariant: 'facture-pro',
    defaultFont: 'sans',
    defaultAccentColor: '#0B1730',
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 'facture-commercial',
    family: 'facture',
    name: 'Modèle commercial',
    description: 'Bandeau de marque coloré en haut de page avec colonnes contrastées pour devis et factures clients.',
    layoutVariant: 'facture-commercial',
    defaultFont: 'clean',
    defaultAccentColor: '#16A36A',
    isActive: true,
    sortOrder: 2,
  },
  {
    id: 'facture-minimaliste',
    family: 'facture',
    name: 'Modèle minimaliste',
    description: 'Grille fine sans remplissage lourd pour un document comptable clair et facile à imprimer.',
    layoutVariant: 'facture-minimal',
    defaultFont: 'clean',
    defaultAccentColor: '#334155',
    isActive: true,
    sortOrder: 3,
  },

  // RAPPORTS, BUSINESS PLANS, E-BOOKS ET FORMATIONS
  {
    id: 'rapport-academique',
    family: 'rapport',
    name: 'Modèle académique',
    description: 'En-tête centré solennel, texte justifié et hiérarchie classique pour rapports et exposés.',
    layoutVariant: 'rapport-academic',
    defaultFont: 'serif',
    defaultAccentColor: '#0B1730',
    isActive: true,
    sortOrder: 1,
  },
  {
    id: 'rapport-professionnel',
    family: 'rapport',
    name: 'Modèle professionnel',
    description: 'Présentation exécutive adaptée aux business plans, plans marketing et dossiers stratégiques.',
    layoutVariant: 'rapport-pro',
    defaultFont: 'sans',
    defaultAccentColor: '#0B1730',
    isActive: true,
    sortOrder: 2,
  },
  {
    id: 'rapport-structure',
    family: 'rapport',
    name: 'Modèle structuré',
    description: 'Sections délimitées avec repères visuels nets, idéal pour guides, e-books et programmes de formation.',
    layoutVariant: 'rapport-structured',
    defaultFont: 'clean',
    defaultAccentColor: '#16A36A',
    isActive: true,
    sortOrder: 3,
  },
];

export function inferDocVisualFamily(templateId: string, categoryId?: string): DocVisualFamily {
  const id = (templateId || '').toLowerCase();
  if (id === 'cv-professionnel' || id.includes('cv')) {
    return 'cv';
  }
  if (id === 'facture' || id === 'devis' || id === 'recu-paiement') {
    return 'facture';
  }
  if (id.startsWith('lettre-') || id.includes('lettre')) {
    return 'lettre';
  }
  if (
    id === 'business-plan' ||
    id === 'plan-marketing' ||
    id === 'plan-affaires-simplifie' ||
    id === 'presentation-projet' ||
    id.startsWith('rapport-') ||
    categoryId === 'etudes-formation' ||
    categoryId === 'ebook-formations'
  ) {
    return 'rapport';
  }
  if (categoryId === 'documents-administratifs') {
    return 'lettre';
  }
  return 'rapport';
}

export function shouldUseSectionPageBreaks(params: {
  templateId: string;
  categoryId?: string;
  content?: string;
  settings?: Partial<DocCustomizationSettings>;
}): boolean {
  if (typeof params.settings?.sectionPageBreaks === 'boolean') {
    return params.settings.sectionPageBreaks;
  }
  const family = inferDocVisualFamily(params.templateId, params.categoryId);
  if (family === 'rapport') {
    return true;
  }
  // Pour tout autre document (IA ou manuel), si le texte contient au moins 2 grandes parties
  // structurées (## Présentation, ## Sommaire, ## Introduction, ## Chapitre...), on sépare
  // chaque grande partie sur sa propre page.
  const h2Matches = (params.content || '').match(/^##\s+(.+)$/gm) || [];
  if (h2Matches.length >= 2) {
    const joined = h2Matches.join(' ').toLowerCase();
    if (
      /(présentation|presentation|sommaire|table des matières|introduction|chapitre|partie|conclusion|module|contexte|objectifs|stratégie|strategie|analyse|budget|plan d'action)/.test(
        joined
      ) ||
      (family !== 'facture' && family !== 'cv' && h2Matches.length >= 2)
    ) {
      return true;
    }
  }
  return false;
}

export function shouldUseCoverPage(params: {
  templateId: string;
  categoryId?: string;
  content?: string;
  settings?: Partial<DocCustomizationSettings>;
}): boolean {
  if (typeof params.settings?.includeCoverPage === 'boolean') {
    return params.settings.includeCoverPage;
  }
  return shouldUseSectionPageBreaks(params);
}

export function getDefaultCustomizationForDoc(
  templateId: string,
  categoryId?: string,
  models: DocPresentationModel[] = DEFAULT_DOC_PRESENTATION_MODELS,
  content?: string
): DocCustomizationSettings {
  const family = inferDocVisualFamily(templateId, categoryId);
  const matching = models
    .filter((m) => m.family === family && m.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const chosen = matching[0] || DEFAULT_DOC_PRESENTATION_MODELS.find((m) => m.family === family) || DEFAULT_DOC_PRESENTATION_MODELS[0];

  const isMultiPart = shouldUseSectionPageBreaks({ templateId, categoryId, content });

  return {
    visualModelId: chosen.id,
    fontFamily: chosen.defaultFont,
    fontSize: 'standard',
    headingStyle: family === 'facture' || family === 'cv' ? 'bordered' : 'standard',
    lineSpacing: 'normal',
    textAlign: family === 'lettre' ? 'justify' : 'left',
    margins: 'standard',
    accentColor: chosen.defaultAccentColor,
    pageBackgroundColor: '#FFFFFF',
    textColor: '#1E293B',
    showPageNumbers: true,
    includeCoverPage: isMultiPart,
    sectionPageBreaks: isMultiPart,
    includeSectionImages: true,
  };
}

// ==========================================
// SANDRINO DOCS — EXPORTATION PDF (PARTIE 6)
// ==========================================

export type DocPdfFormat = 'A4' | 'A5' | 'Letter';

export interface ExportedPdfRecord {
  id: string;
  generatedDocId: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  templateId: string;
  templateName: string;
  categoryName: string;
  documentName: string;
  fileName: string;
  pageFormat: DocPdfFormat;
  fileSize: number;
  storagePath: string;
  docCreatedAt: string;
  docUpdatedAt?: string;
  exportedAt: string;
}

export interface AdminPdfExportStats {
  totalExported: number;
  activeDocsMembersCount: number;
  byTemplate: Array<{ templateId: string; templateName: string; count: number }>;
  exports: ExportedPdfRecord[];
}

export function getDefaultPdfFormatForDoc(templateId?: string): DocPdfFormat {
  // Format A4 par défaut pour tous les documents ; A5 suggérable pour reçus compacts
  if (templateId === 'recu-paiement') {
    return 'A4';
  }
  return 'A4';
}

// ==========================================
// SANDRINO DOCS — HISTORIQUE & BIBLIOTHÈQUE PERSONNELLE (PARTIE 8)
// ==========================================

export type DocLibraryStatus = 'brouillon' | 'genere' | 'modifie' | 'exporte_pdf';

export type DocActivityAction =
  | 'create_draft'
  | 'generate_success'
  | 'edit'
  | 'rename'
  | 'export_pdf'
  | 'download_pdf'
  | 'export_docx'
  | 'download_docx'
  | 'export_txt'
  | 'download_txt'
  | 'ai_assistant'
  | 'delete';

export interface DocActivityEvent {
  id: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  action: DocActivityAction;
  targetType: 'draft' | 'generated_doc' | 'pdf_export' | 'doc_file_export' | 'ai_request';
  targetId: string;
  documentName: string;
  templateId?: string;
  templateName?: string;
  categoryName?: string;
  details?: string;
  createdAt: string;
}

export interface AdminDocsConsultationLog {
  id: string;
  adminEmail: string;
  action: string;
  query?: string;
  resultsCount: number;
  createdAt: string;
}

export interface AdminDocsLibraryItem {
  id: string;
  kind: 'draft' | 'generated_doc';
  userId: string;
  userEmail?: string;
  userName?: string;
  title: string;
  templateId: string;
  templateName: string;
  categoryId: string;
  categoryName: string;
  status: DocLibraryStatus;
  hasPdf: boolean;
  pdfCount: number;
  creditsConsumed: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminDocsMemberSummary {
  userId: string;
  userEmail?: string;
  userName?: string;
  draftsCount: number;
  generatedCount: number;
  exportsCount: number;
  lastActivityAt: string;
}

export interface AdminDocsLibraryOverview {
  totalDocumentsCreated: number;
  totalGeneratedDocs: number;
  totalDrafts: number;
  totalPdfExports: number;
  totalErrors: number;
  activeMembersCount: number;
  byTemplate: Array<{ templateId: string; templateName: string; categoryName: string; count: number }>;
  byCategory: Array<{ categoryName: string; count: number }>;
  members: AdminDocsMemberSummary[];
  items: AdminDocsLibraryItem[];
  recentErrors: DocGenerationLog[];
  consultationLogs: AdminDocsConsultationLog[];
}

// ==========================================
// SANDRINO DOCS — ADMINISTRATION COMPLÈTE (PARTIE 9)
// ==========================================

export type AdminDocsActionCategory =
  | 'subscription'
  | 'credits'
  | 'member'
  | 'finance'
  | 'template'
  | 'presentation'
  | 'consultation'
  | 'ai_config';

export interface AdminDocsActionLog {
  id: string;
  adminEmail: string;
  category: AdminDocsActionCategory;
  action: string;
  targetId?: string;
  targetLabel?: string;
  reason?: string;
  details?: string;
  createdAt: string;
}

export interface AdminDocsDashboardPayload {
  totalDocsMembers: number;
  totalDocumentsCreated: number;
  totalGeneratedDocs: number;
  totalDrafts: number;
  totalPdfExports: number;
  totalDownloadedDocs: number;
  activeSubscriptionsCount: number;
  expiredSubscriptionsCount: number;
  suspendedSubscriptionsCount: number;
  totalCreditsUsed: number;
  totalCreditsAvailable: number;
  pendingOrdersCount: number;
  confirmedDocsRevenueServer: number;
  aiConfigured: boolean;
  totalErrors: number;
  plans: SubscriptionPlan[];
  accounts: MemberCreditAccount[];
  pendingOrders: PendingSubscriptionOrder[];
  docsPayments?: DocsPaymentRequest[];
  creditTransactions: CreditTransaction[];
  libraryOverview: AdminDocsLibraryOverview;
  actionLogs: AdminDocsActionLog[];
}

// ==========================================
// SANDRINO DOCS — SYSTÈME DE PAIEMENT MANUEL (PARTIE 10)
// ==========================================

export type DocsPaymentMethod = 'Mixx by Yas Togo' | 'Flooz Togo';

export type DocsPaymentStatus = 'pending' | 'validated' | 'rejected';

export interface DocsPaymentRequest {
  id: string;
  orderNumber: string;
  receiptNumber?: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  payerName: string;
  senderPhone: string;
  planId: string;
  planName: string;
  creditsToGrant: number;
  validityDays: number | null;
  amountExpected: number;
  amountPaid: number;
  paymentMethod: DocsPaymentMethod;
  transactionRef: string;
  normalizedRef: string;
  paymentDate: string;
  hasReceipt: boolean;
  receiptFileName?: string;
  receiptMimeType?: string;
  originalAmountExpected?: number;
  loyaltyDiscountPercent?: number;
  loyaltyDiscountLabel?: string;
  status: DocsPaymentStatus;
  submittedAt: string;
  validatedAt?: string;
  validatedBy?: string;
  rejectionReason?: string;
}

export interface AdminDocsPaymentsOverview {
  items: DocsPaymentRequest[];
  pendingCount: number;
  validatedCount: number;
  rejectedCount: number;
  confirmedRevenue: number;
}

// ==========================================
// SANDRINO DOCS — NOTIFICATIONS, FACTURES & SUIVI (PARTIE 11)
// ==========================================

export type AdminNotificationType =
  | 'payment_submitted'
  | 'member_registered'
  | 'renewal_requested'
  | 'payment_rejected'
  | 'subscription_expiring'
  | 'doc_generation_error'
  | 'support_ticket'
  | 'referral_registered'
  | 'referral_reward_granted'
  | 'referral_fraud_alert'
  | 'loyalty_reward_granted'
  | 'affiliate_application'
  | 'affiliate_withdrawal_requested';

export interface AdminNotification {
  id: string;
  type: AdminNotificationType;
  title: string;
  message: string;
  targetUserId?: string;
  targetUserName?: string;
  targetUserEmail?: string;
  referenceId?: string;
  isRead: boolean;
  dedupeKey?: string;
  createdAt: string;
}

export interface NotificationSettings {
  memberPaymentsEnabled: boolean;
  memberSubscriptionsEnabled: boolean;
  memberCreditsEnabled: boolean;
  memberDocumentsEnabled: boolean;
  memberAnnouncementsEnabled: boolean;
  adminPaymentsEnabled: boolean;
  adminRegistrationsEnabled: boolean;
  adminRenewalsEnabled: boolean;
  adminExpirationsEnabled: boolean;
  adminGenerationErrorsEnabled: boolean;
  adminSupportEnabled: boolean;
  expiryAlert7Days: boolean;
  expiryAlert3Days: boolean;
  expiryAlertSameDay: boolean;
  exhaustedCreditsAlert: boolean;
  externalPaidSmsOrEmailEnabled: false;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  memberPaymentsEnabled: true,
  memberSubscriptionsEnabled: true,
  memberCreditsEnabled: true,
  memberDocumentsEnabled: true,
  memberAnnouncementsEnabled: true,
  adminPaymentsEnabled: true,
  adminRegistrationsEnabled: true,
  adminRenewalsEnabled: true,
  adminExpirationsEnabled: true,
  adminGenerationErrorsEnabled: true,
  adminSupportEnabled: true,
  expiryAlert7Days: true,
  expiryAlert3Days: true,
  expiryAlertSameDay: true,
  exhaustedCreditsAlert: true,
  externalPaidSmsOrEmailEnabled: false,
};

export interface MemberRegistryRecord {
  userId: string;
  fullName: string;
  email: string;
  phone?: string;
  role: 'member' | 'admin';
  status: 'active' | 'suspended';
  registeredAt: string;
  lastAccessAt: string;
}

export interface SupportTicketMirror {
  id: string;
  ticketNumber: string;
  userId?: string | null;
  senderName: string;
  senderEmail: string;
  senderPhone?: string;
  category: string;
  subject: string;
  status: 'new' | 'in_progress' | 'answered' | 'closed';
  createdAt: string;
  updatedAt: string;
}

export interface AdminMemberActivityDetail {
  member: MemberRegistryRecord;
  creditSummary: MemberCreditSummary;
  currentPlanPrice: number;
  currentPlanCredits: number;
  currentPlanValidityDays: number | null;
  daysUntilExpiry: number | null;
  generatedDocsCount: number;
  draftsCount: number;
  pdfExportsCount: number;
  recentDocuments: Array<{
    id: string;
    title: string;
    templateName: string;
    categoryName: string;
    createdAt: string;
    updatedAt: string;
  }>;
  payments: DocsPaymentRequest[];
  subscriptionHistory: Array<{
    id: string;
    planName: string;
    amount: number;
    status: string;
    date: string;
    expiresAt?: string | null;
    reason?: string;
  }>;
  creditTransactions: CreditTransaction[];
  supportTickets: SupportTicketMirror[];
}

// ==========================================
// SANDRINO DOCS — SERVICE CLIENT, ASSISTANCE & RÉCLAMATIONS (PARTIE 12)
// ==========================================

export type SupportTicketStatus =
  | 'new'
  | 'pending'
  | 'in_progress'
  | 'answered'
  | 'resolved'
  | 'closed';

export type SupportTicketPriority = 'low' | 'normal' | 'urgent';

export const DOCS_SUPPORT_CATEGORIES: string[] = [
  'Problème de création de document',
  'Problème de téléchargement',
  'Problème de crédits',
  "Problème d'abonnement",
  'Problème de paiement',
  'Problème de connexion',
  "Demande d'information",
  'Autre demande',
];

export const FAQ_CATEGORIES: string[] = [
  'Comment créer un document ?',
  'Comment utiliser les crédits ?',
  'Comment acheter un abonnement ?',
  'Comment payer par Mobile Money ?',
  'Comment télécharger un document ?',
  'Comment consulter son historique ?',
  'Que faire si la génération échoue ?',
  "Comment contacter l'assistance ?",
];

export interface SupportAttachment {
  id: string;
  ticketId: string;
  messageId?: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploadedBy: string;
  uploadedAt: string;
}

export interface SupportInternalNote {
  id: string;
  ticketId: string;
  authorEmail: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  sortOrder: number;
  isPublished: boolean;
  updatedAt: string;
}

export const DEFAULT_SUPPORT_FAQS: FaqItem[] = [
  {
    id: 'faq-1',
    category: FAQ_CATEGORIES[0],
    question: 'Comment créer un document sur SANDRINO DOCS ?',
    answer:
      "Connectez-vous à votre Espace Membre puis ouvrez la rubrique « SANDRINO DOCS ». Choisissez le modèle souhaité dans le catalogue (CV, lettre, business plan, facture, e-book, formation...), remplissez les informations demandées dans le formulaire intelligent et cliquez sur « Générer mon document ».",
    sortOrder: 1,
    isPublished: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'faq-2',
    category: FAQ_CATEGORIES[1],
    question: 'Comment fonctionnent les crédits de génération ?',
    answer:
      "Un crédit correspond à une génération réussie de document par l'intelligence artificielle. Vous pouvez modifier librement votre document, personnaliser sa mise en page et l'exporter en PDF autant de fois que nécessaire sans consommer de crédit supplémentaire.",
    sortOrder: 2,
    isPublished: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'faq-3',
    category: FAQ_CATEGORIES[2],
    question: 'Comment acheter ou renouveler un abonnement ?',
    answer:
      "Rendez-vous dans la rubrique « Abonnements & Crédits » de votre Espace Membre, sélectionnez la formule adaptée à vos besoins (Starter, Standard ou Premium), puis suivez les instructions Mobile Money affichées avant de soumettre votre confirmation de paiement.",
    sortOrder: 3,
    isPublished: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'faq-4',
    category: FAQ_CATEGORIES[3],
    question: 'Comment payer par Mobile Money (Flooz Togo / Mixx by Yas Togo) ?',
    answer:
      "Effectuez le transfert vers le numéro officiel affiché lors de votre choix d'abonnement (Flooz Togo ou Mixx by Yas Togo). Renseignez ensuite votre nom, votre numéro expéditeur, le montant exact payé et la référence de transaction reçue par SMS. Votre abonnement est activé dès validation manuelle par l'administrateur.",
    sortOrder: 4,
    isPublished: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'faq-5',
    category: FAQ_CATEGORIES[4],
    question: 'Comment télécharger un document en PDF et mon reçu de paiement ?',
    answer:
      "Depuis « Mes documents » ou directement après la génération dans l'éditeur, choisissez le format (A4, A5 ou Letter) puis cliquez sur « Télécharger en PDF ». Vos reçus de paiement officiels au format PDF deviennent téléchargeables dans « Abonnements & Crédits » dès que votre paiement est validé.",
    sortOrder: 5,
    isPublished: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'faq-6',
    category: FAQ_CATEGORIES[5],
    question: 'Comment consulter mon historique complet et mes documents enregistrés ?',
    answer:
      "Ouvrez la rubrique « Mes documents » pour retrouver tous vos brouillons, documents générés et exports PDF. La rubrique « Mon historique » centralise chronologiquement toutes vos actions (créations, téléchargements, paiements, crédits et notifications) avec filtres par date et catégorie.",
    sortOrder: 6,
    isPublished: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'faq-7',
    category: FAQ_CATEGORIES[6],
    question: 'Que faire si la génération d’un document échoue ?',
    answer:
      "Aucun crédit n'est déduit en cas d'échec de génération. Vérifiez que votre description contient suffisamment d'éléments précis, puis relancez l'opération. Si le problème persiste, ouvrez une demande dans « Assistance et support » en sélectionnant la catégorie « Problème de création de document ».",
    sortOrder: 7,
    isPublished: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'faq-8',
    category: FAQ_CATEGORIES[7],
    question: "Comment contacter rapidement l'équipe SANDRINO DOCS ?",
    answer:
      "Vous pouvez soumettre une demande écrite ou une réclamation directement depuis « Assistance et support » dans votre Espace Membre (avec pièce jointe si nécessaire), ou cliquer sur le bouton WhatsApp officiel configuré par l'administration.",
    sortOrder: 8,
    isPublished: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

// ==========================================
// SANDRINO DOCS — INTELLIGENCE ARTIFICIELLE & AUTOMATISATION (PARTIE 13)
// ==========================================

export type AiAssistantActionId =
  | 'draft'
  | 'spellcheck'
  | 'improve'
  | 'rephrase'
  | 'outline'
  | 'structured_content'
  | 'tone'
  | 'summarize'
  | 'translate';

export type AiAssistantTone =
  | 'formel'
  | 'commercial'
  | 'diplomatique'
  | 'concis'
  | 'persuasif'
  | 'academique';

export type AiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-3.5-flash-lite'
  | 'gemini-3.1-flash-lite'
  | 'gemini-4-neon'
  | 'gemini-4-carbon'
  | 'gemini-4-argon';

export type AiThinkingChoice = 'LOW' | 'MEDIUM' | 'HIGH';

export const AI_AVAILABLE_MODELS: Array<{
  id: AiModelId;
  label: string;
  description: string;
}> = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Recommandé)',
    description: 'Rapide, polyvalent et optimal pour la rédaction de documents SANDRINO DOCS.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (Ultra-rapide)',
    description: 'Haute disponibilité et très faible latence pour génération, corrections et résumés.',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    description: 'Rapide pour corrections, reformulations et résumés courants.',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    description: 'Équilibré pour propositions commerciales, rapports et synthèses.',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    description: 'Raisonnement avancé pour business plans, contrats et dossiers complexes.',
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini 4 Argon',
    description: 'Précision rédactionnelle élevée pour documents stratégiques.',
  },
];

export const AI_ASSISTANT_ACTIONS: Array<{
  id: AiAssistantActionId;
  label: string;
  shortDesc: string;
  defaultCost: number;
}> = [
  {
    id: 'draft',
    label: 'Rédiger un texte professionnel',
    shortDesc: 'Rédige une section, un courrier ou un document structuré à partir de tes instructions.',
    defaultCost: 1,
  },
  {
    id: 'spellcheck',
    label: "Corriger l'orthographe et la grammaire",
    shortDesc: 'Corrige les fautes d’orthographe, de grammaire et de ponctuation sans dénaturer le sens.',
    defaultCost: 1,
  },
  {
    id: 'improve',
    label: 'Améliorer le texte',
    shortDesc: 'Renforce la clarté, l’impact, le vocabulaire et la fluidité de ton texte.',
    defaultCost: 1,
  },
  {
    id: 'rephrase',
    label: 'Reformuler des phrases',
    shortDesc: 'Propose une formulation plus professionnelle, naturelle ou percutante.',
    defaultCost: 1,
  },
  {
    id: 'outline',
    label: 'Organiser les idées (Plan structuré)',
    shortDesc: 'Transforme des notes ou idées en vrac en un plan logique prêt à rédiger.',
    defaultCost: 1,
  },
  {
    id: 'structured_content',
    label: 'Générer un contenu structuré',
    shortDesc: 'Crée des sections claires avec sous-titres, puces et tableaux prêts à l’emploi.',
    defaultCost: 1,
  },
  {
    id: 'tone',
    label: 'Adapter le ton du document',
    shortDesc: 'Ajuste le style (formel, commercial, diplomatique, concis, persuasif ou académique).',
    defaultCost: 1,
  },
  {
    id: 'summarize',
    label: 'Résumer un texte',
    shortDesc: 'Synthétise les points essentiels de façon fidèle et structurée.',
    defaultCost: 1,
  },
  {
    id: 'translate',
    label: 'Traduire un document',
    shortDesc: 'Traduit fidèlement le contenu vers la langue cible choisie en conservant la structure.',
    defaultCost: 1,
  },
];

export interface AiSmartDocTypeOption {
  id: string;
  label: string;
  categoryId: string;
  categoryName: string;
  requiresProfessionalWarning: boolean;
  defaultCreditCost: number;
  hint: string;
}

export const AI_AUTO_DOC_OPTION: AiSmartDocTypeOption = {
  id: 'auto',
  label: 'Détection automatique par l’IA',
  categoryId: 'documents-personnels',
  categoryName: 'Choix intelligent',
  requiresProfessionalWarning: false,
  defaultCreditCost: 1,
  hint: 'Décris librement tes idées : l’IA choisit automatiquement la structure et le type de document idéals.',
};

export const AI_IDEA_STARTERS: Array<{
  id: string;
  label: string;
  docTypeId: string;
  prompt: string;
}> = [
  {
    id: 'starter-projet',
    label: 'Projet d’entreprise',
    docTypeId: 'presentation-projet',
    prompt:
      'Idées : lancement d’un service de livraison écologique à Lomé pour les pharmacies et commerces locaux. Équipe de 4 livreurs, abonnement mensuel pour clients pros, objectif 60 partenaires en 6 mois, besoin de financement de démarrage pour 4 motos électriques.',
  },
  {
    id: 'starter-demande',
    label: 'Lettre de demande',
    docTypeId: 'lettre-demande',
    prompt:
      'Idées : demande de partenariat ou sponsoring auprès d’une entreprise locale pour une journée d’atelier numérique destinée à 80 jeunes étudiants. Expliquer l’impact, la visibilité pour le sponsor et proposer un rendez-vous.',
  },
  {
    id: 'starter-commercial',
    label: 'Offre commerciale',
    docTypeId: 'proposition-commerciale',
    prompt:
      'Idées : proposition de création d’un site web vitrine + fiche Google et maintenance 1 an pour un cabinet médical. Délai 3 semaines, budget indicatif 350 000 FCFA, paiement 50% à la commande et 50% à la livraison.',
  },
  {
    id: 'starter-rapport',
    label: 'Rapport d’activité',
    docTypeId: 'rapport',
    prompt:
      'Idées : bilan trimestriel de notre boutique en ligne : 145 commandes traitées, hausse de 28% des ventes sur mobile, 2 retards fournisseurs identifiés, priorités du trimestre suivant : automatiser le suivi client et élargir la gamme.',
  },
];

export const AI_SMART_DOC_TYPES: AiSmartDocTypeOption[] = [
  {
    id: 'cv-professionnel',
    label: 'CV professionnel',
    categoryId: 'emploi-carriere',
    categoryName: 'Emploi et Carrière',
    requiresProfessionalWarning: false,
    defaultCreditCost: 1,
    hint: 'Profil, expériences, formations, compétences et langues.',
  },
  {
    id: 'lettre-motivation',
    label: 'Lettre de motivation',
    categoryId: 'emploi-carriere',
    categoryName: 'Emploi et Carrière',
    requiresProfessionalWarning: false,
    defaultCreditCost: 1,
    hint: 'Poste visé, entreprise, atouts et parcours réel.',
  },
  {
    id: 'lettre-administrative',
    label: 'Lettre administrative',
    categoryId: 'documents-administratifs',
    categoryName: 'Documents Administratifs',
    requiresProfessionalWarning: true,
    defaultCreditCost: 1,
    hint: 'Autorité destinataire, objet officiel, faits et demande précise.',
  },
  {
    id: 'lettre-demande',
    label: 'Lettre de demande',
    categoryId: 'documents-administratifs',
    categoryName: 'Documents Administratifs',
    requiresProfessionalWarning: true,
    defaultCreditCost: 1,
    hint: 'Demande d’emploi, de stage, de financement, d’attestation ou d’autorisation.',
  },
  {
    id: 'contrat-modele',
    label: 'Contrat & modèle simple',
    categoryId: 'entrepreneuriat-business',
    categoryName: 'Entrepreneuriat & Business',
    requiresProfessionalWarning: true,
    defaultCreditCost: 1,
    hint: 'Parties concernées, objet de la prestation/accord, durée et modalités.',
  },
  {
    id: 'facture',
    label: 'Facture',
    categoryId: 'entrepreneuriat-business',
    categoryName: 'Entrepreneuriat & Business',
    requiresProfessionalWarning: true,
    defaultCreditCost: 1,
    hint: 'Émetteur, client, lignes de prestations/produits, quantités et prix.',
  },
  {
    id: 'devis',
    label: 'Devis',
    categoryId: 'entrepreneuriat-business',
    categoryName: 'Entrepreneuriat & Business',
    requiresProfessionalWarning: true,
    defaultCreditCost: 1,
    hint: 'Client, détail des prestations estimées, montants et validité.',
  },
  {
    id: 'rapport',
    label: 'Rapport',
    categoryId: 'etudes-formation',
    categoryName: 'Études & Formation',
    requiresProfessionalWarning: false,
    defaultCreditCost: 1,
    hint: 'Rapport d’activité, de stage, de mission ou d’étude.',
  },
  {
    id: 'business-plan',
    label: 'Business plan',
    categoryId: 'entrepreneuriat-business',
    categoryName: 'Entrepreneuriat & Business',
    requiresProfessionalWarning: true,
    defaultCreditCost: 1,
    hint: 'Projet, marché cible, offre, modèle économique et besoins.',
  },
  {
    id: 'proposition-commerciale',
    label: 'Proposition commerciale',
    categoryId: 'entrepreneuriat-business',
    categoryName: 'Entrepreneuriat & Business',
    requiresProfessionalWarning: false,
    defaultCreditCost: 1,
    hint: 'Client prospecté, problème traité, solution proposée, offre tarifaire.',
  },
  {
    id: 'presentation-projet',
    label: 'Présentation de projet',
    categoryId: 'entrepreneuriat-business',
    categoryName: 'Entrepreneuriat & Business',
    requiresProfessionalWarning: false,
    defaultCreditCost: 1,
    hint: 'Contexte, objectifs, bénéficiaires, plan d’action et impact attendu.',
  },
  {
    id: 'document-personnel',
    label: 'Document personnel ou professionnel',
    categoryId: 'documents-personnels',
    categoryName: 'Documents Personnels',
    requiresProfessionalWarning: false,
    defaultCreditCost: 1,
    hint: 'Discours, biographie, note de service, guide, compte-rendu ou courrier sur mesure.',
  },
];

export interface AiModuleConfig {
  provider: 'gemini';
  activeModel: AiModelId;
  thinkingLevel: AiThinkingChoice;
  defaultTone: AiAssistantTone;
  defaultLanguage: string;
  enableLegalDisclaimer: boolean;
  creditsPerPage: number;
  enableSectionImages: boolean;
  maxImagesPerDocument: number;
  rateLimitPerMinute: number;
  dailyLimitPerUser: number;
  cooldownSeconds: number;
  maxInputChars: number;
  maxFileBytes: number;
  requestTimeoutMs: number;
  enabledFeatures: {
    generation: boolean;
    promptDocument: boolean;
    draft: boolean;
    spellcheck: boolean;
    improve: boolean;
    rephrase: boolean;
    outline: boolean;
    structured_content: boolean;
    tone: boolean;
    summarize: boolean;
    translate: boolean;
  };
  featureCreditCosts: Record<AiAssistantActionId, number>;
  templateCreditCosts: Record<string, number>;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_AI_MODULE_CONFIG: AiModuleConfig = {
  provider: 'gemini',
  activeModel: 'gemini-4-hydrogen',
  thinkingLevel: 'LOW',
  defaultTone: 'formel',
  defaultLanguage: 'Français',
  enableLegalDisclaimer: true,
  creditsPerPage: 1,
  enableSectionImages: true,
  maxImagesPerDocument: 6,
  rateLimitPerMinute: 12,
  dailyLimitPerUser: 80,
  cooldownSeconds: 2,
  maxInputChars: 12000,
  maxFileBytes: 4 * 1024 * 1024,
  requestTimeoutMs: 60000,
  enabledFeatures: {
    generation: true,
    promptDocument: true,
    draft: true,
    spellcheck: true,
    improve: true,
    rephrase: true,
    outline: true,
    structured_content: true,
    tone: true,
    summarize: true,
    translate: true,
  },
  featureCreditCosts: {
    draft: 1,
    spellcheck: 1,
    improve: 1,
    rephrase: 1,
    outline: 1,
    structured_content: 1,
    tone: 1,
    summarize: 1,
    translate: 1,
  },
  templateCreditCosts: {},
};

export interface AiRequestHistoryEntry {
  id: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  mode: 'document_generation' | 'prompt_document' | 'assistant';
  actionId: string;
  actionLabel: string;
  templateId?: string;
  templateName?: string;
  categoryName?: string;
  promptSummary: string;
  responsePreview?: string;
  generatedDocId?: string;
  pageCount?: number;
  imagesCount?: number;
  creditsConsumed: number;
  status: 'success' | 'error';
  errorCode?: string;
  errorMessage?: string;
  modelUsed: string;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  estimatedCostUsd?: number | null;
  durationMs: number;
  createdAt: string;
}

export interface AdminAiStatsPayload {
  aiConfigured: boolean;
  config: AiModuleConfig;
  totalRequests: number;
  totalDocumentGenerations: number;
  totalAssistantRequests: number;
  totalSuccess: number;
  totalErrors: number;
  totalCreditsConsumed: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  estimatedTechnicalCostUsd: number | null;
  topDocTypes: Array<{ templateId: string; templateName: string; count: number }>;
  topActions: Array<{ actionId: string; actionLabel: string; count: number }>;
  topMembers: Array<{
    userId: string;
    userName?: string;
    userEmail?: string;
    requestsCount: number;
    creditsConsumed: number;
    lastRequestAt: string;
  }>;
  recentHistory: AiRequestHistoryEntry[];
}

export type DocExportFormat = 'pdf' | 'docx' | 'txt';

export interface DocFileExportRecord {
  id: string;
  generatedDocId: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  templateId: string;
  templateName: string;
  categoryName: string;
  documentName: string;
  format: DocExportFormat;
  fileName: string;
  mimeType: string;
  pageFormat?: DocPdfFormat;
  fileSize: number;
  storagePath: string;
  docCreatedAt: string;
  docUpdatedAt?: string;
  exportedAt: string;
}

// ==========================================
// SANDRINO DOCS — PARRAINAGE, FIDÉLISATION & RÉCOMPENSES (PARTIE 14)
// ==========================================

export type LoyaltyTriggerType =
  | 'tenure_months'
  | 'regular_renewals'
  | 'active_member'
  | 'regular_service_usage'
  | 'community_participation';

export type LoyaltyRewardType =
  | 'bonus_credits'
  | 'subscription_discount'
  | 'temporary_perk'
  | 'feature_access';

export interface ReferralProgramConfig {
  enabled: boolean;
  sponsorBonusCredits: number;
  refereeBonusCredits: number;
  bonusValidityDays: number | null;
  eligiblePlanIds: string[]; // [] => toutes les formules payantes (prix > 0)
  requireValidAccount: boolean;
  requirePaidSubscription: boolean;
  requireAdminConfirmedPayment: boolean;
  minPaymentAmountFcfa: number;
  maxRewardsPerSponsorPerMonth: number;
  maxRegistrationsPerDaySameIp: number;
  leaderboardPublic: boolean;
  programHeadline: string;
  programSubtitle: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface LoyaltyTierConfig {
  id: string;
  name: string;
  minPoints: number;
  accentColor: string;
  perks: string[];
  discountPercent?: number;
}

export interface LoyaltyRuleConfig {
  id: string;
  title: string;
  description: string;
  triggerType: LoyaltyTriggerType;
  thresholdValue: number;
  rewardType: LoyaltyRewardType;
  rewardCredits: number;
  discountPercent?: number;
  eligibleDiscountPlanIds?: string[];
  perkLabel?: string;
  perkDurationDays?: number | null;
  featureKey?: string;
  bonusValidityDays?: number | null;
  isActive: boolean;
}

export interface LoyaltyProgramConfig {
  enabled: boolean;
  pointsPerConfirmedReferral: number;
  pointsPerRenewal: number;
  pointsPerDocCreated: number;
  pointsPerOrderPaid: number;
  pointsPerCommunityAction: number;
  tiers: LoyaltyTierConfig[];
  rules: LoyaltyRuleConfig[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface ReferralCodeRecord {
  userId: string;
  code: string;
  userName?: string;
  userEmail?: string;
  clicksCount: number;
  uniqueVisitorTokens: string[];
  suspended: boolean;
  suspendedReason?: string;
  createdAt: string;
  updatedAt: string;
}

export type ReferralAttributionStatus =
  | 'registered'
  | 'pending_payment'
  | 'qualified_paid'
  | 'rewarded'
  | 'blocked_fraud';

export interface ReferralAttributionRecord {
  id: string;
  sponsorUserId: string;
  sponsorCode: string;
  sponsorName?: string;
  sponsorEmail?: string;
  refereeUserId: string;
  refereeName?: string;
  refereeEmail?: string;
  refereePhone?: string;
  status: ReferralAttributionStatus;
  fraudFlags: string[];
  clientIp?: string;
  fingerprint?: string;
  createdAt: string;
  qualifiedAt?: string;
  rewardedAt?: string;
  qualifyingPaymentId?: string;
  qualifyingOrderNumber?: string;
  qualifyingPlanId?: string;
  qualifyingPlanName?: string;
  sponsorCreditsGranted: number;
  refereeCreditsGranted: number;
}

export type RewardHistoryKind =
  | 'referral_sponsor'
  | 'referral_referee'
  | 'loyalty_rule'
  | 'loyalty_tier'
  | 'admin_manual_correction';

export interface RewardHistoryEntry {
  id: string;
  kind: RewardHistoryKind;
  userId: string;
  userName?: string;
  userEmail?: string;
  targetUserId?: string;
  targetUserName?: string;
  sourceReferralId?: string;
  sourceRuleId?: string;
  sourcePaymentId?: string;
  sourceOrderNumber?: string;
  idempotencyKey: string;
  rewardType: LoyaltyRewardType;
  creditsGranted: number;
  bonusGrantId?: string;
  discountPercent?: number;
  perkLabel?: string;
  perkExpiresAt?: string | null;
  status: 'granted' | 'pending' | 'revoked';
  reason: string;
  actorEmail?: string;
  createdAt: string;
}

export interface MemberLoyaltyDiscount {
  id: string;
  label: string;
  discountPercent: number;
  eligiblePlanIds: string[];
  expiresAt: string | null;
  grantedAt: string;
  usedOrderNumber?: string;
  isUsed: boolean;
}

export interface MemberLoyaltyPerk {
  id: string;
  label: string;
  rewardType: 'temporary_perk' | 'feature_access';
  featureKey?: string;
  expiresAt: string | null;
  grantedAt: string;
}

export interface MemberLoyaltyState {
  userId: string;
  points: number;
  currentTierId: string;
  currentTierName: string;
  achievedRuleIds: string[];
  communityActionsCount: number;
  lastCommunityActionAt?: string;
  activeDiscounts: MemberLoyaltyDiscount[];
  activePerks: MemberLoyaltyPerk[];
  updatedAt: string;
}

export interface MemberLoyaltyMetricsSnapshot {
  tenureMonths: number;
  confirmedRenewalsCount: number;
  docsCreatedCount: number;
  paidOrdersCount: number;
  confirmedReferralsCount: number;
  communityActionsCount: number;
  loyaltyPoints: number;
}

export interface LeaderboardSponsorEntry {
  rank: number;
  displayName: string;
  tierName: string;
  tierAccentColor: string;
  confirmedReferralsCount: number;
  totalBonusCreditsEarned: number;
}

export interface MemberReferralDashboardPayload {
  programEnabled: boolean;
  loyaltyEnabled: boolean;
  leaderboardPublic: boolean;
  config: ReferralProgramConfig;
  loyaltyConfig: LoyaltyProgramConfig;
  codeRecord: {
    code: string;
    referralPath: string;
    clicksCount: number;
    suspended: boolean;
    suspendedReason?: string;
  };
  stats: {
    invitedClicks: number;
    registeredCount: number;
    pendingPaymentCount: number;
    paidConfirmedCount: number;
    rewardsEarnedCredits: number;
    pendingRewardsEstimateCredits: number;
    fraudBlockedCount: number;
  };
  creditsBreakdown: {
    purchasedCreditsAvailable: number;
    bonusCreditsAvailable: number;
    totalCreditsAvailable: number;
    bonusGrants: BonusCreditGrant[];
  };
  referrals: Array<{
    id: string;
    refereeName: string;
    status: ReferralAttributionStatus;
    planName?: string;
    sponsorCreditsGranted: number;
    createdAt: string;
    rewardedAt?: string;
  }>;
  rewardsHistory: RewardHistoryEntry[];
  loyaltyState: MemberLoyaltyState;
  loyaltyMetrics: MemberLoyaltyMetricsSnapshot;
  nextTier: LoyaltyTierConfig | null;
  bestActiveDiscount: MemberLoyaltyDiscount | null;
  leaderboard: LeaderboardSponsorEntry[];
}

export interface PublicReferralProgramPayload {
  referralConfig: ReferralProgramConfig;
  loyaltyConfig: LoyaltyProgramConfig;
  plans: Array<{ id: string; name: string; price: number }>;
  leaderboard: LeaderboardSponsorEntry[];
  sponsorPreview?: {
    valid: boolean;
    code: string;
    sponsorDisplayName?: string;
    suspended?: boolean;
  };
}

export interface AdminReferralLoyaltyOverview {
  referralConfig: ReferralProgramConfig;
  loyaltyConfig: LoyaltyProgramConfig;
  stats: {
    totalSponsors: number;
    activeCodesCount: number;
    suspendedSponsorsCount: number;
    totalReferralsRegistered: number;
    totalReferralsPaid: number;
    totalPendingReferrals: number;
    totalBlockedFraud: number;
    totalBonusCreditsGranted: number;
    totalLoyaltyRewardsGranted: number;
  };
  sponsors: Array<{
    userId: string;
    userName: string;
    userEmail: string;
    code: string;
    clicksCount: number;
    registeredCount: number;
    paidCount: number;
    pendingCount: number;
    blockedCount: number;
    bonusCreditsEarned: number;
    loyaltyPoints: number;
    loyaltyTierName: string;
    suspended: boolean;
    suspendedReason?: string;
    referrals: ReferralAttributionRecord[];
  }>;
  rewardsHistory: RewardHistoryEntry[];
  fraudAlerts: ReferralAttributionRecord[];
  leaderboard: LeaderboardSponsorEntry[];
}

// ==========================================
// SANDRINO AFFILIATION — PARTIE 2 : INSCRIPTION & ACTIVATION DES AFFILIÉS
// ==========================================

export type AffiliateStatus =
  | 'not_registered'
  | 'pending'
  | 'active'
  | 'rejected'
  | 'suspended';

export type AffiliatePayoutMethod = 'T-Money' | 'Moov Money';

export type AdminAffiliateActionType =
  | 'approve'
  | 'reject'
  | 'suspend'
  | 'reactivate';

export interface AffiliateStatusHistoryEntry {
  id: string;
  affiliateId: string;
  userId: string;
  previousStatus: AffiliateStatus;
  newStatus: Exclude<AffiliateStatus, 'not_registered'>;
  reason?: string;
  note?: string;
  actorRole: 'member' | 'admin';
  actorId?: string;
  actorEmail?: string;
  createdAt: string;
}

export interface AffiliateDossier {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  country: string;
  city: string;
  payoutMethod: AffiliatePayoutMethod;
  mobileMoneyNumber: string;
  acceptedTerms: boolean;
  acceptedTermsAt: string;
  status: Exclude<AffiliateStatus, 'not_registered'>;
  allowResubmission: boolean;
  appliedAt: string;
  activatedAt?: string;
  rejectionReason?: string;
  suspensionReason?: string;
  adminNote?: string;
  adminComments?: AffiliateAdminCommentRecord[];
  adminId?: string;
  adminEmail?: string;
  affiliateCodeId?: string;
  referralCode?: string;
  publicDisplayName?: string;
  statusHistory: AffiliateStatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface AffiliateAdminCommentRecord {
  id: string;
  affiliateId: string;
  comment: string;
  adminId?: string;
  adminEmail: string;
  createdAt: string;
}

export interface AffiliateAnnouncementRecord {
  id: string;
  title: string;
  message: string;
  priority: 'info' | 'important';
  recipientsCount: number;
  adminEmail: string;
  createdAt: string;
}

export interface AffiliateMemberProgramSettings {
  programEnabled: boolean;
  registrationsOpen: boolean;
  acceptanceCriteriaText: string;
  programTermsText: string;
  attributionWindowDays: number;
  minWithdrawalAmountFcfa: number;
  withdrawalsEnabled: boolean;
}

export interface AffiliateApplicationPayload {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  country: string;
  city: string;
  payoutMethod: AffiliatePayoutMethod;
  mobileMoneyNumber: string;
  acceptTerms: boolean;
}

export interface AffiliateMemberResponse {
  status: AffiliateStatus;
  dossier: AffiliateDossier | null;
  programSettings?: AffiliateMemberProgramSettings;
  announcements?: AffiliateAnnouncementRecord[];
}

export interface AdminAffiliateOverview {
  counts: {
    total: number;
    pending: number;
    active: number;
    rejected: number;
    suspended: number;
  };
  dossiers: AffiliateDossier[];
}

// ==========================================
// SANDRINO DOCS — TARIFICATION PAR TRANCHE DE 10 PAGES
// ==========================================

export const MAX_DOCUMENT_PAGES = 100;

export const DOCUMENT_PAGE_PRESETS: Array<{
  pages: number;
  label: string;
  shortLabel: string;
}> = [
  { pages: 3, label: 'Essentiel (1 à 3 pages max)', shortLabel: 'Essentiel (1–3 pages)' },
  { pages: 6, label: 'Structuré (4 à 6 pages max)', shortLabel: 'Structuré (4–6 pages)' },
  { pages: 10, label: 'Complet (jusqu’à 10 pages)', shortLabel: 'Complet (10 pages)' },
  { pages: 20, label: 'Approfondi (jusqu’à 20 pages)', shortLabel: 'Approfondi (20 pages)' },
  { pages: 30, label: 'Détaillé (jusqu’à 30 pages)', shortLabel: 'Détaillé (30 pages)' },
  { pages: 50, label: 'Grand dossier (jusqu’à 50 pages)', shortLabel: 'Grand dossier (50 pages)' },
  { pages: 75, label: 'Ouvrage complet (jusqu’à 75 pages)', shortLabel: 'Ouvrage (75 pages)' },
  { pages: 100, label: 'Mémoire / Livre intégral (jusqu’à 100 pages)', shortLabel: 'Intégral (100 pages)' },
];

export function calculateCreditsForPageCount(
  pageCount: number,
  creditsPerBlock = 1
): number {
  const safeBlockCost = Math.max(0, Math.floor(Number(creditsPerBlock) || 0));
  if (safeBlockCost === 0) return 0;
  const safePages = Math.max(1, Math.ceil(Number(pageCount) || 1));
  return Math.ceil(safePages / 10) * safeBlockCost;
}

export function calculateMaxAffordablePages(
  creditsAvailable: number,
  creditsPerBlock = 1
): number {
  const safeBlockCost = Math.max(0, Math.floor(Number(creditsPerBlock) || 0));
  const safeAvail = Math.max(0, Math.floor(Number(creditsAvailable) || 0));
  if (safeBlockCost === 0) return MAX_DOCUMENT_PAGES;
  return Math.min(MAX_DOCUMENT_PAGES, Math.floor(safeAvail / safeBlockCost) * 10);
}

// ==========================================
// SANDRINO AFFILIATION — PARTIE 3 : LIENS & CODES PERSONNELS + CLICS + ATTRIBUTION
// ==========================================

export type AffiliateLinkTargetType =
  | 'general'
  | 'product'
  | 'service'
  | 'subscription';

export interface AffiliateLinkRecord {
  id: string;
  affiliateId: string;
  userId: string;
  affiliateCodeId: string;
  referralCode: string;
  targetType: AffiliateLinkTargetType;
  targetId: string;
  targetName: string;
  targetCategory?: string;
  targetPath: string;
  productAvailable: 'available' | 'unavailable';
  isActive: boolean;
  suspiciousFlag: boolean;
  suspiciousReason?: string;
  clicksCount: number;
  validClicksCount: number;
  blockedClicksCount: number;
  disabledReason?: string;
  disabledAt?: string;
  disabledBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AffiliateEligibleCatalogItem {
  targetType: Exclude<AffiliateLinkTargetType, 'general'>;
  targetId: string;
  targetName: string;
  category: string;
  price: number;
  targetPath: string;
  productAvailable: 'available' | 'unavailable';
  existingLink: AffiliateLinkRecord | null;
  eligible?: boolean;
  commissionMode?: AffiliateCommissionMode;
  commissionValue?: number;
  estimatedCommissionFcfa?: number;
  commissionLabel?: string;
}

export interface AffiliateClickRecord {
  id: string;
  linkId: string;
  affiliateId: string;
  affiliateUserId: string;
  affiliateCodeId: string;
  referralCode: string;
  targetType: AffiliateLinkTargetType;
  targetId: string;
  targetName: string;
  technicalHash: string;
  visitorToken?: string;
  userAgentSummary?: string;
  isValidAttribution: boolean;
  isSuspicious: boolean;
  suspiciousReason?: string;
  createdAt: string;
}

export type AffiliateCommissionMode = 'percentage' | 'fixed';

export type AffiliateCommissionStatus =
  | 'pending_payment'
  | 'awaiting_validation'
  | 'validated'
  | 'available'
  | 'withdrawing'
  | 'paid'
  | 'rejected'
  | 'cancelled'
  | 'cancelled_refund';

export type AffiliateOrderPaymentStatus =
  | 'pending_payment'
  | 'payment_declared'
  | 'payment_verifying'
  | 'paid'
  | 'rejected'
  | 'cancelled'
  | 'refunded';

export interface AffiliateSaleStatusHistoryEntry {
  id: string;
  previousStatus?: AffiliateOrderPaymentStatus;
  newStatus: AffiliateOrderPaymentStatus;
  actorRole: 'system' | 'member' | 'admin';
  actorEmail?: string;
  note?: string;
  createdAt: string;
}

export interface AffiliateAttributedOrderItem {
  id: string;
  title: string;
  type: Exclude<AffiliateLinkTargetType, 'general'>;
  price: number;
  quantity: number;
}

export interface AffiliateRuleSnapshotItem {
  targetType: Exclude<AffiliateLinkTargetType, 'general'>;
  targetId: string;
  targetName: string;
  quantity: number;
  unitPrice: number;
  eligibleBaseAmount: number;
  eligible: boolean;
  useCustomCommission: boolean;
  commissionMode: AffiliateCommissionMode;
  commissionValue: number;
  capturedAt: string;
  ruleUpdatedAt?: string;
}

export interface AffiliateOrderAttributionRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  buyerUserId: string;
  affiliateId: string;
  affiliateUserId: string;
  affiliateCodeId: string;
  referralCode: string;
  linkId: string;
  attributionWindowDays: number;
  initialClickAt?: string;
  visitorToken?: string;
  itemsSummary?: string;
  items?: AffiliateAttributedOrderItem[];
  ruleSnapshots?: AffiliateRuleSnapshotItem[];
  totalAmount?: number;
  refundedAmount?: number;
  paymentStatus?: AffiliateOrderPaymentStatus;
  paymentMethod?: string;
  transactionRef?: string;
  paymentConfirmedAt?: string;
  paymentUpdatedAt?: string;
  paymentUpdatedBy?: string;
  statusHistory?: AffiliateSaleStatusHistoryEntry[];
  attributedAt: string;
  createdAt: string;
}

export interface AffiliateProgramConfig {
  programEnabled?: boolean;
  registrationsOpen?: boolean;
  acceptanceCriteriaText?: string;
  programTermsText?: string;
  attributionWindowDays: number;
  defaultCommissionMode: AffiliateCommissionMode;
  productDefaultRate: number;
  serviceDefaultRate: number;
  subscriptionDefaultRate: number;
  productFixedAmountFcfa: number;
  serviceFixedAmountFcfa: number;
  subscriptionFixedAmountFcfa: number;
  autoValidateOnConfirmedPayment: boolean;
  commissionSafetyDelayDays: number;
  minWithdrawalAmountFcfa: number;
  withdrawalsEnabled?: boolean;
  enabledWithdrawalMethods?: AffiliatePayoutMethod[];
  withdrawalTermsText?: string;
  withdrawalInfoMessage?: string;
  personalGoalsEnabled?: boolean;
  publicLeaderboardEnabled?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface AffiliateOfferRule {
  key: string;
  targetType: Exclude<AffiliateLinkTargetType, 'general'>;
  targetId: string;
  eligible: boolean;
  useCustomCommission: boolean;
  commissionMode?: AffiliateCommissionMode;
  commissionValue?: number;
  promotionConditions?: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface AffiliateRuleHistoryRecord {
  id: string;
  scope: 'program_config' | 'offer_rule';
  targetKey?: string;
  targetLabel: string;
  previousSummary: string;
  newSummary: string;
  adminEmail: string;
  createdAt: string;
}

export interface AffiliateCommissionAuditEntry {
  id: string;
  action:
    | 'created'
    | 'validated'
    | 'available'
    | 'cancelled'
    | 'cancelled_refund'
    | 'partial_refund'
    | 'corrected'
    | 'withdrawing'
    | 'paid';
  previousStatus?: AffiliateCommissionStatus;
  newStatus: AffiliateCommissionStatus;
  previousAmountFcfa?: number;
  newAmountFcfa: number;
  reason?: string;
  actorRole: 'system' | 'admin';
  actorEmail?: string;
  createdAt: string;
}

export interface AffiliateLedgerAdjustmentRecord {
  id: string;
  commissionId: string;
  orderNumber: string;
  affiliateId: string;
  affiliateUserId: string;
  targetName: string;
  adjustmentAmountFcfa: number; // négatif = dette/retenue après remboursement ou correction d'une commission déjà payée
  reason: string;
  type: 'refund_clawback' | 'partial_refund_clawback' | 'admin_correction_clawback';
  adminEmail: string;
  createdAt: string;
}

export interface AffiliateWalletSummary {
  totalGeneratedFcfa: number;
  awaitingValidationFcfa: number;
  validatedFcfa: number;
  availableFcfa: number;
  reservedWithdrawingFcfa: number;
  paidFcfa: number;
  cancelledFcfa: number;
  negativeAdjustmentsFcfa: number;
  netWithdrawableFcfa: number;
}

export interface AffiliateCommissionRecord {
  id: string;
  attributionId: string;
  orderId: string;
  orderNumber: string;
  affiliateId: string;
  affiliateUserId: string;
  affiliateCodeId: string;
  referralCode: string;
  targetType: Exclude<AffiliateLinkTargetType, 'general'>;
  targetId: string;
  targetName: string;
  orderAmount: number;
  refundedOrderAmount?: number;
  quantity: number;
  commissionMode: AffiliateCommissionMode;
  commissionRateOrFixed: number;
  originalCommissionAmount?: number;
  commissionAmount: number;
  withdrawnPaidFcfa?: number;
  status: AffiliateCommissionStatus;
  paymentConfirmed: boolean;
  paymentConfirmedAt?: string;
  validatedAt?: string;
  validatedBy?: string;
  availableAt?: string;
  paidAt?: string;
  rejectionReason?: string;
  auditHistory?: AffiliateCommissionAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface MemberAffiliateSaleSummary {
  attributionId: string;
  orderNumber: string;
  referralCode: string;
  linkId?: string;
  itemsSummary: string;
  totalAmount: number;
  paymentStatus: AffiliateOrderPaymentStatus;
  commissionTotalAmount: number;
  commissionStatusSummary: AffiliateCommissionStatus | 'ineligible';
  initialClickAt?: string;
  attributedAt: string;
  paymentConfirmedAt?: string;
}

export interface MemberAffiliatePart4Payload {
  status: AffiliateStatus;
  config: AffiliateProgramConfig;
  stats: {
    totalClicks: number;
    validClicks: number;
    attributedSalesCount: number;
    paidSalesCount: number;
    pendingSalesCount: number;
    pendingPaymentSalesCount: number;
    verifyingSalesCount: number;
    rejectedSalesCount: number;
    cancelledRefundedSalesCount: number;
    conversionRate: number;
    pendingPaymentCommissionFcfa: number;
    awaitingValidationCommissionFcfa: number;
    validatedCommissionFcfa: number;
    availableCommissionFcfa: number;
    paidCommissionFcfa: number;
    rejectedCommissionFcfa: number;
  };
  walletSummary: AffiliateWalletSummary;
  sales: MemberAffiliateSaleSummary[];
  commissions: AffiliateCommissionRecord[];
  adjustments: AffiliateLedgerAdjustmentRecord[];
  topOffers: Array<{
    targetType: Exclude<AffiliateLinkTargetType, 'general'>;
    targetId: string;
    targetName: string;
    salesCount: number;
    commissionFcfa: number;
  }>;
}

export interface AdminAffiliateOfferCatalogRow {
  key: string;
  targetType: Exclude<AffiliateLinkTargetType, 'general'>;
  targetId: string;
  targetName: string;
  category: string;
  price: number;
  eligible: boolean;
  useCustomCommission: boolean;
  commissionMode: AffiliateCommissionMode;
  commissionValue: number;
  estimatedCommissionFcfa: number;
  commissionLabel: string;
  promotionConditions?: string;
  promotingAffiliates?: Array<{
    affiliateId: string;
    fullName: string;
    referralCode: string;
    linksCount: number;
    clicksCount: number;
    salesCount: number;
  }>;
  salesCount: number;
  validatedCommissionFcfa: number;
}

export interface AdminAffiliateSaleRow extends AffiliateOrderAttributionRecord {
  affiliateName: string;
  affiliateEmail: string;
  commissionsCount: number;
  commissionTotalFcfa: number;
  commissionStatuses: AffiliateCommissionStatus[];
}

export interface AdminAffiliateCommissionRow extends AffiliateCommissionRecord {
  affiliateName: string;
  affiliateEmail: string;
  orderPaymentStatus?: AffiliateOrderPaymentStatus;
}

export interface AdminAffiliatePart4Overview {
  config: AffiliateProgramConfig;
  offerCatalog: AdminAffiliateOfferCatalogRow[];
  attributedSales: AdminAffiliateSaleRow[];
  commissions: AdminAffiliateCommissionRow[];
  adjustments: AffiliateLedgerAdjustmentRecord[];
  ruleHistory: AffiliateRuleHistoryRecord[];
  walletSummary: AffiliateWalletSummary;
  stats: {
    totalOfferCount: number;
    eligibleOfferCount: number;
    totalAttributedSales: number;
    paidAttributedSales: number;
    pendingAttributedSales: number;
    rejectedAttributedSales: number;
    attributedSalesVolumeFcfa: number;
    paidSalesVolumeFcfa: number;
    pendingPaymentCommissionsFcfa: number;
    awaitingValidationCommissionsFcfa: number;
    validatedCommissionsFcfa: number;
    availableCommissionsFcfa: number;
    withdrawingCommissionsFcfa: number;
    paidCommissionsFcfa: number;
    rejectedCommissionsFcfa: number;
    negativeAdjustmentsFcfa: number;
    totalCommissionsCount: number;
    awaitingValidationCount: number;
    validatedCount: number;
    availableCount: number;
    conversionRatePercent: number;
  };
  topAffiliates: Array<{
    affiliateId: string;
    fullName: string;
    referralCode: string;
    salesCount: number;
    paidSalesCount: number;
    validatedCommissionFcfa: number;
  }>;
  topOffers: Array<{
    targetType: Exclude<AffiliateLinkTargetType, 'general'>;
    targetId: string;
    targetName: string;
    salesCount: number;
    volumeFcfa: number;
    validatedCommissionFcfa: number;
  }>;
}

export interface MemberAffiliateLinksPayload {
  status: AffiliateStatus;
  dossier: AffiliateDossier | null;
  affiliateCodeId?: string;
  referralCode?: string;
  attributionWindowDays: number;
  generalLink: AffiliateLinkRecord | null;
  productLinks: AffiliateLinkRecord[];
  eligibleCatalog: AffiliateEligibleCatalogItem[];
}

export interface AdminAffiliateLinksOverview {
  config: AffiliateProgramConfig;
  stats: {
    totalActiveAffiliatesWithCodes: number;
    totalLinks: number;
    activeLinks: number;
    disabledLinks: number;
    suspiciousLinks: number;
    totalClicks: number;
    validClicks: number;
    suspiciousClicks: number;
    preparedAttributions: number;
  };
  affiliates: Array<{
    affiliateId: string;
    userId: string;
    fullName: string;
    email: string;
    status: AffiliateDossier['status'];
    affiliateCodeId?: string;
    referralCode?: string;
    linksCount: number;
    clicksCount: number;
    activatedAt?: string;
  }>;
  links: AffiliateLinkRecord[];
  recentClicks: AffiliateClickRecord[];
  recentAttributions: AffiliateOrderAttributionRecord[];
}

// ==========================================
// SANDRINO AFFILIATION — PARTIE 7 : TABLEAU DE BORD & STATISTIQUES
// ==========================================

export type AffiliateStatsPeriodPreset =
  | 'today'
  | '7d'
  | '30d'
  | 'this_month'
  | 'last_month'
  | 'custom'
  | 'all';

export type AffiliateStatsGranularity = 'day' | 'week' | 'month';

export type AffiliateLeaderboardSortBy =
  | 'confirmed_sales_count'
  | 'confirmed_sales_amount'
  | 'commissions_generated';

export type AffiliateGoalMetric = 'clicks' | 'confirmed_sales' | 'commissions_fcfa';

export interface AffiliateTimeSeriesPoint {
  bucketKey: string;
  label: string;
  rangeStartIso: string;
  rangeEndIso: string;
  clicks: number;
  validClicks: number;
  attributedOrders: number;
  confirmedSales: number;
  confirmedSalesVolumeFcfa: number;
  commissionsGeneratedFcfa: number;
}

export interface AffiliateOfferPerformanceRow {
  targetType: Exclude<AffiliateLinkTargetType, 'general'> | 'general';
  targetId: string;
  targetName: string;
  clicksCount: number;
  validClicksCount: number;
  attributedOrdersCount: number;
  confirmedSalesCount: number;
  confirmedSalesVolumeFcfa: number;
  commissionsGeneratedFcfa: number;
}

export type AffiliateActivityEventType =
  | 'click'
  | 'order_attributed'
  | 'sale_confirmed'
  | 'commission_created'
  | 'commission_validated'
  | 'commission_available'
  | 'commission_paid'
  | 'commission_cancelled'
  | 'commission_refunded'
  | 'commission_corrected'
  | 'adjustment';

export interface AffiliateActivityHistoryItem {
  id: string;
  type: AffiliateActivityEventType;
  typeLabel: string;
  occurredAt: string;
  title: string;
  detail: string;
  amountFcfa?: number;
  statusLabel: string;
  statusTone: 'neutral' | 'amber' | 'blue' | 'emerald' | 'red' | 'purple';
  referenceCode?: string;
}

export interface AffiliatePersonalGoalRecord {
  id: string;
  affiliateId: string;
  affiliateUserId: string;
  title: string;
  metric: AffiliateGoalMetric;
  targetValue: number;
  periodLabel?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AffiliatePersonalGoalProgress extends AffiliatePersonalGoalRecord {
  currentValue: number;
  progressPercent: number;
  achieved: boolean;
  isMotivationalOnly: true;
}

export interface AffiliateLeaderboardEntry {
  rank: number;
  displayName: string;
  referralCode: string;
  confirmedSalesCount: number;
  confirmedSalesVolumeFcfa: number;
  commissionsGeneratedFcfa: number;
  isSelf?: boolean;
  affiliateId?: string;
  status?: AffiliateDossier['status'];
}

export interface AffiliatePart7KpiSummary {
  totalClicks: number;
  validClicks: number;
  uniqueVisitorsCount: number;
  visitorsDataAvailable: boolean;
  attributedOrdersCount: number;
  confirmedSalesCount: number;
  pendingPaymentOrdersCount: number;
  cancelledOrdersCount: number;
  conversionRatePercent: number;
  confirmedSalesVolumeFcfa: number;
  totalCommissionsGeneratedFcfa: number;
  awaitingValidationFcfa: number;
  validatedFcfa: number;
  availableFcfa: number;
  netWithdrawableFcfa: number;
  paidFcfa: number;
  cancelledCommissionsFcfa: number;
  negativeAdjustmentsFcfa: number;
}

export interface MemberAffiliatePart7DashboardPayload {
  status: 'active';
  period: AffiliateStatsPeriodPreset;
  granularity: AffiliateStatsGranularity;
  rangeStartIso?: string;
  rangeEndIso?: string;
  referralCode: string;
  affiliateCodeId: string;
  publicDisplayName?: string;
  attributionWindowDays: number;
  kpis: AffiliatePart7KpiSummary;
  hasAnyActivityInRange: boolean;
  timeSeries: AffiliateTimeSeriesPoint[];
  bestOffers: AffiliateOfferPerformanceRow[];
  activityHistory: AffiliateActivityHistoryItem[];
  goalsEnabled: boolean;
  goals: AffiliatePersonalGoalProgress[];
  leaderboardEnabled: boolean;
  leaderboardSortBy: AffiliateLeaderboardSortBy;
  leaderboard: AffiliateLeaderboardEntry[];
}

export interface AdminAffiliatePart7IndividualRow {
  affiliateId: string;
  userId: string;
  fullName: string;
  email: string;
  status: AffiliateDossier['status'];
  affiliateCodeId: string;
  referralCode: string;
  publicDisplayName?: string;
  totalClicks: number;
  validClicks: number;
  uniqueVisitorsCount: number;
  attributedOrdersCount: number;
  confirmedSalesCount: number;
  pendingPaymentOrdersCount: number;
  cancelledOrdersCount: number;
  conversionRatePercent: number;
  confirmedSalesVolumeFcfa: number;
  totalCommissionsGeneratedFcfa: number;
  awaitingValidationFcfa: number;
  validatedFcfa: number;
  availableFcfa: number;
  netWithdrawableFcfa: number;
  paidFcfa: number;
  bestOffers: AffiliateOfferPerformanceRow[];
}

export interface AdminAffiliatePart7OverviewPayload {
  period: AffiliateStatsPeriodPreset;
  granularity: AffiliateStatsGranularity;
  rangeStartIso?: string;
  rangeEndIso?: string;
  leaderboardSortBy: AffiliateLeaderboardSortBy;
  config: AffiliateProgramConfig;
  counts: {
    totalAffiliates: number;
    activeAffiliates: number;
    suspendedAffiliates: number;
    pendingAffiliates: number;
    rejectedAffiliates: number;
  };
  kpis: AffiliatePart7KpiSummary;
  hasAnyActivityInRange: boolean;
  timeSeries: AffiliateTimeSeriesPoint[];
  bestOffers: AffiliateOfferPerformanceRow[];
  leaderboard: AffiliateLeaderboardEntry[];
  affiliatesPerformance: AdminAffiliatePart7IndividualRow[];
  selectedAffiliateDetail: AdminAffiliatePart7IndividualRow | null;
}

// ==========================================
// SANDRINO AFFILIATION — PARTIE 8 : RETRAITS & PAIEMENTS DES AFFILIÉS
// ==========================================

export type AffiliateWithdrawalStatus =
  | 'pending'
  | 'processing'
  | 'approved'
  | 'paid'
  | 'rejected'
  | 'cancelled';

export interface AffiliateWithdrawalEventEntry {
  id: string;
  withdrawalId: string;
  requestNumber: string;
  previousStatus?: AffiliateWithdrawalStatus;
  newStatus: AffiliateWithdrawalStatus;
  action:
    | 'requested'
    | 'processing'
    | 'approved'
    | 'paid_confirmed'
    | 'rejected'
    | 'cancelled';
  actorRole: 'member' | 'admin' | 'system';
  actorId?: string;
  actorEmail?: string;
  reason?: string;
  note?: string;
  amountFcfa?: number;
  transactionRef?: string;
  createdAt: string;
}

export interface AffiliateWithdrawalRequestRecord {
  id: string;
  requestNumber: string;
  affiliateId: string;
  affiliateUserId: string;
  affiliateCodeId: string;
  referralCode: string;
  affiliateName: string;
  affiliateEmail: string;
  amountRequestedFcfa: number;
  payoutMethod: AffiliatePayoutMethod;
  mobileMoneyNumber: string;
  accountHolderName: string;
  comment?: string;
  status: AffiliateWithdrawalStatus;
  reservedAmountFcfa: number;
  requestedAt: string;
  processingAt?: string;
  processingBy?: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectionReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancellationReason?: string;
  paidAt?: string;
  paidConfirmedAt?: string;
  paidConfirmedBy?: string;
  amountPaidFcfa?: number;
  payoutMethodUsed?: AffiliatePayoutMethod;
  beneficiaryNumberUsed?: string;
  transactionRef?: string;
  adminComment?: string;
  hasPaymentProof: boolean;
  paymentProofFileName?: string;
  paymentProofMimeType?: string;
  receiptNumber?: string;
  events: AffiliateWithdrawalEventEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface AffiliateWithdrawalReceiptPayload {
  receiptNumber: string;
  requestNumber: string;
  withdrawalId: string;
  affiliateId: string;
  affiliateCodeId: string;
  referralCode: string;
  affiliateName: string;
  affiliateEmail: string;
  accountHolderName: string;
  amountRequestedFcfa: number;
  amountPaidFcfa: number;
  payoutMethodUsed: AffiliatePayoutMethod;
  beneficiaryNumberUsed: string;
  transactionRef?: string;
  adminComment?: string;
  paidAt: string;
  paidConfirmedAt: string;
  paidConfirmedBy: string;
  requestedAt: string;
  hasPaymentProof: boolean;
}

export interface MemberAffiliateWithdrawalsPayload {
  status: AffiliateStatus;
  dossier: AffiliateDossier | null;
  config: {
    minWithdrawalAmountFcfa: number;
    withdrawalsEnabled: boolean;
    enabledWithdrawalMethods: AffiliatePayoutMethod[];
    withdrawalTermsText: string;
    withdrawalInfoMessage: string;
  };
  walletSummary: AffiliateWalletSummary;
  eligibility: {
    canRequestWithdrawal: boolean;
    reasons: string[];
    maxWithdrawableFcfa: number;
  };
  prefill: {
    payoutMethod: AffiliatePayoutMethod;
    mobileMoneyNumber: string;
    accountHolderName: string;
  };
  withdrawals: AffiliateWithdrawalRequestRecord[];
}

export interface AdminAffiliateWithdrawalRow extends AffiliateWithdrawalRequestRecord {
  affiliateStatus: AffiliateDossier['status'];
  affiliatePhone: string;
  affiliateCity: string;
  affiliateCountry: string;
  dossierPayoutMethod: AffiliatePayoutMethod;
  dossierMobileMoneyNumber: string;
  affiliateWalletSummary: AffiliateWalletSummary;
}

export interface AdminAffiliateWithdrawalsOverviewPayload {
  config: AffiliateProgramConfig;
  counts: {
    total: number;
    pending: number;
    processing: number;
    approved: number;
    paid: number;
    rejected: number;
    cancelled: number;
  };
  totals: {
    pendingAndProcessingFcfa: number;
    approvedUnpaidFcfa: number;
    reservedTotalFcfa: number;
    totalPaidFcfa: number;
  };
  withdrawals: AdminAffiliateWithdrawalRow[];
  auditLog: AffiliateWithdrawalEventEntry[];
}

// ==========================================
// SANDRINO AFFILIATION — PARTIE 9 : ADMINISTRATION COMPLÈTE, RAPPORTS & JOURNAL D'ACTIVITÉS
// ==========================================

export type AffiliateAdminAuditCategory =
  | 'affiliate'
  | 'offer'
  | 'link'
  | 'sale'
  | 'commission'
  | 'withdrawal'
  | 'config'
  | 'announcement';

export interface AffiliateAdminAuditEntry {
  id: string;
  category: AffiliateAdminAuditCategory;
  actionType: string;
  actionLabel: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  previousValue?: string;
  newValue?: string;
  reason?: string;
  adminId?: string;
  adminEmail: string;
  createdAt: string;
}

export type AdminAffiliateReportType =
  | 'summary'
  | 'affiliates'
  | 'registrations'
  | 'clicks'
  | 'sales'
  | 'commissions'
  | 'withdrawals'
  | 'payouts';

export interface AdminAffiliateReportsPayload {
  generatedAt: string;
  filters: {
    period: AffiliateStatsPeriodPreset;
    startDate?: string;
    endDate?: string;
    status: string;
    affiliateId: string;
  };
  totals: {
    affiliatesCount: number;
    activeAffiliatesCount: number;
    registrationsCount: number;
    pendingRegistrationsCount: number;
    totalClicks: number;
    validClicks: number;
    suspiciousClicks: number;
    attributedOrdersCount: number;
    paidOrdersCount: number;
    attributedRevenueFcfa: number;
    commissionsCount: number;
    commissionsTotalFcfa: number;
    validatedCommissionsFcfa: number;
    availableCommissionsFcfa: number;
    withdrawalsCount: number;
    withdrawalsRequestedFcfa: number;
    payoutsCount: number;
    payoutsPaidFcfa: number;
  };
  affiliates: Array<{
    affiliateId: string;
    fullName: string;
    email: string;
    affiliateCodeId: string;
    referralCode: string;
    status: string;
    appliedAt: string;
    activatedAt?: string;
    clicksCount: number;
    paidSalesCount: number;
    revenueFcfa: number;
    commissionsFcfa: number;
    paidWithdrawalsFcfa: number;
  }>;
  clicks: Array<{
    id: string;
    referralCode: string;
    affiliateName: string;
    targetName: string;
    status: 'valid' | 'suspicious' | 'deduplicated';
    reason?: string;
    createdAt: string;
  }>;
  sales: Array<{
    orderNumber: string;
    affiliateName: string;
    referralCode: string;
    itemsSummary: string;
    totalAmountFcfa: number;
    paymentStatus: string;
    commissionFcfa: number;
    attributedAt: string;
  }>;
  commissions: Array<{
    id: string;
    orderNumber: string;
    affiliateName: string;
    referralCode: string;
    targetName: string;
    amountFcfa: number;
    status: string;
    createdAt: string;
  }>;
  withdrawals: Array<{
    requestNumber: string;
    receiptNumber?: string;
    affiliateName: string;
    referralCode: string;
    payoutMethod: string;
    amountRequestedFcfa: number;
    amountPaidFcfa?: number;
    status: string;
    transactionRef?: string;
    requestedAt: string;
    paidAt?: string;
  }>;
}

export function sanitizeExternalPaymentUrl(raw?: unknown): string | undefined {
  const clean = String(raw || '').trim();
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
