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
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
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

export function isNetworkFetchError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '').toLowerCase();
  const name = String((err as any)?.name || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('fetch failed') ||
    msg.includes('networkerror') ||
    msg.includes('load failed') ||
    msg.includes('enotfound') ||
    msg.includes('err_name_not_resolved') ||
    msg.includes('aborted') ||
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
    const timer = setTimeout(() => controller.abort(), 5000);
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
  const msg = String(anyErr?.message || anyErr || '').trim();
  const lower = msg.toLowerCase();

  if (
    code === '42501' ||
    lower.includes('row-level security') ||
    lower.includes('permission denied') ||
    lower.includes('not authorized') ||
    lower.includes('jwt expired') ||
    lower.includes('invalid jwt') ||
    anyErr?.status === 401 ||
    anyErr?.status === 403
  ) {
    return `Impossible d'enregistrer ${contextLabel} dans la base Supabase : session expirée ou droits RLS insuffisants. Déconnectez-vous puis reconnectez-vous sur /login avec votre compte administrateur.`;
  }
  if (code === 'PGRST205' || code === '42P01' || lower.includes('does not exist')) {
    return `Table Supabase introuvable pour ${contextLabel}. Exécutez le fichier SQL de structure dans votre projet Supabase.`;
  }
  if (isNetworkFetchError(err)) {
    return `Connexion à Supabase impossible pour enregistrer ${contextLabel}. Vérifiez votre connexion internet et vos clés Vercel.`;
  }
  return msg || `Erreur Supabase lors de l'enregistrement de ${contextLabel}.`;
}

