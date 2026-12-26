import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Loader2, MessageSquare, Send, Trash2, X } from 'lucide-react';
import {
  platformModulesService,
  type AssistantMessage,
} from '../../lib/platformModulesService';
import { NavyPhotoBackdrop } from '../ui/NavyPhotoBackdrop';

const CHAT_STORAGE_KEY = 'sandrino_assistant_session_v1';
const CHAT_TTL_MS = 60 * 60 * 1000; // Auto-delete every discussion after 1 hour

interface StoredAssistantMessage extends AssistantMessage {
  sentAt: number;
}

interface StoredAssistantSession {
  expiresAt: number;
  messages: StoredAssistantMessage[];
}

function createWelcomeMessage(): StoredAssistantMessage {
  return {
    role: 'assistant',
    text: 'Bonjour ! Je suis l’Assistant SANDRINO. Je vérifie en direct les mises à jour du site avant chaque réponse (produits, services, formules, nouveautés, événements, tests, blog, outils et affiliation, hors espace admin privé). Chaque discussion est effacée automatiquement après 1 heure.',
    sentAt: Date.now(),
  };
}

function loadActiveSession(): StoredAssistantMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [createWelcomeMessage()];
    const parsed = JSON.parse(raw) as StoredAssistantSession;
    const now = Date.now();
    if (!parsed || typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= now) {
      localStorage.removeItem(CHAT_STORAGE_KEY);
      return [createWelcomeMessage()];
    }
    const validMessages = (Array.isArray(parsed.messages) ? parsed.messages : []).filter(
      (m) =>
        (m?.role === 'user' || m?.role === 'assistant') &&
        typeof m.text === 'string' &&
        m.text.trim().length > 0 &&
        typeof m.sentAt === 'number' &&
        now - m.sentAt < CHAT_TTL_MS
    );
    if (validMessages.length === 0) {
      localStorage.removeItem(CHAT_STORAGE_KEY);
      return [createWelcomeMessage()];
    }
    return validMessages;
  } catch {
    return [createWelcomeMessage()];
  }
}

