import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  FileText,
  FolderOpen,
  ImagePlus,
  Lightbulb,
  Loader2,
  Lock,
  Paperclip,
  RotateCcw,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  AI_ASSISTANT_ACTIONS,
  AI_AUTO_DOC_OPTION,
  AI_IDEA_STARTERS,
  AI_SMART_DOC_TYPES,
  AiAssistantActionId,
  AiAssistantTone,
  DOCUMENT_PAGE_PRESETS,
  MemberCreditSummary,
  calculateCreditsForPageCount,
  calculateMaxAffordablePages,
} from '../types/sandrino';
import {
  docsAiService,
  PublicAiStatus,
  ReferenceAttachmentPayload,
} from '../lib/docsAiService';
import { subscriptionService } from '../lib/subscriptionService';
import { resolveMediaUrl } from '../lib/mediaAssets';
import { Button } from '../components/ui/Button';

const TONE_OPTIONS: Array<{ value: AiAssistantTone; label: string }> = [
  { value: 'formel', label: 'Formel & administratif' },
  { value: 'commercial', label: 'Commercial & orienté client' },
  { value: 'diplomatique', label: 'Diplomatique & courtois' },
  { value: 'concis', label: 'Concis & direct' },
  { value: 'persuasif', label: 'Persuasif & impactant' },
  { value: 'academique', label: 'Académique & rigoureux' },
];

