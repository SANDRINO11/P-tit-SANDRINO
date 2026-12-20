import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import { resolveDataFilePath } from './runtimePaths.js';
import type {
  BlogArticle,
  ProductBundle,
  PromoCodeItem,
  ReviewItem,
} from '../src/types/sandrino.js';

const REVIEWS_FILE = resolveDataFilePath('.sandrino-reviews.json');
const PROMOS_FILE = resolveDataFilePath('.sandrino-promo-codes.json');
const BUNDLES_FILE = resolveDataFilePath('.sandrino-bundles.json');
const BLOG_FILE = resolveDataFilePath('.sandrino-blog.json');

function readJson<T>(filePath: string, fallback: () => T): T {
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (parsed !== null && parsed !== undefined) {
        return parsed as T;
      }
    }
  } catch {
    // ignore corrupted read
  }
  const init = fallback();
  writeJson(filePath, init);
  return init;
}

function writeJson<T>(filePath: string, data: T): void {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch {
    // non-fatal
  }
}

function seedBlogArticles(): BlogArticle[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'blog-1',
      slug: 'lancer-son-business-en-ligne-en-afrique-de-louest',
      title: 'Comment lancer un business rentable en ligne depuis le Togo',
      excerpt:
        'Découvrez les étapes concrètes pour transformer une compétence ou une idée en revenus réguliers grâce aux produits numériques et au Mobile Money.',
      content: `Lancer une activité rentable sur Internet depuis Lomé ou n'importe quelle ville d'Afrique de l'Ouest n'exige plus un gros capital. Ce qui fait vraiment la différence, c'est la clarté de votre offre et la simplicité du paiement pour vos clients.

1. Choisissez un problème concret que les gens cherchent à résoudre
Les offres qui se vendent le mieux répondent à un besoin précis : créer un CV qui obtient des entretiens, rédiger un plan d'affaires convaincant, trouver des clients sur WhatsApp, ou maîtriser un outil numérique utile.

2. Créez une ressource simple mais immédiatement actionnable
Un guide PDF clair, une série de courtes vidéos pratiques ou un pack de modèles prêts à l'emploi a souvent plus de valeur qu'un long cours théorique.

3. Facilitez l'encaissement local et international
Proposer T-Money (Mixx by Yas) et Moov Money (Flooz) pour vos clients locaux, et un lien de paiement en ligne pour la diaspora, élimine les blocages au moment de l'achat.

4. Montrez des preuves avant la vente
Un aperçu des premières pages, un extrait vidéo ou audio et les avis de clients ayant déjà commandé multiplient vos conversions.

Passez à l'action dès aujourd'hui en explorant nos ressources prêtes à l'emploi ou en générant votre premier plan structuré avec SANDRINO DOCS.`,
      category: 'Entrepreneuriat',
      coverImage: 'hero_entrepreneurship_learning',
      authorName: 'Pétit SANDRINO',
      readTimeMinutes: 4,
      ctaLabel: 'Découvrir la Boutique',
      ctaHref: '/shop',
      isPublished: true,
      publishedAt: now,
      updatedAt: now,
    },
    {
      id: 'blog-2',
      slug: 'rediger-un-business-plan-solide-et-convaincant',
      title: 'Les 7 sections indispensables d’un business plan qui convainc',
      excerpt:
        'Évitez les documents vagues : structurez votre projet avec des objectifs clairs, une étude de marché réaliste et un plan financier crédible.',
      content: `Un bon business plan n'est pas un long roman. C'est un outil de décision concret qui prouve à un partenaire, un bailleur ou une banque que vous maîtrisez votre projet.

Les 7 blocs essentiels :
- Résumé exécutif : l'idée, le problème résolu, la cible et le besoin de financement en une page.
- Présentation du porteur de projet : pourquoi vous êtes la bonne personne pour exécuter ce plan.
- Étude de marché locale : vos vrais clients, vos concurrents directs et votre avantage clair.
- Offre & modèle économique : comment vous générez du chiffre d'affaires (produits, services, abonnements).
- Stratégie commerciale : WhatsApp, Facebook, TikTok, bouche-à-oreille, affiliation.
- Plan opérationnel : les 90 premiers jours d'action semaine par semaine.
- Prévisions financières : budget de démarrage, charges mensuelles, seuil de rentabilité.

Avec SANDRINO DOCS, vous renseignez vos vraies informations et obtenez un document structuré et détaillé prêt à exporter en PDF ou Word.`,
      category: 'SANDRINO DOCS',
      coverImage: 'sandrino_docs_illustration',
      authorName: 'Pétit SANDRINO',
      readTimeMinutes: 5,
      ctaLabel: 'Créer mon document avec l’IA',
      ctaHref: '/docs',
      isPublished: true,
      publishedAt: now,
      updatedAt: now,
    },
    {
      id: 'blog-3',
      slug: 'augmenter-ses-ventes-grace-a-whatsapp-et-au-parrainage',
      title: 'Comment multiplier vos ventes grâce à WhatsApp et au bouche-à-oreille',
      excerpt:
        'Des méthodes simples pour transformer chaque client satisfait en ambassadeur actif et relancer efficacement vos commandes en attente.',
      content: `La majorité des ventes digitales en Afrique francophone passent par la confiance et la discussion directe sur WhatsApp.

Voici 4 habitudes efficaces :
- Soignez votre statut WhatsApp : publiez des conseils utiles avant de présenter une offre.
- Offrez un petit avantage à la première action : un crédit bonus ou un code promo limité déclenche la décision d'achat.
- Relancez avec bienveillance : un court message personnalisé rappelle à un client intéressé qu'il peut finaliser sa commande sans perdre son panier.
- Récompensez le parrainage : vos premiers clients satisfaits sont votre meilleur canal d'acquisition.

Découvrez notre programme SANDRINO AFFILIATION et Parrainage & Fidélité pour générer des récompenses automatiquement.`,
      category: 'Marketing & Croissance',
      coverImage: 'product_entrepreneurship_guide',
      authorName: 'Pétit SANDRINO',
      readTimeMinutes: 4,
      ctaLabel: 'Voir le programme Affiliation',
      ctaHref: '/affiliation',
      isPublished: true,
      publishedAt: now,
      updatedAt: now,
    },
  ];
}

