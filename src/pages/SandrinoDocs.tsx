import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Clock,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  FolderClock,
  Handshake,
  LayoutGrid,
  Sliders,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import { DocsCatalogBrowser } from '../components/docs/DocsCatalogBrowser';
import { DocsIdeaQuickStudio } from '../components/docs/DocsIdeaQuickStudio';
import sandrinoDocsImg from '../assets/images/sandrino_docs_illustration_1795339220389.jpg';

const advantages = [
  {
    title: 'Création simplifiée de documents',
    description:
      'Une interface claire et guidée pour préparer vos documents sans maîtrise technique ni mise en page complexe.',
    icon: <FileText size={20} />,
  },
  {
    title: "Assistance de l'intelligence artificielle",
    description:
      'Une aide structurée pour formuler, organiser et adapter le contenu selon le type de document choisi.',
    icon: <Sparkles size={20} />,
  },
  {
    title: 'Gain de temps',
    description:
      'Passez de vos idées de base à un document structuré en quelques minutes plutôt que plusieurs heures.',
    icon: <Clock size={20} />,
  },
  {
    title: 'Documents personnalisables',
    description:
      'Ajustez chaque section, vos coordonnées et le ton de rédaction afin que le rendu corresponde exactement à votre besoin.',
    icon: <Sliders size={20} />,
  },
  {
    title: 'Prévisualisation avant téléchargement',
    description:
      'Relisez la présentation complète et vérifiez chaque détail à l’écran avant de finaliser votre document.',
    icon: <Eye size={20} />,
  },
  {
    title: 'Accès à l’historique des créations depuis le compte membre',
    description:
      'Retrouvez et consultez vos documents directement depuis votre espace membre SANDRINO existant.',
    icon: <FolderClock size={20} />,
  },
];

const workflowSteps = [
  {
    num: '01.',
    title: 'Choisir le type de document',
    description:
      'Sélectionnez le modèle adapté à votre besoin : CV, lettre professionnelle, rapport, facture ou autre document.',
    icon: <LayoutGrid size={20} />,
  },
  {
    num: '02.',
    title: 'Remplir les informations demandées',
    description:
      'Saisissez vos éléments essentiels (identité, objet, points clés ou montants) dans un formulaire simple.',
    icon: <Edit3 size={20} />,
  },
  {
    num: '03.',
    title: "Générer le document avec l'assistance de l'IA",
    description:
      "L'assistance IA met en forme et rédige une première proposition cohérente et structurée.",
    icon: <Sparkles size={20} />,
  },
  {
    num: '04.',
    title: 'Prévisualiser et modifier le résultat',
    description:
      'Relisez le document généré, ajustez le texte et vérifiez la mise en page en temps réel.',
    icon: <Eye size={20} />,
  },
  {
    num: '05.',
    title: 'Télécharger le document final',
    description:
      'Exportez votre document prêt à être partagé et retrouvez-le dans votre compte membre.',
    icon: <Download size={20} />,
  },
];

