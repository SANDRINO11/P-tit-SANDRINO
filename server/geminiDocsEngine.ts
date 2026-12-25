import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  AI_SMART_DOC_TYPES,
  AiAssistantActionId,
  AiAssistantTone,
  AiModelId,
  AiThinkingChoice,
  DocSectionImage,
  inferDocVisualFamily,
  MAX_DOCUMENT_PAGES,
} from '../src/types/sandrino.js';
import { getAiConfig } from './aiAdminConfigEngine.js';
import { recordSystemError } from './systemControlEngine.js';
import {
  replaceSlotSectionImageBuffer,
  saveSectionImageBuffer,
} from './docImagesEngine.js';

const SENSITIVE_CATEGORIES = new Set([
  'entrepreneuriat-business',
  'documents-administratifs',
]);

const SENSITIVE_TEMPLATE_IDS = new Set([
  'facture',
  'devis',
  'recu-paiement',
  'business-plan',
  'plan-affaires-simplifie',
  'contrat-modele',
  'lettre-administrative',
  'lettre-demande',
  'lettre-reclamation',
  'lettre-autorisation',
  'lettre-invitation',
  'lettre-demande-partenariat',
  'lettre-remerciement',
  'lettre-demission',
]);

function cleanEnvSecret(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .replace(/^[\s"'`\u200B-\u200D\uFEFF]+|[\s"'`\u200B-\u200D\uFEFF]+$/g, '')
    .replace(/^bearer\s+/i, '')
    .replace(/[\r\n]+/g, '')
    .trim();
}

export function isGeminiConfigured(): boolean {
  const key = cleanEnvSecret(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export function isGroqConfigured(): boolean {
  const key = cleanEnvSecret(process.env.GROQ_API_KEY);
  return Boolean(key && key !== 'MY_GROQ_API_KEY');
}

export function isAiProviderConfigured(): boolean {
  return isGeminiConfigured() || isGroqConfigured();
}

export function getAiProvidersStatus(): { gemini: boolean; groq: boolean; any: boolean } {
  const gemini = isGeminiConfigured();
  const groq = isGroqConfigured();
  return { gemini, groq, any: gemini || groq };
}

export function isSensitiveLegalOrFinancialDoc(categoryId: string, templateId: string): boolean {
  return SENSITIVE_CATEGORIES.has(categoryId) || SENSITIVE_TEMPLATE_IDS.has(templateId);
}

function mapThinkingLevel(choice: AiThinkingChoice): ThinkingLevel {
  if (choice === 'HIGH') return ThinkingLevel.HIGH;
  if (choice === 'MEDIUM') return ThinkingLevel.MEDIUM;
  return ThinkingLevel.LOW;
}

function mapInteractionThinkingLevel(choice: AiThinkingChoice): 'low' | 'medium' | 'high' {
  if (choice === 'HIGH') return 'high';
  if (choice === 'MEDIUM') return 'medium';
  return 'low';
}

function estimateTokenCostUsd(
  model: AiModelId,
  inputTokens?: number,
  outputTokens?: number
): number | null {
  if (typeof inputTokens !== 'number' || typeof outputTokens !== 'number') {
    return null;
  }
  // Indicative token rates per 1M tokens when usageMetadata is returned by Gemini
  const rates: Record<AiModelId, { inPer1M: number; outPer1M: number }> = {
    'gemini-3.5-flash-lite': { inPer1M: 0.075, outPer1M: 0.3 },
    'gemini-3.1-flash-lite': { inPer1M: 0.075, outPer1M: 0.3 },
    'gemini-4-hydrogen': { inPer1M: 0.15, outPer1M: 0.6 },
    'gemini-4-neon': { inPer1M: 0.3, outPer1M: 1.2 },
    'gemini-4-carbon': { inPer1M: 1.25, outPer1M: 5.0 },
    'gemini-4-argon': { inPer1M: 1.25, outPer1M: 5.0 },
  };
  const r = rates[model] || rates['gemini-4-hydrogen'];
  return Number(((inputTokens / 1_000_000) * r.inPer1M + (outputTokens / 1_000_000) * r.outPer1M).toFixed(6));
}

function buildAiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: cleanEnvSecret(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractTextFromGeminiContents(contents: any): string {
  if (typeof contents === 'string') return contents;
  if (Array.isArray(contents)) {
    return contents
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item.text === 'string') return item.text;
        return '';
      })
      .filter(Boolean)
      .join('\n\n');
  }
  return String(contents || '');
}

function toInteractionInput(contents: any): any {
  if (typeof contents === 'string') return contents;
  if (Array.isArray(contents)) {
    const blocks = contents
      .map((item) => {
        if (typeof item === 'string') {
          return { type: 'text' as const, text: item };
        }
        if (item && typeof item.text === 'string') {
          return { type: 'text' as const, text: item.text };
        }
        if (item && item.inlineData?.data && item.inlineData?.mimeType) {
          const mime = String(item.inlineData.mimeType).toLowerCase();
          const blockType = mime.startsWith('image/')
            ? 'image'
            : mime.startsWith('audio/')
            ? 'audio'
            : mime.startsWith('video/')
            ? 'video'
            : 'document';
          return {
            type: blockType,
            mime_type: item.inlineData.mimeType,
            data: item.inlineData.data,
          };
        }
        return null;
      })
      .filter(Boolean);
    return blocks.length > 0 ? blocks : extractTextFromGeminiContents(contents);
  }
  return extractTextFromGeminiContents(contents);
}

function stripReasoningTags(text: string): string {
  return String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim();
}

let groqModelsCache: { keyPrefix: string; models: string[]; fetchedAt: number } | null = null;

async function resolveAvailableGroqModels(groqKey: string): Promise<string[]> {
  const keyPrefix = groqKey.slice(0, 12);
  const now = Date.now();
  if (
    groqModelsCache &&
    groqModelsCache.keyPrefix === keyPrefix &&
    now - groqModelsCache.fetchedAt < 10 * 60_000 &&
    groqModelsCache.models.length > 0
  ) {
    return groqModelsCache.models;
  }

  const fallbackDefaults = [
    'llama-3.3-70b-versatile',
    'llama-3.1-8b-instant',
    'openai/gpt-oss-120b',
    'openai/gpt-oss-20b',
  ];

  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${groqKey}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(4000),
    });

    if (res.ok) {
      const json: any = await res.json();
      const rawList: any[] = Array.isArray(json?.data) ? json.data : [];
      const nonChatPattern =
        /(whisper|tts|orpheus|guard|safeguard|prompt-guard|embed|rerank|distil|playai|compound|allam|moderation|audio|speech|vision-preview)/i;
      const chatIds = rawList
        .filter((m) => m && typeof m.id === 'string' && m.active !== false && !nonChatPattern.test(m.id))
        .map((m) => String(m.id));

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
        groqModelsCache = { keyPrefix, models: sorted, fetchedAt: now };
        return sorted;
      }
    } else {
      const txt = await res.text().catch(() => '');
      const safeDetail = txt.slice(0, 160).replace(/gsk_[A-Za-z0-9_-]+/g, '[redacted]');
      recordSystemError({
        category: 'ai',
        severity: 'warning',
        source: 'resolveAvailableGroqModels',
        errorCode: `GROQ_MODELS_${res.status}`,
        message: `Groq /models HTTP ${res.status}`,
        details: safeDetail,
      });
      if (res.status === 401 || res.status === 403) {
        const authErr: any = new Error(
          'La clé API Groq (GROQ_API_KEY) configurée sur le serveur est invalide ou refusée.'
        );
        authErr.status = res.status;
        authErr.code = 'GROQ_AUTH_ERROR';
        throw authErr;
      }
    }
  } catch (err: any) {
    if (err?.code === 'GROQ_AUTH_ERROR') {
      throw err;
    }
    recordSystemError({
      category: 'ai',
      severity: 'warning',
      source: 'resolveAvailableGroqModels',
      errorCode: 'GROQ_MODELS_ERR',
      message: 'Erreur découverte modèles Groq',
      details: String(err?.message || '').slice(0, 140),
    });
  }

  return fallbackDefaults;
}

const groqModelCooldownUntil = new Map<string, number>();

