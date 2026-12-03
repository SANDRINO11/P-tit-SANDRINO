import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import {
  getPendingReferralCode,
  normalizeReferralCodeInput,
  referralLoyaltyService,
  savePendingReferralCode,
} from '../lib/referralLoyaltyService';
import {
  User,
  Mail,
  Phone,
  Lock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ChevronLeft,
  Gift
} from 'lucide-react';
import { resolveMediaUrl } from '../lib/mediaAssets';

export const Register = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { registerMember } = useAuth();

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    referralCode: getPendingReferralCode() || '',
    acceptTerms: false
  });

  const [sponsorPreview, setSponsorPreview] = useState<{
    valid: boolean;
    code: string;
    sponsorDisplayName?: string;
    refereeBonusCredits?: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    const refFromUrl = searchParams.get('ref');
    const candidate = refFromUrl ? savePendingReferralCode(refFromUrl) : getPendingReferralCode();
    if (candidate) {
      setFormData((prev) => ({ ...prev, referralCode: candidate }));
      if (refFromUrl) {
        referralLoyaltyService.trackVisitCode(candidate).catch(() => {});
      }
      referralLoyaltyService.previewPublicProgram(candidate).then((data) => {
        if (data?.sponsorPreview?.valid) {
          setSponsorPreview({
            valid: true,
            code: data.sponsorPreview.code,
            sponsorDisplayName: data.sponsorPreview.sponsorDisplayName,
            refereeBonusCredits: data.referralConfig.enabled
              ? data.referralConfig.refereeBonusCredits
              : 0,
          });
        }
      });
    }
  }, [searchParams]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : name === 'referralCode' ? normalizeReferralCodeInput(value) : value
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (formData.password !== formData.confirmPassword) {
      setError('Les mots de passe ne correspondent pas.');
      return;
    }

    if (!formData.acceptTerms) {
      setError("Vous devez accepter les conditions d'utilisation.");
      return;
    }

    setLoading(true);

    try {
      const cleanRef = formData.referralCode ? normalizeReferralCodeInput(formData.referralCode) : undefined;
      if (cleanRef) {
        savePendingReferralCode(cleanRef);
      }
      const { needsEmailConfirmation } = await registerMember({
        fullName: formData.fullName,
        email: formData.email,
        phone: formData.phone,
        password: formData.password,
        referralCode: cleanRef,
      });

      if (needsEmailConfirmation) {
        setSuccessMessage(
          'Votre compte a été créé avec succès. Un e-mail de confirmation vous a été envoyé. Vous allez être redirigé vers la page de connexion.'
        );
        setTimeout(() => navigate('/login'), 2500);
      } else {
        setSuccessMessage(
          'Votre compte membre SANDRINO est prêt ! Redirection vers votre espace personnel...'
        );
        setTimeout(() => navigate('/dashboard'), 1200);
      }
    } catch (err: any) {
      setError(err?.message || "Une erreur est survenue lors de l'inscription.");
    } finally {
      setLoading(false);
    }
  };

  if (successMessage) {
    return (
      <div className="min-h-screen bg-brand-grey flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-md w-full bg-white p-10 rounded-[2.5rem] shadow-2xl text-center border border-brand-green/20"
        >
          <div className="h-20 w-20 bg-brand-green/10 rounded-full flex items-center justify-center mx-auto mb-8">
            <CheckCircle2 size={40} className="text-brand-green" />
          </div>
          <h2 className="text-2xl font-black text-brand-navy mb-4 uppercase">Compte créé !</h2>
          <p className="text-brand-navy/60 leading-relaxed mb-8">{successMessage}</p>
          <Loader2 className="animate-spin text-brand-green mx-auto" />
        </motion.div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-brand-navy pt-14 pb-20 px-6 overflow-hidden">
      <div className="absolute inset-0 z-0 pointer-events-none select-none">
        <img
          src={resolveMediaUrl('hero_learning')}
          alt="Arrière-plan inscription SANDRINO"
          decoding="async"
          className="h-full w-full object-cover opacity-25"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#071024]/90 via-[#0B1730]/82 to-[#071024]/95" />
      </div>

      <div className="relative z-10 mx-auto max-w-xl">
        <Link to="/" className="inline-flex items-center gap-2 text-white/75 hover:text-emerald-400 font-bold text-xs uppercase tracking-widest mb-6 transition-colors">
          <ChevronLeft size={16} />
          Retour à l'accueil
        </Link>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-8 md:p-12 rounded-[2.5rem] shadow-2xl border border-white/15"
        >
          <div className="text-center mb-8">
            <span className="block text-[11px] font-bold uppercase tracking-[0.22em] text-brand-green mb-2">
              Compte Membre Unique
            </span>
            <h1 className="text-3xl font-black text-brand-navy mb-3 uppercase tracking-tight">
              Rejoindre <span className="text-brand-green">SANDRINO</span>
            </h1>
            <p className="text-brand-navy/65">Créez votre compte membre en quelques secondes.</p>
          </div>

          {sponsorPreview && sponsorPreview.valid && (
            <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-3">
              <Gift className="text-brand-green shrink-0 mt-0.5" size={20} />
              <div className="text-xs text-brand-navy leading-relaxed">
                <p className="font-bold">
                  Invitation parrainée par {sponsorPreview.sponsorDisplayName || 'un membre'} ({sponsorPreview.code})
                </p>
                {typeof sponsorPreview.refereeBonusCredits === 'number' &&
                  sponsorPreview.refereeBonusCredits > 0 && (
                    <p className="text-brand-navy/70 mt-0.5">
                      +{sponsorPreview.refereeBonusCredits} crédit(s) bonus offerts dès validation de votre premier abonnement payant.
                    </p>
                  )}
              </div>
            </div>
          )}

          {error && (
            <div className="mb-8 p-4 bg-red-50 border border-red-100 rounded-2xl flex items-start gap-4">
              <AlertCircle className="text-red-500 shrink-0 mt-1" size={20} />
              <p className="text-xs text-red-800 leading-relaxed font-medium">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 gap-6">
              {/* Full Name */}
              <div className="space-y-2">
                <label className="text-xs font-black uppercase tracking-widest text-brand-navy/40 ml-1">
                  Nom Complet
                </label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-navy/20" size={18} />
                  <input
                    required
                    type="text"
                    name="fullName"
                    value={formData.fullName}
                    onChange={handleChange}
                    placeholder="Ex: Pétit SANDRINO"
                    className="w-full pl-12 pr-4 py-4 bg-brand-grey border-none rounded-2xl text-brand-navy focus:ring-2 focus:ring-brand-green/20 outline-none transition-all"
                  />
                </div>
              </div>

              {/* Email */}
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

              {/* Phone */}
              <div className="space-y-2">
                <label className="text-xs font-black uppercase tracking-widest text-brand-navy/40 ml-1">
                  Numéro de téléphone
                </label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-navy/20" size={18} />
                  <input
                    required
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="+22892395727"
                    className="w-full pl-12 pr-4 py-4 bg-brand-grey border-none rounded-2xl text-brand-navy focus:ring-2 focus:ring-brand-green/20 outline-none transition-all"
                  />
                </div>
              </div>

              {/* Referral Code (optional) */}
              <div className="space-y-2">
                <label className="text-xs font-black uppercase tracking-widest text-brand-navy/40 ml-1">
                  Code de parrainage (optionnel)
                </label>
                <div className="relative">
                  <Gift className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-navy/20" size={18} />
                  <input
                    type="text"
                    name="referralCode"
                    value={formData.referralCode}
                    onChange={handleChange}
                    placeholder="Ex: SND-JEAN-A1B2"
                    className="w-full pl-12 pr-4 py-4 bg-brand-grey border-none rounded-2xl text-brand-navy uppercase tracking-wider font-mono text-sm focus:ring-2 focus:ring-brand-green/20 outline-none transition-all"
                  />
                </div>
              </div>

              {/* Password */}
              <div className="space-y-2">
                <label className="text-xs font-black uppercase tracking-widest text-brand-navy/40 ml-1">
                  Mot de passe
                </label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-navy/20" size={18} />
                  <input
                    required
                    minLength={6}
                    type="password"
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="••••••••"
                    className="w-full pl-12 pr-4 py-4 bg-brand-grey border-none rounded-2xl text-brand-navy focus:ring-2 focus:ring-brand-green/20 outline-none transition-all"
                  />
                </div>
              </div>

              {/* Confirm Password */}
              <div className="space-y-2">
                <label className="text-xs font-black uppercase tracking-widest text-brand-navy/40 ml-1">
                  Confirmer
                </label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-navy/20" size={18} />
                  <input
                    required
                    minLength={6}
                    type="password"
                    name="confirmPassword"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    placeholder="••••••••"
                    className="w-full pl-12 pr-4 py-4 bg-brand-grey border-none rounded-2xl text-brand-navy focus:ring-2 focus:ring-brand-green/20 outline-none transition-all"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3 py-2">
              <input
                required
                type="checkbox"
                name="acceptTerms"
                checked={formData.acceptTerms}
                onChange={handleChange}
                id="acceptTerms"
                className="mt-1 h-4 w-4 rounded border-brand-grey text-brand-green focus:ring-brand-green"
              />
              <label htmlFor="acceptTerms" className="text-xs text-brand-navy/60 leading-relaxed">
                J'accepte les{' '}
                <Link to="/legal#conditions" className="text-brand-green font-bold hover:underline">
                  Conditions d'utilisation
                </Link>{' '}
                et la{' '}
                <Link to="/legal#confidentialite" className="text-brand-green font-bold hover:underline">
                  Politique de confidentialité
                </Link>
                .
              </label>
            </div>

            <Button
              type="submit"
              disabled={loading}
              variant="secondary"
              size="lg"
              className="w-full h-16 rounded-2xl text-base font-black uppercase tracking-widest shadow-xl shadow-brand-green/20"
            >
              {loading ? (
                <>
                  <Loader2 className="animate-spin mr-3" size={20} />
                  Création...
                </>
              ) : (
                'Créer mon compte'
              )}
            </Button>
          </form>

          <div className="mt-10 pt-8 border-t border-brand-grey text-center">
            <p className="text-sm text-brand-navy/60 font-medium">
              Déjà membre ?{' '}
              <Link to="/login" className="text-brand-green font-bold hover:underline ml-1">
                Se connecter
              </Link>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
