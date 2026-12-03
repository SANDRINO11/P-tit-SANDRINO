import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bold,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  FileEdit,
  LayoutList,
  List,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  EditableDocSection,
  parseDocumentIntoSections,
  serializeSectionsToMarkdown,
} from '../../lib/docMarkdownSections';
import {
  AI_ASSISTANT_ACTIONS,
  AiAssistantActionId,
  AiAssistantTone,
} from '../../types/sandrino';
import { docsAiService, PublicAiStatus } from '../../lib/docsAiService';
import { Button } from '../ui/Button';

interface DocumentEditorPanelProps {
  title: string;
  content: string;
  onChangeTitle: (newTitle: string) => void;
  onChangeContent: (newContent: string) => void;
  userId?: string;
  userEmail?: string;
  userName?: string;
  docId?: string;
  docTitle?: string;
}

const TONE_OPTIONS: Array<{ value: AiAssistantTone; label: string }> = [
  { value: 'formel', label: 'Formel & administratif' },
  { value: 'commercial', label: 'Commercial & orienté client' },
  { value: 'diplomatique', label: 'Diplomatique & courtois' },
  { value: 'concis', label: 'Concis & direct' },
  { value: 'persuasif', label: 'Persuasif & impactant' },
  { value: 'academique', label: 'Académique & rigoureux' },
];

