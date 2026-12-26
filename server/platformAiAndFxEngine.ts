import { GoogleGenAI } from '@google/genai';
import type { BusinessIdeaStructured } from './platformModulesEngine.js';
import {
  discoverGroqChatModels,
  getAiPoolSummary,
  getSharedAiPoolTargets,
  hasAnyAiKey,
} from './aiKeyPool.js';

export function isGeminiKeyReady(): boolean {
  return hasAnyAiKey();
}

export function getPlatformAiPoolSummary() {
  return getAiPoolSummary();
}

function buildGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function callSingleGeminiKey(params: {
  envName: string;
  apiKey: string;
  systemInstruction: string;
  input: string;
  jsonSchema?: Record<string, any>;
  jsonMode?: boolean;
  temperature?: number;
}): Promise<string> {
  const ai = buildGeminiClient(params.apiKey);
  let lastError: any = null;

  // 1) Preferred AI Studio alias (fast & works natively in AI Studio)
  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: params.systemInstruction,
        input: params.input,
        store: false,
        ...(params.jsonSchema
          ? {
              response_format: {
                type: 'text' as const,
                mime_type: 'application/json' as const,
                schema: params.jsonSchema,
              },
            }
          : {}),
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('GEMINI_TIMEOUT')), 18000)
      ),
    ]);
    const text = String(interaction.output_text || '').trim();
    if (text) return text;
    lastError = new Error('Réponse vide (gemini-helium).');
  } catch (err: any) {
    lastError = err;
    const msg = String(err?.message || '');
    console.warn(`[PlatformAI][${params.envName}][gemini-helium] ${msg.slice(0, 140)}`);
    if (/API_KEY_INVALID|PERMISSION_DENIED|\b401\b/i.test(msg)) {
      throw err;
    }
  }

  // 2) Standard public Gemini models (for Vercel external keys like GEMINI_API_KEY_1 / _2)
  const publicModels = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  for (const model of publicModels) {
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model,
          contents: params.input,
          config: {
            systemInstruction: params.systemInstruction,
            ...(params.jsonMode || params.jsonSchema
              ? { responseMimeType: 'application/json' }
              : {}),
            temperature: typeof params.temperature === 'number' ? params.temperature : 0.4,
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('GEMINI_TIMEOUT')), 18000)
        ),
      ]);
      const text = String(response.text || '').trim();
      if (text) return text;
      lastError = new Error(`Réponse vide (${model}).`);
    } catch (fallbackErr: any) {
      lastError = fallbackErr;
      const msg = String(fallbackErr?.message || '');
      console.warn(`[PlatformAI][${params.envName}][${model}] ${msg.slice(0, 140)}`);
      if (/API_KEY_INVALID|PERMISSION_DENIED|\b401\b/i.test(msg)) {
        throw fallbackErr;
      }
    }
  }

  throw lastError || new Error(`Échec sur ${params.envName}.`);
}

async function callSingleGroqKey(params: {
  envName: string;
  groqKey: string;
  systemInstruction: string;
  input: string;
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
}): Promise<string> {
  const discovered = await discoverGroqChatModels(params.groqKey);
  const candidateModels = [
    ...new Set([
      ...discovered,
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
    ]),
  ].slice(0, 5);

  let lastError: any = null;

  for (const model of candidateModels) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 22000);
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.groqKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: typeof params.temperature === 'number' ? params.temperature : 0.4,
          max_tokens: params.maxTokens || 2048,
          ...(params.jsonMode && !model.toLowerCase().includes('qwen')
            ? { response_format: { type: 'json_object' } }
            : {}),
          messages: [
            { role: 'system', content: params.systemInstruction },
            { role: 'user', content: params.input },
          ],
        }),
        signal: controller.signal,
      });
      const rawBody = await response.text().catch(() => '');
      if (!response.ok) {
        const safeDetail = rawBody
          .slice(0, 140)
          .replace(/gsk_[A-Za-z0-9_-]+/g, '[redacted]')
          .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]');
        console.warn(`[PlatformAI][${params.envName}][${model}] HTTP ${response.status}: ${safeDetail}`);
        if (response.status === 401 || response.status === 403) {
          throw new Error(`API_KEY_INVALID: ${params.envName} invalide ou refusée.`);
        }
        lastError = new Error(`Groq HTTP ${response.status}`);
        continue;
      }
      const parsed = JSON.parse(rawBody);
      const text = String(parsed?.choices?.[0]?.message?.content || '').trim();
      if (text) return text;
      lastError = new Error(`Réponse vide (${model}).`);
    } catch (err: any) {
      if (/API_KEY_INVALID/i.test(String(err?.message || ''))) throw err;
      lastError = err;
      console.warn(`[PlatformAI][${params.envName}][${model}] ${String(err?.message || '').slice(0, 140)}`);
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new Error(`Échec Groq sur ${params.envName}.`);
}

