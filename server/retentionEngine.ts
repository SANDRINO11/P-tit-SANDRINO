import fs from 'node:fs';
import crypto from 'node:crypto';
import { resolveDataFilePath } from './runtimePaths.js';
import { generateCertificatePdfBuffer, upsertPromoCode } from './growthFeaturesEngine.js';

const VAULTS_FILE = resolveDataFilePath('.sandrino-member-vaults.json');
const STREAKS_FILE = resolveDataFilePath('.sandrino-member-streaks.json');
const COMMUNITY_FILE = resolveDataFilePath('.sandrino-community-hub.json');
const NEWSLETTER_FILE = resolveDataFilePath('.sandrino-newsletter.json');
const PATHS_FILE = resolveDataFilePath('.sandrino-member-paths.json');

export interface VaultFolder {
  id: string;
  name: string;
  createdAt: string;
}

export interface MemberVaultState {
  userId: string;
  folders: VaultFolder[];
  docFolders: Record<string, string>;
  favoriteTemplateIds: string[];
  updatedAt: string;
}

export interface RetentionBadge {
  id: string;
  label: string;
  description: string;
  unlocked: boolean;
}

export interface MemberStreakState {
  userId: string;
  activeDays: string[];
  currentStreak: number;
  longestStreak: number;
  weeklyKey: string;
  weeklyToolsUsed: number;
  weeklyTipsRead: number;
  weeklyVaultActions: number;
  weeklyPathSteps: number;
  totalToolsUsed: number;
  totalTipsRead: number;
  claimedWeekRewards: Record<string, string>;
  updatedAt: string;
}

export interface CommunityTip {
  id: string;
  title: string;
  content: string;
  category: string;
  ctaLabel?: string;
  ctaHref?: string;
  pinned: boolean;
  createdAt: string;
}

export interface CommunityQuestion {
  id: string;
  authorName: string;
  authorUserId?: string;
  question: string;
  answer?: string;
  status: 'pending' | 'published';
  createdAt: string;
  answeredAt?: string;
}

export interface NewsletterSubscriber {
  email: string;
  name?: string;
  subscribedAt: string;
}

export interface GuidedPathStep {
  id: string;
  dayRange: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
}

export interface GuidedPathDefinition {
  id: string;
  title: string;
  subtitle: string;
  durationLabel: string;
  category: string;
  steps: GuidedPathStep[];
}

export interface MemberPathsState {
  userId: string;
  completedSteps: Record<string, string[]>;
  certificates: Record<string, { issuedAt: string; verificationCode: string }>;
  updatedAt: string;
}

