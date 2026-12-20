import React from 'react';
import { resolveMediaUrl } from '../../lib/mediaAssets';

interface PageBannerProps {
  image: string;
  imageAlt?: string;
  kicker?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  align?: 'center' | 'left';
  compact?: boolean;
  topBreadcrumb?: React.ReactNode;
  footerMeta?: React.ReactNode;
  rightSlot?: React.ReactNode;
  children?: React.ReactNode;
  preserveTitleCase?: boolean;
}

export const PageBanner: React.FC<PageBannerProps> = ({
  image,
  imageAlt = 'Illustration SANDRINO',
  kicker,
  title,
  subtitle,
  align = 'center',
  compact = false,
  topBreadcrumb,
  footerMeta,
  rightSlot,
  children,
  preserveTitleCase = false,
}) => {
  const isCentered = align === 'center' && !rightSlot;

  return (
    <section
      className={`relative overflow-hidden bg-brand-navy text-white border-b border-white/10 ${
        compact ? 'pt-12 pb-12 sm:pt-14 sm:pb-14' : 'pt-16 pb-16 sm:pt-24 sm:pb-24'
      }`}
    >
      {/* Background photograph with deep contrast gradient */}
      <div className="absolute inset-0 z-0 pointer-events-none select-none">
        <img
          src={resolveMediaUrl(image)}
          alt={imageAlt}
          referrerPolicy="no-referrer"
          decoding="async"
          className="h-full w-full object-cover opacity-30 scale-[1.02]"
        />
        <div
          className="absolute inset-0 bg-gradient-to-b from-[#071024]/90 via-[#0B1730]/80 to-[#0B1730]/95"
          aria-hidden="true"
        />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6">
        {topBreadcrumb && <div className="mb-5">{topBreadcrumb}</div>}

        {rightSlot ? (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-3xl">
              {kicker && (
                <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-[0.22em] text-emerald-400 mb-3">
                  {kicker}
                </div>
              )}
              <h1
                className={`text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.12] text-white text-balance break-words ${
                  preserveTitleCase ? '' : 'uppercase'
                }`}
              >
                {title}
              </h1>
              {subtitle && (
                <p className="mt-3 sm:mt-4 text-sm sm:text-lg text-slate-200 leading-relaxed max-w-2xl whitespace-pre-line break-words">
                  {subtitle}
                </p>
              )}
              {footerMeta && (
                <div className="mt-6 pt-5 border-t border-white/15 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300 font-medium">
                  {footerMeta}
                </div>
              )}
            </div>
            <div className="shrink-0">{rightSlot}</div>
          </div>
        ) : (
          <div className={isCentered ? 'mx-auto max-w-3xl text-center' : 'max-w-3xl'}>
            {kicker && (
              <div
                className={`inline-flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-[0.22em] text-emerald-400 mb-3.5 ${
                  isCentered ? 'justify-center' : ''
                }`}
              >
                {kicker}
              </div>
            )}

            <h1
              className={`text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.12] text-white text-balance break-words ${
                preserveTitleCase ? '' : 'uppercase'
              }`}
            >
              {title}
            </h1>

            {subtitle && (
              <p
                className={`mt-4 text-sm sm:text-lg text-slate-200 leading-relaxed whitespace-pre-line break-words ${
                  isCentered ? 'mx-auto max-w-2xl' : 'max-w-2xl'
                }`}
              >
                {subtitle}
              </p>
            )}

            {children && <div className="mt-7">{children}</div>}

            {footerMeta && (
              <div
                className={`mt-7 pt-5 border-t border-white/15 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300 font-medium ${
                  isCentered ? 'justify-center' : ''
                }`}
              >
                {footerMeta}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
