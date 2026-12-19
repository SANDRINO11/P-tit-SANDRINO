import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Eye,
  FileText,
  ImagePlus,
  Lightbulb,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  AiAssistantTone,
  DocCategory,
  DocDraft,
  DocDraftStatus,
  DocTemplate,
  DOCUMENT_PAGE_PRESETS,
  GeneratedDocument,
  inferDocVisualFamily,
  MemberCreditSummary,
  calculateCreditsForPageCount,
  calculateMaxAffordablePages,
} from '../../types/sandrino';
import {
  FormFieldDef,
  FormSectionDef,
  getFormSchemaForTemplate,
} from '../../lib/docFormSchemas';
import { docDraftsService } from '../../lib/docDraftsService';
import {
  computeGenerationIdempotencyKey,
  docGenerationService,
  DocGenerationError,
} from '../../lib/docGenerationService';
import { docsAiService, PublicAiStatus } from '../../lib/docsAiService';
import { subscriptionService } from '../../lib/subscriptionService';
import { Button } from '../ui/Button';

interface SmartDocumentFormProps {
  template: DocTemplate;
  category: DocCategory | null;
  initialDraft: DocDraft | null;
  user: { id: string; email?: string } | null;
  profile: { full_name?: string; email?: string; phone?: string } | null;
}

function createEmptyRow(section: FormSectionDef): Record<string, any> {
  const row: Record<string, any> = {};
  (section.columns || []).forEach((col) => {
    if (col.type === 'number') {
      row[col.name] = col.name === 'quantite' ? 1 : '';
    } else {
      row[col.name] = '';
    }
  });
  return row;
}

function buildInitialData(
  template: DocTemplate,
  initialDraft: DocDraft | null,
  profile: { full_name?: string; email?: string; phone?: string } | null,
  pendingGuestData: Record<string, any> | null
): Record<string, any> {
  if (initialDraft?.data) {
    return { ...initialDraft.data };
  }
  if (pendingGuestData) {
    return { ...pendingGuestData };
  }

  const schema = getFormSchemaForTemplate(template);
  const data: Record<string, any> = {};
  const todayIso = new Date().toISOString().slice(0, 10);

  schema.sections.forEach((sec) => {
    if (sec.kind === 'fields' && sec.fields) {
      sec.fields.forEach((field) => {
        if (field.prefillProfileKey && profile) {
          const val = profile[field.prefillProfileKey];
          if (val) {
            data[field.name] = val;
            return;
          }
        }
        if (field.type === 'date') {
          data[field.name] = todayIso;
        } else if (field.type === 'select' && field.options && field.options.length > 0) {
          data[field.name] = field.options[0];
        } else {
          data[field.name] = '';
        }
      });
    } else if (sec.kind === 'repeatable' && sec.arrayKey) {
      data[sec.arrayKey] = sec.requiredAtLeastOne ? [createEmptyRow(sec)] : [];
    }
  });

  return data;
}

