import React from 'react';

interface LogoProps {
  className?: string;
  withText?: boolean;
}

export const Logo = ({ className = '', withText = true }: LogoProps) => {
  return (
    <div className={`flex items-center gap-2 sm:gap-2.5 shrink-0 whitespace-nowrap ${className}`}>
      <div className="relative w-8 h-8 sm:w-9 sm:h-9 overflow-hidden rounded-full border border-brand-grey bg-brand-white shrink-0">
        <img 
          src="/assets/sandrino-logo.png" 
          alt="SANDRINO Logo"
          width={36}
          height={36}
          decoding="async"
          className="w-full h-full object-cover"
        />
      </div>
      {withText && (
        <span className="text-base sm:text-lg font-extrabold tracking-tight text-brand-navy whitespace-nowrap shrink-0">
          SANDRINO
        </span>
      )}
    </div>
  );
};
