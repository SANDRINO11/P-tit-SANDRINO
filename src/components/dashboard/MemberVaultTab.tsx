import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Folder,
  FolderPlus,
  Trash2,
  Star,
  Search,
  FileText,
  ArrowLeft,
  ArrowRight,
  Loader2,
  BookmarkCheck,
} from 'lucide-react';
import { docsCatalogService } from '../../lib/docsCatalogService';
import { retentionService, type MemberVaultState } from '../../lib/retentionService';
import type { DocTemplate, GeneratedDocument } from '../../types/sandrino';
import { Button } from '../ui/Button';

interface MemberVaultTabProps {
  userId: string;
  generatedDocs: GeneratedDocument[];
  onBack?: () => void;
}

export const MemberVaultTab: React.FC<MemberVaultTabProps> = ({ userId, generatedDocs, onBack }) => {
  const [vault, setVault] = useState<MemberVaultState | null>(null);
  const [templates, setTemplates] = useState<DocTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [newFolderName, setNewFolderName] = useState('');
  const [creating, setCreating] = useState(false);
  const [activeFolderId, setActiveFolderId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [templateQuery, setTemplateQuery] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    const localCatalog = docsCatalogService.getLocalCatalogSync();
    setTemplates((localCatalog?.templates || []).filter((t) => t.isActive !== false));

    void (async () => {
      try {
        const [vaultData, remoteCatalog] = await Promise.all([
          retentionService.getVault(userId),
          docsCatalogService.getCatalog().catch(() => null),
        ]);
        if (!active) return;
        if (vaultData) setVault(vaultData);
        if (remoteCatalog?.templates) {
          setTemplates(remoteCatalog.templates.filter((t) => t.isActive !== false));
        }
      } catch {
        if (active) {
          setFeedback({ text: 'Impossible de charger votre coffre-fort pour le moment.', isError: true });
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [userId]);

  const showNotice = (text: string, isError = false) => {
    setFeedback({ text, isError });
    setTimeout(() => setFeedback((prev) => (prev?.text === text ? null : prev)), 3000);
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean) return;
    setCreating(true);
    try {
      const updated = await retentionService.createFolder(userId, clean);
      setVault(updated);
      setNewFolderName('');
      showNotice(`Dossier « ${clean} » créé.`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Erreur lors de la création.', true);
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    try {
      const updated = await retentionService.deleteFolder(userId, folderId);
      setVault(updated);
      if (activeFolderId === folderId) setActiveFolderId('all');
      showNotice('Dossier supprimé.');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Suppression impossible.', true);
    }
  };

  const handleAssignDoc = async (docId: string, folderId: string) => {
    try {
      const updated = await retentionService.assignDoc(userId, docId, folderId || null);
      setVault(updated);
      showNotice('Document classé.');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Classement impossible.', true);
    }
  };

  const handleToggleFavorite = async (templateId: string) => {
    try {
      const updated = await retentionService.toggleFavoriteTemplate(userId, templateId);
      setVault(updated);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Action impossible.', true);
    }
  };

  const folders = vault?.folders || [];
  const docFolders = vault?.docFolders || {};
  const favoriteIds = useMemo(() => new Set(vault?.favoriteTemplateIds || []), [vault?.favoriteTemplateIds]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return generatedDocs.filter((doc) => {
      const assigned = docFolders[doc.id] || '';
      if (activeFolderId === 'unassigned' && assigned) return false;
      if (activeFolderId !== 'all' && activeFolderId !== 'unassigned' && assigned !== activeFolderId) {
        return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.templateName.toLowerCase().includes(q) ||
        doc.categoryName.toLowerCase().includes(q)
      );
    });
  }, [generatedDocs, docFolders, activeFolderId, searchQuery]);

  const favoriteTemplates = useMemo(
    () => templates.filter((t) => favoriteIds.has(t.id)),
    [templates, favoriteIds]
  );

  const browsableTemplates = useMemo(() => {
    const q = templateQuery.trim().toLowerCase();
    const list = q
      ? templates.filter(
          (t) => t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)
        )
      : templates;
    return list.slice(0, 8);
  }, [templates, templateQuery]);

  if (loading) {
    return (
      <div className="bg-white rounded-3xl border border-brand-grey p-12 text-center text-xs text-brand-navy/60">
        <Loader2 size={22} className="animate-spin mx-auto text-brand-green mb-2" />
        Chargement de votre coffre-fort...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Entête */}
      <div className="bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm space-y-5">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-brand-grey hover:bg-brand-navy hover:text-white text-brand-navy text-xs font-bold transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            Retour au tableau de bord
          </button>
        )}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-brand-green mb-1">
              <BookmarkCheck size={14} />
              Coffre-fort &amp; Modèles favoris
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight">
              Organisez vos documents par dossiers
            </h2>
            <p className="text-xs sm:text-sm text-brand-navy/65 mt-1">
              Classez vos créations dans des dossiers personnels et épinglez vos modèles préférés pour les relancer en un clic.
            </p>
          </div>
          {feedback && (
            <div
              className={`px-3.5 py-2 rounded-xl border text-xs font-bold ${
                feedback.isError
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>

        {/* Créer un dossier */}
        <form onSubmit={handleCreateFolder} className="flex flex-col sm:flex-row gap-2.5 max-w-lg">
          <input
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Nouveau dossier (ex : Clients 2026)"
            className="flex-1 h-10 px-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green"
          />
          <Button type="submit" disabled={creating || !newFolderName.trim()} variant="secondary" size="sm" className="rounded-xl text-xs font-extrabold h-10 px-4">
            <FolderPlus size={15} className="mr-1.5" />
            Créer
          </Button>
        </form>

        {/* Onglets dossiers */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveFolderId('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              activeFolderId === 'all'
                ? 'bg-brand-navy text-white border-brand-navy'
                : 'bg-brand-grey/50 text-brand-navy border-brand-grey hover:border-brand-green'
            }`}
          >
            Tous ({generatedDocs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveFolderId('unassigned')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              activeFolderId === 'unassigned'
                ? 'bg-brand-navy text-white border-brand-navy'
                : 'bg-brand-grey/50 text-brand-navy border-brand-grey hover:border-brand-green'
            }`}
          >
            Non classés ({generatedDocs.filter((d) => !docFolders[d.id]).length})
          </button>
          {folders.map((folder) => {
            const count = generatedDocs.filter((d) => docFolders[d.id] === folder.id).length;
            const active = activeFolderId === folder.id;
            return (
              <div
                key={folder.id}
                className={`inline-flex items-center rounded-xl border transition-colors ${
                  active
                    ? 'bg-brand-green text-white border-brand-green'
                    : 'bg-white text-brand-navy border-brand-grey'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveFolderId(folder.id)}
                  className="px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Folder size={13} />
                  {folder.name} ({count})
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteFolder(folder.id)}
                  aria-label={`Supprimer le dossier ${folder.name}`}
                  className={`pr-2.5 pl-1 py-2 cursor-pointer ${
                    active ? 'text-white/80 hover:text-white' : 'text-brand-navy/35 hover:text-red-500'
                  }`}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            );
          })}
        </div>

        {/* Recherche documents */}
        <div className="relative max-w-md">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/40" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un document..."
            className="w-full h-10 pl-10 pr-3.5 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green"
          />
        </div>

        {/* Liste des documents */}
        {filteredDocs.length === 0 ? (
          <div className="text-center py-10 rounded-2xl border border-dashed border-brand-grey">
            <FileText size={32} className="mx-auto text-brand-navy/25 mb-2" />
            <p className="text-sm font-bold text-brand-navy">Aucun document dans cette vue.</p>
            <Link to="/docs/catalogue" className="inline-flex items-center gap-1 text-xs font-bold text-brand-green hover:underline mt-2">
              Créer un nouveau document <ArrowRight size={13} />
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredDocs.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-2xl bg-brand-grey/40 border border-brand-grey"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-brand-green">
                    {doc.categoryName} · {doc.templateName}
                  </div>
                  <div className="text-sm font-extrabold text-brand-navy truncate">{doc.title}</div>
                  <div className="text-[11px] text-brand-navy/55">
                    Créé le {new Date(doc.createdAt).toLocaleDateString('fr-FR')}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    value={docFolders[doc.id] || ''}
                    onChange={(e) => handleAssignDoc(doc.id, e.target.value)}
                    aria-label={`Dossier pour ${doc.title}`}
                    className="h-9 px-3 rounded-xl border border-brand-grey bg-white text-xs font-bold text-brand-navy"
                  >
                    <option value="">Non classé</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  <Link to={`/docs/document/${encodeURIComponent(doc.id)}`}>
                    <Button variant="outline" size="sm" className="h-9 rounded-xl text-xs font-bold">
                      Ouvrir
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modèles favoris */}
      <div className="bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-black text-brand-navy uppercase tracking-tight flex items-center gap-2">
              <Star size={18} className="text-amber-500 fill-amber-400" />
              Mes modèles favoris ({favoriteTemplates.length})
            </h3>
            <p className="text-xs text-brand-navy/65 mt-0.5">
              Épinglez vos modèles SANDRINO DOCS habituels pour les lancer instantanément.
            </p>
          </div>
          <Link to="/docs/catalogue" className="text-xs font-extrabold text-brand-green hover:underline inline-flex items-center gap-1">
            Tout le catalogue <ArrowRight size={13} />
          </Link>
        </div>

        {favoriteTemplates.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {favoriteTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-brand-navy truncate">{tpl.name}</div>
                    <p className="text-[11px] text-brand-navy/65 line-clamp-2 mt-0.5">{tpl.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleFavorite(tpl.id)}
                    aria-label="Retirer des favoris"
                    className="p-1.5 text-amber-500 hover:text-red-500 shrink-0 cursor-pointer"
                  >
                    <Star size={16} className="fill-amber-400" />
                  </button>
                </div>
                <Link to={`/docs/creer/${encodeURIComponent(tpl.id)}`}>
                  <Button variant="secondary" size="sm" className="w-full rounded-xl text-xs font-extrabold">
                    Lancer ce modèle
                    <ArrowRight size={13} className="ml-1" />
                  </Button>
                </Link>
              </div>
            ))}
          </div>
        )}

        <div className="pt-4 border-t border-brand-grey space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-navy/60">
              Ajouter des modèles aux favoris
            </span>
            <input
              value={templateQuery}
              onChange={(e) => setTemplateQuery(e.target.value)}
              placeholder="Filtrer les modèles..."
              className="h-9 px-3 rounded-xl border border-brand-grey text-xs sm:w-64 focus:outline-none focus:border-brand-green"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {browsableTemplates.map((tpl) => {
              const isFav = favoriteIds.has(tpl.id);
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleToggleFavorite(tpl.id)}
                  className={`text-left p-3.5 rounded-2xl border transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                    isFav
                      ? 'bg-amber-50 border-amber-300'
                      : 'bg-brand-grey/40 border-brand-grey hover:border-brand-green'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-brand-navy truncate">{tpl.name}</div>
                    <div className="text-[10px] text-brand-navy/55 truncate mt-0.5">{tpl.description}</div>
                  </div>
                  <Star
                    size={15}
                    className={`shrink-0 mt-0.5 ${
                      isFav ? 'text-amber-500 fill-amber-400' : 'text-brand-navy/30'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
