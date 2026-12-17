import {
  supabase,
  isSupabaseConfigured,
  isSupabaseAvailable,
  ensureSupabaseReady,
  formatSupabaseWriteError,
} from './supabase';
import { Product, PRODUCTS, sanitizeExternalPaymentUrl } from '../types/sandrino';
import {
  fetchExternalPaymentLinks,
  saveExternalPaymentLink,
} from './externalPaymentStore';

const LOCAL_PRODUCTS_KEY = 'sandrino_products_catalog';

function emitCatalogUpdate(): void {
  try {
    window.dispatchEvent(new CustomEvent('sandrino:catalog-updated'));
  } catch {
    // ignore
  }
}

function readLocalProducts(): Product[] {
  try {
    const raw = localStorage.getItem(LOCAL_PRODUCTS_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as Product[];
      }
    }
  } catch {
    // ignore storage read error
  }
  return PRODUCTS;
}

function writeLocalProducts(items: Product[], emit = false): void {
  try {
    localStorage.setItem(LOCAL_PRODUCTS_KEY, JSON.stringify(items));
    if (emit) emitCatalogUpdate();
  } catch {
    // Si le quota localStorage est dépassé (ex: images base64 volumineuses), alléger le cache local pour ne jamais conserver d'anciens produits supprimés
    try {
      const slim = items.map((p) => ({
        ...p,
        image:
          typeof p.image === 'string' && p.image.startsWith('data:') && p.image.length > 40000
            ? 'shop_banner'
            : p.image,
        previewPages: p.previewPages?.map((pg) => ({
          ...pg,
          imageUrl:
            typeof pg.imageUrl === 'string' && pg.imageUrl.startsWith('data:') && pg.imageUrl.length > 30000
              ? undefined
              : pg.imageUrl,
        })),
      }));
      localStorage.setItem(LOCAL_PRODUCTS_KEY, JSON.stringify(slim));
      if (emit) emitCatalogUpdate();
    } catch {
      try {
        localStorage.removeItem(LOCAL_PRODUCTS_KEY);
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
    reader.onerror = () => reject(new Error('Impossible de lire le fichier.'));
    reader.readAsDataURL(file);
  });
}

async function compressImageForUpload(
  file: File,
  maxDim = 960,
  quality = 0.82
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

async function syncProductsToServer(items: Product[], adminEmail?: string): Promise<void> {
  try {
    await fetch('/api/products', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items, adminEmail }),
    });
  } catch {
    // ignore offline/network errors
  }
}

const PRODUCTS_INIT_SETTINGS_ID = 'products_catalog_initialized';

function mapProductRow(p: any, externalLinks: Record<string, string>): Product {
  return {
    id: p.id,
    name: p.name,
    category: p.category || 'Guides pratiques',
    shortDescription: p.short_description || '',
    fullDescription: p.full_description || '',
    price: Number(p.price) || 0,
    image: p.image || 'shop_banner',
    format: p.format || 'PDF',
    whatWillYouLearn: Array.isArray(p.what_will_you_learn) ? p.what_will_you_learn : [],
    advantages: Array.isArray(p.advantages) ? p.advantages : [],
    fileUrl: p.file_url || undefined,
    filePath: p.file_path || undefined,
    fileName: p.file_name || undefined,
    fileSize: p.file_size ? Number(p.file_size) : undefined,
    explanationVideoUrl: p.explanation_video_url || undefined,
    externalPaymentUrl: sanitizeExternalPaymentUrl(
      p.external_payment_url || externalLinks[p.id]
    ),
    previewPages: Array.isArray(p.preview_pages) ? p.preview_pages : undefined,
  };
}

function buildProductDbPayloads(product: Product) {
  const basePayload = {
    id: product.id,
    name: product.name,
    category: product.category,
    short_description: product.shortDescription,
    full_description: product.fullDescription,
    price: product.price,
    image: product.image,
    format: product.format,
    what_will_you_learn: product.whatWillYouLearn,
    advantages: product.advantages,
    file_url: product.fileUrl || null,
    file_path: product.filePath || null,
    file_name: product.fileName || null,
    file_size: product.fileSize || null,
    updated_at: new Date().toISOString(),
  };
  const fullPayload = {
    ...basePayload,
    explanation_video_url: product.explanationVideoUrl || null,
    external_payment_url: product.externalPaymentUrl || null,
    preview_pages: product.previewPages || [],
  };
  return { basePayload, fullPayload };
}

async function upsertProductRowsToSupabase(items: Product[]): Promise<void> {
  if (items.length === 0) return;
  const payloads = items.map(buildProductDbPayloads);
  const { error } = await supabase.from('products').upsert(payloads.map((p) => p.fullPayload));
  if (error) {
    const msg = String(error.message || '').toLowerCase();
    const isMissingOptionalCol =
      error.code === '42703' ||
      error.code === 'PGRST204' ||
      msg.includes('explanation_video_url') ||
      msg.includes('external_payment_url') ||
      msg.includes('preview_pages');
    if (isMissingOptionalCol) {
      const retry = await supabase.from('products').upsert(payloads.map((p) => p.basePayload));
      if (retry.error) {
        throw new Error(formatSupabaseWriteError(retry.error, 'ce produit'));
      }
    } else {
      throw new Error(formatSupabaseWriteError(error, 'ce produit'));
    }
  }
}