export const SandrinoDocs = () => {
  const { user } = useAuth();
  const [imgFailed, setImgFailed] = useState(false);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <>
      {/* SECTION 1: HERO DE PRÉSENTATION */}
      <section className="relative bg-brand-navy text-white pt-16 sm:pt-20 pb-20 sm:pb-24 overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 z-0 pointer-events-none select-none">
          <img
            src={sandrinoDocsImg}
            alt="Arrière-plan SANDRINO DOCS"
            referrerPolicy="no-referrer"
            decoding="async"
            className="h-full w-full object-cover opacity-20 scale-[1.03]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#071024]/92 via-[#0B1730]/85 to-[#0B1730]/96" />
        </div>
        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-7 flex flex-col justify-center"
            >
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-emerald-400 mb-4">
                SANDRINO DOCS · Nouveau module
              </p>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white uppercase leading-[1.12] text-balance mb-6 max-w-2xl">
                CRÉE TES DOCUMENTS NUMÉRIQUES{' '}
                <span className="text-emerald-400">EN TOUTE SIMPLICITÉ.</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-200 leading-relaxed mb-8 max-w-2xl">
                « Avec SANDRINO DOCS, crée facilement tes documents professionnels et personnels. Prépare tes CV, lettres, rapports, factures et autres documents grâce à des outils simples et à l&apos;assistance de l&apos;intelligence artificielle. »
              </p>

              <div className="flex flex-col sm:flex-row flex-wrap gap-3.5 sm:gap-4 mb-8 w-full min-w-0">
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  onClick={() => scrollToSection('generateur-idees')}
                  className="w-full sm:w-auto px-5 sm:px-7 min-h-[48px] shadow-xl shadow-brand-green/20 sm:whitespace-nowrap"
                >
                  <Sparkles size={17} className="mr-2 shrink-0" />
                  Générer avec mes idées
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => scrollToSection('catalogue-documents')}
                  className="w-full sm:w-auto border-white/35 text-white hover:bg-white/10 px-5 sm:px-6 min-h-[48px] sm:whitespace-nowrap"
                >
                  Parcourir le catalogue
                  <ArrowRight size={16} className="ml-2 shrink-0" />
                </Button>
                <Link to="/docs/assistant" className="w-full sm:w-auto block min-w-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="border-white/35 text-white hover:bg-white/10 px-5 sm:px-6 min-h-[48px] sm:whitespace-nowrap w-full sm:w-auto"
                  >
                    Assistant IA
                  </Button>
                </Link>
              </div>

              <div className="pt-5 border-t border-white/15 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-300 font-medium">
                <span>CV · Lettres · Rapports · Factures</span>
                <span className="text-white/30" aria-hidden="true">·</span>
                <span>1 création offerte à la découverte · Abonnements dès 500 FCFA</span>
                <span className="text-white/30" aria-hidden="true">·</span>
                <Link to="/parrainage" className="text-brand-green font-bold hover:underline">
                  Programme de parrainage &amp; fidélité →
                </Link>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5 }}
              className="lg:col-span-5 flex items-center"
            >
              <div className="w-full rounded-3xl overflow-hidden border border-white/15 bg-slate-900 shadow-2xl aspect-[4/3]">
                {!imgFailed ? (
                  <img
                    src={sandrinoDocsImg}
                    alt="SANDRINO DOCS — Création de documents numériques"
                    referrerPolicy="no-referrer"
                    decoding="async"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-brand-navy to-slate-900">
                    <FileCheck2 size={44} className="text-brand-green mb-4" />
                    <p className="text-sm font-bold text-white uppercase tracking-wider">
                      SANDRINO DOCS
                    </p>
                    <p className="text-xs text-slate-300 mt-2 max-w-xs">
                      CV, lettres, rapports, factures et documents numériques assistés par IA.
                    </p>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* SECTION 1B: GÉNÉRATEUR IA PAR IDÉES */}
      <DocsIdeaQuickStudio />

      {/* SECTION 2: LES AVANTAGES */}
      <section id="avantages" className="py-20 sm:py-24 bg-white border-b border-brand-grey scroll-mt-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-green mb-2">
                Pourquoi utiliser SANDRINO DOCS
              </p>
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-brand-navy uppercase text-balance">
                Des avantages pensés pour l&apos;efficacité
              </h2>
            </div>
            <p className="text-sm sm:text-base text-brand-navy/65 max-w-md">
              Un module conçu directement dans votre environnement SANDRINO pour gagner en clarté et en rapidité.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {advantages.map((item) => (
              <div
                key={item.title}
                className="p-7 sm:p-8 rounded-3xl bg-brand-grey/45 border border-brand-grey hover:border-brand-green/45 hover:bg-white transition-colors duration-200 flex flex-col gap-4"
              >
                <div className="h-11 w-11 rounded-2xl bg-brand-navy text-white flex items-center justify-center shrink-0">
                  {item.icon}
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-brand-navy leading-snug mb-2">
                    {item.title}
                  </h3>
                  <p className="text-sm text-brand-navy/70 leading-relaxed">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 3: FONCTIONNEMENT PRÉVU EN 5 ÉTAPES */}
      <section id="fonctionnement" className="py-20 sm:py-24 bg-brand-grey border-b border-brand-grey scroll-mt-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-3xl mb-14">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-green mb-2">
              Fonctionnement prévu
            </p>
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-brand-navy uppercase text-balance mb-4">
              Cinq étapes simples de l&apos;idée au document final
            </h2>
            <p className="text-sm sm:text-base text-brand-navy/70 leading-relaxed">
              Voici le parcours prévu pour préparer vos documents numériques dans SANDRINO DOCS dès son ouverture complète.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-5">
            {workflowSteps.map((step) => (
              <div
                key={step.num}
                className="p-6 rounded-3xl bg-white border border-brand-grey flex flex-col justify-between gap-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-5">
                    <div className="h-10 w-10 rounded-xl bg-brand-green/10 text-brand-green flex items-center justify-center shrink-0">
                      {step.icon}
                    </div>
                    <span className="text-xl font-black text-brand-navy/25 tabular-nums">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-brand-navy leading-snug mb-2">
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

      {/* SECTION 4: CATALOGUE DES DOCUMENTS SANDRINO DOCS (PARTIE 2) */}
      <DocsCatalogBrowser headingAs="h2" sectionId="catalogue-documents" />

      {/* SECTION 5: INTÉGRATION DIRECTE AVEC LE COMPTE MEMBRE EXISTANT */}
      <section className="pb-20 sm:pb-24 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="rounded-3xl bg-brand-navy text-white p-6 sm:p-12 overflow-hidden flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-2xl min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-green mb-2">
                Compte unique SANDRINO
              </p>
              <h3 className="text-2xl sm:text-3xl font-extrabold uppercase tracking-tight mb-3 text-balance">
                Un seul compte pour toute la plateforme
              </h3>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                Votre futur historique de créations SANDRINO DOCS sera directement rattaché à votre espace membre existant, sans inscription séparée.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto min-w-0">
              {user ? (
                <Link to="/dashboard" className="w-full sm:w-auto block min-w-0">
                  <Button variant="secondary" size="lg" className="w-full sm:w-auto px-5 sm:px-7 sm:whitespace-nowrap">
                    <UserCheck size={17} className="mr-2 shrink-0" />
                    Mon Espace Membre
                  </Button>
                </Link>
              ) : (
                <>
                  <Link to="/register" className="w-full sm:w-auto block min-w-0">
                    <Button variant="secondary" size="lg" className="w-full sm:w-auto px-5 sm:px-7 sm:whitespace-nowrap">
                      Créer mon compte membre
                      <ArrowRight size={17} className="ml-2 shrink-0" />
                    </Button>
                  </Link>
                  <Link to="/login" className="w-full sm:w-auto block min-w-0">
                    <Button
                      variant="outline"
                      size="lg"
                      className="w-full sm:w-auto px-5 sm:px-7 border-white/35 text-white hover:bg-white/10 sm:whitespace-nowrap"
                    >
                      Se connecter
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="mt-6 rounded-3xl bg-brand-grey/60 border border-slate-200 p-6 sm:p-10 overflow-hidden flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-2 min-w-0">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-brand-green">
                <Handshake size={16} className="shrink-0" />
                SANDRINO AFFILIATION
              </p>
              <h3 className="text-xl sm:text-2xl font-extrabold text-brand-navy uppercase tracking-tight">
                Recommandez SANDRINO DOCS et percevez des commissions FCFA
              </h3>
              <p className="text-sm text-brand-navy/70 leading-relaxed">
                Activez votre statut affilié depuis votre compte membre pour promouvoir nos formules DOCS et retirer vos gains par Mobile Money.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap gap-3 w-full lg:w-auto min-w-0">
              <Link to="/affiliation" className="w-full sm:w-auto block min-w-0">
                <Button variant="secondary" size="md" className="w-full sm:w-auto px-4 sm:px-6 text-xs sm:text-sm sm:whitespace-nowrap">
                  Découvrir l&apos;affiliation
                  <ArrowRight size={15} className="ml-2 shrink-0" />
                </Button>
              </Link>
              <Link to="/dashboard?tab=affiliation" className="w-full sm:w-auto block min-w-0">
                <Button variant="outline" size="md" className="w-full sm:w-auto px-4 sm:px-6 text-xs sm:text-sm sm:whitespace-nowrap">
                  Mon espace affilié
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
