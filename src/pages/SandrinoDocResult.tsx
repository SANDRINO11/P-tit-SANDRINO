import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  FileDown,
  FileText,
  FolderOpen,
  ImagePlus,
  Loader2,
  Lock,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  DEFAULT_DOC_PRESENTATION_MODELS,
  DOC_ACCENT_PALETTE,
  DOC_PAGE_BACKGROUND_PALETTE,
  DOC_TEXT_COLOR_PALETTE,
  DocCustomizationSettings,
  DocFileExportRecord,
  DocFontChoice,
  DocFontSizeChoice,
  DocHeadingStyle,
  DocPdfFormat,
  DocPresentationModel,
  ExportedPdfRecord,
  GeneratedDocument,
  getDefaultCustomizationForDoc,
  getDefaultPdfFormatForDoc,
  isCoverSectionImage,
  selectCoverSectionImage,
} from '../types/sandrino';
import { docGenerationService } from '../lib/docGenerationService';
import { docPresentationService } from '../lib/docPresentationService';
import { docPdfService, formatFileSizeLabel } from '../lib/docPdfService';
import { docsAiService } from '../lib/docsAiService';
import { A4DocumentPreview } from '../components/docs/A4DocumentPreview';
import { DocumentEditorPanel } from '../components/docs/DocumentEditorPanel';
import { DocumentCustomizerPanel } from '../components/docs/DocumentCustomizerPanel';
import { resolveMediaUrl } from '../lib/mediaAssets';
import { PageBanner } from '../components/ui/PageBanner';
import { Button } from '../components/ui/Button';

