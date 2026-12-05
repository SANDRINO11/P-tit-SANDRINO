import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { SESSION_EXPIRED_NOTICE_KEY, useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import {
  Mail,
  Lock,
  AlertCircle,
  Loader2,
  ChevronLeft,
  ArrowRight,
  ShieldCheck,
  LogOut,
  LayoutDashboard
} from 'lucide-react';
import { resolveMediaUrl } from '../lib/mediaAssets';

export const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    profile,
    loginWithCredentials,
    signOut,
  } = useAuth();

  const fromLoc = (location.state as any)?.from;
  const fromPath = fromLoc?.pathname
    ? `${fromLoc.pathname}${fromLoc.search || ''}`
    : undefined;

  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SESSION_EXPIRED_NOTICE_KEY) === '1') {
        setSessionExpiredNotice(true);
      }
    } catch {
      // ignore
    }
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSessionExpiredNotice(false);
    setLoading(true);

    try {
      const result = await loginWithCredentials(formData.email, formData.password);
      const target =
        fromPath && fromPath !== '/login'
          ? fromPath
          : result.profile.role === 'admin'
          ? '/admin'
          : '/dashboard';
      navigate(target, { replace: true });
    } catch (err: any) {
      setError(err?.message || 'Identifiants incorrects ou erreur de connexion.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-brand-navy pt-14 pb-20 px-6 flex items-center justify-center overflow-hidden">
      <div className="absolute inset-0 z-0 pointer-events-none select-none">
        <img
          src={resolveMediaUrl('hero_studio')}
          alt="Arrière-plan espace membre SANDRINO"
          decoding="async"
          className="h-full w-full object-cover opacity-25"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#071024]/90 via-[#0B1730]/82 to-[#071024]/95" />
      </div>

      <div className="relative z-10 max-w-md w-full">
        <Link to="/" className="inline-flex items-center gap-2 text-white/75 hover:text-emerald-400 font-bold text-xs uppercase tracking-widest mb-6 transition-colors">
          <ChevronLeft size={16} />
          Retour à l'accueil
        </Link>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-8 md:p-10 rounded-[2.5rem] shadow-2xl border border-white/15"
        >
          <div className="text-center mb-8">
            <span className="block text-[11px] font-bold uppercase tracking-[0.22em] text-brand-green mb-2">
              Espace Personnel SANDRINO
            </span>
            <h1 className="text-3xl font-black text-brand-navy mb-3 uppercase tracking-tight text-balance">
              Content de <span className="text-brand-green">vous revoir</span>
            </h1>
            <p className="text-sm text-brand-navy/65">
              Connectez-vous à votre espace membre ou administrateur SANDRINO.
            </p>
          </div>

          {user && profile && (
            <div className="mb-8 p-5 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-4">
              <div className="text-xs text-emerald-900">
                <span className="font-black uppercase tracking-wider text-brand-green block mb-1">
                  Session active
                </span>
                Vous êtes déjà connecté en tant que <strong>{profile.full_name}</strong> ({profile.email}).
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <Button
                  type="button"
                  onClick={() => navigate('/dashboard')}
                  variant="secondary"
                  size="sm"
                  className="flex-1 rounded-xl text-xs font-bold"
                >
                  <LayoutDashboard size={14} className="mr-1.5" />
                  Espace Membre
                </Button>
                {profile.role === 'admin' && (
                  <Button
                    type="button"
                    onClick={() => navigate('/admin')}
                    variant="primary"
                    size="sm"
                    className="flex-1 rounded-xl text-xs font-bold"
                  >
                    <ShieldCheck size={14} className="mr-1.5 text-brand-green" />
                    Admin
                  </Button>
                )}
              </div>
              <button
                type="button"
                onClick={() => signOut()}
                className="w-full py-2 text-xs font-bold text-red-600 hover:text-red-700 flex items-center justify-center gap-1.5"
              >
                <LogOut size={14} />
                Se déconnecter pour changer de compte
              </button>
            </div>
          )}

          {sessionExpiredNotice && !user && (
            <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3">
              <AlertCircle className="text-amber-600 shrink-0 mt-0.5" size={18} />
              <p className="text-xs text-amber-900 leading-relaxed font-medium">
                Votre session a expiré après 2 heures d&apos;absence. Veuillez vous reconnecter avec votre adresse e-mail et votre mot de passe.
              </p>
            </div>
          )}

          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-2xl flex items-start gap-3">
              <AlertCircle className="text-red-500 shrink-0 mt-0.5" size={18} />
              <p className="text-xs text-red-800 leading-relaxed font-medium">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <label className="text-xs font-black uppercase tracking-widest text-brand-navy/40 ml-1">
                Adresse E-mail
              </label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-navy/20" size={18} />
                <input
                  required
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="exemple@email.com"
                  className="w-full pl-12 pr-4 py-4 bg-brand-grey border-none rounded-2xl text-brand-navy focus:ring-2 focus:ring-brand-green/20 outline-none transition-all"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between ml-1">
                <label className="text-xs font-black uppercase tracking-widest text-brand-navy/40">
                  Mot de passe
                </label>
                <Link
                  to="/reset-password"
                  title="Récupérer mon accès"
                  className="text-[10px] font-black uppercase tracking-wider text-brand-green hover:underline"
                >
                  Oublié ?
                </Link>
              </div>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-navy/20" size={18} />
                <input
                  required
                  type="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  className="w-full pl-12 pr-4 py-4 bg-brand-grey border-none rounded-2xl text-brand-navy focus:ring-2 focus:ring-brand-green/20 outline-none transition-all"
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              variant="primary"
              size="lg"
              className="w-full h-14 rounded-2xl text-sm font-black uppercase tracking-widest shadow-xl"
            >
              {loading ? (
                <>
                  <Loader2 className="animate-spin mr-3" size={18} />
                  Connexion...
                </>
              ) : (
                <>
                  Se connecter
                  <ArrowRight size={18} className="ml-3" />
                </>
              )}
            </Button>
          </form>

          <div className="mt-8 pt-6 border-t border-brand-grey text-center">
            <p className="text-sm text-brand-navy/60 font-medium text-balance">
              Pas encore de compte ?{' '}
              <Link to="/register" className="text-brand-green font-bold hover:underline ml-1">
                S'inscrire gratuitement
              </Link>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
