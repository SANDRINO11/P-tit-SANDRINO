import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, User, LogOut, ShieldCheck, Handshake, ShoppingBag } from 'lucide-react';
import { Logo } from '../common/Logo';
import { Button } from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import { useShopCart } from '../../context/ShopCartContext';

const navLinks = [
  { name: 'Accueil', mobileName: 'Accueil', href: '/' },
  { name: 'Boutique', mobileName: 'Boutique', href: '/shop' },
  { name: 'Services', mobileName: 'Services', href: '/services' },
  { name: 'Docs', mobileName: 'SANDRINO DOCS', href: '/docs' },
  { name: 'Blog', mobileName: 'Blog & Conseils', href: '/blog' },
  { name: 'Affiliation', mobileName: 'SANDRINO AFFILIATION', href: '/affiliation', isAffiliation: true },
  { name: 'À propos', mobileName: 'À propos', href: '/about' },
  { name: 'Contact', mobileName: 'Contact', href: '/contact' },
];

export const Header = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { user, profile, signOut } = useAuth();
  const { cartCount, favoritesCount, openDrawer } = useShopCart();
  const navigate = useNavigate();
  const location = useLocation();

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
    setIsMenuOpen(false);
  };

  const isActive = (href: string) => {
    if (href === '/') return location.pathname === '/';
    return location.pathname === href || location.pathname.startsWith(`${href}/`);
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-brand-grey bg-white/95 backdrop-blur-md text-brand-navy print:hidden">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 flex-nowrap">
        {/* Zone 1: Logo */}
        <Link to="/" className="flex items-center shrink-0 whitespace-nowrap">
          <Logo />
        </Link>

        {/* Zone 2: Navigation Links (Desktop — single horizontal row) */}
        <nav
          aria-label="Navigation principale"
          className="hidden lg:flex items-center justify-center gap-3 xl:gap-5 flex-nowrap min-w-0"
        >
          {navLinks.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                to={link.href}
                className={`inline-flex items-center gap-1.5 text-[12.5px] xl:text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                  active
                    ? 'text-brand-navy border-brand-green'
                    : 'text-brand-navy/70 border-transparent hover:text-brand-navy hover:border-brand-green/60'
                }`}
              >
                {link.isAffiliation && (
                  <Handshake size={14} className="text-brand-green shrink-0" aria-hidden="true" />
                )}
                <span>{link.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Actions (Cart, Auth, Admin, Socials, Mobile Toggle — uniform height single row) */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap">
          <button
            type="button"
            onClick={() => openDrawer(cartCount > 0 ? 'cart' : favoritesCount > 0 ? 'favorites' : 'cart')}
            aria-label="Ouvrir le panier et les favoris"
            title="Panier & Favoris"
            className="relative inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-brand-grey bg-white text-brand-navy hover:border-brand-green transition-colors cursor-pointer shrink-0"
          >
            <ShoppingBag size={15} />
            {(cartCount > 0 || favoritesCount > 0) && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-brand-green text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                {cartCount + favoritesCount}
              </span>
            )}
          </button>

          {user ? (
            <>
              {profile?.role === 'admin' && (
                <Link to="/admin" className="shrink-0 whitespace-nowrap" title="Espace Administration">
                  <span className="inline-flex h-8 sm:h-9 items-center gap-1.5 px-2.5 sm:px-3 rounded-lg bg-brand-navy text-white text-[11px] sm:text-xs font-bold hover:bg-brand-navy/90 transition-colors whitespace-nowrap shrink-0">
                    <ShieldCheck size={14} className="text-brand-green shrink-0" aria-hidden="true" />
                    <span>Admin</span>
                  </span>
                </Link>
              )}
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 group shrink-0 whitespace-nowrap"
                title={profile?.full_name ? `Espace Membre — ${profile.full_name}` : 'Mon Espace Membre'}
              >
                <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-brand-grey border border-brand-grey flex items-center justify-center text-brand-navy group-hover:border-brand-green transition-colors shrink-0">
                  <User size={15} />
                </div>
                <span className="hidden 2xl:inline text-xs font-bold text-brand-navy max-w-[120px] truncate whitespace-nowrap">
                  {profile?.full_name || 'Membre'}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="hidden sm:inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg text-brand-navy/50 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
                title="Déconnexion"
                aria-label="Déconnexion"
              >
                <LogOut size={15} />
              </button>
            </>
          ) : (
            <Link to="/login" className="shrink-0 whitespace-nowrap">
              <Button
                variant="outline"
                size="sm"
                className="px-2.5 sm:px-3.5 h-8 sm:h-9 text-[11px] sm:text-xs whitespace-nowrap shrink-0"
              >
                Connexion
              </Button>
            </Link>
          )}

          {/* WhatsApp Channel Link */}
          <a
            href="https://whatsapp.com/channel/0029VbEItqiIXnlrIqS4fv1x"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chaîne WhatsApp officielle de SANDRINO"
            title="Rejoindre notre chaîne WhatsApp"
            className="hidden sm:inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg bg-[#25D366] text-white shadow-sm transition-transform hover:scale-105 hover:bg-[#1ebe5d] shrink-0"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
              <path d="M12.03 2C6.51 2 2.02 6.48 2.02 12c0 1.77.46 3.5 1.34 5.02L2 22l5.12-1.34A9.96 9.96 0 0 0 12.03 22c5.51 0 9.99-4.48 9.99-10S17.54 2 12.03 2zm5.82 14.12c-.25.7-1.44 1.34-1.99 1.41-.51.07-1.15.1-1.86-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07s.77-2.18 1.04-2.48c.27-.3.6-.37.8-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.85 2.07.92 2.22.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.18-.32.4-.45.54-.15.15-.3.31-.13.61.17.3.77 1.27 1.66 2.06 1.14 1.02 2.11 1.34 2.41 1.49.3.15.48.13.65-.07.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.08.13.08.73-.17 1.43z" />
            </svg>
          </a>

          {/* Facebook Profile Link */}
          <a
            href="https://www.facebook.com/share/1f1z5FBzsL/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Profil Facebook officiel de SANDRINO"
            title="Suivre sur Facebook"
            className="hidden sm:inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg bg-[#1877F2] text-white shadow-sm transition-transform hover:scale-105 hover:bg-[#1565d8] shrink-0"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
              <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.09 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.88h2.78l-.44 2.91h-2.34V22c4.78-.76 8.43-4.92 8.43-9.94z" />
            </svg>
          </a>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-brand-grey bg-white text-brand-navy lg:hidden shrink-0 cursor-pointer"
            aria-label={isMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
          >
            {isMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation */}
      {isMenuOpen && (
        <div className="absolute top-full left-0 w-full bg-white border-b border-brand-grey shadow-xl lg:hidden max-h-[calc(100vh-4rem)] overflow-y-auto">
          <nav className="flex flex-col p-5 gap-3">
            {user && (
              <div className="mb-2 p-4 bg-brand-grey/70 rounded-2xl flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-white flex items-center justify-center text-brand-navy shrink-0">
                  <User size={20} />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-bold truncate">{profile?.full_name || 'Membre'}</span>
                  <span className="text-[11px] text-brand-navy/50 uppercase font-bold tracking-wider">
                    {profile?.role || 'Membre'}
                  </span>
                </div>
              </div>
            )}

            {navLinks.map((link) => (
              <Link
                key={link.href}
                to={link.href}
                onClick={() => setIsMenuOpen(false)}
                className={`flex items-center gap-2 text-base font-medium border-b border-brand-grey pb-2.5 last:border-0 ${
                  isActive(link.href) ? 'text-brand-green font-bold' : 'text-brand-navy'
                }`}
              >
                {link.isAffiliation && (
                  <Handshake size={17} className="text-brand-green shrink-0" />
                )}
                <span>{link.mobileName}</span>
              </Link>
            ))}

            <div className="pt-2 pb-2 border-b border-brand-grey">
              <div className="text-[10px] font-black uppercase tracking-wider text-brand-navy/45 mb-2">
                Outils &amp; Découverte
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Nouveautés', href: '/nouveautes' },
                  { label: 'Offres à la une', href: '/offres' },
                  { label: 'Outils gratuits', href: '/outils' },
                  { label: 'Idées business', href: '/idees-business' },
                  { label: 'Tests & Quiz', href: '/tests' },
                  { label: 'Convertisseur', href: '/convertisseur' },
                  { label: 'Événements', href: '/evenements' },
                  { label: 'Communauté', href: '/communaute' },
                ].map((item) => (
                  <Link
                    key={item.href}
                    to={item.href}
                    onClick={() => setIsMenuOpen(false)}
                    className="px-3 py-2 rounded-xl bg-brand-grey/60 text-xs font-bold text-brand-navy hover:text-brand-green"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1 pb-2 border-b border-brand-grey">
              <a
                href="https://whatsapp.com/channel/0029VbEItqiIXnlrIqS4fv1x"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsMenuOpen(false)}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#25D366] text-white text-xs font-bold"
              >
                Chaîne WhatsApp
              </a>
              <a
                href="https://www.facebook.com/share/1f1z5FBzsL/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIsMenuOpen(false)}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#1877F2] text-white text-xs font-bold"
              >
                Facebook
              </a>
            </div>

            {user ? (
              <>
                <Link
                  to="/dashboard"
                  onClick={() => setIsMenuOpen(false)}
                  className="text-base font-medium text-brand-navy border-b border-brand-grey pb-2.5"
                >
                  Mon Espace Membre
                </Link>
                {profile?.role === 'admin' && (
                  <Link
                    to="/admin"
                    onClick={() => setIsMenuOpen(false)}
                    className="w-full flex items-center justify-center gap-2 p-3.5 bg-brand-navy text-white rounded-2xl text-xs font-bold hover:bg-brand-navy/90 transition-colors"
                  >
                    <ShieldCheck size={16} className="text-brand-green" />
                    <span>Espace Administration</span>
                  </Link>
                )}
                <Button
                  variant="primary"
                  onClick={handleSignOut}
                  className="mt-1 bg-red-500 hover:bg-red-600 border-none"
                >
                  Déconnexion
                </Button>
              </>
            ) : (
              <Link to="/login" onClick={() => setIsMenuOpen(false)}>
                <Button variant="primary" className="w-full mt-1">
                  Connexion
                </Button>
              </Link>
            )}
          </nav>
        </div>
      )}
    </header>
  );
};
