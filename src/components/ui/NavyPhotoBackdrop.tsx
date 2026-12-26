import React from 'react';
import { resolveMediaUrl } from '../../lib/mediaAssets';

interface NavyPhotoBackdropProps {
  imageKey: string;
  alt?: string;
  opacityClassName?: string;
}

/**
 * Shared photographic backdrop + deep navy contrast gradient matching PageBanner,
 * used on dark navy headers and highlight cards across SANDRINO pages.
 */
export const NavyPhotoBackdrop: React.FC<NavyPhotoBackdropProps> = ({
  imageKey,
  alt = '',
  opacityClassName = 'opacity-30',
}) => (
  <div className="absolute inset-0 z-0 pointer-events-none select-none" aria-hidden="true">
    <img
      src={resolveMediaUrl(imageKey)}
      alt={alt}
      referrerPolicy="no-referrer"
      decoding="async"
      className={`h-full w-full object-cover scale-[1.02] ${opacityClassName}`}
    />
    <div className="absolute inset-0 bg-gradient-to-b from-[#071024]/90 via-[#0B1730]/80 to-[#0B1730]/95" />
  </div>
);
