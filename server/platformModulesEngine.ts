import fs from 'node:fs';
import crypto from 'node:crypto';
import { resolveDataFilePath } from './runtimePaths.js';

const NEWS_FILE = resolveDataFilePath('.sandrino-news.json');
const FEATURED_FILE = resolveDataFilePath('.sandrino-featured-offers.json');
const SAVED_IDEAS_FILE = resolveDataFilePath('.sandrino-saved-business-ideas.json');
const QUIZZES_FILE = resolveDataFilePath('.sandrino-quizzes.json');
const QUIZ_ATTEMPTS_FILE = resolveDataFilePath('.sandrino-quiz-attempts.json');
const COURSES_FILE = resolveDataFilePath('.sandrino-courses.json');
const COURSE_ACCESS_FILE = resolveDataFilePath('.sandrino-course-access.json');
const COURSE_PROGRESS_FILE = resolveDataFilePath('.sandrino-course-progress.json');
const EVENTS_FILE = resolveDataFilePath('.sandrino-events.json');
const EVENT_REGS_FILE = resolveDataFilePath('.sandrino-event-registrations.json');

// ── HELPERS ──────────────────────────────────────────────────────────────────
function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
    }
  } catch (err) {
    console.warn(`[platformModulesEngine] Lecture échouée (${filePath}):`, err);
  }
  return fallback;
}

function writeJson(filePath: string, data: unknown): void {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.warn(`[platformModulesEngine] Écriture échouée (${filePath}):`, err);
  }
}