function persistSession(messages: StoredAssistantMessage[]): void {
  try {
    // Only persist real conversations (more than the welcome message)
    if (messages.length <= 1) {
      localStorage.removeItem(CHAT_STORAGE_KEY);
      return;
    }
    const now = Date.now();
    const firstUserOrStart = messages[0]?.sentAt || now;
    const expiresAt = Math.min(firstUserOrStart + CHAT_TTL_MS, now + CHAT_TTL_MS);
    const payload: StoredAssistantSession = {
      expiresAt,
      messages: messages.filter((m) => now - m.sentAt < CHAT_TTL_MS),
    };
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

const ALLOWED_INTERNAL_PATHS = new Set([
  '/shop',
  '/services',
  '/docs',
  '/docs/catalogue',
  '/affiliation',
  '/parrainage',
  '/subscriptions',
  '/outils',
  '/idees-business',
  '/tests',
  '/convertisseur',
  '/evenements',
  '/nouveautes',
  '/offres',
  '/communaute',
  '/contact',
  '/dashboard',
  '/blog',
  '/about',
  '/legal',
  '/domains',
  '/checkout',
]);

function cleanDisplayText(text: string): string {
  return String(text || '')
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu, '')
    .replace(/\*{1,3}/g, '')
    .replace(/`{1,3}/g, '')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .trim();
}

function renderSafeMessageWithLinks(text: string): React.ReactNode {
  const cleaned = cleanDisplayText(text);
  const lines = cleaned.split('\n');
  return lines.map((line, lineIdx) => {
    if (!line.trim()) {
      return <div key={`sp-${lineIdx}`} className="h-2" />;
    }
    const isSectionTitle = /^[A-ZÀÂÇÉÈÊËÎÏÔÛÙÜŸ][^:]{2,60}:\s*$/.test(line.trim());
    const parts = line.split(
      /(\/(?:shop|services|docs|affiliation|parrainage|subscriptions|outils|idees-business|tests|convertisseur|evenements|nouveautes|offres|communaute|contact|dashboard|blog|about|legal|domains|checkout)(?:\/[a-zA-Z0-9_-]+)?(?:\?[a-zA-Z0-9_=&-]+)?)/g
    );
    return (
      <div
        key={`ln-${lineIdx}`}
        className={isSectionTitle ? 'font-bold text-brand-navy mt-1' : 'leading-relaxed'}
      >
        {parts.map((part, i) => {
          if (part.startsWith('/')) {
            const base = part.split('?')[0].split('/').slice(0, 2).join('/');
            if (ALLOWED_INTERNAL_PATHS.has(part.split('?')[0]) || ALLOWED_INTERNAL_PATHS.has(base)) {
              return (
                <Link
                  key={i}
                  to={part}
                  className="underline font-semibold text-brand-green hover:text-emerald-700"
                >
                  {part}
                </Link>
              );
            }
          }
          return <React.Fragment key={i}>{part}</React.Fragment>;
        })}
      </div>
    );
  });
}

const QUICK_PROMPTS = [
  'Quels sont vos produits et services ?',
  'Quelles sont les dernières nouveautés ?',
  'Comment fonctionne SANDRINO DOCS ?',
  'Où trouver les outils gratuits ?',
];

export const SandrinoAssistantWidget = () => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<StoredAssistantMessage[]>(() => loadActiveSession());
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const resetDiscussion = useCallback(() => {
    try {
      localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setError('');
    setMessages([createWelcomeMessage()]);
  }, []);

  const purgeIfExpired = useCallback((): StoredAssistantMessage[] => {
    const now = Date.now();
    try {
      const raw = localStorage.getItem(CHAT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredAssistantSession;
        if (!parsed || typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= now) {
          localStorage.removeItem(CHAT_STORAGE_KEY);
          const fresh = [createWelcomeMessage()];
          setMessages(fresh);
          setError('');
          return fresh;
        }
      }
    } catch {
      // ignore
    }
    let nextResult: StoredAssistantMessage[] = messages;
    const stillValid = messages.filter((m) => now - m.sentAt < CHAT_TTL_MS);
    if (stillValid.length !== messages.length || stillValid.length === 0) {
      nextResult = stillValid.length > 0 ? stillValid : [createWelcomeMessage()];
      setMessages(nextResult);
      persistSession(nextResult);
    }
    return nextResult;
  }, [messages]);

  // Auto-purge expired discussion on mount, when opened, and every 30s
  useEffect(() => {
    purgeIfExpired();
    const timer = window.setInterval(() => {
      purgeIfExpired();
    }, 30_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, loading]);

  const sendMessage = async (textRaw: string) => {
    const text = textRaw.trim();
    if (!text || loading) return;
    const activeMessages = purgeIfExpired();
    setError('');
    setInput('');
    const nextHistory: StoredAssistantMessage[] = [
      ...activeMessages,
      { role: 'user', text, sentAt: Date.now() },
    ];
    setMessages(nextHistory);
    persistSession(nextHistory);
    setLoading(true);
    try {
      const apiPayload: AssistantMessage[] = nextHistory.map((m) => ({
        role: m.role,
        text: m.text,
      }));
      const res = await platformModulesService.sendAssistantMessage(apiPayload);
      const updated: StoredAssistantMessage[] = [
        ...nextHistory,
        { role: 'assistant', text: res.reply, sentAt: Date.now() },
      ];
      setMessages(updated);
      persistSession(updated);
    } catch (err: any) {
      setError(
        err?.message || 'L’assistant est temporairement indisponible. Réessayez dans un instant.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-4 sm:right-6 z-40 print:hidden">
      {!open ? (
        <button
          type="button"
          onClick={() => {
            purgeIfExpired();
            setOpen(true);
          }}
          aria-label="Ouvrir l’assistant intelligent SANDRINO"
          className="h-13 px-4 rounded-2xl bg-brand-navy hover:bg-brand-green text-white shadow-xl border border-white/15 inline-flex items-center gap-2.5 text-xs font-extrabold transition-colors cursor-pointer"
        >
          <MessageSquare size={18} className="text-emerald-400" />
          <span className="hidden sm:inline">Assistant SANDRINO</span>
        </button>
      ) : (
        <div className="w-[calc(100vw-2rem)] sm:w-[370px] max-h-[75vh] h-[520px] bg-white rounded-3xl shadow-2xl border border-brand-grey flex flex-col overflow-hidden">
          <div className="relative overflow-hidden bg-brand-navy text-white px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
            <NavyPhotoBackdrop imageKey="hero_studio" opacityClassName="opacity-25" />
            <div className="relative z-10 flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-brand-green/20 border border-brand-green/40 flex items-center justify-center shrink-0">
                <Bot size={18} className="text-emerald-400" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black truncate">Assistant SANDRINO</div>
                <div className="text-[10px] text-white/75 truncate">
                  Données en direct · effacé après 1 h
                </div>
              </div>
            </div>
            <div className="relative z-10 flex items-center gap-1.5 shrink-0">
              {messages.length > 1 && (
                <button
                  type="button"
                  onClick={resetDiscussion}
                  aria-label="Effacer la discussion"
                  title="Effacer la discussion"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <Trash2 size={14} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fermer l’assistant"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-brand-grey/35">
            {messages.map((m, idx) => (
              <div
                key={`${m.sentAt}-${idx}`}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-brand-navy text-white rounded-br-sm'
                      : 'bg-white text-brand-navy border border-brand-grey rounded-bl-sm shadow-xs'
                  }`}
                >
                  {m.role === 'assistant' ? renderSafeMessageWithLinks(m.text) : m.text}
                </div>
              </div>
            ))}

            {messages.length === 1 && !loading && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => void sendMessage(qp)}
                    className="px-2.5 py-1.5 rounded-xl bg-white border border-brand-grey hover:border-brand-green text-[11px] font-semibold text-brand-navy cursor-pointer text-left"
                  >
                    {qp}
                  </button>
                ))}
              </div>
            )}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-brand-navy/60 font-semibold">
                <Loader2 size={14} className="animate-spin text-brand-green" />
                Vérification du site en direct...
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[11px] font-bold">
                {error}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="p-3 bg-white border-t border-brand-grey flex items-center gap-2 shrink-0"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Posez votre question..."
              className="flex-1 h-10 px-3.5 rounded-xl border border-brand-grey text-xs focus:outline-none focus:border-brand-green"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Envoyer"
              className="h-10 w-10 rounded-xl bg-brand-green hover:bg-emerald-600 disabled:opacity-50 text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <Send size={15} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
