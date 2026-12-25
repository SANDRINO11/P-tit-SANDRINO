import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Coins,
  Compass,
  FileText,
  GraduationCap,
  Handshake,
  Heart,
  Lightbulb,
  Newspaper,
  Quote,
  ShieldCheck,
  Star,
  TrendingUp,
  UserCircle,
  Zap,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { NewsletterBar } from '../components/common/NewsletterBar';
import {
  platformModulesService,
  type FeaturedOfferItem,
  type NewsItem,
} from '../lib/platformModulesService';
import heroStudioBg from '../assets/images/hero_sandrino_studio_1795209856367.jpg';
import webDevDomainImg from '../assets/images/domain_web_dev_workspace_1795209856598.jpg';
import sandrinoDocsImg from '../assets/images/sandrino_docs_illustration_1795339220389.jpg';
import avatarEmile from '../assets/images/testimonial_emile_1797755655115.jpg';
import avatarNadine from '../assets/images/testimonial_nadine_1797755653026.jpg';
import avatarYoussef from '../assets/images/testimonial_youssef_1797755654668.jpg';
import avatarMireille from '../assets/images/testimonial_mireille_1797755654155.jpg';

const methodSteps = [
  {
    num: '01',
    title: 'APPRENDRE',
    description:
      'Découvre des ressources et des connaissances pratiques pour développer tes compétences dans divers domaines d’avenir.',
    icon: <BookOpen size={22} />,
  },
  {
    num: '02',
    title: 'ÉVOLUER',
    description:
      'Travaille sur ton potentiel, tes habitudes et tes objectifs personnels ou professionnels pour une croissance continue.',
    icon: <TrendingUp size={22} />,
  },
  {
    num: '03',
    title: "PASSER À L'ACTION",
    description:
      'Transforme tes connaissances en réalisations concrètes pour avancer vers tes ambitions les plus grandes.',
    icon: <Zap size={22} />,
  },
];

const otherDomains = [
  {
    title: 'ENTREPRENEURIAT',
    tag: 'Business · Acquisition',
    description: 'Découvre des conseils, ressources et opportunités pour développer tes projets et ton esprit d’entreprise.',
    icon: <Briefcase size={22} />,
    cardStyle: 'bg-blue-50 border-blue-200 hover:border-blue-400',
    topBar: 'bg-blue-600',
    iconBg: 'bg-blue-600 text-white group-hover:bg-blue-700',
    tagText: 'text-blue-700',
    divider: 'border-blue-200/80',
    linkText: 'text-blue-700 group-hover:text-blue-900',
  },
  {
    title: 'DÉVELOPPEMENT PERSONNEL',
    tag: 'Discipline · Clarté',
    description: 'Améliore ta discipline, ta confiance et ta capacité à atteindre tes objectifs avec nos guides spécialisés.',
    icon: <UserCircle size={22} />,
    cardStyle: 'bg-amber-50 border-amber-200 hover:border-amber-400',
    topBar: 'bg-amber-600',
    iconBg: 'bg-amber-600 text-white group-hover:bg-amber-700',
    tagText: 'text-amber-800',
    divider: 'border-amber-200/80',
    linkText: 'text-amber-800 group-hover:text-amber-950',
  },
  {
    title: 'BIEN-ÊTRE',
    tag: 'Équilibre · Énergie',
    description: 'Découvre des ressources pour développer de meilleures habitudes et prendre soin de ton équilibre de vie.',
    icon: <Heart size={22} />,
    cardStyle: 'bg-teal-50 border-teal-200 hover:border-teal-400',
    topBar: 'bg-teal-600',
    iconBg: 'bg-teal-600 text-white group-hover:bg-teal-700',
    tagText: 'text-teal-800',
    divider: 'border-teal-200/80',
    linkText: 'text-teal-800 group-hover:text-teal-950',
  },
  {
    title: 'FORMATION',
    tag: 'Guides · Parcours',
    description: 'Apprends de nouvelles compétences grâce à des contenus et ressources pratiques adaptés à tes besoins.',
    icon: <GraduationCap size={22} />,
    cardStyle: 'bg-violet-50 border-violet-200 hover:border-violet-400',
    topBar: 'bg-violet-600',
    iconBg: 'bg-violet-600 text-white group-hover:bg-violet-700',
    tagText: 'text-violet-800',
    divider: 'border-violet-200/80',
    linkText: 'text-violet-800 group-hover:text-violet-950',
  },
];

