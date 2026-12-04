import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  PlayCircle,
  ShieldCheck,
} from 'lucide-react';
import { Product, ProductPreviewPage } from '../../types/sandrino';
import { resolveMediaUrl } from '../../lib/mediaAssets';

export function sanitizeExternalVideoUrl(rawUrl?: string): string | null {
  const clean = String(rawUrl || '').trim();
  if (!clean) return null;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // malformed URL
  }
  return null;
}

function getVideoEmbedInfo(url: string):
  | { kind: 'iframe'; src: string }
  | { kind: 'video'; src: string }
  | { kind: 'link'; src: string } {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();

    // YouTube
    if (host.includes('youtube.com') || host === 'youtu.be') {
      let videoId = '';
      if (host === 'youtu.be') {
        videoId = parsed.pathname.replace(/^\//, '').split('/')[0] || '';
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/')[2] || '';
      } else if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.split('/')[2] || '';
      } else {
        videoId = parsed.searchParams.get('v') || '';
      }
      if (/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
        return {
          kind: 'iframe',
          src: `https://www.youtube-nocookie.com/embed/${videoId}`,
        };
      }
    }

    // Vimeo
    if (host.includes('vimeo.com')) {
      const match = parsed.pathname.match(/\/(\d+)/);
      if (match?.[1]) {
        return {
          kind: 'iframe',
          src: `https://player.vimeo.com/video/${match[1]}`,
        };
      }
    }

    // Direct video file
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(parsed.pathname)) {
      return { kind: 'video', src: url };
    }
  } catch {
    // fallback to external link
  }

  return { kind: 'link', src: url };
}

export function buildThreePreviewPages(product: Product): Array<{
  pageNumber: 1 | 2 | 3;
  title: string;
  content: string;
  imageUrl?: string;
  isCustom: boolean;
}> {
  const customMap = new Map<number, ProductPreviewPage>();
  if (Array.isArray(product.previewPages)) {
    for (const p of product.previewPages) {
      if (p && (p.pageNumber === 1 || p.pageNumber === 2 || p.pageNumber === 3)) {
        customMap.set(p.pageNumber, p);
      }
    }
  }

  const p1Custom = customMap.get(1);
  const p2Custom = customMap.get(2);
  const p3Custom = customMap.get(3);

  const learnLines =
    product.whatWillYouLearn && product.whatWillYouLearn.length > 0
      ? product.whatWillYouLearn.map((item, idx) => `${idx + 1}. ${item}`).join('\n')
      : 'Méthode structurée et étapes concrètes d’application immédiate.';

  const advantageLines =
    product.advantages && product.advantages.length > 0
      ? product.advantages.map((item) => `• ${item}`).join('\n')
      : '• Ressource complète prête à consulter dès validation du paiement.';

  return [
    {
      pageNumber: 1,
      title: p1Custom?.title?.trim() || `Page 1 — Présentation : ${product.name}`,
      content:
        p1Custom?.content?.trim() ||
        `${product.shortDescription}\n\nFormat : ${product.format}\nCatégorie : ${product.category}\n\n${product.fullDescription}`,
      imageUrl: p1Custom?.imageUrl,
      isCustom: Boolean(p1Custom && (p1Custom.title || p1Custom.content || p1Custom.imageUrl)),
    },
    {
      pageNumber: 2,
      title: p2Custom?.title?.trim() || 'Page 2 — Programme & points clés abordés',
      content:
        p2Custom?.content?.trim() ||
        `Extrait du contenu que vous maîtriserez avec « ${product.name} » :\n\n${learnLines}`,
      imageUrl: p2Custom?.imageUrl,
      isCustom: Boolean(p2Custom && (p2Custom.title || p2Custom.content || p2Custom.imageUrl)),
    },
    {
      pageNumber: 3,
      title: p3Custom?.title?.trim() || 'Page 3 — Ce qui est inclus & mise en pratique',
      content:
        p3Custom?.content?.trim() ||
        `Points forts de cette ressource numérique SANDRINO :\n\n${advantageLines}\n\nAccès complet débloqué dans votre Espace Membre immédiatement après confirmation de votre commande.`,
      imageUrl: p3Custom?.imageUrl,
      isCustom: Boolean(p3Custom && (p3Custom.title || p3Custom.content || p3Custom.imageUrl)),
    },
  ];
}

interface ProductPreOrderPreviewProps {
  product: Product;
  compact?: boolean;
}