export const SandrinoDocResult = () => {
  const { generatedId } = useParams<{ generatedId: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [doc, setDoc] = useState<GeneratedDocument | null>(null);
  const [presentationModels, setPresentationModels] = useState<DocPresentationModel[]>(() =>
    docPresentationService.getLocalModelsSync()
  );

  // État d'édition en cours
  const [isEditing, setIsEditing] = useState<boolean>(() => searchParams.get('mode') === 'edit');
  const [editSubTab, setEditSubTab] = useState<'content' | 'style' | 'preview'>('content');

  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftSettings, setDraftSettings] = useState<DocCustomizationSettings>(() =>
    getDefaultCustomizationForDoc('cv-professionnel')
  );

  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null);
  const [pdfFormat, setPdfFormat] = useState<DocPdfFormat>('A4');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExtraFormat, setExportingExtraFormat] = useState<'docx' | 'txt' | null>(null);
  const [pdfErrorMsg, setPdfErrorMsg] = useState<string | null>(null);
  const [lastExportRecord, setLastExportRecord] = useState<ExportedPdfRecord | null>(null);
  const [verifiedExtraExports, setVerifiedExtraExports] = useState<DocFileExportRecord[]>([]);
  const [busyImageSlotKey, setBusyImageSlotKey] = useState<string | null>(null);
  const [imageStudioMessage, setImageStudioMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [recoverableEdit, setRecoverableEdit] = useState<{
    title: string;
    generatedContent: string;
    presentationSettings: DocCustomizationSettings;
    savedAt: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    docPresentationService.listModels().then((models) => {
      if (active && models.length > 0) {
        setPresentationModels(models);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      if (!user || !generatedId) {
        if (active) {
          setDoc(null);
          setLoading(false);
        }
        return;
      }

      const [found, models, extraFiles] = await Promise.all([
        docGenerationService.getGeneratedDoc(generatedId, user.id),
        docPresentationService.listModels(),
        docsAiService.listMemberExtraExports(user.id),
      ]);

      if (!active) return;

      if (models.length > 0) {
        setPresentationModels(models);
      }

      setVerifiedExtraExports(
        extraFiles.filter((f) => f.generatedDocId === generatedId)
      );

      setDoc(found);
      if (found) {
        const defaultCust = getDefaultCustomizationForDoc(
          found.templateId,
          found.categoryId,
          models.length > 0 ? models : DEFAULT_DOC_PRESENTATION_MODELS,
          found.generatedContent
        );
        const initialCust: DocCustomizationSettings = found.presentationSettings
          ? { ...defaultCust, ...found.presentationSettings }
          : defaultCust;

        setDraftTitle(found.title || found.templateName);
        setDraftContent(found.generatedContent);
        setDraftSettings(initialCust);
        setPdfFormat(getDefaultPdfFormatForDoc(found.templateId));
        setIsDirty(false);

        const stashed = docGenerationService.readUnsavedDocEdit(user.id, found.id);
        if (stashed) {
          setRecoverableEdit(stashed);
        }
      }
      setLoading(false);
    };
    load();
    return () => {
      active = false;
    };
  }, [generatedId, user?.id]);

  // Sauvegarde automatique temporaire locale à chaque modification pour éviter toute perte
  useEffect(() => {
    if (!isDirty || !user || !doc) return;
    docGenerationService.stashUnsavedDocEdit(user.id, doc.id, {
      title: draftTitle,
      generatedContent: draftContent,
      presentationSettings: draftSettings,
      savedAt: new Date().toISOString(),
    });
  }, [isDirty, user?.id, doc?.id, draftTitle, draftContent, draftSettings]);

  // Alerte navigateur si l'utilisateur quitte avec des modifications non sauvegardées
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const activePresentationModel = useMemo(
    () =>
      presentationModels.find((m) => m.id === draftSettings.visualModelId) ||
      DEFAULT_DOC_PRESENTATION_MODELS.find((m) => m.id === draftSettings.visualModelId) ||
      null,
    [presentationModels, draftSettings.visualModelId]
  );

  const imageSlots = useMemo(() => {
    const slots: Array<{
      key: string;
      label: string;
      sectionHeading: string;
      sectionIndex: number;
      excerpt: string;
      bullets: string[];
    }> = [
      {
        key: '__COVER__',
        label: 'Image de couverture (Page 1 — Titre, Sous-titre et Auteur superposés)',
        sectionHeading: '__COVER__',
        sectionIndex: -1,
        excerpt: draftTitle || doc?.title || doc?.templateName || '',
        bullets: [],
      },
    ];
    const lines = (draftContent || '').replace(/\r\n/g, '\n').split('\n');
    let secIdx = 0;
    for (let i = 0; i < lines.length; i++) {
      const m = /^##\s+(.+)$/.exec(lines[i].trim());
      if (!m) continue;
      const heading = m[1].replace(/\*\*|\*|`/g, '').trim();
      if (!heading || /^avertissement/i.test(heading)) continue;
      const bodyLines: string[] = [];
      const bullets: string[] = [];
      for (let j = i + 1; j < lines.length; j++) {
        const nextLine = lines[j].trim();
        if (nextLine.startsWith('## ')) break;
        if (nextLine) {
          bodyLines.push(nextLine);
          if (/^[-*]\s+/.test(nextLine) && bullets.length < 5) {
            bullets.push(nextLine.replace(/^[-*]\s+/, ''));
          }
        }
      }
      slots.push({
        key: `sec-${secIdx}-${heading}`,
        label: `Partie ${secIdx + 1} : ${heading}`,
        sectionHeading: heading,
        sectionIndex: secIdx,
        excerpt: bodyLines.join(' ').slice(0, 320),
        bullets,
      });
      secIdx++;
      if (slots.length >= 6) break;
    }
    return slots;
  }, [draftContent, draftTitle, doc?.title, doc?.templateName]);

  const handleUploadImageFileForSlot = async (
    slot: { key: string; sectionHeading: string; sectionIndex: number; label: string },
    file: File
  ) => {
    if (!user || !doc) return;
    setBusyImageSlotKey(slot.key);
    setImageStudioMessage(null);
    try {
      const dataUrl = await docsAiService.readCustomDocImageAsDataUrl(file);
      const updatedDoc = await docsAiService.uploadDocSectionImage({
        docId: doc.id,
        userId: user.id,
        sectionHeading: slot.sectionHeading,
        sectionIndex: slot.sectionIndex,
        caption:
          slot.sectionHeading === '__COVER__' ? '' : `Illustration — ${slot.sectionHeading}`,
        imageDataUrl: dataUrl,
        documentSnapshot: doc,
      });
      setDoc(updatedDoc);
      if (draftSettings.includeSectionImages === false) {
        handleSettingsChange({ ...draftSettings, includeSectionImages: true });
      }
      setImageStudioMessage({
        type: 'success',
        text:
          slot.sectionHeading === '__COVER__'
            ? 'Votre couverture personnelle a remplacé celle de l’IA. Elle restera enregistrée sur votre document (aperçu, PDF et Word).'
            : `Image enregistrée pour « ${slot.sectionHeading} ». Elle apparaîtra dans l’aperçu, le PDF et Word.`,
      });
    } catch (err: any) {
      setImageStudioMessage({
        type: 'error',
        text: err?.message || "Impossible d'ajouter cette image.",
      });
    } finally {
      setBusyImageSlotKey(null);
    }
  };

  const handleRegenerateAiImageForSlot = async (slot: {
    key: string;
    sectionHeading: string;
    sectionIndex: number;
    excerpt: string;
    bullets: string[];
  }) => {
    if (!user || !doc) return;
    setBusyImageSlotKey(slot.key);
    setImageStudioMessage(null);
    try {
      const updatedDoc = await docsAiService.regenerateDocSectionImage({
        docId: doc.id,
        userId: user.id,
        sectionHeading: slot.sectionHeading,
        sectionIndex: slot.sectionIndex,
        excerpt: slot.excerpt,
        bullets: slot.bullets,
        documentSnapshot: doc,
      });
      setDoc(updatedDoc);
      if (draftSettings.includeSectionImages === false) {
        handleSettingsChange({ ...draftSettings, includeSectionImages: true });
      }
      setImageStudioMessage({
        type: 'success',
        text: `Nouvelle image IA générée pour « ${slot.sectionHeading === '__COVER__' ? 'Couverture' : slot.sectionHeading} ».`,
      });
    } catch (err: any) {
      setImageStudioMessage({
        type: 'error',
        text:
          err?.message ||
          "L’IA n’a pas pu générer cette image pour le moment ; colle ou importe une image directement dans cet emplacement.",
      });
    } finally {
      setBusyImageSlotKey(null);
    }
  };

  const handleDeleteSlotImage = async (slotKey: string, imageId: string) => {
    if (!user || !doc) return;
    setBusyImageSlotKey(slotKey);
    setImageStudioMessage(null);
    try {
      const updatedDoc = await docsAiService.deleteDocSectionImage({
        docId: doc.id,
        imageId,
        userId: user.id,
        documentSnapshot: doc,
      });
      setDoc(updatedDoc);
      setImageStudioMessage({
        type: 'success',
        text: 'Image retirée de cet emplacement.',
      });
    } catch (err: any) {
      setImageStudioMessage({
        type: 'error',
        text: err?.message || 'Impossible de supprimer cette image.',
      });
    } finally {
      setBusyImageSlotKey(null);
    }
  };

  const handleTitleChange = (val: string) => {
    setDraftTitle(val);
    setIsDirty(true);
    setSaveSuccessMsg(null);
    setSaveErrorMsg(null);
  };

  const handleContentChange = (val: string) => {
    setDraftContent(val);
    setIsDirty(true);
    setSaveSuccessMsg(null);
    setSaveErrorMsg(null);
  };

  const handleSettingsChange = (next: DocCustomizationSettings) => {
    setDraftSettings(next);
    setIsDirty(true);
    setSaveSuccessMsg(null);
    setSaveErrorMsg(null);
  };

  const handleRestoreUnsaved = () => {
    if (!recoverableEdit) return;
    setDraftTitle(recoverableEdit.title);
    setDraftContent(recoverableEdit.generatedContent);
    setDraftSettings(recoverableEdit.presentationSettings);
    setIsDirty(true);
    setRecoverableEdit(null);
    setIsEditing(true);
    setSaveSuccessMsg('Brouillon non enregistré restauré. Pense à cliquer sur « Enregistrer mes modifications ».');
  };

  const handleDismissUnsaved = () => {
    if (user && doc) {
      docGenerationService.clearUnsavedDocEdit(user.id, doc.id);
    }
    setRecoverableEdit(null);
  };

  const handleSaveModifications = async () => {
    if (!user || !doc) return;
    setSaving(true);
    setSaveErrorMsg(null);
    setSaveSuccessMsg(null);

    try {
      const saved = await docGenerationService.updateGeneratedDoc({
        docId: doc.id,
        userId: user.id,
        title: draftTitle,
        generatedContent: draftContent,
        visualModelId: draftSettings.visualModelId,
        presentationSettings: draftSettings,
        documentSnapshot: doc,
      });

      setDoc(saved);
      setIsDirty(false);
      setRecoverableEdit(null);
      setSaveSuccessMsg('Ton document, son modèle visuel et sa mise en page ont bien été enregistrés dans ton espace.');
    } catch (err: any) {
      setSaveErrorMsg(
        err?.message || "Impossible d'enregistrer les modifications pour le moment."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!user || !doc) return;
    setExportingPdf(true);
    setPdfErrorMsg(null);
    setSaveErrorMsg(null);

    try {
      const result = await docPdfService.exportAndDownloadPdf({
        docId: doc.id,
        userId: user.id,
        pageFormat: pdfFormat,
        title: draftTitle,
        generatedContent: draftContent,
        visualModelId: draftSettings.visualModelId,
        presentationSettings: draftSettings,
        documentSnapshot: doc,
      });
      setDoc(result.document);
      setIsDirty(false);
      setRecoverableEdit(null);
      docGenerationService.clearUnsavedDocEdit(user.id, doc.id);
      setLastExportRecord(result.exportRecord);
      setSaveSuccessMsg(
        `Fichier PDF « ${result.exportRecord.fileName} » (${result.exportRecord.pageFormat}, ${formatFileSizeLabel(
          result.exportRecord.fileSize
        )}) téléchargé et enregistré dans ton espace membre.`
      );
    } catch (err: any) {
      setPdfErrorMsg(
        err?.message || "Une erreur s'est produite lors de l'exportation en PDF. Réessaie."
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadExtraFormat = async (format: 'docx' | 'txt') => {
    if (!user || !doc) return;
    setExportingExtraFormat(format);
    setPdfErrorMsg(null);
    setSaveErrorMsg(null);

    try {
      const result = await docsAiService.exportAndDownloadExtraFile({
        docId: doc.id,
        userId: user.id,
        format,
        pageFormat: pdfFormat,
        title: draftTitle,
        generatedContent: draftContent,
        visualModelId: draftSettings.visualModelId,
        presentationSettings: draftSettings,
        documentSnapshot: doc,
      });
      setDoc(result.document);
      setIsDirty(false);
      setRecoverableEdit(null);
      docGenerationService.clearUnsavedDocEdit(user.id, doc.id);
      setVerifiedExtraExports((prev) => [
        result.exportRecord,
        ...prev.filter((x) => x.id !== result.exportRecord.id),
      ]);
      setSaveSuccessMsg(
        `Fichier ${format.toUpperCase()} « ${result.exportRecord.fileName} » (${formatFileSizeLabel(
          result.exportRecord.fileSize
        )}) généré et téléchargé.`
      );
    } catch (err: any) {
      setPdfErrorMsg(
        err?.message || `Impossible de générer le fichier ${format.toUpperCase()}.`
      );
    } finally {
      setExportingExtraFormat(null);
    }
  };

  if (loading) {
    return (
      <section className="py-24 bg-brand-grey min-h-[70vh]">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 text-center space-y-3">
          <Loader2 size={28} className="animate-spin text-brand-green mx-auto" />
          <p className="text-sm font-semibold text-brand-navy/65">
            Chargement de ton document et de sa mise en page...
          </p>
        </div>
      </section>
    );
  }

  if (!user) {
    return (
      <>
        <PageBanner
          image="sandrino_docs"
          compact
          kicker="SANDRINO DOCS"
          title={
            <>
              ACCÈS PRIVÉ <span className="text-emerald-400">MEMBRE</span>
            </>
          }
          subtitle="Connecte-toi à ton compte SANDRINO pour consulter, personnaliser et prévisualiser tes documents."
        />
        <section className="py-16 bg-brand-grey min-h-[55vh]">
          <div className="mx-auto max-w-2xl px-4 sm:px-6">
            <div className="bg-white p-8 sm:p-10 rounded-3xl border border-brand-grey shadow-sm space-y-5">
              <div className="h-12 w-12 rounded-2xl bg-brand-navy text-white flex items-center justify-center">
                <Lock size={22} />
              </div>
              <h2 className="text-xl font-extrabold text-brand-navy uppercase">
                Authentification requise
              </h2>
              <p className="text-sm sm:text-base text-brand-navy/75 leading-relaxed">
                Tes documents privés et exports sont strictement protégés et accessibles uniquement depuis ton compte personnel.
              </p>
              <Link to="/login" state={{ from: location }}>
                <Button variant="primary" size="md">
                  Se connecter
                  <ArrowRight size={16} className="ml-2" />
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </>
    );
  }

  if (!doc) {
    return (
      <>
        <PageBanner
          image="sandrino_docs"
          compact
          kicker="SANDRINO DOCS"
          title={
            <>
              DOCUMENT <span className="text-emerald-400">INTROUVABLE</span>
            </>
          }
          subtitle="Ce document n'existe pas ou appartient à un autre compte membre SANDRINO."
        />
        <section className="py-16 bg-brand-grey min-h-[55vh]">
          <div className="mx-auto max-w-2xl px-4 sm:px-6">
            <div className="bg-white p-8 sm:p-10 rounded-3xl border border-brand-grey shadow-sm text-center space-y-5">
              <div className="h-14 w-14 rounded-2xl bg-brand-grey text-brand-navy flex items-center justify-center mx-auto">
                <FileText size={26} />
              </div>
              <h2 className="text-xl font-extrabold text-brand-navy uppercase">
                Accès non autorisé ou document supprimé
              </h2>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Link to="/dashboard?tab=docs">
                  <Button variant="primary" size="md">
                    <FolderOpen size={16} className="mr-2" />
                    Mes documents
                  </Button>
                </Link>
                <Link to="/docs/catalogue">
                  <Button variant="outline" size="md">
                    Catalogue SANDRINO DOCS
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      {/* EN-TÊTE NAVY DU STUDIO DE PERSONNALISATION & PRÉVISUALISATION */}
      <section className="relative overflow-hidden bg-brand-navy text-white py-10 sm:py-12 border-b border-white/10">
        <div className="absolute inset-0 z-0 pointer-events-none select-none">
          <img
            src={resolveMediaUrl('hero_studio')}
            alt="Studio de personnalisation SANDRINO DOCS"
            referrerPolicy="no-referrer"
            decoding="async"
            className="h-full w-full object-cover opacity-20 scale-[1.02]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#071024]/92 via-[#0B1730]/84 to-[#0B1730]/96" />
        </div>
        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Link
              to="/dashboard?tab=docs"
              className="inline-flex items-center gap-2 hover:text-emerald-400 transition-colors"
            >
              <ArrowLeft size={15} />
              Mes documents
            </Link>
            <span className="text-white/25" aria-hidden="true">/</span>
            <span>{doc.categoryName}</span>
            <span className="text-white/25" aria-hidden="true">/</span>
            <span className="text-brand-green">{doc.templateName}</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 min-w-0">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white truncate">
                {draftTitle || doc.title || doc.templateName}
              </h1>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar size={14} className="text-brand-green" />
                  Créé le {new Date(doc.createdAt).toLocaleString('fr-FR')}
                </span>
                {doc.updatedAt && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock size={14} className="text-brand-green" />
                    Modifié le {new Date(doc.updatedAt).toLocaleString('fr-FR')}
                  </span>
                )}
                <span className="text-emerald-300 font-semibold">
                  Modèle : {activePresentationModel?.name || 'Standard'}
                </span>
                {typeof doc.pageCount === 'number' && doc.pageCount > 0 && (
                  <span className="text-slate-200 font-semibold tabular-nums">
                    {doc.pageCount} page{doc.pageCount > 1 ? 's' : ''}
                    {typeof doc.creditsConsumed === 'number' &&
                      ` · ${doc.creditsConsumed} crédit${doc.creditsConsumed > 1 ? 's' : ''}`}
                  </span>
                )}
              </div>
            </div>

            {/* Boutons d'actions principaux : Télécharger en PDF, Modifier, Enregistrer, Retour */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="inline-flex items-center rounded-xl bg-white/10 border border-white/15 px-2.5 py-1.5 text-xs">
                <label htmlFor="pdf-format-top" className="text-slate-300 font-semibold mr-2">
                  Format :
                </label>
                <select
                  id="pdf-format-top"
                  value={pdfFormat}
                  onChange={(e) => setPdfFormat(e.target.value as DocPdfFormat)}
                  className="bg-transparent text-white font-extrabold focus:outline-none cursor-pointer"
                >
                  <option value="A4" className="text-brand-navy">A4 (standard)</option>
                  <option value="A5" className="text-brand-navy">A5 (compact)</option>
                  <option value="Letter" className="text-brand-navy">Letter US</option>
                </select>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={exportingPdf || Boolean(exportingExtraFormat)}
                onClick={handleDownloadPdf}
                className="rounded-xl text-xs sm:text-sm font-extrabold whitespace-nowrap"
              >
                {exportingPdf ? (
                  <>
                    <Loader2 size={16} className="animate-spin mr-2" />
                    Export PDF...
                  </>
                ) : (
                  <>
                    <Download size={16} className="mr-2" />
                    Télécharger en PDF
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={exportingPdf || Boolean(exportingExtraFormat)}
                onClick={() => handleDownloadExtraFormat('docx')}
                className="rounded-xl border-white/25 text-white hover:bg-white/10 text-xs sm:text-sm whitespace-nowrap"
              >
                {exportingExtraFormat === 'docx' ? (
                  <>
                    <Loader2 size={15} className="animate-spin mr-1.5" />
                    Word...
                  </>
                ) : (
                  <>
                    <FileDown size={15} className="mr-1.5" />
                    DOCX (Word)
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={exportingPdf || Boolean(exportingExtraFormat)}
                onClick={() => handleDownloadExtraFormat('txt')}
                className="rounded-xl border-white/25 text-white hover:bg-white/10 text-xs sm:text-sm whitespace-nowrap"
              >
                {exportingExtraFormat === 'txt' ? (
                  <>
                    <Loader2 size={15} className="animate-spin mr-1.5" />
                    TXT...
                  </>
                ) : (
                  <>
                    <FileText size={15} className="mr-1.5" />
                    TXT
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => setIsEditing(!isEditing)}
                className="rounded-xl border-white/25 text-white hover:bg-white/10 text-xs sm:text-sm"
              >
                {isEditing ? (
                  <>
                    <Eye size={16} className="mr-2" />
                    Prévisualisation seule
                  </>
                ) : (
                  <>
                    <Edit3 size={16} className="mr-2" />
                    Modifier mon document
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={saving}
                onClick={handleSaveModifications}
                className="rounded-xl border-white/25 text-white hover:bg-white/10 text-xs sm:text-sm"
              >
                {saving ? (
                  <>
                    <Loader2 size={16} className="animate-spin mr-2" />
                    Enregistrement...
                  </>
                ) : (
                  <>
                    <Save size={16} className="mr-2" />
                    Enregistrer dans mon espace
                  </>
                )}
              </Button>

              <Link to="/dashboard?tab=docs">
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  className="rounded-xl border-white/25 text-white hover:bg-white/10 text-xs sm:text-sm"
                >
                  <ArrowLeft size={16} className="mr-2" />
                  Retour à mes documents
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* CORPS PRINCIPAL : ÉDITION + PERSONNALISATION + PRÉVISUALISATION A4 */}
      <section className="py-8 sm:py-12 bg-brand-grey min-h-[70vh]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
          {/* Bannières d'état (récupération accidentelle, sauvegarde, modifications en attente) */}
          {recoverableEdit && (
            <div className="p-4 sm:p-5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <RotateCcw size={18} className="text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Modifications locales non enregistrées détectées</p>
                  <p className="text-xs text-amber-900/80 mt-0.5">
                    Une retouche récente effectuée le{' '}
                    {new Date(recoverableEdit.savedAt).toLocaleString('fr-FR')} n&apos;avait pas encore été enregistrée.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleRestoreUnsaved}
                  className="rounded-xl text-xs"
                >
                  Restaurer
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDismissUnsaved}
                  className="rounded-xl text-xs"
                >
                  Ignorer
                </Button>
              </div>
            </div>
          )}

          {isDirty && !saveSuccessMsg && (
            <div className="p-3.5 sm:p-4 rounded-2xl bg-white border border-brand-green/40 text-brand-navy text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <span className="font-semibold flex items-center gap-2">
                <Clock size={16} className="text-brand-green shrink-0" />
                Modifications en cours (sauvegardées temporairement). Clique sur « Enregistrer mes modifications » pour les valider définitivement.
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={handleSaveModifications}
                className="rounded-xl text-xs shrink-0"
              >
                <Save size={14} className="mr-1.5" />
                Enregistrer maintenant
              </Button>
            </div>
          )}

          {saveSuccessMsg && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 size={18} className="text-brand-green shrink-0" />
                <span>{saveSuccessMsg}</span>
              </div>
              {lastExportRecord && (
                <button
                  type="button"
                  onClick={() => docPdfService.redownloadPdf(lastExportRecord, user.id)}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-brand-green hover:underline shrink-0"
                >
                  <FileDown size={14} />
                  Télécharger à nouveau ({lastExportRecord.fileName})
                </button>
              )}
            </div>
          )}

          {(saveErrorMsg || pdfErrorMsg) && (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs sm:text-sm font-semibold flex items-center gap-2.5">
              <AlertCircle size={18} className="text-red-600 shrink-0" />
              <span>{pdfErrorMsg || saveErrorMsg}</span>
            </div>
          )}

          {/* Note de relecture */}
          <div className="p-4 rounded-2xl bg-white border border-brand-grey text-brand-navy/85 text-xs sm:text-sm flex items-start gap-3">
            <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-brand-navy">Relecture avant diffusion</p>
              <p className="text-xs text-brand-navy/70 mt-0.5 leading-relaxed">
                {doc.disclaimerNote ||
                  'Vérifie attentivement tes informations, coordonnées, dates et éventuels passages marqués [À compléter / vérifier : ...] avant toute utilisation officielle.'}
              </p>
            </div>
          </div>

          {/* Choix complet des couleurs des pages et de la présentation avant téléchargement */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-brand-grey shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette size={17} className="text-brand-green shrink-0" />
                <div>
                  <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-brand-navy">
                    Couleurs des pages &amp; présentation avant téléchargement
                  </h2>
                  <p className="text-[11px] text-brand-navy/60">
                    Choisissez la couleur des pages, la couleur d&apos;accentuation, la couleur du texte et les options d&apos;affichage avant d&apos;exporter en PDF ou Word.
                  </p>
                </div>
              </div>
            </div>

            {/* 1. Couleur des pages */}
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-brand-navy/70">
                  1. Couleur des pages du document
                </span>
                <label className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-brand-grey/60 border border-brand-grey text-xs font-bold text-brand-navy cursor-pointer hover:bg-brand-grey">
                  <span>Couleur page libre :</span>
                  <input
                    type="color"
                    aria-label="Choisir la couleur des pages du document"
                    value={draftSettings.pageBackgroundColor || '#FFFFFF'}
                    onChange={(e) =>
                      handleSettingsChange({ ...draftSettings, pageBackgroundColor: e.target.value })
                    }
                    className="h-5 w-7 rounded border-0 bg-transparent cursor-pointer p-0"
                  />
                  <span className="font-mono text-[11px] uppercase">
                    {draftSettings.pageBackgroundColor || '#FFFFFF'}
                  </span>
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                {DOC_PAGE_BACKGROUND_PALETTE.map((swatch) => {
                  const selected =
                    (draftSettings.pageBackgroundColor || '#FFFFFF').toLowerCase() ===
                    swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() =>
                        handleSettingsChange({ ...draftSettings, pageBackgroundColor: swatch.hex })
                      }
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                        selected
                          ? 'bg-brand-navy text-white border-brand-navy shadow-sm'
                          : 'bg-brand-grey/50 text-brand-navy border-brand-grey hover:bg-white'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-slate-300 shrink-0"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      <span>{swatch.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Couleur d'accentuation */}
            <div className="space-y-2 pt-2 border-t border-brand-grey/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-brand-navy/70">
                  2. Couleur d&apos;accentuation (titres &amp; bordures)
                </span>
                <label className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-brand-grey/60 border border-brand-grey text-xs font-bold text-brand-navy cursor-pointer hover:bg-brand-grey">
                  <span>Couleur libre :</span>
                  <input
                    type="color"
                    aria-label="Choisir une couleur d'accentuation personnalisée"
                    value={draftSettings.accentColor || '#0D1B2A'}
                    onChange={(e) =>
                      handleSettingsChange({ ...draftSettings, accentColor: e.target.value })
                    }
                    className="h-5 w-7 rounded border-0 bg-transparent cursor-pointer p-0"
                  />
                  <span className="font-mono text-[11px] uppercase">
                    {draftSettings.accentColor}
                  </span>
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                {DOC_ACCENT_PALETTE.map((swatch) => {
                  const selected =
                    draftSettings.accentColor.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() =>
                        handleSettingsChange({ ...draftSettings, accentColor: swatch.hex })
                      }
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                        selected
                          ? 'bg-brand-navy text-white border-brand-navy shadow-sm'
                          : 'bg-brand-grey/50 text-brand-navy border-brand-grey hover:bg-white'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-white/60 shrink-0"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      <span>{swatch.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Couleur du texte & options rapides */}
            <div className="space-y-3 pt-2 border-t border-brand-grey/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-brand-navy/70">
                  3. Couleur du texte &amp; style rapide
                </span>
                <label className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-brand-grey/60 border border-brand-grey text-xs font-bold text-brand-navy cursor-pointer hover:bg-brand-grey">
                  <span>Texte libre :</span>
                  <input
                    type="color"
                    aria-label="Choisir la couleur du texte du document"
                    value={draftSettings.textColor || '#1E293B'}
                    onChange={(e) =>
                      handleSettingsChange({ ...draftSettings, textColor: e.target.value })
                    }
                    className="h-5 w-7 rounded border-0 bg-transparent cursor-pointer p-0"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                {DOC_TEXT_COLOR_PALETTE.map((swatch) => {
                  const selected =
                    (draftSettings.textColor || '#1E293B').toLowerCase() ===
                    swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() =>
                        handleSettingsChange({ ...draftSettings, textColor: swatch.hex })
                      }
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                        selected
                          ? 'bg-brand-navy text-white border-brand-navy shadow-sm'
                          : 'bg-brand-grey/50 text-brand-navy border-brand-grey hover:bg-white'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-slate-300 shrink-0"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      <span>{swatch.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
                <select
                  aria-label="Police de caractères"
                  value={draftSettings.fontFamily}
                  onChange={(e) =>
                    handleSettingsChange({
                      ...draftSettings,
                      fontFamily: e.target.value as DocFontChoice,
                    })
                  }
                  className="px-3 py-2 rounded-xl bg-brand-grey font-semibold text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                >
                  <option value="sans">Police : Moderne (Sans)</option>
                  <option value="serif">Police : Classique (Serif)</option>
                  <option value="editorial">Police : Éditoriale</option>
                  <option value="clean">Police : Épurée</option>
                </select>

                <select
                  aria-label="Style des titres"
                  value={draftSettings.headingStyle}
                  onChange={(e) =>
                    handleSettingsChange({
                      ...draftSettings,
                      headingStyle: e.target.value as DocHeadingStyle,
                    })
                  }
                  className="px-3 py-2 rounded-xl bg-brand-grey font-semibold text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                >
                  <option value="standard">Titres : Sobre</option>
                  <option value="bordered">Titres : Soulignés</option>
                  <option value="uppercase-accent">Titres : Bandeau coloré</option>
                </select>

                <select
                  aria-label="Taille du texte"
                  value={draftSettings.fontSize}
                  onChange={(e) =>
                    handleSettingsChange({
                      ...draftSettings,
                      fontSize: e.target.value as DocFontSizeChoice,
                    })
                  }
                  className="px-3 py-2 rounded-xl bg-brand-grey font-semibold text-brand-navy border border-brand-grey focus:bg-white focus:border-brand-green focus:outline-none"
                >
                  <option value="compact">Taille : Compacte</option>
                  <option value="standard">Taille : Standard</option>
                  <option value="comfortable">Taille : Confort</option>
                </select>
              </div>
            </div>

            {/* 4. Couverture professionnelle (Titre, Sous-titre, Auteur sur l'image) & Images du document */}
            <div className="space-y-4 pt-3 border-t border-brand-grey/70">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ImagePlus size={17} className="text-brand-green shrink-0" />
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-brand-navy">
                      4. Couverture &amp; Emplacements d&apos;images (avant téléchargement)
                    </h3>
                    <p className="text-[11px] text-brand-navy/65">
                      Personnalisez le titre, le sous-titre et le nom de l&apos;auteur affichés directement sur l&apos;image de couverture, puis générez par l&apos;IA ou collez/importez vos propres images pour chaque emplacement.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-brand-navy/65 mb-1">
                    Titre sur la couverture
                  </label>
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => handleTitleChange(e.target.value)}
                    placeholder="Titre principal du document"
                    className="w-full px-3 py-2 rounded-xl bg-brand-grey/60 border border-brand-grey text-xs font-semibold text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-brand-navy/65 mb-1">
                    Sous-titre sur la couverture
                  </label>
                  <input
                    type="text"
                    value={draftSettings.coverSubtitle ?? ''}
                    onChange={(e) =>
                      handleSettingsChange({ ...draftSettings, coverSubtitle: e.target.value })
                    }
                    placeholder={`${doc.categoryName} · ${doc.templateName}`}
                    className="w-full px-3 py-2 rounded-xl bg-brand-grey/60 border border-brand-grey text-xs font-semibold text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-brand-navy/65 mb-1">
                    Nom de l&apos;auteur (sur l&apos;image)
                  </label>
                  <input
                    type="text"
                    value={draftSettings.coverAuthor ?? ''}
                    onChange={(e) =>
                      handleSettingsChange({ ...draftSettings, coverAuthor: e.target.value })
                    }
                    placeholder="Ex : Votre nom ou organisation"
                    className="w-full px-3 py-2 rounded-xl bg-brand-grey/60 border border-brand-grey text-xs font-semibold text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
                  />
                </div>
              </div>

              {imageStudioMessage && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
                    imageStudioMessage.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {imageStudioMessage.type === 'success' ? (
                    <CheckCircle2 size={15} className="text-brand-green shrink-0" />
                  ) : (
                    <AlertCircle size={15} className="text-red-600 shrink-0" />
                  )}
                  <span>{imageStudioMessage.text}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {imageSlots.map((slot) => {
                  const matchedImg =
                    slot.sectionHeading === '__COVER__'
                      ? selectCoverSectionImage(doc.sectionImages)
                      : (doc.sectionImages || []).find(
                          (img) =>
                            !isCoverSectionImage(img) &&
                            (img.sectionHeading.toLowerCase() ===
                              slot.sectionHeading.toLowerCase() ||
                              (slot.sectionIndex >= 0 && img.sectionIndex === slot.sectionIndex))
                        );
                  const isBusy = busyImageSlotKey === slot.key;

                  return (
                    <div
                      key={slot.key}
                      tabIndex={0}
                      onPaste={(e) => {
                        const items = Array.from(e.clipboardData?.items || []);
                        const imgItem = items.find((it) => it.type.startsWith('image/'));
                        if (imgItem) {
                          const file = imgItem.getAsFile();
                          if (file) {
                            e.preventDefault();
                            handleUploadImageFileForSlot(slot, file);
                          }
                        }
                      }}
                      className="p-3.5 rounded-2xl bg-brand-grey/45 border border-brand-grey focus:border-brand-green focus:bg-white focus:outline-none transition-colors space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-brand-navy truncate">
                            {slot.label}
                          </p>
                          <p className="text-[11px] text-brand-navy/60">
                            {matchedImg
                              ? matchedImg.source === 'custom-upload'
                                ? 'Image importée / collée par vous'
                                : 'Image générée par l’IA'
                              : 'Emplacement libre — cliquez ici et collez (Ctrl+V) ou importez une image'}
                          </p>
                        </div>
                        {matchedImg && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteSlotImage(slot.key, matchedImg.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 text-[11px] font-bold shrink-0"
                            title="Retirer cette image"
                          >
                            <Trash2 size={12} />
                            Retirer
                          </button>
                        )}
                      </div>

                      {matchedImg ? (
                        <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-white h-32">
                          <img
                            key={matchedImg.id}
                            src={
                              matchedImg.dataUrl ||
                              `/api/doc-images/${encodeURIComponent(
                                matchedImg.id
                              )}?userId=${encodeURIComponent(user.id)}&t=${encodeURIComponent(
                                matchedImg.createdAt || ''
                              )}`
                            }
                            alt={slot.label}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="h-20 rounded-xl border-2 border-dashed border-brand-navy/20 bg-white/70 flex flex-col items-center justify-center text-center px-3">
                          <span className="text-[11px] font-bold text-brand-navy/65">
                            Emplacement prêt pour votre image (PNG, JPG, WEBP)
                          </span>
                          <span className="text-[10px] text-brand-navy/45">
                            Astuce : copiez une image puis Ctrl+V directement dans ce cadre
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-navy text-white hover:bg-brand-navy/90 text-[11px] font-bold cursor-pointer transition-colors">
                          {isBusy ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <Upload size={13} />
                          )}
                          <span>{matchedImg ? 'Remplacer par mon image' : 'Importer / Coller image'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={isBusy}
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) handleUploadImageFileForSlot(slot, file);
                            }}
                          />
                        </label>

                        {!(
                          slot.sectionHeading === '__COVER__' &&
                          matchedImg?.source === 'custom-upload'
                        ) && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRegenerateAiImageForSlot(slot)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 hover:bg-emerald-100 text-[11px] font-bold transition-colors disabled:opacity-60"
                          >
                            {isBusy ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Sparkles size={13} className="text-brand-green" />
                            )}
                            <span>{matchedImg ? 'Régénérer par IA' : 'Créer par IA'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {isEditing ? (
            <div className="space-y-6">
              {/* Navigation mobile / tablette entre Édition, Style et Prévisualisation */}
              <div className="xl:hidden bg-white p-1.5 rounded-2xl border border-brand-grey grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditSubTab('content')}
                  className={`py-2.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                    editSubTab === 'content'
                      ? 'bg-brand-navy text-white'
                      : 'text-brand-navy/70'
                  }`}
                >
                  <Edit3 size={14} />
                  Texte
                </button>
                <button
                  type="button"
                  onClick={() => setEditSubTab('style')}
                  className={`py-2.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                    editSubTab === 'style'
                      ? 'bg-brand-navy text-white'
                      : 'text-brand-navy/70'
                  }`}
                >
                  <Palette size={14} />
                  Modèle & Style
                </button>
                <button
                  type="button"
                  onClick={() => setEditSubTab('preview')}
                  className={`py-2.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                    editSubTab === 'preview'
                      ? 'bg-brand-navy text-white'
                      : 'text-brand-navy/70'
                  }`}
                >
                  <Eye size={14} />
                  Aperçu A4
                </button>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
                {/* Colonne gauche : Éditeur & Personnalisation */}
                <div
                  className={`xl:col-span-5 space-y-5 ${
                    editSubTab === 'preview' ? 'hidden xl:block' : 'block'
                  }`}
                >
                  {/* Sélecteur Desktop entre Texte et Personnalisation */}
                  <div className="hidden xl:grid grid-cols-2 gap-2 bg-white p-1.5 rounded-2xl border border-brand-grey shadow-sm">
                    <button
                      type="button"
                      onClick={() => setEditSubTab('content')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                        editSubTab !== 'style'
                          ? 'bg-brand-navy text-white'
                          : 'text-brand-navy/70 hover:bg-brand-grey'
                      }`}
                    >
                      <Edit3 size={14} />
                      Modifier le contenu
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditSubTab('style')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                        editSubTab === 'style'
                          ? 'bg-brand-navy text-white'
                          : 'text-brand-navy/70 hover:bg-brand-grey'
                      }`}
                    >
                      <Palette size={14} />
                      Modèle & Personnalisation
                    </button>
                  </div>

                  {editSubTab === 'style' ? (
                    <DocumentCustomizerPanel
                      templateId={doc.templateId}
                      categoryId={doc.categoryId}
                      content={draftContent}
                      hasSectionImages={Boolean(doc.sectionImages?.length)}
                      availableModels={presentationModels}
                      settings={draftSettings}
                      onChangeSettings={handleSettingsChange}
                    />
                  ) : (
                    <DocumentEditorPanel
                      title={draftTitle}
                      content={draftContent}
                      onChangeTitle={handleTitleChange}
                      onChangeContent={handleContentChange}
                      userId={user.id}
                      userEmail={user.email || undefined}
                      docId={doc.id}
                      docTitle={draftTitle || doc.title}
                    />
                  )}
                </div>

                {/* Colonne droite : Prévisualisation A4 en direct */}
                <div
                  className={`xl:col-span-7 ${
                    editSubTab !== 'preview' ? 'hidden xl:block' : 'block'
                  }`}
                >
                  <A4DocumentPreview
                    title={draftTitle}
                    content={draftContent}
                    templateId={doc.templateId}
                    templateName={doc.templateName}
                    categoryId={doc.categoryId}
                    categoryName={doc.categoryName}
                    presentationModel={activePresentationModel}
                    settings={draftSettings}
                    sectionImages={doc.sectionImages}
                    userId={user.id}
                    createdAt={doc.createdAt}
                  />
                </div>
              </div>
            </div>
          ) : (
            /* Mode Prévisualisation seule centrée */
            <div className="max-w-4xl mx-auto">
              <A4DocumentPreview
                title={draftTitle}
                content={draftContent}
                templateId={doc.templateId}
                templateName={doc.templateName}
                categoryId={doc.categoryId}
                categoryName={doc.categoryName}
                presentationModel={activePresentationModel}
                settings={draftSettings}
                sectionImages={doc.sectionImages}
                userId={user.id}
                createdAt={doc.createdAt}
              />
            </div>
          )}

          {/* Barre d'actions inférieure : export PDF réel & gestion espace membre */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl border border-brand-grey shadow-sm space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <Link to="/dashboard?tab=docs">
                  <Button variant="outline" size="md" className="rounded-xl text-xs sm:text-sm">
                    <FolderOpen size={16} className="mr-2" />
                    Retour à mes documents
                  </Button>
                </Link>
                <Link
                  to={`/docs/creer/${doc.templateId}?draft=${encodeURIComponent(doc.draftId)}`}
                >
                  <Button variant="outline" size="md" className="rounded-xl text-xs sm:text-sm">
                    <ArrowLeft size={16} className="mr-2" />
                    Formulaire source
                  </Button>
                </Link>
                <Link to="/docs/catalogue">
                  <Button variant="outline" size="md" className="rounded-xl text-xs sm:text-sm">
                    <Plus size={16} className="mr-2" />
                    Créer un autre document
                  </Button>
                </Link>
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
                <div className="inline-flex items-center justify-between sm:justify-start rounded-xl bg-brand-grey px-3 py-2 text-xs">
                  <label htmlFor="pdf-format-bottom" className="font-bold text-brand-navy/70 mr-2">
                    Format PDF :
                  </label>
                  <select
                    id="pdf-format-bottom"
                    value={pdfFormat}
                    onChange={(e) => setPdfFormat(e.target.value as DocPdfFormat)}
                    className="bg-transparent font-extrabold text-brand-navy focus:outline-none cursor-pointer"
                  >
                    <option value="A4">A4 (recommandé)</option>
                    <option value="A5">A5 (compact)</option>
                    <option value="Letter">Letter US</option>
                  </select>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={() => setIsEditing(!isEditing)}
                  className="rounded-xl text-xs sm:text-sm"
                >
                  {isEditing ? (
                    <>
                      <Eye size={16} className="mr-2" />
                      Prévisualiser en grand
                    </>
                  ) : (
                    <>
                      <Edit3 size={16} className="mr-2" />
                      Modifier mon document
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={saving}
                  onClick={handleSaveModifications}
                  className="rounded-xl text-xs sm:text-sm"
                >
                  <Save size={16} className="mr-2" />
                  {saving ? 'Enregistrement...' : 'Enregistrer dans mon espace'}
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={exportingPdf || Boolean(exportingExtraFormat)}
                  onClick={handleDownloadPdf}
                  className="rounded-xl text-xs sm:text-sm font-extrabold whitespace-nowrap"
                >
                  {exportingPdf ? (
                    <>
                      <Loader2 size={16} className="animate-spin mr-2" />
                      Génération PDF...
                    </>
                  ) : (
                    <>
                      <Download size={16} className="mr-2" />
                      Télécharger en PDF
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={exportingPdf || Boolean(exportingExtraFormat)}
                  onClick={() => handleDownloadExtraFormat('docx')}
                  className="rounded-xl text-xs sm:text-sm whitespace-nowrap"
                >
                  {exportingExtraFormat === 'docx' ? (
                    <>
                      <Loader2 size={15} className="animate-spin mr-1.5" />
                      Génération DOCX...
                    </>
                  ) : (
                    <>
                      <FileDown size={15} className="mr-1.5" />
                      Exporter Word (.docx)
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={exportingPdf || Boolean(exportingExtraFormat)}
                  onClick={() => handleDownloadExtraFormat('txt')}
                  className="rounded-xl text-xs sm:text-sm whitespace-nowrap"
                >
                  {exportingExtraFormat === 'txt' ? (
                    <>
                      <Loader2 size={15} className="animate-spin mr-1.5" />
                      Génération TXT...
                    </>
                  ) : (
                    <>
                      <FileText size={15} className="mr-1.5" />
                      Exporter Texte (.txt)
                    </>
                  )}
                </Button>
              </div>
            </div>

            {verifiedExtraExports.length > 0 && (
              <div className="pt-3 border-t border-brand-grey flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-brand-navy/65">
                  Derniers fichiers DOCX/TXT prêts :
                </span>
                {verifiedExtraExports.slice(0, 4).map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => docsAiService.redownloadExtraFile(rec, user.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-brand-grey/60 hover:bg-brand-navy hover:text-white text-brand-navy font-bold transition-colors"
                  >
                    <Download size={12} />
                    <span>{rec.fileName}</span>
                    <span className="text-[10px] opacity-70 tabular-nums">
                      ({formatFileSizeLabel(rec.fileSize)})
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
};
