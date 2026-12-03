import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Button } from '../components/ui/Button';
import {
  Briefcase,
  UserCircle,
  Heart,
  GraduationCap,
  Code2,
  CheckCircle2,
  Search,
  BookOpen,
  Zap,
  ArrowRight,
} from 'lucide-react';
import webDevDomainImg from '../assets/images/domain_web_dev_workspace_1795209856598.jpg';

const featuredWebDomain = {
  title: 'DÉVELOPPEMENT WEB',
  subtitle: 'Nouveau domaine phare · Conception & Solutions Numériques',
  description:
    'Apprenez à concevoir des sites internet professionnels, des applications web réactives et des plateformes connectées au Mobile Money. De l’interface utilisateur au déploiement en production, maîtrisez les technologies web modernes.',
  image: webDevDomainImg,
  themes: [
    'Création de sites vitrines professionnels',
    'Applications React, TypeScript & Tailwind',
    'Boutiques en ligne & intégration Mobile Money',
    'Architecture Backend, API & bases de données',
    'Design responsive & expérience utilisateur (UI/UX)',
    'Sécurité, performance & mise en ligne',
  ],
};

const domainList = [
  {
    title: 'ENTREPRENEURIAT',
    description:
      'Découvrez des conseils, des ressources et des outils pour développer vos idées, mieux comprendre le monde entrepreneurial et avancer dans vos projets.',
    icon: <Briefcase size={28} />,
    themes: ['Entrepreneuriat', 'Business en ligne', 'Marketing digital', 'Création de projets', 'Opportunités numériques'],
    headerBg: 'bg-blue-700',
    bodyBg: 'bg-blue-50/70',
    cardBorder: 'border-blue-200 hover:border-blue-400',
    iconCheck: 'text-blue-600',
    labelColor: 'text-blue-800/70',
    buttonBg: 'bg-blue-700 hover:bg-blue-800 text-white',
  },
  {
    title: 'DÉVELOPPEMENT PERSONNEL',
    description:
      'Développez votre potentiel grâce à des ressources consacrées à la motivation, la discipline, la confiance en soi et la réalisation de vos objectifs.',
    icon: <UserCircle size={28} />,
    themes: ['Motivation', 'Discipline', 'Confiance en soi', 'Gestion des objectifs', 'Habitudes positives'],
    headerBg: 'bg-amber-700',
    bodyBg: 'bg-amber-50/70',
    cardBorder: 'border-amber-200 hover:border-amber-400',
    iconCheck: 'text-amber-600',
    labelColor: 'text-amber-900/70',
    buttonBg: 'bg-amber-700 hover:bg-amber-800 text-white',
  },
  {
    title: 'BIEN-ÊTRE',
    description:
      'Découvrez des ressources et des conseils pour développer de meilleures habitudes et favoriser votre équilibre personnel au quotidien.',
    icon: <Heart size={28} />,
    themes: ['Gestion du stress', 'Équilibre personnel', 'Habitudes de vie', 'Organisation', 'Bien-être mental général'],
    headerBg: 'bg-teal-700',
    bodyBg: 'bg-teal-50/70',
    cardBorder: 'border-teal-200 hover:border-teal-400',
    iconCheck: 'text-teal-600',
    labelColor: 'text-teal-900/70',
    buttonBg: 'bg-teal-700 hover:bg-teal-800 text-white',
  },
  {
    title: 'FORMATION ET APPRENTISSAGE',
    description:
      'Développez de nouvelles compétences grâce à des guides, des formations et des ressources pratiques accessibles à différents niveaux.',
    icon: <GraduationCap size={28} />,
    themes: ['Apprentissage de compétences', 'Formations numériques', 'Guides pratiques', 'Ressources éducatives', 'Développement pro'],
    headerBg: 'bg-violet-700',
    bodyBg: 'bg-violet-50/70',
    cardBorder: 'border-violet-200 hover:border-violet-400',
    iconCheck: 'text-violet-600',
    labelColor: 'text-violet-900/70',
    buttonBg: 'bg-violet-700 hover:bg-violet-800 text-white',
  },
];

