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
import { Product } from '../../types/sandrino';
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
  imageUrl: string;
}> {
  const customMap = new Map<1 | 2 | 3, string>();
  if (Array.isArray(product.previewPages)) {
    for (const p of product.previewPages) {
      const cleanUrl = typeof p?.imageUrl === 'string' ? p.imageUrl.trim() : '';
      if (
        cleanUrl &&
        (p.pageNumber === 1 || p.pageNumber === 2 || p.pageNumber === 3) &&
        !customMap.has(p.pageNumber)
      ) {
        customMap.set(p.pageNumber, cleanUrl);
      }
    }
  }

  return Array.from(customMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([pageNumber, imageUrl]) => ({ pageNumber, imageUrl }));
}

interface ProductPreOrderPreviewProps {
  product: Product;
  compact?: boolean;
}

export const ProductPreOrderPreview: React.FC<ProductPreOrderPreviewProps> = ({
  product,
  compact = false,
}) => {
  const [activeIndex, setActiveIndex] = useState<number>(0);

  const safeVideoUrl = useMemo(
    () => sanitizeExternalVideoUrl(product.explanationVideoUrl),
    [product.explanationVideoUrl]
  );
  const videoEmbed = useMemo(
    () => (safeVideoUrl ? getVideoEmbedInfo(safeVideoUrl) : null),
    [safeVideoUrl]
  );
  const safePreviewMediaUrl = useMemo(
    () => sanitizeExternalVideoUrl(product.previewMediaUrl),
    [product.previewMediaUrl]
  );
  const isAudioPreview = Boolean(
    safePreviewMediaUrl && /\.(mp3|wav|ogg|m4a|aac|flac)(\?.*)?$/i.test(safePreviewMediaUrl)
  );
  const pages = useMemo(() => buildThreePreviewPages(product), [product]);
  const safeIndex = pages.length > 0 ? Math.min(activeIndex, pages.length - 1) : 0;
  const currentPage = pages[safeIndex] || null;

  if (!safeVideoUrl && !safePreviewMediaUrl && !currentPage) {
    return null;
  }

  return (
    <div className={compact ? 'space-y-5' : 'space-y-8'}>
      {/* 0. EXTRAIT AUDIO / VIDÉO AVANT ACHAT */}
      {safePreviewMediaUrl && (
        <div
          id="extrait-media"
          className="bg-white p-6 sm:p-8 rounded-3xl border border-brand-grey shadow-sm space-y-4"
        >
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-green inline-flex items-center gap-1.5 mb-1">
              <PlayCircle size={14} />
              Extrait gratuit avant commande
            </span>
            <h2 className="text-lg font-extrabold text-brand-navy uppercase tracking-tight">
              {isAudioPreview ? 'Écouter un extrait audio' : 'Regarder un extrait vidéo'}
            </h2>
          </div>

          {isAudioPreview ? (
            <div className="p-4 rounded-2xl bg-brand-grey/45 border border-brand-grey">
              <audio
                controls
                preload="metadata"
                src={safePreviewMediaUrl}
                className="w-full"
              >
                Votre navigateur ne supporte pas le lecteur audio.
              </audio>
            </div>
          ) : (
            <div className="rounded-2xl overflow-hidden border border-brand-grey bg-brand-navy aspect-video">
              <video
                src={safePreviewMediaUrl}
                controls
                preload="metadata"
                className="w-full h-full object-contain"
              />
            </div>
          )}
        </div>
      )}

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

      {/* 2. APERÇU DES 3 PREMIÈRES PAGES (IMAGES UNIQUEMENT) */}
      {currentPage && (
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
                Aperçu des premières pages
              </h2>
            </div>
            <span className="px-3 py-1.5 rounded-xl bg-brand-grey text-xs font-black text-brand-navy tabular-nums shrink-0 self-start">
              Page {currentPage.pageNumber} ({safeIndex + 1}/{pages.length})
            </span>
          </div>

          {pages.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              {pages.map((page, idx) => (
                <button
                  key={page.pageNumber}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    safeIndex === idx
                      ? 'bg-brand-navy text-white'
                      : 'bg-brand-grey/60 text-brand-navy/75 hover:bg-brand-grey'
                  }`}
                >
                  Page {page.pageNumber}
                </button>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-brand-grey bg-slate-50/70 p-3 sm:p-5 space-y-4">
            <div className="rounded-xl overflow-hidden border border-brand-grey bg-white">
              <img
                src={resolveMediaUrl(currentPage.imageUrl)}
                alt={`${product.name} - Page ${currentPage.pageNumber}`}
                referrerPolicy="no-referrer"
                className="w-full h-auto max-h-[820px] object-contain mx-auto block bg-white"
              />
            </div>

            {pages.length > 1 && (
              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  disabled={safeIndex === 0}
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-brand-grey bg-white text-xs font-bold text-brand-navy hover:border-brand-green disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft size={14} />
                  Page précédente
                </button>

                <span className="text-[11px] font-semibold text-brand-navy/55 inline-flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-brand-green" />
                  Aperçu ({pages.length}/3)
                </span>

                <button
                  type="button"
                  disabled={safeIndex >= pages.length - 1}
                  onClick={() => setActiveIndex((i) => Math.min(pages.length - 1, i + 1))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-brand-grey bg-white text-xs font-bold text-brand-navy hover:border-brand-green disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Page suivante
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
