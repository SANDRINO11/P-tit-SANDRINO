import {
  supabase,
  isSupabaseConfigured,
  isSupabaseAvailable,
  ensureSupabaseReady,
  formatSupabaseWriteError,
} from './supabase';
import {
  DEFAULT_DOCS_CATALOG,
  DocCategory,
  DocIconKey,
  DocTemplate,
  DocsCatalogData,
} from '../types/sandrino';

const LOCAL_DOCS_CATALOG_KEY = 'sandrino_docs_catalog';

export const DOC_ICON_OPTIONS: Array<{ key: DocIconKey; label: string }> = [
  { key: 'user-check', label: 'CV / Profil' },
  { key: 'sparkles', label: 'Motivation / IA' },
  { key: 'briefcase', label: 'Emploi / Carrière' },
  { key: 'mail', label: 'Lettre / Courrier' },
  { key: 'award', label: 'Recommandation / Félicitations' },
  { key: 'graduation-cap', label: 'Études / Stage / Bourse' },
  { key: 'trending-up', label: 'Business plan' },
  { key: 'megaphone', label: 'Plan marketing' },
  { key: 'receipt', label: 'Facture' },
  { key: 'calculator', label: 'Devis' },
  { key: 'file-check', label: 'Reçu / Validation' },
  { key: 'presentation', label: 'Présentation / Exposé' },
  { key: 'layers', label: 'Synthèse / Plan simplifié' },
  { key: 'clipboard', label: 'Demande / Projet' },
  { key: 'alert-circle', label: 'Réclamation' },
  { key: 'shield-check', label: 'Autorisation' },
  { key: 'calendar', label: 'Invitation' },
  { key: 'handshake', label: 'Partenariat' },
  { key: 'heart', label: 'Remerciement / Condoléances' },
  { key: 'book-open', label: 'Rapport / Biographie' },
  { key: 'file-text', label: 'Document standard' },
  { key: 'mic', label: 'Discours' },
  { key: 'user', label: 'Présentation personnelle' },
];

export function slugifyDocId(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function emitDocsCatalogUpdate(): void {
  try {
    window.dispatchEvent(new CustomEvent('sandrino:docs-catalog-updated'));
  } catch {
    // ignore
  }
}

function readLocalCatalog(): DocsCatalogData {
  try {
    const raw = localStorage.getItem(LOCAL_DOCS_CATALOG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        Array.isArray(parsed.categories) &&
        Array.isArray(parsed.templates)
      ) {
        return parsed as DocsCatalogData;
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_DOCS_CATALOG;
}

function writeLocalCatalog(catalog: DocsCatalogData, emit = false): void {
  try {
    localStorage.setItem(LOCAL_DOCS_CATALOG_KEY, JSON.stringify(catalog));
    if (emit) {
      emitDocsCatalogUpdate();
    }
  } catch (err) {
    console.warn('Unable to store docs catalog in localStorage:', err);
  }
}

async function syncCatalogToServer(
  catalog: DocsCatalogData,
  adminEmail: string
): Promise<void> {
  try {
    await fetch('/api/docs-catalog', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail, catalog }),
    });
  } catch {
    // non-fatal ephemeral cache sync
  }
}

async function syncCatalogToSupabase(catalog: DocsCatalogData, adminEmail: string): Promise<void> {
  const ready = await ensureSupabaseReady(true);
  if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
    throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'le catalogue SANDRINO DOCS'));
  }
  if (!ready || !isSupabaseAvailable()) return;
  const { error } = await supabase.from('payment_settings').upsert({
    id: 'docs_catalog',
    settings: catalog,
    updated_at: new Date().toISOString(),
    updated_by: adminEmail,
  });
  if (error) {
    throw new Error(formatSupabaseWriteError(error, 'le catalogue SANDRINO DOCS'));
  }
}

async function getAuthoritativeCatalogForMutation(): Promise<DocsCatalogData> {
  const ready = await ensureSupabaseReady(true);
  if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
    throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'le catalogue SANDRINO DOCS'));
  }

  if (ready && isSupabaseAvailable()) {
    const { data, error } = await supabase
      .from('payment_settings')
      .select('settings')
      .eq('id', 'docs_catalog')
      .maybeSingle();

    if (error) {
      throw new Error(formatSupabaseWriteError(error, 'le catalogue SANDRINO DOCS'));
    }

    const remote = data?.settings;
    if (
      remote &&
      Array.isArray((remote as any).categories) &&
      Array.isArray((remote as any).templates)
    ) {
      return remote as DocsCatalogData;
    }
  }

  try {
    const res = await fetch('/api/docs-catalog', { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      const catalog = json?.catalog;
      if (
        catalog &&
        Array.isArray(catalog.categories) &&
        Array.isArray(catalog.templates)
      ) {
        return catalog as DocsCatalogData;
      }
    }
  } catch {
    // ignore offline errors
  }

  return readLocalCatalog();
}

