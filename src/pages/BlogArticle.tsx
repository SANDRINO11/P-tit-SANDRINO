import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Calendar, Clock, User } from 'lucide-react';
import { growthFeaturesService } from '../lib/growthFeaturesService';
import { resolveMediaUrl } from '../lib/mediaAssets';
import type { BlogArticle } from '../types/sandrino';
import { Button } from '../components/ui/Button';

export const BlogArticlePage = () => {
  const { slug } = useParams<{ slug: string }>();
  const [article, setArticle] = useState<BlogArticle | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = () => {
      growthFeaturesService
        .listBlogArticles(false)
        .then((list) => {
          if (!active) return;
          const found = list.find((a) => a.slug === slug || a.id === slug) || null;
          setArticle(found);
          if (found) {
            document.title = `${found.title} | Blog SANDRINO`;
          }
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
  }, [slug]);

  if (loading) {
    return <div className="py-24 text-center text-sm text-brand-navy/60">Chargement de l&apos;article...</div>;
  }

  if (!article) {
    return (
      <div className="py-24 text-center space-y-4 px-6">
        <h1 className="text-2xl font-black text-brand-navy">Article introuvable</h1>
        <Link to="/blog">
          <Button variant="outline" size="sm" className="rounded-xl">
            <ArrowLeft size={14} className="mr-1.5" />
            Retour au blog
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <article className="py-14 bg-brand-grey min-h-[70vh]">
      <div className="mx-auto max-w-3xl px-6 space-y-8">
        <Link
          to="/blog"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-navy/70 hover:text-brand-green"
        >
          <ArrowLeft size={14} />
          Tous les conseils gratuits
        </Link>

        <div className="bg-white rounded-3xl border border-brand-grey shadow-sm overflow-hidden">
          {article.coverImage && (
            <div className="bg-white border-b border-brand-grey">
              <img
                src={resolveMediaUrl(article.coverImage)}
                alt={article.title}
                className="w-full h-auto max-h-[680px] object-contain mx-auto block bg-white"
              />
            </div>
          )}
          <div className="p-6 sm:p-10 space-y-6">
            <div className="space-y-3">
              <span className="text-[11px] font-black uppercase tracking-wider text-brand-green">
                {article.category}
              </span>
              <h1 className="text-2xl sm:text-4xl font-black text-brand-navy leading-tight break-words">
                {article.title}
              </h1>
              <div className="flex flex-wrap items-center gap-4 text-xs text-brand-navy/55 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <User size={13} />
                  {article.authorName}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar size={13} />
                  {new Date(article.publishedAt).toLocaleDateString('fr-FR', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={13} />
                  {article.readTimeMinutes} min de lecture
                </span>
              </div>
            </div>

            <div className="text-sm sm:text-base text-brand-navy/85 leading-relaxed whitespace-pre-wrap break-words border-t border-brand-grey pt-6">
              {article.content}
            </div>

            {article.ctaLabel && article.ctaHref && (
              <div className="p-6 rounded-2xl bg-brand-navy text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 block">
                    Passez à l&apos;action
                  </span>
                  <p className="text-sm font-extrabold mt-0.5">
                    Mettez ces conseils en pratique dès maintenant sur SANDRINO.
                  </p>
                </div>
                <Link to={article.ctaHref} className="shrink-0">
                  <Button variant="secondary" size="sm" className="rounded-xl text-xs whitespace-nowrap">
                    {article.ctaLabel}
                    <ArrowRight size={14} className="ml-1.5" />
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
