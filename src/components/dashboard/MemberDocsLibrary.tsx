import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpDown,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  Eye,
  FileDown,
  FileText,
  Filter,
  History,
  LayoutGrid,
  List,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  DocActivityAction,
  DocActivityEvent,
  DocDraft,
  DocFileExportRecord,
  DocLibraryStatus,
  ExportedPdfRecord,
  GeneratedDocument,
  MemberCreditSummary,
} from '../../types/sandrino';
import { docGenerationService } from '../../lib/docGenerationService';
import { docDraftsService } from '../../lib/docDraftsService';
import { docPdfService, formatFileSizeLabel } from '../../lib/docPdfService';
import { docsAiService } from '../../lib/docsAiService';
import { Button } from '../ui/Button';

interface MemberDocsLibraryProps {
  userId: string;
  creditSummary: MemberCreditSummary | null;
  generatedDocs: GeneratedDocument[];
  docDrafts: DocDraft[];
  pdfExports: ExportedPdfRecord[];
  extraExports?: DocFileExportRecord[];
  activities: DocActivityEvent[];
  onRefreshAll: () => Promise<void> | void;
}

export interface LibraryDocumentItem {
  id: string;
  kind: 'generated_doc' | 'draft';
  title: string;
  templateId: string;
  templateName: string;
  categoryId: string;
  categoryName: string;
  status: DocLibraryStatus;
  createdAt: string;
  updatedAt: string;
  hasPdf: boolean;
  linkedPdfs: ExportedPdfRecord[];
  latestPdf: ExportedPdfRecord | null;
  linkedExtraExports: DocFileExportRecord[];
  accentColor: string;
  previewLines: string[];
  rawGeneratedDoc?: GeneratedDocument;
  rawDraft?: DocDraft;
}

type SortOption = 'newest' | 'oldest' | 'recently_updated' | 'alpha_asc';
type DateRangeFilter = 'all' | 'today' | '7d' | '30d' | 'this_month';

const PAGE_SIZE = 8;
const HISTORY_PAGE_SIZE = 12;

function extractPreviewLines(doc: GeneratedDocument): string[] {
  const raw = (doc.generatedContent || '')
    .split('\n')
    .map((line) => line.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim())
    .filter((line) => line.length > 2 && line !== '---');
  return raw.slice(0, 5);
}

function extractDraftPreviewLines(draft: DocDraft): string[] {
  const entries = Object.entries(draft.data || {})
    .filter(([, v]) => typeof v === 'string' && v.trim().length > 0)
    .slice(0, 4)
    .map(([, v]) => String(v).trim());
  return entries.length > 0
    ? entries
    : ['Formulaire préparé et sauvegardé dans votre espace membre.'];
}

function computeStatusLabel(status: DocLibraryStatus): string {
  switch (status) {
    case 'brouillon':
      return 'Brouillon';
    case 'genere':
      return 'Généré';
    case 'modifie':
      return 'Modifié';
    case 'exporte_pdf':
      return 'Exporté en PDF';
  }
}

function computeStatusClasses(status: DocLibraryStatus): string {
  switch (status) {
    case 'brouillon':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'genere':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'modifie':
      return 'bg-slate-100 text-brand-navy border-slate-300';
    case 'exporte_pdf':
      return 'bg-brand-navy text-white border-brand-navy';
  }
}