export const SandrinoDocsAssistant = () => {
  const { user, profile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'prompt_doc' | 'assistant'>('prompt_doc');
  const [aiStatus, setAiStatus] = useState<PublicAiStatus | null>(null);
  const [creditSummary, setCreditSummary] = useState<MemberCreditSummary | null>(null);

  const initialQueryParams = useMemo(
    () => new URLSearchParams(location.search),
    [location.search]
  );

  // Mode 1 : Création libre d'un document depuis les idées
  const [selectedTypeId, setSelectedTypeId] = useState<string>(() => {
    const requestedType = initialQueryParams.get('type');
    if (
      requestedType &&
      (requestedType === AI_AUTO_DOC_OPTION.id ||
        AI_SMART_DOC_TYPES.some((t) => t.id === requestedType))
    ) {
      return requestedType;
    }
    return AI_AUTO_DOC_OPTION.id;
  });
  const [customTitle, setCustomTitle] = useState('');
  const [docTone, setDocTone] = useState<AiAssistantTone>('formel');
  const [docLanguage, setDocLanguage] = useState('Français');
  const [includeImages, setIncludeImages] = useState(true);
  const [customCoverDataUrl, setCustomCoverDataUrl] = useState<string | null>(null);
  const [maxTargetPagesChoice, setMaxTargetPagesChoice] = useState<string>('auto');
  const [docPrompt, setDocPrompt] = useState(
    () => initialQueryParams.get('prompt') || ''
  );
  const [docReferenceText, setDocReferenceText] = useState('');
  const [docAttachment, setDocAttachment] = useState<{
    label: string;
    referenceText?: string;
    referenceFile?: ReferenceAttachmentPayload;
  } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [generatingDoc, setGeneratingDoc] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docNeedsCredits, setDocNeedsCredits] = useState(false);

  // Mode 2 : Assistant rédactionnel (9 actions)
  const [actionId, setActionId] = useState<AiAssistantActionId>('draft');
  const [assistTone, setAssistTone] = useState<AiAssistantTone>('formel');
  const [targetLanguage, setTargetLanguage] = useState('Anglais');
  const [assistText, setAssistText] = useState('');
  const [assistInstructions, setAssistInstructions] = useState('');
  const [runningAssist, setRunningAssist] = useState(false);
  const [assistError, setAssistError] = useState<string | null>(null);
  const [assistNeedsCredits, setAssistNeedsCredits] = useState(false);
  const [assistResult, setAssistResult] = useState<string | null>(null);
  const [copiedAssist, setCopiedAssist] = useState(false);

  const loadStatusAndCredits = async () => {
    const [status, credits] = await Promise.all([
      docsAiService.getPublicAiStatus(),
      user
        ? subscriptionService.getMemberCreditSummary(
            user.id,
            user.email || undefined,
            profile?.full_name || undefined
          )
        : Promise.resolve(null),
    ]);
    setAiStatus(status);
    setDocTone(status.defaultTone);
    setAssistTone(status.defaultTone);
    setDocLanguage(status.defaultLanguage || 'Français');
    setIncludeImages(status.enableSectionImages !== false);
    if (credits) setCreditSummary(credits);
  };

  useEffect(() => {
    loadStatusAndCredits();
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    const onCredits = () => {
      subscriptionService
        .getMemberCreditSummary(
          user.id,
          user.email || undefined,
          profile?.full_name || undefined
        )
        .then(setCreditSummary);
    };
    window.addEventListener('sandrino:credits-updated', onCredits);
    return () => window.removeEventListener('sandrino:credits-updated', onCredits);
  }, [user?.id, profile?.full_name]);

  const allDocTypeOptions = useMemo(
    () => [AI_AUTO_DOC_OPTION, ...AI_SMART_DOC_TYPES],
    []
  );

  const selectedDocType = useMemo(
    () =>
      allDocTypeOptions.find((t) => t.id === selectedTypeId) || AI_AUTO_DOC_OPTION,
    [allDocTypeOptions, selectedTypeId]
  );

  const enabledAssistantActions = useMemo(() => {
    if (!aiStatus) return AI_ASSISTANT_ACTIONS;
    return AI_ASSISTANT_ACTIONS.filter((a) => aiStatus.enabledFeatures[a.id] !== false);
  }, [aiStatus]);

  useEffect(() => {
    if (
      enabledAssistantActions.length > 0 &&
      !enabledAssistantActions.some((a) => a.id === actionId)
    ) {
      setActionId(enabledAssistantActions[0].id);
    }
  }, [enabledAssistantActions, actionId]);

  const creditsPerPage = aiStatus?.creditsPerPage ?? 1;
  const skipImagesForSelectedType =
    selectedTypeId === 'cv-professionnel' ||
    selectedTypeId === 'facture' ||
    selectedTypeId === 'devis';

  const assistantActionCost = useMemo(() => {
    const custom = aiStatus?.featureCreditCosts?.[actionId];
    if (typeof custom === 'number' && !Number.isNaN(custom)) return custom;
    return AI_ASSISTANT_ACTIONS.find((a) => a.id === actionId)?.defaultCost ?? 1;
  }, [aiStatus, actionId]);

  const handleAttachContextFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileError(null);
    try {
      const parsed = await docsAiService.readReferenceFileForAi(
        file,
        aiStatus?.maxFileBytes || 4 * 1024 * 1024
      );
      setDocAttachment({
        label: parsed.label,
        referenceText: parsed.referenceText,
        referenceFile: parsed.referenceFile,
      });
    } catch (err: any) {
      setFileError(err?.message || 'Fichier non supporté.');
    }
  };

  const handleGeneratePromptDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setDocError(null);
    setDocNeedsCredits(false);

    if (docPrompt.trim().length < 10) {
      setDocError('Décris ton document en au moins 10 caractères pour que l’IA puisse le structurer.');
      return;
    }

    setGeneratingDoc(true);
    try {
      const combinedRef = [docReferenceText.trim(), docAttachment?.referenceText || '']
        .filter(Boolean)
        .join('\n\n');

      const res = await docsAiService.generatePromptDocument({
        idempotencyKey: `${user.id}:prompt:${selectedTypeId}:${Date.now()}`,
        userId: user.id,
        userEmail: user.email || undefined,
        userName: profile?.full_name || undefined,
        docTypeId: selectedTypeId,
        customTitle: customTitle.trim() || undefined,
        prompt: docPrompt.trim(),
        tone: docTone,
        language: docLanguage,
        referenceText: combinedRef || undefined,
        referenceFile: docAttachment?.referenceFile || null,
        includeImages,
        customCoverDataUrl: customCoverDataUrl || undefined,
        maxTargetPages:
          maxTargetPagesChoice === 'auto' ? undefined : Number(maxTargetPagesChoice),
      });

      if (res.creditSummary) setCreditSummary(res.creditSummary);
      navigate(`/docs/document/${encodeURIComponent(res.document.id)}`);
    } catch (err: any) {
      setDocError(err?.message || 'Impossible de générer ce document pour le moment.');
      if (
        err?.code === 'NO_CREDITS' ||
        err?.code === 'PAGE_CREDITS_EXCEEDED' ||
        err?.status === 402
      ) {
        setDocNeedsCredits(true);
      }
      if (err?.creditSummary) setCreditSummary(err.creditSummary);
    } finally {
      setGeneratingDoc(false);
    }
  };

  const handleRunAssistant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setAssistError(null);
    setAssistNeedsCredits(false);

    if (assistText.trim().length < 3) {
      setAssistError('Saisis au moins 3 caractères de texte ou d’instructions.');
      return;
    }

    setRunningAssist(true);
    try {
      const res = await docsAiService.runAssistantAction({
        idempotencyKey: `${user.id}:assist:${actionId}:${Date.now()}`,
        userId: user.id,
        userEmail: user.email || undefined,
        userName: profile?.full_name || undefined,
        actionId,
        text: assistText.trim(),
        instructions: assistInstructions.trim() || undefined,
        tone: assistTone,
        targetLanguage: actionId === 'translate' ? targetLanguage : undefined,
      });

      setAssistResult(res.resultText);
      if (res.creditSummary) setCreditSummary(res.creditSummary);
    } catch (err: any) {
      setAssistError(err?.message || 'Erreur lors du traitement par l’assistant IA.');
      if (err?.code === 'NO_CREDITS' || err?.status === 402) {
        setAssistNeedsCredits(true);
      }
      if (err?.creditSummary) setCreditSummary(err.creditSummary);
    } finally {
      setRunningAssist(false);
    }
  };

  const handleCopyResult = async () => {
    if (!assistResult) return;
    try {
      await navigator.clipboard.writeText(assistResult);
      setCopiedAssist(true);
      setTimeout(() => setCopiedAssist(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const creditsAvail = creditSummary?.account.creditsAvailable ?? 0;
  const maxAffordablePages = user
    ? calculateMaxAffordablePages(creditsAvail, creditsPerPage)
    : 100;

  return (
    <>
      {/* HEADER NAVY */}
      <section className="relative overflow-hidden bg-brand-navy text-white py-12 sm:py-16 border-b border-white/10">
        <div className="absolute inset-0 z-0 pointer-events-none select-none">
          <img
            src={resolveMediaUrl('sandrino_docs')}
            alt="Assistant IA SANDRINO DOCS"
            referrerPolicy="no-referrer"
            decoding="async"
            className="h-full w-full object-cover opacity-25 scale-[1.02]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#071024]/92 via-[#0B1730]/82 to-[#0B1730]/96" />
        </div>
        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Link
              to="/docs"
              className="inline-flex items-center gap-1.5 hover:text-emerald-400 transition-colors"
            >
              <ArrowLeft size={14} />
              SANDRINO DOCS
            </Link>
            <span className="text-white/25" aria-hidden="true">/</span>
            <Link to="/docs/catalogue" className="hover:text-emerald-400 transition-colors">
              Catalogue des modèles
            </Link>
            <span className="text-white/25" aria-hidden="true">/</span>
            <span className="text-emerald-400">Assistant IA</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-400 inline-flex items-center gap-1.5">
                <Sparkles size={14} />
                Intelligence Artificielle &amp; Automatisation
              </p>
              <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-white text-balance">
                Assistant IA <span className="text-emerald-400">SANDRINO DOCS</span>
              </h1>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                Génère un document complet à partir de tes instructions en français ou confie à l’assistant la rédaction, correction, reformulation, synthèse et traduction de tes textes.
              </p>
            </div>

            {user && (
              <div className="bg-white/10 border border-white/15 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 shrink-0">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 block">
                    Solde disponible
                  </span>
                  <div className="text-2xl font-black text-brand-green tabular-nums">
                    {creditsAvail} crédit{creditsAvail > 1 ? 's' : ''}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    {creditSummary?.account.planName || 'Formule Découverte'}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link to="/subscriptions">
                    <Button variant="secondary" size="sm" className="rounded-xl text-xs whitespace-nowrap">
                      <Coins size={14} className="mr-1.5" />
                      Crédits
                    </Button>
                  </Link>
                  <Link to="/dashboard?tab=docs">
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-xl border-white/25 text-white hover:bg-white/10 text-xs whitespace-nowrap"
                    >
                      <FolderOpen size={14} className="mr-1.5" />
                      Mes documents
                    </Button>
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* BODY */}
      <section className="py-10 sm:py-14 bg-brand-grey min-h-[65vh]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
          {!user ? (
            <div className="max-w-2xl mx-auto bg-white p-8 sm:p-10 rounded-3xl border border-brand-grey shadow-sm space-y-5">
              <div className="h-12 w-12 rounded-2xl bg-brand-navy text-white flex items-center justify-center">
                <Lock size={22} />
              </div>
              <h2 className="text-2xl font-extrabold text-brand-navy uppercase">
                Connecte-toi pour utiliser l&apos;Assistant IA
              </h2>
              <p className="text-sm text-brand-navy/75 leading-relaxed">
                L&apos;assistant IA utilise ton compte membre SANDRINO et tes crédits disponibles pour créer, corriger et sauvegarder tes documents en toute confidentialité.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link to="/login" state={{ from: location }}>
                  <Button variant="secondary" size="md">
                    Se connecter
                    <ArrowRight size={16} className="ml-2" />
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="outline" size="md">
                    Créer un compte membre
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <>
              {aiStatus && !aiStatus.configured && (
                <div className="p-4 sm:p-5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs sm:text-sm flex items-start gap-3">
                  <AlertTriangle size={18} className="text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Service IA momentanément indisponible côté serveur</p>
                    <p className="text-xs text-amber-900/80 mt-0.5">
                      La clé API serveur n&apos;est pas encore configurée. Tu peux consulter tous les paramètres et ton solde reste protégé (aucun crédit ne sera déduit).
                    </p>
                  </div>
                </div>
              )}

              {/* Sélecteur de mode principal */}
              <div className="bg-white p-2 rounded-2xl border border-brand-grey shadow-sm inline-flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setMode('prompt_doc')}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-colors ${
                    mode === 'prompt_doc'
                      ? 'bg-brand-navy text-white'
                      : 'text-brand-navy/75 hover:bg-brand-grey'
                  }`}
                >
                  <FileText size={16} className={mode === 'prompt_doc' ? 'text-brand-green' : ''} />
                  Créer un document avec l&apos;IA
                </button>
                <button
                  type="button"
                  onClick={() => setMode('assistant')}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-colors ${
                    mode === 'assistant'
                      ? 'bg-brand-navy text-white'
                      : 'text-brand-navy/75 hover:bg-brand-grey'
                  }`}
                >
                  <Wand2 size={16} className={mode === 'assistant' ? 'text-brand-green' : ''} />
                  Assistant rédactionnel (9 actions)
                </button>
              </div>

              {mode === 'prompt_doc' ? (
                <form
                  onSubmit={handleGeneratePromptDocument}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
                >
                  {/* Colonne gauche : Type & Options */}
                  <div className="lg:col-span-5 bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-5">
                    <div>
                      <h2 className="text-base font-black text-brand-navy uppercase tracking-tight">
                        1. Choisis le type de document
                      </h2>
                      <p className="text-xs text-brand-navy/60 mt-0.5">
                        Le document créé sera automatiquement sauvegardé, éditable et exportable en PDF, DOCX et TXT.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 max-h-[360px] overflow-y-auto pr-1">
                      {allDocTypeOptions.map((t) => {
                        const active = t.id === selectedTypeId;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTypeId(t.id)}
                            className={`text-left p-3 rounded-2xl border transition-all ${
                              active
                                ? 'bg-brand-navy text-white border-brand-navy'
                                : 'bg-brand-grey/40 text-brand-navy border-brand-grey hover:bg-white hover:border-brand-green'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-extrabold text-xs">{t.label}</span>
                              <span
                                className={`text-[10px] font-bold ${
                                  active ? 'text-brand-green' : 'text-brand-navy/55'
                                }`}
                              >
                                {t.categoryName}
                              </span>
                            </div>
                            <p
                              className={`text-[11px] mt-0.5 ${
                                active ? 'text-slate-300' : 'text-brand-navy/65'
                              }`}
                            >
                              {t.hint}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-brand-grey">
                      <div>
                        <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
                          Ton rédactionnel
                        </label>
                        <select
                          value={docTone}
                          onChange={(e) => setDocTone(e.target.value as AiAssistantTone)}
                          className="w-full px-3 py-2.5 rounded-xl bg-brand-grey text-brand-navy font-bold border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                        >
                          {TONE_OPTIONS.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
                          Langue de rédaction
                        </label>
                        <input
                          type="text"
                          value={docLanguage}
                          onChange={(e) => setDocLanguage(e.target.value)}
                          placeholder="Français"
                          className="w-full px-3 py-2.5 rounded-xl bg-brand-grey text-brand-navy font-bold border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
                          Longueur souhaitée (pagination par partie)
                        </label>
                        <select
                          value={maxTargetPagesChoice}
                          onChange={(e) => setMaxTargetPagesChoice(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl bg-brand-grey text-brand-navy font-bold border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                        >
                          <option value="auto">Automatique (selon volume et solde disponible)</option>
                          {DOCUMENT_PAGE_PRESETS.map((preset) => {
                            const needed = calculateCreditsForPageCount(
                              preset.pages,
                              creditsPerPage
                            );
                            const disabled = Boolean(
                              user && creditSummary && needed > creditsAvail
                            );
                            return (
                              <option
                                key={preset.pages}
                                value={String(preset.pages)}
                                disabled={disabled}
                              >
                                {preset.label} · {needed} crédit{needed > 1 ? 's' : ''}
                                {disabled ? ' (solde insuffisant)' : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>

                    {aiStatus?.enableSectionImages !== false && !skipImagesForSelectedType && (
                      <div className="space-y-3 pt-2 border-t border-brand-grey">
                        <label className="flex items-start gap-2.5 cursor-pointer text-xs font-bold text-brand-navy">
                          <input
                            type="checkbox"
                            checked={includeImages}
                            onChange={(e) => setIncludeImages(e.target.checked)}
                            className="h-4 w-4 rounded text-brand-green focus:ring-brand-green mt-0.5 shrink-0"
                          />
                          <span>
                            Générer des illustrations IA adaptées à chaque grande partie du document
                          </span>
                        </label>

                        <div className="p-3 rounded-xl bg-brand-grey/45 border border-brand-grey space-y-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-navy text-white hover:bg-brand-navy/90 font-bold cursor-pointer transition-colors">
                              <ImagePlus size={14} />
                              <span>
                                {customCoverDataUrl
                                  ? 'Changer ma couverture'
                                  : 'Ajouter ma propre couverture'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (!file) return;
                                  try {
                                    const url = await docsAiService.readCustomDocImageAsDataUrl(file);
                                    setCustomCoverDataUrl(url);
                                    setDocError(null);
                                  } catch (err: any) {
                                    setDocError(
                                      err?.message || "Impossible de lire cette image de couverture."
                                    );
                                  }
                                }}
                              />
                            </label>
                            {customCoverDataUrl && (
                              <button
                                type="button"
                                onClick={() => setCustomCoverDataUrl(null)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 hover:text-red-700"
                              >
                                <Trash2 size={12} />
                                Retirer
                              </button>
                            )}
                          </div>
                          {customCoverDataUrl ? (
                            <div className="flex items-center gap-2.5">
                              <img
                                src={customCoverDataUrl}
                                alt="Aperçu couverture"
                                className="h-11 w-16 rounded-md object-cover border border-brand-navy/15 shrink-0"
                              />
                              <span className="text-[11px] font-bold text-brand-green">
                                Ta couverture sera utilisée et celle de l&apos;IA est désactivée.
                              </span>
                            </div>
                          ) : (
                            <p className="text-[11px] text-brand-navy/60">
                              Facultatif : si tu importes ta couverture, celle de l&apos;IA disparaît.
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Colonne droite : Instructions & Génération */}
                  <div className="lg:col-span-7 bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5">
                    <div>
                      <h2 className="text-base font-black text-brand-navy uppercase tracking-tight">
                        2. Décris ton besoin en français
                      </h2>
                      <p className="text-xs text-brand-navy/60 mt-0.5">
                        Indique les informations concrètes (noms, montants, dates, poste, contexte) pour éviter les zones à compléter.
                      </p>
                    </div>

                    {selectedDocType.requiresProfessionalWarning &&
                      aiStatus?.enableLegalDisclaimer !== false && (
                        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-start gap-2.5">
                          <AlertTriangle size={16} className="text-amber-700 shrink-0 mt-0.5" />
                          <span>
                            <strong>Document sensible ({selectedDocType.label}) :</strong> Une vérification par un professionnel peut être nécessaire avant signature, facturation officielle ou dépôt administratif.
                          </span>
                        </div>
                      )}

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                        Titre du document (optionnel)
                      </label>
                      <input
                        type="text"
                        value={customTitle}
                        onChange={(e) => setCustomTitle(e.target.value)}
                        placeholder={`Ex: ${selectedDocType.label} — Mon projet 2026`}
                        className="w-full px-4 py-3 rounded-xl bg-brand-grey text-sm font-semibold text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-3 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-bold text-brand-navy/65">
                          <Lightbulb size={13} className="text-brand-green" />
                          Exemples d&apos;idées rapides :
                        </span>
                        {AI_IDEA_STARTERS.map((starter) => (
                          <button
                            key={starter.id}
                            type="button"
                            onClick={() => {
                              setSelectedTypeId(starter.docTypeId);
                              setDocPrompt(starter.prompt);
                              setDocError(null);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-brand-grey/70 hover:bg-brand-navy hover:text-white text-brand-navy font-bold transition-colors whitespace-nowrap"
                          >
                            {starter.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-bold uppercase tracking-wider text-brand-navy/70">
                          Idées et instructions détaillées pour l&apos;IA *
                        </label>
                        <span className="text-[11px] font-mono text-brand-navy/55 tabular-nums">
                          {docPrompt.length} / {aiStatus?.maxInputChars || 12000}
                        </span>
                      </div>
                      <textarea
                        required
                        rows={7}
                        value={docPrompt}
                        onChange={(e) => setDocPrompt(e.target.value)}
                        placeholder="Ex: Rédige une proposition commerciale pour une entreprise de livraison à Lomé souhaitant proposer un forfait mensuel de courses urgentes aux pharmacies..."
                        className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-sm text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none leading-relaxed"
                      />
                    </div>

                    <div className="space-y-3 pt-1">
                      <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70">
                        Notes ou document de référence (optionnel)
                      </label>
                      <textarea
                        rows={3}
                        value={docReferenceText}
                        onChange={(e) => setDocReferenceText(e.target.value)}
                        placeholder="Colle ici des notes brutes, chiffres clés ou un ancien brouillon à intégrer..."
                        className="w-full px-4 py-2.5 rounded-xl bg-brand-grey text-xs text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                      />

                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-brand-grey hover:bg-brand-navy hover:text-white text-brand-navy text-xs font-bold cursor-pointer transition-colors">
                          <Paperclip size={14} />
                          <span>Joindre un fichier contexte (TXT, PDF, PNG, JPG)</span>
                          <input
                            type="file"
                            accept=".txt,.md,.csv,.pdf,image/png,image/jpeg,image/webp"
                            onChange={handleAttachContextFile}
                            className="sr-only"
                          />
                        </label>

                        {docAttachment && (
                          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
                            <CheckCircle2 size={13} className="text-brand-green" />
                            <span>{docAttachment.label}</span>
                            <button
                              type="button"
                              onClick={() => setDocAttachment(null)}
                              className="text-red-600 hover:text-red-800"
                              aria-label="Retirer la pièce jointe"
                            >
                              <Trash2 size={13} />
                            </button>
                          </span>
                        )}
                      </div>
                      {fileError && <p className="text-xs font-semibold text-red-600">{fileError}</p>}
                    </div>

                    {docError && (
                      <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs space-y-2">
                        <div className="flex items-start gap-2 font-semibold">
                          <AlertCircle size={16} className="text-red-600 shrink-0 mt-0.5" />
                          <span>{docError}</span>
                        </div>
                        {docNeedsCredits && (
                          <Link to="/subscriptions" className="inline-block">
                            <Button variant="primary" size="sm" className="rounded-xl text-xs">
                              Voir les abonnements et recharger
                            </Button>
                          </Link>
                        )}
                      </div>
                    )}

                    {/* Coût par page affiché AVANT lancement + Bouton */}
                    <div className="p-4 rounded-2xl bg-brand-grey/55 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-0.5 text-xs">
                        <div className="font-extrabold text-brand-navy flex items-center gap-1.5 tabular-nums">
                          <Coins size={15} className="text-brand-green" />
                          Tarification :{' '}
                          <span className="text-brand-green font-black">
                            {creditsPerPage} crédit{creditsPerPage > 1 ? 's' : ''} pour 1 à 10 pages ({creditsPerPage * 2} pour 11 à 20 pages…)
                          </span>
                        </div>
                        <p className="text-brand-navy/65 tabular-nums">
                          Solde actuel : <strong>{creditsAvail} crédit(s)</strong> (jusqu&apos;à{' '}
                          <strong>{maxAffordablePages} page{maxAffordablePages > 1 ? 's' : ''}</strong>) · Déduit uniquement en cas de création réussie.
                        </p>
                      </div>

                      <Button
                        type="submit"
                        variant="secondary"
                        size="lg"
                        disabled={
                          generatingDoc ||
                          (aiStatus?.enabledFeatures?.promptDocument === false)
                        }
                        className="rounded-2xl px-6 text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0"
                      >
                        {generatingDoc ? (
                          <>
                            <Loader2 size={16} className="animate-spin mr-2" />
                            Génération en cours...
                          </>
                        ) : (
                          <>
                            <Sparkles size={16} className="mr-2" />
                            Générer mon document
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </form>
              ) : (
                /* MODE 2 : ASSISTANT RÉDACTIONNEL (9 ACTIONS) */
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Liste des 9 actions */}
                  <div className="lg:col-span-4 bg-white p-6 rounded-3xl border border-brand-grey shadow-sm space-y-3">
                    <div>
                      <h2 className="text-base font-black text-brand-navy uppercase tracking-tight">
                        Outils de l&apos;assistant
                      </h2>
                      <p className="text-xs text-brand-navy/60 mt-0.5">
                        Sélectionne l&apos;aide rédactionnelle adaptée à ton texte.
                      </p>
                    </div>

                    <div className="space-y-2">
                      {enabledAssistantActions.map((act) => {
                        const active = act.id === actionId;
                        const actCost =
                          aiStatus?.featureCreditCosts?.[act.id] ?? act.defaultCost;
                        return (
                          <button
                            key={act.id}
                            type="button"
                            onClick={() => {
                              setActionId(act.id);
                              setAssistError(null);
                            }}
                            className={`w-full text-left p-3.5 rounded-2xl border transition-all ${
                              active
                                ? 'bg-brand-navy text-white border-brand-navy'
                                : 'bg-brand-grey/40 text-brand-navy border-brand-grey hover:bg-white hover:border-brand-green'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-extrabold text-xs">{act.label}</span>
                              <span
                                className={`text-[10px] font-black tabular-nums shrink-0 ${
                                  active ? 'text-brand-green' : 'text-brand-navy/55'
                                }`}
                              >
                                {actCost} cr.
                              </span>
                            </div>
                            <p
                              className={`text-[11px] mt-1 leading-snug ${
                                active ? 'text-slate-300' : 'text-brand-navy/65'
                              }`}
                            >
                              {act.shortDesc}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Zone d'entrée + résultat */}
                  <div className="lg:col-span-8 space-y-6">
                    <form
                      onSubmit={handleRunAssistant}
                      className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        {actionId === 'translate' ? (
                          <div>
                            <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
                              Langue cible *
                            </label>
                            <input
                              type="text"
                              value={targetLanguage}
                              onChange={(e) => setTargetLanguage(e.target.value)}
                              placeholder="Ex: Anglais, Espagnol, Portugais"
                              className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey font-bold text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                            />
                          </div>
                        ) : (
                          <div>
                            <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
                              Ton souhaité
                            </label>
                            <select
                              value={assistTone}
                              onChange={(e) => setAssistTone(e.target.value as AiAssistantTone)}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey font-bold text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                            >
                              {TONE_OPTIONS.map((t) => (
                                <option key={t.value} value={t.value}>
                                  {t.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div>
                          <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
                            Consignes précises (optionnel)
                          </label>
                          <input
                            type="text"
                            value={assistInstructions}
                            onChange={(e) => setAssistInstructions(e.target.value)}
                            placeholder="Ex: Garde un ton chaleureux et professionnel..."
                            className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-bold uppercase tracking-wider text-brand-navy/70">
                            Texte ou idées à traiter *
                          </label>
                          <span className="text-[11px] font-mono text-brand-navy/55 tabular-nums">
                            {assistText.length} / {aiStatus?.maxInputChars || 12000}
                          </span>
                        </div>
                        <textarea
                          required
                          rows={8}
                          value={assistText}
                          onChange={(e) => setAssistText(e.target.value)}
                          placeholder="Colle ici le texte à corriger, reformuler, résumer, traduire ou décris le texte à rédiger..."
                          className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-sm text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none leading-relaxed"
                        />
                      </div>

                      {assistError && (
                        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs space-y-2">
                          <div className="flex items-start gap-2 font-semibold">
                            <AlertCircle size={16} className="text-red-600 shrink-0 mt-0.5" />
                            <span>{assistError}</span>
                          </div>
                          {assistNeedsCredits && (
                            <Link to="/subscriptions" className="inline-block">
                              <Button variant="primary" size="sm" className="rounded-xl text-xs">
                                Voir les abonnements
                              </Button>
                            </Link>
                          )}
                        </div>
                      )}

                      <div className="p-4 rounded-2xl bg-brand-grey/55 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-0.5 text-xs">
                          <div className="font-extrabold text-brand-navy flex items-center gap-1.5 tabular-nums">
                            <Coins size={15} className="text-brand-green" />
                            Coût avant lancement :{' '}
                            <span className="text-brand-green font-black">
                              {assistantActionCost} crédit{assistantActionCost > 1 ? 's' : ''}
                            </span>
                          </div>
                          <p className="text-brand-navy/65">
                            Solde : <strong>{creditsAvail} crédit(s)</strong> · Aucun débit si erreur.
                          </p>
                        </div>

                        <Button
                          type="submit"
                          variant="secondary"
                          size="lg"
                          disabled={runningAssist || enabledAssistantActions.length === 0}
                          className="rounded-2xl px-6 text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0"
                        >
                          {runningAssist ? (
                            <>
                              <Loader2 size={16} className="animate-spin mr-2" />
                              Traitement IA...
                            </>
                          ) : (
                            <>
                              <Wand2 size={16} className="mr-2" />
                              Exécuter l&apos;action
                            </>
                          )}
                        </Button>
                      </div>
                    </form>

                    {assistResult && (
                      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-emerald-200 shadow-sm space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <h3 className="text-base font-black text-brand-navy uppercase flex items-center gap-2">
                            <CheckCircle2 size={18} className="text-brand-green" />
                            Résultat généré par l&apos;assistant
                          </h3>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={handleCopyResult}
                              className="rounded-xl text-xs"
                            >
                              {copiedAssist ? (
                                <>
                                  <Check size={14} className="mr-1.5 text-brand-green" />
                                  Copié
                                </>
                              ) : (
                                <>
                                  <Copy size={14} className="mr-1.5" />
                                  Copier
                                </>
                              )}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setAssistText(assistResult)}
                              className="rounded-xl text-xs"
                            >
                              <RotateCcw size={14} className="mr-1.5" />
                              Réutiliser en entrée
                            </Button>
                          </div>
                        </div>

                        <pre className="whitespace-pre-wrap font-sans text-sm text-brand-navy bg-brand-grey/45 p-5 rounded-2xl border border-brand-grey leading-relaxed">
                          {assistResult}
                        </pre>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
};
