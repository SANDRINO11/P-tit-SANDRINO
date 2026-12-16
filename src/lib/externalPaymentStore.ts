import { ensureSupabaseReady, isSupabaseAvailable, supabase } from './supabase';
import { sanitizeExternalPaymentUrl } from '../types/sandrino';

const EXTERNAL_LINKS_ROW_ID = 'external_payment_links';
const LOCAL_EXTERNAL_LINKS_KEY = 'sandrino_external_payment_links';

export interface ExternalPaymentLinksMap {
  products: Record<string, string>;
  plans: Record<string, string>;
}

function emptyLinksMap(): ExternalPaymentLinksMap {
  return { products: {}, plans: {} };
}

function sanitizeLinksRecord(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const safeUrl = sanitizeExternalPaymentUrl(val);
    if (key && safeUrl) {
      out[key] = safeUrl;
    }
  }
  return out;
}

export function readLocalExternalPaymentLinks(): ExternalPaymentLinksMap {
  try {
    const raw = localStorage.getItem(LOCAL_EXTERNAL_LINKS_KEY);
    if (!raw) return emptyLinksMap();
    const parsed = JSON.parse(raw);
    return {
      products: sanitizeLinksRecord(parsed?.products),
      plans: sanitizeLinksRecord(parsed?.plans),
    };
  } catch {
    return emptyLinksMap();
  }
}

export function writeLocalExternalPaymentLinks(map: ExternalPaymentLinksMap): void {
  try {
    localStorage.setItem(LOCAL_EXTERNAL_LINKS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchExternalPaymentLinks(): Promise<ExternalPaymentLinksMap> {
  const localFallback = readLocalExternalPaymentLinks();
  if (!isSupabaseAvailable()) return localFallback;

  try {
    const { data, error } = await supabase
      .from('payment_settings')
      .select('settings')
      .eq('id', EXTERNAL_LINKS_ROW_ID)
      .maybeSingle();

    if (!error && data?.settings) {
      const normalized: ExternalPaymentLinksMap = {
        products: sanitizeLinksRecord((data.settings as any).products),
        plans: sanitizeLinksRecord((data.settings as any).plans),
      };
      writeLocalExternalPaymentLinks(normalized);
      return normalized;
    }
  } catch {
    // ignore and return local cache
  }

  return localFallback;
}

export async function saveExternalPaymentLink(
  bucket: 'products' | 'plans',
  itemId: string,
  url: string | undefined,
  adminEmail = 'petitsandrino1@gmail.com'
): Promise<void> {
  if (!itemId) return;
  const safeUrl = sanitizeExternalPaymentUrl(url);
  const ready = await ensureSupabaseReady(true);

  if (ready && isSupabaseAvailable()) {
    const { data, error } = await supabase
      .from('payment_settings')
      .select('settings')
      .eq('id', EXTERNAL_LINKS_ROW_ID)
      .maybeSingle();

    // Never overwrite remote links if we could not verify the current remote row
    if (error) {
      return;
    }

    const remoteCurrent: ExternalPaymentLinksMap = data?.settings
      ? {
          products: sanitizeLinksRecord((data.settings as any).products),
          plans: sanitizeLinksRecord((data.settings as any).plans),
        }
      : emptyLinksMap();

    const nextBucket = { ...remoteCurrent[bucket] };
    if (safeUrl) {
      nextBucket[itemId] = safeUrl;
    } else {
      delete nextBucket[itemId];
    }

    const nextMap: ExternalPaymentLinksMap = {
      ...remoteCurrent,
      [bucket]: nextBucket,
    };
    writeLocalExternalPaymentLinks(nextMap);

    try {
      await supabase.from('payment_settings').upsert({
        id: EXTERNAL_LINKS_ROW_ID,
        settings: nextMap,
        updated_at: new Date().toISOString(),
        updated_by: adminEmail,
      });
    } catch {
      // non-fatal mirror
    }
    return;
  }

  const current = readLocalExternalPaymentLinks();
  const nextBucket = { ...current[bucket] };
  if (safeUrl) {
    nextBucket[itemId] = safeUrl;
  } else {
    delete nextBucket[itemId];
  }
  writeLocalExternalPaymentLinks({
    ...current,
    [bucket]: nextBucket,
  });
}