const testimonials = [
  {
    name: 'Émile Kossi Akpovi',
    role: 'Gérant d’atelier e-commerce · Lomé',
    category: 'Développement Web',
    photo: avatarEmile,
    initials: 'EA',
    avatarBg: 'bg-brand-navy text-white',
    quote:
      'Avant de travailler avec SANDRINO, je gérais toutes mes commandes à la main sur WhatsApp et j’en perdais chaque semaine. Aujourd’hui mon site tourne avec paiement Mobile Money et mes clients reçoivent leur confirmation en quelques minutes.',
  },
  {
    name: 'Nadine Houngbédji',
    role: 'Créatrice de contenus & Formatrice · Cotonou',
    category: 'Boutique Numérique',
    photo: avatarNadine,
    initials: 'NH',
    avatarBg: 'bg-brand-green text-white',
    quote:
      'J’avais besoin d’un plan clair pour structurer et vendre mon premier guide pratique. Les modèles achetés sur la boutique m’ont fait gagner des semaines de préparation et j’ai réalisé mes premières ventes dès le week-end de lancement.',
  },
  {
    name: 'Youssef Diallo',
    role: 'Consultant indépendant · Abidjan',
    category: 'SANDRINO DOCS',
    photo: avatarYoussef,
    initials: 'YD',
    avatarBg: 'bg-blue-600 text-white',
    quote:
      'Je perds beaucoup moins de temps sur mes devis, propositions et dossiers clients depuis que j’utilise SANDRINO DOCS. La structure reste fidèle à mes consignes et le rendu PDF est prêt à envoyer sans retouche lourde.',
  },
  {
    name: 'Mireille Tchalla',
    role: 'Étudiante en design & Freelance · Kara',
    category: 'Accompagnement',
    photo: avatarMireille,
    initials: 'MT',
    avatarBg: 'bg-amber-600 text-white',
    quote:
      'Je doutais beaucoup sur la façon de fixer mes tarifs et de décrocher mes premiers clients sérieux. Le suivi étape par étape m’a permis de clarifier mes offres et d’encaisser mes deux premières missions pendant mon semestre.',
  },
];

const docsAdvantages = [
  'Création simplifiée de documents',
  "Assistance de l'intelligence artificielle",
  'Gain de temps',
  'Documents personnalisables',
  'Prévisualisation avant téléchargement',
  'Accès à l’historique des créations depuis le compte membre',
];