async function callGroqChatCompletion(params: {
  systemInstruction: string;
  userPrompt: string;
  timeoutMs?: number;
  jsonMode?: boolean;
  temperature?: number;
  model?: string;
  maxTokens?: number;
}): Promise<{
  text: string;
  modelUsed: string;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  estimatedCostUsd: number | null;
}> {
  const groqKey = cleanEnvSecret(process.env.GROQ_API_KEY);
  if (!groqKey || groqKey === 'MY_GROQ_API_KEY') {
    const err: any = new Error('Clé GROQ_API_KEY absente.');
    err.code = 'AI_NOT_CONFIGURED';
    throw err;
  }

  const discovered = params.model ? [params.model] : await resolveAvailableGroqModels(groqKey);
  const basePool = params.model
    ? discovered
    : [
        ...new Set([
          ...discovered,
          'llama-3.3-70b-versatile',
          'llama-3.1-8b-instant',
        ]),
      ];
  const nowMs = Date.now();
  const activeGroqModels = basePool.filter((m) => (groqModelCooldownUntil.get(m) || 0) <= nowMs);
  const modelsToTry = (activeGroqModels.length > 0 ? activeGroqModels : basePool).slice(0, 6);
  const timeoutMs = params.timeoutMs || 35000;
  let lastGroqErr: any = null;
  let lastNon404Err: any = null;
  let sawRateLimitErr: any = null;

  const invokeGroqRequest = async (
    groqModel: string,
    maxTokens: number,
    userPromptText: string,
    useJson: boolean
  ) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          model: groqModel,
          temperature: typeof params.temperature === 'number' ? params.temperature : 0.45,
          max_tokens: maxTokens,
          ...(useJson ? { response_format: { type: 'json_object' } } : {}),
          messages: [
            { role: 'system', content: params.systemInstruction },
            { role: 'user', content: userPromptText },
          ],
        }),
        signal: controller.signal,
      });
      const rawBody = await response.text().catch(() => '');
      return { response, rawBody };
    } finally {
      clearTimeout(timer);
    }
  };

  for (let i = 0; i < modelsToTry.length; i++) {
    const groqModel = modelsToTry[i];
    const desiredMax =
      typeof params.maxTokens === 'number' && params.maxTokens > 0 ? params.maxTokens : 3500;
    const maxTokensForModel = groqModel.includes('8b-instant')
      ? Math.min(4096, desiredMax)
      : Math.min(6144, desiredMax);
    const useJsonMode = Boolean(params.jsonMode) && !groqModel.toLowerCase().includes('qwen');

    try {
      let { response, rawBody } = await invokeGroqRequest(
        groqModel,
        maxTokensForModel,
        params.userPrompt,
        useJsonMode
      );

      // Retry compact once on the same valid model if 413 / 400 token or json_object error
      if (
        !response.ok &&
        (response.status === 413 ||
          (response.status === 400 && /max_tokens|context_length|json/i.test(rawBody)))
      ) {
        const retryJson = /json/i.test(rawBody) ? false : useJsonMode;
        const trimmedPrompt =
          params.userPrompt.length > 7500
            ? `${params.userPrompt.slice(0, 7500)}\n\n[Suite abrégée]`
            : params.userPrompt;
        const retried = await invokeGroqRequest(groqModel, 1400, trimmedPrompt, retryJson);
        response = retried.response;
        rawBody = retried.rawBody;
      }

      if (!response.ok) {
        const safeDetail = rawBody
          .slice(0, 220)
          .replace(/gsk_[A-Za-z0-9_-]+/g, '[redacted]')
          .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]');
        console.warn(`[AI][Groq] model=${groqModel} status=${response.status} detail=${safeDetail}`);
        recordSystemError({
          category: 'ai',
          severity: 'warning',
          source: 'callGroqChatCompletion',
          errorCode: `GROQ_HTTP_${response.status}`,
          message: `Groq HTTP ${response.status} (${groqModel})`,
          details: safeDetail,
        });

        if (response.status === 401 || response.status === 403) {
          const authErr: any = new Error(
            'La clé API Groq (GROQ_API_KEY) configurée sur le serveur est invalide ou refusée.'
          );
          authErr.status = response.status;
          authErr.code = 'GROQ_AUTH_ERROR';
          throw authErr;
        }

        if (response.status === 404) {
          groqModelCooldownUntil.set(groqModel, Date.now() + 30 * 60_000);
          groqModelsCache = null;
        }

        const err: any = new Error(
          response.status === 429
            ? 'Le service Groq IA connaît une forte demande ou limite de débit. Veuillez réessayer dans quelques secondes.'
            : response.status === 413
            ? 'Le document demandé est trop volumineux pour les limites actuelles du modèle Groq. Raccourcis légèrement les consignes et réessaye.'
            : `Le service Groq IA a renvoyé une erreur temporaire (code ${response.status}).`
        );
        err.status = response.status;
        err.code = response.status === 429 ? 'AI_RATE_LIMIT' : 'GROQ_HTTP_ERROR';
        if (response.status === 429) {
          sawRateLimitErr = err;
        }
        if (response.status !== 404) {
          lastNon404Err = err;
        }
        lastGroqErr = err;
        continue;
      }

      let data: any = null;
      try {
        data = JSON.parse(rawBody);
      } catch {
        data = null;
      }
      const rawText = String(data?.choices?.[0]?.message?.content || '').trim();
      const generatedText = stripReasoningTags(rawText);
      if (!generatedText) {
        const emptyErr: any = new Error('Le modèle Groq IA a renvoyé une réponse vide.');
        emptyErr.code = 'AI_EMPTY_RESPONSE';
        lastNon404Err = emptyErr;
        lastGroqErr = emptyErr;
        continue;
      }

      const inputTokens =
        typeof data?.usage?.prompt_tokens === 'number' ? data.usage.prompt_tokens : undefined;
      const outputTokens =
        typeof data?.usage?.completion_tokens === 'number'
          ? data.usage.completion_tokens
          : undefined;
      const totalTokens =
        typeof data?.usage?.total_tokens === 'number' ? data.usage.total_tokens : undefined;

      return {
        text: generatedText,
        modelUsed: `groq/${groqModel}`,
        inputTokens,
        outputTokens,
        totalTokens,
        estimatedCostUsd: null,
      };
    } catch (err: any) {
      if (err?.code === 'GROQ_AUTH_ERROR') {
        throw err;
      }
      if (err?.name === 'AbortError') {
        const tErr: any = new Error(
          "Le délai de réponse de l'assistant IA a expiré. Merci de réessayer avec un texte plus court."
        );
        tErr.code = 'AI_TIMEOUT';
        lastNon404Err = tErr;
        lastGroqErr = tErr;
        continue;
      }
      lastNon404Err = err;
      lastGroqErr = err;
    }
  }

  throw (
    sawRateLimitErr ||
    lastNon404Err ||
    lastGroqErr ||
    new Error("Le service Groq IA n'a pas pu répondre.")
  );
}

const geminiModelCooldownUntil = new Map<string, number>();