async function callPlatformTextAi(params: {
  systemInstruction: string;
  input: string;
  jsonSchema?: Record<string, any>;
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
}): Promise<string> {
  const targets = getSharedAiPoolTargets();
  if (targets.length === 0) {
    throw new Error(
      'Aucune clé IA serveur (GEMINI_API_KEY_1, GEMINI_API_KEY_2, GEMINI_API_KEY ou GROQ_API_KEY) n’est détectée sur cet environnement. Vérifiez qu’elles sont activées pour Production puis relancez un Redeploy sur Vercel.'
    );
  }

  const errors: string[] = [];
  for (const target of targets) {
    try {
      if (target.provider === 'gemini') {
        return await callSingleGeminiKey({
          envName: target.envName,
          apiKey: target.key,
          systemInstruction: params.systemInstruction,
          input: params.input,
          jsonSchema: params.jsonSchema,
          jsonMode: params.jsonMode,
          temperature: params.temperature,
        });
      }
      return await callSingleGroqKey({
        envName: target.envName,
        groqKey: target.key,
        systemInstruction: params.systemInstruction,
        input: params.input,
        jsonMode: params.jsonMode || Boolean(params.jsonSchema),
        temperature: params.temperature,
        maxTokens: params.maxTokens,
      });
    } catch (err: any) {
      errors.push(`${target.envName}: ${String(err?.message || 'erreur').slice(0, 120)}`);
    }
  }

  const joined = errors.join(' | ');
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(joined)) {
    throw new Error('Quota temporairement atteint sur les services IA configurés. Réessayez dans quelques instants.');
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|\b401\b|\b403\b/i.test(joined) && targets.every((t) => joined.includes(t.envName))) {
    throw new Error('Les clés IA configurées (GEMINI_API_KEY_1 / GEMINI_API_KEY_2 / GROQ_API_KEY) sont invalides ou non autorisées. Vérifiez leurs valeurs dans Vercel.');
  }
  throw new Error('Le service d’intelligence artificielle est momentanément indisponible. Réessayez dans un instant.');
}

function formatGeminiError(err: any): string {
  const msg = String(err?.message || err || '');
  if (/aucune clé ia|n’est détectée|non configurée|les clés ia configurées/i.test(msg)) {
    return msg;
  }
  if (/403|401|PERMISSION_DENIED|API_KEY_INVALID/i.test(msg)) {
    return 'La clé API IA configurée sur le serveur est invalide ou non autorisée. Vérifiez GEMINI_API_KEY_1, GEMINI_API_KEY_2 ou GROQ_API_KEY dans les variables Production sur Vercel.';
  }
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    return 'Quota temporairement atteint sur le service IA. Réessayez dans quelques instants.';
  }
  return 'Le service d’intelligence artificielle est momentanément indisponible. Réessayez dans un instant.';
}