let reviewsStore: ReviewItem[] = readJson<ReviewItem[]>(REVIEWS_FILE, () => []);
let promosStore: PromoCodeItem[] = readJson<PromoCodeItem[]>(PROMOS_FILE, () => []);
let bundlesStore: ProductBundle[] = readJson<ProductBundle[]>(BUNDLES_FILE, () => []);
let blogStore: BlogArticle[] = readJson<BlogArticle[]>(BLOG_FILE, seedBlogArticles);

// ── REVIEWS ──────────────────────────────────────────────────────────────────
export function listReviews(filters?: {
  targetType?: 'product' | 'service';
  targetId?: string;
  includeHidden?: boolean;
}): ReviewItem[] {
  return reviewsStore
    .filter((r) => {
      if (!filters?.includeHidden && r.status !== 'approved') return false;
      if (filters?.targetType && r.targetType !== filters.targetType) return false;
      if (filters?.targetId && r.targetId !== filters.targetId) return false;
      return true;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function addReview(input: {
  targetType: 'product' | 'service';
  targetId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
}): ReviewItem {
  const safeRating = Math.max(1, Math.min(5, Math.round(Number(input.rating) || 5)));
  const existingIdx = reviewsStore.findIndex(
    (r) =>
      r.targetType === input.targetType &&
      r.targetId === input.targetId &&
      r.userId === input.userId
  );
  const now = new Date().toISOString();
  const entry: ReviewItem = {
    id: existingIdx >= 0 ? reviewsStore[existingIdx].id : `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    targetType: input.targetType,
    targetId: String(input.targetId).trim(),
    userId: String(input.userId).trim(),
    userName: String(input.userName || 'Client vérifié').trim().slice(0, 120),
    rating: safeRating,
    comment: String(input.comment || '').trim().slice(0, 5000),
    verifiedPurchase: Boolean(input.verifiedPurchase),
    status: 'approved',
    createdAt: now,
  };
  if (existingIdx >= 0) {
    reviewsStore[existingIdx] = entry;
  } else {
    reviewsStore = [entry, ...reviewsStore].slice(0, 2000);
  }
  writeJson(REVIEWS_FILE, reviewsStore);
  return entry;
}

export function setReviewStatus(id: string, status: 'approved' | 'hidden'): ReviewItem | null {
  const idx = reviewsStore.findIndex((r) => r.id === id);
  if (idx < 0) return null;
  reviewsStore[idx] = { ...reviewsStore[idx], status };
  writeJson(REVIEWS_FILE, reviewsStore);
  return reviewsStore[idx];
}

export function deleteReview(id: string): boolean {
  const before = reviewsStore.length;
  reviewsStore = reviewsStore.filter((r) => r.id !== id);
  if (reviewsStore.length !== before) {
    writeJson(REVIEWS_FILE, reviewsStore);
    return true;
  }
  return false;
}

// ── PROMO CODES ──────────────────────────────────────────────────────────────
export function listPromoCodes(includeInactive = false): PromoCodeItem[] {
  const now = Date.now();
  return promosStore
    .filter((p) => {
      if (includeInactive) return true;
      if (!p.isActive) return false;
      if (p.expiresAt && Date.parse(p.expiresAt) < now) return false;
      if (p.maxUses && p.usedCount >= p.maxUses) return false;
      return true;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function upsertPromoCode(input: Partial<PromoCodeItem>): PromoCodeItem {
  const code = String(input.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
  if (!code) throw new Error('Le code promo est requis.');
  const discountType: 'percent' | 'fixed' = input.discountType === 'fixed' ? 'fixed' : 'percent';
  const rawVal = Math.max(0, Number(input.discountValue) || 0);
  const discountValue = discountType === 'percent' ? Math.min(90, Math.round(rawVal)) : Math.round(rawVal);
  if (discountValue <= 0) throw new Error('La réduction doit être supérieure à 0.');

  const existingIdx = promosStore.findIndex((p) => p.id === input.id || p.code === code);
  const now = new Date().toISOString();
  const entry: PromoCodeItem = {
    id: existingIdx >= 0 ? promosStore[existingIdx].id : `promo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    code,
    label: String(input.label || `Code ${code}`).trim().slice(0, 120),
    discountType,
    discountValue,
    minAmount: Number(input.minAmount) > 0 ? Math.round(Number(input.minAmount)) : undefined,
    maxUses: Number(input.maxUses) > 0 ? Math.round(Number(input.maxUses)) : undefined,
    usedCount: existingIdx >= 0 ? promosStore[existingIdx].usedCount : 0,
    expiresAt: input.expiresAt ? String(input.expiresAt).trim() : undefined,
    isFlashSale: Boolean(input.isFlashSale),
    isActive: input.isActive !== false,
    createdAt: existingIdx >= 0 ? promosStore[existingIdx].createdAt : now,
  };
  if (existingIdx >= 0) {
    promosStore[existingIdx] = entry;
  } else {
    promosStore = [entry, ...promosStore];
  }
  writeJson(PROMOS_FILE, promosStore);
  return entry;
}

export function deletePromoCode(id: string): boolean {
  const before = promosStore.length;
  promosStore = promosStore.filter((p) => p.id !== id);
  if (promosStore.length !== before) {
    writeJson(PROMOS_FILE, promosStore);
    return true;
  }
  return false;
}

export function validatePromoCode(rawCode: string, amount: number): {
  valid: boolean;
  error?: string;
  promo?: PromoCodeItem;
  discountAmount?: number;
  finalTotal?: number;
} {
  const cleanCode = String(rawCode || '').trim().toUpperCase();
  if (!cleanCode) return { valid: false, error: 'Veuillez saisir un code promo.' };
  const promo = promosStore.find((p) => p.code === cleanCode);
  if (!promo || !promo.isActive) {
    return { valid: false, error: 'Code promo invalide ou inactif.' };
  }
  if (promo.expiresAt && Date.parse(promo.expiresAt) < Date.now()) {
    return { valid: false, error: 'Ce code promo a expiré.' };
  }
  if (promo.maxUses && promo.usedCount >= promo.maxUses) {
    return { valid: false, error: 'Ce code promo a atteint sa limite d’utilisations.' };
  }
  const baseAmount = Math.max(0, Number(amount) || 0);
  if (promo.minAmount && baseAmount < promo.minAmount) {
    return {
      valid: false,
      error: `Montant minimum requis : ${promo.minAmount.toLocaleString('fr-FR')} FCFA.`,
    };
  }
  const discountAmount =
    promo.discountType === 'percent'
      ? Math.round((baseAmount * promo.discountValue) / 100)
      : Math.min(baseAmount, promo.discountValue);
  return {
    valid: true,
    promo,
    discountAmount,
    finalTotal: Math.max(0, baseAmount - discountAmount),
  };
}

export function incrementPromoUsage(rawCode: string): void {
  const cleanCode = String(rawCode || '').trim().toUpperCase();
  const idx = promosStore.findIndex((p) => p.code === cleanCode);
  if (idx >= 0) {
    promosStore[idx] = { ...promosStore[idx], usedCount: promosStore[idx].usedCount + 1 };
    writeJson(PROMOS_FILE, promosStore);
  }
}

// ── BUNDLES / PACKS ──────────────────────────────────────────────────────────
export function listBundles(includeInactive = false): ProductBundle[] {
  return bundlesStore
    .filter((b) => includeInactive || b.isActive)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function upsertBundle(input: Partial<ProductBundle>): ProductBundle {
  const title = String(input.title || '').trim().slice(0, 500);
  if (!title) throw new Error('Le titre du pack est requis.');
  const items = Array.isArray(input.items) ? input.items.filter((i) => i?.id && i?.title) : [];
  if (items.length < 2) throw new Error('Ajoutez au moins 2 produits ou services dans un pack.');
  const originalPrice =
    Number(input.originalPrice) > 0
      ? Math.round(Number(input.originalPrice))
      : items.reduce((s, i) => s + Math.max(0, Number(i.price) || 0), 0);
  const price = Math.max(0, Math.round(Number(input.price) || 0));
  const now = new Date().toISOString();
  const existingIdx = bundlesStore.findIndex((b) => b.id === input.id);
  const entry: ProductBundle = {
    id: existingIdx >= 0 ? bundlesStore[existingIdx].id : `pack-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    description: String(input.description || '').trim().slice(0, 20000),
    image: String(input.image || 'shop_banner').trim(),
    price,
    originalPrice,
    items: items.map((i) => ({
      type: i.type === 'service' ? 'service' : 'product',
      id: String(i.id),
      title: String(i.title),
      price: Math.max(0, Number(i.price) || 0),
    })),
    isActive: input.isActive !== false,
    createdAt: existingIdx >= 0 ? bundlesStore[existingIdx].createdAt : now,
  };
  if (existingIdx >= 0) {
    bundlesStore[existingIdx] = entry;
  } else {
    bundlesStore = [entry, ...bundlesStore];
  }
  writeJson(BUNDLES_FILE, bundlesStore);
  return entry;
}

export function deleteBundle(id: string): boolean {
  const before = bundlesStore.length;
  bundlesStore = bundlesStore.filter((b) => b.id !== id);
  if (bundlesStore.length !== before) {
    writeJson(BUNDLES_FILE, bundlesStore);
    return true;
  }
  return false;
}

// ── BLOG ARTICLES ────────────────────────────────────────────────────────────
function slugify(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || `article-${Date.now()}`;
}

export function listBlogArticles(includeDrafts = false): BlogArticle[] {
  return blogStore
    .filter((a) => includeDrafts || a.isPublished)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function upsertBlogArticle(input: Partial<BlogArticle>): BlogArticle {
  const title = String(input.title || '').trim().slice(0, 500);
  if (!title) throw new Error("Le titre de l'article est requis.");
  const content = String(input.content || '').trim();
  if (!content) throw new Error("Le contenu de l'article est requis.");
  const now = new Date().toISOString();
  const existingIdx = blogStore.findIndex((a) => a.id === input.id);
  const slug = input.slug ? slugify(input.slug) : slugify(title);
  const words = content.split(/\s+/).filter(Boolean).length;
  const entry: BlogArticle = {
    id: existingIdx >= 0 ? blogStore[existingIdx].id : `blog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    slug,
    title,
    excerpt: String(input.excerpt || content.slice(0, 260)).trim().slice(0, 2000),
    content,
    category: String(input.category || 'Conseils').trim().slice(0, 120),
    coverImage: input.coverImage ? String(input.coverImage).trim() : undefined,
    authorName: String(input.authorName || 'Pétit SANDRINO').trim().slice(0, 120),
    readTimeMinutes: Math.max(1, Math.round(words / 200)),
    ctaLabel: input.ctaLabel ? String(input.ctaLabel).trim().slice(0, 120) : undefined,
    ctaHref: input.ctaHref ? String(input.ctaHref).trim().slice(0, 500) : undefined,
    isPublished: input.isPublished !== false,
    publishedAt: existingIdx >= 0 ? blogStore[existingIdx].publishedAt : now,
    updatedAt: now,
  };
  if (existingIdx >= 0) {
    blogStore[existingIdx] = entry;
  } else {
    blogStore = [entry, ...blogStore];
  }
  writeJson(BLOG_FILE, blogStore);
  return entry;
}

export function deleteBlogArticle(id: string): boolean {
  const before = blogStore.length;
  blogStore = blogStore.filter((a) => a.id !== id);
  if (blogStore.length !== before) {
    writeJson(BLOG_FILE, blogStore);
    return true;
  }
  return false;
}

// ── PDF CERTIFICATE / ATTESTATION ────────────────────────────────────────────
export function generateCertificatePdfBuffer(params: {
  memberName: string;
  title: string;
  categoryLabel: string;
  orderNumber: string;
  completedDate: string;
  verificationCode: string;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 40,
      info: {
        Title: `Attestation SANDRINO - ${params.title}`,
        Author: 'SANDRINO',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const w = doc.page.width;
    const h = doc.page.height;

    // Subtle background & double border
    doc.rect(0, 0, w, h).fill('#FFFFFF');
    doc.lineWidth(6).strokeColor('#0F172A').rect(24, 24, w - 48, h - 48).stroke();
    doc.lineWidth(1.5).strokeColor('#10B981').rect(36, 36, w - 72, h - 72).stroke();

    // Header brand ribbon
    doc.fillColor('#10B981').font('Helvetica-Bold').fontSize(12);
    doc.text('SANDRINO · PLATEFORME NUMÉRIQUE & ACCOMPAGNEMENT', 0, 82, {
      align: 'center',
      width: w,
    });

    // Title
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(36);
    doc.text('ATTESTATION DE SUIVI', 0, 118, { align: 'center', width: w });

    doc.moveTo(w / 2 - 90, 168).lineTo(w / 2 + 90, 168).lineWidth(2).strokeColor('#10B981').stroke();

    // Subtitle
    doc.fillColor('#475569').font('Helvetica').fontSize(14);
    doc.text('La présente attestation est officiellement décernée à', 0, 198, {
      align: 'center',
      width: w,
    });

    // Member Name
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(30);
    doc.text(params.memberName || 'Membre SANDRINO', 60, 232, {
      align: 'center',
      width: w - 120,
    });

    // Body
    doc.fillColor('#475569').font('Helvetica').fontSize(14);
    doc.text(`pour avoir complété et acquis :`, 0, 286, { align: 'center', width: w });

    doc.fillColor('#047857').font('Helvetica-Bold').fontSize(22);
    doc.text(params.title, 70, 316, { align: 'center', width: w - 140 });

    doc.fillColor('#64748B').font('Helvetica').fontSize(12);
    doc.text(`${params.categoryLabel}  ·  Commande ${params.orderNumber}`, 0, 362, {
      align: 'center',
      width: w,
    });

    // Footer signatures
    const footerY = 445;
    doc.moveTo(110, footerY).lineTo(290, footerY).lineWidth(1).strokeColor('#CBD5E1').stroke();
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(12);
    doc.text(params.completedDate, 110, footerY - 22, { width: 180, align: 'center' });
    doc.fillColor('#64748B').font('Helvetica').fontSize(10);
    doc.text('Date de délivrance', 110, footerY + 8, { width: 180, align: 'center' });

    doc.moveTo(w - 290, footerY).lineTo(w - 110, footerY).lineWidth(1).strokeColor('#CBD5E1').stroke();
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(13);
    doc.text('Pétit SANDRINO', w - 290, footerY - 24, { width: 180, align: 'center' });
    doc.fillColor('#64748B').font('Helvetica').fontSize(10);
    doc.text('Fondateur & Formateur', w - 290, footerY + 8, { width: 180, align: 'center' });

    // Verification code
    doc.fillColor('#94A3B8').font('Courier').fontSize(9);
    doc.text(`Code de vérification : ${params.verificationCode}`, 0, h - 62, {
      align: 'center',
      width: w,
    });

    doc.end();
  });
}
