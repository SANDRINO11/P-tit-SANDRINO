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

export interface RetentionSummary {
  streak: {
    userId: string;
    activeDays: string[];
    currentStreak: number;
    longestStreak: number;
    weeklyKey: string;
    weeklyToolsUsed: number;
    weeklyTipsRead: number;
    weeklyVaultActions: number;
    weeklyPathSteps: number;
  };
  weeklyChallenge: {
    weekKey: string;
    progress: number;
    goal: number;
    completed: boolean;
    claimedCode: string | null;
    tasks: Array<{ id: string; label: string; done: boolean; href: string }>;
  };
  badges: RetentionBadge[];
  vaultSummary: {
    foldersCount: number;
    favoritesCount: number;
    organizedDocsCount: number;
  };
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

export interface GuidedPathItem {
  id: string;
  title: string;
  subtitle: string;
  durationLabel: string;
  category: string;
  steps: Array<{
    id: string;
    dayRange: string;
    title: string;
    description: string;
    ctaLabel: string;
    ctaHref: string;
  }>;
  completedStepIds: string[];
  percent: number;
  completed: boolean;
  certificate: { issuedAt: string; verificationCode: string } | null;
}

export const retentionService = {
  async getVault(userId: string): Promise<MemberVaultState | null> {
    if (!userId) return null;
    try {
      const res = await fetch(`/api/retention/vault?userId=${encodeURIComponent(userId)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        return json?.vault || null;
      }
    } catch {
      // ignore
    }
    return null;
  },

  async createFolder(userId: string, name: string): Promise<MemberVaultState> {
    const res = await fetch('/api/retention/vault/folders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, name }),
    });
    const json = await res.json();
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Impossible de créer le dossier.');
    return json.vault;
  },

  async deleteFolder(userId: string, folderId: string): Promise<MemberVaultState> {
    const res = await fetch(
      `/api/retention/vault/folders/${encodeURIComponent(folderId)}?userId=${encodeURIComponent(userId)}`,
      { method: 'DELETE' }
    );
    const json = await res.json();
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Impossible de supprimer le dossier.');
    return json.vault;
  },

  async assignDoc(userId: string, docId: string, folderId: string | null): Promise<MemberVaultState> {
    const res = await fetch('/api/retention/vault/assign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, docId, folderId }),
    });
    const json = await res.json();
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Impossible de déplacer le document.');
    return json.vault;
  },

  async toggleFavoriteTemplate(userId: string, templateId: string): Promise<MemberVaultState> {
    const res = await fetch('/api/retention/vault/favorites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, templateId }),
    });
    const json = await res.json();
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Impossible de mettre à jour vos favoris.');
    return json.vault;
  },

  async getSummary(userId: string): Promise<RetentionSummary | null> {
    if (!userId) return null;
    try {
      const res = await fetch(`/api/retention/summary?userId=${encodeURIComponent(userId)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        return json?.summary || null;
      }
    } catch {
      // ignore
    }
    return null;
  },

  async recordAction(userId: string, action: 'tool' | 'tip' | 'vault' | 'path'): Promise<void> {
    if (!userId) return;
    try {
      await fetch('/api/retention/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, action }),
      });
    } catch {
      // non-fatal
    }
  },

  async claimWeeklyReward(userId: string): Promise<{ code: string; discountPercent: number }> {
    const res = await fetch('/api/retention/weekly-reward', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    const json = await res.json();
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Récompense indisponible.');
    return { code: json.code, discountPercent: json.discountPercent };
  },

  async getCommunityPublic(): Promise<{ tips: CommunityTip[]; questions: CommunityQuestion[] }> {
    const res = await fetch('/api/retention/community', { cache: 'no-store' });
    if (!res.ok) return { tips: [], questions: [] };
    const json = await res.json();
    return { tips: json?.tips || [], questions: json?.questions || [] };
  },

  async submitQuestion(input: {
    authorName: string;
    authorUserId?: string;
    question: string;
  }): Promise<CommunityQuestion> {
    const res = await fetch('/api/retention/community/questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const json = await res.json();
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Impossible d’envoyer la question.');
    return json.question;
  },

  async getCommunityAdmin(adminEmail: string): Promise<{
    tips: CommunityTip[];
    questions: CommunityQuestion[];
  }> {
    const res = await fetch(
      `/api/admin/retention/community?adminEmail=${encodeURIComponent(adminEmail)}`,
      { cache: 'no-store' }
    );
    const json = await res.json();
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Accès refusé.');
    return { tips: json.tips || [], questions: json.questions || [] };
  },

  async saveTip(adminEmail: string, tip: Partial<CommunityTip>): Promise<CommunityTip> {
    const res = await fetch('/api/admin/retention/tips', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail, tip }),
    });
    const json = await res.json();
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Erreur lors de la sauvegarde.');
    return json.tip;
  },

  async deleteTip(adminEmail: string, id: string): Promise<void> {
    const res = await fetch(
      `/api/admin/retention/tips/${encodeURIComponent(id)}?adminEmail=${encodeURIComponent(adminEmail)}`,
      { method: 'DELETE' }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || 'Impossible de supprimer cette astuce.');
    }
  },

  async answerQuestion(
    adminEmail: string,
    id: string,
    answer: string,
    publish: boolean
  ): Promise<CommunityQuestion> {
    const res = await fetch('/api/admin/retention/questions/answer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail, id, answer, publish }),
    });
    const json = await res.json();
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Erreur lors de la réponse.');
    return json.question;
  },

  async deleteQuestion(adminEmail: string, id: string): Promise<void> {
    const res = await fetch(
      `/api/admin/retention/questions/${encodeURIComponent(id)}?adminEmail=${encodeURIComponent(adminEmail)}`,
      { method: 'DELETE' }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || 'Impossible de supprimer cette question.');
    }
  },

  async subscribeNewsletter(email: string, name?: string): Promise<{ added: boolean; email: string }> {
    const res = await fetch('/api/retention/newsletter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name }),
    });
    const json = await res.json();
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Impossible de vous inscrire.');
    return { added: json.added, email: json.email };
  },

  async listNewsletterAdmin(adminEmail: string): Promise<NewsletterSubscriber[]> {
    const res = await fetch(
      `/api/admin/retention/newsletter?adminEmail=${encodeURIComponent(adminEmail)}`,
      { cache: 'no-store' }
    );
    const json = await res.json();
    if (!res.ok || !json?.ok) return [];
    return json.items || [];
  },

  async deleteNewsletterAdmin(adminEmail: string, email: string): Promise<void> {
    const res = await fetch(
      `/api/admin/retention/newsletter?adminEmail=${encodeURIComponent(adminEmail)}&email=${encodeURIComponent(email)}`,
      { method: 'DELETE' }
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || 'Impossible de retirer cet inscrit.');
    }
  },

  async getPaths(userId: string): Promise<GuidedPathItem[]> {
    if (!userId) return [];
    const res = await fetch(`/api/retention/paths?userId=${encodeURIComponent(userId)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const json = await res.json();
    return json?.paths || [];
  },

  async togglePathStep(userId: string, pathId: string, stepId: string): Promise<GuidedPathItem[]> {
    const res = await fetch('/api/retention/paths/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, pathId, stepId }),
    });
    const json = await res.json();
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Mise à jour impossible.');
    return json.paths || [];
  },

  getPathCertificateUrl(userId: string, pathId: string, memberName: string): string {
    const qs = new URLSearchParams({ userId, pathId, memberName });
    return `/api/retention/paths/certificate?${qs.toString()}`;
  },
};