export const SmartDocumentForm = ({
  template,
  category,
  initialDraft,
  user,
  profile,
}: SmartDocumentFormProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const schema = useMemo(() => getFormSchemaForTemplate(template), [template]);

  const [creationMode, setCreationMode] = useState<'guided' | 'ideas'>('guided');
  const [quickIdeas, setQuickIdeas] = useState('');
  const [quickTone, setQuickTone] = useState<AiAssistantTone>('formel');
  const [quickTitle, setQuickTitle] = useState('');
  const [includeImages, setIncludeImages] = useState(true);
  const [customCoverDataUrl, setCustomCoverDataUrl] = useState<string | null>(null);
  const [maxTargetPagesChoice, setMaxTargetPagesChoice] = useState<string>('auto');
  const [aiStatus, setAiStatus] = useState<PublicAiStatus | null>(null);
  const [quickGenerating, setQuickGenerating] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [quickNeedsCredits, setQuickNeedsCredits] = useState(false);

  const [pendingGuestData] = useState<Record<string, any> | null>(() =>
    user ? docDraftsService.popPendingGuestForm(template.id) : null
  );

  const [draftId, setDraftId] = useState<string>(
    () => initialDraft?.id || `draft-${template.id}-${Date.now()}`
  );
  const [createdAt, setCreatedAt] = useState<string>(
    () => initialDraft?.createdAt || new Date().toISOString()
  );
  const [draftStatus, setDraftStatus] = useState<DocDraftStatus>(
    () => initialDraft?.status || 'brouillon'
  );
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(
    () => initialDraft?.updatedAt || null
  );

  const [formData, setFormData] = useState<Record<string, any>>(() =>
    buildInitialData(template, initialDraft, profile, pendingGuestData)
  );
  const [step, setStep] = useState<'form' | 'summary'>('form');
  const [invalidKeys, setInvalidKeys] = useState<string[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [generatedDoc, setGeneratedDoc] = useState<GeneratedDocument | null>(null);
  const [creditSummary, setCreditSummary] = useState<MemberCreditSummary | null>(null);

  useEffect(() => {
    if (!profile || initialDraft || pendingGuestData) return;
    setFormData((prev) => {
      let changed = false;
      const next = { ...prev };
      schema.sections.forEach((sec) => {
        if (sec.kind === 'fields' && sec.fields) {
          sec.fields.forEach((field) => {
            if (field.prefillProfileKey && !String(next[field.name] ?? '').trim()) {
              const val = profile[field.prefillProfileKey];
              if (val) {
                next[field.name] = val;
                changed = true;
              }
            }
          });
        }
      });
      return changed ? next : prev;
    });
  }, [profile, schema, initialDraft, pendingGuestData]);

  const handleGenerateFromQuickIdeas = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickError(null);
    setQuickNeedsCredits(false);

    if (!user) {
      setQuickError('Connecte-toi à ton compte membre SANDRINO pour générer automatiquement ce document.');
      return;
    }

    if (quickIdeas.trim().length < 10) {
      setQuickError(
        'Décris tes idées ou tes points clés en au moins 10 caractères pour lancer la rédaction IA.'
      );
      return;
    }

    setQuickGenerating(true);
    try {
      const res = await docsAiService.generatePromptDocument({
        idempotencyKey: `${user.id}:tpl-ideas:${template.id}:${Date.now()}`,
        userId: user.id,
        userEmail: user.email || undefined,
        userName: profile?.full_name || undefined,
        docTypeId: template.id,
        templateName: template.name,
        categoryId: template.categoryId,
        categoryName: category?.name || 'SANDRINO DOCS',
        customTitle: quickTitle.trim() || undefined,
        prompt: quickIdeas.trim(),
        tone: quickTone,
        language: aiStatus?.defaultLanguage || 'Français',
        includeImages,
        customCoverDataUrl: customCoverDataUrl || undefined,
        maxTargetPages:
          maxTargetPagesChoice === 'auto' ? undefined : Number(maxTargetPagesChoice),
      });
      if (res.creditSummary) setCreditSummary(res.creditSummary);
      navigate(`/docs/document/${encodeURIComponent(res.document.id)}`);
    } catch (err: any) {
      setQuickError(err?.message || 'Impossible de générer le document pour le moment.');
      if (
        err?.code === 'NO_CREDITS' ||
        err?.code === 'PAGE_CREDITS_EXCEEDED' ||
        err?.status === 402
      ) {
        setQuickNeedsCredits(true);
      }
      if (err?.creditSummary) setCreditSummary(err.creditSummary);
    } finally {
      setQuickGenerating(false);
    }
  };

  useEffect(() => {
    let active = true;
    docsAiService.getPublicAiStatus().then((st) => {
      if (active) {
        setAiStatus(st);
        setQuickTone(st.defaultTone);
        setIncludeImages(st.enableSectionImages !== false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadCredits = async () => {
      if (!user) {
        if (active) setCreditSummary(null);
        return;
      }
      const summary = await subscriptionService.getMemberCreditSummary(
        user.id,
        user.email,
        profile?.full_name
      );
      if (active) setCreditSummary(summary);
    };
    loadCredits();
    window.addEventListener('sandrino:credits-updated', loadCredits);
    return () => {
      active = false;
      window.removeEventListener('sandrino:credits-updated', loadCredits);
    };
  }, [user, profile]);

  const updateFieldValue = (name: string, value: any) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (invalidKeys.includes(name)) {
      setInvalidKeys((prev) => prev.filter((k) => k !== name));
    }
    setSaveMessage(null);
    setGeneratedDoc(null);
    setGenerationError(null);
  };

  const addRepeatableRow = (sec: FormSectionDef) => {
    if (!sec.arrayKey) return;
    setFormData((prev) => {
      const current = Array.isArray(prev[sec.arrayKey!]) ? prev[sec.arrayKey!] : [];
      return {
        ...prev,
        [sec.arrayKey!]: [...current, createEmptyRow(sec)],
      };
    });
  };

  const removeRepeatableRow = (sec: FormSectionDef, index: number) => {
    if (!sec.arrayKey) return;
    setFormData((prev) => {
      const current = Array.isArray(prev[sec.arrayKey!]) ? prev[sec.arrayKey!] : [];
      if (sec.requiredAtLeastOne && current.length <= 1) return prev;
      return {
        ...prev,
        [sec.arrayKey!]: current.filter((_: any, i: number) => i !== index),
      };
    });
  };

  const updateRepeatableCell = (
    arrayKey: string,
    rowIndex: number,
    colName: string,
    value: any
  ) => {
    setFormData((prev) => {
      const rows = Array.isArray(prev[arrayKey]) ? [...prev[arrayKey]] : [];
      rows[rowIndex] = { ...(rows[rowIndex] || {}), [colName]: value };
      return { ...prev, [arrayKey]: rows };
    });
    const errorKey = `${arrayKey}.${rowIndex}.${colName}`;
    if (invalidKeys.includes(errorKey)) {
      setInvalidKeys((prev) => prev.filter((k) => k !== errorKey));
    }
    setSaveMessage(null);
    setGeneratedDoc(null);
    setGenerationError(null);
  };

  const computeInvoiceTotal = (sec: FormSectionDef): number => {
    if (!sec.arrayKey) return 0;
    const rows = Array.isArray(formData[sec.arrayKey]) ? formData[sec.arrayKey] : [];
    return rows.reduce((sum: number, row: any) => {
      const qty = Number(row.quantite) || 0;
      const unit = Number(row.prixUnitaire) || 0;
      return sum + qty * unit;
    }, 0);
  };

  const prepareStructuredPayload = (): Record<string, any> => {
    const payload: Record<string, any> = { ...formData };
    schema.sections.forEach((sec) => {
      if (sec.kind === 'repeatable' && sec.isInvoiceLines && sec.arrayKey) {
        payload.montantTotalCalcule = computeInvoiceTotal(sec);
      }
    });
    return payload;
  };

  const validateRequiredFields = (): boolean => {
    const missingLabels: string[] = [];
    const badKeys: string[] = [];

    schema.sections.forEach((sec) => {
      if (sec.kind === 'fields' && sec.fields) {
        sec.fields.forEach((f) => {
          if (f.required) {
            const val = String(formData[f.name] ?? '').trim();
            if (!val) {
              missingLabels.push(f.label);
              badKeys.push(f.name);
            }
          }
        });
      } else if (sec.kind === 'repeatable' && sec.arrayKey) {
        const rows = Array.isArray(formData[sec.arrayKey]) ? formData[sec.arrayKey] : [];
        if (sec.requiredAtLeastOne && rows.length === 0) {
          missingLabels.push(`${sec.title} (au moins 1 élément requis)`);
          badKeys.push(sec.arrayKey);
        }
        rows.forEach((row: any, idx: number) => {
          const hasAnyInput = (sec.columns || []).some(
            (col) => String(row?.[col.name] ?? '').trim() !== ''
          );
          if (!sec.requiredAtLeastOne && !hasAnyInput) return;

          (sec.columns || []).forEach((col) => {
            if (col.required) {
              const raw = row?.[col.name];
              const isEmpty =
                col.type === 'number'
                  ? raw === '' || raw === null || raw === undefined || Number.isNaN(Number(raw))
                  : String(raw ?? '').trim() === '';
              if (isEmpty) {
                missingLabels.push(`${sec.itemLabel || 'Élément'} #${idx + 1} : ${col.label}`);
                badKeys.push(`${sec.arrayKey}.${idx}.${col.name}`);
              }
            }
          });
        });
      }
    });

    setInvalidKeys(badKeys);
    setValidationErrors(missingLabels);
    return missingLabels.length === 0;
  };

  const handleContinueToSummary = () => {
    setSaveError(null);
    setSaveMessage(null);
    if (!validateRequiredFields()) {
      window.scrollTo({ top: 180, behavior: 'smooth' });
      return;
    }
    setStep('summary');
    window.scrollTo({ top: 140, behavior: 'smooth' });
  };

  const handleSaveInformations = async (targetStatus: DocDraftStatus) => {
    setSaveError(null);
    setSaveMessage(null);

    if (!user) {
      docDraftsService.stashPendingGuestForm(template.id, formData);
      setSaveError(
        'Connectez-vous à votre compte membre SANDRINO pour sauvegarder vos informations de façon privée. Vos données saisies sont conservées le temps de la connexion.'
      );
      return;
    }

    setSaving(true);
    try {
      const saved = await docDraftsService.saveUserDraft({
        id: draftId,
        userId: user.id,
        userEmail: user.email,
        templateId: template.id,
        templateName: template.name,
        categoryId: template.categoryId,
        categoryName: category ? `${category.code}. ${category.name}` : 'SANDRINO DOCS',
        status: targetStatus,
        createdAt,
        updatedAt: new Date().toISOString(),
        data: prepareStructuredPayload(),
      });
      setDraftId(saved.id);
      setCreatedAt(saved.createdAt);
      setDraftStatus(saved.status);
      setLastSavedAt(saved.updatedAt);
      setSaveMessage(
        targetStatus === 'pret_pour_generation'
          ? 'Informations enregistrées et prêtes dans votre espace membre.'
          : 'Vos informations ont été sauvegardées en brouillon dans votre espace membre.'
      );
    } catch (err: any) {
      setSaveError(err?.message || 'Impossible de sauvegarder vos informations.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateDocument = async () => {
    setSaveError(null);
    setSaveMessage(null);
    setGenerationError(null);

    const payload = prepareStructuredPayload();

    if (!user) {
      docDraftsService.stashPendingGuestForm(template.id, payload);
      setSaveError(
        'Connecte-toi à ton compte membre SANDRINO pour générer ton document par intelligence artificielle. Tes informations saisies restent conservées le temps de ta connexion.'
      );
      return;
    }

    if (generating) return;

    // Anti-doublon rapide côté client si déjà généré pour les mêmes données
    const currentIdemKey = computeGenerationIdempotencyKey({
      userId: user.id,
      draftId,
      templateId: template.id,
      sourceData: payload,
    });
    if (generatedDoc && generatedDoc.idempotencyKey === currentIdemKey) {
      return;
    }

    if (creditSummary && !creditSummary.canGenerate) {
      setGenerationError(
        creditSummary.blockReason ||
          'Crédits insuffisants pour générer un nouveau document.'
      );
      return;
    }

    setGenerating(true);
    try {
      // Sauvegarde d'abord le brouillon source lié au membre
      const savedDraft = await docDraftsService.saveUserDraft({
        id: draftId,
        userId: user.id,
        userEmail: user.email,
        templateId: template.id,
        templateName: template.name,
        categoryId: template.categoryId,
        categoryName: category ? `${category.code}. ${category.name}` : 'SANDRINO DOCS',
        status: 'pret_pour_generation',
        createdAt,
        updatedAt: new Date().toISOString(),
        data: payload,
      });
      setDraftId(savedDraft.id);
      setCreatedAt(savedDraft.createdAt);
      setDraftStatus(savedDraft.status);
      setLastSavedAt(savedDraft.updatedAt);

      const { document, creditSummary: updatedCredits } =
        await docGenerationService.generateDocument({
          draftId: savedDraft.id,
          userId: user.id,
          userEmail: user.email,
          userName: profile?.full_name || user.email?.split('@')[0],
          templateId: template.id,
          templateName: template.name,
          categoryId: template.categoryId,
          categoryName: category ? `${category.code}. ${category.name}` : 'SANDRINO DOCS',
          sourceData: payload,
          includeImages,
          customCoverDataUrl: customCoverDataUrl || undefined,
          maxTargetPages:
            maxTargetPagesChoice === 'auto' ? undefined : Number(maxTargetPagesChoice),
        });

      setGeneratedDoc(document);
      if (updatedCredits) {
        setCreditSummary(updatedCredits);
      }
    } catch (err: any) {
      if (err instanceof DocGenerationError && err.creditSummary) {
        setCreditSummary(err.creditSummary);
      }
      setGenerationError(
        err?.message ||
          "La génération automatique n'a pas pu aboutir pour le moment. Veuillez réessayer."
      );
    } finally {
      setGenerating(false);
    }
  };

  const renderFieldInput = (field: FormFieldDef) => {
    const isInvalid = invalidKeys.includes(field.name);
    const val = formData[field.name] ?? '';
    const baseClasses = `w-full px-4 py-3 rounded-xl bg-brand-grey text-sm font-medium text-brand-navy placeholder:text-brand-navy/40 border transition-colors focus:outline-none focus:bg-white ${
      isInvalid ? 'border-red-400 bg-red-50/40' : 'border-brand-grey focus:border-brand-green'
    }`;

    return (
      <div
        key={field.name}
        className={field.colSpan === 2 ? 'sm:col-span-2' : ''}
      >
        <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/75 mb-1.5">
          {field.label}{' '}
          {field.required ? (
            <span className="text-brand-green font-black" title="Champ obligatoire">*</span>
          ) : (
            <span className="text-brand-navy/45 font-medium lowercase">(facultatif)</span>
          )}
        </label>

        {field.type === 'textarea' ? (
          <textarea
            rows={field.rows || 3}
            value={val}
            onChange={(e) => updateFieldValue(field.name, e.target.value)}
            placeholder={field.placeholder}
            className={baseClasses}
          />
        ) : field.type === 'select' ? (
          <select
            value={val}
            onChange={(e) => updateFieldValue(field.name, e.target.value)}
            className={baseClasses}
          >
            {(field.options || []).map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        ) : (
          <input
            type={field.type}
            value={val}
            onChange={(e) => updateFieldValue(field.name, e.target.value)}
            placeholder={field.placeholder}
            className={baseClasses}
          />
        )}

        {field.helpText && (
          <p className="text-[11px] text-brand-navy/55 mt-1">{field.helpText}</p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* BARRE D'ÉTAPE & STATUT MEMBRE */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl ${
              step === 'form'
                ? 'bg-brand-navy text-white'
                : 'bg-brand-green/10 text-brand-green'
            }`}
          >
            <span>1. Saisie du formulaire</span>
          </span>
          <ArrowRight size={14} className="text-brand-navy/35" />
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl ${
              step === 'summary'
                ? 'bg-brand-navy text-white'
                : 'bg-brand-grey text-brand-navy/55'
            }`}
          >
            <span>2. Résumé avant génération</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {user ? (
            <>
              {creditSummary && (
                <Link
                  to="/subscriptions"
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl font-bold text-xs border transition-colors ${
                    creditSummary.canGenerate
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  <Coins size={13} className="text-brand-green" />
                  <span>
                    {creditSummary.account.creditsAvailable} crédit
                    {creditSummary.account.creditsAvailable > 1 ? 's' : ''} · {creditSummary.account.planName}
                  </span>
                </Link>
              )}
              <span className="inline-flex items-center gap-1.5 text-brand-navy/70 font-semibold">
                <UserCheck size={15} className="text-brand-green" />
                Statut :{' '}
                <strong className="text-brand-navy">
                  {draftStatus === 'pret_pour_generation'
                    ? 'Prêt pour génération'
                    : draftStatus === 'en_preparation'
                    ? 'En préparation'
                    : 'Brouillon'}
                </strong>
              </span>
              {lastSavedAt && (
                <span className="text-[11px] text-brand-navy/50 inline-flex items-center gap-1">
                  <Clock size={12} />
                  Enregistré à {new Date(lastSavedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
              <Link
                to="/dashboard?tab=docs"
                className="text-xs font-bold text-brand-green hover:underline"
              >
                Mes documents sauvegardés
              </Link>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-brand-navy/75">
              <Lock size={14} className="text-brand-green shrink-0" />
              <span>Connecte-toi pour enregistrer dans ton compte :</span>
              <Link
                to="/login"
                state={{ from: location }}
                className="font-bold text-brand-green hover:underline"
              >
                Se connecter
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* MESSAGES DE RETOUR / VALIDATION */}
      {saveMessage && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-semibold flex items-center gap-3">
          <CheckCircle2 size={18} className="text-brand-green shrink-0" />
          <span>{saveMessage}</span>
        </div>
      )}

      {saveError && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle size={18} className="text-amber-700 shrink-0 mt-0.5" />
            <span>{saveError}</span>
          </div>
          {!user && (
            <div className="flex gap-2 shrink-0">
              <Link to="/login" state={{ from: location }}>
                <Button variant="primary" size="sm" className="text-xs rounded-xl">
                  Se connecter
                </Button>
              </Link>
              <Link to="/register" state={{ from: location }}>
                <Button variant="outline" size="sm" className="text-xs rounded-xl">
                  Créer un compte
                </Button>
              </Link>
            </div>
          )}
        </div>
      )}

      {validationErrors.length > 0 && step === 'form' && (
        <div className="p-5 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs sm:text-sm space-y-2">
          <div className="flex items-center gap-2 font-extrabold">
            <AlertCircle size={17} className="text-red-600 shrink-0" />
            <span>Veuillez compléter les champs obligatoires suivants avant de continuer :</span>
          </div>
          <ul className="list-disc pl-6 space-y-0.5 text-xs">
            {validationErrors.map((errLabel) => (
              <li key={errLabel}>{errLabel}</li>
            ))}
          </ul>
        </div>
      )}

      {/* SÉLECTEUR DE MODE : FORMULAIRE GUIDÉ VS GÉNÉRATION PAR IDÉES (IA) */}
      <div className="bg-white p-2 rounded-2xl border border-brand-grey shadow-sm inline-flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setCreationMode('guided')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-colors whitespace-nowrap ${
            creationMode === 'guided'
              ? 'bg-brand-navy text-white'
              : 'text-brand-navy/75 hover:bg-brand-grey'
          }`}
        >
          <FileText size={15} className={creationMode === 'guided' ? 'text-brand-green' : ''} />
          Formulaire guidé
        </button>
        <button
          type="button"
          onClick={() => setCreationMode('ideas')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-colors whitespace-nowrap ${
            creationMode === 'ideas'
              ? 'bg-brand-navy text-white'
              : 'text-brand-navy/75 hover:bg-brand-grey'
          }`}
        >
          <Sparkles size={15} className={creationMode === 'ideas' ? 'text-brand-green' : ''} />
          Générer avec mes idées (IA)
        </button>
      </div>

      {creationMode === 'ideas' ? (
        <form
          onSubmit={handleGenerateFromQuickIdeas}
          className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5"
        >
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-green inline-flex items-center gap-1.5">
              <Lightbulb size={14} />
              Rédaction automatique par l&apos;IA · {template.name}
            </p>
            <h2 className="text-xl font-extrabold text-brand-navy uppercase">
              Décris tes idées en français, l&apos;IA s&apos;occupe du reste
            </h2>
            <p className="text-xs sm:text-sm text-brand-navy/70">
              Donne tes informations clés, ton objectif et tes idées en vrac. L&apos;IA génère automatiquement un document complet prêt à relire, modifier et télécharger en PDF, DOCX ou TXT.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                Titre du document (optionnel)
              </label>
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder={`Ex: ${template.name} — 2026`}
                className="w-full px-4 py-2.5 rounded-xl bg-brand-grey text-sm font-semibold text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
                Ton rédactionnel
              </label>
              <select
                value={quickTone}
                onChange={(e) => setQuickTone(e.target.value as AiAssistantTone)}
                className="w-full px-4 py-2.5 rounded-xl bg-brand-grey text-sm font-semibold text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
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
                className="w-full px-4 py-2.5 rounded-xl bg-brand-grey text-sm font-semibold text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
              >
                <option value="auto">Automatique (selon solde)</option>
                {DOCUMENT_PAGE_PRESETS.map((preset) => {
                  const needed = calculateCreditsForPageCount(
                    preset.pages,
                    aiStatus?.creditsPerPage ?? 1
                  );
                  const disabled = Boolean(
                    creditSummary && needed > creditSummary.account.creditsAvailable
                  );
                  return (
                    <option key={preset.pages} value={String(preset.pages)} disabled={disabled}>
                      {preset.shortLabel} · {needed} crédit{needed > 1 ? 's' : ''}
                      {disabled ? ' (solde insuffisant)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {aiStatus?.enableSectionImages !== false &&
            !['cv', 'facture'].includes(inferDocVisualFamily(template.id, template.categoryId)) && (
              <div className="space-y-2.5">
                <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-brand-navy">
                  <input
                    type="checkbox"
                    checked={includeImages}
                    onChange={(e) => setIncludeImages(e.target.checked)}
                    className="h-4 w-4 rounded text-brand-green focus:ring-brand-green"
                  />
                  <span>
                    Intégrer des illustrations IA correspondant à chaque partie du document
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
                          setQuickError(null);
                        } catch (err: any) {
                          setQuickError(err?.message || "Impossible de lire cette image de couverture.");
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
                        Ta couverture sera utilisée (celle de l&apos;IA est remplacée).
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
                      Facultatif : ta propre image remplace la couverture IA.
                    </span>
                  )}
                </div>
              </div>
            )}

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-1.5">
              Tes idées, faits et consignes pour ce {template.name} *
            </label>
            <textarea
              required
              rows={7}
              value={quickIdeas}
              onChange={(e) => setQuickIdeas(e.target.value)}
              placeholder={`Écris ici tes idées principales pour « ${template.name} » (destinataire, contexte, points clés, montants, délais, objectifs)...`}
              className="w-full px-4 py-3 rounded-2xl bg-brand-grey text-sm text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none leading-relaxed"
            />
          </div>

          {quickError && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2 font-semibold">
                <AlertCircle size={16} className="text-red-600 shrink-0 mt-0.5" />
                <span>{quickError}</span>
              </div>
              {!user ? (
                <Link to="/login" state={{ from: location }} className="shrink-0">
                  <Button variant="primary" size="sm" className="rounded-xl text-xs whitespace-nowrap">
                    Se connecter
                  </Button>
                </Link>
              ) : quickNeedsCredits ? (
                <Link to="/subscriptions" className="shrink-0">
                  <Button variant="primary" size="sm" className="rounded-xl text-xs whitespace-nowrap">
                    Recharger mes crédits
                  </Button>
                </Link>
              ) : null}
            </div>
          )}

          <div className="p-4 rounded-2xl bg-brand-grey/55 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs text-brand-navy/75 tabular-nums">
              <div className="font-extrabold text-brand-navy flex items-center gap-1.5">
                <Coins size={15} className="text-brand-green" />
                Tarif :{' '}
                <span className="text-brand-green">
                  {aiStatus?.creditsPerPage ?? 1} crédit{(aiStatus?.creditsPerPage ?? 1) > 1 ? 's' : ''} / tranche de 10 pages (1-10 p. = {aiStatus?.creditsPerPage ?? 1}, 11-20 p. = {(aiStatus?.creditsPerPage ?? 1) * 2}...)
                </span>{' '}
                (débité uniquement en cas de réussite)
              </div>
              {creditSummary && (
                <p className="text-brand-navy/60 mt-0.5">
                  Solde disponible : <strong>{creditSummary.account.creditsAvailable} crédit(s)</strong>
                  {` · jusqu'à ${calculateMaxAffordablePages(
                    creditSummary.account.creditsAvailable,
                    aiStatus?.creditsPerPage ?? 1
                  )} page(s) par document`}
                </p>
              )}
            </div>

            <Button
              type="submit"
              variant="secondary"
              size="lg"
              disabled={quickGenerating}
              className="rounded-2xl px-6 text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0"
            >
              {quickGenerating ? (
                <>
                  <Loader2 size={16} className="animate-spin mr-2" />
                  Rédaction IA en cours...
                </>
              ) : (
                <>
                  <Sparkles size={16} className="mr-2" />
                  Générer avec mes idées
                </>
              )}
            </Button>
          </div>
        </form>
      ) : step === 'form' ? (
        <div className="space-y-6">
          {schema.introNote && (
            <div className="p-4 rounded-2xl bg-brand-navy/5 border border-brand-navy/10 text-xs sm:text-sm text-brand-navy/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>{schema.introNote}</span>
              <span className="text-[11px] font-bold text-brand-green shrink-0">
                * Champs obligatoires
              </span>
            </div>
          )}

          {schema.sections.map((section) => {
            if (section.kind === 'fields' && section.fields) {
              return (
                <div
                  key={section.id}
                  className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5"
                >
                  <div>
                    <h2 className="text-lg font-extrabold text-brand-navy uppercase tracking-tight">
                      {section.title}
                    </h2>
                    {section.description && (
                      <p className="text-xs text-brand-navy/60 mt-1">{section.description}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {section.fields.map(renderFieldInput)}
                  </div>
                </div>
              );
            }

            // Section répétable (Expériences, Formations, Lignes de facture, Chapitres, Modules...)
            const arrayKey = section.arrayKey || section.id;
            const rows: Array<Record<string, any>> = Array.isArray(formData[arrayKey])
              ? formData[arrayKey]
              : [];
            const currency = section.currencyFieldName
              ? formData[section.currencyFieldName] || 'FCFA'
              : 'FCFA';
            const totalAmount = section.isInvoiceLines ? computeInvoiceTotal(section) : 0;

            return (
              <div
                key={section.id}
                className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-brand-navy uppercase tracking-tight">
                      {section.title}{' '}
                      {section.requiredAtLeastOne && (
                        <span className="text-brand-green">*</span>
                      )}
                    </h2>
                    {section.description && (
                      <p className="text-xs text-brand-navy/60 mt-1">{section.description}</p>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => addRepeatableRow(section)}
                    className="rounded-xl text-xs whitespace-nowrap shrink-0"
                  >
                    <Plus size={14} className="mr-1.5" />
                    {section.addButtonLabel || 'Ajouter un élément'}
                  </Button>
                </div>

                {rows.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-brand-grey/40 border border-dashed border-brand-grey text-center text-xs text-brand-navy/60">
                    Aucun élément ajouté pour le moment. Clique sur « {section.addButtonLabel || 'Ajouter'} » pour en ajouter un.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {rows.map((row, idx) => {
                      const rowSubtotal = section.isInvoiceLines
                        ? (Number(row.quantite) || 0) * (Number(row.prixUnitaire) || 0)
                        : 0;

                      return (
                        <div
                          key={`${arrayKey}-${idx}`}
                          className="p-5 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-4"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-xs font-black uppercase tracking-wider text-brand-navy">
                              {section.itemLabel || 'Élément'} #{idx + 1}
                            </span>

                            <div className="flex items-center gap-3">
                              {section.isInvoiceLines && (
                                <span className="text-xs font-bold text-brand-green tabular-nums">
                                  Sous-total : {rowSubtotal.toLocaleString('fr-FR')} {currency}
                                </span>
                              )}
                              {(!section.requiredAtLeastOne || rows.length > 1) && (
                                <button
                                  type="button"
                                  onClick={() => removeRepeatableRow(section, idx)}
                                  className="inline-flex items-center gap-1 text-xs font-bold text-red-500 hover:text-red-700"
                                >
                                  <Trash2 size={14} />
                                  Supprimer
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            {(section.columns || []).map((col) => {
                              const errKey = `${arrayKey}.${idx}.${col.name}`;
                              const isBad = invalidKeys.includes(errKey);
                              const cellVal = row?.[col.name] ?? '';
                              const cls = `w-full px-3.5 py-2.5 rounded-xl bg-white text-sm font-medium text-brand-navy border focus:outline-none ${
                                isBad ? 'border-red-400' : 'border-brand-grey focus:border-brand-green'
                              }`;

                              return (
                                <div
                                  key={col.name}
                                  className={col.colSpan === 2 ? 'sm:col-span-2' : ''}
                                >
                                  <label className="block text-[11px] font-bold uppercase tracking-wider text-brand-navy/70 mb-1">
                                    {col.label}{' '}
                                    {col.required && <span className="text-brand-green">*</span>}
                                  </label>
                                  {col.type === 'textarea' ? (
                                    <textarea
                                      rows={2}
                                      value={cellVal}
                                      onChange={(e) =>
                                        updateRepeatableCell(arrayKey, idx, col.name, e.target.value)
                                      }
                                      placeholder={col.placeholder}
                                      className={cls}
                                    />
                                  ) : (
                                    <input
                                      type={col.type}
                                      min={col.type === 'number' ? 0 : undefined}
                                      value={cellVal}
                                      onChange={(e) =>
                                        updateRepeatableCell(arrayKey, idx, col.name, e.target.value)
                                      }
                                      placeholder={col.placeholder}
                                      className={cls}
                                    />
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {section.isInvoiceLines && (
                  <div className="p-4 rounded-2xl bg-brand-navy text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      Montant total calculé
                    </span>
                    <span className="text-xl font-black text-brand-green tabular-nums">
                      {totalAmount.toLocaleString('fr-FR')} {currency}
                    </span>
                  </div>
                )}
              </div>
            );
          })}

          {/* BARRE D'ACTIONS DU FORMULAIRE */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3">
            <Link to="/docs/catalogue">
              <Button type="button" variant="outline" size="md" className="w-full sm:w-auto rounded-xl">
                <ArrowLeft size={16} className="mr-2" />
                Retour au catalogue
              </Button>
            </Link>

            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={saving}
                onClick={() => handleSaveInformations('en_preparation')}
                className="w-full sm:w-auto rounded-xl"
              >
                <Save size={16} className="mr-2" />
                {saving ? 'Enregistrement...' : 'Enregistrer mes informations'}
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={handleContinueToSummary}
                className="w-full sm:w-auto rounded-xl"
              >
                Continuer
                <ArrowRight size={16} className="ml-2" />
              </Button>
            </div>
          </div>
        </div>
      ) : (
        /* ÉTAPE 3 : RÉSUMÉ STRUCTURÉ DES INFORMATIONS SAISIES */
        <div className="space-y-6">
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-brand-grey">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-green mb-1">
                  Vérification des informations · {template.name}
                </p>
                <h2 className="text-xl sm:text-2xl font-extrabold text-brand-navy uppercase">
                  Résumé structuré de ton document
                </h2>
              </div>
              <span className="text-xs font-mono text-brand-navy/55">
                Modèle : {template.id}
              </span>
            </div>

            <div className="space-y-6">
              {schema.sections.map((section) => (
                <div key={section.id} className="p-5 rounded-2xl bg-brand-grey/40 border border-brand-grey space-y-3">
                  <h3 className="text-sm font-black uppercase tracking-wider text-brand-navy">
                    {section.title}
                  </h3>

                  {section.kind === 'fields' && section.fields && (
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
                      {section.fields.map((field) => {
                        const rawVal = String(formData[field.name] ?? '').trim();
                        if (!rawVal) return null;
                        return (
                          <div key={field.name} className={field.colSpan === 2 ? 'sm:col-span-2' : ''}>
                            <dt className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 mb-0.5">
                              {field.label}
                            </dt>
                            <dd className="text-brand-navy whitespace-pre-line font-medium">
                              {rawVal}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  )}

                  {section.kind === 'repeatable' && section.arrayKey && (
                    <div className="space-y-2.5">
                      {(Array.isArray(formData[section.arrayKey])
                        ? formData[section.arrayKey]
                        : []
                      ).map((row: any, idx: number) => (
                        <div key={idx} className="p-3.5 rounded-xl bg-white border border-brand-grey text-xs space-y-1">
                          <div className="font-bold text-brand-green uppercase tracking-wider">
                            {section.itemLabel || 'Élément'} #{idx + 1}
                          </div>
                          {(section.columns || []).map((col) => {
                            const val = row?.[col.name];
                            if (val === undefined || val === null || String(val).trim() === '') return null;
                            return (
                              <div key={col.name} className="text-brand-navy">
                                <span className="font-bold">{col.label} : </span>
                                <span className="whitespace-pre-line">{String(val)}</span>
                              </div>
                            );
                          })}
                        </div>
                      ))}

                      {section.isInvoiceLines && (
                        <div className="pt-2 text-sm font-black text-brand-navy flex justify-between">
                          <span>Total calculé :</span>
                          <span className="text-brand-green tabular-nums">
                            {computeInvoiceTotal(section).toLocaleString('fr-FR')}{' '}
                            {section.currencyFieldName ? formData[section.currencyFieldName] || 'FCFA' : 'FCFA'}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Bloc de génération IA (Partie 4 + Partie 7 crédits) */}
            <div className="p-5 sm:p-6 rounded-2xl bg-brand-navy text-white space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-green flex items-center gap-2">
                    <Sparkles size={14} />
                    Intelligence Artificielle SANDRINO DOCS
                  </p>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    Vérifie tes informations ci-dessus puis clique sur « Générer mon document ». Une création réussie consomme{' '}
                    <strong>
                      {aiStatus?.creditsPerPage ?? 1} crédit{(aiStatus?.creditsPerPage ?? 1) > 1 ? 's' : ''} pour 1 à 10 pages
                    </strong>{' '}
                    ({(aiStatus?.creditsPerPage ?? 1) * 2} crédits pour 11 à 20 pages, ainsi de suite · 0 crédit déduit en cas d&apos;échec).
                  </p>
                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      Volume souhaité :
                    </label>
                    <select
                      value={maxTargetPagesChoice}
                      onChange={(e) => setMaxTargetPagesChoice(e.target.value)}
                      className="px-3 py-1.5 rounded-xl bg-white/10 text-white text-xs font-bold border border-white/20 focus:outline-none focus:border-brand-green"
                    >
                      <option value="auto" className="text-brand-navy bg-white">
                        Automatique (selon le modèle et ton solde)
                      </option>
                      {DOCUMENT_PAGE_PRESETS.map((preset) => {
                        const needed = calculateCreditsForPageCount(
                          preset.pages,
                          aiStatus?.creditsPerPage ?? 1
                        );
                        const disabled = Boolean(
                          creditSummary && needed > creditSummary.account.creditsAvailable
                        );
                        return (
                          <option
                            key={preset.pages}
                            value={String(preset.pages)}
                            disabled={disabled}
                            className="text-brand-navy bg-white"
                          >
                            {preset.shortLabel} · {needed} crédit{needed > 1 ? 's' : ''}
                            {disabled ? ' (solde insuffisant)' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {aiStatus?.enableSectionImages !== false &&
                    !['cv', 'facture'].includes(
                      inferDocVisualFamily(template.id, template.categoryId)
                    ) && (
                      <div className="space-y-2.5 pt-1">
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-200">
                          <input
                            type="checkbox"
                            checked={includeImages}
                            onChange={(e) => setIncludeImages(e.target.checked)}
                            className="h-4 w-4 rounded text-brand-green focus:ring-brand-green"
                          />
                          <span>
                            Intégrer des illustrations IA correspondant à chaque partie du document
                          </span>
                        </label>

                        <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-xl bg-white/10 border border-white/15 text-xs">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 font-bold cursor-pointer transition-colors">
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
                                  setGenerationError(null);
                                } catch (err: any) {
                                  setGenerationError(
                                    err?.message || "Impossible de lire cette image de couverture."
                                  );
                                }
                              }}
                            />
                          </label>
                          {customCoverDataUrl ? (
                            <div className="flex items-center gap-2">
                              <img
                                src={customCoverDataUrl}
                                alt="Aperçu couverture"
                                className="h-9 w-14 rounded object-cover border border-white/25"
                              />
                              <span className="text-[11px] font-semibold text-emerald-300">
                                Couverture IA désactivée — la tienne reste.
                              </span>
                              <button
                                type="button"
                                onClick={() => setCustomCoverDataUrl(null)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-red-300 hover:text-red-200"
                              >
                                <Trash2 size={12} />
                                Retirer
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-300">
                              Si tu ajoutes ton image, celle de l&apos;IA est remplacée.
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                </div>

                {creditSummary && (
                  <div className="px-4 py-2.5 rounded-xl bg-white/10 border border-white/15 shrink-0 text-left sm:text-right">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 block">
                      {creditSummary.account.planName}
                    </span>
                    <span className="text-sm font-black text-brand-green tabular-nums">
                      {creditSummary.account.creditsAvailable} crédit
                      {creditSummary.account.creditsAvailable > 1 ? 's' : ''} disponible
                      {creditSummary.account.creditsAvailable > 1 ? 's' : ''}
                    </span>
                  </div>
                )}
              </div>

              {creditSummary && !creditSummary.canGenerate && !generatedDoc && (
                <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-100 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Lock size={18} className="text-amber-300 shrink-0 mt-0.5" />
                    <span>
                      {creditSummary.blockReason ||
                        'Vos crédits de création SANDRINO DOCS sont épuisés ou votre formule a expiré.'}
                    </span>
                  </div>
                  <Link to="/subscriptions" className="shrink-0">
                    <Button variant="secondary" size="sm" className="rounded-xl text-xs whitespace-nowrap">
                      <Crown size={14} className="mr-1.5" />
                      Choisir une formule
                    </Button>
                  </Link>
                </div>
              )}

              {generating && (
                <div className="p-4 rounded-xl bg-white/10 border border-white/15 flex items-center gap-3 text-xs sm:text-sm text-white">
                  <Loader2 size={18} className="animate-spin text-brand-green shrink-0" />
                  <span>
                    Rédaction et structuration de ton document en cours par l&apos;intelligence artificielle... Merci de patienter quelques secondes.
                  </span>
                </div>
              )}

              {generationError && (
                <div className="p-4 rounded-xl bg-red-500/15 border border-red-400/40 text-red-100 text-xs sm:text-sm space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle size={18} className="text-red-300 shrink-0 mt-0.5" />
                    <span>{generationError}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {creditSummary && !creditSummary.canGenerate ? (
                      <Link to="/subscriptions">
                        <Button variant="secondary" size="sm" className="rounded-xl text-xs">
                          <Crown size={14} className="mr-1.5" />
                          Acheter des crédits
                        </Button>
                      </Link>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={generating}
                        onClick={handleGenerateDocument}
                        className="rounded-xl text-xs"
                      >
                        <RefreshCw size={14} className="mr-1.5" />
                        Réessayer
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {generatedDoc && (
                <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-50 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 size={18} className="text-brand-green shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Document généré et enregistré dans ton espace membre !</p>
                      <p className="text-xs text-emerald-100/80 mt-0.5">
                        Tu peux consulter le résultat complet dès maintenant ou le retrouver à tout moment dans « Mes documents ».
                      </p>
                    </div>
                  </div>
                  <Link to={`/docs/document/${generatedDoc.id}`} className="shrink-0">
                    <Button variant="secondary" size="sm" className="rounded-xl text-xs whitespace-nowrap">
                      <Eye size={14} className="mr-1.5" />
                      Voir mon document
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={generating}
                onClick={() => {
                  setStep('form');
                  window.scrollTo({ top: 140, behavior: 'smooth' });
                }}
                className="w-full sm:w-auto rounded-xl"
              >
                <ArrowLeft size={16} className="mr-2" />
                Revenir à l&apos;étape précédente
              </Button>
              <Link to="/docs/catalogue">
                <Button type="button" variant="outline" size="md" className="w-full sm:w-auto rounded-xl">
                  Retour au catalogue
                </Button>
              </Link>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={saving || generating}
                onClick={() => handleSaveInformations('pret_pour_generation')}
                className="w-full sm:w-auto rounded-xl"
              >
                <Save size={16} className="mr-2" />
                {saving ? 'Enregistrement...' : 'Enregistrer mes informations'}
              </Button>

              {generatedDoc ? (
                <Link to={`/docs/document/${generatedDoc.id}`}>
                  <Button type="button" variant="secondary" size="md" className="w-full sm:w-auto rounded-xl">
                    <Eye size={16} className="mr-2" />
                    Voir mon document
                  </Button>
                </Link>
              ) : creditSummary && !creditSummary.canGenerate ? (
                <Link to="/subscriptions">
                  <Button type="button" variant="secondary" size="md" className="w-full sm:w-auto rounded-xl">
                    <Crown size={16} className="mr-2" />
                    Choisir une formule
                  </Button>
                </Link>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={generating || saving}
                  onClick={handleGenerateDocument}
                  className="w-full sm:w-auto rounded-xl"
                >
                  {generating ? (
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
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
