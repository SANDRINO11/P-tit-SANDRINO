import {
  supabase,
  isSupabaseConfigured,
  isSupabaseAvailable,
  isNetworkFetchError,
  ensureSupabaseReady,
  formatSupabaseWriteError,
} from './supabase';
import {
  Product,
  ProductDigitalFile,
  PRODUCTS,
  sanitizeExternalPaymentUrl,
} from '../types/sandrino';
import {
  fetchExternalPaymentLinks,
  saveExternalPaymentLink,
} from './externalPaymentStore';

const LOCAL_PRODUCTS_KEY = 'sandrino_products_catalog';
const PRODUCTS_INIT_SETTINGS_ID = 'products_catalog_initialized';
const PRODUCTS_MEDIA_BUNDLES_ID = 'products_media_bundles';
const LOCAL_MEDIA_BUNDLES_KEY = 'sandrino_products_media_bundles';
const MAX_DIGITAL_FILE_BYTES = 50 * 1024 * 1024; // 50 Mo (limite standard Supabase Storage)

interface ProductMediaBundle {
  additionalImages?: string[];
  files?: ProductDigitalFile[];
  originalPrice?: number;
  previewMediaUrl?: string;
  certificateEnabled?: boolean;
  certificateTitle?: string;
}

function normalizeOptionalOriginalPrice(raw: unknown): number | undefined {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return Math.round(num);
}

function emitCatalogUpdate(): void {
  try {
    window.dispatchEvent(new CustomEvent('sandrino:catalog-updated'));
  } catch {
    // ignore
  }
}

function sanitizeStorageFileName(rawName: string, fallbackExt = 'pdf'): string {
  const trimmed = String(rawName || '').trim();
  const dotIdx = trimmed.lastIndexOf('.');
  const rawBase = dotIdx > 0 ? trimmed.slice(0, dotIdx) : trimmed;
  const rawExt = dotIdx > 0 ? trimmed.slice(dotIdx + 1) : fallbackExt;

  const safeBase =
    rawBase
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'fichier';

  const safeExt =
    rawExt
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 12) || fallbackExt;

  return `${safeBase}.${safeExt}`;
}