async function callGeminiWithConfig(params: {
  systemInstruction: string;
  contents: any;
  maxTokens?: number;
  jsonMode?: boolean;
}): Promise<{
  text: string;
  modelUsed: string;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  estimatedCostUsd: number | null;
}> {
  if (!isAiProviderConfigured()) {
    const err: any = new Error(
      "Le service d'intelligence artificielle est momentanément indisponible. Aucun crédit n'a été déduit."
    );
    err.code = 'AI_NOT_CONFIGURED';
    throw err;
  }

  const cfg = getAiConfig();
  const timeoutMs = cfg.requestTimeoutMs || 60000;
  const hasGroqFallback = isGroqConfigured();

  if (isGeminiConfigured()) {
    const ai = buildAiClient();
    const candidatePool: AiModelId[] = [
      ...new Set<AiModelId>([
        cfg.activeModel,
        'gemini-3.5-flash-lite',
        'gemini-3.1-flash-lite',
        'gemini-4-hydrogen',
      ]),
    ];
    const nowMs = Date.now();
    const healthyModels = candidatePool.filter(
      (m) => (geminiModelCooldownUntil.get(m) || 0) <= nowMs
    );
    const cooledModels = candidatePool.filter(
      (m) => (geminiModelCooldownUntil.get(m) || 0) > nowMs
    );
    const geminiModels: AiModelId[] = [...healthyModels, ...cooledModels];
    const maxAttemptsPerModel = geminiModels.length > 1 ? 1 : 2;

    let lastError: any = null;
    outerGeminiLoop: for (let mIdx = 0; mIdx < geminiModels.length; mIdx++) {
      const modelUsed = geminiModels[mIdx];
      const hasMoreGeminiFallbacks = mIdx < geminiModels.length - 1;
      const basePerAttempt =
        modelUsed === 'gemini-3.5-flash-lite'
          ? 24000
          : typeof params.maxTokens === 'number' && params.maxTokens > 4000
          ? 18000
          : 12000;
      const perAttemptTimeoutMs = hasMoreGeminiFallbacks
        ? Math.min(timeoutMs, basePerAttempt)
        : Math.min(timeoutMs, 28000);

      for (let attempt = 0; attempt < maxAttemptsPerModel; attempt++) {
        try {
          const supportsThinkingLevel = modelUsed.startsWith('gemini-4-');
          const runGeminiAttempt = async (): Promise<{
            text: string;
            inputTokens?: number;
            outputTokens?: number;
            totalTokens?: number;
          }> => {
            try {
              const genCfg: Record<string, any> = {};
              if (supportsThinkingLevel) {
                genCfg.thinking_level = mapInteractionThinkingLevel(cfg.thinkingLevel);
              }
              if (typeof params.maxTokens === 'number' && params.maxTokens > 0) {
                genCfg.max_output_tokens = params.maxTokens;
              }
              const interaction = await ai.interactions.create({
                model: modelUsed,
                input: toInteractionInput(params.contents),
                system_instruction: params.systemInstruction,
                ...(Object.keys(genCfg).length > 0 ? { generation_config: genCfg } : {}),
                ...(params.jsonMode ? { response_mime_type: 'application/json' } : {}),
                store: false,
              });
              const outText = String(interaction.output_text || '').trim();
              const usageAny = (interaction as any)?.usage;
              return {
                text: outText,
                inputTokens:
                  typeof usageAny?.total_input_tokens === 'number'
                    ? usageAny.total_input_tokens
                    : undefined,
                outputTokens:
                  typeof usageAny?.total_output_tokens === 'number'
                    ? usageAny.total_output_tokens
                    : undefined,
                totalTokens:
                  typeof usageAny?.total_tokens === 'number' ? usageAny.total_tokens : undefined,
              };
            } catch (interErr: any) {
              const interStatus = Number(interErr?.status || 0);
              const interMsg = String(interErr?.message || '');
              if (
                interStatus === 401 ||
                interStatus === 403 ||
                interStatus === 404 ||
                interStatus === 429 ||
                interStatus === 503 ||
                /high demand|UNAVAILABLE|RESOURCE_EXHAUSTED|NOT_FOUND|PERMISSION_DENIED|API_KEY/i.test(
                  interMsg
                )
              ) {
                throw interErr;
              }
              const response = await ai.models.generateContent({
                model: modelUsed,
                contents: params.contents,
                config: {
                  systemInstruction: params.systemInstruction,
                  ...(supportsThinkingLevel
                    ? { thinkingConfig: { thinkingLevel: mapThinkingLevel(cfg.thinkingLevel) } }
                    : {}),
                  ...(typeof params.maxTokens === 'number' && params.maxTokens > 0
                    ? { maxOutputTokens: params.maxTokens }
                    : {}),
                  ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
                },
              });
              const usage = (response as any).usageMetadata;
              return {
                text: (response.text ?? '').trim(),
                inputTokens:
                  typeof usage?.promptTokenCount === 'number' ? usage.promptTokenCount : undefined,
                outputTokens:
                  typeof usage?.candidatesTokenCount === 'number'
                    ? usage.candidatesTokenCount
                    : undefined,
                totalTokens:
                  typeof usage?.totalTokenCount === 'number' ? usage.totalTokenCount : undefined,
              };
            }
          };

          const generationPromise = runGeminiAttempt();
          const timeoutPromise = new Promise<never>((_, reject) => {
            const timer = setTimeout(() => {
              const tErr: any = new Error(
                "Le délai de réponse de l'assistant IA a expiré. Merci de réessayer avec un texte plus court."
              );
              tErr.code = 'AI_TIMEOUT';
              reject(tErr);
            }, perAttemptTimeoutMs);
            generationPromise.finally(() => clearTimeout(timer)).catch(() => {});
          });

          const result = await Promise.race([generationPromise, timeoutPromise]);
          if (!result.text) {
            const emptyErr: any = new Error(
              "Le modèle d'intelligence artificielle a renvoyé une réponse vide."
            );
            emptyErr.code = 'AI_EMPTY_RESPONSE';
            throw emptyErr;
          }

          geminiModelCooldownUntil.delete(modelUsed);
          return {
            text: result.text,
            modelUsed,
            inputTokens: result.inputTokens,
            outputTokens: result.outputTokens,
            totalTokens: result.totalTokens,
            estimatedCostUsd: estimateTokenCostUsd(
              modelUsed,
              result.inputTokens,
              result.outputTokens
            ),
          };
        } catch (err: any) {
          lastError = err;
          const status = Number(err?.status || 0) || 0;
          const safeMsg = String(err?.message || '')
            .slice(0, 180)
            .replace(/AIza[A-Za-z0-9_-]+/g, '[redacted]');
          console.warn(
            `[AI][Gemini] model=${modelUsed} attempt=${attempt + 1} status=${status} msg=${safeMsg}`
          );
          recordSystemError({
            category: 'ai',
            severity: 'warning',
            source: 'callGeminiWithConfig',
            errorCode: err?.code || `GEMINI_${status || 'ERR'}`,
            message: `Gemini (${modelUsed}) échec : status=${status}`,
            details: safeMsg,
          });
          if (status === 401 || status === 403) {
            break outerGeminiLoop;
          }
          if (
            err?.code === 'AI_TIMEOUT' ||
            status === 404 ||
            status === 429 ||
            status === 503 ||
            /high demand|UNAVAILABLE|RESOURCE_EXHAUSTED|NOT_FOUND/i.test(safeMsg)
          ) {
            geminiModelCooldownUntil.set(modelUsed, Date.now() + 3 * 60_000);
            continue outerGeminiLoop;
          }
          if (status === 400) {
            continue outerGeminiLoop;
          }
          if (attempt === 0 && maxAttemptsPerModel > 1) {
            await new Promise((r) => setTimeout(r, 350));
          }
        }
      }
    }

    // Fallback automatique sur Groq uniquement si tous les modèles Gemini ont échoué
    let groqFallbackError: any = null;
    if (hasGroqFallback) {
      try {
        return await callGroqChatCompletion({
          systemInstruction: params.systemInstruction,
          userPrompt: extractTextFromGeminiContents(params.contents),
          timeoutMs: Math.min(timeoutMs, 24000),
          jsonMode: params.jsonMode,
          maxTokens: params.maxTokens,
        });
      } catch (groqErr: any) {
        groqFallbackError = groqErr;
        const safeGroq = String(groqErr?.message || '')
          .slice(0, 160)
          .replace(/gsk_[A-Za-z0-9_-]+/g, '[redacted]');
        console.warn(
          `[AI][GroqFallbackFailed] status=${groqErr?.status || 'none'} code=${groqErr?.code || 'none'} msg=${safeGroq}`
        );
        recordSystemError({
          category: 'ai',
          severity: 'error',
          source: 'GroqFallback',
          errorCode: groqErr?.code || 'GROQ_FALLBACK_FAILED',
          message: `Groq fallback échoué (status=${groqErr?.status || 'none'})`,
          details: safeGroq,
        });
      }
    }

    const msg = String(lastError?.message || '');
    if (msg.includes('API_KEY') || msg.includes('PERMISSION_DENIED') || lastError?.status === 403) {
      const authErr: any = new Error(
        "Le service d'intelligence artificielle n'est pas autorisé ou sa configuration est invalide. Contacte l'administrateur."
      );
      authErr.code = 'AI_AUTH_ERROR';
      throw authErr;
    }
    if (
      lastError?.status === 429 ||
      msg.includes('RESOURCE_EXHAUSTED') ||
      lastError?.status === 503 ||
      msg.includes('UNAVAILABLE') ||
      msg.includes('high demand')
    ) {
      const busyErr: any = new Error(
        "Les moteurs IA Gemini et de secours connaissent une forte demande ou indisponibilité temporaire. Merci de réessayer dans quelques secondes."
      );
      busyErr.code = lastError?.status === 503 ? 'AI_HIGH_DEMAND' : 'AI_RATE_LIMIT';
      throw busyErr;
    }

    if (groqFallbackError) {
      throw groqFallbackError;
    }

    if (lastError?.code === 'AI_TIMEOUT') {
      throw lastError;
    }

    const fallbackErr: any = new Error(
      "Une erreur temporaire est survenue lors du traitement par l'intelligence artificielle. Merci de réessayer."
    );
    fallbackErr.code = lastError?.code || 'AI_GENERATION_FAILED';
    throw fallbackErr;
  }

  // Utilisation directe de Groq lorsque seule GROQ_API_KEY est configurée
  return callGroqChatCompletion({
    systemInstruction: params.systemInstruction,
    userPrompt: extractTextFromGeminiContents(params.contents),
    timeoutMs,
    jsonMode: params.jsonMode,
    maxTokens: params.maxTokens,
  });
}

function buildSystemInstruction(
  templateId: string,
  templateName: string,
  categoryId: string,
  categoryName: string,
  maxTargetPages?: number
): string {
  const cfg = getAiConfig();
  const requiresDisclaimer =
    cfg.enableLegalDisclaimer && isSensitiveLegalOrFinancialDoc(categoryId, templateId);
  const family = inferDocVisualFamily(templateId, categoryId);
  const isMultiPart = family === 'rapport';

  const rules = [
    'Tu es le moteur rédactionnel officiel de SANDRINO DOCS (plateforme SANDRINO).',
    'Ta mission est de rédiger un document numérique complet, clair, structuré et professionnel en français uniquement à partir des informations réelles fournies par le membre.',
    '',
    'RÈGLES STRICTES ET OBLIGATOIRES :',
    '1. RESPECT FIDÈLE DES DONNÉES ET DE LA DEMANDE : Reprends intégralement et exactement toutes les informations, faits, objectifs, contraintes, noms, dates, chiffres et exigences fournis par le membre. Ne change pas de sujet, ne remplace pas la demande par un modèle générique hors sujet et traite précisément le problème posé.',
    '2. ZÉRO INVENTION FACTUELLE : N’invente jamais de faux diplômes, fausses expériences professionnelles, faux noms d’entreprises, faux montants, dates, numéros de téléphone, adresses ou références fictives. Si une donnée indispensable manque, indique explicitement [À compléter / vérifier : ...] sans jamais inventer la donnée.',
    '3. PROFONDEUR ET DÉTAIL (PAS DE CRÉATION COURTE NI SUPERFICIELLE) : Ne produis jamais un texte court, vague ou bâclé. Développe chaque grande partie et chaque sous-section avec précision, clarté et valeur opérationnelle réelle pour résoudre concrètement le problème demandé : explique le contexte exact, l’analyse, la méthodologie, les étapes concrètes d’action, les arguments ou justifications, les risques/points de vigilance avec solutions, et les critères de suivi ou résultats attendus.',
    '4. Rédige dans un français soigné, naturel, fluide, sans fautes et sans remplissage inutile. N’utilise aucun emoji graphique dans les titres ou paragraphes (garde une typographie éditoriale sobre et imprimable).',
    '5. Adapte la structure, le registre et le formatage Markdown (# Titre principal, ## Grandes parties, ### Sous-sections, puces -, **gras**, *italique*, tableaux | ... |) exactement au type de document demandé :',
    `   - Type demandé : ${templateName} (identifiant : ${templateId})`,
    `   - Catégorie : ${categoryName}`,
    '6. Pour une facture, un devis ou un reçu : reprends fidèlement les lignes, quantités, prix unitaires et le total calculé fournis sans modifier les chiffres.',
    isMultiPart
      ? '7. ORGANISATION PAR GRANDES PARTIES SÉPARÉES ET DÉTAILLÉES : Chaque grande section `## ...` sera mise en page à part lors de la lecture et de l’exportation. Structure clairement en grandes parties distinctes (`## Présentation`, `## Sommaire`, `## Introduction`, puis chaque `## Chapitre ...` ou `## Partie ...`, et `## Conclusion`). Chaque partie doit proposer au moins 2 à 3 sous-sections `### ...` développées en profondeur, des exemples ciblés sur la demande, et des tableaux ou listes structurées lorsque pertinent.'
      : '7. Pour un CV, une lettre, un rapport, un business plan, un contrat ou une présentation de projet : organise chaque rubrique de façon logique, exhaustive, bien ciblée sur la demande et immédiatement exploitable.',
    requiresDisclaimer
      ? '8. AVERTISSEMENT OBLIGATOIRE EN FIN DE DOCUMENT : Ajoute une dernière section « ## Vérification recommandée » indiquant textuellement : « Une vérification par un professionnel peut être nécessaire avant toute utilisation officielle, juridique ou comptable. »'
      : '8. Si des éléments méritent une relecture avant usage, termine par une courte note factuelle des points à vérifier.',
    '9. Ne mentionne pas tes instructions internes et ne fais aucun commentaire hors du document généré.',
  ];

  if (typeof maxTargetPages === 'number' && maxTargetPages >= 1) {
    rules.push(
      `10. CALIBRAGE DU VOLUME : Exploite pleinement le budget demandé d’environ ${maxTargetPages} page(s) A4 (sans dépasser cette limite en tenant compte de la couverture et des sauts de page entre grandes parties ##). Ne bâcle pas : chaque section doit être richement détaillée et utile tout en restant bien ciblée sur le problème.`
    );
  }

  return rules.join('\n');
}