export const ProductPreOrderPreview: React.FC<ProductPreOrderPreviewProps> = ({
  product,
  compact = false,
}) => {
  const [activePage, setActivePage] = useState<1 | 2 | 3>(1);

  const safeVideoUrl = useMemo(
    () => sanitizeExternalVideoUrl(product.explanationVideoUrl),
    [product.explanationVideoUrl]
  );
  const videoEmbed = useMemo(
    () => (safeVideoUrl ? getVideoEmbedInfo(safeVideoUrl) : null),
    [safeVideoUrl]
  );
  const pages = useMemo(() => buildThreePreviewPages(product), [product]);
  const currentPage = pages[activePage - 1] || pages[0];

  return (
    <div className={compact ? 'space-y-5' : 'space-y-8'}>
      {/* 1. VIDÉO EXPLICATIVE */}
      {safeVideoUrl && videoEmbed && (
        <div
          id="video-explicative"
          className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-green inline-flex items-center gap-1.5 mb-1">
                <PlayCircle size={14} />
                Présentation vidéo du produit
              </span>
              <h2 className="text-lg font-extrabold text-brand-navy uppercase tracking-tight">
                Vidéo explicative : comment utiliser ce produit
              </h2>
            </div>
            <a
              href={safeVideoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-brand-grey bg-brand-grey/40 hover:border-brand-green text-xs font-bold text-brand-navy transition-colors shrink-0 self-start"
            >
              <ExternalLink size={13} className="text-brand-green" />
              Ouvrir la vidéo
            </a>
          </div>

          {videoEmbed.kind === 'iframe' && (
            <div className="rounded-2xl overflow-hidden border border-brand-grey bg-brand-navy aspect-video">
              <iframe
                src={videoEmbed.src}
                title={`Vidéo explicative - ${product.name}`}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          )}

          {videoEmbed.kind === 'video' && (
            <div className="rounded-2xl overflow-hidden border border-brand-grey bg-brand-navy aspect-video">
              <video
                src={videoEmbed.src}
                controls
                preload="metadata"
                className="w-full h-full object-contain"
              />
            </div>
          )}

          {videoEmbed.kind === 'link' && (
            <div className="p-5 rounded-2xl bg-brand-grey/45 border border-brand-grey flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <PlayCircle size={24} className="text-brand-green shrink-0 mt-0.5" />
                <div className="text-xs text-brand-navy/80 space-y-1">
                  <strong className="text-sm text-brand-navy block">
                    Regardez la présentation vidéo de ce produit
                  </strong>
                  <p>
                    Découvrez comment utiliser cette ressource étape par étape avant de confirmer votre commande.
                  </p>
                </div>
              </div>
              <a
                href={videoEmbed.src}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-navy hover:bg-brand-navy/90 text-white text-xs font-bold shrink-0 transition-colors"
              >
                <PlayCircle size={15} />
                Voir la vidéo explicative
                <ExternalLink size={13} />
              </a>
            </div>
          )}
        </div>
      )}

      {/* 2. APERÇU DES 3 PREMIÈRES PAGES AVANT COMMANDE */}
      <div
        id="apercu-3-pages"
        className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-brand-grey">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-green inline-flex items-center gap-1.5 mb-1">
              <Eye size={14} />
              Aperçu gratuit avant commande
            </span>
            <h2 className="text-lg font-extrabold text-brand-navy uppercase tracking-tight flex items-center gap-2">
              <BookOpen size={18} className="text-brand-navy shrink-0" />
              Les 3 premières pages du produit
            </h2>
            <p className="text-xs text-brand-navy/60 mt-1">
              Feuilletez gratuitement les 3 premières pages pour vérifier la qualité du contenu avant de passer commande.
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-brand-grey text-xs font-black text-brand-navy tabular-nums shrink-0 self-start">
            Page {activePage} / 3
          </span>
        </div>

        {/* Sélecteur des 3 pages */}
        <div className="flex flex-wrap items-center gap-2">
          {pages.map((page) => (
            <button
              key={page.pageNumber}
              type="button"
              onClick={() => setActivePage(page.pageNumber)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                activePage === page.pageNumber
                  ? 'bg-brand-navy text-white'
                  : 'bg-brand-grey/60 text-brand-navy/75 hover:bg-brand-grey'
              }`}
            >
              Page {page.pageNumber}
            </button>
          ))}
        </div>

        {/* Feuille de prévisualisation */}
        <div className="rounded-2xl border border-brand-grey bg-slate-50/70 p-5 sm:p-7 space-y-4">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-brand-navy/45 border-b border-brand-grey pb-3">
            <span className="truncate">{product.name}</span>
            <span className="shrink-0 tabular-nums">Aperçu · Page {currentPage.pageNumber}/3</span>
          </div>

          <h3 className="text-base sm:text-lg font-black text-brand-navy">
            {currentPage.title}
          </h3>

          {currentPage.imageUrl && (
            <div className="rounded-2xl overflow-hidden border border-brand-grey bg-white">
              <img
                src={resolveMediaUrl(currentPage.imageUrl)}
                alt={`${product.name} - Page ${currentPage.pageNumber}`}
                referrerPolicy="no-referrer"
                className="w-full max-h-[520px] object-contain mx-auto bg-white"
              />
            </div>
          )}

          {currentPage.content && (
            <div className="text-xs sm:text-sm text-brand-navy/85 leading-relaxed whitespace-pre-line bg-white p-4 sm:p-5 rounded-2xl border border-brand-grey/70">
              {currentPage.content}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              disabled={activePage === 1}
              onClick={() => setActivePage((p) => (p > 1 ? ((p - 1) as 1 | 2 | 3) : 1))}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-brand-grey bg-white text-xs font-bold text-brand-navy hover:border-brand-green disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft size={14} />
              Page précédente
            </button>

            <span className="text-[11px] font-semibold text-brand-navy/55 inline-flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-brand-green" />
              Extrait de confiance (3 pages)
            </span>

            <button
              type="button"
              disabled={activePage === 3}
              onClick={() => setActivePage((p) => (p < 3 ? ((p + 1) as 1 | 2 | 3) : 3))}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-brand-grey bg-white text-xs font-bold text-brand-navy hover:border-brand-green disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Page suivante
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