export const GUIDED_PATHS: GuidedPathDefinition[] = [
  {
    id: 'business-30d',
    title: 'Lancer mon business en 30 jours',
    subtitle: 'De l’idée validée aux premières ventes concrètes avec vos outils SANDRINO.',
    durationLabel: '30 jours',
    category: 'Entrepreneuriat',
    steps: [
      {
        id: 'b1',
        dayRange: 'Jours 1 – 5',
        title: 'Clarifier mon offre et ma cible',
        description: 'Définissez le problème résolu, le client idéal et ce qui vous différencie.',
        ctaLabel: 'Lire le blog business',
        ctaHref: '/blog',
      },
      {
        id: 'b2',
        dayRange: 'Jours 6 – 10',
        title: 'Fixer un prix rentable',
        description: 'Utilisez le calculateur de marge gratuit pour connaître votre bénéfice net exact.',
        ctaLabel: 'Ouvrir le calculateur',
        ctaHref: '/outils?tab=margin',
      },
      {
        id: 'b3',
        dayRange: 'Jours 11 – 15',
        title: 'Rédiger mon business plan ou fiche projet',
        description: 'Créez un document professionnel clair et structuré dans SANDRINO DOCS.',
        ctaLabel: 'Aller sur SANDRINO DOCS',
        ctaHref: '/docs',
      },
      {
        id: 'b4',
        dayRange: 'Jours 16 – 20',
        title: 'Optimiser ma présence WhatsApp & e-mail',
        description: 'Générez une bio WhatsApp Business accrocheuse et une signature e-mail pro.',
        ctaLabel: 'Créer ma bio & signature',
        ctaHref: '/outils?tab=bio',
      },
      {
        id: 'b5',
        dayRange: 'Jours 21 – 25',
        title: 'Émettre mes premiers devis / reçus',
        description: 'Préparez un modèle de facture ou reçu clair pour rassurer vos premiers clients.',
        ctaLabel: 'Ouvrir le mini-facturier',
        ctaHref: '/outils?tab=invoice',
      },
      {
        id: 'b6',
        dayRange: 'Jours 26 – 30',
        title: 'Passer à l’échelle ou me faire accompagner',
        description: 'Explorez nos ressources avancées et nos services d’accompagnement sur mesure.',
        ctaLabel: 'Voir la boutique',
        ctaHref: '/shop',
      },
    ],
  },
  {
    id: 'career-30d',
    title: 'Décrocher un emploi avec un dossier solide',
    subtitle: 'Préparez un CV irréprochable, une lettre percutante et vos relances.',
    durationLabel: '30 jours',
    category: 'Carrière',
    steps: [
      {
        id: 'c1',
        dayRange: 'Jours 1 – 5',
        title: 'Choisir mon modèle de CV adapté',
        description: 'Sélectionnez et mettez en favori un modèle clair dans SANDRINO DOCS.',
        ctaLabel: 'Explorer le catalogue DOCS',
        ctaHref: '/docs/catalogue',
      },
      {
        id: 'c2',
        dayRange: 'Jours 6 – 12',
        title: 'Générer mon CV professionnel complet',
        description: 'Rédigez vos expériences, compétences et résultats mesurables.',
        ctaLabel: 'Créer mon CV',
        ctaHref: '/docs',
      },
      {
        id: 'c3',
        dayRange: 'Jours 13 – 18',
        title: 'Rédiger une lettre de motivation ciblée',
        description: 'Adaptez votre accroche et votre argumentaire au poste visé.',
        ctaLabel: 'Utiliser l’assistant IA',
        ctaHref: '/docs/assistant',
      },
      {
        id: 'c4',
        dayRange: 'Jours 19 – 24',
        title: 'Professionnaliser ma signature e-mail',
        description: 'Donnez une image sérieuse à chacune de vos candidatures par e-mail.',
        ctaLabel: 'Créer ma signature',
        ctaHref: '/outils?tab=signature',
      },
      {
        id: 'c5',
        dayRange: 'Jours 25 – 30',
        title: 'Classer mon dossier dans le Coffre-fort',
        description: 'Regroupez CV, lettres et attestations dans un dossier « Travail » prêt à envoyer.',
        ctaLabel: 'Ouvrir mon Coffre-fort',
        ctaHref: '/dashboard?tab=vault',
      },
    ],
  },
  {
    id: 'digital-sales-30d',
    title: 'Maîtriser la vente en ligne & le digital',
    subtitle: 'Transformez vos connaissances et recommandations en revenus réguliers.',
    durationLabel: '30 jours',
    category: 'Vente & Digital',
    steps: [
      {
        id: 'd1',
        dayRange: 'Jours 1 – 6',
        title: 'Lire les astuces de la communauté',
        description: 'Découvrez les conseils publiés cette semaine pour mieux convertir sur WhatsApp.',
        ctaLabel: 'Voir la communauté',
        ctaHref: '/communaute',
      },
      {
        id: 'd2',
        dayRange: 'Jours 7 – 12',
        title: 'Préparer ma bio vendeuse WhatsApp Business',
        description: 'Présentez votre offre en 3 lignes claires avec un appel à l’action direct.',
        ctaLabel: 'Générer ma bio',
        ctaHref: '/outils?tab=bio',
      },
      {
        id: 'd3',
        dayRange: 'Jours 13 – 18',
        title: 'Recommander une offre via le parrainage',
        description: 'Partagez votre lien personnel vers la boutique ou un produit ciblé.',
        ctaLabel: 'Mon parrainage',
        ctaHref: '/dashboard?tab=referrals',
      },
      {
        id: 'd4',
        dayRange: 'Jours 19 – 24',
        title: 'Générer des liens directs d’affiliation',
        description: 'Choisissez un produit précis dans votre espace affilié et partagez le lien direct.',
        ctaLabel: 'Mon affiliation',
        ctaHref: '/dashboard?tab=affiliation',
      },
      {
        id: 'd5',
        dayRange: 'Jours 25 – 30',
        title: 'Analyser mes marges et fidéliser',
        description: 'Vérifiez votre rentabilité et structurez vos offres groupées.',
        ctaLabel: 'Calculer ma marge',
        ctaHref: '/outils?tab=margin',
      },
    ],
  },
];

