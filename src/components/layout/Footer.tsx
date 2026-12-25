import { Link } from 'react-router-dom';
import { Logo } from '../common/Logo';
import { NewsletterBar } from '../common/NewsletterBar';

export const Footer = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="w-full border-t border-brand-grey bg-brand-white py-16 print:hidden">
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-4 lg:gap-8">
          {/* Brand Info */}
          <div className="lg:col-span-1">
            <Logo className="mb-6" />
            <p className="text-sm leading-relaxed text-brand-navy/70 mb-5">
              SANDRINO est une plateforme dédiée à l'apprentissage, à l'entrepreneuriat et au développement personnel. Transformez vos ambitions en résultats réels.
            </p>
            <div className="flex flex-col sm:flex-row lg:flex-col items-start gap-2.5">
              <a
                href="https://whatsapp.com/channel/0029VbEItqiIXnlrIqS4fv1x"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#25D366]/12 text-[#169C4B] hover:bg-[#25D366] hover:text-white transition-colors text-xs font-bold"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                >
                  <path d="M12.03 2C6.51 2 2.02 6.48 2.02 12c0 1.77.46 3.5 1.34 5.02L2 22l5.12-1.34A9.96 9.96 0 0 0 12.03 22c5.51 0 9.99-4.48 9.99-10S17.54 2 12.03 2zm5.82 14.12c-.25.7-1.44 1.34-1.99 1.41-.51.07-1.15.1-1.86-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07s.77-2.18 1.04-2.48c.27-.3.6-.37.8-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.85 2.07.92 2.22.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.18-.32.4-.45.54-.15.15-.3.31-.13.61.17.3.77 1.27 1.66 2.06 1.14 1.02 2.11 1.34 2.41 1.49.3.15.48.13.65-.07.18-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.08.13.08.73-.17 1.43z" />
                </svg>
                <span>Rejoindre la chaîne WhatsApp</span>
              </a>

              <a
                href="https://www.facebook.com/share/1f1z5FBzsL/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#1877F2]/12 text-[#1877F2] hover:bg-[#1877F2] hover:text-white transition-colors text-xs font-bold"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                >
                  <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.09 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.88h2.78l-.44 2.91h-2.34V22c4.78-.76 8.43-4.92 8.43-9.94z" />
                </svg>
                <span>Suivre sur Facebook</span>
              </a>
            </div>
          </div>

          {/* Quick Links Placeholder */}
          <div>
            <h3 className="mb-6 text-sm font-bold uppercase tracking-wider text-brand-navy">Plateforme</h3>
            <ul className="space-y-4 text-sm text-brand-navy/70">
              <li><Link to="/" className="hover:text-brand-green transition-colors">Accueil</Link></li>
              <li><Link to="/about" className="hover:text-brand-green transition-colors">À propos</Link></li>
              <li><Link to="/domains" className="hover:text-brand-green transition-colors">Domaines</Link></li>
              <li><Link to="/blog" className="hover:text-brand-green transition-colors">Blog &amp; Conseils</Link></li>
              <li><Link to="/nouveautes" className="hover:text-brand-green transition-colors">Tableau des nouveautés</Link></li>
              <li><Link to="/offres" className="hover:text-brand-green transition-colors">Offres à la une</Link></li>
              <li><Link to="/outils" className="hover:text-brand-green transition-colors">Outils gratuits</Link></li>
              <li><Link to="/idees-business" className="hover:text-brand-green transition-colors">Idées business</Link></li>
              <li><Link to="/tests" className="hover:text-brand-green transition-colors">Tests &amp; évaluations</Link></li>
              <li><Link to="/convertisseur" className="hover:text-brand-green transition-colors">Convertisseur de devises</Link></li>
              <li><Link to="/evenements" className="hover:text-brand-green transition-colors">Événements &amp; webinaires</Link></li>
              <li><Link to="/communaute" className="hover:text-brand-green transition-colors">Communauté &amp; Astuces</Link></li>
              <li><Link to="/contact" className="hover:text-brand-green transition-colors">Contact</Link></li>
            </ul>
          </div>

          {/* Business Links */}
          <div>
            <h3 className="mb-6 text-sm font-bold uppercase tracking-wider text-brand-navy">Business</h3>
            <ul className="space-y-4 text-sm text-brand-navy/70">
              <li><Link to="/shop" className="hover:text-brand-green transition-colors">Boutique</Link></li>
              <li><Link to="/services" className="hover:text-brand-green transition-colors">Services</Link></li>
              <li><Link to="/docs" className="hover:text-brand-green transition-colors">SANDRINO DOCS</Link></li>
              <li><Link to="/subscriptions" className="hover:text-brand-green transition-colors">Formules &amp; Crédits DOCS</Link></li>
              <li><Link to="/affiliation" className="hover:text-brand-green transition-colors">SANDRINO AFFILIATION</Link></li>
              <li><Link to="/parrainage" className="hover:text-brand-green transition-colors">Parrainage &amp; Fidélité</Link></li>
              <li><Link to="/contact" className="hover:text-brand-green transition-colors">Demander un devis</Link></li>
            </ul>
          </div>

          {/* Legal Placeholder */}
          <div>
            <h3 className="mb-6 text-sm font-bold uppercase tracking-wider text-brand-navy">Légal</h3>
            <ul className="space-y-4 text-sm text-brand-navy/70">
              <li><Link to="/legal#mentions" className="hover:text-brand-green transition-colors">Mentions légales</Link></li>
              <li><Link to="/legal#confidentialite" className="hover:text-brand-green transition-colors">Confidentialité</Link></li>
              <li><Link to="/contact" className="hover:text-brand-green transition-colors">Contact</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-14">
          <NewsletterBar compact title="1 astuce utile par semaine, zéro spam" />
        </div>

        <div className="mt-10 border-t border-brand-grey pt-8 flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-xs text-brand-navy/50">
            © {currentYear} SANDRINO par Pétit SANDRINO. Tous droits réservés.
          </p>
          <div className="flex gap-6 text-xs text-brand-navy/50">
            <span>Développé avec excellence</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