export const Domains = () => {
  return (
    <>
      {/* 1. HERO DES DOMAINES */}
      <section className="relative pt-24 pb-20 sm:pt-28 sm:pb-24 bg-brand-navy overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 z-0 pointer-events-none select-none">
          <img
            src={featuredWebDomain.image}
            alt="Domaines d'expertise SANDRINO"
            decoding="async"
            className="h-full w-full object-cover opacity-30 scale-[1.02]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#071024]/90 via-[#0B1730]/80 to-[#0B1730]/95" />
        </div>

        <div className="mx-auto max-w-7xl px-6 relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="text-center max-w-3xl mx-auto"
          >
            <span className="text-emerald-400 font-bold tracking-[0.25em] uppercase text-xs mb-4 block">
              5 Pôles de Compétences · Exploration
            </span>
            <h1 className="text-3xl sm:text-4xl md:text-6xl font-extrabold text-white mb-6 sm:mb-8 tracking-tight uppercase text-balance max-w-2xl mx-auto leading-tight">
              NOS DOMAINES <span className="text-emerald-400">D&apos;EXPERTISE</span>
            </h1>
            <p className="text-base sm:text-xl text-slate-200 leading-relaxed">
              « SANDRINO propose des ressources et des accompagnements dans cinq domaines complémentaires — incluant désormais le développement web — pour apprendre, bâtir et concrétiser vos ambitions. »
            </p>
          </motion.div>
        </div>
      </section>

      {/* 2. DOMAINE PHARE : DÉVELOPPEMENT WEB + GRILLE DES 4 AUTRES DOMAINES */}
      <section className="py-20 sm:py-24 bg-white">
        <div className="mx-auto max-w-7xl px-6 space-y-12">
          {/* Featured Split Card: Développement Web */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="rounded-[2.5rem] overflow-hidden border border-brand-navy/10 bg-brand-navy text-white shadow-2xl grid grid-cols-1 lg:grid-cols-12"
          >
            <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-full bg-slate-900 overflow-hidden">
              <img
                src={featuredWebDomain.image}
                alt="Espace de travail Développement Web SANDRINO"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-brand-navy/85 via-brand-navy/25 to-transparent" />
              <div className="absolute bottom-6 left-6 right-6 flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg shrink-0">
                  <Code2 size={24} />
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-400 block">
                    01 · Pôle Numérique
                  </span>
                  <span className="text-sm font-bold text-white">Sites, Applications & Solutions Web</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 p-8 sm:p-10 lg:p-12 flex flex-col justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-400 block mb-2">
                  {featuredWebDomain.subtitle}
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold uppercase tracking-tight mb-4 text-white">
                  {featuredWebDomain.title}
                </h2>
                <p className="text-sm sm:text-base text-slate-200 leading-relaxed mb-8">
                  {featuredWebDomain.description}
                </p>

                <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-4">
                  Compétences & solutions couvertes
                </h3>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-8">
                  {featuredWebDomain.themes.map((theme, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-100 font-medium">
                      <CheckCircle2 size={17} className="text-emerald-400 shrink-0 mt-0.5" />
                      <span>{theme}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 pt-4 border-t border-white/10">
                <Link to="/services" className="w-full sm:w-auto">
                  <Button variant="secondary" size="lg" className="w-full px-8">
                    Commander un site ou projet web
                    <ArrowRight size={16} className="ml-2" />
                  </Button>
                </Link>
                <Link to="/shop" className="w-full sm:w-auto">
                  <Button variant="outline" size="lg" className="w-full border-white/30 text-white hover:bg-white/10 px-8">
                    Guides &amp; Kits Web
                  </Button>
                </Link>
              </div>
            </div>
          </motion.div>

          {/* Remaining 4 Domains Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {domainList.map((domain, index) => (
              <motion.div
                key={domain.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: index * 0.08 }}
                className={`group flex flex-col h-full rounded-[2.25rem] overflow-hidden border hover:shadow-xl transition-all duration-300 ${domain.bodyBg} ${domain.cardBorder}`}
              >
                <div className={`p-8 sm:p-10 ${domain.headerBg} text-white`}>
                  <div className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 group-hover:scale-105 transition-transform duration-300">
                    {domain.icon}
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold mb-3 tracking-tight uppercase">{domain.title}</h3>
                  <p className="text-sm sm:text-base text-white/90 leading-relaxed">{domain.description}</p>
                </div>

                <div className={`p-8 sm:p-10 flex flex-col flex-grow ${domain.bodyBg}`}>
                  <h4 className={`text-xs font-bold uppercase tracking-widest mb-5 ${domain.labelColor}`}>
                    Thèmes abordés
                  </h4>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-8 flex-grow">
                    {domain.themes.map((theme, i) => (
                      <li key={i} className="flex items-center gap-2.5 text-brand-navy font-medium text-sm">
                        <CheckCircle2 className={`${domain.iconCheck} shrink-0`} size={17} />
                        <span>{theme}</span>
                      </li>
                    ))}
                  </ul>

                  <Link to="/shop" className="w-full sm:w-auto mt-auto">
                    <Button variant="primary" size="lg" className={`w-full border-none ${domain.buttonBg}`}>
                      Explorer les ressources
                    </Button>
                  </Link>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. SECTION — COMMENT SANDRINO PEUT VOUS AIDER ? */}
      <section className="py-24 bg-brand-navy text-white overflow-hidden relative">
        <div className="absolute top-0 right-0 w-1/2 h-full bg-brand-green/5 -skew-x-12 transform translate-x-1/4 pointer-events-none" />

        <div className="mx-auto max-w-7xl px-6 relative z-10">
          <div className="text-center mb-20">
            <h2 className="text-2xl md:text-5xl font-bold mb-6 uppercase tracking-tight text-balance max-w-3xl mx-auto leading-tight">
              UN SEUL OBJECTIF : <span className="text-brand-green">VOUS AIDER À PROGRESSER</span>
            </h2>
            <div className="h-1.5 w-24 bg-brand-green mx-auto mb-8" />
            <p className="text-lg sm:text-xl text-brand-grey/80 max-w-3xl mx-auto leading-relaxed">
              « Quel que soit votre point de départ, SANDRINO vous propose des ressources et des outils conçus pour vous aider à apprendre, développer vos compétences et avancer progressivement vers vos objectifs. »
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-12 relative">
            <div className="hidden md:block absolute top-12 left-1/4 right-1/4 h-px border-t border-dashed border-white/20 z-0" />

            {[
              {
                step: '01',
                title: 'DÉCOUVRIR',
                desc: 'Explorez les cinq domaines et choisissez les ressources qui correspondent à vos besoins spécifiques.',
                icon: <Search size={28} />,
              },
              {
                step: '02',
                title: 'APPRENDRE',
                desc: 'Accédez à des contenus et des outils pratiques pour développer vos connaissances avec méthode.',
                icon: <BookOpen size={28} />,
              },
              {
                step: '03',
                title: "PASSER À L'ACTION",
                desc: 'Transformez vos nouvelles compétences en réalisations concrètes pour vos projets personnels et digitaux.',
                icon: <Zap size={28} />,
              },
            ].map((item, index) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.55, delay: index * 0.15 }}
                className="relative z-10 flex flex-col items-center text-center group"
              >
                <div className="mb-8 relative">
                  <div className="h-24 w-24 rounded-3xl bg-white/5 border border-white/10 flex items-center justify-center text-brand-green group-hover:bg-brand-green group-hover:text-white transition-all duration-300">
                    {item.icon}
                  </div>
                  <span className="absolute -top-3 -right-3 h-10 w-10 rounded-full bg-brand-navy border-2 border-brand-green flex items-center justify-center text-xs font-bold tabular-nums">
                    {item.step}
                  </span>
                </div>
                <h3 className="text-xl font-bold mb-4 uppercase tracking-wider">{item.title}</h3>
                <p className="text-brand-grey/65 leading-relaxed">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. APPEL À L'ACTION FINAL */}
      <section className="py-24 bg-white">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="rounded-3xl sm:rounded-[3rem] bg-brand-green p-6 sm:p-12 lg:p-20 text-center text-white relative overflow-hidden shadow-2xl shadow-brand-green/20">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.55 }}
              className="relative z-10"
            >
              <h2 className="text-lg sm:text-2xl md:text-4xl lg:text-5xl font-extrabold tracking-tight mb-6 sm:mb-8 uppercase leading-snug text-balance max-w-3xl mx-auto">
                TROUVEZ LES RESSOURCES QUI CORRESPONDENT À VOS OBJECTIFS.
              </h2>
              <p className="text-base sm:text-xl mb-10 text-white/90 max-w-2xl mx-auto leading-relaxed">
                « Explorez les différents univers de SANDRINO et découvrez progressivement les ressources et accompagnements disponibles. »
              </p>

              <div className="flex flex-col sm:flex-row justify-center gap-4 sm:gap-6">
                <Link to="/shop">
                  <Button variant="primary" size="lg" className="bg-brand-navy hover:bg-brand-navy/90 text-white border-none px-10">
                    Explorer la Boutique
                  </Button>
                </Link>
                <Link to="/services">
                  <Button variant="outline" size="lg" className="bg-white text-brand-navy border-white hover:bg-brand-grey px-10">
                    Découvrir nos Services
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