// ── MODULE 3 : OUTILS GRATUITS DE CRÉATION (SANS CRÉDIT DOCS) ────────────────
export type FreeCreationToolId =
  | 'letter_pro'
  | 'cover_letter'
  | 'pro_description'
  | 'sales_copy'
  | 'pro_message'
  | 'personal_pitch';

const CREATION_PROMPTS: Record<FreeCreationToolId, { label: string; guide: string }> = {
  letter_pro: {
    label: 'Lettre professionnelle',
    guide:
      'Rédige une lettre professionnelle formelle, claire et bien structurée (objet, formule d’appel, corps concis et convaincant, formule de politesse, signature).',
  },
  cover_letter: {
    label: 'Lettre de motivation',
    guide:
      'Rédige une lettre de motivation personnalisée, percutante et réaliste, mettant en valeur les compétences fournies pour le poste visé.',
  },
  pro_description: {
    label: 'Description professionnelle',
    guide:
      'Rédige une description professionnelle claire et crédible (profil LinkedIn, page entreprise, CV ou catalogue) prête à publier.',
  },
  sales_copy: {
    label: 'Texte commercial',
    guide:
      'Rédige un texte commercial persuasif mais honnête (accroche, problème, solution/bénéfices, appel à l’action clair) adapté au marché francophone et africain.',
  },
  pro_message: {
    label: 'Message professionnel',
    guide:
      'Rédige un message professionnel court, poli et efficace (e-mail ou WhatsApp selon le canal indiqué) prêt à envoyer.',
  },
  personal_pitch: {
    label: 'Présentation personnelle',
    guide:
      'Rédige une présentation personnelle structurée (version courte 30 secondes + version développée 1 minute) claire et valorisante.',
  },
};

