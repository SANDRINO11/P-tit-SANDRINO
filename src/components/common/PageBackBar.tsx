import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Home } from 'lucide-react';

interface RouteMeta {
  label: string;
  fallback: string;
  parentLabel?: string;
}

function getRouteMeta(pathname: string): RouteMeta {
  if (pathname.startsWith('/shop/')) {
    return { label: 'Détail produit', fallback: '/shop', parentLabel: 'Boutique' };
  }
  if (pathname.startsWith('/services/')) {
    return { label: 'Détail service', fallback: '/services', parentLabel: 'Services' };
  }
  switch (pathname) {
    case '/about':
      return { label: 'À propos', fallback: '/' };
    case '/domains':
      return { label: 'Domaines', fallback: '/' };
    case '/shop':
      return { label: 'Boutique', fallback: '/' };
    case '/services':
      return { label: 'Services', fallback: '/' };
    case '/subscriptions':
      return { label: 'Abonnements', fallback: '/' };
    case '/checkout':
      return { label: 'Paiement', fallback: '/shop', parentLabel: 'Boutique' };
    case '/contact':
      return { label: 'Contact', fallback: '/' };
    case '/legal':
      return { label: 'Mentions légales', fallback: '/' };
    case '/login':
      return { label: 'Connexion', fallback: '/' };
    case '/register':
      return { label: 'Inscription', fallback: '/login', parentLabel: 'Connexion' };
    case '/reset-password':
      return { label: 'Mot de passe oublié', fallback: '/login', parentLabel: 'Connexion' };
    case '/dashboard':
      return { label: 'Espace Membre', fallback: '/' };
    case '/profile':
      return { label: 'Mon Profil', fallback: '/dashboard', parentLabel: 'Espace Membre' };
    case '/admin':
      return { label: 'Administration', fallback: '/dashboard', parentLabel: 'Espace Membre' };
    default:
      return { label: 'Page', fallback: '/' };
  }
}

export const PageBackBar: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  if (location.pathname === '/') {
    return null;
  }

  const meta = getRouteMeta(location.pathname);

  const handleBack = () => {
    const historyIdx =
      typeof window !== 'undefined' && window.history.state && typeof window.history.state.idx === 'number'
        ? window.history.state.idx
        : 0;

    if (historyIdx > 0) {
      navigate(-1);
    } else {
      navigate(meta.fallback);
    }
  };

  return (
    <div className="w-full bg-white/95 border-b border-brand-grey text-brand-navy">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-brand-grey hover:bg-brand-navy hover:text-white text-brand-navy text-xs font-bold transition-colors cursor-pointer shrink-0"
        >
          <ArrowLeft size={14} />
          <span>Retour</span>
        </button>

        <nav aria-label="Fil d'Ariane" className="flex items-center gap-1.5 text-xs text-brand-navy/60 overflow-x-auto whitespace-nowrap">
          <Link
            to="/"
            className="inline-flex items-center gap-1 hover:text-brand-green font-medium transition-colors"
          >
            <Home size={13} />
            <span>Accueil</span>
          </Link>

          {meta.parentLabel && (
            <>
              <ChevronRight size={13} className="text-brand-navy/30 shrink-0" />
              <Link
                to={meta.fallback}
                className="hover:text-brand-green font-medium transition-colors"
              >
                {meta.parentLabel}
              </Link>
            </>
          )}

          <ChevronRight size={13} className="text-brand-navy/30 shrink-0" />
          <span className="font-bold text-brand-navy">{meta.label}</span>
        </nav>
      </div>
    </div>
  );
};
