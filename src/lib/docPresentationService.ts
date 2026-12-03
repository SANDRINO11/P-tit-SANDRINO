import { supabase, isSupabaseAvailable } from './supabase';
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

function writeLocalModels(models: DocPresentationModel[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(models));
    window.dispatchEvent(new CustomEvent('sandrino:doc-presentations-updated'));
  } catch {
    // ignore
  }
}

export const docPresentationService = {
  getLocalModelsSync(): DocPresentationModel[] {
    return readLocalModels();
  },

  async listModels(): Promise<DocPresentationModel[]> {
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

    if (isSupabaseAvailable()) {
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

    return readLocalModels();
  },

  async saveModels(
    models: DocPresentationModel[],
    adminEmail: string
  ): Promise<DocPresentationModel[]> {
    if (adminEmail.trim().toLowerCase() !== 'petitsandrino1@gmail.com') {
      throw new Error('Action réservée à l’administrateur SANDRINO.');
    }

    const res = await fetch('/api/doc-presentations', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminEmail, models }),
    });

    if (res.status === 403) {
      throw new Error('Accès administrateur refusé.');
    }

    let finalModels = models;
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.models)) {
        finalModels = json.models;
      }
    }

    writeLocalModels(finalModels);

    if (isSupabaseAvailable()) {
      try {
        await supabase.from('doc_presentation_models').upsert(
          finalModels.map((m) => ({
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
      } catch {
        // local + server already persisted
      }
    }

    return finalModels;
  },
};