export async function generateFreeCreationWithAi(params: {
  toolId: FreeCreationToolId;
  context: string;
  tone?: string;
  senderName?: string;
  recipient?: string;
}): Promise<{ title: string; content: string; toolLabel: string }> {
  const def = CREATION_PROMPTS[params.toolId];
  if (!def) throw new Error('Outil de création non reconnu.');
  const context = String(params.context || '').trim();
  if (context.length < 10) {
    throw new Error('Veuillez décrire votre besoin en au moins 10 caractères.');
  }

  try {
    const systemInstruction = [
      'Tu es le rédacteur professionnel gratuit de la plateforme SANDRINO.',
      def.guide,
      'Écris exclusivement en français naturel, soigné et directement exploitable.',
      'Ne mets pas de balises Markdown compliquées, ni de commentaires méta avant ou après le texte.',
      'N’invente pas de fausses références, de faux diplômes ni de chiffres mensongers : utilise uniquement les éléments fournis ou des espaces clairs à compléter entre crochets [ex: date].',
    ].join(' ');
    const promptInput = [
      `Outil demandé : ${def.label}`,
      params.tone ? `Ton souhaité : ${params.tone}` : '',
      params.senderName ? `Auteur / Expéditeur : ${params.senderName}` : '',
      params.recipient ? `Destinataire / Public cible : ${params.recipient}` : '',
      `Informations et objectif :\n${context.slice(0, 3500)}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const content = await callPlatformTextAi({
      systemInstruction,
      input: promptInput,
      temperature: 0.45,
      maxTokens: 2048,
    });
    if (!content) {
      throw new Error('Réponse vide reçue du service IA.');
    }
    return {
      title: `${def.label}${params.recipient ? ` — ${params.recipient.slice(0, 60)}` : ''}`,
      content,
      toolLabel: def.label,
    };
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
}

// ── MODULE 4 : GÉNÉRATEUR D'IDÉES BUSINESS ───────────────────────────────────
export async function generateBusinessIdeasWithAi(params: {
  domain: string;
  budget: string;
  skills: string;
  country: string;
  goal: string;
}): Promise<{ ideas: BusinessIdeaStructured[]; disclaimer: string }> {
  const domain = String(params.domain || '').trim();
  const budget = String(params.budget || '').trim();
  const skills = String(params.skills || '').trim();
  const country = String(params.country || '').trim();
  const goal = String(params.goal || '').trim();

  if (!domain || !budget || !country) {
    throw new Error('Veuillez renseigner au minimum votre domaine, votre budget de départ et votre pays.');
  }

  try {
    const systemInstruction =
      'Tu es un conseiller en entrepreneuriat réaliste et pragmatique adapté au marché africain et francophone. Propose exactement 3 idées d’activités commerciales concrètes, réalistes et adaptées au budget et au pays de l’utilisateur. Sois honnête sur les coûts et ne promets jamais de revenus garantis. Réponds uniquement en JSON valide : un tableau d’objets (ou un objet {"ideas":[...]}) ayant chacun les clés name, concept, targetCustomers, productsServices, estimatedStartupBudget, customerAcquisition, marketingStrategy, growthPotential.';
    const promptInput = [
      `Domaine d'intérêt : ${domain.slice(0, 200)}`,
      `Budget de départ : ${budget.slice(0, 150)}`,
      `Compétences actuelles : ${(skills || 'Non précisées').slice(0, 400)}`,
      `Pays / Marché : ${country.slice(0, 100)}`,
      `Objectif commercial : ${(goal || 'Lancer une activité rentable et durable').slice(0, 400)}`,
    ].join('\n');

    const raw = await callPlatformTextAi({
      systemInstruction,
      input: promptInput,
      jsonMode: true,
      jsonSchema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            concept: { type: 'string' },
            targetCustomers: { type: 'string' },
            productsServices: { type: 'string' },
            estimatedStartupBudget: { type: 'string' },
            customerAcquisition: { type: 'string' },
            marketingStrategy: { type: 'string' },
            growthPotential: { type: 'string' },
          },
          required: [
            'name',
            'concept',
            'targetCustomers',
            'productsServices',
            'estimatedStartupBudget',
            'customerAcquisition',
            'marketingStrategy',
            'growthPotential',
          ],
        },
      },
      temperature: 0.45,
      maxTokens: 2500,
    });

    const parsedAny = JSON.parse(raw);
    const parsed = Array.isArray(parsedAny)
      ? parsedAny
      : Array.isArray(parsedAny?.ideas)
      ? parsedAny.ideas
      : [];
    if (parsed.length === 0) {
      throw new Error('Format de réponse inattendu.');
    }

    return {
      ideas: parsed.slice(0, 4),
      disclaimer:
        'Les budgets et pistes de développement affichés sont des estimations indicatives générées pour vous aider à structurer votre réflexion. Ils ne constituent en aucun cas une garantie de chiffre d’affaires ou de revenus.',
    };
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
}

// ── MODULE 6 : CONVERTISSEUR DE DEVISES (TAUX RÉELS EN DIRECT) ───────────────
export const SUPPORTED_CURRENCIES: Array<{ code: string; label: string; symbol: string }> = [
  { code: 'XOF', label: 'Franc CFA BCEAO (Togo, Côte d’Ivoire, Sénégal...)', symbol: 'FCFA' },
  { code: 'XAF', label: 'Franc CFA BEAC (Cameroun, Gabon, Congo...)', symbol: 'FCFA' },
  { code: 'EUR', label: 'Euro', symbol: '€' },
  { code: 'USD', label: 'Dollar américain', symbol: '$' },
  { code: 'GBP', label: 'Livre sterling', symbol: '£' },
  { code: 'CHF', label: 'Franc suisse', symbol: 'CHF' },
  { code: 'CAD', label: 'Dollar canadien', symbol: 'CA$' },
  { code: 'NGN', label: 'Naira nigérian', symbol: '₦' },
  { code: 'GHS', label: 'Cedi ghanéen', symbol: 'GH₵' },
  { code: 'MAD', label: 'Dirham marocain', symbol: 'MAD' },
  { code: 'TND', label: 'Dinar tunisien', symbol: 'TND' },
  { code: 'DZD', label: 'Dinar algérien', symbol: 'DZD' },
  { code: 'ZAR', label: 'Rand sud-africain', symbol: 'R' },
  { code: 'JPY', label: 'Yen japonais', symbol: '¥' },
  { code: 'CNY', label: 'Yuan chinois', symbol: '¥' },
  { code: 'BRL', label: 'Réal brésilien', symbol: 'R$' },
];

