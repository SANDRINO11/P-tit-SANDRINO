import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { 
  supportService, 
  SUPPORT_CATEGORIES, 
  SupportCategory, 
  CommunicationSettings,
  DEFAULT_COMMUNICATION_SETTINGS 
} from '../lib/supportService';
import { Button } from '../components/ui/Button';
import { PageBanner } from '../components/ui/PageBanner';
import { 
  Mail, 
  MessageSquare, 
  Send, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  Phone, 
  Lock,
  ShieldCheck,
  ChevronRight,
  ExternalLink,
  Loader2,
  Handshake,
  ArrowRight,
} from 'lucide-react';

const HIDDEN_ADMIN_EMAIL = 'petitsandrino1@gmail.com';

export const Contact = () => {
  const { user, profile } = useAuth();

  // Form state
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [email, setEmail] = useState(
    user?.email && user.email.toLowerCase() !== HIDDEN_ADMIN_EMAIL ? user.email : ''
  );
  const [phone, setPhone] = useState(profile?.phone || '');
  const [category, setCategory] = useState<SupportCategory>("Demande d'information");
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [websiteTrap, setWebsiteTrap] = useState('');

  // Status & communication settings
  const [settings, setSettings] = useState<CommunicationSettings>(DEFAULT_COMMUNICATION_SETTINGS);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedTicketNumber, setSubmittedTicketNumber] = useState<string | null>(null);

  // Load communication settings (WhatsApp number, etc.)
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const commSettings = await supportService.getSettings();
        setSettings(commSettings);
      } catch (e) {
        console.warn('Using default communication settings:', e);
      }
    };
    loadSettings();
  }, []);

  // Pre-fill user profile if logged in (sans jamais pré-remplir l'e-mail confidentiel d'administration)
  useEffect(() => {
    if (profile?.full_name && !fullName) {
      setFullName(profile.full_name);
    }
    if (user?.email && user.email.toLowerCase() !== HIDDEN_ADMIN_EMAIL && !email) {
      setEmail(user.email);
    }
    if (profile?.phone && !phone) {
      setPhone(profile.phone);
    }
  }, [profile, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    // Validation
    if (!fullName.trim()) {
      setErrorMsg('Veuillez renseigner votre nom complet.');
      return;
    }

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Veuillez renseigner une adresse e-mail valide pour que nous puissions vous répondre.');
      return;
    }

    if (!subject.trim()) {
      setErrorMsg('Veuillez préciser le sujet de votre demande.');
      return;
    }

    if (!message.trim() || message.trim().length < 10) {
      setErrorMsg('Veuillez détailler votre message (au moins 10 caractères).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await supportService.createTicket({
        senderName: fullName,
        senderEmail: email,
        senderPhone: phone || undefined,
        category,
        subject,
        message,
        userId: user?.id || null,
        website: websiteTrap,
      });

      setSubmittedTicketNumber(res.ticket.ticketNumber);
      setSubject('');
      setMessage('');
    } catch (err: any) {
      setErrorMsg(err.message || "Une erreur est survenue lors de l'enregistrement de votre demande.");
    } finally {
      setSubmitting(false);
    }
  };

  const getCleanWhatsAppLink = (): string | null => {
    const rawNumber = String(settings.whatsappNumber || '').replace(/[^0-9]/g, '');
    if (rawNumber.length < 8 || rawNumber.length > 15) {
      return null;
    }
    const defaultText = encodeURIComponent(
      `Bonjour SANDRINO, je vous contacte depuis le site officiel pour une demande d'information.`
    );
    return `https://wa.me/${rawNumber}?text=${defaultText}`;
  };

  const cleanWhatsAppUrl = getCleanWhatsAppLink();
  const rawSupportEmail = String(settings.supportEmail || '').trim();
  const safeSupportEmail =
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawSupportEmail) &&
    rawSupportEmail.toLowerCase() !== HIDDEN_ADMIN_EMAIL
      ? rawSupportEmail
      : 'contact@sandrino.tg';

  return (
    <div className="min-h-screen bg-brand-white text-brand-navy">
      <PageBanner
        image="service_web_consulting"
        imageAlt="Centre de communication officiel SANDRINO"
        kicker={
          <>
            <MessageSquare size={14} />
            Centre de communication sécurisé
          </>
        }
        title={
          <>
            CONTACTEZ <span className="text-emerald-400">SANDRINO</span>
          </>
        }
        subtitle="Une question, une demande ou besoin d'informations ? Contactez-nous via ce canal protégé et recevez une réponse directe de notre équipe."
        footerMeta={
          <>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-emerald-400" />
              Protection anti-spam active
            </span>
            <span className="text-white/25" aria-hidden="true">·</span>
            <span>Confidentialité &amp; suivi de dossier</span>
          </>
        }
      />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-12 pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Main Contact Form (8 cols on large) */}
          <div className="lg:col-span-7">
            <div className="bg-white p-8 sm:p-10 rounded-3xl border border-brand-grey shadow-sm">
              <h2 className="text-xl font-bold uppercase tracking-tight text-brand-navy mb-2">
                Envoyer une demande écrite
              </h2>
              <p className="text-xs text-brand-navy/60 mb-8">
                Toutes les demandes sont traitées personnellement par l'administration SANDRINO.
              </p>

              {submittedTicketNumber ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="p-8 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-4"
                >
                  <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-sm">
                    <CheckCircle2 size={36} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-emerald-950">
                      Demande enregistrée avec succès
                    </h3>
                    <p className="text-sm text-emerald-800 font-medium mt-1">
                      « Votre demande a bien été envoyée. Nous vous répondrons dès que possible. »
                    </p>
                  </div>

                  <div className="p-4 bg-white rounded-xl border border-emerald-200 inline-block text-left text-xs text-brand-navy max-w-md w-full">
                    <div className="flex items-center justify-between border-b border-emerald-100 pb-2 mb-2">
                      <span className="text-brand-navy/60 font-medium">Référence dossier :</span>
                      <strong className="text-brand-navy font-mono text-sm">{submittedTicketNumber}</strong>
                    </div>
                    <p className="text-[11px] text-brand-navy/70">
                      {user ? (
                        <>Vous pouvez suivre les réponses et l'avancement de votre dossier directement dans la rubrique <strong>Assistance</strong> de votre espace personnel.</>
                      ) : (
                        <>Conservez cette référence. Une réponse sera apportée à l'adresse <strong>{email}</strong> dans les meilleurs délais.</>
                      )}
                    </p>
                  </div>

                  <div className="pt-2">
                    <button
                      onClick={() => setSubmittedTicketNumber(null)}
                      className="text-xs font-bold text-brand-green hover:underline"
                    >
                      Envoyer un autre message
                    </button>
                  </div>
                </motion.div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-6">
                  {/* Champ anti-bot invisible */}
                  <div className="hidden" aria-hidden="true">
                    <label htmlFor="contact-website-field">Site web</label>
                    <input
                      id="contact-website-field"
                      type="text"
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      value={websiteTrap}
                      onChange={(e) => setWebsiteTrap(e.target.value)}
                    />
                  </div>
                  {errorMsg && (
                    <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-3">
                      <AlertCircle size={16} className="shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-2">
                        Nom complet <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ex: Pétit SANDRINO"
                        required
                        className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-2">
                        Adresse e-mail <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Ex: exemple@email.com"
                        required
                        className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-2">
                        Numéro de téléphone (optionnel)
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Ex: +22892395727"
                        className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-2">
                        Catégorie de la demande <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as SupportCategory)}
                        className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none transition-all"
                      >
                        {(settings.categories?.length ? settings.categories : SUPPORT_CATEGORIES).map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-2">
                      Sujet de votre demande <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Ex: Demande d'information sur vos domaines"
                      required
                      className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-brand-navy/70 mb-2">
                      Votre message <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      rows={5}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Décrivez précisément votre demande ou la question que vous souhaitez poser..."
                      required
                      className="w-full px-4 py-3 rounded-2xl bg-brand-grey border border-brand-grey text-sm text-brand-navy focus:bg-white focus:border-brand-green focus:outline-none transition-all resize-y"
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={submitting}
                    variant="primary"
                    size="lg"
                    className="w-full rounded-2xl font-black text-sm uppercase tracking-wider"
                  >
                    {submitting ? (
                      <>
                        <Loader2 size={16} className="animate-spin mr-2" />
                        Enregistrement de votre demande...
                      </>
                    ) : (
                      <>
                        <Send size={16} className="mr-2" />
                        Envoyer ma demande
                      </>
                    )}
                  </Button>
                </form>
              )}
            </div>
          </div>

          {/* Sidebar Info & WhatsApp Fast Contact (5 cols on large) */}
          <div className="lg:col-span-5 space-y-6">
            
            {/* WhatsApp Contact Box */}
            <div className="bg-gradient-to-br from-[#0B1730] to-[#122347] text-white p-8 rounded-3xl shadow-sm border border-brand-navy/50 relative overflow-hidden">
              <div className="relative z-10 space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-500/30">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  Contact direct & instantané
                </div>

                <h3 className="text-2xl font-black uppercase tracking-tight text-white">
                  Échangez directement sur WhatsApp
                </h3>

                <p className="text-xs text-brand-grey/80 leading-relaxed">
                  Pour une réponse rapide concernant une commande, un paiement Mobile Money ou un projet sur mesure, échangez directement avec notre conseiller.
                </p>

                {settings.whatsappEnabled && cleanWhatsAppUrl ? (
                  <>
                    <div className="p-4 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/10 space-y-1">
                      <div className="text-[11px] text-brand-grey/60 uppercase font-black tracking-wider">
                        Numéro officiel configuré
                      </div>
                      <div className="text-lg font-mono font-bold text-brand-green">
                        {settings.whatsappNumber}
                      </div>
                    </div>

                    <a
                      href={cleanWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 py-4 px-6 rounded-2xl bg-[#25D366] text-white font-black text-xs uppercase tracking-wider hover:bg-[#20be5c] transition-all shadow-md"
                    >
                      <Phone size={16} />
                      NOUS CONTACTER SUR WHATSAPP
                      <ExternalLink size={14} />
                    </a>
                  </>
                ) : (
                  <div className="p-4 bg-white/10 rounded-2xl text-xs text-brand-grey/70 text-center">
                    Le canal WhatsApp n'est pas actif pour le moment. Veuillez utiliser le formulaire écrit ci-contre ou écrire à {safeSupportEmail}.
                  </div>
                )}

                <a
                  href="https://whatsapp.com/channel/0029VbEItqiIXnlrIqS4fv1x"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-2xl bg-white/10 border border-white/20 text-white font-bold text-xs uppercase tracking-wider hover:bg-white/20 transition-all"
                >
                  <span>Rejoindre notre chaîne WhatsApp</span>
                  <ExternalLink size={14} className="shrink-0" />
                </a>

                <a
                  href="https://www.facebook.com/share/1f1z5FBzsL/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-2xl bg-[#1877F2] text-white font-bold text-xs uppercase tracking-wider hover:bg-[#1565d8] transition-all shadow-md"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  >
                    <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.09 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.88h2.78l-.44 2.91h-2.34V22c4.78-.76 8.43-4.92 8.43-9.94z" />
                  </svg>
                  <span>Suivre notre profil Facebook</span>
                  <ExternalLink size={14} className="shrink-0" />
                </a>
              </div>
            </div>

            {/* Practical commitments & Security */}
            <div className="bg-white p-8 rounded-3xl border border-brand-grey shadow-sm space-y-6">
              <h4 className="text-sm font-bold uppercase tracking-wider text-brand-navy">
                Nos engagements de service &amp; sécurité
              </h4>

              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-brand-green/10 text-brand-green flex items-center justify-center shrink-0 mt-0.5">
                    <Clock size={16} />
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-brand-navy">Délai de réponse moyen</h5>
                    <p className="text-xs text-brand-navy/60 mt-0.5">
                      Prise en charge sous 24h ouvrées pour les demandes écrites.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-brand-navy/10 text-brand-navy flex items-center justify-center shrink-0 mt-0.5">
                    <ShieldCheck size={16} />
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-brand-navy">Confidentialité &amp; contrôle d&apos;accès</h5>
                    <p className="text-xs text-brand-navy/60 mt-0.5">
                      Vos demandes et pièces jointes sont strictement isolées par compte et protégées contre tout accès tiers.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                    <Lock size={16} />
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-brand-navy">Canal officiel vérifié &amp; anti-spam</h5>
                    <p className="text-xs text-brand-navy/60 mt-0.5">
                      Vérification automatique des messages, filtrage des abus et coordonnées officielles contrôlées par l&apos;administration.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-brand-green/10 text-brand-green flex items-center justify-center shrink-0 mt-0.5">
                    <Mail size={16} />
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-brand-navy">E-mail officiel vérifié</h5>
                    <a
                      href={`mailto:${safeSupportEmail}`}
                      className="text-xs text-brand-navy/70 hover:text-brand-green mt-0.5 font-mono inline-block break-all transition-colors"
                    >
                      {safeSupportEmail}
                    </a>
                  </div>
                </div>
              </div>

              {user && (
                <div className="pt-4 border-t border-brand-grey">
                  <div className="p-4 rounded-2xl bg-brand-grey text-xs space-y-2">
                    <div className="font-bold text-brand-navy">Déjà membre de SANDRINO ?</div>
                    <p className="text-brand-navy/70 leading-relaxed">
                      Accédez à votre historique d'échanges et discutez en direct avec l'administration depuis votre espace personnel.
                    </p>
                    <a
                      href="/dashboard"
                      className="inline-flex items-center gap-1.5 font-bold text-brand-green hover:underline mt-1"
                    >
                      Ouvrir mon espace assistance
                      <ChevronRight size={14} />
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* SANDRINO AFFILIATION Card */}
            <div className="bg-brand-navy text-white p-6 sm:p-7 rounded-3xl border border-emerald-500/30 shadow-sm space-y-4 overflow-hidden">
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-extrabold uppercase tracking-wider">
                <Handshake size={16} className="shrink-0" />
                SANDRINO AFFILIATION
              </div>
              <h4 className="text-lg font-black uppercase tracking-tight text-white">
                Devenez partenaire &amp; gagnez des commissions
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                Recommandez les produits, services et abonnements SANDRINO DOCS avec votre lien personnel et encaissez des commissions en FCFA.
              </p>
              <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 pt-1">
                <Link to="/affiliation" className="w-full sm:w-auto block min-w-0">
                  <Button variant="secondary" size="sm" className="w-full sm:w-auto rounded-xl text-xs sm:whitespace-nowrap">
                    Découvrir le programme
                    <ArrowRight size={14} className="ml-1.5 shrink-0" />
                  </Button>
                </Link>
                <Link to="/dashboard?tab=affiliation" className="w-full sm:w-auto block min-w-0">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full sm:w-auto rounded-xl text-xs border-white/25 text-white hover:bg-white/10 sm:whitespace-nowrap"
                  >
                    Mon espace affilié
                  </Button>
                </Link>
              </div>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
};
