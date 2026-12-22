import React, { useState } from 'react';
import { CheckCircle2, Mail, ArrowRight, Loader2 } from 'lucide-react';
import { retentionService } from '../../lib/retentionService';

interface NewsletterBarProps {
  compact?: boolean;
  title?: string;
  subtitle?: string;
  className?: string;
}

export const NewsletterBar: React.FC<NewsletterBarProps> = ({
  compact = false,
  title = 'Recevez nos astuces & nouveaux outils chaque semaine',
  subtitle = 'Un seul message utile par semaine : opportunités, nouveaux modèles et ressources gratuites. Zéro spam.',
  className = '',
}) => {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<'idle' | 'added' | 'exists' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await retentionService.subscribeNewsletter(cleanEmail, name.trim() || undefined);
      setStatus(res.added ? 'added' : 'exists');
      if (res.added) {
        setEmail('');
        setName('');
      }
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Inscription impossible pour le moment.');
    } finally {
      setLoading(false);
    }
  };

  if (status === 'added' || status === 'exists') {
    return (
      <div
        className={`rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-900 ${
          compact ? 'p-4' : 'p-6 sm:p-8'
        } flex items-center gap-3 ${className}`}
      >
        <CheckCircle2 size={22} className="text-brand-green shrink-0" />
        <div className="text-xs sm:text-sm font-semibold">
          {status === 'added'
            ? 'Merci ! Vous êtes bien inscrit à la lettre SANDRINO. Rendez-vous très vite pour la prochaine astuce.'
            : 'Cette adresse est déjà inscrite à la lettre SANDRINO. Merci pour votre fidélité !'}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-3xl border border-brand-grey bg-brand-navy text-white ${
        compact ? 'p-5 sm:p-6' : 'p-6 sm:p-10'
      } ${className}`}
    >
      <div
        className={`flex flex-col ${
          compact ? 'lg:flex-row lg:items-center lg:justify-between gap-4' : 'gap-6'
        }`}
      >
        <div className={compact ? 'max-w-md' : 'max-w-2xl'}>
          <div className="inline-flex items-center gap-2 text-emerald-400 text-[11px] font-bold uppercase tracking-[0.18em] mb-1.5">
            <Mail size={14} />
            Lettre hebdomadaire gratuite
          </div>
          <h3 className={`${compact ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'} font-black leading-tight`}>
            {title}
          </h3>
          {!compact && (
            <p className="text-xs sm:text-sm text-white/75 mt-2 leading-relaxed">{subtitle}</p>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className={`flex flex-col sm:flex-row gap-2.5 ${compact ? 'w-full lg:max-w-xl' : 'w-full max-w-2xl'}`}
        >
          {!compact && (
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Votre prénom (optionnel)"
              aria-label="Votre prénom"
              className="h-11 px-4 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/50 focus:outline-none focus:border-emerald-400 sm:w-48"
            />
          )}
          <input
            type="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (status === 'error') setStatus('idle');
            }}
            placeholder="Votre adresse e-mail"
            aria-label="Votre adresse e-mail"
            className="h-11 px-4 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/50 focus:outline-none focus:border-emerald-400 flex-1 min-w-0"
          />
          <button
            type="submit"
            disabled={loading}
            className="h-11 px-5 rounded-xl bg-brand-green hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors shrink-0 disabled:opacity-60 cursor-pointer"
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : <ArrowRight size={15} />}
            S&apos;inscrire
          </button>
        </form>
      </div>
      {status === 'error' && errorMsg && (
        <p className="text-xs text-red-300 font-semibold mt-2.5">{errorMsg}</p>
      )}
    </div>
  );
};
