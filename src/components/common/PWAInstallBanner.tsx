import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

const DISMISS_KEY = 'sandrino_pwa_banner_dismissed';

export const PWAInstallBanner: React.FC = () => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (isInstalled || !isInstallable || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 max-w-xs w-[calc(100%-2rem)] rounded-2xl bg-brand-navy text-white p-4 shadow-2xl border border-white/10 flex items-center gap-3">
      <img
        src="/pwa-192x192.png"
        alt="SANDRINO"
        className="h-10 w-10 rounded-xl shrink-0 border border-white/15"
      />
      <div className="min-w-0 flex-1">
        <div className="text-xs font-black uppercase tracking-wide truncate">
          Installer SANDRINO
        </div>
        <div className="text-[11px] text-slate-300 leading-snug">
          Accès rapide depuis votre écran d&apos;accueil.
        </div>
        <button
          type="button"
          onClick={() => void install()}
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-brand-green px-3 py-1.5 text-[11px] font-black text-white hover:bg-emerald-600 transition-colors cursor-pointer"
        >
          <Download size={12} aria-hidden="true" />
          Installer
        </button>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Fermer la suggestion d'installation"
        className="self-start p-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
      >
        <X size={15} />
      </button>
    </div>
  );
};
