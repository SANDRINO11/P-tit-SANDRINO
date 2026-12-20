import React, { useState } from 'react';
import { Download, Monitor, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'footer' | 'mobile';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'footer',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const buttonClasses =
    variant === 'mobile'
      ? `w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-brand-navy text-white text-xs font-bold hover:bg-brand-green transition-colors cursor-pointer ${className}`
      : `inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-brand-navy text-white hover:bg-brand-green transition-colors text-xs font-bold cursor-pointer ${className}`;

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClasses}>
        <Download size={15} className="shrink-0" aria-hidden="true" />
        <span>Installer l&apos;application</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-6 sm:p-7 shadow-2xl border border-brand-grey text-brand-navy space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="Icône SANDRINO"
                  className="h-12 w-12 rounded-2xl border border-brand-grey shrink-0"
                />
                <div>
                  <h3 id="pwa-install-title" className="text-base sm:text-lg font-black uppercase tracking-tight">
                    Installer SANDRINO
                  </h3>
                  <p className="text-xs text-brand-navy/60">
                    Accédez à la plateforme comme une application mobile.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fermer"
                className="p-1.5 rounded-lg text-brand-navy/50 hover:text-brand-navy hover:bg-brand-grey transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 rounded-2xl bg-brand-grey/60 p-4 text-xs sm:text-sm text-brand-navy/85 leading-relaxed">
                <div className="flex items-center gap-2 font-black text-brand-navy uppercase text-xs tracking-wide">
                  <Smartphone size={15} className="text-brand-green shrink-0" />
                  Sur iPhone / iPad (Safari)
                </div>
                <ol className="list-decimal pl-5 space-y-2">
                  <li>
                    Appuyez sur le bouton{' '}
                    <span className="inline-flex items-center gap-1 font-bold text-brand-navy">
                      <Share size={13} aria-hidden="true" /> Partager
                    </span>{' '}
                    en bas de Safari.
                  </li>
                  <li>
                    Faites défiler et choisissez{' '}
                    <strong className="text-brand-navy">Sur l&apos;écran d&apos;accueil</strong>.
                  </li>
                  <li>
                    Appuyez sur <strong className="text-brand-navy">Ajouter</strong> en haut à droite.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-xs sm:text-sm text-brand-navy/80 leading-relaxed">
                <div className="rounded-2xl bg-brand-grey/60 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 font-black text-brand-navy uppercase text-[11px] tracking-wide">
                    <Smartphone size={14} className="text-brand-green shrink-0" />
                    Sur Android (Chrome)
                  </div>
                  <p>
                    Ouvrez le menu <strong>⋮</strong> en haut à droite puis appuyez sur{' '}
                    <strong>Installer l&apos;application</strong> ou{' '}
                    <strong>Ajouter à l&apos;écran d&apos;accueil</strong>.
                  </p>
                </div>

                <div className="rounded-2xl bg-brand-grey/60 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 font-black text-brand-navy uppercase text-[11px] tracking-wide">
                    <Share size={14} className="text-brand-green shrink-0" />
                    Sur iPhone / iPad (Safari)
                  </div>
                  <p>
                    Appuyez sur <strong>Partager</strong> puis sur{' '}
                    <strong>Sur l&apos;écran d&apos;accueil</strong> et confirmez avec{' '}
                    <strong>Ajouter</strong>.
                  </p>
                </div>

                <div className="rounded-2xl bg-brand-grey/60 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 font-black text-brand-navy uppercase text-[11px] tracking-wide">
                    <Monitor size={14} className="text-brand-green shrink-0" />
                    Sur ordinateur (Chrome / Edge)
                  </div>
                  <p>
                    Cliquez sur l&apos;icône d&apos;installation située à droite dans la barre
                    d&apos;adresse du navigateur.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full rounded-2xl bg-brand-navy py-3 text-xs font-black uppercase tracking-wider text-white hover:bg-brand-green transition-colors cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
};
