import { createClient } from '@supabase/supabase-js';

const envSupabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const envSupabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export let isSupabaseConfigured = Boolean(
  envSupabaseUrl &&
  envSupabaseAnonKey &&
  envSupabaseUrl !== 'https://your-project-id.supabase.co'
);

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
  envSupabaseUrl || 'https://placeholder.supabase.co',
  envSupabaseAnonKey || 'placeholder',
  {
    global: {
      fetch: fastFetch,
    },
  }
);

let supabaseOnline = isSupabaseConfigured;
let healthCheckPromise: Promise<boolean> | null = null;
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
  }

  if (!healthCheckPromise) {
    if (isSupabaseConfigured && envSupabaseUrl && envSupabaseAnonKey) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      healthCheckPromise = fetch(`${envSupabaseUrl}/auth/v1/health`, {
        headers: { apikey: envSupabaseAnonKey },
        signal: controller.signal,
      })
        .then((res) => {
          const ok = res.status < 500;
          supabaseOnline = ok;
          if (!ok) healthCheckPromise = null;
          return ok;
        })
        .catch(() => {
          supabaseOnline = true;
          healthCheckPromise = null;
          return true;
        })
        .finally(() => clearTimeout(timer));
    } else {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      healthCheckPromise = fetch('/api/supabase-status', {
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
      })
        .then(async (res) => {
          if (!res.ok) {
            healthCheckPromise = null;
            return { configured: false, reachable: false };
          }
          return res.json();
        })
        .then((json) => {
          if (
            !runtimeHydrated &&
            json?.configured &&
            json?.publicConfig?.url &&
            json?.publicConfig?.anonKey
          ) {
            supabase = createClient(json.publicConfig.url, json.publicConfig.anonKey, {
              global: { fetch: fastFetch },
            });
            isSupabaseConfigured = true;
            runtimeHydrated = true;
          }
          const ok = Boolean(json?.configured && json?.reachable);
          supabaseOnline = ok;
          if (!ok) healthCheckPromise = null;
          return ok;
        })
        .catch(() => {
          healthCheckPromise = null;
          supabaseOnline = false;
          return false;
        })
        .finally(() => clearTimeout(timer));
    }
  }

  return healthCheckPromise;
}

export async function ensureSupabaseReady(forceRetry = false): Promise<boolean> {
  if (!forceRetry && isSupabaseAvailable()) return true;
  if (forceRetry && isSupabaseConfigured) {
    supabaseOnline = true;
    return await checkSupabaseHealth(true);
  }
  return await checkSupabaseHealth(forceRetry);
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
    anyErr?.status === 401 ||
    anyErr?.status === 403
  ) {
    return `Impossible d'enregistrer ${contextLabel} dans la base Supabase : session administrateur expirée ou droits RLS insuffisants. Reconnectez-vous avec votre compte administrateur.`;
  }
  if (code === 'PGRST205' || code === '42P01' || lower.includes('does not exist')) {
    return `Table Supabase introuvable pour ${contextLabel}. Exécutez le fichier SQL de structure dans votre projet Supabase.`;
  }
  if (isNetworkFetchError(err)) {
    return `Connexion à Supabase impossible pour enregistrer ${contextLabel}. Vérifiez votre connexion internet et vos clés Vercel.`;
  }
  return msg || `Erreur Supabase lors de l'enregistrement de ${contextLabel}.`;
}