export function sanitizeSafeUrl(raw: unknown): string | undefined {
  const s = String(raw || '').trim();
  if (!s) return undefined;
  if (s.startsWith('/') && !s.startsWith('//')) return s.slice(0, 500);
  try {
    const u = new URL(s);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch {
    return undefined;
  }
  return undefined;
}

// ── TYPES ────────────────────────────────────────────────────────────────────
export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  content: string;
  category: string;
  imageUrl?: string;
  published: boolean;
  scheduledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FeaturedOfferRef {
  id: string;
  itemType: 'product' | 'service';
  itemId: string;
  sortOrder: number;
  active: boolean;
  createdAt: string;
}

export interface BusinessIdeaStructured {
  name: string;
  concept: string;
  targetCustomers: string;
  productsServices: string;
  estimatedStartupBudget: string;
  customerAcquisition: string;
  marketingStrategy: string;
  growthPotential: string;
}

export interface SavedBusinessIdea {
  id: string;
  userId: string;
  inputs: {
    domain: string;
    budget: string;
    skills: string;
    country: string;
    goal: string;
  };
  idea: BusinessIdeaStructured;
  createdAt: string;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface QuizTest {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: 'Débutant' | 'Intermédiaire' | 'Avancé';
  durationMinutes: number;
  published: boolean;
  questions: QuizQuestion[];
  createdAt: string;
  updatedAt: string;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  quizTitle: string;
  category: string;
  difficulty: string;
  userId: string;
  userName?: string;
  score: number;
  total: number;
  percent: number;
  durationSeconds: number;
  createdAt: string;
}

export interface CourseLesson {
  id: string;
  title: string;
  durationLabel?: string;
  content: string;
  videoUrl?: string;
}

export interface CourseModule {
  id: string;
  title: string;
  lessons: CourseLesson[];
}

export interface Course {
  id: string;
  title: string;
  description: string;
  category: string;
  imageUrl?: string;
  linkedProductId?: string;
  isFree: boolean;
  published: boolean;
  modules: CourseModule[];
  createdAt: string;
  updatedAt: string;
}

export interface CourseAccessGrant {
  id: string;
  courseId: string;
  userId: string;
  userEmail?: string;
  grantedBy: string;
  grantedAt: string;
}

export interface CourseProgressRecord {
  userId: string;
  courseId: string;
  completedLessonIds: string[];
  lastLessonId?: string;
  startedAt: string;
  completedAt?: string;
  updatedAt: string;
  history: Array<{ lessonId: string; lessonTitle: string; completedAt: string }>;
}

export interface PlatformEvent {
  id: string;
  title: string;
  description: string;
  speaker: string;
  category: string;
  imageUrl?: string;
  startsAt: string;
  durationMinutes: number;
  isFree: boolean;
  priceFcfa: number;
  joinUrl?: string;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EventRegistration {
  id: string;
  eventId: string;
  userId?: string;
  fullName: string;
  email: string;
  phone?: string;
  status: 'confirmed' | 'pending_payment';
  createdAt: string;
}

// ── STORES (ZERO FAKE SEED DATA) ─────────────────────────────────────────────
let newsStore: NewsItem[] = readJson(NEWS_FILE, []);
let featuredStore: FeaturedOfferRef[] = readJson(FEATURED_FILE, []);
let savedIdeasStore: SavedBusinessIdea[] = readJson(SAVED_IDEAS_FILE, []);
let quizzesStore: QuizTest[] = readJson(QUIZZES_FILE, []);
let quizAttemptsStore: QuizAttempt[] = readJson(QUIZ_ATTEMPTS_FILE, []);
let coursesStore: Course[] = readJson(COURSES_FILE, []);
let courseAccessStore: CourseAccessGrant[] = readJson(COURSE_ACCESS_FILE, []);
let courseProgressStore: CourseProgressRecord[] = readJson(COURSE_PROGRESS_FILE, []);
let eventsStore: PlatformEvent[] = readJson(EVENTS_FILE, []);
let eventRegsStore: EventRegistration[] = readJson(EVENT_REGS_FILE, []);

// ── MODULE 1 : TABLEAU DES NOUVEAUTÉS ────────────────────────────────────────
export function listNewsPublic(category?: string): NewsItem[] {
  const nowMs = Date.now();
  const cat = String(category || '').trim().toLowerCase();
  return newsStore
    .filter((item) => {
      if (!item.published) return false;
      if (item.scheduledAt) {
        const ts = Date.parse(item.scheduledAt);
        if (Number.isFinite(ts) && ts > nowMs) return false;
      }
      if (cat && cat !== 'toutes' && item.category.toLowerCase() !== cat) return false;
      return true;
    })
    .sort((a, b) => {
      const aDate = a.scheduledAt || a.createdAt;
      const bDate = b.scheduledAt || b.createdAt;
      return bDate.localeCompare(aDate);
    });
}

export function listNewsAdmin(): NewsItem[] {
  return [...newsStore].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getNewsByIdPublic(id: string): NewsItem | null {
  return listNewsPublic().find((n) => n.id === id) || null;
}

export function upsertNewsItem(input: Partial<NewsItem>): NewsItem {
  const title = String(input.title || '').trim();
  const summary = String(input.summary || '').trim();
  const content = String(input.content || '').trim();
  if (title.length < 3 || content.length < 10) {
    throw new Error('Le titre (min 3 car.) et le contenu complet (min 10 car.) sont obligatoires.');
  }
  const now = new Date().toISOString();
  const cleanScheduled = input.scheduledAt ? String(input.scheduledAt).trim() : '';
  const validScheduled =
    cleanScheduled && Number.isFinite(Date.parse(cleanScheduled))
      ? new Date(cleanScheduled).toISOString()
      : undefined;

  if (input.id) {
    const idx = newsStore.findIndex((n) => n.id === input.id);
    if (idx >= 0) {
      newsStore[idx] = {
        ...newsStore[idx],
        title: title.slice(0, 180),
        summary: (summary || content.slice(0, 180)).slice(0, 350),
        content: content.slice(0, 12000),
        category: String(input.category || 'Actualité').trim().slice(0, 60),
        imageUrl: sanitizeSafeUrl(input.imageUrl),
        published: Boolean(input.published),
        scheduledAt: validScheduled,
        updatedAt: now,
      };
      writeJson(NEWS_FILE, newsStore);
      return newsStore[idx];
    }
  }

  const created: NewsItem = {
    id: `news-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    title: title.slice(0, 180),
    summary: (summary || content.slice(0, 180)).slice(0, 350),
    content: content.slice(0, 12000),
    category: String(input.category || 'Actualité').trim().slice(0, 60),
    imageUrl: sanitizeSafeUrl(input.imageUrl),
    published: Boolean(input.published),
    scheduledAt: validScheduled,
    createdAt: now,
    updatedAt: now,
  };
  newsStore.unshift(created);
  writeJson(NEWS_FILE, newsStore);
  return created;
}

export function deleteNewsItem(id: string): boolean {
  const before = newsStore.length;
  newsStore = newsStore.filter((n) => n.id !== id);
  if (newsStore.length !== before) {
    writeJson(NEWS_FILE, newsStore);
    return true;
  }
  return false;
}

// ── MODULE 2 : OFFRES À LA UNE (LIVE CATALOG RESOLUTION) ─────────────────────
export interface ResolvedFeaturedOffer {
  refId: string;
  itemType: 'product' | 'service';
  itemId: string;
  sortOrder: number;
  active: boolean;
  title: string;
  category: string;
  price: number;
  originalPrice?: number;
  shortDescription: string;
  advantages: string[];
  image?: string;
  format?: string;
  href: string;
  checkoutHref: string;
}

export function resolveFeaturedOffers(
  products: any[],
  services: any[],
  includeInactive = false
): ResolvedFeaturedOffer[] {
  const prodMap = new Map((products || []).map((p) => [String(p.id), p]));
  const svcMap = new Map((services || []).map((s) => [String(s.id), s]));

  return [...featuredStore]
    .filter((ref) => includeInactive || ref.active)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((ref): ResolvedFeaturedOffer | null => {
      if (ref.itemType === 'product') {
        const p = prodMap.get(ref.itemId);
        if (!p || p.isActive === false) return null;
        return {
          refId: ref.id,
          itemType: 'product',
          itemId: String(p.id),
          sortOrder: ref.sortOrder,
          active: ref.active,
          title: String(p.name || 'Produit'),
          category: String(p.category || 'Boutique'),
          price: Number(p.price) || 0,
          originalPrice: p.originalPrice ? Number(p.originalPrice) : undefined,
          shortDescription: String(p.shortDescription || ''),
          advantages: Array.isArray(p.advantages)
            ? p.advantages.slice(0, 4).map(String)
            : [],
          image: p.image ? String(p.image) : undefined,
          format: p.format ? String(p.format) : undefined,
          href: `/shop/${encodeURIComponent(String(p.id))}`,
          checkoutHref: `/checkout?type=product&id=${encodeURIComponent(String(p.id))}`,
        };
      }
      const s = svcMap.get(ref.itemId);
      if (!s || s.isActive === false) return null;
      return {
        refId: ref.id,
        itemType: 'service',
        itemId: String(s.id),
        sortOrder: ref.sortOrder,
        active: ref.active,
        title: String(s.title || s.name || 'Service'),
        category: String(s.category || 'Service'),
        price: Number(s.price) || 0,
        originalPrice: s.originalPrice ? Number(s.originalPrice) : undefined,
        shortDescription: String(s.shortDescription || ''),
        advantages: Array.isArray(s.includedFeatures)
          ? s.includedFeatures.slice(0, 4).map(String)
          : Array.isArray(s.features)
          ? s.features.slice(0, 4).map(String)
          : [],
        image: s.image ? String(s.image) : undefined,
        format: s.duration ? String(s.duration) : undefined,
        href: `/services/${encodeURIComponent(String(s.id))}`,
        checkoutHref: `/checkout?type=service&id=${encodeURIComponent(String(s.id))}`,
      };
    })
    .filter((x): x is ResolvedFeaturedOffer => x !== null);
}

export function listFeaturedRefsAdmin(): FeaturedOfferRef[] {
  return [...featuredStore].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function upsertFeaturedOfferRef(input: {
  itemType: 'product' | 'service';
  itemId: string;
  active?: boolean;
  sortOrder?: number;
}): FeaturedOfferRef {
  const itemId = String(input.itemId || '').trim();
  const itemType = input.itemType === 'service' ? 'service' : 'product';
  if (!itemId) throw new Error('Identifiant d’offre requis.');

  const existing = featuredStore.find((r) => r.itemType === itemType && r.itemId === itemId);
  if (existing) {
    if (typeof input.active === 'boolean') existing.active = input.active;
    if (typeof input.sortOrder === 'number' && Number.isFinite(input.sortOrder)) {
      existing.sortOrder = input.sortOrder;
    }
    writeJson(FEATURED_FILE, featuredStore);
    return existing;
  }

  const maxOrder = featuredStore.reduce((m, r) => Math.max(m, r.sortOrder), 0);
  const created: FeaturedOfferRef = {
    id: `feat-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    itemType,
    itemId,
    sortOrder: typeof input.sortOrder === 'number' ? input.sortOrder : maxOrder + 1,
    active: input.active !== false,
    createdAt: new Date().toISOString(),
  };
  featuredStore.push(created);
  writeJson(FEATURED_FILE, featuredStore);
  return created;
}

export function reorderFeaturedOffers(orderedRefIds: string[]): FeaturedOfferRef[] {
  const orderMap = new Map(orderedRefIds.map((id, idx) => [id, idx + 1]));
  featuredStore = featuredStore.map((ref) => ({
    ...ref,
    sortOrder: orderMap.get(ref.id) ?? ref.sortOrder + 100,
  }));
  featuredStore.sort((a, b) => a.sortOrder - b.sortOrder);
  featuredStore = featuredStore.map((ref, idx) => ({ ...ref, sortOrder: idx + 1 }));
  writeJson(FEATURED_FILE, featuredStore);
  return featuredStore;
}

export function toggleFeaturedOfferRef(refId: string, active: boolean): FeaturedOfferRef | null {
  const ref = featuredStore.find((r) => r.id === refId);
  if (!ref) return null;
  ref.active = Boolean(active);
  writeJson(FEATURED_FILE, featuredStore);
  return ref;
}

export function deleteFeaturedOfferRef(refId: string): boolean {
  const before = featuredStore.length;
  featuredStore = featuredStore.filter((r) => r.id !== refId);
  if (featuredStore.length !== before) {
    writeJson(FEATURED_FILE, featuredStore);
    return true;
  }
  return false;
}

// ── MODULE 4 : SAVED BUSINESS IDEAS ──────────────────────────────────────────
export function listSavedBusinessIdeas(userId: string): SavedBusinessIdea[] {
  const cleanId = String(userId || '').trim();
  return savedIdeasStore
    .filter((item) => item.userId === cleanId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function saveBusinessIdea(
  userId: string,
  inputs: SavedBusinessIdea['inputs'],
  idea: BusinessIdeaStructured
): SavedBusinessIdea {
  const cleanId = String(userId || '').trim();
  if (!cleanId) throw new Error('Connexion requise pour sauvegarder une idée.');
  if (!idea?.name || !idea?.concept) throw new Error('Idée business invalide.');

  const record: SavedBusinessIdea = {
    id: `idea-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    userId: cleanId,
    inputs: {
      domain: String(inputs?.domain || '').slice(0, 120),
      budget: String(inputs?.budget || '').slice(0, 120),
      skills: String(inputs?.skills || '').slice(0, 240),
      country: String(inputs?.country || '').slice(0, 80),
      goal: String(inputs?.goal || '').slice(0, 240),
    },
    idea: {
      name: String(idea.name).slice(0, 180),
      concept: String(idea.concept).slice(0, 1200),
      targetCustomers: String(idea.targetCustomers || '').slice(0, 600),
      productsServices: String(idea.productsServices || '').slice(0, 800),
      estimatedStartupBudget: String(idea.estimatedStartupBudget || '').slice(0, 400),
      customerAcquisition: String(idea.customerAcquisition || '').slice(0, 800),
      marketingStrategy: String(idea.marketingStrategy || '').slice(0, 800),
      growthPotential: String(idea.growthPotential || '').slice(0, 800),
    },
    createdAt: new Date().toISOString(),
  };
  savedIdeasStore.unshift(record);
  writeJson(SAVED_IDEAS_FILE, savedIdeasStore);
  return record;
}

export function deleteSavedBusinessIdea(userId: string, id: string): boolean {
  const cleanId = String(userId || '').trim();
  const before = savedIdeasStore.length;
  savedIdeasStore = savedIdeasStore.filter((item) => !(item.id === id && item.userId === cleanId));
  if (savedIdeasStore.length !== before) {
    writeJson(SAVED_IDEAS_FILE, savedIdeasStore);
    return true;
  }
  return false;
}

// ── MODULE 5 : TESTS & ÉVALUATIONS ───────────────────────────────────────────
export function listQuizzesPublic(category?: string) {
  const cat = String(category || '').trim().toLowerCase();
  return quizzesStore
    .filter((q) => {
      if (!q.published || q.questions.length === 0) return false;
      if (cat && cat !== 'toutes' && q.category.toLowerCase() !== cat) return false;
      return true;
    })
    .map((q) => ({
      id: q.id,
      title: q.title,
      description: q.description,
      category: q.category,
      difficulty: q.difficulty,
      durationMinutes: q.durationMinutes,
      questionCount: q.questions.length,
      questions: q.questions.map((qn) => ({
        id: qn.id,
        prompt: qn.prompt,
        options: qn.options,
      })),
    }));
}

export function listQuizzesAdmin(): QuizTest[] {
  return [...quizzesStore].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function upsertQuizAdmin(input: Partial<QuizTest>): QuizTest {
  const title = String(input.title || '').trim();
  if (title.length < 3) throw new Error('Le titre du test est requis.');
  const rawQuestions = Array.isArray(input.questions) ? input.questions : [];
  const questions: QuizQuestion[] = rawQuestions
    .map((qn, idx) => {
      const prompt = String(qn?.prompt || '').trim();
      const options = Array.isArray(qn?.options)
        ? qn.options.map((o) => String(o || '').trim()).filter(Boolean)
        : [];
      if (!prompt || options.length < 2) return null;
      const correctIndex = Math.max(0, Math.min(options.length - 1, Number(qn.correctIndex) || 0));
      return {
        id: qn.id ? String(qn.id) : `q-${Date.now()}-${idx}`,
        prompt: prompt.slice(0, 800),
        options: options.slice(0, 6).map((o) => o.slice(0, 300)),
        correctIndex,
        explanation: String(qn.explanation || '').trim().slice(0, 1000),
      };
    })
    .filter((x): x is QuizQuestion => x !== null);

  if (input.published && questions.length === 0) {
    throw new Error('Ajoutez au moins une question complète avant de publier ce test.');
  }

  const now = new Date().toISOString();
  const difficulty =
    input.difficulty === 'Avancé' || input.difficulty === 'Intermédiaire'
      ? input.difficulty
      : 'Débutant';

  if (input.id) {
    const idx = quizzesStore.findIndex((q) => q.id === input.id);
    if (idx >= 0) {
      quizzesStore[idx] = {
        ...quizzesStore[idx],
        title: title.slice(0, 180),
        description: String(input.description || '').trim().slice(0, 600),
        category: String(input.category || 'Entrepreneuriat').trim().slice(0, 80),
        difficulty,
        durationMinutes: Math.max(0, Math.min(180, Number(input.durationMinutes) || 0)),
        published: Boolean(input.published),
        questions,
        updatedAt: now,
      };
      writeJson(QUIZZES_FILE, quizzesStore);
      return quizzesStore[idx];
    }
  }

  const created: QuizTest = {
    id: `quiz-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    title: title.slice(0, 180),
    description: String(input.description || '').trim().slice(0, 600),
    category: String(input.category || 'Entrepreneuriat').trim().slice(0, 80),
    difficulty,
    durationMinutes: Math.max(0, Math.min(180, Number(input.durationMinutes) || 0)),
    published: Boolean(input.published),
    questions,
    createdAt: now,
    updatedAt: now,
  };
  quizzesStore.unshift(created);
  writeJson(QUIZZES_FILE, quizzesStore);
  return created;
}

export function deleteQuizAdmin(id: string): boolean {
  const before = quizzesStore.length;
  quizzesStore = quizzesStore.filter((q) => q.id !== id);
  if (quizzesStore.length !== before) {
    writeJson(QUIZZES_FILE, quizzesStore);
    return true;
  }
  return false;
}

export function gradeQuizSubmission(input: {
  quizId: string;
  answers: Record<string, number>;
  durationSeconds?: number;
  userId?: string;
  userName?: string;
}) {
  const quiz = quizzesStore.find((q) => q.id === input.quizId && q.published);
  if (!quiz) throw new Error('Test introuvable ou indisponible.');

  let score = 0;
  const corrections = quiz.questions.map((qn) => {
    const selectedRaw = input.answers?.[qn.id];
    const selectedIndex =
      typeof selectedRaw === 'number' && Number.isInteger(selectedRaw) ? selectedRaw : -1;
    const isCorrect = selectedIndex === qn.correctIndex;
    if (isCorrect) score += 1;
    return {
      questionId: qn.id,
      prompt: qn.prompt,
      options: qn.options,
      selectedIndex,
      correctIndex: qn.correctIndex,
      isCorrect,
      explanation: qn.explanation,
    };
  });

  const total = quiz.questions.length;
  const percent = total > 0 ? Math.round((score / total) * 100) : 0;
  let savedAttempt: QuizAttempt | null = null;

  if (input.userId && String(input.userId).trim()) {
    savedAttempt = {
      id: `att-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      quizId: quiz.id,
      quizTitle: quiz.title,
      category: quiz.category,
      difficulty: quiz.difficulty,
      userId: String(input.userId).trim(),
      userName: input.userName ? String(input.userName).slice(0, 100) : undefined,
      score,
      total,
      percent,
      durationSeconds: Math.max(0, Math.round(Number(input.durationSeconds) || 0)),
      createdAt: new Date().toISOString(),
    };
    quizAttemptsStore.unshift(savedAttempt);
    writeJson(QUIZ_ATTEMPTS_FILE, quizAttemptsStore);
  }

  return {
    quizId: quiz.id,
    quizTitle: quiz.title,
    score,
    total,
    percent,
    corrections,
    savedAttempt,
  };
}

export function listMemberQuizAttempts(userId: string): QuizAttempt[] {
  const cleanId = String(userId || '').trim();
  return quizAttemptsStore
    .filter((a) => a.userId === cleanId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// ── MODULE 7 : ESPACE DE PROGRESSION DES FORMATIONS ──────────────────────────
export function userHasPaidProductOrder(
  orders: any[],
  userId: string,
  productId?: string
): boolean {
  if (!userId || !productId) return false;
  return (orders || []).some((ord) => {
    if (String(ord.userId || ord.user_id || '') !== userId) return false;
    const payStatus = String(ord.paymentStatus || ord.payment_status || '');
    if (payStatus !== 'paid') return false;
    const items = Array.isArray(ord.items) ? ord.items : [];
    return items.some(
      (it: any) =>
        (it.type === 'product' || !it.type) &&
        String(it.id || it.productId || '') === productId
    );
  });
}

export function memberHasCourseAccess(
  course: Course,
  userId: string,
  orders: any[]
): boolean {
  if (course.isFree) return true;
  if (!userId) return false;
  if (courseAccessStore.some((g) => g.courseId === course.id && g.userId === userId)) {
    return true;
  }
  if (course.linkedProductId && userHasPaidProductOrder(orders, userId, course.linkedProductId)) {
    return true;
  }
  return false;
}

function getAllLessonIds(course: Course): string[] {
  return course.modules.flatMap((m) => m.lessons.map((l) => l.id));
}

export function listCoursesForMember(userId: string, orders: any[]) {
  return coursesStore
    .filter((c) => c.published)
    .map((course) => {
      const hasAccess = memberHasCourseAccess(course, userId, orders);
      const totalLessons = getAllLessonIds(course).length;
      const progress = courseProgressStore.find(
        (p) => p.userId === userId && p.courseId === course.id
      );
      const validIds = new Set(getAllLessonIds(course));
      const completedLessonIds = (progress?.completedLessonIds || []).filter((id) =>
        validIds.has(id)
      );
      const percent =
        totalLessons > 0 ? Math.round((completedLessonIds.length / totalLessons) * 100) : 0;

      return {
        id: course.id,
        title: course.title,
        description: course.description,
        category: course.category,
        imageUrl: course.imageUrl,
        linkedProductId: course.linkedProductId,
        isFree: course.isFree,
        hasAccess,
        totalLessons,
        completedCount: completedLessonIds.length,
        percent,
        completed: totalLessons > 0 && completedLessonIds.length >= totalLessons,
        lastLessonId: progress?.lastLessonId || null,
        startedAt: progress?.startedAt || null,
        completedAt: progress?.completedAt || null,
        history: progress?.history || [],
        // Only send full lesson content & videoUrl to authorized members
        modules: course.modules.map((m) => ({
          id: m.id,
          title: m.title,
          lessons: m.lessons.map((l) => ({
            id: l.id,
            title: l.title,
            durationLabel: l.durationLabel,
            completed: completedLessonIds.includes(l.id),
            content: hasAccess ? l.content : '',
            videoUrl: hasAccess ? l.videoUrl : undefined,
          })),
        })),
      };
    });
}

export function toggleCourseLessonProgress(params: {
  userId: string;
  courseId: string;
  lessonId: string;
  orders: any[];
}) {
  const course = coursesStore.find((c) => c.id === params.courseId && c.published);
  if (!course) throw new Error('Formation introuvable.');
  if (!memberHasCourseAccess(course, params.userId, params.orders)) {
    throw new Error('Vous n’avez pas encore accès à cette formation.');
  }
  const lesson = course.modules
    .flatMap((m) => m.lessons)
    .find((l) => l.id === params.lessonId);
  if (!lesson) throw new Error('Leçon introuvable.');

  const now = new Date().toISOString();
  let rec = courseProgressStore.find(
    (p) => p.userId === params.userId && p.courseId === params.courseId
  );
  if (!rec) {
    rec = {
      userId: params.userId,
      courseId: params.courseId,
      completedLessonIds: [],
      lastLessonId: params.lessonId,
      startedAt: now,
      updatedAt: now,
      history: [],
    };
    courseProgressStore.push(rec);
  }

  const set = new Set(rec.completedLessonIds);
  if (set.has(params.lessonId)) {
    set.delete(params.lessonId);
  } else {
    set.add(params.lessonId);
    rec.history = [
      { lessonId: lesson.id, lessonTitle: lesson.title, completedAt: now },
      ...rec.history.filter((h) => h.lessonId !== lesson.id),
    ].slice(0, 100);
  }
  rec.completedLessonIds = Array.from(set);
  rec.lastLessonId = params.lessonId;
  rec.updatedAt = now;

  const totalLessons = getAllLessonIds(course).length;
  if (totalLessons > 0 && rec.completedLessonIds.length >= totalLessons) {
    rec.completedAt = rec.completedAt || now;
  } else {
    rec.completedAt = undefined;
  }

  writeJson(COURSE_PROGRESS_FILE, courseProgressStore);
  return listCoursesForMember(params.userId, params.orders);
}

export function listCoursesAdminOverview() {
  return {
    courses: [...coursesStore].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    accessGrants: [...courseAccessStore],
    progress: [...courseProgressStore].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  };
}

export function upsertCourseAdmin(input: Partial<Course>): Course {
  const title = String(input.title || '').trim();
  if (title.length < 3) throw new Error('Le titre de la formation est requis.');
  const rawModules = Array.isArray(input.modules) ? input.modules : [];
  const modules: CourseModule[] = rawModules
    .map((m, mi) => {
      const mTitle = String(m?.title || '').trim();
      if (!mTitle) return null;
      const lessons: CourseLesson[] = (Array.isArray(m.lessons) ? m.lessons : []).reduce<CourseLesson[]>(
        (acc, l, li) => {
          const lTitle = String(l?.title || '').trim();
          if (!lTitle) return acc;
          const entry: CourseLesson = {
            id: l.id ? String(l.id) : `les-${Date.now()}-${mi}-${li}`,
            title: lTitle.slice(0, 200),
            content: String(l.content || '').slice(0, 15000),
          };
          if (l.durationLabel) entry.durationLabel = String(l.durationLabel).trim().slice(0, 40);
          const safeVid = sanitizeSafeUrl(l.videoUrl);
          if (safeVid) entry.videoUrl = safeVid;
          acc.push(entry);
          return acc;
        },
        []
      );
      return {
        id: m.id ? String(m.id) : `mod-${Date.now()}-${mi}`,
        title: mTitle.slice(0, 200),
        lessons,
      };
    })
    .filter((x): x is CourseModule => x !== null);

  const now = new Date().toISOString();
  if (input.id) {
    const idx = coursesStore.findIndex((c) => c.id === input.id);
    if (idx >= 0) {
      coursesStore[idx] = {
        ...coursesStore[idx],
        title: title.slice(0, 180),
        description: String(input.description || '').trim().slice(0, 1200),
        category: String(input.category || 'Formation').trim().slice(0, 80),
        imageUrl: sanitizeSafeUrl(input.imageUrl),
        linkedProductId: input.linkedProductId ? String(input.linkedProductId).trim() : undefined,
        isFree: Boolean(input.isFree),
        published: Boolean(input.published),
        modules,
        updatedAt: now,
      };
      writeJson(COURSES_FILE, coursesStore);
      return coursesStore[idx];
    }
  }

  const created: Course = {
    id: `crs-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    title: title.slice(0, 180),
    description: String(input.description || '').trim().slice(0, 1200),
    category: String(input.category || 'Formation').trim().slice(0, 80),
    imageUrl: sanitizeSafeUrl(input.imageUrl),
    linkedProductId: input.linkedProductId ? String(input.linkedProductId).trim() : undefined,
    isFree: Boolean(input.isFree),
    published: Boolean(input.published),
    modules,
    createdAt: now,
    updatedAt: now,
  };
  coursesStore.unshift(created);
  writeJson(COURSES_FILE, coursesStore);
  return created;
}

export function deleteCourseAdmin(id: string): boolean {
  const before = coursesStore.length;
  coursesStore = coursesStore.filter((c) => c.id !== id);
  if (coursesStore.length !== before) {
    writeJson(COURSES_FILE, coursesStore);
    return true;
  }
  return false;
}

export function grantCourseAccessAdmin(params: {
  courseId: string;
  userId: string;
  userEmail?: string;
  grantedBy: string;
}): CourseAccessGrant {
  const existing = courseAccessStore.find(
    (g) => g.courseId === params.courseId && g.userId === params.userId
  );
  if (existing) return existing;
  const grant: CourseAccessGrant = {
    id: `acc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    courseId: params.courseId,
    userId: params.userId,
    userEmail: params.userEmail,
    grantedBy: params.grantedBy,
    grantedAt: new Date().toISOString(),
  };
  courseAccessStore.unshift(grant);
  writeJson(COURSE_ACCESS_FILE, courseAccessStore);
  return grant;
}

export function revokeCourseAccessAdmin(grantId: string): boolean {
  const before = courseAccessStore.length;
  courseAccessStore = courseAccessStore.filter((g) => g.id !== grantId);
  if (courseAccessStore.length !== before) {
    writeJson(COURSE_ACCESS_FILE, courseAccessStore);
    return true;
  }
  return false;
}

// ── MODULE 8 : ÉVÉNEMENTS & WEBINAIRES ───────────────────────────────────────
export function listEventsPublic(viewerUserId?: string, viewerEmail?: string) {
  const nowMs = Date.now();
  const cleanUid = String(viewerUserId || '').trim();
  const cleanEmail = String(viewerEmail || '').trim().toLowerCase();

  const mapped = eventsStore
    .filter((ev) => ev.published)
    .map((ev) => {
      const startMs = Date.parse(ev.startsAt);
      const isPast = Number.isFinite(startMs) && startMs + ev.durationMinutes * 60000 < nowMs;
      const regs = eventRegsStore.filter((r) => r.eventId === ev.id);
      const myReg = regs.find(
        (r) =>
          (cleanUid && r.userId === cleanUid) ||
          (cleanEmail && r.email.toLowerCase() === cleanEmail)
      );
      const showJoinUrl = Boolean(myReg && myReg.status === 'confirmed' && ev.joinUrl);
      return {
        id: ev.id,
        title: ev.title,
        description: ev.description,
        speaker: ev.speaker,
        category: ev.category,
        imageUrl: ev.imageUrl,
        startsAt: ev.startsAt,
        durationMinutes: ev.durationMinutes,
        isFree: ev.isFree,
        priceFcfa: ev.priceFcfa,
        isPast,
        registrationsCount: regs.filter((r) => r.status === 'confirmed').length,
        isRegistered: Boolean(myReg),
        registrationStatus: myReg?.status || null,
        joinUrl: showJoinUrl ? ev.joinUrl : undefined,
      };
    });

  return {
    upcoming: mapped
      .filter((e) => !e.isPast)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    past: mapped
      .filter((e) => e.isPast)
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
  };
}

export function listEventsAdmin() {
  return {
    events: [...eventsStore].sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
    registrations: [...eventRegsStore].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}

export function upsertEventAdmin(input: Partial<PlatformEvent>): PlatformEvent {
  const title = String(input.title || '').trim();
  const startsAtRaw = String(input.startsAt || '').trim();
  if (title.length < 3 || !startsAtRaw || !Number.isFinite(Date.parse(startsAtRaw))) {
    throw new Error('Le titre et une date/heure valide sont requis.');
  }
  const now = new Date().toISOString();
  const isFree = input.isFree !== false;
  const priceFcfa = isFree ? 0 : Math.max(0, Math.round(Number(input.priceFcfa) || 0));

  if (input.id) {
    const idx = eventsStore.findIndex((e) => e.id === input.id);
    if (idx >= 0) {
      eventsStore[idx] = {
        ...eventsStore[idx],
        title: title.slice(0, 180),
        description: String(input.description || '').trim().slice(0, 5000),
        speaker: String(input.speaker || '').trim().slice(0, 120),
        category: String(input.category || 'Webinaire').trim().slice(0, 60),
        imageUrl: sanitizeSafeUrl(input.imageUrl),
        startsAt: new Date(startsAtRaw).toISOString(),
        durationMinutes: Math.max(15, Math.min(600, Number(input.durationMinutes) || 60)),
        isFree,
        priceFcfa,
        joinUrl: sanitizeSafeUrl(input.joinUrl),
        published: Boolean(input.published),
        updatedAt: now,
      };
      writeJson(EVENTS_FILE, eventsStore);
      return eventsStore[idx];
    }
  }

  const created: PlatformEvent = {
    id: `evt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    title: title.slice(0, 180),
    description: String(input.description || '').trim().slice(0, 5000),
    speaker: String(input.speaker || '').trim().slice(0, 120),
    category: String(input.category || 'Webinaire').trim().slice(0, 60),
    imageUrl: sanitizeSafeUrl(input.imageUrl),
    startsAt: new Date(startsAtRaw).toISOString(),
    durationMinutes: Math.max(15, Math.min(600, Number(input.durationMinutes) || 60)),
    isFree,
    priceFcfa,
    joinUrl: sanitizeSafeUrl(input.joinUrl),
    published: Boolean(input.published),
    createdAt: now,
    updatedAt: now,
  };
  eventsStore.unshift(created);
  writeJson(EVENTS_FILE, eventsStore);
  return created;
}

export function deleteEventAdmin(id: string): boolean {
  const before = eventsStore.length;
  eventsStore = eventsStore.filter((e) => e.id !== id);
  if (eventsStore.length !== before) {
    eventRegsStore = eventRegsStore.filter((r) => r.eventId !== id);
    writeJson(EVENTS_FILE, eventsStore);
    writeJson(EVENT_REGS_FILE, eventRegsStore);
    return true;
  }
  return false;
}

export function registerForEvent(input: {
  eventId: string;
  userId?: string;
  fullName: string;
  email: string;
  phone?: string;
}) {
  const ev = eventsStore.find((e) => e.id === input.eventId && e.published);
  if (!ev) throw new Error('Événement introuvable ou indisponible.');
  const fullName = String(input.fullName || '').trim();
  const email = String(input.email || '').trim().toLowerCase();
  if (fullName.length < 2) throw new Error('Veuillez renseigner votre nom complet.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Veuillez saisir une adresse e-mail valide.');
  }

  const existing = eventRegsStore.find(
    (r) => r.eventId === ev.id && r.email.toLowerCase() === email
  );
  if (existing) {
    return {
      registration: existing,
      alreadyRegistered: true,
      eventTitle: ev.title,
      joinUrl: existing.status === 'confirmed' ? ev.joinUrl : undefined,
    };
  }

  const registration: EventRegistration = {
    id: `reg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    eventId: ev.id,
    userId: input.userId ? String(input.userId).trim() : undefined,
    fullName: fullName.slice(0, 120),
    email,
    phone: input.phone ? String(input.phone).trim().slice(0, 40) : undefined,
    status: ev.isFree ? 'confirmed' : 'pending_payment',
    createdAt: new Date().toISOString(),
  };
  eventRegsStore.unshift(registration);
  writeJson(EVENT_REGS_FILE, eventRegsStore);

  return {
    registration,
    alreadyRegistered: false,
    eventTitle: ev.title,
    joinUrl: registration.status === 'confirmed' ? ev.joinUrl : undefined,
  };
}

export function updateEventRegistrationStatusAdmin(
  regId: string,
  status: 'confirmed' | 'pending_payment'
): EventRegistration | null {
  const reg = eventRegsStore.find((r) => r.id === regId);
  if (!reg) return null;
  reg.status = status;
  writeJson(EVENT_REGS_FILE, eventRegsStore);
  return reg;
}

export function listMemberEventRegistrations(userId: string, userEmail?: string) {
  const cleanUid = String(userId || '').trim();
  const cleanEmail = String(userEmail || '').trim().toLowerCase();
  return eventRegsStore
    .filter(
      (r) =>
        (cleanUid && r.userId === cleanUid) ||
        (cleanEmail && r.email.toLowerCase() === cleanEmail)
    )
    .map((r) => {
      const ev = eventsStore.find((e) => e.id === r.eventId);
      return {
        ...r,
        eventTitle: ev?.title || 'Événement',
        startsAt: ev?.startsAt || r.createdAt,
        speaker: ev?.speaker || '',
        isFree: ev?.isFree ?? true,
        priceFcfa: ev?.priceFcfa ?? 0,
        joinUrl: r.status === 'confirmed' ? ev?.joinUrl : undefined,
      };
    })
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
}
