import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Coins,
  ImagePlus,
  Lightbulb,
  Loader2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  AI_AUTO_DOC_OPTION,
  AI_IDEA_STARTERS,
  AI_SMART_DOC_TYPES,
  AiAssistantTone,
  DOCUMENT_PAGE_PRESETS,
  MemberCreditSummary,
  calculateCreditsForPageCount,
  calculateMaxAffordablePages,
} from '../../types/sandrino';
import { docsAiService, PublicAiStatus } from '../../lib/docsAiService';
import { subscriptionService } from '../../lib/subscriptionService';
import { Button } from '../ui/Button';

export const DocsIdeaQuickStudio = () => {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [docTypeId, setDocTypeId] = useState<string>(AI_AUTO_DOC_OPTION.id);
  const [tone, setTone] = useState<AiAssistantTone>('formel');
  const [ideasText, setIdeasText] = useState('');
  const [includeImages, setIncludeImages] = useState(true);
  const [customCoverDataUrl, setCustomCoverDataUrl] = useState<string | null>(null);
  const [maxTargetPagesChoice, setMaxTargetPagesChoice] = useState<string>('auto');
  const [aiStatus, setAiStatus] = useState<PublicAiStatus | null>(null);
  const [creditSummary, setCreditSummary] = useState<MemberCreditSummary | null>(null);
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsCredits, setNeedsCredits] = useState(false);

  useEffect(() => {
    let active = true;
    docsAiService.getPublicAiStatus().then((st) => {
      if (active) {
        setAiStatus(st);
        setTone(st.defaultTone);
        setIncludeImages(st.enableSectionImages !== false);
      }
    });
    if (user) {
      subscriptionService
        .getMemberCreditSummary(
          user.id,
          user.email || undefined,
          profile?.full_name || undefined
        )
        .then((sum) => {
          if (active) setCreditSummary(sum);
        });
    } else {
      setCreditSummary(null);
    }
    return () => {
      active = false;
    };
  }, [user?.id, profile?.full_name]);

  const handleSubmitIdeas = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNeedsCredits(false);

    const trimmed = ideasText.trim();
    if (trimmed.length < 10) {
      setErrorMsg(
        'Saisis au moins quelques mots ou idées (minimum 10 caractères) pour que l’IA puisse générer le document.'
      );
      return;
    }

    if (!user) {
      const target = `/docs/assistant?type=${encodeURIComponent(docTypeId)}&prompt=${encodeURIComponent(trimmed)}`;
      navigate(target, { state: { from: location } });
      return;
    }

    setGenerating(true);
    try {
      const res = await docsAiService.generatePromptDocument({
        idempotencyKey: `${user.id}:studio:${docTypeId}:${Date.now()}`,
        userId: user.id,
        userEmail: user.email || undefined,
        userName: profile?.full_name || undefined,
        docTypeId,
        prompt: trimmed,
        tone,
        language: aiStatus?.defaultLanguage || 'Français',
        includeImages,
        customCoverDataUrl: customCoverDataUrl || undefined,
        maxTargetPages:
          maxTargetPagesChoice === 'auto' ? undefined : Number(maxTargetPagesChoice),
      });
      if (res.creditSummary) setCreditSummary(res.creditSummary);
      navigate(`/docs/document/${encodeURIComponent(res.document.id)}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de générer ce document pour le moment.');
      if (
        err?.code === 'NO_CREDITS' ||
        err?.code === 'PAGE_CREDITS_EXCEEDED' ||
        err?.status === 402
      ) {
        setNeedsCredits(true);
      }
      if (err?.creditSummary) setCreditSummary(err.creditSummary);
    } finally {
      setGenerating(false);
    }
  };

  const creditsPerPage = aiStatus?.creditsPerPage ?? 1;
  const creditsAvail = creditSummary?.account.creditsAvailable ?? 0;
  const maxAffordablePages = user
    ? calculateMaxAffordablePages(creditsAvail, creditsPerPage)
    : 100;
  const skipImagesForSelectedType =
    docTypeId === 'cv-professionnel' || docTypeId === 'facture' || docTypeId === 'devis';

  return (
    <section
      id="generateur-idees"
      className="py-14 sm:py-16 bg-brand-grey/50 border-b border-brand-grey scroll-mt-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="bg-white rounded-3xl border border-brand-grey p-6 sm:p-10 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-brand-grey pb-5">
            <div className="max-w-2xl space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-green inline-flex items-center gap-1.5">
                <Sparkles size={14} />
                Générateur IA par idées
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-brand-navy uppercase text-balance">
                Donne tes idées, l&apos;IA rédige ton document
              </h2>
              <p className="text-sm text-brand-navy/70 leading-relaxed">
                Pas besoin de remplir un long formulaire : écris tes notes en vrac, ton objectif ou tes points clés et obtiens un document structuré prêt à modifier et télécharger (PDF, DOCX, TXT).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs shrink-0">
              {user && creditSummary && (
                <span className="text-brand-navy/75 font-bold tabular-nums">
                  Solde :{' '}
                  <strong className="text-brand-green">
                    {creditSummary.account.creditsAvailable} crédit
                    {creditSummary.account.creditsAvailable > 1 ? 's' : ''}
                  </strong>
                </span>
              )}
              <Link
                to="/docs/assistant"
                className="inline-flex items-center gap-1.5 font-extrabold text-brand-navy hover:text-brand-green transition-colors whitespace-nowrap"
              >
                Ouvrir l&apos;Assistant complet (pièce jointe &amp; 9 outils)
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>

          {/* Exemples d'idées cliquables */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-brand-navy/65 mr-1">
              <Lightbulb size={14} className="text-brand-green" />
              Exemples d&apos;idées :
            </span>
            {AI_IDEA_STARTERS.map((starter) => (
              <button
                key={starter.id}
                type="button"
                onClick={() => {
                  setDocTypeId(starter.docTypeId);
                  setIdeasText(starter.prompt);
                  setErrorMsg(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-brand-grey/70 hover:bg-brand-navy hover:text-white text-brand-navy font-bold transition-colors whitespace-nowrap"
              >
                {starter.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmitIdeas} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                  Type de document souhaité
                </label>
                <select
                  value={docTypeId}
                  onChange={(e) => setDocTypeId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/60 text-brand-navy font-bold border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                >
                  <option value={AI_AUTO_DOC_OPTION.id}>
                    {AI_AUTO_DOC_OPTION.label}
                  </option>
                  {AI_SMART_DOC_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} ({t.categoryName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                  Ton rédactionnel
                </label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value as AiAssistantTone)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/60 text-brand-navy font-bold border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                >
                  <option value="formel">Formel &amp; professionnel</option>
                  <option value="commercial">Commercial &amp; orienté client</option>
                  <option value="persuasif">Persuasif &amp; structuré</option>
                  <option value="concis">Concis &amp; direct</option>
                  <option value="diplomatique">Diplomatique &amp; courtois</option>
                  <option value="academique">Académique &amp; analytique</option>
                </select>
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                  Volume souhaité (pages)
                </label>
                <select
                  value={maxTargetPagesChoice}
                  onChange={(e) => setMaxTargetPagesChoice(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey/60 text-brand-navy font-bold border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                >
                  <option value="auto">Automatique (selon le contenu et ton solde)</option>
                  {DOCUMENT_PAGE_PRESETS.map((preset) => {
                    const needed = calculateCreditsForPageCount(preset.pages, creditsPerPage);
                    const disabled = Boolean(user && creditSummary && needed > creditsAvail);
                    return (
                      <option key={preset.pages} value={String(preset.pages)} disabled={disabled}>
                        {preset.label} · {needed} crédit{needed > 1 ? 's' : ''}
                        {disabled ? ' (solde insuffisant)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {aiStatus?.enableSectionImages !== false && !skipImagesForSelectedType && (
              <div className="space-y-2.5">
                <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-brand-navy">
                  <input
                    type="checkbox"
                    checked={includeImages}
                    onChange={(e) => setIncludeImages(e.target.checked)}
                    className="h-4 w-4 rounded text-brand-green focus:ring-brand-green"
                  />
                  <span>
                    Intégrer automatiquement des illustrations IA adaptées à chaque grande partie du document
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-brand-grey/45 border border-brand-grey text-xs">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-navy text-white hover:bg-brand-navy/90 font-bold cursor-pointer transition-colors">
                    <ImagePlus size={14} />
                    <span>
                      {customCoverDataUrl ? 'Changer ma couverture' : 'Ajouter ma propre couverture'}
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
                          setErrorMsg(null);
                        } catch (err: any) {
                          setErrorMsg(err?.message || "Impossible de lire cette image de couverture.");
                        }
                      }}
                    />
                  </label>
                  {customCoverDataUrl ? (
                    <div className="flex items-center gap-2.5">
                      <img
                        src={customCoverDataUrl}
                        alt="Aperçu de ma couverture"
                        className="h-10 w-16 rounded-md object-cover border border-brand-navy/15"
                      />
                      <span className="text-[11px] font-bold text-brand-green">
                        Ta couverture sera utilisée (l&apos;IA n&apos;en créera pas).
                      </span>
                      <button
                        type="button"
                        onClick={() => setCustomCoverDataUrl(null)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 hover:text-red-700"
                      >
                        <Trash2 size={12} />
                        Retirer
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] text-brand-navy/60">
                      Facultatif : si tu ajoutes ta couverture, celle de l&apos;IA est remplacée.
                    </span>
                  )}
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-brand-navy/70">
                  Tes idées, notes ou consignes en français *
                </label>
                <span className="text-[11px] font-mono text-brand-navy/50 tabular-nums">
                  {ideasText.length} / {aiStatus?.maxInputChars || 12000}
                </span>
              </div>
              <textarea
                rows={4}
                value={ideasText}
                onChange={(e) => setIdeasText(e.target.value)}
                placeholder="Ex : Je veux une lettre de demande de stage en comptabilité à Lomé. Je suis étudiant en 3e année, disponible dès le mois prochain pour 3 mois..."
                className="w-full px-4 py-3 rounded-2xl bg-brand-grey/50 text-sm text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none leading-relaxed"
              />
            </div>

            {errorMsg && (
              <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertCircle size={16} className="text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
                {needsCredits && (
                  <Link to="/subscriptions" className="shrink-0">
                    <Button variant="primary" size="sm" className="rounded-xl text-xs whitespace-nowrap">
                      Recharger mes crédits
                    </Button>
                  </Link>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <div className="text-xs text-brand-navy/70 flex items-center gap-2 tabular-nums">
                <Coins size={15} className="text-brand-green shrink-0" />
                {user ? (
                  <span>
                    Tarif :{' '}
                    <strong className="text-brand-navy">
                      {creditsPerPage} crédit{creditsPerPage > 1 ? 's' : ''} pour 1 à 10 pages ({creditsPerPage * 2} pour 11 à 20 pages…)
                    </strong>{' '}
                    (jusqu&apos;à {maxAffordablePages} page{maxAffordablePages > 1 ? 's' : ''} possible{maxAffordablePages > 1 ? 's' : ''} avec ton solde, débité uniquement après réussite).
                  </span>
                ) : (
                  <span>
                    Tu seras redirigé vers l&apos;Assistant IA avec tes idées pré-remplies.
                  </span>
                )}
              </div>

              <Button
                type="submit"
                variant="secondary"
                size="lg"
                disabled={
                  generating ||
                  (aiStatus?.enabledFeatures?.promptDocument === false)
                }
                className="rounded-2xl px-6 text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0"
              >
                {generating ? (
                  <>
                    <Loader2 size={16} className="animate-spin mr-2" />
                    Rédaction IA en cours...
                  </>
                ) : (
                  <>
                    <Sparkles size={16} className="mr-2" />
                    {user ? 'Générer mon document' : 'Continuer avec mes idées'}
                  </>
                )}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
};
