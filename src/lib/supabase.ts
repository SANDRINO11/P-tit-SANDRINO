import { createClient } from '@supabase/supabase-js';

export function normalizeSupabaseUrl(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/^[\s"'`\u200B-\u200D\uFEFF]+|[\s"'`\u200B-\u200D\uFEFF]+$/g, '');
  if (!cleaned) return '';

  const lower = cleaned.toLowerCase();
  if (
    lower.includes('your-project-id.supabase.co') ||
    lower === 'placeholder' ||
    lower === 'https://placeholder.supabase.co'
  ) {
    return '';
  }

  // Si l'utilisateur a collé l'URL du tableau de bord (supabase.com/dashboard/project/<ref>)
  const dashboardMatch = cleaned.match(
    /(?:supabase\.com|app\.supabase\.com)\/(?:dashboard\/)?project\/([a-z0-9]{12,40})/i
  );
  if (dashboardMatch?.[1]) {
    return `https://${dashboardMatch[1]}.supabase.co`;
  }

  const withProtocol = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

export function normalizeSupabaseAnonKey(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/^[\s"'`\u200B-\u200D\uFEFF]+|[\s"'`\u200B-\u200D\uFEFF]+$/g, '')
    .replace(/^bearer\s+/i, '')
    .replace(/[\r\n\s]+/g, '');
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase();
  if (lower === 'placeholder' || lower.includes('your-anon-key')) {
    return '';
  }
  return cleaned;
}

let activeSupabaseUrl = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL);
let activeSupabaseAnonKey = normalizeSupabaseAnonKey(import.meta.env.VITE_SUPABASE_ANON_KEY);

export let isSupabaseConfigured = Boolean(activeSupabaseUrl && activeSupabaseAnonKey);

const fastFetch: typeof fetch = (input, init = {}) => {
  if (init.signal) {
    return fetch(input, init);
  }
  const url =
    typeof input === 'string'
      ? input
      : typeof Request !== 'undefined' && input instanceof Request
      ? input.url
      : String(input || '');
  const isStorageTransfer =
    url.includes('/storage/v1/object') ||
    url.includes('/storage/v1/upload') ||
    (typeof Blob !== 'undefined' && init.body instanceof Blob) ||
    (typeof FormData !== 'undefined' && init.body instanceof FormData);

  const timeoutMs = isStorageTransfer ? 180000 : 15000;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(input, { ...init, signal: controller.signal }).finally(() =>
    clearTimeout(timeout)
  );
};

export let supabase = createClient(
  activeSupabaseUrl || 'https://placeholder.supabase.co',
  activeSupabaseAnonKey || 'placeholder',
  {
    global: {
      fetch: fastFetch,
    },
  }
);

let supabaseOnline = isSupabaseConfigured;
let healthCheckPromise: Promise<boolean> | null = null;
let lastNegativeCheckAt = 0;
let runtimeHydrated = isSupabaseConfigured;

export function isSupabaseAvailable(): boolean {
  return isSupabaseConfigured && supabaseOnline;
}

export function markSupabaseOffline(): void {
  supabaseOnline = false;
}

function extractErrorMessage(err: unknown): string {
  const anyErr = err as any;
  return String(
    anyErr?.originalError?.message ||
      anyErr?.cause?.message ||
      anyErr?.message ||
      err ||
      ''
  ).trim();
}

export function isNetworkFetchError(err: unknown): boolean {
  const msg = extractErrorMessage(err).toLowerCase();
  const name = String((err as any)?.name || (err as any)?.originalError?.name || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('fetch failed') ||
    msg.includes('networkerror') ||
    msg.includes('load failed') ||
    msg.includes('enotfound') ||
    msg.includes('err_name_not_resolved') ||
    msg.includes('aborted') ||
    name === 'aborterror' ||
    name === 'authretryablefetcherror'
  );
}

export async function checkSupabaseHealth(forceRetry = false): Promise<boolean> {
  if (forceRetry) {
    healthCheckPromise = null;
    lastNegativeCheckAt = 0;
  }

  if (isSupabaseConfigured && activeSupabaseUrl && activeSupabaseAnonKey) {
    supabaseOnline = true;
    return true;
  }

  if (!forceRetry && lastNegativeCheckAt > 0 && Date.now() - lastNegativeCheckAt < 30_000) {
    return false;
  }

  if (!healthCheckPromise) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    healthCheckPromise = fetch('/api/supabase-status', {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          healthCheckPromise = null;
          lastNegativeCheckAt = Date.now();
          return { configured: false, reachable: false };
        }
        return res.json();
      })
      .then((json) => {
        const cleanUrl = normalizeSupabaseUrl(json?.publicConfig?.url);
        const cleanKey = normalizeSupabaseAnonKey(json?.publicConfig?.anonKey);
        if (json?.configured && cleanUrl && cleanKey) {
          activeSupabaseUrl = cleanUrl;
          activeSupabaseAnonKey = cleanKey;
          if (!runtimeHydrated) {
            supabase = createClient(activeSupabaseUrl, activeSupabaseAnonKey, {
              global: { fetch: fastFetch },
            });
            isSupabaseConfigured = true;
            runtimeHydrated = true;
          }
          supabaseOnline = true;
          lastNegativeCheckAt = 0;
          return true;
        }
        healthCheckPromise = null;
        lastNegativeCheckAt = Date.now();
        supabaseOnline = false;
        return false;
      })
      .catch(() => {
        healthCheckPromise = null;
        lastNegativeCheckAt = Date.now();
        supabaseOnline = false;
        return false;
      })
      .finally(() => clearTimeout(timer));
  }

  return healthCheckPromise;
}