async function recoverPreSupabaseProducts(): Promise<Product[]> {
  const merged = new Map<string, Product>();
  try {
    const res = await fetch('/api/products', { cache: 'no-store' });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.items)) {
        (json.items as Product[]).forEach((p) => {
          if (p?.id) merged.set(p.id, p);
        });
      }
    }
  } catch {
    // ignore offline errors
  }
  readLocalProducts().forEach((p) => {
    if (p?.id && !merged.has(p.id)) merged.set(p.id, p);
  });
  PRODUCTS.forEach((p) => {
    if (p?.id && !merged.has(p.id)) merged.set(p.id, p);
  });
  return Array.from(merged.values());
}

async function ensureProductsSeededInSupabase(excludeProductId?: string): Promise<void> {
  if (!isSupabaseAvailable()) return;

  const [{ data: existingRows, error: listErr }, { data: initRow, error: initErr }] =
    await Promise.all([
      supabase.from('products').select('id'),
      supabase
        .from('payment_settings')
        .select('settings')
        .eq('id', PRODUCTS_INIT_SETTINGS_ID)
        .maybeSingle(),
    ]);

  if (listErr) {
    throw new Error(formatSupabaseWriteError(listErr, 'le catalogue produits'));
  }
  if (initErr) {
    throw new Error(formatSupabaseWriteError(initErr, 'la configuration du catalogue produits'));
  }

  const initialized = Boolean((initRow?.settings as any)?.initialized);
  if (initialized) return;

  const existingIds = new Set((existingRows || []).map((r: any) => String(r.id)));
  const candidates = await recoverPreSupabaseProducts();
  const toSeed = candidates.filter(
    (p) => p?.id && p.id !== excludeProductId && !existingIds.has(p.id)
  );
  if (toSeed.length > 0) {
    await upsertProductRowsToSupabase(toSeed);
  }
}

async function markProductsInitialized(adminEmail: string): Promise<void> {
  try {
    await supabase.from('payment_settings').upsert({
      id: PRODUCTS_INIT_SETTINGS_ID,
      settings: { initialized: true },
      updated_at: new Date().toISOString(),
      updated_by: adminEmail,
    });
  } catch {
    // non-fatal
  }
}

