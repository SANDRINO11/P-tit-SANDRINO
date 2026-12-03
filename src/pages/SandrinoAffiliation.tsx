import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BadgePercent,
  BarChart3,
  CheckCircle2,
  Handshake,
  History,
  Layers,
  LifeBuoy,
  Link2,
  Share2,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import { resolveMediaUrl } from '../lib/mediaAssets';

const HOW_IT_WORKS_STEPS = [
  {
    num: '01',
    title: "Rejoins le programme d'affiliation.",
    description:
      "Connecte-toi à ton compte SANDRINO existant et accède à ta rubrique dédiée « Mon affiliation » depuis ton espace membre.",
    icon: <UserCheck size={20} />,
  },
  {
    num: '02',
    title: 'Obtiens ton lien personnel.',
    description:
      "Un espace personnel te permettra de retrouver tes liens de recommandation uniques attribués à ton profil affilié.",
    icon: <Link2 size={20} />,
  },
  {
    num: '03',
    title: 'Partage les produits et services SANDRINO.',
    description:
      "Recommande les formations, ressources numériques, abonnements et services professionnels auprès de ton entourage, tes abonnés et ta communauté.",
    icon: <Share2 size={20} />,
  },
  {
    num: '04',
    title: "Gagne une commission lorsqu'une vente attribuée à ton lien est réalisée et validée.",
    description:
      "Les commissions sont attribuées uniquement sur des ventes réelles confirmées conformément aux règles de validation de SANDRINO.",
    icon: <BadgePercent size={20} />,
  },
];

const PROGRAM_ADVANTAGES = [
  {
    text: 'Un compte affilié personnel.',
    icon: <UserCheck size={18} />,
  },
  {
    text: 'Des liens de recommandation.',
    icon: <Link2 size={18} />,
  },
  {
    text: 'Plusieurs produits et services à promouvoir.',
    icon: <Layers size={18} />,
  },
  {
    text: 'Un suivi des performances.',
    icon: <BarChart3 size={18} />,
  },
  {
    text: 'Des commissions sur les ventes validées.',
    icon: <BadgePercent size={18} />,
  },
  {
    text: 'Un historique des gains et des retraits.',
    icon: <History size={18} />,
  },
  {
    text: 'Un accompagnement par SANDRINO.',
    icon: <LifeBuoy size={18} />,
  },
];

