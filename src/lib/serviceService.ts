import { supabase, isSupabaseAvailable } from './supabase';
import { Service, SERVICES } from '../types/sandrino';

const LOCAL_SERVICES_KEY = 'sandrino_services_catalog';
const LOCAL_SERVICES_CUSTOMIZED_KEY = 'sandrino_services_customized';

function emitCatalogUpdate(): void {
  try {
    window.dispatchEvent(new CustomEvent('sandrino:catalog-updated'));
  } catch {
    // ignore
  }
}

function readLocalServices(): Service[] {
  try {
    const raw = localStorage.getItem(LOCAL_SERVICES_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as Service[];
      }
    }
  } catch {
    // ignore
  }
  return SERVICES;
}

function writeLocalServices(items: Service[], markCustomized = false): void {
  try {
    localStorage.setItem(LOCAL_SERVICES_KEY, JSON.stringify(items));
    if (markCustomized) {
      localStorage.setItem(LOCAL_SERVICES_CUSTOMIZED_KEY, '1');
    }
    emitCatalogUpdate();
  } catch (err) {
    console.warn('Unable to store services in localStorage:', err);
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error("Impossible de lire l'image."));
    reader.readAsDataURL(file);
  });
}

async function compressCoverToDataUrl(file: File): Promise<string> {
  const rawUrl = await fileToDataUrl(file);
  if (!file.type.startsWith('image/')) return rawUrl;

  return await new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 960;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      try {
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      } catch {
        resolve(rawUrl);
      }
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

async function syncServicesToServer(items: Service[], adminEmail?: string): Promise<void> {
  try {
    await fetch('/api/services', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items, adminEmail }),
    });
  } catch {
    // ignore offline errors
  }
}

export const serviceService = {
  getLocalServicesSync(): Service[] {
    return readLocalServices();
  },

  async getAllServices(): Promise<Service[]> {
    const isCustomizedLocally = (() => {
      try {
        return localStorage.getItem(LOCAL_SERVICES_CUSTOMIZED_KEY) === '1';
      } catch {
        return false;
      }
    })();

    try {
      const res = await fetch('/api/services', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items)) {
          writeLocalServices(json.items);
          return json.items as Service[];
        }
      }
    } catch {
      // ignore and fall back below
    }

    if (isSupabaseAvailable() && !isCustomizedLocally) {
      try {
        const { data } = await supabase
          .from('payment_settings')
          .select('settings')
          .eq('id', 'services_catalog')
          .maybeSingle();

        if (data?.settings && Array.isArray(data.settings.items)) {
          writeLocalServices(data.settings.items);
          return data.settings.items as Service[];
        }
      } catch {
        // fallback below
      }
    }

    return readLocalServices();
  },

  async getServiceById(id: string): Promise<Service | null> {
    const list = await this.getAllServices();
    return list.find((s) => s.id === id) || null;
  },

  async uploadServiceCover(file: File, serviceId: string): Promise<string> {
    if (file.size > 10 * 1024 * 1024) {
      throw new Error('La couverture du service dépasse la limite de 10 Mo.');
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `services/${serviceId}-${Date.now()}.${ext}`;

    if (isSupabaseAvailable()) {
      try {
        const { error: uploadErr } = await supabase.storage
          .from('product-covers')
          .upload(path, file, { upsert: true });

        if (!uploadErr) {
          const { data } = supabase.storage.from('product-covers').getPublicUrl(path);
          if (data?.publicUrl) {
            return data.publicUrl;
          }
        }
      } catch {
        // fallback to compressed data URL
      }
    }

    return await compressCoverToDataUrl(file);
  },

  async saveService(service: Service, adminEmail = 'admin'): Promise<Service> {
    const current = readLocalServices();
    const exists = current.some((s) => s.id === service.id);
    const updated = exists
      ? current.map((s) => (s.id === service.id ? service : s))
      : [service, ...current];
    writeLocalServices(updated, true);

    await syncServicesToServer(updated, adminEmail);

    if (isSupabaseAvailable()) {
      try {
        await supabase.from('payment_settings').upsert({
          id: 'services_catalog',
          settings: { items: updated },
          updated_at: new Date().toISOString(),
          updated_by: adminEmail,
        });
      } catch {
        // non-fatal
      }
    }

    return service;
  },

  async deleteService(serviceId: string, adminEmail = 'admin'): Promise<void> {
    const updated = readLocalServices().filter((s) => s.id !== serviceId);
    writeLocalServices(updated, true);

    await syncServicesToServer(updated, adminEmail);

    if (isSupabaseAvailable()) {
      try {
        await supabase.from('payment_settings').upsert({
          id: 'services_catalog',
          settings: { items: updated },
          updated_at: new Date().toISOString(),
          updated_by: adminEmail,
        });
      } catch {
        // ignore
      }
    }
  },
};