const DEFAULT_TIPS: CommunityTip[] = [
  {
    id: 'tip-default-1',
    title: 'Astuce de la semaine : Structurez votre offre WhatsApp en 3 lignes',
    content:
      'Indiquez : (1) ce que vous vendez exactement, (2) à qui cela s’adresse et le résultat obtenu, (3) comment commander en un message. Utilisez notre générateur gratuit de bio WhatsApp Business pour tester 4 formats.',
    category: 'Vente & WhatsApp',
    ctaLabel: 'Générer ma bio',
    ctaHref: '/outils?tab=bio',
    pinned: true,
    createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
  },
  {
    id: 'tip-default-2',
    title: 'Ne vendez jamais sans calculer vos frais annexes',
    content:
      'Avant de fixer un prix en FCFA, ajoutez toujours vos frais de livraison, de transfert Mobile Money et votre temps. Un prix bien calculé assure la survie de votre activité.',
    category: 'Gestion',
    ctaLabel: 'Calculer ma marge',
    ctaHref: '/outils?tab=margin',
    pinned: false,
    createdAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
  },
  {
    id: 'tip-default-3',
    title: 'Classez vos CV et contrats dans votre Coffre-fort',
    content:
      'Créez des dossiers « Travail », « Business » et « Études » dans votre Espace Membre et épinglez vos modèles favoris pour régénérer un document propre en quelques secondes.',
    category: 'Productivité',
    ctaLabel: 'Ouvrir mon Coffre-fort',
    ctaHref: '/dashboard?tab=vault',
    pinned: false,
    createdAt: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
  },
];

const DEFAULT_QUESTIONS: CommunityQuestion[] = [
  {
    id: 'qa-default-1',
    authorName: 'Koffi A.',
    question: 'Comment payer si j’habite hors du Togo (Côte d’Ivoire, Sénégal, France…) ?',
    answer:
      'Sur la page de commande, cliquez simplement sur le lien de paiement en ligne dédié dans la bannière « Vous êtes hors du Togo ? ». Si l’offre n’affiche pas encore de lien, cliquez sur « Demander le lien sur WhatsApp » pour le recevoir immédiatement.',
    status: 'published',
    createdAt: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
    answeredAt: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
  },
];

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
    }
  } catch {
    // ignore corrupt file
  }
  return fallback;
}

function writeJson(filePath: string, data: unknown): void {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.warn(`[retentionEngine] Échec d'écriture sur ${filePath}:`, err);
  }
}