function sanitizeAdditionalImages(raw: unknown, primaryImage?: string): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  if (primaryImage) seen.add(primaryImage);
  const cleaned: string[] = [];
  for (const item of raw) {
    const val = String(item || '').trim();
    if (!val || seen.has(val)) continue;
    seen.add(val);
    cleaned.push(val);
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

function sanitizeDigitalFiles(raw: unknown): ProductDigitalFile[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const cleaned: ProductDigitalFile[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const f = raw[i] as any;
    if (!f || typeof f !== 'object') continue;
    const filePath = String(f.filePath || f.file_path || '').trim();
    const fileUrl = String(f.fileUrl || f.file_url || '').trim() || undefined;
    const fileName = String(f.fileName || f.file_name || '').trim() || `fichier-${i + 1}`;
    if (!filePath && !fileUrl) continue;
    const key = filePath || fileUrl || `${fileName}-${i}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push({
      id: String(f.id || `file-${i + 1}-${Date.now()}`),
      fileName,
      filePath: filePath || `products/${key}`,
      ...(fileUrl ? { fileUrl } : {}),
      ...(Number(f.fileSize || f.file_size) > 0
        ? { fileSize: Number(f.fileSize || f.file_size) }
        : {}),
      ...(f.mimeType || f.mime_type ? { mimeType: String(f.mimeType || f.mime_type) } : {}),
    });
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

function normalizeProductMediaFields(product: Product): Product {
  const additionalImages = sanitizeAdditionalImages(product.additionalImages, product.image);
  let files = sanitizeDigitalFiles(product.files);

  if (!files && (product.filePath || product.fileUrl || product.fileName)) {
    files = [
      {
        id: `file-primary-${product.id}`,
        fileName: product.fileName || `${product.name || 'ressource'}.pdf`,
        filePath: product.filePath || `products/${product.id}.pdf`,
        ...(product.fileUrl ? { fileUrl: product.fileUrl } : {}),
        ...(product.fileSize ? { fileSize: product.fileSize } : {}),
      },
    ];
  }

  const primaryFile = files?.[0];
  const originalPrice = normalizeOptionalOriginalPrice(product.originalPrice);
  const previewMediaUrl = sanitizeExternalPaymentUrl(product.previewMediaUrl);
  const certificateEnabled = Boolean(product.certificateEnabled);
  const certificateTitle = product.certificateTitle?.trim() || undefined;
  return {
    ...product,
    originalPrice,
    previewMediaUrl,
    certificateEnabled,
    certificateTitle,
    additionalImages,
    files,
    filePath: primaryFile?.filePath || product.filePath,
    fileUrl: primaryFile?.fileUrl || product.fileUrl,
    fileName: primaryFile?.fileName || product.fileName,
    fileSize: primaryFile?.fileSize ?? product.fileSize,
  };
}

function readLocalMediaBundles(): Record<string, ProductMediaBundle> {
  try {
    const raw = localStorage.getItem(LOCAL_MEDIA_BUNDLES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    }
  } catch {
    // ignore
  }
  return {};
}

function writeLocalMediaBundles(bundles: Record<string, ProductMediaBundle>): void {
  try {
    localStorage.setItem(LOCAL_MEDIA_BUNDLES_KEY, JSON.stringify(bundles));
  } catch {
    // ignore quota error
  }
}

async function fetchProductMediaBundles(): Promise<Record<string, ProductMediaBundle>> {
  const local = readLocalMediaBundles();
  if (!isSupabaseAvailable()) return local;
  try {
    const { data, error } = await supabase
      .from('payment_settings')
      .select('settings')
      .eq('id', PRODUCTS_MEDIA_BUNDLES_ID)
      .maybeSingle();
    if (!error && data?.settings && typeof data.settings === 'object') {
      const remote = data.settings as Record<string, ProductMediaBundle>;
      writeLocalMediaBundles(remote);
      return remote;
    }
  } catch {
    // fallback to local cache
  }
  return local;
}

async function saveProductMediaBundle(
  product: Product,
  adminEmail = 'petitsandrino1@gmail.com'
): Promise<void> {
  const normalized = normalizeProductMediaFields(product);
  const additionalImages = (normalized.additionalImages || []).filter(
    (img) => !img.startsWith('data:') || img.length < 40000
  );
  const files = (normalized.files || []).map((f) => ({
    id: f.id,
    fileName: f.fileName,
    filePath: f.filePath,
    ...(f.fileUrl && !f.fileUrl.startsWith('data:') ? { fileUrl: f.fileUrl } : {}),
    ...(f.fileSize ? { fileSize: f.fileSize } : {}),
    ...(f.mimeType ? { mimeType: f.mimeType } : {}),
  }));

  const originalPrice = normalized.originalPrice;
  const bundleEntry: ProductMediaBundle = {
    ...(additionalImages.length > 0 ? { additionalImages } : {}),
    ...(files.length > 0 ? { files } : {}),
    ...(originalPrice ? { originalPrice } : {}),
    ...(normalized.previewMediaUrl ? { previewMediaUrl: normalized.previewMediaUrl } : {}),
    ...(normalized.certificateEnabled ? { certificateEnabled: true } : {}),
    ...(normalized.certificateTitle ? { certificateTitle: normalized.certificateTitle } : {}),
  };
  const hasBundle = Object.keys(bundleEntry).length > 0;

  const currentLocal = readLocalMediaBundles();
  if (hasBundle) {
    currentLocal[product.id] = bundleEntry;
  } else {
    delete currentLocal[product.id];
  }
  writeLocalMediaBundles(currentLocal);

  if (!isSupabaseAvailable()) return;
  try {
    const { data, error } = await supabase
      .from('payment_settings')
      .select('settings')
      .eq('id', PRODUCTS_MEDIA_BUNDLES_ID)
      .maybeSingle();
    if (error) return;

    const remoteCurrent: Record<string, ProductMediaBundle> =
      data?.settings && typeof data.settings === 'object'
        ? { ...(data.settings as Record<string, ProductMediaBundle>) }
        : {};

    if (hasBundle) {
      remoteCurrent[product.id] = bundleEntry;
    } else {
      delete remoteCurrent[product.id];
    }

    writeLocalMediaBundles(remoteCurrent);
    const { error: upsertError } = await supabase.from('payment_settings').upsert({
      id: PRODUCTS_MEDIA_BUNDLES_ID,
      settings: remoteCurrent,
      updated_at: new Date().toISOString(),
      updated_by: adminEmail,
    });
    if (upsertError) {
      throw new Error(formatSupabaseWriteError(upsertError, 'les médias et options du produit'));
    }
  } catch (err) {
    if (hasBundle && err instanceof Error) {
      throw err;
    }
  }
}

async function removeProductMediaBundle(
  productId: string,
  adminEmail = 'petitsandrino1@gmail.com'
): Promise<void> {
  const currentLocal = readLocalMediaBundles();
  delete currentLocal[productId];
  writeLocalMediaBundles(currentLocal);

  if (!isSupabaseAvailable()) return;
  try {
    const { data, error } = await supabase
      .from('payment_settings')
      .select('settings')
      .eq('id', PRODUCTS_MEDIA_BUNDLES_ID)
      .maybeSingle();
    if (error || !data?.settings || typeof data.settings !== 'object') return;
    const next = { ...(data.settings as Record<string, ProductMediaBundle>) };
    delete next[productId];
    writeLocalMediaBundles(next);
    await supabase.from('payment_settings').upsert({
      id: PRODUCTS_MEDIA_BUNDLES_ID,
      settings: next,
      updated_at: new Date().toISOString(),
      updated_by: adminEmail,
    });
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
        return (parsed as Product[]).map(normalizeProductMediaFields);
      }
    }
  } catch {
    // ignore storage read error
  }
  return PRODUCTS;
}

function writeLocalProducts(items: Product[], emit = false): void {
  const normalized = items.map(normalizeProductMediaFields);
  try {
    localStorage.setItem(LOCAL_PRODUCTS_KEY, JSON.stringify(normalized));
    if (emit) emitCatalogUpdate();
  } catch {
    // Si le quota localStorage est dépassé (ex: images base64 volumineuses), alléger le cache local pour ne jamais conserver d'anciens produits supprimés
    try {
      const slim = normalized.map((p) => ({
        ...p,
        image:
          typeof p.image === 'string' && p.image.startsWith('data:') && p.image.length > 40000
            ? 'shop_banner'
            : p.image,
        additionalImages: p.additionalImages?.filter(
          (img) => !img.startsWith('data:') || img.length <= 25000
        ),
        files: p.files?.map((f) => ({
          ...f,
          fileUrl:
            typeof f.fileUrl === 'string' && f.fileUrl.startsWith('data:') && f.fileUrl.length > 30000
              ? undefined
              : f.fileUrl,
        })),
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

async function uploadToBucketWithRetry(
  bucket: string,
  storagePath: string,
  body: Blob | File,
  contentType: string
): Promise<{ error: any | null }> {
  const attempt = () =>
    supabase.storage.from(bucket).upload(storagePath, body, {
      upsert: true,
      contentType,
    });

  const retryDelays = [900, 2200];
  let lastResult = await attempt();
  if (!lastResult.error) return lastResult;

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
    if (!lastResult.error) return lastResult;
  }

  return lastResult;
}

function mapProductRow(
  p: any,
  externalLinks: Record<string, string>,
  mediaBundles: Record<string, ProductMediaBundle> = {}
): Product {
  const bundle = mediaBundles[p.id];
  const rowAdditionalImages = sanitizeAdditionalImages(p.additional_images, p.image);
  const rowFiles = sanitizeDigitalFiles(p.digital_files);

  return normalizeProductMediaFields({
    id: p.id,
    name: p.name,
    category: p.category || 'Guides pratiques',
    shortDescription: p.short_description || '',
    fullDescription: p.full_description || '',
    price: Number(p.price) || 0,
    originalPrice: normalizeOptionalOriginalPrice(p.original_price ?? bundle?.originalPrice),
    image: p.image || 'shop_banner',
    additionalImages: rowAdditionalImages || bundle?.additionalImages,
    format: p.format || 'PDF',
    whatWillYouLearn: Array.isArray(p.what_will_you_learn) ? p.what_will_you_learn : [],
    advantages: Array.isArray(p.advantages) ? p.advantages : [],
    fileUrl: p.file_url || undefined,
    filePath: p.file_path || undefined,
    fileName: p.file_name || undefined,
    fileSize: p.file_size ? Number(p.file_size) : undefined,
    files: rowFiles || bundle?.files,
    explanationVideoUrl: p.explanation_video_url || undefined,
    previewMediaUrl: sanitizeExternalPaymentUrl(bundle?.previewMediaUrl),
    certificateEnabled: Boolean(bundle?.certificateEnabled),
    certificateTitle: bundle?.certificateTitle || undefined,
    externalPaymentUrl: sanitizeExternalPaymentUrl(
      p.external_payment_url || externalLinks[p.id]
    ),
    previewPages: Array.isArray(p.preview_pages) ? p.preview_pages : undefined,
  });
}

function buildProductDbPayloads(product: Product) {
  const normalized = normalizeProductMediaFields(product);
  const basePayload = {
    id: normalized.id,
    name: normalized.name,
    category: normalized.category,
    short_description: normalized.shortDescription,
    full_description: normalized.fullDescription,
    price: normalized.price,
    image: normalized.image,
    format: normalized.format,
    what_will_you_learn: normalized.whatWillYouLearn,
    advantages: normalized.advantages,
    file_url: normalized.fileUrl || null,
    file_path: normalized.filePath || null,
    file_name: normalized.fileName || null,
    file_size: normalized.fileSize || null,
    updated_at: new Date().toISOString(),
  };
  const midPayload = {
    ...basePayload,
    explanation_video_url: normalized.explanationVideoUrl || null,
    external_payment_url: normalized.externalPaymentUrl || null,
    preview_pages: normalized.previewPages || [],
  };
  const fullPayload = {
    ...midPayload,
    original_price: normalized.originalPrice || null,
    additional_images: normalized.additionalImages || [],
    digital_files: normalized.files || [],
  };
  return { basePayload, midPayload, fullPayload };
}

async function upsertProductRowsToSupabase(items: Product[]): Promise<void> {
  if (items.length === 0) return;
  const payloads = items.map(buildProductDbPayloads);
  const { error } = await supabase.from('products').upsert(payloads.map((p) => p.fullPayload));
  if (error) {
    const msg = String(error.message || '').toLowerCase();
    const isMissingNewCols =
      error.code === '42703' ||
      error.code === 'PGRST204' ||
      msg.includes('additional_images') ||
      msg.includes('digital_files') ||
      msg.includes('original_price');

    if (isMissingNewCols) {
      const retryMid = await supabase
        .from('products')
        .upsert(payloads.map((p) => p.midPayload));
      if (!retryMid.error) return;

      const midMsg = String(retryMid.error.message || '').toLowerCase();
      const isMissingMidCols =
        retryMid.error.code === '42703' ||
        retryMid.error.code === 'PGRST204' ||
        midMsg.includes('explanation_video_url') ||
        midMsg.includes('external_payment_url') ||
        midMsg.includes('preview_pages');

      if (isMissingMidCols) {
        const retryBase = await supabase
          .from('products')
          .upsert(payloads.map((p) => p.basePayload));
        if (retryBase.error) {
          throw new Error(formatSupabaseWriteError(retryBase.error, 'ce produit'));
        }
        return;
      }
      throw new Error(formatSupabaseWriteError(retryMid.error, 'ce produit'));
    }

    const isMissingMidCols =
      msg.includes('explanation_video_url') ||
      msg.includes('external_payment_url') ||
      msg.includes('preview_pages');
    if (isMissingMidCols) {
      const retryBase = await supabase
        .from('products')
        .upsert(payloads.map((p) => p.basePayload));
      if (retryBase.error) {
        throw new Error(formatSupabaseWriteError(retryBase.error, 'ce produit'));
      }
      return;
    }

    throw new Error(formatSupabaseWriteError(error, 'ce produit'));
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
        const [{ data, error }, { data: initRow }, extraLinks, mediaBundles] = await Promise.all([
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
          fetchProductMediaBundles(),
        ]);

        const initialized = Boolean((initRow?.settings as any)?.initialized);
        if (!error && Array.isArray(data) && (data.length > 0 || initialized)) {
          const mapped = data.map((p: any) =>
            mapProductRow(p, extraLinks.products, mediaBundles)
          );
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
          const normalized = (json.items as Product[]).map(normalizeProductMediaFields);
          writeLocalProducts(normalized);
          return normalized;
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
      throw new Error('L’image dépasse la limite de 10 Mo.');
    }

    const { blob, dataUrl } = await compressImageForUpload(file, 1600, 0.86);
    const ready = await ensureSupabaseReady(true);
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const path = `covers/${productId}-${uniqueSuffix}.jpg`;

    if (ready && isSupabaseAvailable()) {
      const { error: uploadErr } = await uploadToBucketWithRetry(
        'product-covers',
        path,
        blob,
        'image/jpeg'
      );

      if (uploadErr) {
        throw new Error(formatSupabaseWriteError(uploadErr, "l'envoi de l'image"));
      }

      const { data } = supabase.storage.from('product-covers').getPublicUrl(path);
      if (data?.publicUrl) {
        return data.publicUrl;
      }
    }

    return dataUrl;
  },

  async uploadProductFile(file: File, productId: string): Promise<ProductDigitalFile> {
    if (file.size > MAX_DIGITAL_FILE_BYTES) {
      throw new Error(
        `Le fichier « ${file.name} » (${(file.size / (1024 * 1024)).toFixed(
          1
        )} Mo) dépasse la limite de 50 Mo autorisée.`
      );
    }

    const ready = await ensureSupabaseReady(true);
    const safeFileName = sanitizeStorageFileName(file.name, 'pdf');
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const storagePath = `products/${productId}/${uniqueSuffix}-${safeFileName}`;
    const fileId = `file-${uniqueSuffix}`;
    const mimeType = file.type || 'application/octet-stream';

    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(
        formatSupabaseWriteError(
          new Error('Failed to fetch'),
          `le téléversement de « ${file.name} »`
        )
      );
    }

    if (ready && isSupabaseAvailable()) {
      const { error: uploadErr } = await uploadToBucketWithRetry(
        'digital-products',
        storagePath,
        file,
        mimeType
      );

      if (uploadErr) {
        throw new Error(
          formatSupabaseWriteError(uploadErr, `le téléversement de « ${file.name} »`)
        );
      }

      return {
        id: fileId,
        filePath: storagePath,
        fileName: file.name,
        fileSize: file.size,
        mimeType,
      };
    }

    let localDataUrl: string | undefined;
    if (file.size <= 2.5 * 1024 * 1024) {
      localDataUrl = await fileToDataUrl(file);
    }

    return {
      id: fileId,
      filePath: storagePath,
      fileUrl: localDataUrl,
      fileName: file.name,
      fileSize: file.size,
      mimeType,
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
    const { blob, dataUrl } = await compressImageForUpload(file, 1600, 0.86);
    const ready = await ensureSupabaseReady(true);
    const path = `previews/${productId}-page${pageNumber}-${Date.now()}.jpg`;

    if (ready && isSupabaseAvailable()) {
      const { error: uploadErr } = await uploadToBucketWithRetry(
        'product-covers',
        path,
        blob,
        'image/jpeg'
      );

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
    const cleanProduct = normalizeProductMediaFields({
      ...product,
      externalPaymentUrl: sanitizeExternalPaymentUrl(product.externalPaymentUrl),
    });
    const ready = await ensureSupabaseReady(true);

    if (isSupabaseConfigured && (!ready || !isSupabaseAvailable())) {
      throw new Error(formatSupabaseWriteError(new Error('Failed to fetch'), 'ce produit'));
    }

    if (ready && isSupabaseAvailable()) {
      await ensureProductsSeededInSupabase();
      await upsertProductRowsToSupabase([cleanProduct]);
      await Promise.all([
        saveExternalPaymentLink(
          'products',
          cleanProduct.id,
          cleanProduct.externalPaymentUrl,
          adminEmail
        ),
        saveProductMediaBundle(cleanProduct, adminEmail),
      ]);
      await markProductsInitialized(adminEmail);

      // Refresh local & server cache from the authoritative Supabase list so nothing is dropped
      try {
        const [{ data, error }, extraLinks, mediaBundles] = await Promise.all([
          supabase.from('products').select('*').order('created_at', { ascending: false }),
          fetchExternalPaymentLinks(),
          fetchProductMediaBundles(),
        ]);
        if (!error && Array.isArray(data)) {
          const authoritative = data.map((p: any) =>
            mapProductRow(p, extraLinks.products, mediaBundles)
          );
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
      await Promise.all([
        saveExternalPaymentLink('products', productId, undefined, adminEmail),
        removeProductMediaBundle(productId, adminEmail),
      ]);
      await markProductsInitialized(adminEmail);

      try {
        const [{ data, error: listErr }, extraLinks, mediaBundles] = await Promise.all([
          supabase.from('products').select('*').order('created_at', { ascending: false }),
          fetchExternalPaymentLinks(),
          fetchProductMediaBundles(),
        ]);
        if (!listErr && Array.isArray(data)) {
          const authoritative = data.map((p: any) =>
            mapProductRow(p, extraLinks.products, mediaBundles)
          );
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

