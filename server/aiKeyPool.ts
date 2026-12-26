export interface NamedApiKey {
  provider: 'gemini' | 'groq';
  envName: string;
  key: string;
}

export function cleanEnvSecret(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .replace(/^[\s"'`\u200B-\u200D\uFEFF]+|[\s"'`\u200B-\u200D\uFEFF]+$/g, '')
    .replace(/^bearer\s+/i, '')
    .replace(/[\r\n]+/g, '')
    .trim();
}

const GEMINI_ENV_NAMES = [
  'GEMINI_API_KEY',
  'GEMINI_API_KEY_1',
  'GEMINI_API_KEY_2',
  'GEMINI_API_KEY_3',
  'GOOGLE_API_KEY',
];

const GROQ_ENV_NAMES = [
  'GROQ_API_KEY',
  'GROQ_API_KEY_1',
  'GROQ_API_KEY_2',
  'GROQ_API_KEY_3',
];

const PLACEHOLDER_KEYS = new Set(['MY_GEMINI_API_KEY', 'MY_GROQ_API_KEY']);

function collectKeys(provider: 'gemini' | 'groq', names: string[]): NamedApiKey[] {
  const seen = new Set<string>();
  const list: NamedApiKey[] = [];
  for (const envName of names) {
    const key = cleanEnvSecret(process.env[envName]);
    if (!key || PLACEHOLDER_KEYS.has(key) || seen.has(key)) continue;
    seen.add(key);
    list.push({ provider, envName, key });
  }
  return list;
}

export function getGeminiApiKeys(): NamedApiKey[] {
  return collectKeys('gemini', GEMINI_ENV_NAMES);
}

export function getGroqApiKeys(): NamedApiKey[] {
  return collectKeys('groq', GROQ_ENV_NAMES);
}

export function getAllAiPoolKeys(): NamedApiKey[] {
  return [...getGeminiApiKeys(), ...getGroqApiKeys()];
}

export function hasAnyAiKey(): boolean {
  return getAllAiPoolKeys().length > 0;
}

export function getAiPoolSummary(): {
  geminiCount: number;
  groqCount: number;
  totalKeys: number;
  labels: string[];
} {
  const gemini = getGeminiApiKeys();
  const groq = getGroqApiKeys();
  const all = [...gemini, ...groq];
  return {
    geminiCount: gemini.length,
    groqCount: groq.length,
    totalKeys: all.length,
    labels: all.map((k) => k.envName),
  };
}

let geminiRotationIdx = 0;
let groqRotationIdx = 0;
let sharedRotationIdx = 0;

function rotateList<T>(items: T[], startIdx: number): T[] {
  if (items.length <= 1) return items;
  const offset = startIdx % items.length;
  return [...items.slice(offset), ...items.slice(0, offset)];
}

export function getRotatedGeminiKeys(): NamedApiKey[] {
  const list = getGeminiApiKeys();
  if (list.length <= 1) return list;
  const rotated = rotateList(list, geminiRotationIdx);
  geminiRotationIdx = (geminiRotationIdx + 1) % list.length;
  return rotated;
}

export function getRotatedGroqKeys(): NamedApiKey[] {
  const list = getGroqApiKeys();
  if (list.length <= 1) return list;
  const rotated = rotateList(list, groqRotationIdx);
  groqRotationIdx = (groqRotationIdx + 1) % list.length;
  return rotated;
}

/**
 * Returns all configured Gemini and Groq keys in rotating round-robin order
 * so every key (e.g. GEMINI_API_KEY_1, GEMINI_API_KEY_2, GROQ_API_KEY) shares
 * the same role and serves as automatic failover for the others.
 */
export function getSharedAiPoolTargets(): NamedApiKey[] {
  const list = getAllAiPoolKeys();
  if (list.length <= 1) return list;
  const rotated = rotateList(list, sharedRotationIdx);
  sharedRotationIdx = (sharedRotationIdx + 1) % list.length;
  return rotated;
}

// Live Groq chat model discovery with 15-minute cache per key prefix
const groqModelsCache = new Map<string, { models: string[]; fetchedAt: number }>();

export async function discoverGroqChatModels(groqKey: string): Promise<string[]> {
  const fallbackDefaults = [
    'llama-3.3-70b-versatile',
    'llama-3.1-8b-instant',
    'gemma2-9b-it',
  ];
  const keyPrefix = groqKey.slice(0, 12);
  const now = Date.now();
  const cached = groqModelsCache.get(keyPrefix);
  if (cached && now - cached.fetchedAt < 15 * 60_000 && cached.models.length > 0) {
    return cached.models;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${groqKey}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const json: any = await res.json().catch(() => ({}));
      const rawIds: string[] = Array.isArray(json?.data)
        ? json.data
            .map((m: any) => String(m?.id || '').trim())
            .filter(Boolean)
        : [];
      const chatIds = rawIds.filter((id) => {
        const low = id.toLowerCase();
        if (low.includes('whisper')) return false;
        if (low.includes('guard')) return false;
        if (low.includes('tts') || low.includes('playai')) return false;
        if (low.includes('embed')) return false;
        if (low.includes('vision-preview')) return false;
        if (low.includes('orpheus')) return false;
        if (low.includes('compound')) return false;
        return true;
      });
      if (chatIds.length > 0) {
        const rankScore = (id: string): number => {
          const low = id.toLowerCase();
          if (low === 'llama-3.3-70b-versatile') return 100;
          if (low.includes('llama-4-scout')) return 96;
          if (low === 'llama-3.1-8b-instant') return 93;
          if (low.includes('llama-4')) return 90;
          if (low.includes('llama-3.3-70b')) return 88;
          if (low.includes('gpt-oss-120b')) return 84;
          if (low.includes('llama-3.1-8b')) return 82;
          if (low.includes('gpt-oss-20b')) return 78;
          if (low.includes('qwen')) return 70;
          return 55;
        };
        const sorted = [...new Set(chatIds)].sort((a, b) => rankScore(b) - rankScore(a));
        groqModelsCache.set(keyPrefix, { models: sorted, fetchedAt: now });
        return sorted;
      }
    }
  } catch {
    // Use fallback defaults
  }

  return fallbackDefaults;
}
