import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu, X, User, LogOut, ShieldCheck, Handshake } from 'lucide-react';
import { Logo } from '../common/Logo';
import { Button } from '../ui/Button';
import { useAuth } from '../../context/AuthContext';

const navLinks = [
  { name: 'Accueil', href: '/' },
  { name: 'À propos', href: '/about' },
  { name: 'Domaines', href: '/domains' },
  { name: 'Boutique', href: '/shop' },
  { name: 'Services', href: '/services' },
  { name: 'SANDRINO DOCS', href: '/docs' },
  { name: 'SANDRINO AFFILIATION', href: '/affiliation', isAffiliation: true },
  { name: 'Contact', href: '/contact' },
];

export const Header = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
    setIsMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-brand-grey bg-white/80 backdrop-blur-md text-brand-navy">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-2 sm:gap-6 px-4 sm:px-6">
        {/* Zone 1: Logo */}
        <Link to="/" className="flex items-center gap-2 sm:gap-3 shrink-0">
          <Logo />
        </Link>

        {/* Zone 2: Navigation Links (Desktop) */}
        <nav className="hidden lg:flex items-center gap-2.5 xl:gap-4">
          {navLinks.map((link) => (
            <Link
              key={link.name}
              to={link.href}
              className="inline-flex items-center gap-1.5 text-[12px] xl:text-[13px] font-medium text-brand-navy/70 transition-colors hover:text-brand-navy hover:underline decoration-brand-green decoration-2 underline-offset-4 whitespace-nowrap shrink-0"
            >
              {link.isAffiliation && (
                <Handshake size={15} className="text-brand-green shrink-0" />
              )}
              <span>{link.name}</span>
            </Link>
          ))}
        </nav>

        {/* Zone 3: Primary Action / User Profile + Chaîne WhatsApp + Menu */}
        <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
          {user ? (
            <div className="flex items-center gap-2 sm:gap-3">
              {profile?.role === 'admin' && (
                <Link to="/admin">
                  <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-brand-navy text-white text-[11px] sm:text-xs font-bold hover:bg-brand-navy/90 transition-colors whitespace-nowrap">
                    <ShieldCheck size={14} className="text-brand-green shrink-0" />
                    <span className="sm:hidden">Admin</span>
                    <span className="hidden sm:inline">Administration</span>
                  </span>
                </Link>
              )}
              <Link to="/dashboard" className="flex items-center gap-2 group" title="Mon Espace Membre">
                <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-brand-grey border border-brand-grey flex items-center justify-center text-brand-navy group-hover:border-brand-green transition-colors">
                  <User size={17} />
                </div>
                <div className="hidden sm:flex flex-col">
                  <span className="text-xs font-bold leading-none">{profile?.full_name || 'Membre'}</span>
                  <span className="text-[10px] text-brand-navy/40 uppercase font-black tracking-widest">{profile?.role || 'Membre'}</span>
                </div>
              </Link>
              <button 
                onClick={handleSignOut}
                className="hidden sm:inline-flex p-2 text-brand-navy/40 hover:text-red-500 transition-colors"
                title="Déconnexion"
              >
                <LogOut size={18} />
              </button>
            </div>
          ) : (
            <div className="flex items-center">
              <Link to="/login">
                <Button variant="outline" size="sm" className="px-3 sm:px-4 h-9 sm:h-10 text-xs sm:text-sm whitespace-nowrap">
                  Connexion
                </Button>
              </Link>
            </div>
          )}

          {/* WhatsApp Channel Link next to Menu */}
          <a
            href="https://whatsapp.com/channel/0029VbEItqiIXnlrIqS4fv1x"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chaîne WhatsApp officielle de SANDRINO"
            title="Rejoindre notre chaîne WhatsApp"
            className="inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg bg-[#25D366] text-white shadow-sm transition-transform hover:scale-105 hover:bg-[#1ebe5d] shrink-0"
          >
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path d="M12.03 2C6.51 2 2.02 6.48 2.02 12c0 1.77.46 3.5 1.34 5.02L2 22l5.12-1.34A9.96 9.96 0 0 0 12.03 22c5.51 0 9.99-4.48 9.99-10S17.54 2 12.03 2zm5.82 14.12c-.25.7-1.44 1.34-1.99 1.41-.51.07-1.15.1-1.86-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07s.77-2.18 1.04-2.48c.27-.3.6-.37.8-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.85 2.07.92 2.22.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.18-.32.4-.45.54-.15.15-.3.31-.13.61.17.3.77 1.27 1.66 2.06 1.14 1.02 2.11 1.34 2.41 1.49.3.15.48.13.65-.07.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.08.13.08.73-.17 1.43z" />
            </svg>
          </a>
          
          {/* Mobile Menu Toggle */}
          <button
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className="inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-brand-grey lg:hidden shrink-0"
            aria-label={isMenuOpen ? "Fermer le menu" : "Ouvrir le menu"}
          >
            {isMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation */}
      {isMenuOpen && (
        <div className="absolute top-full left-0 w-full bg-white border-b border-brand-grey lg:hidden animate-in fade-in slide-in-from-top-4 duration-200">
          <nav className="flex flex-col p-6 gap-4">
            {user && (
               <div className="mb-4 p-4 bg-brand-grey rounded-2xl flex items-center gap-4">
                  <div className="h-12 w-12 rounded-full bg-white flex items-center justify-center text-brand-navy">
                    <User size={24} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-sm font-bold">{profile?.full_name || 'Membre'}</span>
                    <span className="text-[10px] text-brand-navy/40 uppercase font-black tracking-widest">{profile?.role || 'Membre'}</span>
                  </div>
               </div>
            )}
            
            {navLinks.map((link) => (
              <Link
                key={link.name}
                to={link.href}
                onClick={() => setIsMenuOpen(false)}
                className="flex items-center gap-2 text-base font-medium text-brand-navy border-b border-brand-grey pb-2 last:border-0"
              >
                {link.isAffiliation && (
                  <Handshake size={17} className="text-brand-green shrink-0" />
                )}
                <span>{link.name}</span>
              </Link>
            ))}

            <a
              href="https://whatsapp.com/channel/0029VbEItqiIXnlrIqS4fv1x"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsMenuOpen(false)}
              className="flex items-center gap-2.5 text-base font-semibold text-[#169C4B] border-b border-brand-grey pb-2"
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="h-4 w-4 shrink-0"
                aria-hidden="true"
              >
                <path d="M12.03 2C6.51 2 2.02 6.48 2.02 12c0 1.77.46 3.5 1.34 5.02L2 22l5.12-1.34A9.96 9.96 0 0 0 12.03 22c5.51 0 9.99-4.48 9.99-10S17.54 2 12.03 2zm5.82 14.12c-.25.7-1.44 1.34-1.99 1.41-.51.07-1.15.1-1.86-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07s.77-2.18 1.04-2.48c.27-.3.6-.37.8-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.85 2.07.92 2.22.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.18-.32.4-.45.54-.15.15-.3.31-.13.61.17.3.77 1.27 1.66 2.06 1.14 1.02 2.11 1.34 2.41 1.49.3.15.48.13.65-.07.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.08.13.08.73-.17 1.43z" />
              </svg>
              <span>Chaîne WhatsApp SANDRINO</span>
            </a>

            {user ? (
              <>
                <Link to="/dashboard" onClick={() => setIsMenuOpen(false)} className="text-base font-medium text-brand-navy border-b border-brand-grey pb-2">
                  Mon Espace Membre
                </Link>
                {profile?.role === 'admin' && (
                  <Link
                    to="/admin"
                    onClick={() => setIsMenuOpen(false)}
                    className="w-full flex items-center justify-between p-3.5 bg-brand-navy text-white rounded-2xl text-xs font-bold hover:bg-brand-navy/90 transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck size={16} className="text-brand-green" />
                      <span>Espace Administration</span>
                    </div>
                  </Link>
                )}
                <Button variant="primary" onClick={handleSignOut} className="mt-2 bg-red-500 hover:bg-red-600 border-none">
                  Déconnexion
                </Button>
              </>
            ) : (
              <Link to="/login" onClick={() => setIsMenuOpen(false)}>
                <Button variant="primary" className="w-full mt-2">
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