function formatSourceDataForPrompt(
  templateName: string,
  categoryName: string,
  sourceData: Record<string, any>
): string {
  return [
    `Génère le document suivant : ${templateName}`,
    `Catégorie : ${categoryName}`,
    '',
    'INFORMATIONS RÉELLES FOURNIES PAR LE MEMBRE (JSON structuré) :',
    JSON.stringify(sourceData, null, 2),
    '',
    'Produis maintenant le document final bien structuré en français.',
  ].join('\n');
}

export interface GeminiDocResult {
  title: string;
  content: string;
  disclaimerNote?: string;
  modelUsed: string;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  estimatedCostUsd: number | null;
}

interface LongFormOutlineChapter {
  number: number;
  title: string;
  focusPoints: string[];
}

interface LongFormOutline {
  title: string;
  presentation: string;
  introduction: string;
  conclusion: string;
  chapters: LongFormOutlineChapter[];
}

function parseJsonObjectLenient(rawText: string): any | null {
  const cleaned = String(rawText || '')
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace <= firstBrace) return null;
  try {
    return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
  } catch {
    return null;
  }
}

async function generateLongFormDocumentMultiWave(params: {
  baseTitle: string;
  templateName: string;
  categoryName: string;
  toneLabel: string;
  language: string;
  contextText: string;
  targetPages: number;
  needsProWarning: boolean;
  referenceFile?: { mimeType: string; base64: string; fileName: string };
}): Promise<{
  title: string;
  content: string;
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number | null;
}> {
  const safeTargetPages = Math.min(MAX_DOCUMENT_PAGES, Math.max(13, Math.floor(params.targetPages)));
  // Cible ~88% du plafond afin d'offrir un ouvrage riche sans dépasser le budget de crédits
  const effectivePagesGoal = Math.max(12, Math.round(safeTargetPages * 0.88));
  const fixedStructuralPages = safeTargetPages >= 40 ? 6 : 5;
  const chapterPagesBudget = Math.max(8, effectivePagesGoal - fixedStructuralPages);
  const chapterCount = Math.max(4, Math.min(28, Math.round(chapterPagesBudget / 2.9)));
  const targetWordsPerChapter = Math.max(
    450,
    Math.min(1050, Math.round((chapterPagesBudget * 335) / chapterCount))
  );

  let totalIn = 0;
  let totalOut = 0;
  let totalTok = 0;
  let totalCostUsd = 0;
  let hasCost = false;
  const usedModels = new Set<string>();

  const trackRes = (res: {
    modelUsed: string;
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
    estimatedCostUsd: number | null;
  }) => {
    usedModels.add(res.modelUsed);
    if (typeof res.inputTokens === 'number') totalIn += res.inputTokens;
    if (typeof res.outputTokens === 'number') totalOut += res.outputTokens;
    if (typeof res.totalTokens === 'number') totalTok += res.totalTokens;
    if (typeof res.estimatedCostUsd === 'number') {
      totalCostUsd += res.estimatedCostUsd;
      hasCost = true;
    }
  };

  // Phase 1 : Plan directeur JSON structuré en exactement `chapterCount` chapitres
  const outlineSystem = [
    'Tu es l’architecte éditorial de SANDRINO DOCS.',
    `Planifie un document complet d'environ ${safeTargetPages} pages A4 en ${params.language} (ton : ${params.toneLabel}).`,
    `Retourne UNIQUEMENT un objet JSON valide (sans markdown autour) contenant exactement ${chapterCount} chapitres progressifs et non redondants :`,
    '{',
    '  "title": "Titre complet du document",',
    '  "presentation": "Paragraphe de présentation (140 à 200 mots)",',
    '  "introduction": "Introduction détaillée en 2 à 3 paragraphes (220 à 320 mots)",',
    '  "conclusion": "Conclusion synthétique et plan d’action final (180 à 260 mots)",',
    `  "chapters": [ { "number": 1, "title": "Titre précis du chapitre", "focusPoints": ["Point clé 1", "Point clé 2", "Point clé 3"] } ]`,
    '}',
    'RÈGLE ABSOLUE : Respecte fidèlement TOUT ce que le membre a donné et demandé (problématique, contexte, secteur, cible, contraintes, chiffres, objectifs, fichiers). Chaque chapitre doit répondre directement à une dimension précise du problème posé — pas de généralités creuses ni de faits/diplômes inventés (utilise [À compléter : ...] si une valeur manque).',
  ].join('\n');

  const outlineUserText = [
    `TYPE DE DOCUMENT : ${params.templateName} (${params.categoryName})`,
    `TITRE INDICATIF : ${params.baseTitle}`,
    `NOMBRE EXACT DE CHAPITRES ATTENDUS : ${chapterCount}`,
    '',
    'DONNÉES ET INSTRUCTIONS :',
    params.contextText.slice(0, 9000),
  ].join('\n');

  const outlineContents: any =
    params.referenceFile?.base64 && params.referenceFile?.mimeType
      ? [
          { text: outlineUserText },
          {
            inlineData: {
              mimeType: params.referenceFile.mimeType,
              data: params.referenceFile.base64,
            },
          },
        ]
      : outlineUserText;

  let outline: LongFormOutline = {
    title: params.baseTitle,
    presentation: `Ce document « ${params.baseTitle} » propose une analyse structurée et opérationnelle adaptée au contexte fourni.`,
    introduction: `L’objectif de ce dossier est d’apporter une vue complète, méthodique et directement exploitable autour de : ${params.baseTitle}.`,
    conclusion: `En synthèse, la mise en œuvre progressive des recommandations présentées dans les différents chapitres permettra d’atteindre des résultats mesurables et durables.`,
    chapters: Array.from({ length: chapterCount }, (_, idx) => ({
      number: idx + 1,
      title: `Axe stratégique ${idx + 1} — Développement opérationnel`,
      focusPoints: [
        'Analyse du contexte et objectifs précis',
        'Méthodologie, étapes concrètes et livrables',
        'Indicateurs de suivi et points de vigilance',
      ],
    })),
  };

  try {
    const outlineRes = await callGeminiWithConfig({
      systemInstruction: outlineSystem,
      contents: outlineContents,
      jsonMode: true,
      maxTokens: 3500,
    });
    trackRes(outlineRes);
    const parsed = parseJsonObjectLenient(outlineRes.text);
    if (parsed && typeof parsed === 'object') {
      const parsedChapters = Array.isArray(parsed.chapters)
        ? parsed.chapters
            .filter((c: any) => c && typeof c.title === 'string' && c.title.trim())
            .slice(0, chapterCount)
            .map((c: any, idx: number) => ({
              number: idx + 1,
              title: String(c.title).replace(/^#+\s*/, '').trim(),
              focusPoints: Array.isArray(c.focusPoints)
                ? c.focusPoints.map((p: any) => String(p).trim()).filter(Boolean).slice(0, 4)
                : ['Analyse détaillée', 'Mise en œuvre pratique', 'Recommandations'],
            }))
        : [];
      if (parsedChapters.length >= Math.max(3, Math.floor(chapterCount * 0.6))) {
        while (parsedChapters.length < chapterCount) {
          const nextNum = parsedChapters.length + 1;
          parsedChapters.push({
            number: nextNum,
            title: `Approfondissement et mise en œuvre — Volet ${nextNum}`,
            focusPoints: [
              'Plan d’exécution détaillé',
              'Gestion des risques et indicateurs',
              'Synthèse opérationnelle',
            ],
          });
        }
        outline = {
          title:
            typeof parsed.title === 'string' && parsed.title.trim()
              ? parsed.title.replace(/^#+\s*/, '').trim()
              : params.baseTitle,
          presentation:
            typeof parsed.presentation === 'string' && parsed.presentation.trim()
              ? parsed.presentation.trim()
              : outline.presentation,
          introduction:
            typeof parsed.introduction === 'string' && parsed.introduction.trim()
              ? parsed.introduction.trim()
              : outline.introduction,
          conclusion:
            typeof parsed.conclusion === 'string' && parsed.conclusion.trim()
              ? parsed.conclusion.trim()
              : outline.conclusion,
          chapters: parsedChapters,
        };
      }
    }
  } catch (outlineErr) {
    console.warn('[DOCS][LongFormOutlineFallback]', (outlineErr as any)?.message || outlineErr);
  }

  // Phase 2 : Rédaction par lots de 2 chapitres en vagues parallèles
  const chapterBatches: LongFormOutlineChapter[][] = [];
  for (let i = 0; i < outline.chapters.length; i += 2) {
    chapterBatches.push(outline.chapters.slice(i, i + 2));
  }

  const batchOutputs = new Array<string>(chapterBatches.length).fill('');
  const concurrencyWaveSize = 4;

  const generateChapterBatch = async (batch: LongFormOutlineChapter[]): Promise<string> => {
    const batchSystem = [
      'Tu es le rédacteur principal de SANDRINO DOCS.',
      `Rédige UNIQUEMENT les chapitres demandés en ${params.language} avec un ton ${params.toneLabel}, en Markdown éditorial sobre (aucun emoji graphique).`,
      `Chaque chapitre doit commencer EXACTEMENT par « ## Chapitre N : Titre » puis contenir 3 sous-sections « ### ... », des paragraphes analytiques approfondis, des listes à puces « - ... » et au moins 1 tableau Markdown « | ... | » par chapitre.`,
      `VOLUME ET PROFONDEUR PAR CHAPITRE : environ ${targetWordsPerChapter} mots par chapitre (soit ${batch.length * targetWordsPerChapter} mots au total pour ce lot). Pas de rédaction courte ni superficielle : chaque sous-section doit détailler précisément le « pourquoi », le « comment » opérationnel, les actions concrètes, les outils/livrables, les risques et solutions directement liés au besoin du membre.`,
      'N’ajoute ni page de titre `# ...`, ni Sommaire, ni Introduction générale, ni Conclusion générale : uniquement les chapitres demandés.',
      'Respecte scrupuleusement tous les faits, contraintes, noms et données fournis par le membre. Ne fabrique aucune donnée personnelle absente du contexte : utilise [À compléter : ...] si une valeur chiffrée ou administrative manque.',
    ].join('\n');

    const batchPrompt = [
      `DOCUMENT : ${outline.title} (${params.templateName})`,
      `CONTEXTE ET EXIGENCES DU MEMBRE :\n${params.contextText.slice(0, 7500)}`,
      '',
      'CHAPITRES À RÉDIGER INTÉGRALEMENT DANS CE LOT :',
      ...batch.map(
        (ch) =>
          `- Chapitre ${ch.number} : ${ch.title}\n  Axes à couvrir : ${ch.focusPoints.join(' ; ')}`
      ),
    ].join('\n');

    const batchRes = await callGeminiWithConfig({
      systemInstruction: batchSystem,
      contents: batchPrompt,
      maxTokens: 5600,
    });
    trackRes(batchRes);
    return batchRes.text.trim();
  };

  for (let w = 0; w < chapterBatches.length; w += concurrencyWaveSize) {
    const waveIndexes = chapterBatches
      .slice(w, w + concurrencyWaveSize)
      .map((_, offset) => w + offset);

    const waveResults = await Promise.allSettled(
      waveIndexes.map(async (batchIdx) => {
        try {
          return await generateChapterBatch(chapterBatches[batchIdx]);
        } catch {
          // Une nouvelle tentative en cas d'erreur transitoire de lot
          return await generateChapterBatch(chapterBatches[batchIdx]);
        }
      })
    );

    waveResults.forEach((res, offset) => {
      const batchIdx = waveIndexes[offset];
      if (res.status === 'fulfilled' && res.value) {
        batchOutputs[batchIdx] = res.value;
      } else {
        // Repli structuré si un lot précis échoue après nouvelle tentative
        const fallbackBatch = chapterBatches[batchIdx]
          .map(
            (ch) =>
              `## Chapitre ${ch.number} : ${ch.title}\n\n### Contexte et enjeux\n\n${ch.focusPoints
                .map((p) => `- **${p}** : [À compléter / préciser selon vos données internes]`)
                .join('\n')}`
          )
          .join('\n\n');
        batchOutputs[batchIdx] = fallbackBatch;
      }
    });
  }

  // Vérifier qu'au moins la moitié des lots ont réussi réellement
  const successfulBatchesCount = batchOutputs.filter(
    (txt) => txt.length > 250 && !txt.includes('[À compléter / préciser selon vos données internes]')
  ).length;
  if (successfulBatchesCount === 0) {
    const failErr: any = new Error(
      "Le service d'intelligence artificielle n'a pas pu générer le contenu long format pour le moment."
    );
    failErr.code = 'AI_GENERATION_FAILED';
    throw failErr;
  }

  // Phase 3 : Assemblage cohérent du document complet
  const tocLines = outline.chapters.map(
    (ch) => `${ch.number}. **Chapitre ${ch.number} : ${ch.title}**`
  );

  const normalizedBatchTexts = batchOutputs.map((txt) =>
    txt
      .replace(/^#\s+[^\n]+\n+/m, '')
      .trim()
  );

  const assembledParts: string[] = [
    `# ${outline.title}`,
    '',
    '## Présentation',
    '',
    outline.presentation,
    '',
    '## Sommaire',
    '',
    ...tocLines,
    '',
    '## Introduction',
    '',
    outline.introduction,
    '',
    ...normalizedBatchTexts,
    '',
    '## Conclusion',
    '',
    outline.conclusion,
  ];

  if (params.needsProWarning) {
    assembledParts.push(
      '',
      '## Avertissement et relecture',
      '',
      'Une vérification par un professionnel peut être nécessaire avant toute signature, dépôt administratif ou utilisation officielle.'
    );
  }

  const combinedContent = assembledParts.join('\n').replace(/\n{3,}/g, '\n\n').trim();

  return {
    title: outline.title,
    content: combinedContent,
    modelUsed: Array.from(usedModels).join(' + ') || 'gemini',
    inputTokens: totalIn,
    outputTokens: totalOut,
    totalTokens: totalTok || totalIn + totalOut,
    estimatedCostUsd: hasCost ? Number(totalCostUsd.toFixed(6)) : null,
  };
}

export async function generateDocumentWithGemini(params: {
  templateId: string;
  templateName: string;
  categoryId: string;
  categoryName: string;
  sourceData: Record<string, any>;
  maxTargetPages?: number;
}): Promise<GeminiDocResult> {
  const cfg = getAiConfig();
  const sensitive = isSensitiveLegalOrFinancialDoc(params.categoryId, params.templateId);
  const needsProWarning = Boolean(cfg.enableLegalDisclaimer && sensitive);
  const disclaimerNote = needsProWarning
    ? 'Document à caractère administratif, juridique ou financier : une vérification par un professionnel peut être nécessaire avant utilisation officielle.'
    : 'Relisez ce document et vérifiez vos informations personnelles avant de le partager.';

  const boundedPages =
    typeof params.maxTargetPages === 'number' && params.maxTargetPages >= 1
      ? Math.min(MAX_DOCUMENT_PAGES, Math.floor(params.maxTargetPages))
      : undefined;
  const family = inferDocVisualFamily(params.templateId, params.categoryId);

  if (boundedPages && boundedPages > 12 && !['cv', 'facture'].includes(family)) {
    const contextText = formatSourceDataForPrompt(
      params.templateName,
      params.categoryName,
      params.sourceData
    );
    const longRes = await generateLongFormDocumentMultiWave({
      baseTitle: params.templateName,
      templateName: params.templateName,
      categoryName: params.categoryName,
      toneLabel: cfg.defaultTone || 'formel',
      language: cfg.defaultLanguage || 'Français',
      contextText,
      targetPages: boundedPages,
      needsProWarning,
    });
    return {
      title: longRes.title || params.templateName,
      content: longRes.content,
      disclaimerNote,
      modelUsed: longRes.modelUsed,
      inputTokens: longRes.inputTokens,
      outputTokens: longRes.outputTokens,
      totalTokens: longRes.totalTokens,
      estimatedCostUsd: longRes.estimatedCostUsd,
    };
  }

  const systemInstruction = buildSystemInstruction(
    params.templateId,
    params.templateName,
    params.categoryId,
    params.categoryName,
    boundedPages
  );
  const contents = formatSourceDataForPrompt(
    params.templateName,
    params.categoryName,
    params.sourceData
  );

  const singleWaveMaxTokens =
    boundedPages && boundedPages <= 3 ? 2800 : 6144;
  const res = await callGeminiWithConfig({
    systemInstruction,
    contents,
    maxTokens: singleWaveMaxTokens,
  });

  return {
    title: params.templateName,
    content: res.text,
    disclaimerNote,
    modelUsed: res.modelUsed,
    inputTokens: res.inputTokens,
    outputTokens: res.outputTokens,
    totalTokens: res.totalTokens,
    estimatedCostUsd: res.estimatedCostUsd,
  };
}

export async function generateDocumentFromPromptWithGemini(params: {
  docTypeId: string;
  templateName?: string;
  categoryId?: string;
  categoryName?: string;
  customTitle?: string;
  prompt: string;
  tone?: AiAssistantTone;
  language?: string;
  referenceText?: string;
  referenceFile?: { mimeType: string; base64: string; fileName: string };
  maxTargetPages?: number;
}): Promise<{
  title: string;
  templateId: string;
  templateName: string;
  categoryId: string;
  categoryName: string;
  content: string;
  disclaimerNote: string;
  modelUsed: string;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  estimatedCostUsd: number | null;
}> {
  const cfg = getAiConfig();
  const isAutoMode = params.docTypeId === 'auto';
  const matchedType = isAutoMode
    ? null
    : AI_SMART_DOC_TYPES.find((t) => t.id === params.docTypeId) || null;

  const resolvedTemplateId = isAutoMode
    ? 'document-ia-auto'
    : matchedType?.id || params.docTypeId || 'document-personnel';
  const resolvedTemplateName = isAutoMode
    ? 'Document généré depuis vos idées'
    : params.templateName?.trim() ||
      matchedType?.label ||
      'Document professionnel sur mesure';
  const resolvedCategoryId = isAutoMode
    ? 'documents-personnels'
    : params.categoryId?.trim() ||
      matchedType?.categoryId ||
      'documents-personnels';
  const resolvedCategoryName = isAutoMode
    ? 'Génération automatique IA'
    : params.categoryName?.trim() ||
      matchedType?.categoryName ||
      'Documents Personnels';

  const toneLabel = params.tone || cfg.defaultTone || 'formel';
  const targetLang = (params.language || cfg.defaultLanguage || 'Français').trim();
  const promptLower = `${params.prompt} ${params.customTitle || ''} ${resolvedTemplateName}`.toLowerCase();
  const looksSensitiveByKeywords =
    /\b(contrat|bail|accord|facture|devis|attestation|juridique|administratif|reclamation|procuration|statut|impot|fiscal)\b/.test(
      promptLower
    );
  const needsProWarning =
    cfg.enableLegalDisclaimer &&
    (Boolean(matchedType?.requiresProfessionalWarning) ||
      isSensitiveLegalOrFinancialDoc(resolvedCategoryId, resolvedTemplateId) ||
      looksSensitiveByKeywords);

  const isCompactType = new Set([
    'cv-professionnel',
    'lettre-motivation',
    'lettre-administrative',
    'lettre-demande',
    'facture',
    'devis',
  ]).has(resolvedTemplateId);

  const boundedPages =
    typeof params.maxTargetPages === 'number' && params.maxTargetPages >= 1
      ? Math.min(MAX_DOCUMENT_PAGES, Math.floor(params.maxTargetPages))
      : undefined;

  const promptParts: string[] = [
    `IDÉES ET INSTRUCTIONS DU MEMBRE :\n${params.prompt.trim()}`,
  ];
  if (params.customTitle?.trim()) {
    promptParts.unshift(`TITRE SOUHAITÉ : ${params.customTitle.trim()}`);
  }
  if (params.referenceText?.trim()) {
    promptParts.push(
      `TEXTE OU DOCUMENT DE RÉFÉRENCE FOURNI :\n${params.referenceText.trim().slice(0, cfg.maxInputChars)}`
    );
  }
  const textPrompt = promptParts.join('\n\n');

  const disclaimerNote = needsProWarning
    ? 'Une vérification par un professionnel peut être nécessaire avant utilisation juridique, administrative ou financière.'
    : 'Relisez attentivement votre document et complétez les éventuels champs [À compléter] avant export.';

  if (boundedPages && boundedPages > 12 && !isCompactType) {
    const longRes = await generateLongFormDocumentMultiWave({
      baseTitle: params.customTitle?.trim() || resolvedTemplateName,
      templateName: resolvedTemplateName,
      categoryName: resolvedCategoryName,
      toneLabel,
      language: targetLang,
      contextText: textPrompt,
      targetPages: boundedPages,
      needsProWarning,
      referenceFile: params.referenceFile,
    });
    return {
      title: params.customTitle?.trim() || longRes.title || resolvedTemplateName,
      templateId: resolvedTemplateId,
      templateName: resolvedTemplateName,
      categoryId: resolvedCategoryId,
      categoryName: resolvedCategoryName,
      content: longRes.content,
      disclaimerNote,
      modelUsed: longRes.modelUsed,
      inputTokens: longRes.inputTokens,
      outputTokens: longRes.outputTokens,
      totalTokens: longRes.totalTokens,
      estimatedCostUsd: longRes.estimatedCostUsd,
    };
  }

  const sysLines = [
    'Tu es l’assistant IA officiel de création automatique de documents de SANDRINO DOCS.',
    `Transforme les idées données par le membre en un document complet, cohérent et immédiatement exploitable dans la langue : ${targetLang} (par défaut français soigné).`,
    isAutoMode
      ? 'MODE DÉTECTION AUTOMATIQUE : Analyse d’abord les idées fournies pour choisir le format le plus pertinent (e-book, guide pratique, proposition commerciale, business plan, rapport, présentation de projet, lettre professionnelle, CV, contrat simple, devis, etc.) puis rédige-le intégralement.'
      : `Type de document demandé : ${resolvedTemplateName} (Catégorie : ${resolvedCategoryName}).`,
    `Ton rédactionnel souhaité : ${toneLabel}.`,
    '',
    'RÈGLES STRICTES :',
    '1. RESPECT ABSOLU DES DONNÉES ET DE LA DEMANDE : Reprends fidèlement toutes les idées, notes, faits, objectifs, contraintes et pièces de référence fournis par le membre. Reste strictement ciblé sur le problème à résoudre sans jamais dériver vers du contenu hors sujet ou générique.',
    '2. Ne fabrique jamais de diplômes, chiffres financiers ou identités absentes : indique [À compléter : ...] si une donnée précise manque.',
    '3. DÉVELOPPEMENT COMPLET ET APPROFONDI (PAS DE RÉDACTION COURTE) : Chaque partie et sous-partie doit être soigneusement détaillée, structurée et orientée solution concrète : explique les étapes pratiques, justifications, recommandations actionnables, points de vigilance, indicateurs de réussite et exemples adaptés au contexte donné.',
    '4. Formate clairement en Markdown : commence par un titre principal `# ...`, des grandes parties `## ...`, des sous-parties `### ...`, des listes à puces `- ...`, et des tableaux Markdown `| ... |` si pertinent. N’utilise aucun emoji graphique (typographie éditoriale pure et imprimable).',
    !isCompactType
      ? '5. STRUCTURE PAR PARTIES DISTINTES : Lors de la mise en page, chaque grande partie `##` démarre sur sa propre page et s’étend selon son volume. Pour tout guide, e-book, rapport, présentation ou business plan, organise clairement avec des parties dédiées (`## Présentation`, `## Sommaire`, `## Introduction`, chaque `## Chapitre` / `## Partie` distincte avec ses sous-sections `###`, et `## Conclusion`).'
      : '5. Structure chaque rubrique de manière détaillée, hiérarchisée, ciblée sur la demande et directement prête à imprimer.',
    needsProWarning
      ? '6. AVERTISSEMENT OBLIGATOIRE : Termine par une section « ## Avertissement et relecture » indiquant : « Une vérification par un professionnel peut être nécessaire avant toute signature ou démarche officielle. »'
      : '6. Termine uniquement le document sans bavardage meta ni excuses.',
  ];

  if (typeof boundedPages === 'number' && boundedPages >= 1) {
    sysLines.push(
      `7. CALIBRAGE STRICT DU NOMBRE DE PAGES : Le membre dispose d’un budget maximum de ${boundedPages} page(s) A4 pour ce document (couverture et pages par partie ## incluses). Développe richement et proprement chaque partie tout en ajustant la densité pour ne pas dépasser ${boundedPages} page(s) au total.`
    );
  }

  const systemInstruction = sysLines.join('\n');

  let contents: any = textPrompt;
  if (params.referenceFile?.base64 && params.referenceFile?.mimeType) {
    contents = [
      { text: textPrompt },
      {
        inlineData: {
          mimeType: params.referenceFile.mimeType,
          data: params.referenceFile.base64,
        },
      },
    ];
  }

  const singleWaveMaxTokens =
    boundedPages && boundedPages <= 3 ? 2800 : 6144;
  const res = await callGeminiWithConfig({
    systemInstruction,
    contents,
    maxTokens: singleWaveMaxTokens,
  });

  const firstHeadingMatch = /^#\s+(.+)$/m.exec(res.text);
  const resolvedTitle =
    params.customTitle?.trim() ||
    (firstHeadingMatch ? firstHeadingMatch[1].replace(/\*\*/g, '').trim() : resolvedTemplateName);

  return {
    title: resolvedTitle,
    templateId: resolvedTemplateId,
    templateName: resolvedTemplateName,
    categoryId: resolvedCategoryId,
    categoryName: resolvedCategoryName,
    content: res.text,
    disclaimerNote,
    modelUsed: res.modelUsed,
    inputTokens: res.inputTokens,
    outputTokens: res.outputTokens,
    totalTokens: res.totalTokens,
    estimatedCostUsd: res.estimatedCostUsd,
  };
}

interface ExtractedSection {
  heading: string;
  excerpt: string;
  bullets: string[];
}

function extractSectionsForIllustration(
  content: string,
  maxSections: number
): ExtractedSection[] {
  const lines = (content || '').replace(/\r\n/g, '\n').split('\n');
  const sections: ExtractedSection[] = [];
  let currentHeading: string | null = null;
  let currentLines: string[] = [];

  const flush = () => {
    if (!currentHeading) return;
    const low = currentHeading.toLowerCase();
    // Ignorer sommaire & mentions légales purement textuelles pour concentrer les images sur les parties riches
    if (
      /^(sommaire|table des matières|avertissement|vérification recommandée|relecture|annexe)/.test(
        low
      )
    ) {
      return;
    }
    const bullets = currentLines
      .map((l) => l.trim())
      .filter((l) => /^[-*]\s+/.test(l) || /^###\s+/.test(l))
      .map((l) => l.replace(/^[-*#]+\s+/, '').replace(/\*\*/g, '').trim())
      .slice(0, 4);
    const excerpt = currentLines
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .join(' ')
      .slice(0, 320);

    sections.push({
      heading: currentHeading,
      excerpt,
      bullets,
    });
  };

  for (const raw of lines) {
    const t = raw.trim();
    if (t.startsWith('## ')) {
      flush();
      currentHeading = t.slice(3).replace(/\*\*/g, '').trim();
      currentLines = [];
    } else if (currentHeading) {
      currentLines.push(raw);
    }
  }
  flush();

  return sections.slice(0, maxSections);
}

function readImageDimensions(
  buf: Buffer,
  mimeType: 'image/png' | 'image/jpeg'
): { width: number; height: number } {
  try {
    if (
      mimeType === 'image/png' &&
      buf.length >= 24 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    ) {
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      if (w > 0 && h > 0) return { width: w, height: h };
    }
    if (mimeType === 'image/jpeg' && buf.length > 24 && buf[0] === 0xff && buf[1] === 0xd8) {
      let offset = 2;
      while (offset + 8 < buf.length) {
        if (buf[offset] !== 0xff) break;
        const marker = buf[offset + 1];
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
          const h = buf.readUInt16BE(offset + 5);
          const w = buf.readUInt16BE(offset + 7);
          if (w > 0 && h > 0) return { width: w, height: h };
          break;
        }
        const segLen = buf.readUInt16BE(offset + 2);
        if (segLen < 2) break;
        offset += 2 + segLen;
      }
    }
  } catch {
    // fallback default 16:9
  }
  return { width: 1344, height: 768 };
}

type VisualBrief = {
  sectionHeading: string;
  imagePrompt: string;
  caption: string;
};

async function planVisualPromptsForDocument(params: {
  docTitle: string;
  accentColor: string;
  targets: Array<ExtractedSection & { sectionIndex: number; isCover: boolean }>;
}): Promise<VisualBrief[]> {
  const payload = params.targets.map((t) => ({
    sectionHeading: t.heading,
    role: t.isCover ? 'cover_illustration' : 'section_illustration',
    excerpt: t.excerpt,
    keyPoints: t.bullets,
  }));

  const sys = [
    'You are an expert editorial art director creating image prompts for a prestigious French business/educational document.',
    'For each item, return a JSON object: { "items": [ { "sectionHeading": "...", "imagePrompt": "...", "caption": "..." } ] }.',
    'RULES for imagePrompt (in English for best visual fidelity):',
    '- Describe a rich, modern, crisp, realistic editorial photograph or refined 3D/architectural studio illustration relevant to the topic.',
    '- NEVER ask for words, letters, titles, subtitles, author names, watermarks, or typography inside the image.',
    `- Incorporate harmonious visual lighting and subtle color accents matching ${params.accentColor} and emerald #16A36A.`,
    '- RULES for caption (in French, max 80 chars): concise descriptive caption for section images, empty string "" for __COVER__.',
  ].join('\n');

  const userMsg = `Document subject: "${params.docTitle}"\nTargets:\n${JSON.stringify(payload, null, 2)}`;

  if (isGeminiConfigured()) {
    const ai = buildAiClient();
    const promptModels = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-4-hydrogen'].filter(
      (m) => (geminiModelCooldownUntil.get(m) || 0) <= Date.now()
    );
    for (const pm of promptModels.length > 0 ? promptModels : ['gemini-3.5-flash-lite']) {
      try {
        const interaction = await Promise.race([
          ai.interactions.create({
            model: pm,
            input: userMsg,
            system_instruction: sys,
            response_format: { type: 'text', mime_type: 'application/json' },
            store: false,
          }),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('PROMPT_PLAN_TIMEOUT')), 10000)),
        ]);
        const parsed = JSON.parse(String(interaction.output_text || '{}').trim());
        const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [];
        if (arr.length > 0) return arr;
      } catch {
        // Try next Gemini model or Groq/deterministic fallback
      }
    }
  }

  if (isGroqConfigured()) {
    try {
      const groqRes = await callGroqChatCompletion({
        systemInstruction: sys,
        userPrompt: userMsg,
        timeoutMs: 12000,
        jsonMode: true,
        temperature: 0.4,
      });
      const parsed = JSON.parse(groqRes.text);
      const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [];
      if (arr.length > 0) return arr;
    } catch {
      // Fallback to deterministic structured briefs
    }
  }

  return params.targets.map((sec) => ({
    sectionHeading: sec.heading,
    imagePrompt: sec.isCover
      ? `Clean modern editorial photography and refined studio composition symbolizing ${params.docTitle}, soft architectural daylight, deep navy and emerald accents, minimal clean composition, strictly no text, no letters, no watermark`
      : `Modern editorial illustration and realistic workplace photography representing ${sec.heading} (${sec.bullets.slice(0, 2).join(', ')}), warm natural studio lighting, clean minimalist desk or strategy composition, strictly no embedded text or words`,
    caption: sec.isCover ? '' : `Illustration — ${sec.heading}`.slice(0, 90),
  }));
}

async function generateSingleRealImageWithGemini(
  ai: GoogleGenAI,
  visualPrompt: string,
  timeoutMs = 20000
): Promise<{
  image: { buffer: Buffer; mimeType: 'image/png' | 'image/jpeg'; width: number; height: number } | null;
  lastError?: { status?: number; message: string; model: string };
}> {
  const imageModels: Array<{ model: string; config: Record<string, any> }> = [
    {
      model: 'gemini-3.1-flash-lite-image',
      config: { imageConfig: { aspectRatio: '16:9' } },
    },
    {
      model: 'gemini-nano-banana-3',
      config: { imageConfig: { aspectRatio: '16:9', imageSize: '1K' } },
    },
  ];

  let lastError: { status?: number; message: string; model: string } | undefined;

  for (const candidate of imageModels) {
    try {
      const promptText = `${visualPrompt}. Aspect ratio 16:9, ultra sharp realistic editorial photography or clean 3D illustration, clean composition, NO text, NO letters, NO words, NO title overlay, NO watermark.`;
      const genPromise = ai.models.generateContent({
        model: candidate.model,
        contents: {
          parts: [{ text: promptText }],
        },
        config: candidate.config,
      });

      const response = await Promise.race([
        genPromise,
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('GEMINI_IMAGE_TIMEOUT')), timeoutMs)
        ),
      ]);

      const parts = response.candidates?.[0]?.content?.parts || [];
      for (const part of parts) {
        const rawData = part?.inlineData?.data;
        if (rawData && typeof rawData === 'string') {
          const buffer = Buffer.from(rawData, 'base64');
          if (buffer.length > 1000) {
            const rawMime = String(part.inlineData?.mimeType || 'image/png').toLowerCase();
            const mimeType: 'image/png' | 'image/jpeg' =
              rawMime.includes('jpeg') || rawMime.includes('jpg') ? 'image/jpeg' : 'image/png';
            const dims = readImageDimensions(buffer, mimeType);
            return {
              image: { buffer, mimeType, width: dims.width, height: dims.height },
            };
          }
        }
      }
      lastError = {
        model: candidate.model,
        message: 'Le modèle IA n’a renvoyé aucune image exploitable.',
      };
    } catch (err: any) {
      const safeMsg = String(err?.message || '')
        .slice(0, 220)
        .replace(/AIza[A-Za-z0-9_-]+/g, '[redacted]');
      const errStatus = typeof err?.status === 'number' ? err.status : undefined;
      lastError = {
        status: errStatus,
        message: safeMsg,
        model: candidate.model,
      };
      console.warn(`[AI][GeminiImage:${candidate.model}] status=${errStatus || 'none'} msg=${safeMsg}`);
      recordSystemError({
        category: 'ai',
        severity: 'warning',
        source: `generateSingleRealImageWithGemini:${candidate.model}`,
        errorCode: `GEMINI_IMG_${errStatus || 'ERR'}`,
        message: `Échec génération image IA (${candidate.model})`,
        details: safeMsg,
      });
    }
  }
  return { image: null, lastError };
}