export const productService = {
  getLocalProductsSync(): Product[] {
    return readLocalProducts();
  },

  async getAllProducts(): Promise<Product[]> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const [{ data, error }, { data: initRow }, extraLinks] = await Promise.all([
          supabase
            .from('products')
            .select('*')
            .order('created_at', { ascending: false }),
          supabase
            .from('payment_settings')
            .select('settings')
            .eq('id', PRODUCTS_INIT_SETTINGS_ID)
            .maybeSingle(),
          fetchExternalPaymentLinks(),
        ]);

        const initialized = Boolean((initRow?.settings as any)?.initialized);
        if (!error && Array.isArray(data) && (data.length > 0 || initialized)) {
          const mapped = data.map((p: any) => mapProductRow(p, extraLinks.products));
          writeLocalProducts(mapped);
          return mapped;
        }
      } catch {
        // fallback below
      }
    }

    try {
      const res = await fetch('/api/products', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.items) && json.items.length > 0) {
          writeLocalProducts(json.items);
          return json.items as Product[];
        }
      }
    } catch {
      // ignore and fall back below
    }

    return readLocalProducts();
  },

  async getProductById(id: string): Promise<Product | null> {
    const list = await this.getAllProducts();
    const direct = list.find((p) => p.id === id);
    if (direct) return direct;
    const normalizeSlug = (raw: string) =>
      String(raw || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    const targetSlug = normalizeSlug(id);
    return list.find((p) => normalizeSlug(p.name) === targetSlug) || null;
  },

  async uploadProductCover(file: File, productId: string): Promise<string> {
    if (file.size > 10 * 1024 * 1024) {
      throw new Error('L’image de couverture dépasse la limite de 10 Mo.');
    }

    const { blob, dataUrl } = await compressImageForUpload(file, 960, 0.82);
    const ready = await ensureSupabaseReady(true);
    const path = `covers/${productId}-${Date.now()}.jpg`;

    if (ready && isSupabaseAvailable()) {
      const { error: uploadErr } = await supabase.storage
        .from('product-covers')
        .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });

      if (uploadErr) {
        throw new Error(formatSupabaseWriteError(uploadErr, "l'envoi de l'image de couverture"));
      }

      const { data } = supabase.storage.from('product-covers').getPublicUrl(path);
      if (data?.publicUrl) {
        return data.publicUrl;
      }
    }

    return dataUrl;
  },

  async uploadProductFile(
    file: File,
    productId: string
  ): Promise<{ filePath: string; fileUrl?: string; fileName: string; fileSize: number }> {
    const ready = await ensureSupabaseReady(true);
    const ext = file.name.split('.').pop()?.toLowerCase() || 'pdf';
    const storagePath = `products/${productId}.${ext}`;

    if (ready && isSupabaseAvailable()) {
      const { error: uploadErr } = await supabase.storage
        .from('digital-products')
        .upload(storagePath, file, { upsert: true, contentType: file.type || undefined });

      if (uploadErr) {
        throw new Error(formatSupabaseWriteError(uploadErr, 'le téléversement du fichier numérique'));
      }

      return {
        filePath: storagePath,
        fileName: file.name,
        fileSize: file.size,
      };
    }

    let localDataUrl: string | undefined;
    if (file.size <= 2.5 * 1024 * 1024) {
      localDataUrl = await fileToDataUrl(file);
    }

    return {
      filePath: storagePath,
      fileUrl: localDataUrl,
      fileName: file.name,
      fileSize: file.size,
    };
  },

  async uploadProductPreviewImage(
    file: File,
    productId: string,
    pageNumber: 1 | 2 | 3
  ): Promise<string> {
    if (file.size > 10 * 1024 * 1024) {
      throw new Error("L'image de prévisualisation dépasse la limite de 10 Mo.");
    }
    const { blob, dataUrl } = await compressImageForUpload(file, 900, 0.8);
    const ready = await ensureSupabaseReady(true);
    const path = `previews/${productId}-page${pageNumber}-${Date.now()}.jpg`;

    if (ready && isSupabaseAvailable()) {
      const { error: uploadErr } = await supabase.storage
        .from('product-covers')
        .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });

      if (uploadErr) {
        throw new Error(formatSupabaseWriteError(uploadErr, "l'image d'aperçu"));
      }

      const { data } = supabase.storage.from('product-covers').getPublicUrl(path);
      if (data?.publicUrl) {
        return data.publicUrl;
      }
    }

    return dataUrl;
  },

  async saveProduct(product: Product, adminEmail = 'petitsandrino1@gmail.com'): Promise<Product> {
    const cleanProduct: Product = {
      ...product,
      externalPaymentUrl: sanitizeExternalPaymentUrl(product.externalPaymentUrl),
    };
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'ce produit'));
    }

    if (ready && isSupabaseAvailable()) {
      await ensureProductsSeededInSupabase();
      await upsertProductRowsToSupabase([cleanProduct]);
      await saveExternalPaymentLink(
        'products',
        cleanProduct.id,
        cleanProduct.externalPaymentUrl,
        adminEmail
      );
      await markProductsInitialized(adminEmail);

      // Refresh local & server cache from the authoritative Supabase list so nothing is dropped
      try {
        const [{ data, error }, extraLinks] = await Promise.all([
          supabase.from('products').select('*').order('created_at', { ascending: false }),
          fetchExternalPaymentLinks(),
        ]);
        if (!error && Array.isArray(data)) {
          const authoritative = data.map((p: any) => mapProductRow(p, extraLinks.products));
          writeLocalProducts(authoritative, true);
          syncProductsToServer(authoritative, adminEmail).catch(() => {});
          return authoritative.find((p) => p.id === cleanProduct.id) || cleanProduct;
        }
      } catch {
        // fallback cache update below
      }
    }

    const list = readLocalProducts();
    const index = list.findIndex((p) => p.id === cleanProduct.id);
    const updated =
      index >= 0
        ? list.map((p, idx) => (idx === index ? cleanProduct : p))
        : [cleanProduct, ...list];
    writeLocalProducts(updated, true);
    syncProductsToServer(updated, adminEmail).catch(() => {});

    return cleanProduct;
  },

  async deleteProduct(productId: string, adminEmail = 'petitsandrino1@gmail.com'): Promise<void> {
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la suppression de ce produit'));
    }

    if (ready && isSupabaseAvailable()) {
      await ensureProductsSeededInSupabase(productId);
      const { error } = await supabase.from('products').delete().eq('id', productId);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la suppression de ce produit'));
      }
      await saveExternalPaymentLink('products', productId, undefined, adminEmail);
      await markProductsInitialized(adminEmail);

      try {
        const [{ data, error: listErr }, extraLinks] = await Promise.all([
          supabase.from('products').select('*').order('created_at', { ascending: false }),
          fetchExternalPaymentLinks(),
        ]);
        if (!listErr && Array.isArray(data)) {
          const authoritative = data.map((p: any) => mapProductRow(p, extraLinks.products));
          writeLocalProducts(authoritative, true);
          syncProductsToServer(authoritative, adminEmail).catch(() => {});
          return;
        }
      } catch {
        // fallback cache update below
      }
    }

    const list = readLocalProducts().filter((p) => p.id !== productId);
    writeLocalProducts(list, true);
    syncProductsToServer(list, adminEmail).catch(() => {});
  },
};