export async function ensureSupabaseReady(forceRetry = false): Promise<boolean> {
  if (isSupabaseConfigured && activeSupabaseUrl && activeSupabaseAnonKey) {
    supabaseOnline = true;
    return true;
  }
  return await checkSupabaseHealth(forceRetry);
}

export async function hasActiveSupabaseSession(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    const { data } = await supabase.auth.getSession();
    return Boolean(data?.session?.access_token);
  } catch {
    return false;
  }
}

export function formatSupabaseWriteError(err: unknown, contextLabel = 'cet élément'): string {
  const anyErr = err as any;
  const code = String(anyErr?.code || '');
  const status = Number(anyErr?.statusCode || anyErr?.status || 0);
  const msg = extractErrorMessage(err);
  const lower = msg.toLowerCase();
  const errName = String(anyErr?.name || anyErr?.originalError?.name || '').toLowerCase();

  if (
    code === '42501' ||
    lower.includes('row-level security') ||
    lower.includes('permission denied') ||
    lower.includes('not authorized') ||
    lower.includes('jwt expired') ||
    lower.includes('invalid jwt') ||
    status === 401 ||
    status === 403
  ) {
    return `Impossible d'enregistrer ${contextLabel} dans la base Supabase : session expirée ou droits RLS insuffisants. Déconnectez-vous puis reconnectez-vous sur /login avec votre compte administrateur.`;
  }
  if (
    status === 413 ||
    lower.includes('payload too large') ||
    lower.includes('maximum allowed size') ||
    lower.includes('entity too large')
  ) {
    return `Le fichier dépasse la taille maximale autorisée par Supabase Storage (50 Mo max sur le plan standard). Compressez-le ou découpez-le puis réessayez.`;
  }
  if (lower.includes('bucket not found')) {
    return `Le dossier de stockage Supabase (bucket) est introuvable pour ${contextLabel}. Exécutez le script supabase-schema.sql dans Supabase.`;
  }
  if (lower.includes('mime type') && lower.includes('not supported')) {
    return `Ce type de fichier n'est pas autorisé dans le bucket Supabase. Exécutez la mise à jour de supabase-schema.sql ou utilisez un format PDF/ZIP.`;
  }
  if (code === 'PGRST205' || code === '42P01' || lower.includes('does not exist')) {
    return `Table Supabase introuvable pour ${contextLabel}. Exécutez le fichier SQL de structure dans votre projet Supabase.`;
  }
  if (lower.includes('aborted') || errName === 'aborterror' || lower.includes('timeout')) {
    return `Le transfert de ${contextLabel} a expiré (connexion lente ou fichier volumineux). Vérifiez votre réseau et réessayez.`;
  }
  if (isNetworkFetchError(err)) {
    return isSupabaseConfigured
      ? `Connexion réseau temporairement interrompue avec Supabase pour enregistrer ${contextLabel}. Vérifiez votre connexion internet (4G/Wi-Fi) et réessayez.`
      : `Configuration Supabase manquante pour enregistrer ${contextLabel}. Vérifiez vos variables d'environnement sur Vercel.`;
  }
  return msg || `Erreur Supabase lors de l'enregistrement de ${contextLabel}.`;
}

