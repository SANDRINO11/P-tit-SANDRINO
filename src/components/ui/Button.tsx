import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const Button = ({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) => {
  const baseStyles = 'inline-flex items-center justify-center max-w-full min-w-0 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green disabled:pointer-events-none disabled:opacity-50 rounded-lg text-center';
  
  const variants = {
    primary: 'bg-brand-navy text-white hover:bg-brand-navy/90 shadow-sm',
    secondary: 'bg-brand-green text-white hover:bg-brand-green/90 shadow-sm',
    outline: 'border border-brand-navy bg-transparent text-brand-navy hover:bg-brand-grey',
    ghost: 'bg-transparent text-brand-navy hover:bg-brand-grey',
  };
  
  const sizes = {
    sm: 'min-h-9 py-1.5 px-3 text-xs',
    md: 'min-h-11 py-2.5 px-5 text-sm',
    lg: 'min-h-12 sm:min-h-14 py-3 px-6 sm:px-8 text-sm sm:text-base',
  };

  return (
    <button
      className={`${baseStyles} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};
