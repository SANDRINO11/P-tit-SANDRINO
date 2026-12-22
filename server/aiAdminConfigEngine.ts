import fs from 'node:fs';
import { resolveDataFilePath } from './runtimePaths.js';
import {
  AI_ASSISTANT_ACTIONS,
  AI_AVAILABLE_MODELS,
  AdminAiStatsPayload,
  AiAssistantActionId,
  AiAssistantTone,
  AiModelId,
  AiModuleConfig,
  AiRequestHistoryEntry,
  AiThinkingChoice,
  DEFAULT_AI_MODULE_CONFIG,
} from '../src/types/sandrino.js';

const AI_CONFIG_FILE = resolveDataFilePath('.sandrino-ai-config.json');
const AI_HISTORY_FILE = resolveDataFilePath('.sandrino-ai-history.json');

const VALID_MODELS = new Set<AiModelId>(AI_AVAILABLE_MODELS.map((m) => m.id));
const VALID_THINKING = new Set<AiThinkingChoice>(['LOW', 'MEDIUM', 'HIGH']);
const VALID_TONES = new Set<AiAssistantTone>([
  'formel',
  'commercial',
  'diplomatique',
  'concis',
  'persuasif',
  'academique',
]);

function sanitizeConfig(raw: Partial<AiModuleConfig> | null | undefined): AiModuleConfig {
  const src = raw || {};
  const activeModel: AiModelId = VALID_MODELS.has(src.activeModel as AiModelId)
    ? (src.activeModel as AiModelId)
    : DEFAULT_AI_MODULE_CONFIG.activeModel;

  const thinkingLevel: AiThinkingChoice = VALID_THINKING.has(src.thinkingLevel as AiThinkingChoice)
    ? (src.thinkingLevel as AiThinkingChoice)
    : DEFAULT_AI_MODULE_CONFIG.thinkingLevel;

  const defaultTone: AiAssistantTone = VALID_TONES.has(src.defaultTone as AiAssistantTone)
    ? (src.defaultTone as AiAssistantTone)
    : DEFAULT_AI_MODULE_CONFIG.defaultTone;

  const clampInt = (val: unknown, min: number, max: number, fallback: number) => {
    const n = Math.trunc(Number(val));
    if (Number.isNaN(n) || !Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };

  const enabledFeatures = {
    ...DEFAULT_AI_MODULE_CONFIG.enabledFeatures,
    ...(src.enabledFeatures && typeof src.enabledFeatures === 'object' ? src.enabledFeatures : {}),
  };

  const featureCreditCosts: Record<AiAssistantActionId, number> = {
    ...DEFAULT_AI_MODULE_CONFIG.featureCreditCosts,
  };
  for (const act of AI_ASSISTANT_ACTIONS) {
    const rawCost = src.featureCreditCosts?.[act.id];
    if (rawCost !== undefined) {
      featureCreditCosts[act.id] = clampInt(rawCost, 0, 50, act.defaultCost);
    }
  }

  const templateCreditCosts: Record<string, number> = {};
  if (src.templateCreditCosts && typeof src.templateCreditCosts === 'object') {
    for (const [tplId, cost] of Object.entries(src.templateCreditCosts)) {
      const cleanId = String(tplId || '').trim();
      if (cleanId) {
        templateCreditCosts[cleanId] = clampInt(cost, 0, 50, 1);
      }
    }
  }

  return {
    provider: 'gemini',
    activeModel,
    thinkingLevel,
    defaultTone,
    defaultLanguage:
      typeof src.defaultLanguage === 'string' && src.defaultLanguage.trim()
        ? src.defaultLanguage.trim().slice(0, 40)
        : DEFAULT_AI_MODULE_CONFIG.defaultLanguage,
    enableLegalDisclaimer:
      typeof src.enableLegalDisclaimer === 'boolean'
        ? src.enableLegalDisclaimer
        : DEFAULT_AI_MODULE_CONFIG.enableLegalDisclaimer,
    creditsPerPage: clampInt(
      src.creditsPerPage,
      0,
      20,
      DEFAULT_AI_MODULE_CONFIG.creditsPerPage
    ),
    enableSectionImages:
      typeof src.enableSectionImages === 'boolean'
        ? src.enableSectionImages
        : DEFAULT_AI_MODULE_CONFIG.enableSectionImages,
    maxImagesPerDocument: clampInt(
      src.maxImagesPerDocument,
      1,
      12,
      DEFAULT_AI_MODULE_CONFIG.maxImagesPerDocument
    ),
    rateLimitPerMinute: clampInt(
      src.rateLimitPerMinute,
      1,
      60,
      DEFAULT_AI_MODULE_CONFIG.rateLimitPerMinute
    ),
    dailyLimitPerUser: clampInt(
      src.dailyLimitPerUser,
      1,
      1000,
      DEFAULT_AI_MODULE_CONFIG.dailyLimitPerUser
    ),
    cooldownSeconds: clampInt(
      src.cooldownSeconds,
      0,
      30,
      DEFAULT_AI_MODULE_CONFIG.cooldownSeconds
    ),
    maxInputChars: clampInt(
      src.maxInputChars,
      500,
      40000,
      DEFAULT_AI_MODULE_CONFIG.maxInputChars
    ),
    maxFileBytes: clampInt(
      src.maxFileBytes,
      256 * 1024,
      10 * 1024 * 1024,
      DEFAULT_AI_MODULE_CONFIG.maxFileBytes
    ),
    requestTimeoutMs: clampInt(
      src.requestTimeoutMs,
      8000,
      120000,
      DEFAULT_AI_MODULE_CONFIG.requestTimeoutMs
    ),
    enabledFeatures,
    featureCreditCosts,
    templateCreditCosts,
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : undefined,
    updatedBy: typeof src.updatedBy === 'string' ? src.updatedBy : undefined,
  };
}

function readConfig(): AiModuleConfig {
  try {
    if (fs.existsSync(AI_CONFIG_FILE)) {
      return sanitizeConfig(JSON.parse(fs.readFileSync(AI_CONFIG_FILE, 'utf-8')));
    }
  } catch {
    // fallback default
  }
  const initialCfg = sanitizeConfig(DEFAULT_AI_MODULE_CONFIG);
  writeConfig(initialCfg);
  return initialCfg;
}

function writeConfig(cfg: AiModuleConfig): void {
  try {
    fs.writeFileSync(AI_CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf-8');
  } catch {
    // non-fatal
  }
}

function readHistory(): AiRequestHistoryEntry[] {
  try {
    if (fs.existsSync(AI_HISTORY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(AI_HISTORY_FILE, 'utf-8'));
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // ignore
  }
  return [];
}

function writeHistory(items: AiRequestHistoryEntry[]): void {
  try {
    fs.writeFileSync(AI_HISTORY_FILE, JSON.stringify(items), 'utf-8');
  } catch {
    // non-fatal
  }
}

let aiConfigStore: AiModuleConfig = readConfig();
let aiHistoryStore: AiRequestHistoryEntry[] = readHistory();

// In-memory rate-limit timestamps per userId (minute + cooldown + duplicate prompt fingerprint)
const userRecentTimestamps = new Map<string, number[]>();
const userLastPromptSignature = new Map<string, { sig: string; at: number }>();

export function getAiConfig(): AiModuleConfig {
  return aiConfigStore;
}

export function getPublicAiConfig(
  aiConfigured: boolean,
  providers?: { gemini: boolean; groq: boolean }
) {
  return {
    configured: aiConfigured,
    providers: providers || { gemini: aiConfigured, groq: false },
    provider: aiConfigStore.provider,
    activeModel: aiConfigStore.activeModel,
    thinkingLevel: aiConfigStore.thinkingLevel,
    defaultTone: aiConfigStore.defaultTone,
    defaultLanguage: aiConfigStore.defaultLanguage,
    enableLegalDisclaimer: aiConfigStore.enableLegalDisclaimer,
    creditsPerPage: aiConfigStore.creditsPerPage,
    enableSectionImages: aiConfigStore.enableSectionImages,
    maxImagesPerDocument: aiConfigStore.maxImagesPerDocument,
    maxInputChars: aiConfigStore.maxInputChars,
    maxFileBytes: aiConfigStore.maxFileBytes,
    enabledFeatures: aiConfigStore.enabledFeatures,
    featureCreditCosts: aiConfigStore.featureCreditCosts,
    templateCreditCosts: aiConfigStore.templateCreditCosts,
  };
}

export function getCreditsPerPage(): number {
  const v = aiConfigStore.creditsPerPage;
  return typeof v === 'number' && !Number.isNaN(v) && v >= 0 ? v : 1;
}

export function updateAiConfig(
  adminEmail: string,
  patch: Partial<AiModuleConfig>
): AiModuleConfig {
  if (String(adminEmail || '').trim().toLowerCase() !== 'petitsandrino1@gmail.com') {
    throw new Error('Accès administrateur requis.');
  }
  const merged = sanitizeConfig({
    ...aiConfigStore,
    ...patch,
    enabledFeatures: {
      ...aiConfigStore.enabledFeatures,
      ...(patch.enabledFeatures || {}),
    },
    featureCreditCosts: {
      ...aiConfigStore.featureCreditCosts,
      ...(patch.featureCreditCosts || {}),
    },
    templateCreditCosts: {
      ...aiConfigStore.templateCreditCosts,
      ...(patch.templateCreditCosts || {}),
    },
    updatedAt: new Date().toISOString(),
    updatedBy: adminEmail,
  });
  aiConfigStore = merged;
  writeConfig(aiConfigStore);
  return aiConfigStore;
}

export function isAiFeatureEnabled(
  feature: keyof AiModuleConfig['enabledFeatures']
): boolean {
  return aiConfigStore.enabledFeatures[feature] !== false;
}

export function getCreditCostForTemplate(templateId: string): number {
  const configured = aiConfigStore.templateCreditCosts[templateId];
  if (typeof configured === 'number' && !Number.isNaN(configured) && configured >= 0) {
    return configured;
  }
  return 1;
}

export function getCreditCostForAssistantAction(actionId: AiAssistantActionId): number {
  const configured = aiConfigStore.featureCreditCosts[actionId];
  if (typeof configured === 'number' && !Number.isNaN(configured) && configured >= 0) {
    return configured;
  }
  return 1;
}

export function redactPromptSummary(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Requête IA SANDRINO DOCS';
  return cleaned.length > 220 ? `${cleaned.slice(0, 217)}...` : cleaned;
}

export function checkAiRateLimitAndQuota(params: {
  userId: string;
  promptSignature?: string;
}): {
  allowed: boolean;
  errorCode?: 'RATE_LIMITED' | 'COOLDOWN_ACTIVE' | 'DAILY_QUOTA_EXCEEDED' | 'DUPLICATE_REQUEST';
  errorMessage?: string;
} {
  const cleanUserId = String(params.userId || '').trim();
  if (!cleanUserId) {
    return { allowed: false, errorCode: 'RATE_LIMITED', errorMessage: 'Membre requis.' };
  }

  const now = Date.now();
  const cfg = aiConfigStore;

  const previous = (userRecentTimestamps.get(cleanUserId) || []).filter(
    (ts) => now - ts < 60_000
  );

  if (previous.length > 0 && cfg.cooldownSeconds > 0) {
    const lastTs = previous[previous.length - 1];
    const diffSec = (now - lastTs) / 1000;
    if (diffSec < cfg.cooldownSeconds) {
      const waitSec = Math.ceil(cfg.cooldownSeconds - diffSec);
      return {
        allowed: false,
        errorCode: 'COOLDOWN_ACTIVE',
        errorMessage: `Merci de patienter encore ${waitSec} seconde(s) avant d'envoyer une nouvelle requête IA.`,
      };
    }
  }

  if (previous.length >= cfg.rateLimitPerMinute) {
    return {
      allowed: false,
      errorCode: 'RATE_LIMITED',
      errorMessage: `Limite de fréquence atteinte (${cfg.rateLimitPerMinute} requêtes/minute). Réessaie dans un instant.`,
    };
  }

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const todayUserCount = aiHistoryStore.filter(
    (h) => h.userId === cleanUserId && h.createdAt.startsWith(todayPrefix)
  ).length;
  if (todayUserCount >= cfg.dailyLimitPerUser) {
    return {
      allowed: false,
      errorCode: 'DAILY_QUOTA_EXCEEDED',
      errorMessage: `Quota journalier de requêtes IA atteint (${cfg.dailyLimitPerUser} requêtes/jour). Reviens demain ou contacte l'administration.`,
    };
  }

  if (params.promptSignature) {
    const lastSig = userLastPromptSignature.get(cleanUserId);
    if (lastSig && lastSig.sig === params.promptSignature && now - lastSig.at < 4000) {
      return {
        allowed: false,
        errorCode: 'DUPLICATE_REQUEST',
        errorMessage: 'Cette requête vient tout juste d’être envoyée. Patiente quelques secondes.',
      };
    }
    userLastPromptSignature.set(cleanUserId, { sig: params.promptSignature, at: now });
  }

  previous.push(now);
  userRecentTimestamps.set(cleanUserId, previous);
  return { allowed: true };
}

export function recordAiHistory(entry: Omit<AiRequestHistoryEntry, 'id' | 'createdAt'>): AiRequestHistoryEntry {
  const full: AiRequestHistoryEntry = {
    ...entry,
    id: `aihist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    promptSummary: redactPromptSummary(entry.promptSummary),
    responsePreview: entry.responsePreview
      ? String(entry.responsePreview).replace(/\s+/g, ' ').trim().slice(0, 220)
      : undefined,
    createdAt: new Date().toISOString(),
  };
  aiHistoryStore = [full, ...aiHistoryStore].slice(0, 2000);
  writeHistory(aiHistoryStore);
  return full;
}

export function listMemberAiHistory(userId: string): AiRequestHistoryEntry[] {
  const clean = String(userId || '').trim();
  if (!clean) return [];
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  return aiHistoryStore.filter((h) => {
    if (h.userId !== clean) return false;
    const ts = Date.parse(h.createdAt);
    return Number.isFinite(ts) && ts >= cutoff;
  });
}

export function getAdminAiStats(aiConfigured: boolean): AdminAiStatsPayload {
  const totalRequests = aiHistoryStore.length;
  const totalDocumentGenerations = aiHistoryStore.filter(
    (h) => h.mode === 'document_generation' || h.mode === 'prompt_document'
  ).length;
  const totalAssistantRequests = aiHistoryStore.filter((h) => h.mode === 'assistant').length;
  const totalSuccess = aiHistoryStore.filter((h) => h.status === 'success').length;
  const totalErrors = aiHistoryStore.filter((h) => h.status === 'error').length;
  const totalCreditsConsumed = aiHistoryStore.reduce(
    (sum, h) => sum + (Number(h.creditsConsumed) || 0),
    0
  );

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let costSum = 0;
  let hasAnyCost = false;

  const docTypeMap = new Map<string, { templateId: string; templateName: string; count: number }>();
  const actionMap = new Map<string, { actionId: string; actionLabel: string; count: number }>();
  const memberMap = new Map<
    string,
    {
      userId: string;
      userName?: string;
      userEmail?: string;
      requestsCount: number;
      creditsConsumed: number;
      lastRequestAt: string;
    }
  >();

  for (const h of aiHistoryStore) {
    if (typeof h.inputTokens === 'number') totalInputTokens += h.inputTokens;
    if (typeof h.outputTokens === 'number') totalOutputTokens += h.outputTokens;
    if (typeof h.estimatedCostUsd === 'number' && !Number.isNaN(h.estimatedCostUsd)) {
      costSum += h.estimatedCostUsd;
      hasAnyCost = true;
    }

    if (h.templateId && h.status === 'success') {
      const prevDoc = docTypeMap.get(h.templateId);
      if (prevDoc) prevDoc.count += 1;
      else {
        docTypeMap.set(h.templateId, {
          templateId: h.templateId,
          templateName: h.templateName || h.templateId,
          count: 1,
        });
      }
    }

    const prevAct = actionMap.get(h.actionId);
    if (prevAct) prevAct.count += 1;
    else {
      actionMap.set(h.actionId, {
        actionId: h.actionId,
        actionLabel: h.actionLabel,
        count: 1,
      });
    }

    const prevM = memberMap.get(h.userId) || {
      userId: h.userId,
      userName: h.userName,
      userEmail: h.userEmail,
      requestsCount: 0,
      creditsConsumed: 0,
      lastRequestAt: h.createdAt,
    };
    if (h.userName && !prevM.userName) prevM.userName = h.userName;
    if (h.userEmail && !prevM.userEmail) prevM.userEmail = h.userEmail;
    prevM.requestsCount += 1;
    prevM.creditsConsumed += Number(h.creditsConsumed) || 0;
    if (h.createdAt > prevM.lastRequestAt) prevM.lastRequestAt = h.createdAt;
    memberMap.set(h.userId, prevM);
  }

  return {
    aiConfigured,
    config: aiConfigStore,
    totalRequests,
    totalDocumentGenerations,
    totalAssistantRequests,
    totalSuccess,
    totalErrors,
    totalCreditsConsumed,
    totalInputTokens,
    totalOutputTokens,
    estimatedTechnicalCostUsd: hasAnyCost ? Number(costSum.toFixed(6)) : null,
    topDocTypes: Array.from(docTypeMap.values()).sort((a, b) => b.count - a.count).slice(0, 12),
    topActions: Array.from(actionMap.values()).sort((a, b) => b.count - a.count),
    topMembers: Array.from(memberMap.values())
      .sort((a, b) => b.requestsCount - a.requestsCount)
      .slice(0, 20),
    recentHistory: aiHistoryStore.slice(0, 100),
  };
}
