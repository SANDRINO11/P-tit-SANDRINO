import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Clock, Search } from 'lucide-react';
import { growthFeaturesService } from '../lib/growthFeaturesService';
import { resolveMediaUrl } from '../lib/mediaAssets';
import type { BlogArticle } from '../types/sandrino';
import { PageBanner } from '../components/ui/PageBanner';

export const Blog = () => {
  const [articles, setArticles] = useState<BlogArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Tous');

  useEffect(() => {
    let active = true;
    const load = () => {
      growthFeaturesService
        .listBlogArticles(false)
        .then((list) => {
          if (active) setArticles(list);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    load();
    window.addEventListener('sandrino:growth-updated', load);
    window.addEventListener('storage', load);
    return () => {
      active = false;
      window.removeEventListener('sandrino:growth-updated', load);
      window.removeEventListener('storage', load);
    };
  }, []);

  const categories = ['Tous', ...Array.from(new Set(articles.map((a) => a.category)))];
  const filtered = articles.filter((a) => {
    if (category !== 'Tous' && a.category !== category) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${a.title} ${a.excerpt} ${a.category}`.toLowerCase().includes(q);
  });

  return (
    <>
      <PageBanner
        image="hero_entrepreneurship_learning"
        imageAlt="Blog et conseils gratuits SANDRINO"
        kicker={
          <>
            <BookOpen size={14} />
            Blog &amp; Conseils Gratuits
          </>
        }
        title={
          <>
            GUIDES &amp; <span className="text-emerald-400">STRATÉGIES</span> POUR AVANCER
          </>
        }
        subtitle="Articles pratiques sur l’entrepreneuriat digital, la vente via WhatsApp, les documents professionnels et la productivité."
      />

      <section className="py-16 bg-brand-grey min-h-[60vh]">
        <div className="mx-auto max-w-7xl px-6 space-y-8">
          <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    category === cat
                      ? 'bg-brand-navy text-white'
                      : 'bg-brand-grey/60 text-brand-navy/75 hover:bg-brand-grey'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="relative w-full lg:w-72">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-navy/40" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher un article..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-brand-grey/50 border border-brand-grey text-xs text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none"
              />
            </div>
          </div>

          {loading ? (
            <div className="py-16 text-center text-sm text-brand-navy/60">Chargement des articles...</div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center bg-white rounded-3xl border border-brand-grey text-sm text-brand-navy/60">
              Aucun article trouvé pour cette recherche.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filtered.map((art) => (
                <article
                  key={art.id}
                  className="bg-white rounded-3xl border border-brand-grey overflow-hidden flex flex-col hover:border-brand-green/50 hover:shadow-lg transition-all"
                >
                  {art.coverImage && (
                    <Link to={`/blog/${encodeURIComponent(art.slug)}`} className="block bg-white border-b border-brand-grey/60">
                      <img
                        src={resolveMediaUrl(art.coverImage)}
                        alt={art.title}
                        loading="lazy"
                        className="w-full h-auto max-h-[360px] object-contain mx-auto block bg-white"
                      />
                    </Link>
                  )}
                  <div className="p-6 flex flex-col flex-1 justify-between gap-4 min-w-0">
                    <div className="space-y-2.5 min-w-0">
                      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-brand-navy/50">
                        <span className="text-brand-green">{art.category}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock size={12} />
                          {art.readTimeMinutes} min
                        </span>
                      </div>
                      <Link to={`/blog/${encodeURIComponent(art.slug)}`}>
                        <h2 className="text-lg font-extrabold text-brand-navy leading-snug hover:text-brand-green transition-colors break-words">
                          {art.title}
                        </h2>
                      </Link>
                      <p className="text-xs sm:text-sm text-brand-navy/70 leading-relaxed whitespace-pre-wrap break-words">
                        {art.excerpt}
                      </p>
                    </div>
                    <Link
                      to={`/blog/${encodeURIComponent(art.slug)}`}
                      className="inline-flex items-center gap-1.5 text-xs font-extrabold text-brand-green hover:text-brand-navy transition-colors pt-3 border-t border-brand-grey"
                    >
                      Lire l&apos;article
                      <ArrowRight size={14} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
};
