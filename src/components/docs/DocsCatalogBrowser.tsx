import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Lock, Search, X } from 'lucide-react';
import { DocsCatalogData, DocTemplate } from '../../types/sandrino';
import { docsCatalogService } from '../../lib/docsCatalogService';
import { DocIcon } from './DocIcon';
import { Button } from '../ui/Button';

interface DocsCatalogBrowserProps {
  headingAs?: 'h1' | 'h2';
  sectionId?: string;
}

export const DocsCatalogBrowser = ({
  headingAs = 'h2',
  sectionId = 'catalogue-documents',
}: DocsCatalogBrowserProps) => {
  const [catalog, setCatalog] = useState<DocsCatalogData>(() =>
    docsCatalogService.getLocalCatalogSync()
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  useEffect(() => {
    let active = true;
    const load = async () => {
      const fresh = await docsCatalogService.getCatalog();
      if (active) setCatalog(fresh);
    };
    load();

    const onUpdate = () => {
      setCatalog(docsCatalogService.getLocalCatalogSync());
    };
    window.addEventListener('sandrino:docs-catalog-updated', onUpdate);
    return () => {
      active = false;
      window.removeEventListener('sandrino:docs-catalog-updated', onUpdate);
    };
  }, []);

  const sortedCategories = useMemo(
    () => [...catalog.categories].sort((a, b) => a.sortOrder - b.sortOrder),
    [catalog.categories]
  );

  const activeTemplates = useMemo(
    () =>
      catalog.templates
        .filter((t) => t.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [catalog.templates]
  );

  const categoryMap = useMemo(() => {
    const map: Record<string, (typeof sortedCategories)[number]> = {};
    sortedCategories.forEach((cat) => {
      map[cat.id] = cat;
    });
    return map;
  }, [sortedCategories]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTemplates = useMemo(() => {
    return activeTemplates.filter((doc) => {
      const matchesCategory =
        selectedCategory === 'all' || doc.categoryId === selectedCategory;
      if (!matchesCategory) return false;
      if (!normalizedQuery) return true;
      const catName = categoryMap[doc.categoryId]?.name.toLowerCase() || '';
      return (
        doc.name.toLowerCase().includes(normalizedQuery) ||
        doc.description.toLowerCase().includes(normalizedQuery) ||
        catName.includes(normalizedQuery)
      );
    });
  }, [activeTemplates, selectedCategory, normalizedQuery, categoryMap]);

  const countByCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    activeTemplates.forEach((doc) => {
      counts[doc.categoryId] = (counts[doc.categoryId] || 0) + 1;
    });
    return counts;
  }, [activeTemplates]);

  const isGroupedByCategory = selectedCategory === 'all' && !normalizedQuery;

  const renderDocCard = (doc: DocTemplate) => {
    const category = categoryMap[doc.categoryId];
    return (
      <article
        key={doc.id}
        className="group p-6 sm:p-7 rounded-2xl bg-brand-grey/45 border border-brand-grey hover:border-brand-green/50 hover:bg-white hover:shadow-lg transition-all duration-200 flex flex-col justify-between gap-5"
      >
        <div>
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="h-11 w-11 rounded-xl bg-brand-navy text-white group-hover:bg-brand-green transition-colors flex items-center justify-center shrink-0">
              <DocIcon iconKey={doc.iconKey} size={20} />
            </div>
            {doc.accessLevel === 'members_only' && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-navy/65">
                <Lock size={12} className="text-brand-green" />
                Membres
              </span>
            )}
          </div>

          {category && (
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-green mb-1.5">
              {category.code}. {category.name}
            </p>
          )}

          <h3 className="text-base sm:text-lg font-extrabold text-brand-navy leading-snug mb-2">
            {doc.name}
          </h3>

          <p className="text-sm text-brand-navy/70 leading-relaxed">
            {doc.description}
          </p>
        </div>

        <div className="pt-4 border-t border-brand-grey">
          <Link to={`/docs/creer/${doc.id}`} className="block">
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="w-full justify-between px-4 min-h-[42px] rounded-xl text-xs font-bold group-hover:bg-brand-green transition-colors"
            >
              <span>Créer ce document</span>
              <ArrowRight size={15} />
            </Button>
          </Link>
        </div>
      </article>
    );
  };

  return (
    <section id={sectionId} className="py-16 sm:py-24 bg-white scroll-mt-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* EN-TÊTE DU CATALOGUE */}
        <div className="max-w-3xl mb-10 sm:mb-12">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-green mb-2">
            Catalogue des documents · SANDRINO DOCS
          </p>
          {headingAs === 'h1' ? (
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-brand-navy uppercase leading-tight text-balance mb-4">
              QUEL DOCUMENT SOUHAITES-TU CRÉER ?
            </h1>
          ) : (
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-brand-navy uppercase leading-tight text-balance mb-4">
              QUEL DOCUMENT SOUHAITES-TU CRÉER ?
            </h2>
          )}
          <p className="text-base sm:text-lg text-brand-navy/75 leading-relaxed">
            « Choisis le document dont tu as besoin et laisse SANDRINO DOCS t&apos;accompagner dans sa création. Des outils simples pour préparer des documents professionnels et personnels en quelques étapes. »
          </p>
        </div>

        {/* BARRE DE RECHERCHE & FILTRES PAR CATÉGORIE */}
        <div className="bg-brand-grey/60 border border-brand-grey rounded-2xl p-4 sm:p-6 mb-12 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="relative flex-grow max-w-xl">
              <Search
                size={18}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-navy/45 pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher un document par son nom (ex : CV, Facture, Rapport...)"
                aria-label="Rechercher un document par son nom"
                className="w-full pl-11 pr-10 py-3.5 rounded-xl bg-white border border-brand-grey text-sm font-medium text-brand-navy placeholder:text-brand-navy/45 focus:outline-none focus:border-brand-green"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-brand-navy/50 hover:text-brand-navy"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <div className="text-xs font-bold text-brand-navy/65 tabular-nums shrink-0">
              {filteredTemplates.length} document{filteredTemplates.length > 1 ? 's' : ''} disponible
              {filteredTemplates.length > 1 ? 's' : ''}
            </div>
          </div>

          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrer par catégorie">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors border ${
                selectedCategory === 'all'
                  ? 'bg-brand-navy text-white border-brand-navy'
                  : 'bg-white text-brand-navy/80 border-brand-grey hover:border-brand-green'
              }`}
            >
              Toutes les catégories ({activeTemplates.length})
            </button>

            {sortedCategories.map((cat) => {
              const count = countByCategory[cat.id] || 0;
              if (count === 0) return null;
              const isSelected = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors border ${
                    isSelected
                      ? 'bg-brand-green text-white border-brand-green'
                      : 'bg-white text-brand-navy/80 border-brand-grey hover:border-brand-green'
                  }`}
                >
                  {cat.code}. {cat.name} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* LISTE DES DOCUMENTS PAR CATÉGORIE OU FILTRÉE */}
        {filteredTemplates.length === 0 ? (
          <div className="text-center py-16 px-6 rounded-2xl bg-brand-grey/40 border border-brand-grey">
            <p className="text-base font-bold text-brand-navy mb-2">
              Aucun document ne correspond à « {searchQuery} ».
            </p>
            <p className="text-sm text-brand-navy/65 mb-6">
              Essayez un autre mot-clé ou affichez toutes les catégories du catalogue.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
            >
              Réinitialiser les filtres
            </Button>
          </div>
        ) : isGroupedByCategory ? (
          <div className="space-y-14">
            {sortedCategories.map((category) => {
              const items = filteredTemplates.filter((d) => d.categoryId === category.id);
              if (items.length === 0) return null;

              return (
                <div key={category.id} className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-brand-grey">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-[0.2em] text-brand-green block mb-1">
                        Catégorie {category.code}
                      </span>
                      <h3 className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-brand-navy">
                        {category.code}. {category.name}
                      </h3>
                      <p className="text-xs sm:text-sm text-brand-navy/65 mt-1 max-w-2xl">
                        {category.description}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-brand-navy/55 tabular-nums shrink-0">
                      {items.length} modèle{items.length > 1 ? 's' : ''}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {items.map(renderDocCard)}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredTemplates.map(renderDocCard)}
          </div>
        )}
      </div>
    </section>
  );
};