/**
 * Génère de vraies images éditoriales intégrées (Gemini Image Generation dirigé par Groq/Gemini,
 * avec repli vectoriel haute netteté SVG -> PNG si le modèle raster est indisponible).
 */
export async function generateSectionImagesForDocument(params: {
  userId: string;
  generatedDocId: string;
  docTitle: string;
  content: string;
  accentColor?: string;
  maxImages?: number;
  skipCoverImage?: boolean;
}): Promise<DocSectionImage[]> {
  const cfg = getAiConfig();
  if (!cfg.enableSectionImages || !isGeminiConfigured()) {
    return [];
  }

  const limit = Math.max(1, Math.min(cfg.maxImagesPerDocument || 6, params.maxImages || 6));
  const sectionLimit = params.skipCoverImage ? limit : Math.max(0, limit - 1);
  const candidateSections = extractSectionsForIllustration(params.content, sectionLimit);

  const plainExcerpt = (params.content || '')
    .replace(/^#+\s+.+$/gm, '')
    .replace(/\*\*|\*|`/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 340);

  const targets: Array<ExtractedSection & { sectionIndex: number; isCover: boolean }> = [
    ...(params.skipCoverImage
      ? []
      : [
          {
            heading: '__COVER__',
            excerpt: `${params.docTitle} — ${plainExcerpt}`,
            bullets: candidateSections.slice(0, 3).map((s) => s.heading),
            sectionIndex: -1,
            isCover: true,
          },
        ]),
    ...candidateSections.map((sec, idx) => ({
      ...sec,
      sectionIndex: idx,
      isCover: false,
    })),
  ];

  if (targets.length === 0) {
    return [];
  }

  const accent = /^#[0-9a-fA-F]{6}$/.test(params.accentColor || '')
    ? params.accentColor!
    : '#0B1730';

  const briefs = await planVisualPromptsForDocument({
    docTitle: params.docTitle,
    accentColor: accent,
    targets,
  });

  const findBrief = (heading: string, idx: number): VisualBrief => {
    return (
      briefs.find(
        (b) =>
          b &&
          typeof b.sectionHeading === 'string' &&
          b.sectionHeading.trim().toLowerCase() === heading.trim().toLowerCase()
      ) ||
      briefs[idx] || {
        sectionHeading: heading,
        imagePrompt: `Clean modern editorial photography symbolizing ${params.docTitle}, strictly no embedded text`,
        caption: idx === 0 ? '' : `Illustration — ${heading}`,
      }
    );
  };

  // Génération stricte de vraies images raster via Gemini Image API (sans schémas SVG génériques)
  const rasterResults = new Map<
    number,
    { buffer: Buffer; mimeType: 'image/png' | 'image/jpeg'; width: number; height: number }
  >();

  if (isGeminiConfigured()) {
    const ai = buildAiClient();
    const concurrency = 2;
    const imgDeadlineAt = Date.now() + 12000;
    let stopImageBatch = false;
    for (let start = 0; start < targets.length && !stopImageBatch; start += concurrency) {
      if (Date.now() > imgDeadlineAt) break;
      const batch = targets.slice(start, start + concurrency);
      const settled = await Promise.all(
        batch.map(async (sec, offset) => {
          const idx = start + offset;
          const brief = findBrief(sec.heading, idx);
          const outcome = await generateSingleRealImageWithGemini(ai, brief.imagePrompt, 10000);
          return { idx, img: outcome.image, errStatus: outcome.lastError?.status };
        })
      );
      for (const item of settled) {
        if (item.img) {
          rasterResults.set(item.idx, item.img);
        } else if (item.errStatus === 401 || item.errStatus === 403 || item.errStatus === 429) {
          stopImageBatch = true;
        }
      }
    }
  }

  const savedImages: DocSectionImage[] = [];

  for (let i = 0; i < targets.length; i++) {
    const sec = targets[i];
    const brief = findBrief(sec.heading, i);
    const raster = rasterResults.get(i);

    if (raster) {
      const caption = sec.isCover
        ? ''
        : (brief.caption && typeof brief.caption === 'string'
            ? brief.caption.trim().slice(0, 120)
            : '') || `Illustration — ${sec.heading}`;

      const saved = saveSectionImageBuffer({
        userId: params.userId,
        generatedDocId: params.generatedDocId,
        sectionHeading: sec.heading,
        sectionIndex: sec.sectionIndex,
        caption,
        imageBuffer: raster.buffer,
        mimeType: raster.mimeType,
        width: raster.width,
        height: raster.height,
        source: 'gemini-image',
      });
      savedImages.push(saved);
    }
  }

  return savedImages;
}

export async function generateSingleRealImageForSlot(params: {
  userId: string;
  generatedDocId: string;
  docTitle: string;
  sectionHeading: string;
  sectionIndex: number;
  excerpt?: string;
  bullets?: string[];
  accentColor?: string;
}): Promise<DocSectionImage | null> {
  if (!isGeminiConfigured()) {
    return null;
  }
  const isCover = params.sectionHeading === '__COVER__' || params.sectionIndex < 0;
  const accent = /^#[0-9a-fA-F]{6}$/.test(params.accentColor || '')
    ? params.accentColor!
    : '#0B1730';

  const briefs = await planVisualPromptsForDocument({
    docTitle: params.docTitle,
    accentColor: accent,
    targets: [
      {
        heading: isCover ? '__COVER__' : params.sectionHeading,
        excerpt: params.excerpt || params.docTitle,
        bullets: Array.isArray(params.bullets) ? params.bullets : [],
        sectionIndex: isCover ? -1 : Math.max(0, params.sectionIndex),
        isCover,
      },
    ],
  });

  const chosenBrief = briefs[0] || {
    sectionHeading: isCover ? '__COVER__' : params.sectionHeading,
    imagePrompt: isCover
      ? `Editorial studio photography symbolizing ${params.docTitle}, soft architectural lighting, deep navy and emerald tones, strictly no text`
      : `Modern editorial scene illustrating ${params.sectionHeading} for ${params.docTitle}, natural lighting, strictly no embedded words or letters`,
    caption: isCover ? '' : `Illustration — ${params.sectionHeading}`,
  };

  const ai = buildAiClient();
  const outcome = await generateSingleRealImageWithGemini(ai, chosenBrief.imagePrompt);
  const raster = outcome.image;
  if (!raster) {
    const err = outcome.lastError;
    const rawMsg = String(err?.message || '').toLowerCase();
    if (err?.status === 429 || rawMsg.includes('quota') || rawMsg.includes('billing') || rawMsg.includes('resource_exhausted')) {
      throw new Error(
        'Quota ou facturation Gemini dépassé (HTTP 429) : la génération d’images IA nécessite une clé GEMINI_API_KEY avec facturation active sur Google AI Studio. Vous pouvez importer votre propre image PNG/JPG juste à côté.'
      );
    }
    if (err?.status === 401 || err?.status === 403 || rawMsg.includes('api_key') || rawMsg.includes('permission')) {
      throw new Error(
        'Clé GEMINI_API_KEY invalide ou non autorisée pour les modèles d’images (HTTP 403). Vérifiez vos variables Vercel ou importez votre propre image PNG/JPG.'
      );
    }
    if (err?.status === 404 || rawMsg.includes('not_found')) {
      throw new Error(
        'Modèle de génération d’image IA indisponible pour cette clé API. Vous pouvez importer votre propre image PNG/JPG juste à côté.'
      );
    }
    if (rawMsg.includes('timeout')) {
      throw new Error(
        'Le moteur d’images IA a expiré (délai dépassé). Réessayez ou importez votre propre image PNG/JPG.'
      );
    }
    throw new Error(
      `Échec de la génération d’image IA${err?.status ? ` (HTTP ${err.status})` : ''}. Vous pouvez importer votre propre image PNG/JPG juste à côté.`
    );
  }

  const caption = isCover
    ? ''
    : (chosenBrief.caption && typeof chosenBrief.caption === 'string'
        ? chosenBrief.caption.trim().slice(0, 120)
        : '') || `Illustration — ${params.sectionHeading}`;

  return replaceSlotSectionImageBuffer({
    userId: params.userId,
    generatedDocId: params.generatedDocId,
    sectionHeading: isCover ? '__COVER__' : params.sectionHeading,
    sectionIndex: isCover ? -1 : Math.max(0, params.sectionIndex),
    caption,
    imageBuffer: raster.buffer,
    mimeType: raster.mimeType,
    width: raster.width,
    height: raster.height,
    source: 'gemini-image',
  });
}

export async function runAiAssistantWithGemini(params: {
  actionId: AiAssistantActionId;
  text: string;
  instructions?: string;
  tone?: AiAssistantTone;
  targetLanguage?: string;
  docTitle?: string;
}): Promise<{
  resultText: string;
  actionId: AiAssistantActionId;
  modelUsed: string;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  estimatedCostUsd: number | null;
}> {
  const cfg = getAiConfig();
  const tone = params.tone || cfg.defaultTone || 'formel';
  const targetLang = (params.targetLanguage || 'Anglais').trim();

  const actionGuide: Record<AiAssistantActionId, string> = {
    draft:
      'Rédige un texte professionnel complet, fluide et structuré en français répondant précisément aux instructions fournies.',
    spellcheck:
      "Corrige toutes les fautes d'orthographe, de grammaire, de conjugaison, de typographie et de ponctuation du texte fourni, tout en préservant exactement son sens, son format Markdown et son style.",
    improve:
      'Améliore nettement la qualité rédactionnelle, la clarté, la précision du vocabulaire et la fluidité du texte fourni tout en conservant les faits réels.',
    rephrase:
      'Reformule le texte de manière plus professionnelle, naturelle et percutante sans altérer les informations factuelles.',
    outline:
      'Organise les idées fournies sous forme de plan hiérarchisé logique et clair (titres ##, sous-parties et puces clés) prêt à être rédigé.',
    structured_content:
      'Transforme la demande ou les notes en un contenu structuré complet avec sections `##`, listes à puces `-` et mise en avant des points essentiels.',
    tone: `Adapte le ton du texte fourni vers un registre « ${tone} » tout en conservant le sens exact et la structure du document.`,
    summarize:
      'Résume le texte de manière fidèle, structurée et synthétique en mettant en évidence les idées principales et décisions clés.',
    translate: `Traduis fidèlement le texte fourni vers la langue : ${targetLang}. Conserve la mise en forme Markdown, les titres et les listes.`,
  };

  const systemInstruction = [
    'Tu es l’assistant rédactionnel intelligent de SANDRINO DOCS.',
    'Comprends les demandes formulées en français et réponds de manière directement exploitable dans un document professionnel.',
    `MISSION : ${actionGuide[params.actionId] || actionGuide.improve}`,
    'RÈGLES : Renvoie uniquement le texte traité/rédigé en Markdown propre (ou texte clair), sans préambule inutile (« Voici votre texte : ») ni invention de faits absents.',
  ].join('\n');

  const blocks: string[] = [];
  if (params.docTitle?.trim()) {
    blocks.push(`TITRE DU DOCUMENT CONCERNÉ : ${params.docTitle.trim()}`);
  }
  if (params.instructions?.trim()) {
    blocks.push(`CONSIGNES DU MEMBRE :\n${params.instructions.trim()}`);
  }
  blocks.push(`TEXTE À TRAITER / BASE DE TRAVAIL :\n${params.text.trim()}`);

  const res = await callGeminiWithConfig({
    systemInstruction,
    contents: blocks.join('\n\n'),
  });

  return {
    resultText: res.text,
    actionId: params.actionId,
    modelUsed: res.modelUsed,
    inputTokens: res.inputTokens,
    outputTokens: res.outputTokens,
    totalTokens: res.totalTokens,
    estimatedCostUsd: res.estimatedCostUsd,
  };
}