export const DocumentEditorPanel = ({
  title,
  content,
  onChangeTitle,
  onChangeContent,
  userId,
  userEmail,
  userName,
  docId,
  docTitle,
}: DocumentEditorPanelProps) => {
  const [editorMode, setEditorMode] = useState<'sections' | 'fulltext'>('sections');
  const fullTextRef = useRef<HTMLTextAreaElement | null>(null);

  // Assistant IA embarqué (PARTIE 13)
  const [aiOpen, setAiOpen] = useState(false);
  const [aiStatus, setAiStatus] = useState<PublicAiStatus | null>(null);
  const [aiActionId, setAiActionId] = useState<AiAssistantActionId>('improve');
  const [aiTone, setAiTone] = useState<AiAssistantTone>('formel');
  const [aiLanguage, setAiLanguage] = useState('Anglais');
  const [aiInstructions, setAiInstructions] = useState('');
  const [useFullDocText, setUseFullDocText] = useState(true);
  const [customSnippet, setCustomSnippet] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNeedCredits, setAiNeedCredits] = useState(false);
  const [aiOutput, setAiOutput] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    docsAiService.getPublicAiStatus().then((st) => {
      if (!active) return;
      setAiStatus(st);
      setAiTone(st.defaultTone);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const enabledActions = useMemo(() => {
    if (!aiStatus) return AI_ASSISTANT_ACTIONS;
    return AI_ASSISTANT_ACTIONS.filter((a) => aiStatus.enabledFeatures[a.id] !== false);
  }, [aiStatus]);

  useEffect(() => {
    if (
      enabledActions.length > 0 &&
      !enabledActions.some((a) => a.id === aiActionId)
    ) {
      setAiActionId(enabledActions[0].id);
    }
  }, [enabledActions, aiActionId]);

  const selectedActionCost = useMemo(() => {
    if (aiStatus?.featureCreditCosts?.[aiActionId] !== undefined) {
      return aiStatus.featureCreditCosts[aiActionId];
    }
    return AI_ASSISTANT_ACTIONS.find((a) => a.id === aiActionId)?.defaultCost ?? 1;
  }, [aiStatus, aiActionId]);

  const handleRunEmbeddedAi = async () => {
    if (!userId) return;
    const textToSend = (useFullDocText ? content : customSnippet).trim();
    if (textToSend.length < 3) {
      setAiError('Saisis ou garde au moins 3 caractères de texte à traiter.');
      return;
    }
    setAiBusy(true);
    setAiError(null);
    setAiNeedCredits(false);
    try {
      const res = await docsAiService.runAssistantAction({
        userId,
        userEmail,
        userName,
        actionId: aiActionId,
        text: textToSend,
        instructions: aiInstructions.trim() || undefined,
        tone: aiTone,
        targetLanguage: aiActionId === 'translate' ? aiLanguage : undefined,
        docId,
        docTitle: docTitle || title,
      });
      setAiOutput(res.resultText);
    } catch (err: any) {
      setAiError(err?.message || "L'assistant IA n'a pas pu traiter la demande.");
      if (err?.code === 'NO_CREDITS' || err?.status === 402) {
        setAiNeedCredits(true);
      }
    } finally {
      setAiBusy(false);
    }
  };

  const parsed = useMemo(
    () => parseDocumentIntoSections(content, title),
    [content, title]
  );

  const commitParsed = (next: {
    headerTitle: string;
    leadIntro: string;
    sections: EditableDocSection[];
  }) => {
    if (next.headerTitle !== parsed.headerTitle) {
      onChangeTitle(next.headerTitle);
    }
    onChangeContent(serializeSectionsToMarkdown(next));
  };

  const handleUpdateLeadIntro = (val: string) => {
    commitParsed({ ...parsed, leadIntro: val });
  };

  const handleUpdateSection = (index: number, patch: Partial<EditableDocSection>) => {
    const nextSections = parsed.sections.map((sec, idx) =>
      idx === index ? { ...sec, ...patch } : sec
    );
    commitParsed({ ...parsed, sections: nextSections });
  };

  const handleMoveSection = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= parsed.sections.length) return;
    const nextSections = [...parsed.sections];
    const [moved] = nextSections.splice(index, 1);
    nextSections.splice(targetIdx, 0, moved);
    commitParsed({ ...parsed, sections: nextSections });
  };

  const handleDeleteSection = (index: number) => {
    const nextSections = parsed.sections.filter((_, idx) => idx !== index);
    commitParsed({ ...parsed, sections: nextSections });
  };

  const handleAddSection = () => {
    const nextSections: EditableDocSection[] = [
      ...parsed.sections,
      {
        id: `sec-${Date.now()}`,
        heading: 'Nouvelle rubrique',
        body: 'Saisis ici ton nouveau paragraphe ou tes informations complémentaires.',
      },
    ];
    commitParsed({ ...parsed, sections: nextSections });
  };

  const insertSnippetIntoFullText = (snippet: string) => {
    const el = fullTextRef.current;
    if (!el) {
      onChangeContent(`${content}\n${snippet}`);
      return;
    }
    const start = el.selectionStart || 0;
    const end = el.selectionEnd || 0;
    const next = content.slice(0, start) + snippet + content.slice(end);
    onChangeContent(next);
  };

  return (
    <div className="space-y-5">
      {/* En-tête de l'éditeur + bascule de mode */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-brand-navy uppercase tracking-tight">
              Éditeur de document
            </h2>
            <p className="text-xs text-brand-navy/60 mt-0.5">
              Modifie le titre, les rubriques, le texte, les dates ou l&apos;ordre des sections en toute simplicité.
            </p>
          </div>

          <div className="inline-flex p-1 bg-brand-grey rounded-xl self-start sm:self-center">
            <button
              type="button"
              onClick={() => setEditorMode('sections')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                editorMode === 'sections'
                  ? 'bg-brand-navy text-white shadow-sm'
                  : 'text-brand-navy/70 hover:text-brand-navy'
              }`}
            >
              <LayoutList size={14} />
              Par sections
            </button>
            <button
              type="button"
              onClick={() => setEditorMode('fulltext')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                editorMode === 'fulltext'
                  ? 'bg-brand-navy text-white shadow-sm'
                  : 'text-brand-navy/70 hover:text-brand-navy'
              }`}
            >
              <FileEdit size={14} />
              Texte libre
            </button>
          </div>
        </div>

        {/* Titre principal du document */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
            Titre principal du document
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => {
              const nextTitle = e.target.value;
              onChangeTitle(nextTitle);
              if (editorMode === 'sections') {
                commitParsed({ ...parsed, headerTitle: nextTitle });
              }
            }}
            placeholder="Ex: Curriculum Vitae — Jean Kossi"
            className="w-full px-4 py-3 rounded-xl bg-brand-grey text-sm font-bold text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
          />
        </div>
      </div>

      {/* Assistant IA rédactionnel intégré dans l'éditeur (PARTIE 13) */}
      {userId && (
        <div className="bg-white rounded-3xl border border-brand-grey shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={() => setAiOpen((o) => !o)}
            className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-brand-grey/30 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-brand-navy text-brand-green flex items-center justify-center shrink-0">
                <Sparkles size={17} />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-brand-navy uppercase tracking-tight">
                  Assistant IA intégré
                </div>
                <p className="text-xs text-brand-navy/60 truncate">
                  Corriger, améliorer, reformuler, structurer, résumer ou traduire ton document.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-green shrink-0">
              {aiOpen ? (
                <>
                  Fermer <ChevronUp size={15} />
                </>
              ) : (
                <>
                  Ouvrir <ChevronDown size={15} />
                </>
              )}
            </span>
          </button>

          {aiOpen && (
            <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-brand-grey space-y-4 text-xs">
              {aiStatus && !aiStatus.configured && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 font-semibold">
                  Service IA momentanément indisponible. Aucun crédit ne sera déduit.
                </div>
              )}

              {enabledActions.length === 0 ? (
                <p className="text-brand-navy/65">
                  Les actions de l&apos;assistant IA sont actuellement désactivées par l&apos;administration.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
                        Action souhaitée
                      </label>
                      <select
                        value={aiActionId}
                        onChange={(e) => {
                          setAiActionId(e.target.value as AiAssistantActionId);
                          setAiError(null);
                        }}
                        className="w-full px-3 py-2.5 rounded-xl bg-brand-grey text-brand-navy font-bold border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                      >
                        {enabledActions.map((act) => (
                          <option key={act.id} value={act.id}>
                            {act.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {aiActionId === 'translate' ? (
                      <div>
                        <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
                          Langue cible
                        </label>
                        <input
                          type="text"
                          value={aiLanguage}
                          onChange={(e) => setAiLanguage(e.target.value)}
                          placeholder="Ex: Anglais, Espagnol, Allemand"
                          className="w-full px-3 py-2.5 rounded-xl bg-brand-grey text-brand-navy font-bold border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
                          Ton souhaité
                        </label>
                        <select
                          value={aiTone}
                          onChange={(e) => setAiTone(e.target.value as AiAssistantTone)}
                          className="w-full px-3 py-2.5 rounded-xl bg-brand-grey text-brand-navy font-bold border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                        >
                          {TONE_OPTIONS.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 font-bold text-brand-navy cursor-pointer">
                      <input
                        type="radio"
                        checked={useFullDocText}
                        onChange={() => setUseFullDocText(true)}
                        className="text-brand-green"
                      />
                      <span>Appliquer sur tout le document ({content.length} car.)</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-bold text-brand-navy cursor-pointer">
                      <input
                        type="radio"
                        checked={!useFullDocText}
                        onChange={() => setUseFullDocText(false)}
                        className="text-brand-green"
                      />
                      <span>Coller un passage ou une idée</span>
                    </label>
                  </div>

                  {!useFullDocText && (
                    <textarea
                      rows={4}
                      value={customSnippet}
                      onChange={(e) => setCustomSnippet(e.target.value)}
                      placeholder="Colle ici le paragraphe à corriger, améliorer, résumer ou tes notes à rédiger..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none leading-relaxed"
                    />
                  )}

                  <div>
                    <label className="font-bold uppercase tracking-wider text-brand-navy/70 block mb-1">
                      Consignes supplémentaires (optionnel)
                    </label>
                    <input
                      type="text"
                      value={aiInstructions}
                      onChange={(e) => setAiInstructions(e.target.value)}
                      placeholder="Ex: Rends l'introduction plus percutante pour un poste de chef de projet..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <div className="inline-flex items-center gap-1.5 font-bold text-brand-navy tabular-nums">
                      <Coins size={14} className="text-brand-green" />
                      Coût avant lancement :{' '}
                      <span className="text-brand-green font-black">
                        {selectedActionCost} crédit{selectedActionCost > 1 ? 's' : ''}
                      </span>{' '}
                      (déduit uniquement si succès)
                    </div>

                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={aiBusy}
                      onClick={handleRunEmbeddedAi}
                      className="rounded-xl text-xs whitespace-nowrap"
                    >
                      {aiBusy ? (
                        <>
                          <Loader2 size={14} className="animate-spin mr-1.5" />
                          Traitement IA...
                        </>
                      ) : (
                        <>
                          <Sparkles size={14} className="mr-1.5" />
                          Lancer l&apos;assistant IA
                        </>
                      )}
                    </Button>
                  </div>

                  {aiError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 space-y-2">
                      <div className="flex items-start gap-2 font-semibold">
                        <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-600" />
                        <span>{aiError}</span>
                      </div>
                      {aiNeedCredits && (
                        <Link to="/subscriptions" className="inline-block">
                          <Button variant="primary" size="sm" className="rounded-xl text-[11px]">
                            Recharger mes crédits
                          </Button>
                        </Link>
                      )}
                    </div>
                  )}

                  {aiOutput && (
                    <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-emerald-900 inline-flex items-center gap-1.5">
                          <Check size={14} className="text-brand-green" />
                          Proposition prête
                        </span>
                        <button
                          type="button"
                          onClick={() => setAiOutput(null)}
                          className="text-[11px] font-bold text-brand-navy/60 hover:text-brand-navy"
                        >
                          Fermer
                        </button>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-xs text-brand-navy bg-white p-3 rounded-xl border border-emerald-100 max-h-60 overflow-y-auto leading-relaxed">
                        {aiOutput}
                      </pre>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            onChangeContent(aiOutput);
                            setAiOutput(null);
                          }}
                          className="rounded-xl text-xs"
                        >
                          Remplacer le contenu du document
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            onChangeContent(
                              content.trim() ? `${content.trim()}\n\n${aiOutput}` : aiOutput
                            );
                            setAiOutput(null);
                          }}
                          className="rounded-xl text-xs"
                        >
                          Insérer à la fin du document
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {editorMode === 'sections' ? (
        <div className="space-y-4">
          {/* Informations d'en-tête / introduction avant la 1re section */}
          {(parsed.leadIntro || parsed.sections.length === 0) && (
            <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-2.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70">
                Introduction / Coordonnées d&apos;en-tête
              </label>
              <textarea
                rows={3}
                value={parsed.leadIntro}
                onChange={(e) => handleUpdateLeadIntro(e.target.value)}
                placeholder="Ex: Coordonnées, date, référence ou phrase d'introduction..."
                className="w-full px-4 py-3 rounded-xl bg-brand-grey text-sm text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none leading-relaxed"
              />
            </div>
          )}

          {/* Blocs / Sections éditables et réordonnables */}
          {parsed.sections.map((sec, idx) => (
            <div
              key={`${sec.id}-${idx}`}
              className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex-grow">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-brand-green mb-1">
                    Titre de la section #{idx + 1}
                  </label>
                  <input
                    type="text"
                    value={sec.heading}
                    onChange={(e) => handleUpdateSection(idx, { heading: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-brand-grey text-sm font-extrabold text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-end shrink-0 pt-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveSection(idx, -1)}
                    className="p-2 rounded-xl bg-brand-grey text-brand-navy hover:bg-brand-navy hover:text-white disabled:opacity-35 transition-colors"
                    title="Monter cette section"
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === parsed.sections.length - 1}
                    onClick={() => handleMoveSection(idx, 1)}
                    className="p-2 rounded-xl bg-brand-grey text-brand-navy hover:bg-brand-navy hover:text-white disabled:opacity-35 transition-colors"
                    title="Descendre cette section"
                  >
                    <ArrowDown size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSection(idx)}
                    className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                    title="Supprimer cette section"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/65">
                    Contenu de la section
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateSection(idx, {
                          body: sec.body ? `${sec.body}\n- Nouvel élément` : '- Nouvel élément',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-grey text-[11px] font-bold text-brand-navy hover:bg-brand-navy hover:text-white transition-colors"
                    >
                      <List size={12} />
                      + Puce
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateSection(idx, {
                          body: sec.body ? `${sec.body}\n\n**Point important :** ` : '**Point important :** ',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-grey text-[11px] font-bold text-brand-navy hover:bg-brand-navy hover:text-white transition-colors"
                    >
                      <Bold size={12} />
                      + Texte en gras
                    </button>
                  </div>
                </div>
                <textarea
                  rows={Math.max(4, Math.min(12, sec.body.split('\n').length + 1))}
                  value={sec.body}
                  onChange={(e) => handleUpdateSection(idx, { body: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-brand-grey text-sm text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none leading-relaxed"
                />
              </div>
            </div>
          ))}

          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={handleAddSection}
            className="w-full rounded-2xl bg-white border-dashed border-2 border-brand-navy/25 text-brand-navy hover:border-brand-green"
          >
            <Plus size={16} className="mr-2 text-brand-green" />
            Ajouter un paragraphe ou une nouvelle section
          </Button>
        </div>
      ) : (
        /* Mode Texte libre complet */
        <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold uppercase tracking-wider text-brand-navy/70">
              Texte complet du document
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => insertSnippetIntoFullText('\n## Nouvelle section\n')}
                className="px-2.5 py-1 rounded-lg bg-brand-grey text-[11px] font-bold text-brand-navy hover:bg-brand-navy hover:text-white"
              >
                + Titre de section
              </button>
              <button
                type="button"
                onClick={() => insertSnippetIntoFullText('\n- Élément de liste')}
                className="px-2.5 py-1 rounded-lg bg-brand-grey text-[11px] font-bold text-brand-navy hover:bg-brand-navy hover:text-white"
              >
                + Puce
              </button>
              <button
                type="button"
                onClick={() => insertSnippetIntoFullText(' **Texte en gras** ')}
                className="px-2.5 py-1 rounded-lg bg-brand-grey text-[11px] font-bold text-brand-navy hover:bg-brand-navy hover:text-white"
              >
                + Gras
              </button>
            </div>
          </div>

          <textarea
            ref={fullTextRef}
            rows={18}
            value={content}
            onChange={(e) => onChangeContent(e.target.value)}
            className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-sm text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none leading-relaxed"
          />
          <p className="text-[11px] text-brand-navy/55">
            Astuce : utilise « ## Mon titre » pour créer une nouvelle rubrique structurée, « - » pour une liste à puces, et « **mot** » pour mettre en gras.
          </p>
        </div>
      )}
    </div>
  );
};
