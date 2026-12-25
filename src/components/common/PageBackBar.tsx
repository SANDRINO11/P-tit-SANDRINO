import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Home } from 'lucide-react';

interface RouteMeta {
  label: string;
  fallback: string;
  parentLabel?: string;
}

function getRouteMeta(pathname: string, search = ''): RouteMeta {
  if (pathname.startsWith('/shop/') || pathname.startsWith('/produit/') || pathname.startsWith('/boutique/')) {
    return { label: 'Détail produit', fallback: '/shop', parentLabel: 'Boutique' };
  }
  if (pathname.startsWith('/services/')) {
    return { label: 'Détail service', fallback: '/services', parentLabel: 'Services' };
  }
  if (pathname.startsWith('/blog/')) {
    return { label: 'Article', fallback: '/blog', parentLabel: 'Blog & Conseils' };
  }
  if (pathname.startsWith('/docs/creer/')) {
    return { label: 'Créer un document', fallback: '/docs/catalogue', parentLabel: 'Catalogue DOCS' };
  }
  if (pathname.startsWith('/docs/document/')) {
    return { label: 'Mon document', fallback: '/dashboard?tab=docs', parentLabel: 'Espace Membre' };
  }
  if (pathname === '/dashboard') {
    const tab = new URLSearchParams(search).get('tab');
    if (tab === 'vault') {
      return { label: 'Coffre-fort & Favoris', fallback: '/dashboard', parentLabel: 'Espace Membre' };
    }
    if (tab === 'paths') {
      return { label: 'Parcours 30 jours', fallback: '/dashboard', parentLabel: 'Espace Membre' };
    }
    if (tab === 'formations') {
      return { label: 'Mes Formations', fallback: '/dashboard', parentLabel: 'Espace Membre' };
    }
    if (tab === 'tests') {
      return { label: 'Historique de mes Tests', fallback: '/dashboard', parentLabel: 'Espace Membre' };
    }
    if (tab === 'idees') {
      return { label: 'Idées Business', fallback: '/dashboard', parentLabel: 'Espace Membre' };
    }
    if (tab === 'evenements') {
      return { label: 'Mes Événements', fallback: '/dashboard', parentLabel: 'Espace Membre' };
    }
    return { label: 'Espace Membre', fallback: '/' };
  }
  switch (pathname) {
    case '/about':
      return { label: 'À propos', fallback: '/' };
    case '/domains':
      return { label: 'Domaines', fallback: '/' };
    case '/shop':
    case '/boutique':
      return { label: 'Boutique', fallback: '/' };
    case '/services':
      return { label: 'Services', fallback: '/' };
    case '/docs':
      return { label: 'SANDRINO DOCS', fallback: '/' };
    case '/docs/catalogue':
      return { label: 'Catalogue DOCS', fallback: '/docs', parentLabel: 'SANDRINO DOCS' };
    case '/docs/assistant':
      return { label: 'Assistant IA DOCS', fallback: '/docs', parentLabel: 'SANDRINO DOCS' };
    case '/docs/parrainage':
      return { label: 'Parrainage', fallback: '/docs', parentLabel: 'SANDRINO DOCS' };
    case '/parrainage':
      return { label: 'Parrainage & Fidélité', fallback: '/' };
    case '/affiliation':
      return { label: 'SANDRINO AFFILIATION', fallback: '/' };
    case '/blog':
      return { label: 'Blog & Conseils', fallback: '/' };
    case '/outils':
      return { label: 'Outils gratuits', fallback: '/' };
    case '/communaute':
      return { label: 'Communauté & Astuces', fallback: '/' };
    case '/nouveautes':
      return { label: 'Nouveautés', fallback: '/' };
    case '/offres':
      return { label: 'Offres à la une', fallback: '/' };
    case '/idees-business':
      return { label: 'Idées Business', fallback: '/' };
    case '/tests':
      return { label: 'Tests & Évaluations', fallback: '/' };
    case '/convertisseur':
      return { label: 'Convertisseur de devises', fallback: '/' };
    case '/evenements':
      return { label: 'Événements & Webinaires', fallback: '/' };
    case '/subscriptions':
    case '/abonnements':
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
    case '/profile':
      return { label: 'Mon Profil', fallback: '/dashboard', parentLabel: 'Espace Membre' };
    case '/admin':
      return { label: 'Administration', fallback: '/dashboard', parentLabel: 'Espace Membre' };
    default:
      return { label: 'Retour', fallback: '/' };
  }
}

export const PageBackBar: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  if (location.pathname === '/') {
    return null;
  }

  const meta = getRouteMeta(location.pathname, location.search);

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
    <div className="w-full bg-white/95 border-b border-brand-grey text-brand-navy print:hidden">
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
