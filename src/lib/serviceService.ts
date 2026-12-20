import {
  supabase,
  isSupabaseConfigured,
  isSupabaseAvailable,
  isNetworkFetchError,
  ensureSupabaseReady,
  formatSupabaseWriteError,
} from './supabase';
import { Service, SERVICES, sanitizeExternalPaymentUrl } from '../types/sandrino';

const LOCAL_SERVICES_KEY = 'sandrino_services_catalog';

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

function writeLocalServices(items: Service[], emit = false): void {
  try {
    localStorage.setItem(LOCAL_SERVICES_KEY, JSON.stringify(items));
    if (emit) emitCatalogUpdate();
  } catch {
    try {
      const slim = items.map((s) => ({
        ...s,
        image:
          typeof s.image === 'string' && s.image.startsWith('data:') && s.image.length > 40000
            ? 'service_web_consulting'
            : s.image,
      }));
      localStorage.setItem(LOCAL_SERVICES_KEY, JSON.stringify(slim));
      if (emit) emitCatalogUpdate();
    } catch {
      try {
        localStorage.removeItem(LOCAL_SERVICES_KEY);
      } catch {
        // ignore
      }
      if (emit) emitCatalogUpdate();
    }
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

async function compressCoverForUpload(
  file: File,
  maxDim = 1600,
  quality = 0.86
): Promise<{ blob: Blob; dataUrl: string }> {
  const rawUrl = await fileToDataUrl(file);
  const looksLikeImage =
    !file.type ||
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);
  if (!looksLikeImage) {
    throw new Error('Format non supporté. Utilisez une image PNG, JPG ou WEBP.');
  }

  return await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (!width || !height) {
        reject(new Error("Dimensions de l'image invalides."));
        return;
      }
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ blob: file, dataUrl: rawUrl });
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      let dataUrl = rawUrl;
      try {
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      } catch {
        dataUrl = rawUrl;
      }
      canvas.toBlob(
        (blob) => {
          resolve({ blob: blob || file, dataUrl });
        },
        'image/jpeg',
        quality
      );
    };
    img.onerror = () =>
      reject(new Error('Impossible de décoder cette image. Essayez une photo JPG, PNG ou WEBP.'));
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

async function recoverPreSupabaseServices(): Promise<Service[]> {
  try {
    const res = await fetch('/api/services', { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.items) && json.items.length > 0) {
        return json.items as Service[];
      }
    }
  } catch {
    // ignore offline errors
  }
  const local = readLocalServices();
  return local.length > 0 ? local : SERVICES;
}

async function getAuthoritativeServicesForWrite(): Promise<Service[]> {
  if (isSupabaseAvailable()) {
    const { data, error } = await supabase
      .from('payment_settings')
      .select('settings')
      .eq('id', 'services_catalog')
      .maybeSingle();

    if (error) {
      throw new Error(formatSupabaseWriteError(error, 'le catalogue des services'));
    }

    if (data?.settings && Array.isArray((data.settings as any).items)) {
      return (data.settings as any).items as Service[];
    }

    // Row does not exist yet in Supabase: preserve any existing local/server services on first write
    return await recoverPreSupabaseServices();
  }

  return await recoverPreSupabaseServices();
}

export const serviceService = {
  getLocalServicesSync(): Service[] {
    return readLocalServices();
  },

  async getAllServices(): Promise<Service[]> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase
          .from('payment_settings')
          .select('settings')
          .eq('id', 'services_catalog')
          .maybeSingle();

        if (!error && data?.settings && Array.isArray((data.settings as any).items)) {
          const remoteItems = (data.settings as any).items as Service[];
          writeLocalServices(remoteItems);
          return remoteItems;
        }
        // If data === null (not yet seeded in Supabase), do NOT overwrite local/server cache with []
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch('/api/services', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items) && json.items.length > 0) {
          writeLocalServices(json.items);
          return json.items as Service[];
        }
      }
    } catch {
      // ignore and fall back below
    }

    return readLocalServices();
  },

  async getServiceById(id: string): Promise<Service | null> {
    const list = await this.getAllServices();
    const direct = list.find((s) => s.id === id);
    if (direct) return direct;
    const normalizeSlug = (raw: string) =>
      String(raw || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    const targetSlug = normalizeSlug(id);
    return list.find((s) => normalizeSlug(s.title) === targetSlug) || null;
  },

  async uploadServiceCover(file: File, serviceId: string): Promise<string> {
    if (file.size > 10 * 1024 * 1024) {
      throw new Error('La couverture du service dépasse la limite de 10 Mo.');
    }

    const { blob, dataUrl } = await compressCoverForUpload(file, 1600, 0.86);
    const ready = await ensureSupabaseReady(true);
    const path = `services/${serviceId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`;

    if (ready && isSupabaseAvailable()) {
      const attempt = () =>
        supabase.storage
          .from('product-covers')
          .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });

      let lastResult = await attempt();
      if (lastResult.error) {
        const retryDelays = [900, 2200];
        for (const delayMs of retryDelays) {
          const err = lastResult.error as any;
          const status = Number(err?.statusCode || err?.status || 0);
          const msg = String(err?.message || '').toLowerCase();
          const isTransient =
            isNetworkFetchError(err) ||
            status >= 500 ||
            msg.includes('aborted') ||
            msg.includes('timeout') ||
            msg.includes('unknownerror');
          if (!isTransient) break;
          await new Promise((r) => setTimeout(r, delayMs));
          await ensureSupabaseReady(true).catch(() => false);
          lastResult = await attempt();
          if (!lastResult.error) break;
        }
      }

      if (lastResult.error) {
        throw new Error(formatSupabaseWriteError(lastResult.error, 'la couverture du service'));
      }

      const { data } = supabase.storage.from('product-covers').getPublicUrl(path);
      if (data?.publicUrl) {
        return data.publicUrl;
      }
    }

    return dataUrl;
  },

  async saveService(service: Service, adminEmail = 'petitsandrino1@gmail.com'): Promise<Service> {
    const rawOriginalPrice = Number(service.originalPrice);
    const cleanOriginalPrice =
      Number.isFinite(rawOriginalPrice) && rawOriginalPrice > 0
        ? Math.round(rawOriginalPrice)
        : undefined;
    const cleanService: Service = {
      ...service,
      originalPrice: cleanOriginalPrice,
      externalPaymentUrl: sanitizeExternalPaymentUrl(service.externalPaymentUrl),
    };
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'ce service'));
    }

    const current = await getAuthoritativeServicesForWrite();
    const exists = current.some((s) => s.id === cleanService.id);
    const updated = exists
      ? current.map((s) => (s.id === cleanService.id ? cleanService : s))
      : [cleanService, ...current];

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase.from('payment_settings').upsert({
        id: 'services_catalog',
        settings: { items: updated },
        updated_at: new Date().toISOString(),
        updated_by: adminEmail,
      });
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'ce service'));
      }
    }

    writeLocalServices(updated, true);
    syncServicesToServer(updated, adminEmail).catch(() => {});

    return cleanService;
  },

  async deleteService(serviceId: string, adminEmail = 'petitsandrino1@gmail.com'): Promise<void> {
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la suppression de ce service'));
    }

    const current = await getAuthoritativeServicesForWrite();
    const updated = current.filter((s) => s.id !== serviceId);

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase.from('payment_settings').upsert({
        id: 'services_catalog',
        settings: { items: updated },
        updated_at: new Date().toISOString(),
        updated_by: adminEmail,
      });
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la suppression de ce service'));
      }
    }

    writeLocalServices(updated, true);
    syncServicesToServer(updated, adminEmail).catch(() => {});
  },
};