const ALLOWED_CURRENCY_CODES = new Set(SUPPORTED_CURRENCIES.map((c) => c.code));

interface CachedRatesEntry {
  rates: Record<string, number>;
  updatedAtUtc: string;
  fetchedAtMs: number;
}

const fxCache = new Map<string, CachedRatesEntry>();
const FX_CACHE_TTL_MS = 60 * 60 * 1000; // 1h

export async function convertCurrencyLive(params: {
  from: string;
  to: string;
  amount: number;
}): Promise<{
  from: string;
  to: string;
  amount: number;
  rate: number;
  convertedAmount: number;
  updatedAtUtc: string;
  source: string;
}> {
  const from = String(params.from || '').trim().toUpperCase();
  const to = String(params.to || '').trim().toUpperCase();
  const amount = Number(params.amount);

  if (!ALLOWED_CURRENCY_CODES.has(from) || !ALLOWED_CURRENCY_CODES.has(to)) {
    throw new Error('Devise non prise en charge.');
  }
  if (!Number.isFinite(amount) || amount < 0 || amount > 1e12) {
    throw new Error('Veuillez saisir un montant valide.');
  }
  if (from === to) {
    return {
      from,
      to,
      amount,
      rate: 1,
      convertedAmount: amount,
      updatedAtUtc: new Date().toISOString(),
      source: 'Taux identique (1:1)',
    };
  }

  let entry = fxCache.get(from);
  if (!entry || Date.now() - entry.fetchedAtMs > FX_CACHE_TTL_MS) {
    const url = `https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`;
    let json: any;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);
      if (!res.ok) {
        throw new Error(`Service externe HTTP ${res.status}`);
      }
      json = await res.json();
    } catch {
      throw new Error(
        'Le service externe de taux de change est temporairement indisponible. Aucun taux fictif n’a été utilisé — réessayez dans quelques instants.'
      );
    }
    if (json?.result !== 'success' || !json?.rates || typeof json.rates !== 'object') {
      throw new Error('Réponse invalide du service externe de taux de change.');
    }
    entry = {
      rates: json.rates as Record<string, number>,
      updatedAtUtc: String(json.time_last_update_utc || new Date().toUTCString()),
      fetchedAtMs: Date.now(),
    };
    fxCache.set(from, entry);
  }

  const rate = Number(entry.rates[to]);
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error(`Taux de conversion indisponible pour ${from} → ${to}.`);
  }

  return {
    from,
    to,
    amount,
    rate,
    convertedAmount: amount * rate,
    updatedAtUtc: entry.updatedAtUtc,
    source: 'ExchangeRate-API (open.er-api.com)',
  };
}

// ── MODULE 9 : ASSISTANT INTELLIGENT SANDRINO ────────────────────────────────
export interface AssistantMessage {
  role: 'user' | 'assistant';
  text: string;
}

