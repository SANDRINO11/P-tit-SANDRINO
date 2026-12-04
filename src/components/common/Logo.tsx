import React from 'react';

interface LogoProps {
  className?: string;
  withText?: boolean;
}

export const Logo = ({ className = '', withText = true }: LogoProps) => {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div className="relative w-10 h-10 overflow-hidden rounded-full border border-brand-grey bg-brand-white shrink-0">
        <img 
          src="/assets/sandrino-logo.png" 
          alt="SANDRINO Logo"
          width={40}
          height={40}
          decoding="async"
          className="w-full h-full object-cover"
        />
      </div>
      {withText && (
        <span className="text-xl font-bold tracking-tight text-brand-navy">
          SANDRINO
        </span>
      )}
    </div>
  );
};