export const SandrinoAffiliation = () => {
  const { user } = useAuth();

  const scrollToSteps = () => {
    const target = document.getElementById('comment-ca-fonctionne');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="bg-brand-white text-brand-navy">
      {/* HERO */}
      <section className="relative overflow-hidden bg-brand-navy text-white pt-16 sm:pt-24 pb-16 sm:pb-24 border-b border-white/10">
        <div className="absolute inset-0 z-0 pointer-events-none select-none">
          <img
            src={resolveMediaUrl('hero_studio')}
            alt="Programme SANDRINO AFFILIATION"
            decoding="async"
            className="h-full w-full object-cover opacity-30 scale-[1.02]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#071024]/90 via-[#0B1730]/80 to-[#0B1730]/95" />
        </div>

        <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 text-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-[0.22em] text-emerald-400 mb-5">
              <Handshake size={15} />
              SANDRINO AFFILIATION
            </span>

            <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.12] text-balance mb-6 text-white">
              Gagne de l&apos;argent en recommandant les{' '}
              <span className="text-emerald-400">produits et services SANDRINO.</span>
            </h1>

            <p className="text-sm sm:text-lg text-slate-200 leading-relaxed max-w-3xl mx-auto mb-10">
              Partage tes liens personnels, recommande nos produits et services et gagne des commissions sur les ventes réellement réalisées grâce à toi.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={scrollToSteps}
                className="w-full sm:w-auto rounded-2xl font-black text-xs uppercase tracking-wider px-7"
              >
                Découvrir le programme
                <ArrowRight size={16} className="ml-2" />
              </Button>

              <Link
                to={user ? '/dashboard?tab=affiliation' : '/login'}
                state={user ? undefined : { from: { pathname: '/dashboard', search: '?tab=affiliation' } }}
                className="w-full sm:w-auto"
              >
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="w-full sm:w-auto rounded-2xl border-white/30 text-white hover:bg-white/10 text-xs font-bold px-7"
                >
                  Accéder à mon espace membre
                </Button>
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* PRÉSENTATION */}
      <section className="py-14 sm:py-20 bg-brand-grey border-b border-slate-200/70">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="bg-white rounded-[2rem] border border-slate-200/80 shadow-sm p-7 sm:p-12 space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.2em] text-brand-green">
              <Handshake size={16} />
              Présentation du programme
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-brand-navy tracking-tight">
              Recommande les offres SANDRINO sans créer tes propres produits
            </h2>

            <div className="space-y-4 text-sm sm:text-base text-brand-navy/80 leading-relaxed">
              <p>
                Bienvenue dans <strong>SANDRINO AFFILIATION</strong>, le programme qui permet aux membres de développer une source de revenus en recommandant les produits et services disponibles sur SANDRINO.
              </p>
              <p>
                Tu n&apos;as pas besoin de créer tes propres produits. Tu peux commencer en partageant les offres SANDRINO avec ton entourage, tes abonnés et ta communauté.
              </p>
            </div>

            <div className="pt-4 border-t border-brand-grey grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-brand-grey/70 border border-brand-grey">
                <span className="text-[11px] font-black uppercase tracking-wider text-brand-green block mb-1">
                  Produits numériques
                </span>
                <p className="text-xs text-brand-navy/75">
                  Guides pratiques, kits digitaux et formations commercialisés sur la boutique SANDRINO.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-brand-grey/70 border border-brand-grey">
                <span className="text-[11px] font-black uppercase tracking-wider text-brand-green block mb-1">
                  Abonnements &amp; Crédits
                </span>
                <p className="text-xs text-brand-navy/75">
                  Formules d&apos;accès et crédits de création documentaire de SANDRINO DOCS.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-brand-grey/70 border border-brand-grey">
                <span className="text-[11px] font-black uppercase tracking-wider text-brand-green block mb-1">
                  Services professionnels
                </span>
                <p className="text-xs text-brand-navy/75">
                  Prestations web et accompagnements proposés directement par SANDRINO.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* COMMENT ÇA FONCTIONNE ? */}
      <section
        id="comment-ca-fonctionne"
        className="py-16 sm:py-20 bg-white border-b border-brand-grey scroll-mt-24"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-12">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-black uppercase tracking-[0.2em] text-brand-green block mb-2">
              Fonctionnement en 4 étapes
            </span>
            <h2 className="text-2xl sm:text-4xl font-black text-brand-navy tracking-tight">
              Comment ça fonctionne ?
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {HOW_IT_WORKS_STEPS.map((step, index) => (
              <div
                key={step.num}
                className={`p-6 rounded-3xl border flex flex-col justify-between gap-4 transition-colors ${
                  index === HOW_IT_WORKS_STEPS.length - 1
                    ? 'bg-emerald-50/80 border-brand-green/35'
                    : 'bg-brand-grey/60 border-brand-grey'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div
                      className={`h-11 w-11 rounded-2xl flex items-center justify-center ${
                        index === HOW_IT_WORKS_STEPS.length - 1
                          ? 'bg-brand-green text-white'
                          : 'bg-brand-navy text-white'
                      }`}
                    >
                      {step.icon}
                    </div>
                    <span className="text-xs font-black tracking-widest text-brand-navy/40 tabular-nums">
                      ÉTAPE {step.num}
                    </span>
                  </div>

                  <h3 className="text-base font-black text-brand-navy leading-snug">
                    {step.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-brand-navy/70 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AVANTAGES */}
      <section className="py-16 sm:py-20 bg-brand-grey">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="text-xs font-black uppercase tracking-[0.2em] text-brand-green block mb-2">
                Pourquoi rejoindre SANDRINO AFFILIATION
              </span>
              <h2 className="text-2xl sm:text-4xl font-black text-brand-navy tracking-tight">
                Avantages du programme
              </h2>
            </div>
            <Link
              to={user ? '/dashboard?tab=affiliation' : '/login'}
              state={user ? undefined : { from: { pathname: '/dashboard', search: '?tab=affiliation' } }}
              className="shrink-0"
            >
              <Button variant="primary" size="md" className="rounded-xl text-xs font-bold">
                Accéder à mon espace membre
                <ArrowRight size={15} className="ml-2" />
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {PROGRAM_ADVANTAGES.map((adv) => (
              <div
                key={adv.text}
                className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center gap-4"
              >
                <div className="h-11 w-11 rounded-xl bg-brand-green/10 text-brand-green flex items-center justify-center shrink-0">
                  {adv.icon}
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 size={16} className="text-brand-green shrink-0" />
                  <span className="text-sm font-bold text-brand-navy leading-snug">
                    {adv.text}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Note de transparence sécurité & validation réelle */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200/80 flex items-start gap-3.5 text-xs sm:text-sm text-brand-navy/75">
            <ShieldCheck size={20} className="text-brand-green shrink-0 mt-0.5" />
            <div className="space-y-1">
              <strong className="text-brand-navy block">
                Un programme basé sur des ventes réelles et vérifiées
              </strong>
              <p>
                SANDRINO AFFILIATION s&apos;intègre directement à votre compte membre et au système de validation des paiements de SANDRINO. Aucune commission n&apos;est attribuée avant confirmation effective de la commande par l&apos;administration.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