export const Home = () => {
  const [featuredOffers, setFeaturedOffers] = useState<FeaturedOfferItem[]>([]);
  const [latestNews, setLatestNews] = useState<NewsItem[]>([]);

  useEffect(() => {
    platformModulesService
      .getFeaturedOffers()
      .then((list) => setFeaturedOffers(list.slice(0, 3)))
      .catch(() => {});
    platformModulesService
      .getNews()
      .then((list) => setLatestNews(list.slice(0, 3)))
      .catch(() => {});
  }, []);

  return (
    <>
      {/* SECTION 1: HERO AVEC PHOTO EN ARRIÈRE-PLAN, TITRE CENTRÉ & COULEUR PROPRE */}
      <section className="relative w-full min-h-[78vh] sm:min-h-[84vh] flex items-center overflow-hidden bg-brand-navy py-14 sm:py-20">
        {/* Background Photo */}
        <div className="absolute inset-0 z-0 bg-brand-navy">
          <img
            src={heroStudioBg}
            alt="SANDRINO Espace Professionnel"
            referrerPolicy="no-referrer"
            decoding="async"
            fetchPriority="high"
            className="h-full w-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-brand-navy/85 via-brand-navy/70 to-brand-navy/95" />
        </div>

        <div className="relative z-10 mx-auto max-w-7xl px-6 w-full">
          <div className="mx-auto max-w-4xl text-center">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              <span className="mb-4 inline-block text-xs sm:text-sm font-bold uppercase tracking-[0.24em] text-emerald-400">
                Bienvenue chez SANDRINO
              </span>

              <h1 className="mb-6 sm:mb-7 text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white text-balance mx-auto max-w-4xl leading-[1.1]">
                TON AVENIR COMMENCE{' '}
                <span className="text-emerald-400">PAR UNE DÉCISION.</span>
              </h1>

              <p className="mb-8 sm:mb-10 text-base sm:text-xl leading-relaxed text-slate-200 max-w-2xl mx-auto">
                « Développe tes compétences, découvre de nouvelles opportunités et donne vie à tes ambitions grâce à des ressources et des accompagnements pensés pour t&apos;aider à progresser. »
              </p>

              <div className="flex flex-wrap justify-center gap-4 mb-10">
                <Link to="/shop">
                  <Button variant="secondary" size="lg" className="px-8 shadow-xl shadow-brand-green/25">
                    Explorer la Boutique
                    <ArrowRight size={17} className="ml-2" />
                  </Button>
                </Link>
                <Link to="/services">
                  <Button
                    variant="outline"
                    size="lg"
                    className="border-white/40 text-white hover:bg-white/10 px-8"
                  >
                    Découvrir nos Services
                  </Button>
                </Link>
              </div>

              <div className="pt-6 border-t border-white/15 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-300 font-medium">
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck size={15} className="text-emerald-400" />
                  5 Domaines d&apos;Expertise
                </span>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span>Paiement T-Money &amp; Moov Money</span>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span>Livraison Numérique Immédiate</span>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ACCÈS RAPIDE AUX NOUVEAUX ESPACES SANDRINO */}
      <nav
        aria-label="Accès rapide aux outils et espaces SANDRINO"
        className="bg-brand-navy border-b border-white/10"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-3 flex items-center gap-2 overflow-x-auto">
          {[
            { to: '/nouveautes', label: 'Nouveautés' },
            { to: '/offres', label: 'Offres à la une' },
            { to: '/outils', label: 'Outils gratuits' },
            { to: '/idees-business', label: 'Idées business' },
            { to: '/tests', label: 'Tests & Quiz' },
            { to: '/convertisseur', label: 'Convertisseur' },
            { to: '/evenements', label: 'Événements' },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-brand-green text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </nav>

      {/* SECTION 3: POURQUOI CHOISIR SANDRINO ? */}
      <section className="py-20 bg-white border-b border-brand-grey">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-brand-green block mb-2">
                Notre Approche
              </span>
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-brand-navy uppercase text-balance">
                Pourquoi choisir SANDRINO ?
              </h2>
            </div>
            <p className="text-sm sm:text-base text-brand-navy/65 max-w-md">
              Une progression claire pour acquérir des savoir-faire utiles et les rentabiliser sur le terrain.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {methodSteps.map((step, index) => (
              <motion.div
                key={step.num}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: index * 0.08 }}
                className="p-8 rounded-3xl bg-brand-grey/50 border border-brand-grey hover:border-brand-green/40 hover:bg-white hover:shadow-lg transition-all duration-300"
              >
                <div className="flex items-center justify-between mb-6">
                  <div className="h-12 w-12 rounded-2xl bg-brand-navy text-white flex items-center justify-center">
                    {step.icon}
                  </div>
                  <span className="text-2xl font-black text-brand-navy/15 tabular-nums">{step.num}</span>
                </div>
                <h3 className="text-lg font-extrabold text-brand-navy uppercase tracking-tight mb-3">
                  {step.title}
                </h3>
                <p className="text-sm text-brand-navy/70 leading-relaxed">{step.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 4: BENTO GRID — NOS 5 DOMAINES D'EXPERTISE */}
      <section className="py-24 bg-brand-grey">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-brand-green block mb-2">
                5 Univers Complémentaires
              </span>
              <h2 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-brand-navy uppercase text-balance">
                Explorez nos domaines
              </h2>
            </div>
            <Link
              to="/domains"
              className="inline-flex items-center gap-2 text-sm font-bold text-brand-navy hover:text-brand-green transition-colors"
            >
              Voir le détail des 5 domaines
              <ArrowRight size={16} />
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Marquee Card: Développement Web */}
            <Link
              to="/domains"
              className="group lg:col-span-2 rounded-[2rem] bg-brand-navy text-white overflow-hidden border border-emerald-500/30 shadow-xl flex flex-col md:flex-row transition-transform duration-300 hover:-translate-y-1 relative"
            >
              <div className="md:w-1/2 relative min-h-[220px] bg-slate-900 overflow-hidden">
                <img
                  src={webDevDomainImg}
                  alt="Développement Web SANDRINO"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-brand-navy/80 via-transparent to-transparent" />
              </div>
              <div className="md:w-1/2 p-8 flex flex-col justify-between border-t-4 md:border-t-0 md:border-l-0 border-emerald-500">
                <div>
                  <div className="flex items-center gap-2.5 text-emerald-400 text-xs font-bold uppercase tracking-widest mb-3">
                    <Code2 size={17} />
                    <span>Nouveau · Pôle Tech</span>
                  </div>
                  <h3 className="text-2xl font-extrabold uppercase tracking-tight mb-3 text-white">
                    DÉVELOPPEMENT WEB
                  </h3>
                  <p className="text-sm text-slate-200 leading-relaxed mb-6">
                    Sites professionnels, applications React, boutiques en ligne et solutions digitales connectées au Mobile Money.
                  </p>
                </div>
                <div className="pt-4 border-t border-white/15 flex items-center justify-between text-xs font-bold text-emerald-400 uppercase tracking-wider">
                  <span>Sites · Apps Web · API</span>
                  <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </Link>

            {/* Right Top Card: Entrepreneuriat (Bleu Royal) */}
            <Link
              to="/domains"
              className={`group rounded-[2rem] border overflow-hidden hover:shadow-xl transition-all duration-300 flex flex-col justify-between ${otherDomains[0].cardStyle}`}
            >
              <div className={`h-2 w-full ${otherDomains[0].topBar}`} />
              <div className="p-8 flex flex-col flex-grow justify-between">
                <div>
                  <div className={`h-12 w-12 rounded-2xl flex items-center justify-center mb-6 transition-colors ${otherDomains[0].iconBg}`}>
                    {otherDomains[0].icon}
                  </div>
                  <span className={`text-[11px] font-bold uppercase tracking-wider block mb-2 ${otherDomains[0].tagText}`}>
                    {otherDomains[0].tag}
                  </span>
                  <h3 className="text-xl font-extrabold text-brand-navy uppercase tracking-tight mb-3">
                    {otherDomains[0].title}
                  </h3>
                  <p className="text-sm text-brand-navy/75 leading-relaxed">{otherDomains[0].description}</p>
                </div>
                <div className={`mt-6 pt-4 border-t flex items-center justify-between text-xs font-bold ${otherDomains[0].divider} ${otherDomains[0].linkText}`}>
                  <span>Découvrir</span>
                  <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </Link>

            {/* Bottom 3 Domain Cards (Ambre, Teal, Violet) */}
            {otherDomains.slice(1).map((dom) => (
              <Link
                key={dom.title}
                to="/domains"
                className={`group rounded-[2rem] border overflow-hidden hover:shadow-xl transition-all duration-300 flex flex-col justify-between ${dom.cardStyle}`}
              >
                <div className={`h-2 w-full ${dom.topBar}`} />
                <div className="p-8 flex flex-col flex-grow justify-between">
                  <div>
                    <div className={`h-12 w-12 rounded-2xl flex items-center justify-center mb-6 transition-colors ${dom.iconBg}`}>
                      {dom.icon}
                    </div>
                    <span className={`text-[11px] font-bold uppercase tracking-wider block mb-2 ${dom.tagText}`}>
                      {dom.tag}
                    </span>
                    <h3 className="text-xl font-extrabold text-brand-navy uppercase tracking-tight mb-3">
                      {dom.title}
                    </h3>
                    <p className="text-sm text-brand-navy/75 leading-relaxed">{dom.description}</p>
                  </div>
                  <div className={`mt-6 pt-4 border-t flex items-center justify-between text-xs font-bold ${dom.divider} ${dom.linkText}`}>
                    <span>Découvrir</span>
                    <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 4.2: PRÉSENTATION DE SANDRINO DOCS */}
      <section className="py-20 sm:py-24 bg-brand-navy text-white border-b border-white/10">
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-7 flex flex-col justify-center"
            >
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.22em] text-brand-green mb-3">
                <FileText size={15} />
                SANDRINO DOCS · Nouveau module
              </p>

              <h2 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white uppercase leading-tight text-balance mb-5">
                CRÉE TES DOCUMENTS NUMÉRIQUES EN TOUTE SIMPLICITÉ.
              </h2>

              <p className="text-base sm:text-lg text-slate-200 leading-relaxed mb-7 max-w-2xl">
                « Avec SANDRINO DOCS, crée facilement tes documents professionnels et personnels. Prépare tes CV, lettres, rapports, factures et autres documents grâce à des outils simples et à l&apos;assistance de l&apos;intelligence artificielle. »
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 mb-8">
                {docsAdvantages.map((adv) => (
                  <div key={adv} className="flex items-start gap-2.5 text-sm text-slate-100">
                    <CheckCircle2 size={16} className="text-brand-green shrink-0 mt-0.5" />
                    <span>{adv}</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap gap-3.5 sm:gap-4 w-full min-w-0">
                <Link to="/docs" className="w-full sm:w-auto block min-w-0">
                  <Button variant="secondary" size="lg" className="w-full sm:w-auto px-5 sm:px-7 sm:whitespace-nowrap">
                    Découvrir SANDRINO DOCS
                    <ArrowRight size={17} className="ml-2 shrink-0" />
                  </Button>
                </Link>
                <Link to="/docs/catalogue" className="w-full sm:w-auto block min-w-0">
                  <Button
                    variant="outline"
                    size="lg"
                    className="w-full sm:w-auto border-white/35 text-white hover:bg-white/10 px-5 sm:px-7 sm:whitespace-nowrap"
                  >
                    Créer un document
                  </Button>
                </Link>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="lg:col-span-5 flex items-center"
            >
              <div className="w-full rounded-3xl overflow-hidden border border-white/15 bg-slate-900 shadow-2xl aspect-[4/3]">
                <img
                  src={sandrinoDocsImg}
                  alt="Illustration SANDRINO DOCS — Création de documents numériques"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* SECTION 4.5: TÉMOIGNAGES — ILS NOUS FONT CONFIANCE */}
      <section className="py-24 bg-white border-b border-brand-grey">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-brand-green block mb-2">
                Avis &amp; Retours Vérifiés
              </span>
              <h2 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-brand-navy uppercase text-balance">
                Ils ont choisi SANDRINO
              </h2>
            </div>
            <p className="text-sm sm:text-base text-brand-navy/65 max-w-md">
              Des entrepreneurs, étudiants et porteurs de projets qui avancent concrètement grâce à nos ressources et services.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {testimonials.map((item, idx) => (
              <motion.div
                key={item.name}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: idx * 0.08 }}
                className="p-8 rounded-3xl bg-brand-grey/40 border border-brand-grey hover:border-brand-green/40 hover:bg-white hover:shadow-xl transition-all duration-300 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-4 mb-6">
                    <div className="flex items-center gap-1 text-amber-500" aria-label="Note 5 sur 5">
                      {[...Array(5)].map((_, starIdx) => (
                        <Star key={starIdx} size={16} className="fill-amber-400 text-amber-400" />
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-green">
                      <CheckCircle2 size={13} aria-hidden="true" />
                      {item.category}
                    </span>
                  </div>

                  <div className="relative mb-6">
                    <Quote size={24} className="text-brand-navy/10 mb-2" />
                    <p className="text-sm sm:text-base text-brand-navy/80 leading-relaxed">
                      « {item.quote} »
                    </p>
                  </div>
                </div>

                <div className="pt-5 border-t border-brand-grey flex items-center gap-4">
                  <div
                    className={`relative h-12 w-12 rounded-full overflow-hidden flex items-center justify-center text-sm font-black shrink-0 ring-2 ring-white shadow-sm ${item.avatarBg}`}
                  >
                    <span aria-hidden="true">{item.initials}</span>
                    <img
                      src={item.photo}
                      alt={`Photo de profil de ${item.name}`}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="absolute inset-0 h-full w-full object-cover object-top"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-brand-navy truncate">{item.name}</p>
                    <p className="text-xs text-brand-navy/60 font-medium truncate">{item.role}</p>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 5: NOTRE VISION */}
      <section className="relative py-24 bg-brand-navy overflow-hidden">
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-14 items-center">
            <motion.div
              initial={{ opacity: 0, x: -18 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.55 }}
            >
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-brand-green mb-4">
                <Compass size={15} />
                Notre Vision
              </span>
              <h2 className="text-2xl font-bold tracking-tight text-white sm:text-5xl mb-7 uppercase leading-tight text-balance">
                Une plateforme pour <span className="text-brand-green">apprendre</span> et{' '}
                <span className="text-brand-green">progresser</span>
              </h2>
              <p className="text-base sm:text-xl leading-relaxed text-brand-grey/80 mb-9">
                « Chez SANDRINO, nous croyons que chaque personne peut progresser lorsqu&apos;elle dispose des bonnes connaissances, des bons outils et de la motivation nécessaire pour passer à l&apos;action. Notre objectif est de rendre l&apos;apprentissage et l&apos;évolution personnelle plus accessibles à tous ceux qui osent rêver grand. »
              </p>
              <Link to="/about">
                <Button variant="secondary" size="lg" className="px-9">
                  En savoir plus sur SANDRINO
                </Button>
              </Link>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.65 }}
              className="relative aspect-video rounded-3xl overflow-hidden shadow-2xl border border-white/10 bg-slate-900"
            >
              <img
                src="/assets/sandrino-vision.jpg"
                alt="Vision SANDRINO"
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-brand-navy/20" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* SECTION 6: PROGRAMME SANDRINO AFFILIATION */}
      <section className="py-16 sm:py-20 bg-brand-grey border-b border-brand-grey">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="rounded-3xl sm:rounded-[2rem] bg-brand-navy text-white p-6 sm:p-10 lg:p-12 border border-emerald-500/30 shadow-xl overflow-hidden flex flex-col lg:flex-row lg:items-center justify-between gap-6 sm:gap-8">
            <div className="max-w-2xl space-y-3 min-w-0">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">
                <Handshake size={16} className="shrink-0" />
                SANDRINO AFFILIATION · Revenus &amp; Commissions FCFA
              </p>
              <h2 className="text-xl sm:text-3xl font-extrabold uppercase tracking-tight text-white text-balance leading-tight">
                Recommandez nos offres et percevez des commissions en FCFA
              </h2>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                Partagez vos liens personnels sur la Boutique, les Services ou SANDRINO DOCS, suivez vos clics et ventes en direct depuis votre espace membre et demandez vos retraits par Mobile Money.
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
                <Button
                  variant="outline"
                  size="md"
                  className="w-full sm:w-auto px-4 sm:px-6 text-xs sm:text-sm border-white/35 text-white hover:bg-white/10 sm:whitespace-nowrap"
                >
                  Mon espace affilié
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 6B: OUTILS GRATUITS, COMMUNAUTÉ & PARCOURS */}
      <section className="py-16 bg-brand-grey/50 border-t border-brand-grey">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-brand-green">
              Des ressources pour revenir chaque semaine
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-brand-navy uppercase tracking-tight mt-2">
              Outils gratuits, Entraide &amp; Objectif 30 jours
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <Link
              to="/outils"
              className="group bg-white p-6 rounded-3xl border border-brand-grey hover:border-brand-green transition-all shadow-sm flex flex-col justify-between gap-4"
            >
              <div>
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-brand-green flex items-center justify-center mb-4">
                  <Zap size={20} />
                </div>
                <h3 className="text-base font-black text-brand-navy uppercase">Outils gratuits</h3>
                <p className="text-xs sm:text-sm text-brand-navy/65 mt-1.5 leading-relaxed">
                  Calculateur de marge FCFA, signature e-mail pro, bio WhatsApp Business et mini-facturier sans compte.
                </p>
              </div>
              <span className="text-xs font-extrabold text-brand-green inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                Utiliser les outils <ArrowRight size={14} />
              </span>
            </Link>

            <Link
              to="/communaute"
              className="group bg-white p-6 rounded-3xl border border-brand-grey hover:border-brand-green transition-all shadow-sm flex flex-col justify-between gap-4"
            >
              <div>
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-brand-green flex items-center justify-center mb-4">
                  <Heart size={20} />
                </div>
                <h3 className="text-base font-black text-brand-navy uppercase">Communauté &amp; Astuces</h3>
                <p className="text-xs sm:text-sm text-brand-navy/65 mt-1.5 leading-relaxed">
                  Astuces concrètes chaque semaine, espace questions-réponses modéré et chaîne WhatsApp officielle.
                </p>
              </div>
              <span className="text-xs font-extrabold text-brand-green inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                Rejoindre l&apos;entraide <ArrowRight size={14} />
              </span>
            </Link>

            <Link
              to="/dashboard?tab=paths"
              className="group bg-white p-6 rounded-3xl border border-brand-grey hover:border-brand-green transition-all shadow-sm flex flex-col justify-between gap-4"
            >
              <div>
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-brand-green flex items-center justify-center mb-4">
                  <Compass size={20} />
                </div>
                <h3 className="text-base font-black text-brand-navy uppercase">Parcours 30 jours</h3>
                <p className="text-xs sm:text-sm text-brand-navy/65 mt-1.5 leading-relaxed">
                  Suivez un plan guidé étape par étape, gagnez vos défis hebdomadaires et obtenez votre attestation PDF.
                </p>
              </div>
              <span className="text-xs font-extrabold text-brand-green inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                Commencer un parcours <ArrowRight size={14} />
              </span>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                to: '/nouveautes',
                title: 'Tableau des nouveautés',
                desc: 'Dernières annonces, produits et formations publiés.',
                icon: <Newspaper size={19} />,
              },
              {
                to: '/offres',
                title: 'Offres à la une',
                desc: 'Sélection officielle synchronisée avec le catalogue.',
                icon: <Star size={19} />,
              },
              {
                to: '/idees-business',
                title: 'Idées business',
                desc: 'Propositions structurées selon votre budget et pays.',
                icon: <Lightbulb size={19} />,
              },
              {
                to: '/tests',
                title: 'Tests & évaluations',
                desc: 'QCM chronométrés avec corrections et explications.',
                icon: <ClipboardCheck size={19} />,
              },
              {
                to: '/convertisseur',
                title: 'Convertisseur de devises',
                desc: 'Taux réels en direct : FCFA, EUR, USD, GBP, CHF...',
                icon: <Coins size={19} />,
              },
              {
                to: '/evenements',
                title: 'Événements & webinaires',
                desc: 'Sessions à venir et inscription en ligne.',
                icon: <CalendarDays size={19} />,
              },
            ].map((mod) => (
              <Link
                key={mod.to}
                to={mod.to}
                className="group bg-white p-5 rounded-2xl border border-brand-grey hover:border-brand-green transition-all flex items-start gap-3.5 shadow-sm"
              >
                <div className="w-10 h-10 rounded-xl bg-brand-navy text-emerald-400 flex items-center justify-center shrink-0">
                  {mod.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-black text-brand-navy group-hover:text-brand-green transition-colors">
                    {mod.title}
                  </div>
                  <div className="text-xs text-brand-navy/65 mt-0.5 leading-relaxed">
                    {mod.desc}
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {featuredOffers.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                  Offres à la une
                </h3>
                <Link to="/offres" className="text-xs font-extrabold text-brand-green hover:underline">
                  Tout voir →
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {featuredOffers.map((offer) => (
                  <Link
                    key={offer.refId}
                    to={offer.href}
                    className="bg-white rounded-3xl border border-brand-grey p-5 hover:border-brand-green transition-all shadow-sm flex flex-col gap-2"
                  >
                    <span className="text-[10px] font-black uppercase text-brand-green">
                      {offer.itemType === 'product' ? 'Produit' : 'Service'}
                    </span>
                    <div className="text-base font-black text-brand-navy">{offer.title}</div>
                    <div className="text-sm font-black text-brand-green tabular-nums mt-auto pt-2">
                      {offer.price.toLocaleString('fr-FR')} FCFA
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {latestNews.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xl font-black text-brand-navy uppercase tracking-tight">
                  Dernières nouveautés
                </h3>
                <Link to="/nouveautes" className="text-xs font-extrabold text-brand-green hover:underline">
                  Tout lire →
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {latestNews.map((item) => (
                  <Link
                    key={item.id}
                    to="/nouveautes"
                    className="bg-white rounded-3xl border border-brand-grey p-5 hover:border-brand-green transition-all shadow-sm space-y-1.5"
                  >
                    <div className="text-[10px] font-black uppercase text-brand-green">
                      {item.category}
                    </div>
                    <div className="text-sm font-black text-brand-navy leading-snug">
                      {item.title}
                    </div>
                    <p className="text-xs text-brand-navy/65 line-clamp-2">{item.summary}</p>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <NewsletterBar />
        </div>
      </section>

      {/* SECTION 7: APPEL À L'ACTION FINAL */}
      <section className="py-20 bg-white">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="rounded-3xl sm:rounded-[2.5rem] bg-brand-green p-6 sm:p-12 lg:p-16 text-center text-white relative overflow-hidden shadow-2xl shadow-brand-green/20">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="relative z-10"
            >
              <h2 className="text-xl sm:text-3xl md:text-4xl lg:text-5xl font-extrabold tracking-tight mb-5 uppercase text-balance max-w-3xl mx-auto leading-tight">
                Prêt à commencer ton évolution ?
              </h2>
              <p className="text-base sm:text-xl mb-9 text-white/90 max-w-2xl mx-auto leading-relaxed">
                « Découvre SANDRINO et commence dès aujourd&apos;hui à investir dans tes connaissances, tes compétences et ton avenir. »
              </p>

              <div className="flex flex-col sm:flex-row justify-center gap-3.5 sm:gap-6">
                <Link to="/domains" className="w-full sm:w-auto block min-w-0">
                  <Button
                    variant="primary"
                    size="lg"
                    className="bg-brand-navy hover:bg-brand-navy/90 text-white border-none px-6 sm:px-10 w-full sm:w-auto"
                  >
                    Découvrir nos domaines
                  </Button>
                </Link>
                <Link to="/register" className="w-full sm:w-auto block min-w-0">
                  <Button
                    variant="outline"
                    size="lg"
                    className="bg-white text-brand-navy border-white hover:bg-brand-grey px-6 sm:px-10 w-full sm:w-auto"
                  >
                    Créer mon compte
                  </Button>
                </Link>
              </div>
            </motion.div>
          </div>
        </div>
      </section>
    </>
  );
};