export function formatCleanAssistantText(raw: string): string {
  return String(raw || '')
    // Remove all emojis and pictographic symbols
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu, '')
    // Remove Markdown bold/italic/star characters and stray backticks
    .replace(/\*{1,3}/g, '')
    .replace(/`{1,3}/g, '')
    // Clean Markdown headings (#, ##, ###) and underscores emphasis
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/__(.*?)__/g, '$1')
    // Replace decorative bullet dots with simple hyphens
    .replace(/[•●▪▸►→]+/g, '-')
    // Remove stray horizontal divider rules (---, ===)
    .replace(/^\s*[-=_]{3,}\s*$/gm, '')
    // Trim spaces per line while preserving structure
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trimEnd())
    .join('\n')
    // Collapse 3+ consecutive newlines to 2
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function chatWithSandrinoAssistant(params: {
  messages: AssistantMessage[];
  knowledgeContext: string;
}): Promise<{ reply: string }> {
  const cleanMessages = (Array.isArray(params.messages) ? params.messages : [])
    .filter((m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.text === 'string' && m.text.trim())
    .slice(-10)
    .map((m) => ({
      role: m.role,
      text: m.text.trim().slice(0, 1500),
    }));

  if (cleanMessages.length === 0 || cleanMessages[cleanMessages.length - 1].role !== 'user') {
    throw new Error('Veuillez saisir votre message.');
  }

  try {
    const historyTranscript = cleanMessages
      .slice(0, -1)
      .map((m) => `${m.role === 'user' ? 'Utilisateur' : 'Assistant'} : ${m.text}`)
      .join('\n\n');
    const latestUserMessage = cleanMessages[cleanMessages.length - 1].text;

    const systemInstruction = [
      'Tu es l’Assistant officiel de la plateforme SANDRINO.',
      'Tu aides les visiteurs et membres à comprendre clairement la plateforme, son fonctionnement et ses services en français simple, précis et professionnel.',
      '',
      'RÈGLES DE PRÉSENTATION OBLIGATOIRES :',
      '- N’utilise JAMAIS d’émojis.',
      '- N’utilise JAMAIS d’étoiles ni d’astérisques (*, **, ***).',
      '- N’utilise JAMAIS de balises Markdown (#, backticks, soulignement, tableaux).',
      '- Organise chaque réponse de façon propre et facile à lire : une phrase d’introduction directe, puis des sections courtes avec des titres en texte simple suivis de deux-points (exemple : Produits disponibles :), des lignes numérotées (1., 2., 3.) ou des tirets simples (- ) avec des détails concrets, séparées par une ligne vide.',
      '- Donne les liens internes exacts en texte simple (exemple : /shop, /services, /docs, /outils, /idees-business, /tests, /convertisseur, /evenements, /nouveautes, /offres, /affiliation, /parrainage, /subscriptions, /communaute, /contact, /dashboard) sans parenthèses Markdown.',
      '',
      'RÈGLES DE VÉRACITÉ ET DE SÉCURITÉ STRICTES :',
      '- Utilise toujours le nom exact SANDRINO (jamais de variante orthographique).',
      '- Les données ci-dessous viennent d’être vérifiées en direct avant ta réponse : base-toi uniquement sur elles.',
      '- N’invente JAMAIS de prix, produits, formations, événements, chiffres, garanties de revenus ou fonctionnalités non confirmés.',
      '- Tu maîtrises tout le site public et le fonctionnement de l’espace membre, mais tu n’as AUCUN accès à l’espace administration (/admin) ni aux comptes privés, commandes, paiements, retraits, mots de passe ou clés API. Si on te demande des informations sur l’espace admin ou des données privées, refuse poliment en une phrase simple.',
      '- Si une information précise n’apparaît pas dans les données vérifiées ci-dessous, indique-le honnêtement et oriente l’utilisateur vers /contact ou /dashboard?tab=support.',
      '',
      'DONNÉES RÉELLES VÉRIFIÉES EN DIRECT SUR SANDRINO :',
      params.knowledgeContext.slice(0, 26000),
    ].join('\n');

    const promptInput = historyTranscript
      ? `Historique récent de la conversation :\n${historyTranscript}\n\nNouveau message de l’utilisateur :\n${latestUserMessage}`
      : latestUserMessage;

    const rawReply = await callPlatformTextAi({
      systemInstruction,
      input: promptInput,
      temperature: 0.3,
      maxTokens: 1500,
    });
    const reply = formatCleanAssistantText(rawReply);
    if (!reply) {
      throw new Error('Réponse vide reçue de l’assistant.');
    }
    return { reply };
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
}
