import {
  supabase,
  isSupabaseAvailable,
  ensureSupabaseReady,
  formatSupabaseWriteError,
} from './supabase';
import { Product, PRODUCTS } from '../types/sandrino';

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
  } catch (err) {
    console.warn('Unable to store products in localStorage:', err);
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

async function compressCoverToDataUrl(file: File): Promise<string> {
  const rawUrl = await fileToDataUrl(file);
  const looksLikeImage =
    !file.type ||
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);
  if (!looksLikeImage) return rawUrl;

  return await new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 960;
      let { width, height } = img;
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
        resolve(rawUrl);
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      try {
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      } catch {
        resolve(rawUrl);
      }
    };
    img.onerror = () => resolve(rawUrl);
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

    // 1. Supabase est la source de vérité permanente (survive aux redémarrages Vercel)
    if (ready && isSupabaseAvailable()) {
      try {
        const { data, error } = await supabase
          .from('products')
          .select('*')
          .order('created_at', { ascending: false });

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
            previewPages: Array.isArray(p.preview_pages) ? p.preview_pages : undefined,
          }));
          writeLocalProducts(mapped);
          return mapped;
        }
      } catch {
        // fallback below
      }
    }

    // 2. Fallback vers l'API serveur si Supabase est indisponible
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

    const ready = await ensureSupabaseReady();
    const ext = (file.name.split('.').pop()?.toLowerCase() || 'jpg').replace(/[^a-z0-9]/g, '') || 'jpg';
    const path = `covers/${productId}-${Date.now()}.${ext}`;

    if (ready && isSupabaseAvailable()) {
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
          .upload(storagePath, file, { upsert: true });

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
    const ready = await ensureSupabaseReady();
    const ext = (file.name.split('.').pop()?.toLowerCase() || 'jpg').replace(/[^a-z0-9]/g, '') || 'jpg';
    const path = `previews/${productId}-page${pageNumber}-${Date.now()}.${ext}`;

    if (ready && isSupabaseAvailable()) {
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

  async saveProduct(product: Product, adminEmail = 'petitsandrino1@gmail.com'): Promise<Product> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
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
      const { error } = await supabase.from('products').upsert({
        ...basePayload,
        explanation_video_url: product.explanationVideoUrl || null,
        preview_pages: product.previewPages || [],
      });
      if (error) {
        const msg = String(error.message || '').toLowerCase();
        const isMissingOptionalCol =
          error.code === '42703' ||
          error.code === 'PGRST204' ||
          msg.includes('explanation_video_url') ||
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
    }

    const list = readLocalProducts();
    const index = list.findIndex((p) => p.id === product.id);
    const updated =
      index >= 0 ? list.map((p, idx) => (idx === index ? product : p)) : [product, ...list];
    writeLocalProducts(updated);
    await syncProductsToServer(updated, adminEmail);

    return product;
  },

  async deleteProduct(productId: string, adminEmail = 'petitsandrino1@gmail.com'): Promise<void> {
    const ready = await ensureSupabaseReady();

    if (ready && isSupabaseAvailable()) {
      const { error } = await supabase.from('products').delete().eq('id', productId);
      if (error) {
        throw new Error(formatSupabaseWriteError(error, 'la suppression de ce produit'));
      }
    }

    const list = readLocalProducts().filter((p) => p.id !== productId);
    writeLocalProducts(list);
    await syncProductsToServer(list, adminEmail);
  },
};