function getActivityLabel(action: DocActivityAction): {
  label: string;
  toneClass: string;
} {
  switch (action) {
    case 'create_draft':
      return { label: 'Création', toneClass: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'generate_success':
      return { label: 'Génération IA', toneClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    case 'ai_assistant':
      return { label: 'Assistant IA', toneClass: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
    case 'edit':
      return { label: 'Modification', toneClass: 'bg-slate-100 text-brand-navy border-slate-300' };
    case 'rename':
      return { label: 'Renommage', toneClass: 'bg-slate-100 text-brand-navy border-slate-300' };
    case 'export_pdf':
      return { label: 'Export PDF', toneClass: 'bg-brand-navy text-white border-brand-navy' };
    case 'download_pdf':
      return { label: 'Téléchargement PDF', toneClass: 'bg-emerald-50 text-brand-green border-emerald-200' };
    case 'export_docx':
      return { label: 'Export Word', toneClass: 'bg-brand-navy text-white border-brand-navy' };
    case 'download_docx':
      return { label: 'Téléchargement Word', toneClass: 'bg-emerald-50 text-brand-green border-emerald-200' };
    case 'export_txt':
      return { label: 'Export TXT', toneClass: 'bg-slate-700 text-white border-slate-700' };
    case 'download_txt':
      return { label: 'Téléchargement TXT', toneClass: 'bg-emerald-50 text-brand-green border-emerald-200' };
    case 'delete':
      return { label: 'Suppression', toneClass: 'bg-red-50 text-red-700 border-red-200' };
  }
}

const DocumentMiniThumbnail = ({ item }: { item: LibraryDocumentItem }) => {
  return (
    <div
      aria-hidden="true"
      className="w-20 sm:w-24 aspect-[3/4] shrink-0 rounded-xl bg-white border border-slate-200 overflow-hidden flex flex-col shadow-xs select-none"
    >
      <div
        className="h-2.5 w-full shrink-0"
        style={{ backgroundColor: item.accentColor || '#0B1730' }}
      />
      <div className="p-2 flex-grow flex flex-col justify-between overflow-hidden">
        <div className="space-y-1">
          <div className="text-[7px] font-extrabold text-brand-navy leading-tight line-clamp-2">
            {item.title}
          </div>
          <div className="h-px bg-slate-200 my-0.5" />
          <div className="space-y-0.5">
            {item.previewLines.slice(0, 4).map((line, i) => (
              <p
                key={i}
                className="text-[5.5px] leading-[1.3] text-slate-500 truncate"
              >
                {line}
              </p>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[5.5px] font-bold text-slate-400">
          <span>{item.kind === 'draft' ? 'BROUILLON' : 'DOCS'}</span>
          {item.hasPdf && <span className="text-brand-green">PDF</span>}
        </div>
      </div>
    </div>
  );
};

export const MemberDocsLibrary = ({
  userId,
  creditSummary,
  generatedDocs,
  docDrafts,
  pdfExports,
  extraExports = [],
  activities,
  onRefreshAll,
}: MemberDocsLibraryProps) => {
  const navigate = useNavigate();

  const [subView, setSubView] = useState<'library' | 'history'>('library');
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');

  // Recherche, filtres et tri
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | DocLibraryStatus>('all');
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [currentPage, setCurrentPage] = useState(1);

  // Historique filtres & pagination
  const [historyActionFilter, setHistoryActionFilter] = useState<'all' | DocActivityAction>('all');
  const [historyPage, setHistoryPage] = useState(1);

  // Actions utilisateur
  const [renamingItem, setRenamingItem] = useState<LibraryDocumentItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [savingRename, setSavingRename] = useState(false);

  const [deleteCandidate, setDeleteCandidate] = useState<LibraryDocumentItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [consultDraftModal, setConsultDraftModal] = useState<DocDraft | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Construire la bibliothèque unifiée du membre
  const libraryItems: LibraryDocumentItem[] = useMemo(() => {
    const generatedDraftIds = new Set(
      generatedDocs.map((d) => d.draftId).filter(Boolean)
    );

    const pdfsByDocId = new Map<string, ExportedPdfRecord[]>();
    pdfExports.forEach((rec) => {
      const list = pdfsByDocId.get(rec.generatedDocId) || [];
      list.push(rec);
      pdfsByDocId.set(rec.generatedDocId, list);
    });

    const extraByDocId = new Map<string, DocFileExportRecord[]>();
    extraExports.forEach((rec) => {
      const list = extraByDocId.get(rec.generatedDocId) || [];
      list.push(rec);
      extraByDocId.set(rec.generatedDocId, list);
    });

    const genItems: LibraryDocumentItem[] = generatedDocs.map((doc) => {
      const linked = (pdfsByDocId.get(doc.id) || []).sort((a, b) =>
        b.exportedAt.localeCompare(a.exportedAt)
      );
      const linkedExtra = (extraByDocId.get(doc.id) || []).sort((a, b) =>
        b.exportedAt.localeCompare(a.exportedAt)
      );
      const latestPdf = linked[0] || null;
      const createdMs = Date.parse(doc.createdAt);
      const updatedMs = doc.updatedAt ? Date.parse(doc.updatedAt) : createdMs;
      const wasModified =
        !Number.isNaN(updatedMs) && !Number.isNaN(createdMs) && updatedMs - createdMs > 1500;
      const latestPdfMs = latestPdf ? Date.parse(latestPdf.exportedAt) : 0;

      let status: DocLibraryStatus = 'genere';
      if (latestPdf) {
        status = wasModified && updatedMs > latestPdfMs + 1500 ? 'modifie' : 'exporte_pdf';
      } else if (wasModified) {
        status = 'modifie';
      }

      return {
        id: doc.id,
        kind: 'generated_doc',
        title: doc.title || doc.templateName,
        templateId: doc.templateId,
        templateName: doc.templateName,
        categoryId: doc.categoryId,
        categoryName: doc.categoryName || 'SANDRINO DOCS',
        status,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt || doc.createdAt,
        hasPdf: linked.length > 0,
        linkedPdfs: linked,
        latestPdf,
        linkedExtraExports: linkedExtra,
        accentColor: doc.presentationSettings?.accentColor || '#0B1730',
        previewLines: extractPreviewLines(doc),
        rawGeneratedDoc: doc,
      };
    });

    const draftItems: LibraryDocumentItem[] = docDrafts
      .filter((d) => !generatedDraftIds.has(d.id))
      .map((draft) => ({
        id: draft.id,
        kind: 'draft',
        title: draft.customTitle || draft.templateName,
        templateId: draft.templateId,
        templateName: draft.templateName,
        categoryId: draft.categoryId,
        categoryName: draft.categoryName || 'SANDRINO DOCS',
        status: 'brouillon',
        createdAt: draft.createdAt,
        updatedAt: draft.updatedAt || draft.createdAt,
        hasPdf: false,
        linkedPdfs: [],
        latestPdf: null,
        linkedExtraExports: [],
        accentColor: '#D97706',
        previewLines: extractDraftPreviewLines(draft),
        rawDraft: draft,
      }));

    return [...genItems, ...draftItems];
  }, [generatedDocs, docDrafts, pdfExports, extraExports]);

  // Options de filtres dynamiques issues des vrais documents du membre
  const availableCategories = useMemo(
    () => Array.from(new Set(libraryItems.map((i) => i.categoryName))).sort(),
    [libraryItems]
  );

  const availableTypes = useMemo(
    () => Array.from(new Set(libraryItems.map((i) => i.templateName))).sort(),
    [libraryItems]
  );

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const filtered = libraryItems.filter((item) => {
      if (q) {
        const matchesQuery =
          item.title.toLowerCase().includes(q) ||
          item.templateName.toLowerCase().includes(q) ||
          item.categoryName.toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }

      if (categoryFilter !== 'all' && item.categoryName !== categoryFilter) {
        return false;
      }

      if (typeFilter !== 'all' && item.templateName !== typeFilter) {
        return false;
      }

      if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }

      if (dateFilter !== 'all') {
        const createdMs = Date.parse(item.createdAt);
        if (Number.isNaN(createdMs)) return false;
        if (dateFilter === 'today' && createdMs < startOfToday) return false;
        if (dateFilter === '7d' && now.getTime() - createdMs > 7 * 86400_000) return false;
        if (dateFilter === '30d' && now.getTime() - createdMs > 30 * 86400_000) return false;
        if (dateFilter === 'this_month' && createdMs < startOfMonth) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      switch (sortBy) {
        case 'oldest':
          return a.createdAt.localeCompare(b.createdAt);
        case 'recently_updated':
          return b.updatedAt.localeCompare(a.updatedAt);
        case 'alpha_asc':
          return a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' });
        case 'newest':
        default:
          return b.createdAt.localeCompare(a.createdAt);
      }
    });
  }, [libraryItems, searchQuery, categoryFilter, typeFilter, statusFilter, dateFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredAndSorted.slice(start, start + PAGE_SIZE);
  }, [filteredAndSorted, safePage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, categoryFilter, typeFilter, statusFilter, dateFilter, sortBy]);

  const filteredActivities = useMemo(() => {
    if (historyActionFilter === 'all') return activities;
    return activities.filter((a) => a.action === historyActionFilter);
  }, [activities, historyActionFilter]);

  const historyTotalPages = Math.max(
    1,
    Math.ceil(filteredActivities.length / HISTORY_PAGE_SIZE)
  );
  const safeHistoryPage = Math.min(historyPage, historyTotalPages);
  const paginatedActivities = useMemo(() => {
    const start = (safeHistoryPage - 1) * HISTORY_PAGE_SIZE;
    return filteredActivities.slice(start, start + HISTORY_PAGE_SIZE);
  }, [filteredActivities, safeHistoryPage]);

  useEffect(() => {
    setHistoryPage(1);
  }, [historyActionFilter]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    categoryFilter !== 'all' ||
    typeFilter !== 'all' ||
    statusFilter !== 'all' ||
    dateFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('all');
    setTypeFilter('all');
    setStatusFilter('all');
    setDateFilter('all');
    setSortBy('newest');
  };

  // Handlers des 5 actions obligatoires
  const handleConsult = (item: LibraryDocumentItem) => {
    if (item.kind === 'generated_doc') {
      navigate(`/docs/document/${encodeURIComponent(item.id)}`);
    } else if (item.rawDraft) {
      setConsultDraftModal(item.rawDraft);
    }
  };

  const handleModify = (item: LibraryDocumentItem) => {
    if (item.kind === 'generated_doc') {
      navigate(`/docs/document/${encodeURIComponent(item.id)}?mode=edit`);
    } else {
      navigate(`/docs/creer/${encodeURIComponent(item.templateId)}?draft=${encodeURIComponent(item.id)}`);
    }
  };

  const handleDownloadPdf = async (item: LibraryDocumentItem) => {
    if (item.kind !== 'generated_doc') return;
    setDownloadingId(item.id);
    setActionMessage(null);
    try {
      if (item.latestPdf) {
        await docPdfService.redownloadPdf(item.latestPdf, userId);
        setActionMessage({
          type: 'success',
          text: `Fichier PDF « ${item.latestPdf.fileName} » téléchargé.`,
        });
      } else {
        const res = await docPdfService.exportAndDownloadPdf({
          docId: item.id,
          userId,
          pageFormat: 'A4',
        });
        setActionMessage({
          type: 'success',
          text: `Document exporté et téléchargé en PDF (« ${res.exportRecord.fileName} »).`,
        });
      }
      await onRefreshAll();
    } catch (err: any) {
      setActionMessage({
        type: 'error',
        text: err?.message || 'Téléchargement PDF impossible pour ce document.',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const startRename = (item: LibraryDocumentItem) => {
    setRenamingItem(item);
    setRenameValue(item.title);
    setActionMessage(null);
  };

  const submitRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingItem) return;
    const clean = renameValue.trim();
    if (!clean) {
      setActionMessage({ type: 'error', text: 'Veuillez saisir un nom valide.' });
      return;
    }
    setSavingRename(true);
    try {
      if (renamingItem.kind === 'generated_doc') {
        await docGenerationService.renameGeneratedDoc({
          docId: renamingItem.id,
          userId,
          newTitle: clean,
        });
      } else if (renamingItem.rawDraft) {
        await docDraftsService.renameDraft(renamingItem.rawDraft, clean);
      }
      setRenamingItem(null);
      setActionMessage({
        type: 'success',
        text: `Document renommé en « ${clean} ».`,
      });
      await onRefreshAll();
    } catch (err: any) {
      setActionMessage({
        type: 'error',
        text: err?.message || 'Impossible de renommer ce document.',
      });
    } finally {
      setSavingRename(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteCandidate) return;
    setDeleting(true);
    setActionMessage(null);
    try {
      if (deleteCandidate.kind === 'generated_doc') {
        await docGenerationService.deleteGeneratedDoc(deleteCandidate.id, userId);
      } else {
        await docDraftsService.deleteUserDraft(deleteCandidate.id, userId);
      }
      const deletedTitle = deleteCandidate.title;
      const pdfCount = deleteCandidate.linkedPdfs.length;
      setDeleteCandidate(null);
      setActionMessage({
        type: 'success',
        text:
          pdfCount > 0
            ? `« ${deletedTitle} » et ${pdfCount} fichier(s) PDF associé(s) ont été supprimés définitivement.`
            : `« ${deletedTitle} » a été supprimé définitivement.`,
      });
      await onRefreshAll();
    } catch (err: any) {
      setActionMessage({
        type: 'error',
        text: err?.message || 'Suppression impossible pour le moment.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const statsSummary = useMemo(() => {
    const exportedCount = libraryItems.filter((i) => i.hasPdf).length;
    const draftsCount = libraryItems.filter((i) => i.status === 'brouillon').length;
    const generatedCount = libraryItems.filter((i) => i.kind === 'generated_doc').length;
    return { total: libraryItems.length, generatedCount, draftsCount, exportedCount };
  }, [libraryItems]);

  return (
    <div className="bg-white p-5 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
      {/* EN-TÊTE MES DOCUMENTS */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-brand-grey">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-green block mb-1">
            Bibliothèque personnelle privée
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight">
            MES DOCUMENTS ({statsSummary.total})
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-brand-navy/60 mt-1 tabular-nums">
            <span>{statsSummary.generatedCount} généré(s)</span>
            <span aria-hidden="true">·</span>
            <span>{statsSummary.exportedCount} avec PDF</span>
            <span aria-hidden="true">·</span>
            <span>{statsSummary.draftsCount} brouillon(s)</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Segmented switch Bibliothèque / Historique */}
          <div className="inline-flex items-center p-1 bg-brand-grey rounded-xl">
            <button
              type="button"
              onClick={() => setSubView('library')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subView === 'library'
                  ? 'bg-brand-navy text-white shadow-xs'
                  : 'text-brand-navy/70 hover:text-brand-navy'
              }`}
            >
              <FileText size={14} />
              Bibliothèque ({libraryItems.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('history')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                subView === 'history'
                  ? 'bg-brand-navy text-white shadow-xs'
                  : 'text-brand-navy/70 hover:text-brand-navy'
              }`}
            >
              <History size={14} />
              Historique ({activities.length})
            </button>
          </div>

          <Link to="/docs/assistant" className="shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="rounded-xl text-xs whitespace-nowrap shrink-0"
            >
              <Sparkles size={14} className="mr-1.5 text-brand-green" />
              Assistant IA
            </Button>
          </Link>

          <Link to="/docs/assistant" className="shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="rounded-xl text-xs whitespace-nowrap shrink-0"
            >
              <Sparkles size={14} className="mr-1.5 text-brand-green" />
              Assistant IA
            </Button>
          </Link>

          <Link to="/docs/catalogue" className="shrink-0">
            <Button
              variant="secondary"
              size="sm"
              className="rounded-xl text-xs whitespace-nowrap shrink-0"
            >
              <Plus size={14} className="mr-1.5" />
              Nouveau document
            </Button>
          </Link>
        </div>
      </div>

      {/* GARANTIE D'ACCÈS APRÈS EXPIRATION / ÉPUISEMENT */}
      {creditSummary && !creditSummary.canGenerate && (
        <div className="p-4 rounded-2xl bg-brand-grey/60 border border-brand-grey text-xs text-brand-navy flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="font-bold text-brand-navy">
              Conservation permanente de vos documents activée
            </p>
            <p className="text-brand-navy/70 leading-relaxed">
              Même avec un abonnement expiré ou 0 crédit disponible, vous conservez un accès complet pour consulter, modifier, renommer et télécharger en PDF tous vos documents existants. Seule la génération IA d&apos;un nouveau document est bloquée.
            </p>
          </div>
          <Link to="/subscriptions" className="shrink-0">
            <Button variant="primary" size="sm" className="rounded-xl text-xs whitespace-nowrap">
              Renouveler mes crédits
            </Button>
          </Link>
        </div>
      )}

      {actionMessage && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            actionMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {actionMessage.type === 'success' ? (
              <Check size={16} className="text-brand-green shrink-0" />
            ) : (
              <AlertCircle size={16} className="text-red-600 shrink-0" />
            )}
            {actionMessage.text}
          </span>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            className="text-current/60 hover:text-current"
            aria-label="Fermer le message"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {subView === 'library' ? (
        <div className="space-y-5">
          {/* BARRE DE RECHERCHE, FILTRES ET TRI */}
          <div className="p-4 rounded-2xl bg-brand-grey/50 border border-brand-grey space-y-3">
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-grow">
                <Search
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/40"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher un document par nom, type ou catégorie..."
                  aria-label="Rechercher un document par son nom"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-medium text-brand-navy placeholder:text-brand-navy/40 focus:border-brand-green focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="inline-flex items-center p-1 bg-white border border-slate-200 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    className={`p-2 rounded-lg transition-colors ${
                      viewMode === 'cards'
                        ? 'bg-brand-navy text-white'
                        : 'text-brand-navy/60 hover:text-brand-navy'
                    }`}
                    title="Affichage en cartes"
                    aria-label="Affichage en cartes"
                  >
                    <LayoutGrid size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`p-2 rounded-lg transition-colors ${
                      viewMode === 'list'
                        ? 'bg-brand-navy text-white'
                        : 'text-brand-navy/60 hover:text-brand-navy'
                    }`}
                    title="Affichage en liste"
                    aria-label="Affichage en liste"
                  >
                    <List size={15} />
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-2">
                <Filter size={13} className="text-brand-navy/45 shrink-0" />
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  aria-label="Filtrer par catégorie"
                  className="w-full bg-transparent font-semibold text-brand-navy focus:outline-none truncate"
                >
                  <option value="all">Toutes catégories</option>
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-2">
                <FileText size={13} className="text-brand-navy/45 shrink-0" />
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  aria-label="Filtrer par type de document"
                  className="w-full bg-transparent font-semibold text-brand-navy focus:outline-none truncate"
                >
                  <option value="all">Tous les types</option>
                  {availableTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-2">
                <Sparkles size={13} className="text-brand-navy/45 shrink-0" />
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | DocLibraryStatus)
                  }
                  aria-label="Filtrer par statut"
                  className="w-full bg-transparent font-semibold text-brand-navy focus:outline-none"
                >
                  <option value="all">Tous les statuts</option>
                  <option value="brouillon">Brouillon</option>
                  <option value="genere">Généré</option>
                  <option value="modifie">Modifié</option>
                  <option value="exporte_pdf">Exporté en PDF</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-2">
                <Calendar size={13} className="text-brand-navy/45 shrink-0" />
                <select
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value as DateRangeFilter)}
                  aria-label="Filtrer par date de création"
                  className="w-full bg-transparent font-semibold text-brand-navy focus:outline-none"
                >
                  <option value="all">Toutes les dates</option>
                  <option value="today">Aujourd&apos;hui</option>
                  <option value="7d">7 derniers jours</option>
                  <option value="30d">30 derniers jours</option>
                  <option value="this_month">Ce mois-ci</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-2">
                <ArrowUpDown size={13} className="text-brand-navy/45 shrink-0" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Trier les documents"
                  className="w-full bg-transparent font-semibold text-brand-navy focus:outline-none"
                >
                  <option value="newest">Plus récents</option>
                  <option value="oldest">Plus anciens</option>
                  <option value="recently_updated">Derniers modifiés</option>
                  <option value="alpha_asc">Ordre alphabétique (A–Z)</option>
                </select>
              </div>
            </div>

            {hasActiveFilters && (
              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="text-brand-navy/70 font-medium tabular-nums">
                  {filteredAndSorted.length} résultat(s) trouvé(s)
                </span>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="font-bold text-brand-green hover:underline"
                >
                  Réinitialiser les filtres
                </button>
              </div>
            )}
          </div>

          {/* LISTE / CARTES DE DOCUMENTS */}
          {libraryItems.length === 0 ? (
            <div className="text-center py-12 px-4 rounded-2xl bg-brand-grey/40 border border-dashed border-brand-grey space-y-3">
              <FileText size={32} className="text-brand-navy/25 mx-auto" />
              <p className="text-sm font-bold text-brand-navy">
                Votre bibliothèque personnelle est encore vide
              </p>
              <p className="text-xs text-brand-navy/60 max-w-md mx-auto">
                Choisissez un modèle dans le catalogue SANDRINO DOCS, préparez vos informations ou générez votre premier document numérique.
              </p>
              <Link to="/docs/catalogue" className="inline-block pt-1">
                <Button variant="secondary" size="sm" className="rounded-xl text-xs">
                  <Plus size={14} className="mr-1.5" />
                  Créer mon premier document
                </Button>
              </Link>
            </div>
          ) : filteredAndSorted.length === 0 ? (
            <div className="text-center py-12 px-4 rounded-2xl bg-brand-grey/40 border border-dashed border-brand-grey space-y-3">
              <Search size={28} className="text-brand-navy/25 mx-auto" />
              <p className="text-sm font-bold text-brand-navy">
                Aucun document ne correspond à votre recherche
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetFilters}
                className="rounded-xl text-xs"
              >
                Afficher tous mes documents
              </Button>
            </div>
          ) : viewMode === 'cards' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {paginatedItems.map((item) => (
                <div
                  key={`${item.kind}-${item.id}`}
                  className="p-4 sm:p-5 rounded-2xl bg-brand-grey/35 border border-slate-200 hover:border-brand-navy/30 transition-colors flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <DocumentMiniThumbnail item={item} />

                    <div className="min-w-0 flex-grow space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-extrabold text-brand-navy text-sm sm:text-base leading-snug line-clamp-2">
                          {item.title}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap shrink-0 ${computeStatusClasses(
                            item.status
                          )}`}
                        >
                          {computeStatusLabel(item.status)}
                        </span>
                      </div>

                      <div className="text-xs text-brand-navy/70 font-medium truncate">
                        <span>{item.templateName}</span>
                        <span className="mx-1.5 text-brand-navy/35" aria-hidden="true">·</span>
                        <span className="text-brand-green font-semibold">{item.categoryName}</span>
                      </div>

                      <div className="text-[11px] text-brand-navy/60 space-y-0.5 tabular-nums">
                        <div>
                          Créé le {new Date(item.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                        </div>
                        <div>
                          Modifié le {new Date(item.updatedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                        </div>
                      </div>

                      <div className="text-[11px] font-semibold pt-0.5 space-y-1">
                        {item.latestPdf ? (
                          <span className="text-brand-green inline-flex items-center gap-1">
                            <FileDown size={13} />
                            PDF disponible ({item.latestPdf.pageFormat} · {formatFileSizeLabel(item.latestPdf.fileSize)})
                          </span>
                        ) : item.kind === 'generated_doc' ? (
                          <span className="text-brand-navy/50">
                            Pas encore exporté en PDF
                          </span>
                        ) : (
                          <span className="text-amber-700">
                            Formulaire en cours (PDF après génération)
                          </span>
                        )}

                        {item.linkedExtraExports.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {item.linkedExtraExports.slice(0, 2).map((ex) => (
                              <button
                                key={ex.id}
                                type="button"
                                onClick={() => docsAiService.redownloadExtraFile(ex, userId)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-brand-navy hover:border-brand-green"
                              >
                                <Download size={10} />
                                {ex.format.toUpperCase()}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 5 ACTIONS SUR CHAQUE DOCUMENT */}
                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200/80">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleConsult(item)}
                      className="rounded-xl text-xs px-3 py-1.5 whitespace-nowrap"
                    >
                      <Eye size={13} className="mr-1.5" />
                      Consulter
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleModify(item)}
                      className="rounded-xl text-xs px-3 py-1.5 whitespace-nowrap"
                    >
                      <Edit3 size={13} className="mr-1.5" />
                      Modifier
                    </Button>

                    <Button
                      type="button"
                      variant={item.hasPdf ? 'secondary' : 'outline'}
                      size="sm"
                      disabled={item.kind === 'draft' || downloadingId === item.id}
                      onClick={() => handleDownloadPdf(item)}
                      title={
                        item.kind === 'draft'
                          ? 'Générez le document avant de télécharger le PDF'
                          : item.hasPdf
                          ? 'Télécharger le fichier PDF existant'
                          : 'Exporter et télécharger en PDF'
                      }
                      className="rounded-xl text-xs px-3 py-1.5 whitespace-nowrap"
                    >
                      {downloadingId === item.id ? (
                        <>
                          <Loader2 size={13} className="animate-spin mr-1.5" />
                          PDF...
                        </>
                      ) : (
                        <>
                          <Download size={13} className="mr-1.5" />
                          {item.hasPdf ? 'Télécharger' : 'Exporter PDF'}
                        </>
                      )}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => startRename(item)}
                      className="rounded-xl text-xs px-3 py-1.5 whitespace-nowrap"
                    >
                      <Pencil size={13} className="mr-1.5" />
                      Renommer
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDeleteCandidate(item)}
                      className="rounded-xl text-xs px-3 py-1.5 whitespace-nowrap text-red-600 border-red-200 hover:bg-red-50 ml-auto"
                    >
                      <Trash2 size={13} className="mr-1.5" />
                      Supprimer
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* AFFICHAGE EN LISTE PROFESSIONNELLE */
            <div className="space-y-2.5">
              {paginatedItems.map((item) => (
                <div
                  key={`${item.kind}-${item.id}`}
                  className="p-4 rounded-2xl bg-brand-grey/35 border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className="w-10 h-12 rounded-lg bg-white border border-slate-200 flex flex-col overflow-hidden shrink-0"
                      aria-hidden="true"
                    >
                      <div
                        className="h-1.5 w-full"
                        style={{ backgroundColor: item.accentColor || '#0B1730' }}
                      />
                      <div className="flex-grow flex items-center justify-center text-[8px] font-black text-brand-navy/60">
                        {item.hasPdf ? 'PDF' : 'DOC'}
                      </div>
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-brand-navy text-sm sm:text-base truncate">
                          {item.title}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap ${computeStatusClasses(
                            item.status
                          )}`}
                        >
                          {computeStatusLabel(item.status)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-brand-navy/70">
                        <span>{item.templateName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-brand-green font-semibold">{item.categoryName}</span>
                        <span aria-hidden="true">·</span>
                        <span className={item.latestPdf ? 'text-brand-green font-semibold' : 'text-brand-navy/50'}>
                          {item.latestPdf
                            ? `PDF (${item.latestPdf.pageFormat} · ${formatFileSizeLabel(item.latestPdf.fileSize)})`
                            : 'Aucun PDF'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 text-[11px] text-brand-navy/55 tabular-nums">
                        <span>
                          Créé le {new Date(item.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                        </span>
                        <span>
                          Modifié le {new Date(item.updatedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleConsult(item)}
                      className="rounded-xl text-xs px-3 py-1.5"
                    >
                      <Eye size={13} className="mr-1.5" />
                      Consulter
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleModify(item)}
                      className="rounded-xl text-xs px-3 py-1.5"
                    >
                      <Edit3 size={13} className="mr-1.5" />
                      Modifier
                    </Button>
                    <Button
                      type="button"
                      variant={item.hasPdf ? 'secondary' : 'outline'}
                      size="sm"
                      disabled={item.kind === 'draft' || downloadingId === item.id}
                      onClick={() => handleDownloadPdf(item)}
                      className="rounded-xl text-xs px-3 py-1.5"
                    >
                      <Download size={13} className="mr-1.5" />
                      {item.hasPdf ? 'Télécharger' : 'Exporter PDF'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => startRename(item)}
                      className="rounded-xl text-xs px-3 py-1.5"
                    >
                      <Pencil size={13} className="mr-1.5" />
                      Renommer
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDeleteCandidate(item)}
                      className="rounded-xl text-xs px-3 py-1.5 text-red-600 border-red-200 hover:bg-red-50"
                    >
                      <Trash2 size={13} className="mr-1.5" />
                      Supprimer
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* PAGINATION BIBLIOTHÈQUE */}
          {filteredAndSorted.length > PAGE_SIZE && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-brand-grey text-xs">
              <span className="text-brand-navy/65 font-medium tabular-nums">
                Affichage {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredAndSorted.length)} sur{' '}
                {filteredAndSorted.length} document(s)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 font-bold text-brand-navy disabled:opacity-40 hover:bg-brand-grey inline-flex items-center gap-1"
                >
                  <ChevronLeft size={14} />
                  Précédent
                </button>
                <span className="px-3 py-1.5 font-mono font-bold text-brand-navy tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 font-bold text-brand-navy disabled:opacity-40 hover:bg-brand-grey inline-flex items-center gap-1"
                >
                  Suivant
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* HISTORIQUE DES CRÉATIONS & ACTIVITÉS RÉELLES */
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-brand-navy uppercase">
                Historique réel des activités ({filteredActivities.length})
              </h3>
              <p className="text-xs text-brand-navy/60 mt-0.5">
                Journal des 24 dernières heures : les entrées d’historique disparaissent automatiquement après 24 h (vos documents restent sauvegardés).
              </p>
            </div>

            <select
              value={historyActionFilter}
              onChange={(e) =>
                setHistoryActionFilter(e.target.value as 'all' | DocActivityAction)
              }
              aria-label="Filtrer l'historique par type d'activité"
              className="px-3.5 py-2 rounded-xl bg-brand-grey border border-slate-200 text-xs font-bold text-brand-navy focus:outline-none"
            >
              <option value="all">Toutes les activités</option>
              <option value="create_draft">Créations de documents</option>
              <option value="generate_success">Générations IA réussies</option>
              <option value="ai_assistant">Actions Assistant IA</option>
              <option value="edit">Modifications</option>
              <option value="rename">Renommages</option>
              <option value="export_pdf">Exportations PDF</option>
              <option value="download_pdf">Téléchargements PDF</option>
              <option value="export_docx">Exportations Word (.docx)</option>
              <option value="download_docx">Téléchargements Word (.docx)</option>
              <option value="export_txt">Exportations Texte (.txt)</option>
              <option value="download_txt">Téléchargements Texte (.txt)</option>
              <option value="delete">Suppressions</option>
            </select>
          </div>

          {filteredActivities.length === 0 ? (
            <div className="text-center py-12 px-4 rounded-2xl bg-brand-grey/40 border border-dashed border-brand-grey space-y-2">
              <Clock size={28} className="text-brand-navy/25 mx-auto" />
              <p className="text-sm font-bold text-brand-navy">
                Aucune activité enregistrée pour cette sélection
              </p>
              <p className="text-xs text-brand-navy/60">
                Chaque création, génération, modification, exportation ou suppression réelle apparaîtra ici avec son horodatage exact.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {paginatedActivities.map((ev) => {
                const badge = getActivityLabel(ev.action);
                return (
                  <div
                    key={ev.id}
                    className="p-4 rounded-2xl bg-brand-grey/35 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${badge.toneClass}`}
                        >
                          {badge.label}
                        </span>
                        <span className="font-extrabold text-brand-navy text-sm truncate">
                          {ev.documentName}
                        </span>
                      </div>
                      <div className="text-brand-navy/70">
                        {ev.templateName && <span>{ev.templateName}</span>}
                        {ev.categoryName && (
                          <>
                            <span className="mx-1.5 text-brand-navy/35" aria-hidden="true">·</span>
                            <span className="text-brand-green font-semibold">{ev.categoryName}</span>
                          </>
                        )}
                        {ev.details && (
                          <>
                            <span className="mx-1.5 text-brand-navy/35" aria-hidden="true">·</span>
                            <span>{ev.details}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="text-[11px] font-mono text-brand-navy/65 shrink-0 tabular-nums">
                      {new Date(ev.createdAt).toLocaleString('fr-FR', {
                        dateStyle: 'medium',
                        timeStyle: 'medium',
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {filteredActivities.length > HISTORY_PAGE_SIZE && (
            <div className="flex items-center justify-between pt-3 border-t border-brand-grey text-xs">
              <span className="text-brand-navy/65 tabular-nums">
                Page {safeHistoryPage} / {historyTotalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeHistoryPage <= 1}
                  onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 font-bold text-brand-navy disabled:opacity-40 hover:bg-brand-grey"
                >
                  Précédent
                </button>
                <button
                  type="button"
                  disabled={safeHistoryPage >= historyTotalPages}
                  onClick={() => setHistoryPage((p) => Math.min(historyTotalPages, p + 1))}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 font-bold text-brand-navy disabled:opacity-40 hover:bg-brand-grey"
                >
                  Suivant
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODALE RENOMMER UN DOCUMENT */}
      {renamingItem && (
        <div className="fixed inset-0 z-50 bg-brand-navy/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={submitRename}
            className="bg-white rounded-3xl border border-brand-grey shadow-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-black text-brand-navy uppercase">
                Renommer le document
              </h3>
              <button
                type="button"
                onClick={() => setRenamingItem(null)}
                className="p-1.5 rounded-xl hover:bg-brand-grey text-brand-navy/60"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-brand-navy/65">
              Type : <strong>{renamingItem.templateName}</strong>
            </p>

            <div>
              <label className="text-xs font-bold text-brand-navy/75 block mb-1.5">
                Nouveau nom du document
              </label>
              <input
                required
                autoFocus
                type="text"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                placeholder="Saisissez le nouveau nom..."
                className="w-full px-4 py-3 rounded-xl bg-brand-grey border border-slate-200 text-sm font-semibold text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRenamingItem(null)}
                className="rounded-xl text-xs"
              >
                Annuler
              </Button>
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                disabled={savingRename}
                className="rounded-xl text-xs"
              >
                {savingRename ? 'Enregistrement...' : 'Enregistrer le nom'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* MODALE CONFIRMATION DE SUPPRESSION DÉFINITIVE */}
      {deleteCandidate && (
        <div className="fixed inset-0 z-50 bg-brand-navy/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-brand-grey shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-black text-red-700 uppercase flex items-center gap-2">
                <Trash2 size={18} />
                Confirmer la suppression
              </h3>
              <button
                type="button"
                onClick={() => setDeleteCandidate(null)}
                className="p-1.5 rounded-xl hover:bg-brand-grey text-brand-navy/60"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-950 space-y-2 leading-relaxed">
              <p>
                Vous êtes sur le point de supprimer définitivement le document{' '}
                <strong>« {deleteCandidate.title} »</strong> ({deleteCandidate.templateName}).
              </p>
              {deleteCandidate.linkedPdfs.length > 0 && (
                <p className="font-bold">
                  Attention : {deleteCandidate.linkedPdfs.length} fichier(s) PDF associé(s) seront également supprimés de votre stockage privé.
                </p>
              )}
              <p>Cette action est irréversible.</p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDeleteCandidate(null)}
                className="rounded-xl text-xs"
              >
                Annuler
              </Button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {deleting ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Suppression...
                  </>
                ) : (
                  <>
                    <Trash2 size={14} />
                    Supprimer définitivement
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODALE CONSULTATION RAPIDE D'UN BROUILLON */}
      {consultDraftModal && (
        <div className="fixed inset-0 z-50 bg-brand-navy/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-brand-grey shadow-2xl max-w-xl w-full p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 border-b border-brand-grey pb-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-green block">
                  {consultDraftModal.categoryName} · {consultDraftModal.templateName}
                </span>
                <h3 className="text-lg font-black text-brand-navy mt-0.5">
                  {consultDraftModal.customTitle || consultDraftModal.templateName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConsultDraftModal(null)}
                className="p-1.5 rounded-xl hover:bg-brand-grey text-brand-navy/60"
              >
                <X size={18} />
              </button>
            </div>

            <div className="overflow-y-auto space-y-2.5 pr-1 flex-grow text-xs">
              {Object.entries(consultDraftModal.data || {}).filter(
                ([, val]) => val !== undefined && val !== null && String(val).trim() !== ''
              ).length === 0 ? (
                <p className="text-brand-navy/60 py-6 text-center">
                  Ce brouillon ne contient pas encore de champs renseignés.
                </p>
              ) : (
                Object.entries(consultDraftModal.data || {})
                  .filter(([, val]) => val !== undefined && val !== null && String(val).trim() !== '')
                  .map(([key, val]) => (
                    <div
                      key={key}
                      className="p-3 rounded-xl bg-brand-grey/50 border border-slate-200"
                    >
                      <div className="text-[10px] font-bold uppercase tracking-wider text-brand-navy/55 mb-0.5">
                        {key}
                      </div>
                      <div className="text-brand-navy font-medium whitespace-pre-wrap">
                        {typeof val === 'object' ? JSON.stringify(val, null, 2) : String(val)}
                      </div>
                    </div>
                  ))
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-brand-grey">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConsultDraftModal(null)}
                className="rounded-xl text-xs"
              >
                Fermer
              </Button>
              <Link
                to={`/docs/creer/${encodeURIComponent(
                  consultDraftModal.templateId
                )}?draft=${encodeURIComponent(consultDraftModal.id)}`}
              >
                <Button variant="secondary" size="sm" className="rounded-xl text-xs">
                  <Edit3 size={14} className="mr-1.5" />
                  Ouvrir dans le formulaire
                </Button>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