export const docsCatalogService = {
  getLocalCatalogSync(): DocsCatalogData {
    return readLocalCatalog();
  },

  getTemplateByIdSync(id: string): { template: DocTemplate | null; category: DocCategory | null } {
    const catalog = readLocalCatalog();
    const template = catalog.templates.find((t) => t.id === id) || null;
    const category = template
      ? catalog.categories.find((c) => c.id === template.categoryId) || null
      : null;
    return { template, category };
  },

  async getCatalog(): Promise<DocsCatalogData> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase
          .from('payment_settings')
          .select('settings')
          .eq('id', 'docs_catalog')
          .maybeSingle();

        const remote = data?.settings;
        if (
          !error &&
          remote &&
          Array.isArray(remote.categories) &&
          Array.isArray(remote.templates)
        ) {
          writeLocalCatalog(remote as DocsCatalogData, false);
          return remote as DocsCatalogData;
        }
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch('/api/docs-catalog', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const catalog = json?.catalog;
        if (
          catalog &&
          Array.isArray(catalog.categories) &&
          Array.isArray(catalog.templates)
        ) {
          writeLocalCatalog(catalog, false);
          return catalog as DocsCatalogData;
        }
      }
    } catch {
      // ignore and fall back below
    }

    return readLocalCatalog();
  },

  async getTemplateById(id: string): Promise<{ template: DocTemplate | null; category: DocCategory | null }> {
    const catalog = await this.getCatalog();
    const template = catalog.templates.find((t) => t.id === id) || null;
    const category = template
      ? catalog.categories.find((c) => c.id === template.categoryId) || null
      : null;
    return { template, category };
  },

  async saveFullCatalog(catalog: DocsCatalogData, adminEmail = 'petitsandrino1@gmail.com'): Promise<DocsCatalogData> {
    await syncCatalogToSupabase(catalog, adminEmail);
    writeLocalCatalog(catalog, true);
    syncCatalogToServer(catalog, adminEmail).catch(() => {});
    return catalog;
  },

  async saveTemplate(template: DocTemplate, adminEmail = 'petitsandrino1@gmail.com'): Promise<DocsCatalogData> {
    const current = await getAuthoritativeCatalogForMutation();
    const exists = current.templates.some((t) => t.id === template.id);
    const updatedTemplates = exists
      ? current.templates.map((t) => (t.id === template.id ? template : t))
      : [...current.templates, template];
    const next: DocsCatalogData = {
      ...current,
      templates: updatedTemplates,
    };
    return await this.saveFullCatalog(next, adminEmail);
  },

  async toggleTemplateActive(templateId: string, adminEmail = 'petitsandrino1@gmail.com'): Promise<DocsCatalogData> {
    const current = await getAuthoritativeCatalogForMutation();
    const next: DocsCatalogData = {
      ...current,
      templates: current.templates.map((t) =>
        t.id === templateId ? { ...t, isActive: !t.isActive } : t
      ),
    };
    return await this.saveFullCatalog(next, adminEmail);
  },

  async deleteTemplate(templateId: string, adminEmail = 'petitsandrino1@gmail.com'): Promise<DocsCatalogData> {
    const current = await getAuthoritativeCatalogForMutation();
    const next: DocsCatalogData = {
      ...current,
      templates: current.templates.filter((t) => t.id !== templateId),
    };
    return await this.saveFullCatalog(next, adminEmail);
  },

  async saveCategory(category: DocCategory, adminEmail = 'petitsandrino1@gmail.com'): Promise<DocsCatalogData> {
    const current = await getAuthoritativeCatalogForMutation();
    const exists = current.categories.some((c) => c.id === category.id);
    const updatedCategories = exists
      ? current.categories.map((c) => (c.id === category.id ? category : c))
      : [...current.categories, category];
    const next: DocsCatalogData = {
      ...current,
      categories: updatedCategories,
    };
    return await this.saveFullCatalog(next, adminEmail);
  },

  async deleteCategory(categoryId: string, adminEmail = 'petitsandrino1@gmail.com'): Promise<DocsCatalogData> {
    const current = await getAuthoritativeCatalogForMutation();
    const next: DocsCatalogData = {
      categories: current.categories.filter((c) => c.id !== categoryId),
      templates: current.templates.filter((t) => t.categoryId !== categoryId),
    };
    return await this.saveFullCatalog(next, adminEmail);
  },

  async resetToDefaults(adminEmail = 'petitsandrino1@gmail.com'): Promise<DocsCatalogData> {
    return await this.saveFullCatalog(DEFAULT_DOCS_CATALOG, adminEmail);
  },
};

