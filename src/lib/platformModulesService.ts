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

export interface FeaturedOfferItem {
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

export type FreeCreationToolId =
  | 'letter_pro'
  | 'cover_letter'
  | 'pro_description'
  | 'sales_copy'
  | 'pro_message'
  | 'personal_pitch';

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

export interface PublicQuiz {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: 'Débutant' | 'Intermédiaire' | 'Avancé';
  durationMinutes: number;
  questionCount: number;
  questions: Array<{ id: string; prompt: string; options: string[] }>;
}

export interface AdminQuizQuestion {
  id?: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface AdminQuiz {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: 'Débutant' | 'Intermédiaire' | 'Avancé';
  durationMinutes: number;
  published: boolean;
  questions: AdminQuizQuestion[];
  createdAt: string;
  updatedAt: string;
}

export interface QuizCorrectionItem {
  questionId: string;
  prompt: string;
  options: string[];
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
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

export interface CurrencyOption {
  code: string;
  label: string;
  symbol: string;
}

export interface ConversionResult {
  from: string;
  to: string;
  amount: number;
  rate: number;
  convertedAmount: number;
  updatedAtUtc: string;
  source: string;
}

export interface MemberCourseLesson {
  id: string;
  title: string;
  durationLabel?: string;
  completed: boolean;
  content: string;
  videoUrl?: string;
}

export interface MemberCourse {
  id: string;
  title: string;
  description: string;
  category: string;
  imageUrl?: string;
  linkedProductId?: string;
  isFree: boolean;
  hasAccess: boolean;
  totalLessons: number;
  completedCount: number;
  percent: number;
  completed: boolean;
  lastLessonId: string | null;
  startedAt: string | null;
  completedAt: string | null;
  history: Array<{ lessonId: string; lessonTitle: string; completedAt: string }>;
  modules: Array<{ id: string; title: string; lessons: MemberCourseLesson[] }>;
}

export interface AdminCourseLesson {
  id?: string;
  title: string;
  durationLabel?: string;
  content: string;
  videoUrl?: string;
}

export interface AdminCourseModule {
  id?: string;
  title: string;
  lessons: AdminCourseLesson[];
}

export interface AdminCourse {
  id: string;
  title: string;
  description: string;
  category: string;
  imageUrl?: string;
  linkedProductId?: string;
  isFree: boolean;
  published: boolean;
  modules: AdminCourseModule[];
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

export interface CourseProgressAdminRecord {
  userId: string;
  courseId: string;
  completedLessonIds: string[];
  lastLessonId?: string;
  startedAt: string;
  completedAt?: string;
  updatedAt: string;
}

export interface PublicEventItem {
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
  isPast: boolean;
  registrationsCount: number;
  isRegistered: boolean;
  registrationStatus: 'confirmed' | 'pending_payment' | null;
  joinUrl?: string;
}

export interface AdminEventItem {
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

export interface EventRegistrationRecord {
  id: string;
  eventId: string;
  userId?: string;
  fullName: string;
  email: string;
  phone?: string;
  status: 'confirmed' | 'pending_payment';
  createdAt: string;
  eventTitle?: string;
  startsAt?: string;
  speaker?: string;
  isFree?: boolean;
  priceFcfa?: number;
  joinUrl?: string;
}

export interface AssistantMessage {
  role: 'user' | 'assistant';
  text: string;
}

async function parseJsonOrThrow(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || `Erreur serveur (HTTP ${res.status}).`);
  }
  return data;
}

const adminHeaders = (adminEmail: string): HeadersInit => ({
  'Content-Type': 'application/json',
  'x-admin-email': adminEmail,
});

export const platformModulesService = {
  // Module 1 — Nouveautés
  async getNews(category?: string): Promise<NewsItem[]> {
    const qs = category ? `?category=${encodeURIComponent(category)}` : '';
    const res = await fetch(`/api/platform/news${qs}`);
    const data = await parseJsonOrThrow(res);
    return data.items || [];
  },
  async getNewsById(id: string): Promise<NewsItem> {
    const res = await fetch(`/api/platform/news/${encodeURIComponent(id)}`);
    const data = await parseJsonOrThrow(res);
    return data.item;
  },
  async getAdminNews(adminEmail: string): Promise<NewsItem[]> {
    const res = await fetch('/api/admin/platform/news', {
      headers: { 'x-admin-email': adminEmail },
    });
    const data = await parseJsonOrThrow(res);
    return data.items || [];
  },
  async saveAdminNews(adminEmail: string, payload: Partial<NewsItem>): Promise<NewsItem> {
    const res = await fetch('/api/admin/platform/news', {
      method: 'POST',
      headers: adminHeaders(adminEmail),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow(res);
    return data.item;
  },
  async deleteAdminNews(adminEmail: string, id: string): Promise<void> {
    const res = await fetch(`/api/admin/platform/news/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'x-admin-email': adminEmail },
    });
    await parseJsonOrThrow(res);
  },

  // Module 2 — Offres à la une
  async getFeaturedOffers(): Promise<FeaturedOfferItem[]> {
    const res = await fetch('/api/platform/featured-offers');
    const data = await parseJsonOrThrow(res);
    return data.items || [];
  },
  async getAdminFeaturedOffers(adminEmail: string): Promise<FeaturedOfferItem[]> {
    const res = await fetch('/api/admin/platform/featured-offers', {
      headers: { 'x-admin-email': adminEmail },
    });
    const data = await parseJsonOrThrow(res);
    return data.items || [];
  },
  async addFeaturedOffer(
    adminEmail: string,
    itemType: 'product' | 'service',
    itemId: string
  ): Promise<FeaturedOfferItem[]> {
    const res = await fetch('/api/admin/platform/featured-offers', {
      method: 'POST',
      headers: adminHeaders(adminEmail),
      body: JSON.stringify({ itemType, itemId, active: true }),
    });
    const data = await parseJsonOrThrow(res);
    return data.items || [];
  },
  async reorderFeaturedOffers(
    adminEmail: string,
    orderedRefIds: string[]
  ): Promise<FeaturedOfferItem[]> {
    const res = await fetch('/api/admin/platform/featured-offers/reorder', {
      method: 'PUT',
      headers: adminHeaders(adminEmail),
      body: JSON.stringify({ orderedRefIds }),
    });
    const data = await parseJsonOrThrow(res);
    return data.items || [];
  },
  async toggleFeaturedOffer(
    adminEmail: string,
    refId: string,
    active: boolean
  ): Promise<FeaturedOfferItem[]> {
    const res = await fetch(`/api/admin/platform/featured-offers/${encodeURIComponent(refId)}`, {
      method: 'PATCH',
      headers: adminHeaders(adminEmail),
      body: JSON.stringify({ active }),
    });
    const data = await parseJsonOrThrow(res);
    return data.items || [];
  },
  async deleteFeaturedOffer(adminEmail: string, refId: string): Promise<void> {
    const res = await fetch(`/api/admin/platform/featured-offers/${encodeURIComponent(refId)}`, {
      method: 'DELETE',
      headers: { 'x-admin-email': adminEmail },
    });
    await parseJsonOrThrow(res);
  },

  // Module 3 — Création IA gratuite (0 crédit DOCS)
  async getAiStatus(): Promise<boolean> {
    const res = await fetch('/api/platform/ai/status');
    const data = await res.json().catch(() => ({}));
    return Boolean(data?.configured);
  },
  async generateFreeCreation(payload: {
    toolId: FreeCreationToolId;
    context: string;
    tone?: string;
    senderName?: string;
    recipient?: string;
  }): Promise<{ title: string; content: string; toolLabel: string; docsCreditsUsed: number }> {
    const res = await fetch('/api/platform/ai/free-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res);
  },

  // Module 4 — Idées business
  async generateBusinessIdeas(inputs: {
    domain: string;
    budget: string;
    skills: string;
    country: string;
    goal: string;
  }): Promise<{ ideas: BusinessIdeaStructured[]; disclaimer: string }> {
    const res = await fetch('/api/platform/ai/business-ideas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(inputs),
    });
    return parseJsonOrThrow(res);
  },
  async getSavedBusinessIdeas(userId: string): Promise<SavedBusinessIdea[]> {
    const res = await fetch(`/api/platform/business-ideas?userId=${encodeURIComponent(userId)}`);
    const data = await parseJsonOrThrow(res);
    return data.items || [];
  },
  async saveBusinessIdea(
    userId: string,
    inputs: SavedBusinessIdea['inputs'],
    idea: BusinessIdeaStructured
  ): Promise<SavedBusinessIdea> {
    const res = await fetch('/api/platform/business-ideas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, inputs, idea }),
    });
    const data = await parseJsonOrThrow(res);
    return data.item;
  },
  async deleteSavedBusinessIdea(userId: string, id: string): Promise<void> {
    const res = await fetch(
      `/api/platform/business-ideas/${encodeURIComponent(id)}?userId=${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
    await parseJsonOrThrow(res);
  },

  // Module 5 — Tests & évaluations
  async getPublicQuizzes(category?: string): Promise<PublicQuiz[]> {
    const qs = category ? `?category=${encodeURIComponent(category)}` : '';
    const res = await fetch(`/api/platform/quizzes${qs}`);
    const data = await parseJsonOrThrow(res);
    return data.items || [];
  },
  async submitQuiz(payload: {
    quizId: string;
    answers: Record<string, number>;
    durationSeconds: number;
    userId?: string;
    userName?: string;
  }): Promise<{
    quizId: string;
    quizTitle: string;
    score: number;
    total: number;
    percent: number;
    corrections: QuizCorrectionItem[];
    savedAttempt: QuizAttempt | null;
  }> {
    const res = await fetch('/api/platform/quizzes/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res);
  },
  async getQuizAttempts(userId: string): Promise<QuizAttempt[]> {
    const res = await fetch(`/api/platform/quizzes/attempts?userId=${encodeURIComponent(userId)}`);
    const data = await parseJsonOrThrow(res);
    return data.items || [];
  },
  async getAdminQuizzes(adminEmail: string): Promise<AdminQuiz[]> {
    const res = await fetch('/api/admin/platform/quizzes', {
      headers: { 'x-admin-email': adminEmail },
    });
    const data = await parseJsonOrThrow(res);
    return data.items || [];
  },
  async saveAdminQuiz(adminEmail: string, payload: Partial<AdminQuiz>): Promise<AdminQuiz> {
    const res = await fetch('/api/admin/platform/quizzes', {
      method: 'POST',
      headers: adminHeaders(adminEmail),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow(res);
    return data.item;
  },
  async deleteAdminQuiz(adminEmail: string, id: string): Promise<void> {
    const res = await fetch(`/api/admin/platform/quizzes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'x-admin-email': adminEmail },
    });
    await parseJsonOrThrow(res);
  },

  // Module 6 — Convertisseur de devises
  async getCurrencies(): Promise<CurrencyOption[]> {
    const res = await fetch('/api/platform/currencies');
    const data = await parseJsonOrThrow(res);
    return data.currencies || [];
  },
  async convertCurrency(from: string, to: string, amount: number): Promise<ConversionResult> {
    const res = await fetch(
      `/api/platform/convert?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&amount=${encodeURIComponent(String(amount))}`
    );
    return parseJsonOrThrow(res);
  },

  // Module 7 — Formations & progression
  async getMemberCourses(userId: string): Promise<MemberCourse[]> {
    const res = await fetch(`/api/platform/courses?userId=${encodeURIComponent(userId)}`);
    const data = await parseJsonOrThrow(res);
    return data.items || [];
  },
  async toggleCourseLesson(
    userId: string,
    courseId: string,
    lessonId: string
  ): Promise<MemberCourse[]> {
    const res = await fetch('/api/platform/courses/toggle-lesson', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, courseId, lessonId }),
    });
    const data = await parseJsonOrThrow(res);
    return data.items || [];
  },
  async getAdminCoursesOverview(adminEmail: string): Promise<{
    courses: AdminCourse[];
    accessGrants: CourseAccessGrant[];
    progress: CourseProgressAdminRecord[];
  }> {
    const res = await fetch('/api/admin/platform/courses', {
      headers: { 'x-admin-email': adminEmail },
    });
    return parseJsonOrThrow(res);
  },
  async saveAdminCourse(adminEmail: string, payload: Partial<AdminCourse>): Promise<AdminCourse> {
    const res = await fetch('/api/admin/platform/courses', {
      method: 'POST',
      headers: adminHeaders(adminEmail),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow(res);
    return data.item;
  },
  async deleteAdminCourse(adminEmail: string, id: string): Promise<void> {
    const res = await fetch(`/api/admin/platform/courses/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'x-admin-email': adminEmail },
    });
    await parseJsonOrThrow(res);
  },
  async grantCourseAccess(
    adminEmail: string,
    payload: { courseId: string; userId: string; userEmail?: string }
  ): Promise<CourseAccessGrant> {
    const res = await fetch('/api/admin/platform/courses/grant', {
      method: 'POST',
      headers: adminHeaders(adminEmail),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow(res);
    return data.grant;
  },
  async revokeCourseAccess(adminEmail: string, grantId: string): Promise<void> {
    const res = await fetch(`/api/admin/platform/courses/grant/${encodeURIComponent(grantId)}`, {
      method: 'DELETE',
      headers: { 'x-admin-email': adminEmail },
    });
    await parseJsonOrThrow(res);
  },

  // Module 8 — Événements & webinaires
  async getPublicEvents(userId?: string, email?: string): Promise<{
    upcoming: PublicEventItem[];
    past: PublicEventItem[];
  }> {
    const params = new URLSearchParams();
    if (userId) params.set('userId', userId);
    if (email) params.set('email', email);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`/api/platform/events${qs}`);
    return parseJsonOrThrow(res);
  },
  async registerEvent(payload: {
    eventId: string;
    userId?: string;
    fullName: string;
    email: string;
    phone?: string;
  }): Promise<{
    registration: EventRegistrationRecord;
    alreadyRegistered: boolean;
    eventTitle: string;
    joinUrl?: string;
  }> {
    const res = await fetch('/api/platform/events/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res);
  },
  async getMyEventRegistrations(userId: string, email?: string): Promise<EventRegistrationRecord[]> {
    const params = new URLSearchParams();
    if (userId) params.set('userId', userId);
    if (email) params.set('email', email);
    const res = await fetch(`/api/platform/events/my?${params.toString()}`);
    const data = await parseJsonOrThrow(res);
    return data.items || [];
  },
  async getAdminEvents(adminEmail: string): Promise<{
    events: AdminEventItem[];
    registrations: EventRegistrationRecord[];
  }> {
    const res = await fetch('/api/admin/platform/events', {
      headers: { 'x-admin-email': adminEmail },
    });
    return parseJsonOrThrow(res);
  },
  async saveAdminEvent(adminEmail: string, payload: Partial<AdminEventItem>): Promise<AdminEventItem> {
    const res = await fetch('/api/admin/platform/events', {
      method: 'POST',
      headers: adminHeaders(adminEmail),
      body: JSON.stringify(payload),
    });
    const data = await parseJsonOrThrow(res);
    return data.item;
  },
  async deleteAdminEvent(adminEmail: string, id: string): Promise<void> {
    const res = await fetch(`/api/admin/platform/events/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'x-admin-email': adminEmail },
    });
    await parseJsonOrThrow(res);
  },
  async updateEventRegistrationStatus(
    adminEmail: string,
    regId: string,
    status: 'confirmed' | 'pending_payment'
  ): Promise<EventRegistrationRecord> {
    const res = await fetch(
      `/api/admin/platform/events/registrations/${encodeURIComponent(regId)}`,
      {
        method: 'PATCH',
        headers: adminHeaders(adminEmail),
        body: JSON.stringify({ status }),
      }
    );
    const data = await parseJsonOrThrow(res);
    return data.registration;
  },

  // Module 9 — Assistant intelligent SANDRINO
  async sendAssistantMessage(
    messages: AssistantMessage[]
  ): Promise<{ reply: string; checkedAtIso?: string; liveSourcesUsed?: number }> {
    const res = await fetch('/api/platform/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
    });
    return parseJsonOrThrow(res);
  },
};