let vaultsStore: Record<string, MemberVaultState> = readJson(VAULTS_FILE, {});
let streaksStore: Record<string, MemberStreakState> = readJson(STREAKS_FILE, {});
let communityStore: { tips: CommunityTip[]; questions: CommunityQuestion[] } = readJson(
  COMMUNITY_FILE,
  { tips: DEFAULT_TIPS, questions: DEFAULT_QUESTIONS }
);
let newsletterStore: NewsletterSubscriber[] = readJson(NEWSLETTER_FILE, []);
let pathsStore: Record<string, MemberPathsState> = readJson(PATHS_FILE, {});

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getIsoWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function computeStreak(activeDays: string[]): number {
  if (activeDays.length === 0) return 0;
  const set = new Set(activeDays);
  let streak = 0;
  const cursor = new Date();
  if (!set.has(cursor.toISOString().slice(0, 10))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  while (set.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

function ensureVault(userId: string): MemberVaultState {
  const cleanId = String(userId || '').trim();
  if (!vaultsStore[cleanId]) {
    const now = new Date().toISOString();
    vaultsStore[cleanId] = {
      userId: cleanId,
      folders: [
        { id: 'folder-travail', name: 'Travail', createdAt: now },
        { id: 'folder-business', name: 'Business', createdAt: now },
        { id: 'folder-etudes', name: 'Études', createdAt: now },
      ],
      docFolders: {},
      favoriteTemplateIds: [],
      updatedAt: now,
    };
    writeJson(VAULTS_FILE, vaultsStore);
  }
  return vaultsStore[cleanId];
}

export function getMemberVault(userId: string): MemberVaultState {
  return ensureVault(userId);
}

export function createVaultFolder(userId: string, name: string): MemberVaultState {
  const vault = ensureVault(userId);
  const cleanName = String(name || '').trim().slice(0, 60);
  if (cleanName.length < 2) {
    throw new Error('Le nom du dossier doit contenir au moins 2 caractères.');
  }
  if (!vault.folders.some((f) => f.name.toLowerCase() === cleanName.toLowerCase())) {
    vault.folders.push({
      id: `folder-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      createdAt: new Date().toISOString(),
    });
    vault.updatedAt = new Date().toISOString();
    writeJson(VAULTS_FILE, vaultsStore);
  }
  recordStreakAction(userId, 'vault');
  return vault;
}

export function deleteVaultFolder(userId: string, folderId: string): MemberVaultState {
  const vault = ensureVault(userId);
  vault.folders = vault.folders.filter((f) => f.id !== folderId);
  for (const [docId, fid] of Object.entries(vault.docFolders)) {
    if (fid === folderId) delete vault.docFolders[docId];
  }
  vault.updatedAt = new Date().toISOString();
  writeJson(VAULTS_FILE, vaultsStore);
  return vault;
}

export function assignDocToFolder(
  userId: string,
  docId: string,
  folderId: string | null
): MemberVaultState {
  const vault = ensureVault(userId);
  const cleanDoc = String(docId || '').trim();
  if (!cleanDoc) return vault;
  if (!folderId) {
    delete vault.docFolders[cleanDoc];
  } else if (vault.folders.some((f) => f.id === folderId)) {
    vault.docFolders[cleanDoc] = folderId;
  }
  vault.updatedAt = new Date().toISOString();
  writeJson(VAULTS_FILE, vaultsStore);
  recordStreakAction(userId, 'vault');
  return vault;
}

export function toggleFavoriteTemplate(userId: string, templateId: string): MemberVaultState {
  const vault = ensureVault(userId);
  const cleanTpl = String(templateId || '').trim();
  if (!cleanTpl) return vault;
  if (vault.favoriteTemplateIds.includes(cleanTpl)) {
    vault.favoriteTemplateIds = vault.favoriteTemplateIds.filter((id) => id !== cleanTpl);
  } else {
    vault.favoriteTemplateIds = [cleanTpl, ...vault.favoriteTemplateIds].slice(0, 50);
  }
  vault.updatedAt = new Date().toISOString();
  writeJson(VAULTS_FILE, vaultsStore);
  recordStreakAction(userId, 'vault');
  return vault;
}

// ── STREAKS, BADGES & WEEKLY CHALLENGE ───────────────────────────────────────
function ensureStreak(userId: string): MemberStreakState {
  const cleanId = String(userId || '').trim();
  const weekKey = getIsoWeekKey();
  const now = new Date().toISOString();
  if (!streaksStore[cleanId]) {
    streaksStore[cleanId] = {
      userId: cleanId,
      activeDays: [],
      currentStreak: 0,
      longestStreak: 0,
      weeklyKey: weekKey,
      weeklyToolsUsed: 0,
      weeklyTipsRead: 0,
      weeklyVaultActions: 0,
      weeklyPathSteps: 0,
      totalToolsUsed: 0,
      totalTipsRead: 0,
      claimedWeekRewards: {},
      updatedAt: now,
    };
  }
  const s = streaksStore[cleanId];
  if (s.weeklyKey !== weekKey) {
    s.weeklyKey = weekKey;
    s.weeklyToolsUsed = 0;
    s.weeklyTipsRead = 0;
    s.weeklyVaultActions = 0;
    s.weeklyPathSteps = 0;
  }
  s.currentStreak = computeStreak(s.activeDays);
  if (s.currentStreak > s.longestStreak) s.longestStreak = s.currentStreak;
  return s;
}

export function recordStreakAction(
  userId: string,
  action: 'visit' | 'tool' | 'tip' | 'vault' | 'path'
): MemberStreakState {
  const cleanId = String(userId || '').trim();
  if (!cleanId) throw new Error('userId requis');
  const s = ensureStreak(cleanId);
  const today = getTodayKey();
  if (!s.activeDays.includes(today)) {
    s.activeDays = [...s.activeDays, today].sort().slice(-120);
  }
  if (action === 'tool') {
    s.weeklyToolsUsed += 1;
    s.totalToolsUsed += 1;
  } else if (action === 'tip') {
    s.weeklyTipsRead += 1;
    s.totalTipsRead += 1;
  } else if (action === 'vault') {
    s.weeklyVaultActions += 1;
  } else if (action === 'path') {
    s.weeklyPathSteps += 1;
  }
  s.currentStreak = computeStreak(s.activeDays);
  if (s.currentStreak > s.longestStreak) s.longestStreak = s.currentStreak;
  s.updatedAt = new Date().toISOString();
  writeJson(STREAKS_FILE, streaksStore);
  return s;
}

export function buildMemberRetentionSummary(userId: string) {
  const s = recordStreakAction(userId, 'visit');
  const pathsState = ensurePathsState(userId);
  const vault = ensureVault(userId);

  const totalCompletedSteps = Object.values(pathsState.completedSteps).reduce(
    (sum, arr) => sum + arr.length,
    0
  );
  const hasCompletedPath = GUIDED_PATHS.some(
    (p) => (pathsState.completedSteps[p.id] || []).length >= p.steps.length
  );

  const weeklyProgress =
    Math.min(1, s.weeklyToolsUsed) +
    Math.min(1, s.weeklyTipsRead) +
    Math.min(1, s.weeklyVaultActions + s.weeklyPathSteps);
  const weeklyGoal = 3;
  const rewardCode = s.claimedWeekRewards[s.weeklyKey] || null;

  const badges: RetentionBadge[] = [
    {
      id: 'first_step',
      label: 'Premier Pas',
      description: 'Connecté et actif sur SANDRINO',
      unlocked: s.activeDays.length >= 1,
    },
    {
      id: 'streak_3',
      label: 'Régulier (3 j)',
      description: 'Atteindre une série de 3 jours actifs',
      unlocked: s.longestStreak >= 3,
    },
    {
      id: 'streak_7',
      label: 'Bâtisseur (7 j)',
      description: 'Atteindre une série de 7 jours actifs',
      unlocked: s.longestStreak >= 7,
    },
    {
      id: 'vault_organizer',
      label: 'Organisé',
      description: 'Classer un document ou épingler un modèle favori',
      unlocked:
        Object.keys(vault.docFolders).length > 0 || vault.favoriteTemplateIds.length > 0,
    },
    {
      id: 'path_starter',
      label: 'En Progression',
      description: 'Compléter au moins 1 étape d’un parcours 30 jours',
      unlocked: totalCompletedSteps >= 1,
    },
    {
      id: 'path_finisher',
      label: 'Diplômé 30 jours',
      description: 'Terminer intégralement un parcours guidé',
      unlocked: hasCompletedPath,
    },
  ];

  return {
    streak: s,
    weeklyChallenge: {
      weekKey: s.weeklyKey,
      progress: weeklyProgress,
      goal: weeklyGoal,
      completed: weeklyProgress >= weeklyGoal,
      claimedCode: rewardCode,
      tasks: [
        {
          id: 'tool',
          label: 'Utiliser un outil gratuit',
          done: s.weeklyToolsUsed >= 1,
          href: '/outils',
        },
        {
          id: 'tip',
          label: 'Consulter une astuce de la communauté',
          done: s.weeklyTipsRead >= 1,
          href: '/communaute',
        },
        {
          id: 'action',
          label: 'Organiser le Coffre-fort ou avancer un parcours',
          done: s.weeklyVaultActions + s.weeklyPathSteps >= 1,
          href: '/dashboard?tab=paths',
        },
      ],
    },
    badges,
    vaultSummary: {
      foldersCount: vault.folders.length,
      favoritesCount: vault.favoriteTemplateIds.length,
      organizedDocsCount: Object.keys(vault.docFolders).length,
    },
  };
}

export function claimWeeklyChallengeReward(userId: string): { code: string; discountPercent: number } {
  const summary = buildMemberRetentionSummary(userId);
  if (summary.weeklyChallenge.claimedCode) {
    return { code: summary.weeklyChallenge.claimedCode, discountPercent: 10 };
  }
  if (!summary.weeklyChallenge.completed) {
    throw new Error('Complétez d’abord les 3 étapes du défi hebdomadaire.');
  }
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  const code = `DEFI${suffix}`;
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  upsertPromoCode({
    code,
    label: 'Récompense défi hebdomadaire (-10 %)',
    discountType: 'percent',
    discountValue: 10,
    maxUses: 1,
    isActive: true,
    expiresAt,
  });
  const s = ensureStreak(userId);
  s.claimedWeekRewards[s.weeklyKey] = code;
  s.updatedAt = new Date().toISOString();
  writeJson(STREAKS_FILE, streaksStore);
  return { code, discountPercent: 10 };
}

// ── COMMUNITY TIPS & MODERATED Q&A ───────────────────────────────────────────
export function listCommunityPublic() {
  const tips = [...communityStore.tips].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
  const questions = communityStore.questions
    .filter((q) => q.status === 'published')
    .sort((a, b) => (b.answeredAt || b.createdAt).localeCompare(a.answeredAt || a.createdAt));
  return { tips, questions };
}

export function listCommunityAdmin() {
  return {
    tips: [...communityStore.tips].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    questions: [...communityStore.questions].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}

export function upsertCommunityTip(input: Partial<CommunityTip>): CommunityTip {
  const title = String(input.title || '').trim();
  const content = String(input.content || '').trim();
  if (title.length < 3 || content.length < 5) {
    throw new Error('Le titre et le contenu de l’astuce sont requis.');
  }
  const now = new Date().toISOString();
  if (input.id) {
    const idx = communityStore.tips.findIndex((t) => t.id === input.id);
    if (idx >= 0) {
      communityStore.tips[idx] = {
        ...communityStore.tips[idx],
        title: title.slice(0, 180),
        content: content.slice(0, 4000),
        category: String(input.category || 'Conseil').trim().slice(0, 60),
        ctaLabel: input.ctaLabel ? String(input.ctaLabel).trim().slice(0, 60) : undefined,
        ctaHref:
          input.ctaHref &&
          String(input.ctaHref).trim().startsWith('/') &&
          !String(input.ctaHref).trim().startsWith('//')
            ? String(input.ctaHref).trim()
            : undefined,
        pinned: Boolean(input.pinned),
      };
      writeJson(COMMUNITY_FILE, communityStore);
      return communityStore.tips[idx];
    }
  }
  const created: CommunityTip = {
    id: `tip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: title.slice(0, 180),
    content: content.slice(0, 4000),
    category: String(input.category || 'Conseil').trim().slice(0, 60),
    ctaLabel: input.ctaLabel ? String(input.ctaLabel).trim().slice(0, 60) : undefined,
    ctaHref:
      input.ctaHref &&
      String(input.ctaHref).trim().startsWith('/') &&
      !String(input.ctaHref).trim().startsWith('//')
        ? String(input.ctaHref).trim()
        : undefined,
    pinned: Boolean(input.pinned),
    createdAt: now,
  };
  communityStore.tips.unshift(created);
  writeJson(COMMUNITY_FILE, communityStore);
  return created;
}

export function deleteCommunityTip(id: string): boolean {
  const before = communityStore.tips.length;
  communityStore.tips = communityStore.tips.filter((t) => t.id !== id);
  if (communityStore.tips.length !== before) {
    writeJson(COMMUNITY_FILE, communityStore);
    return true;
  }
  return false;
}

export function submitCommunityQuestion(input: {
  authorName: string;
  authorUserId?: string;
  question: string;
}): CommunityQuestion {
  const authorName = String(input.authorName || 'Visiteur').trim().slice(0, 80);
  const question = String(input.question || '').trim().slice(0, 1500);
  if (question.length < 8) {
    throw new Error('Veuillez poser une question d’au moins 8 caractères.');
  }
  const q: CommunityQuestion = {
    id: `qa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    authorName,
    authorUserId: input.authorUserId || undefined,
    question,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  communityStore.questions.unshift(q);
  writeJson(COMMUNITY_FILE, communityStore);
  return q;
}

export function answerCommunityQuestion(input: {
  id: string;
  answer: string;
  publish: boolean;
}): CommunityQuestion {
  const idx = communityStore.questions.findIndex((q) => q.id === input.id);
  if (idx === -1) throw new Error('Question introuvable.');
  const answer = String(input.answer || '').trim().slice(0, 3000);
  if (input.publish && answer.length < 3) {
    throw new Error('Veuillez saisir une réponse avant de publier.');
  }
  communityStore.questions[idx] = {
    ...communityStore.questions[idx],
    answer,
    status: input.publish ? 'published' : 'pending',
    answeredAt: new Date().toISOString(),
  };
  writeJson(COMMUNITY_FILE, communityStore);
  return communityStore.questions[idx];
}

export function deleteCommunityQuestion(id: string): boolean {
  const before = communityStore.questions.length;
  communityStore.questions = communityStore.questions.filter((q) => q.id !== id);
  if (communityStore.questions.length !== before) {
    writeJson(COMMUNITY_FILE, communityStore);
    return true;
  }
  return false;
}

// ── NEWSLETTER ───────────────────────────────────────────────────────────────
export function subscribeNewsletter(email: string, name?: string): { added: boolean; email: string } {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Veuillez saisir une adresse e-mail valide.');
  }
  const existing = newsletterStore.find((s) => s.email === cleanEmail);
  if (existing) {
    return { added: false, email: cleanEmail };
  }
  newsletterStore.unshift({
    email: cleanEmail,
    name: name ? String(name).trim().slice(0, 80) : undefined,
    subscribedAt: new Date().toISOString(),
  });
  writeJson(NEWSLETTER_FILE, newsletterStore);
  return { added: true, email: cleanEmail };
}

export function listNewsletterSubscribers(): NewsletterSubscriber[] {
  return [...newsletterStore];
}

export function deleteNewsletterSubscriber(email: string): boolean {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const before = newsletterStore.length;
  newsletterStore = newsletterStore.filter((s) => s.email !== cleanEmail);
  if (newsletterStore.length !== before) {
    writeJson(NEWSLETTER_FILE, newsletterStore);
    return true;
  }
  return false;
}

// ── 30-DAY GUIDED PATHS ──────────────────────────────────────────────────────
function ensurePathsState(userId: string): MemberPathsState {
  const cleanId = String(userId || '').trim();
  if (!pathsStore[cleanId]) {
    pathsStore[cleanId] = {
      userId: cleanId,
      completedSteps: {},
      certificates: {},
      updatedAt: new Date().toISOString(),
    };
  }
  return pathsStore[cleanId];
}

export function getMemberPaths(userId: string) {
  const state = ensurePathsState(userId);
  return {
    paths: GUIDED_PATHS.map((path) => {
      const done = state.completedSteps[path.id] || [];
      const percent = Math.round((done.length / Math.max(1, path.steps.length)) * 100);
      return {
        ...path,
        completedStepIds: done,
        percent,
        completed: done.length >= path.steps.length,
        certificate: state.certificates[path.id] || null,
      };
    }),
  };
}

export function toggleMemberPathStep(userId: string, pathId: string, stepId: string) {
  const pathDef = GUIDED_PATHS.find((p) => p.id === pathId);
  if (!pathDef || !pathDef.steps.some((st) => st.id === stepId)) {
    throw new Error('Étape ou parcours introuvable.');
  }
  const state = ensurePathsState(userId);
  const current = new Set(state.completedSteps[pathId] || []);
  let added = false;
  if (current.has(stepId)) {
    current.delete(stepId);
  } else {
    current.add(stepId);
    added = true;
  }
  state.completedSteps[pathId] = Array.from(current);
  if (current.size >= pathDef.steps.length && !state.certificates[pathId]) {
    state.certificates[pathId] = {
      issuedAt: new Date().toISOString(),
      verificationCode: `PARC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    };
  }
  state.updatedAt = new Date().toISOString();
  writeJson(PATHS_FILE, pathsStore);
  if (added) {
    recordStreakAction(userId, 'path');
  }
  return getMemberPaths(userId);
}

export async function generatePathCertificatePdf(params: {
  userId: string;
  pathId: string;
  memberName: string;
}): Promise<Buffer> {
  const pathDef = GUIDED_PATHS.find((p) => p.id === params.pathId);
  if (!pathDef) throw new Error('Parcours introuvable.');
  const state = ensurePathsState(params.userId);
  const done = state.completedSteps[params.pathId] || [];
  if (done.length < pathDef.steps.length) {
    throw new Error('Terminez toutes les étapes du parcours pour obtenir votre attestation.');
  }
  if (!state.certificates[params.pathId]) {
    state.certificates[params.pathId] = {
      issuedAt: new Date().toISOString(),
      verificationCode: `PARC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    };
    writeJson(PATHS_FILE, pathsStore);
  }
  const cert = state.certificates[params.pathId];
  return generateCertificatePdfBuffer({
    memberName: params.memberName || 'Membre SANDRINO',
    title: pathDef.title,
    categoryLabel: `Parcours guidé ${pathDef.durationLabel} · ${pathDef.category}`,
    orderNumber: cert.verificationCode,
    completedDate: new Date(cert.issuedAt).toLocaleDateString('fr-FR'),
    verificationCode: cert.verificationCode,
  });
}
