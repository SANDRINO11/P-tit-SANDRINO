import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Calendar, Newspaper, Search, X, ArrowUpDown } from 'lucide-react';
import { platformModulesService, type NewsItem } from '../lib/platformModulesService';
import { Button } from '../components/ui/Button';
import { NavyPhotoBackdrop } from '../components/ui/NavyPhotoBackdrop';

const NEWS_CATEGORIES = ['Toutes', 'Actualité', 'Produit', 'Formation', 'Annonce'];

const formatDate = (iso: string) => {
  try {
    return new Date(iso).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
};

export const NewsBoard = () => {
  const navigate = useNavigate();
  const [items, setItems] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('Toutes');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<NewsItem | null>(null);

  const handleBack = () => {
    const idx =
      typeof window !== 'undefined' && window.history.state && typeof window.history.state.idx === 'number'
        ? window.history.state.idx
        : 0;
    if (idx > 0) navigate(-1);
    else navigate('/');
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    platformModulesService
      .getNews()
      .then((data) => {
        if (active) setItems(data);
      })
      .catch((err: any) => {
        if (active) setError(err?.message || 'Impossible de charger les nouveautés.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => {
    const dynamic = Array.from(new Set(items.map((i) => i.category).filter(Boolean)));
    const merged = [...NEWS_CATEGORIES];
    dynamic.forEach((c) => {
      if (!merged.some((m) => m.toLowerCase() === c.toLowerCase())) merged.push(c);
    });
    return merged;
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((item) => {
        if (category !== 'Toutes' && item.category.toLowerCase() !== category.toLowerCase()) {
          return false;
        }
        if (q) {
          const hay = `${item.title} ${item.summary} ${item.content}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const da = a.scheduledAt || a.createdAt;
        const db = b.scheduledAt || b.createdAt;
        return sortOrder === 'desc' ? db.localeCompare(da) : da.localeCompare(db);
      });
  }, [items, category, search, sortOrder]);

  return (
    <div className="min-h-screen bg-brand-grey pb-20">
      <section className="relative overflow-hidden bg-brand-navy text-white pt-10 pb-12 px-4 sm:px-6 border-b border-white/10">
        <NavyPhotoBackdrop imageKey="shop_banner" />
        <div className="relative z-10 mx-auto max-w-6xl">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold mb-5 transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            Retour
          </button>
          <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-[0.2em] mb-3">
            <Newspaper size={14} />
            Tableau des nouveautés
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight leading-tight">
            Actualités &amp; Annonces SANDRINO
          </h1>
          <p className="text-sm sm:text-base text-white/75 mt-3 max-w-2xl leading-relaxed">
            Suivez les dernières annonces officielles, les nouveaux produits et les nouvelles formations publiés directement par l&apos;équipe SANDRINO.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 -mt-6 space-y-6">
        <div className="bg-white rounded-3xl border border-brand-grey p-4 sm:p-5 shadow-sm flex flex-col lg:flex-row lg:items-center gap-4 justify-between">
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  category === cat
                    ? 'bg-brand-navy text-white'
                    : 'bg-brand-grey text-brand-navy/80 hover:bg-brand-green/15 hover:text-brand-navy'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-navy/45" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher une annonce..."
                className="h-10 pl-9 pr-3 rounded-xl border border-brand-grey text-xs font-semibold w-full sm:w-56 focus:outline-none focus:border-brand-green"
              />
            </div>
            <button
              type="button"
              onClick={() => setSortOrder((s) => (s === 'desc' ? 'asc' : 'desc'))}
              className="h-10 px-3.5 rounded-xl border border-brand-grey text-xs font-bold text-brand-navy inline-flex items-center justify-center gap-1.5 hover:border-brand-green cursor-pointer"
            >
              <ArrowUpDown size={14} />
              {sortOrder === 'desc' ? 'Plus récentes' : 'Plus anciennes'}
            </button>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-bold p-4 rounded-2xl">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-3xl border border-brand-grey p-12 text-center text-sm font-semibold text-brand-navy/60">
            Chargement des nouveautés...
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-3xl border border-brand-grey p-12 text-center space-y-3">
            <Newspaper size={36} className="mx-auto text-brand-navy/30" />
            <h2 className="text-lg font-black text-brand-navy">Aucune annonce publiée pour le moment</h2>
            <p className="text-xs sm:text-sm text-brand-navy/65 max-w-md mx-auto">
              Les nouvelles annonces, nouveaux produits et formations apparaîtront ici dès leur publication depuis l&apos;espace administrateur.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((item) => (
              <article
                key={item.id}
                className="bg-white rounded-3xl border border-brand-grey overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col"
              >
                {item.imageUrl && (
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="w-full h-44 object-cover bg-brand-grey"
                    loading="lazy"
                  />
                )}
                <div className="p-5 flex-1 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-brand-green uppercase tracking-wide">
                      {item.category}
                    </span>
                    <span className="inline-flex items-center gap-1 text-brand-navy/55">
                      <Calendar size={12} />
                      {formatDate(item.scheduledAt || item.createdAt)}
                    </span>
                  </div>
                  <h2 className="text-base font-black text-brand-navy leading-snug">{item.title}</h2>
                  <p className="text-xs text-brand-navy/70 leading-relaxed line-clamp-3 flex-1">
                    {item.summary}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full rounded-xl text-xs font-extrabold mt-2"
                    onClick={() => setSelected(item)}
                  >
                    Lire l&apos;annonce complète
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-50 bg-brand-navy/70 backdrop-blur-xs p-4 flex items-center justify-center"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[88vh] overflow-y-auto shadow-2xl border border-brand-grey"
            onClick={(e) => e.stopPropagation()}
          >
            {selected.imageUrl && (
              <img
                src={selected.imageUrl}
                alt={selected.title}
                className="w-full h-56 object-cover bg-brand-grey"
              />
            )}
            <div className="p-6 sm:p-8 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold mb-2">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-brand-green uppercase">
                      {selected.category}
                    </span>
                    <span className="text-brand-navy/55">
                      Publié le {formatDate(selected.scheduledAt || selected.createdAt)}
                    </span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-brand-navy leading-tight">
                    {selected.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="Fermer"
                  className="p-2 rounded-xl bg-brand-grey hover:bg-brand-navy hover:text-white text-brand-navy transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
              {selected.summary && (
                <p className="text-sm font-semibold text-brand-navy/80 border-l-4 border-brand-green pl-3.5">
                  {selected.summary}
                </p>
              )}
              <div className="text-sm text-brand-navy/85 leading-relaxed whitespace-pre-line">
                {selected.content}
              </div>
              <div className="pt-4 border-t border-brand-grey flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="rounded-xl text-xs font-extrabold"
                  onClick={() => setSelected(null)}
                >
                  Fermer l&apos;annonce
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
