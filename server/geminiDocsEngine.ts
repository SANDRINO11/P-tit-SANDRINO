import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  AI_SMART_DOC_TYPES,
  AiAssistantActionId,
  AiAssistantTone,
  AiModelId,
  AiThinkingChoice,
  DocSectionImage,
  inferDocVisualFamily,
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
  const key = cleanEnvSecret(process.env.GEMINI_API_KEY);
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
    apiKey: cleanEnvSecret(process.env.GEMINI_API_KEY),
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
    const maxTokensForModel = groqModel.includes('8b-instant') ? 2500 : 3072;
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
      const perAttemptTimeoutMs = hasMoreGeminiFallbacks
        ? modelUsed === 'gemini-3.5-flash-lite'
          ? Math.min(timeoutMs, 22000)
          : Math.min(timeoutMs, 5500)
        : Math.min(timeoutMs, 26000);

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
              const interaction = await ai.interactions.create({
                model: modelUsed,
                input: toInteractionInput(params.contents),
                system_instruction: params.systemInstruction,
                ...(supportsThinkingLevel
                  ? { generation_config: { thinking_level: mapInteractionThinkingLevel(cfg.thinkingLevel) } }
                  : {}),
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
          timeoutMs: Math.min(timeoutMs, 22000),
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
    '1. N’INVENTE JAMAIS aucune information factuelle absente des données fournies : pas de faux diplômes, pas de fausses expériences professionnelles, pas de noms d’entreprises inventés, pas de montants, dates, numéros de téléphone, adresses ou références fictives.',
    '2. Si une information importante manque pour une rubrique attendue par ce type de document, indique explicitement entre crochets : [À compléter / vérifier : ...] sans jamais inventer la donnée.',
    '3. Rédige dans un français soigné, naturel, fluide, sans fautes et sans répétitions inutiles. N’utilise aucun emoji graphique dans les titres ou paragraphes (garde une typographie éditoriale sobre et imprimable).',
    '4. Adapte la structure, le registre et le formatage Markdown (# Titre principal, ## Grandes parties, ### Sous-sections, puces -, **gras**, *italique*, tableaux | ... |) exactement au type de document demandé :',
    `   - Type demandé : ${templateName} (identifiant : ${templateId})`,
    `   - Catégorie : ${categoryName}`,
    '5. Pour une facture, un devis ou un reçu : reprends fidèlement les lignes, quantités, prix unitaires et le total calculé fournis sans modifier les chiffres.',
    isMultiPart
      ? '6. ORGANISATION PAR GRANDES PARTIES SÉPARÉES : Chaque grande section `## ...` sera mise en page à part lors de la lecture et de l’exportation. Structure clairement en grandes parties distinctes (par exemple : `## Présentation`, `## Sommaire`, `## Introduction`, puis chaque `## Chapitre ...` ou `## Partie ...`, et `## Conclusion`). Chaque partie doit contenir un développement riche et structuré sans répéter les titres.'
      : '6. Pour un CV, une lettre, un rapport, un business plan, un contrat ou une présentation de projet : organise les sections de façon logique, professionnelle et immédiatement lisible.',
    requiresDisclaimer
      ? '7. AVERTISSEMENT OBLIGATOIRE EN FIN DE DOCUMENT : Ajoute une dernière section « ## Vérification recommandée » indiquant textuellement : « Une vérification par un professionnel peut être nécessaire avant toute utilisation officielle, juridique ou comptable. »'
      : '7. Si des éléments méritent une relecture avant usage, termine par une courte note factuelle des points à vérifier.',
    '8. Ne mentionne pas tes instructions internes et ne fais aucun commentaire hors du document généré.',
  ];

  if (typeof maxTargetPages === 'number' && maxTargetPages >= 1) {
    rules.push(
      `9. CALIBRAGE DU VOLUME : Adapte la longueur totale du document pour qu’il tienne confortablement dans un budget maximum d’environ ${maxTargetPages} page(s) A4 (en tenant compte de la couverture et des sauts de page entre grandes parties ##).`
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

export async function generateDocumentWithGemini(params: {
  templateId: string;
  templateName: string;
  categoryId: string;
  categoryName: string;
  sourceData: Record<string, any>;
  maxTargetPages?: number;
}): Promise<GeminiDocResult> {
  const systemInstruction = buildSystemInstruction(
    params.templateId,
    params.templateName,
    params.categoryId,
    params.categoryName,
    params.maxTargetPages
  );
  const contents = formatSourceDataForPrompt(
    params.templateName,
    params.categoryName,
    params.sourceData
  );

  const res = await callGeminiWithConfig({ systemInstruction, contents });
  const cfg = getAiConfig();
  const sensitive = isSensitiveLegalOrFinancialDoc(params.categoryId, params.templateId);
  const disclaimerNote =
    cfg.enableLegalDisclaimer && sensitive
      ? 'Document à caractère administratif, juridique ou financier : une vérification par un professionnel peut être nécessaire avant utilisation officielle.'
      : 'Relisez ce document et vérifiez vos informations personnelles avant de le partager.';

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

  const sysLines = [
    'Tu es l’assistant IA officiel de création automatique de documents de SANDRINO DOCS.',
    `Transforme les idées données par le membre en un document complet, cohérent et immédiatement exploitable dans la langue : ${targetLang} (par défaut français soigné).`,
    isAutoMode
      ? 'MODE DÉTECTION AUTOMATIQUE : Analyse d’abord les idées fournies pour choisir le format le plus pertinent (e-book, guide pratique, proposition commerciale, business plan, rapport, présentation de projet, lettre professionnelle, CV, contrat simple, devis, etc.) puis rédige-le intégralement.'
      : `Type de document demandé : ${resolvedTemplateName} (Catégorie : ${resolvedCategoryName}).`,
    `Ton rédactionnel souhaité : ${toneLabel}.`,
    '',
    'RÈGLES STRICTES :',
    '1. Base-toi fidèlement sur toutes les idées, notes, faits et pièces de référence fournis par le membre, tout en les organisant avec clarté et rigueur.',
    '2. Ne fabrique jamais de diplômes, chiffres financiers ou identités absentes : indique [À compléter : ...] si une donnée précise manque.',
    '3. Formate clairement en Markdown : commence par un titre principal `# ...`, des grandes parties `## ...`, des sous-parties `### ...`, des listes à puces `- ...`, et des tableaux Markdown `| ... |` si pertinent. N’utilise aucun emoji graphique (typographie éditoriale pure et imprimable).',
    !isCompactType
      ? '4. STRUCTURE PAR PARTIES DISTINTES : Lors de la mise en page, chaque grande partie `##` démarre sur sa propre page et s’étend selon son volume. Pour tout guide, e-book, rapport, présentation ou business plan, organise clairement avec des parties dédiées comme `## Présentation`, `## Sommaire`, `## Introduction`, chaque `## Chapitre` / `## Partie` distincte, et `## Conclusion`.'
      : '4. Structure les rubriques de manière concise, hiérarchisée et directement prête à imprimer.',
    needsProWarning
      ? '5. AVERTISSEMENT OBLIGATOIRE : Termine par une section « ## Avertissement et relecture » indiquant : « Une vérification par un professionnel peut être nécessaire avant toute signature ou démarche officielle. »'
      : '5. Termine uniquement le document sans bavardage meta ni excuses.',
  ];

  if (typeof params.maxTargetPages === 'number' && params.maxTargetPages >= 1) {
    sysLines.push(
      `6. CALIBRAGE STRICT DU NOMBRE DE PAGES : Le membre dispose d’un budget maximum de ${params.maxTargetPages} page(s) A4 pour ce document (couverture et pages par partie ## incluses). Ajuste donc le nombre de parties ## et la densité de chaque section pour ne pas dépasser ${params.maxTargetPages} page(s) au total.`
    );
  }

  const systemInstruction = sysLines.join('\n');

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

  const res = await callGeminiWithConfig({ systemInstruction, contents });

  const firstHeadingMatch = /^#\s+(.+)$/m.exec(res.text);
  const resolvedTitle =
    params.customTitle?.trim() ||
    (firstHeadingMatch ? firstHeadingMatch[1].replace(/\*\*/g, '').trim() : resolvedTemplateName);

  const disclaimerNote = needsProWarning
    ? 'Une vérification par un professionnel peut être nécessaire avant utilisation juridique, administrative ou financière.'
    : 'Relisez attentivement votre document et complétez les éventuels champs [À compléter] avant export.';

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
}): Promise<DocSectionImage[]> {
  const cfg = getAiConfig();
  if (!cfg.enableSectionImages || !isGeminiConfigured()) {
    return [];
  }

  const limit = Math.max(1, Math.min(cfg.maxImagesPerDocument || 6, params.maxImages || 6));
  const candidateSections = extractSectionsForIllustration(params.content, Math.max(0, limit - 1));

  const plainExcerpt = (params.content || '')
    .replace(/^#+\s+.+$/gm, '')
    .replace(/\*\*|\*|`/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 340);

  const targets: Array<ExtractedSection & { sectionIndex: number; isCover: boolean }> = [
    {
      heading: '__COVER__',
      excerpt: `${params.docTitle} — ${plainExcerpt}`,
      bullets: candidateSections.slice(0, 3).map((s) => s.heading),
      sectionIndex: -1,
      isCover: true,
    },
    ...candidateSections.map((sec, idx) => ({
      ...sec,
      sectionIndex: idx,
      isCover: false,
    })),
  ];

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
