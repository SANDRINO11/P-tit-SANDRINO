import {
  supabase,
  isSupabaseConfigured,
  isSupabaseAvailable,
  ensureSupabaseReady,
  formatSupabaseWriteError,
} from './supabase';
import {
  DEFAULT_DOC_PRESENTATION_MODELS,
  DocPresentationModel,
} from '../types/sandrino';

const STORAGE_KEY = 'sandrino_doc_presentation_models';

function readLocalModels(): DocPresentationModel[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as DocPresentationModel[];
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_DOC_PRESENTATION_MODELS;
}

function writeLocalModels(models: DocPresentationModel[], emit = false): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(models));
    if (emit) {
      window.dispatchEvent(new CustomEvent('sandrino:doc-presentations-updated'));
    }
  } catch {
    // ignore
  }
}

export const docPresentationService = {
  getLocalModelsSync(): DocPresentationModel[] {
    return readLocalModels();
  },

  async listModels(): Promise<DocPresentationModel[]> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase
          .from('doc_presentation_models')
          .select('*')
          .order('sort_order', { ascending: true });

        if (!error && Array.isArray(data) && data.length > 0) {
          const mapped: DocPresentationModel[] = data.map((row: any) => ({
            id: row.id,
            family: row.family,
            name: row.name,
            description: row.description || '',
            layoutVariant: row.layout_variant,
            defaultFont: row.default_font || 'sans',
            defaultAccentColor: row.default_accent_color || '#0B1730',
            isActive: row.is_active !== false,
            sortOrder: Number(row.sort_order) || 1,
          }));
          writeLocalModels(mapped);
          return mapped;
        }
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch('/api/doc-presentations', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.models) && json.models.length > 0) {
          writeLocalModels(json.models);
          return json.models as DocPresentationModel[];
        }
      }
    } catch {
      // offline fallback
    }

    return readLocalModels();
  },

  async saveModels(
    models: DocPresentationModel[],
    adminEmail: string
  ): Promise<DocPresentationModel[]> {
    if (adminEmail.trim().toLowerCase() !== 'petitsandrino1@gmail.com') {
      throw new Error('Action réservée à l’administrateur SANDRINO.');
    }
    if (!Array.isArray(models) || models.length === 0) {
      throw new Error('Aucun modèle de présentation valide à enregistrer.');
    }

    const ready = await ensureSupabaseReady(true);
    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(
        formatSupabaseWriteError(new Error('Failed to fetch'), 'les modèles de présentation')
      );
    }
    if (ready && isSupabaseAvailable()) {
      const { data: existingRows, error: listErr } = await supabase
        .from('doc_presentation_models')
        .select('id');
      if (listErr) {
        throw new Error(formatSupabaseWriteError(listErr, 'les modèles de présentation'));
      }
      const incomingIds = new Set(models.map((m) => m.id));
      const existingIds = new Set((existingRows || []).map((r: any) => String(r.id)));
      const missingDefaults =
        existingIds.size === 0
          ? DEFAULT_DOC_PRESENTATION_MODELS.filter((m) => !incomingIds.has(m.id))
          : [];
      const toUpsert = [...models, ...missingDefaults];

      const { error } = await supabase.from('doc_presentation_models').upsert(
        toUpsert.map((m) => ({
          id: m.id,
          family: m.family,
          name: m.name,
          description: m.description,
          layout_variant: m.layoutVariant,
          default_font: m.defaultFont,
          default_accent_color: m.defaultAccentColor,
          is_active: m.isActive,
          sort_order: m.sortOrder,
          updated_at: new Date().toISOString(),
        }))
      );
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'les modèles de présentation'));
      }
    }

    let finalModels = models;
    try {
      const res = await fetch('/api/doc-presentations', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminEmail, models }),
      });

      if (res.status === 403) {
        throw new Error('Accès administrateur refusé.');
      }

      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.models)) {
          finalModels = json.models;
        }
      }
    } catch (err: any) {
      if (err?.message?.includes('Accès administrateur')) throw err;
    }

    writeLocalModels(finalModels, true);
    return finalModels;
  },
};

