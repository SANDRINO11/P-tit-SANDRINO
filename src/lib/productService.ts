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

function writeLocalProducts(items: Product[]): void {
  try {
    localStorage.setItem(LOCAL_PRODUCTS_KEY, JSON.stringify(items));
    emitCatalogUpdate();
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
      emitCatalogUpdate();
    } catch {
      try {
        localStorage.removeItem(LOCAL_PRODUCTS_KEY);
      } catch {
        // ignore
      }
      emitCatalogUpdate();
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

export const productService = {
  getLocalProductsSync(): Product[] {
    return readLocalProducts();
  },

  async getAllProducts(): Promise<Product[]> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      try {
        const [{ data, error }, extraLinks] = await Promise.all([
          supabase
            .from('products')
            .select('*')
            .order('created_at', { ascending: false }),
          fetchExternalPaymentLinks(),
        ]);

        if (!error && Array.isArray(data)) {
          const mapped: Product[] = data.map((p: any) => ({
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
              p.external_payment_url || extraLinks.products[p.id]
            ),
            previewPages: Array.isArray(p.preview_pages) ? p.preview_pages : undefined,
          }));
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
        if (Array.isArray(json?.items)) {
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
    const ready = await ensureSupabaseReady();
    const path = `covers/${productId}-${Date.now()}.jpg`;

    if (ready && isSupabaseAvailable()) {
      try {
        const { error: uploadErr } = await supabase.storage
          .from('product-covers')
          .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });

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

    return dataUrl;
  },

  async uploadProductFile(
    file: File,
    productId: string
  ): Promise<{ filePath: string; fileUrl?: string; fileName: string; fileSize: number }> {
    const ready = await ensureSupabaseReady();
    const ext = file.name.split('.').pop()?.toLowerCase() || 'pdf';
    const storagePath = `products/${productId}.${ext}`;

    if (ready && isSupabaseAvailable()) {
      try {
        const { error: uploadErr } = await supabase.storage
          .from('digital-products')
          .upload(storagePath, file, { upsert: true, contentType: file.type || undefined });

        if (!uploadErr) {
          return {
            filePath: storagePath,
            fileName: file.name,
            fileSize: file.size,
          };
        }
      } catch {
        // fallback below if storage returns 403/offline
      }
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
    const ready = await ensureSupabaseReady();
    const path = `previews/${productId}-page${pageNumber}-${Date.now()}.jpg`;

    if (ready && isSupabaseAvailable()) {
      try {
        const { error: uploadErr } = await supabase.storage
          .from('product-covers')
          .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });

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
      const basePayload = {
        id: cleanProduct.id,
        name: cleanProduct.name,
        category: cleanProduct.category,
        short_description: cleanProduct.shortDescription,
        full_description: cleanProduct.fullDescription,
        price: cleanProduct.price,
        image: cleanProduct.image,
        format: cleanProduct.format,
        what_will_you_learn: cleanProduct.whatWillYouLearn,
        advantages: cleanProduct.advantages,
        file_url: cleanProduct.fileUrl || null,
        file_path: cleanProduct.filePath || null,
        file_name: cleanProduct.fileName || null,
        file_size: cleanProduct.fileSize || null,
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from('products').upsert({
        ...basePayload,
        explanation_video_url: cleanProduct.explanationVideoUrl || null,
        external_payment_url: cleanProduct.externalPaymentUrl || null,
        preview_pages: cleanProduct.previewPages || [],
      });
      if (error) {
        const msg = String(error.message || '').toLowerCase();
        const isMissingOptionalCol =
          error.code === '42703' ||
          error.code === 'PGRST204' ||
          msg.includes('explanation_video_url') ||
          msg.includes('external_payment_url') ||
          msg.includes('preview_pages');
        if (isMissingOptionalCol) {
          const retry = await supabase.from('products').upsert(basePayload);
          if (retry.error) {
            throw new Error(formatSupabaseWriteError(retry.error, 'ce produit'));
          }
        } else {
          throw new Error(formatSupabaseWriteError(error, 'ce produit'));
        }
      }

      await saveExternalPaymentLink(
        'products',
        cleanProduct.id,
        cleanProduct.externalPaymentUrl,
        adminEmail
      );
    }

    const list = readLocalProducts();
    const index = list.findIndex((p) => p.id === cleanProduct.id);
    const updated =
      index >= 0
        ? list.map((p, idx) => (idx === index ? cleanProduct : p))
        : [cleanProduct, ...list];
    writeLocalProducts(updated);
    syncProductsToServer(updated, adminEmail).catch(() => {});

    return cleanProduct;
  },

  async deleteProduct(productId: string, adminEmail = 'petitsandrino1@gmail.com'): Promise<void> {
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'la suppression de ce produit'));
    }

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase.from('products').delete().eq('id', productId);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la suppression de ce produit'));
      }
      await saveExternalPaymentLink('products', productId, undefined, adminEmail);
    }

    const list = readLocalProducts().filter((p) => p.id !== productId);
    writeLocalProducts(list);
    syncProductsToServer(list, adminEmail).catch(() => {});
  },
};

