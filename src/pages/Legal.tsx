import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { ShieldCheck, FileText, Lock, Mail, ArrowLeft } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { PageBanner } from '../components/ui/PageBanner';

export const Legal = () => {
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.replace('#', ''));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [hash]);

  return (
    <>
      <PageBanner
        image="hero_studio"
        imageAlt="Mentions légales et confidentialité SANDRINO"
        compact
        kicker="Informations Réglementaires"
        title={
          <>
            MENTIONS LÉGALES &amp; <span className="text-emerald-400">CONFIDENTIALITÉ</span>
          </>
        }
        subtitle="Transparence, protection des données et règles d'utilisation de la plateforme SANDRINO."
      />
      <div className="bg-brand-grey min-h-screen py-12 sm:py-16 px-4 sm:px-6">
        <div className="mx-auto max-w-4xl">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-brand-navy/60 hover:text-brand-green font-bold text-xs uppercase tracking-widest mb-6 transition-colors"
          >
            <ArrowLeft size={16} />
            Retour à l&apos;accueil
          </Link>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-[2.5rem] border border-brand-grey shadow-sm p-6 sm:p-10 md:p-12 space-y-12"
          >
            <div className="border-b border-brand-grey pb-8">
              <span className="text-brand-green font-bold tracking-[0.25em] uppercase text-xs block mb-2">
                Navigation rapide
              </span>
              <h2 className="text-xl sm:text-3xl font-black text-brand-navy uppercase tracking-tight">
                Mentions Légales, Confidentialité &amp; Conditions
              </h2>
              <p className="text-sm text-brand-navy/60 mt-2 leading-relaxed">
                Consultez nos engagements officiels concernant vos droits, vos paiements et la confidentialité de vos documents.
              </p>
            <div className="flex flex-wrap gap-3 mt-6">
              <a
                href="#mentions"
                className="px-4 py-2 rounded-xl bg-brand-grey text-xs font-bold text-brand-navy hover:bg-brand-green hover:text-white transition-colors"
              >
                Mentions légales
              </a>
              <a
                href="#confidentialite"
                className="px-4 py-2 rounded-xl bg-brand-grey text-xs font-bold text-brand-navy hover:bg-brand-green hover:text-white transition-colors"
              >
                Politique de confidentialité
              </a>
              <a
                href="#conditions"
                className="px-4 py-2 rounded-xl bg-brand-grey text-xs font-bold text-brand-navy hover:bg-brand-green hover:text-white transition-colors"
              >
                Conditions d'utilisation
              </a>
            </div>
          </div>

          {/* 1. Mentions légales */}
          <section id="mentions" className="scroll-mt-28 space-y-4">
            <div className="flex items-center gap-3 text-brand-navy">
              <div className="h-10 w-10 rounded-xl bg-brand-green/10 text-brand-green flex items-center justify-center shrink-0">
                <FileText size={20} />
              </div>
              <h2 className="text-xl font-black uppercase tracking-tight">1. Mentions légales</h2>
            </div>
            <div className="text-sm text-brand-navy/75 leading-relaxed space-y-3 pl-0 sm:pl-13">
              <p>
                <strong>Éditeur de la plateforme :</strong> SANDRINO, dirigé par Pétit SANDRINO.
              </p>
              <p>
                <strong>Activité :</strong> Plateforme dédiée au développement web, à l'entrepreneuriat, à l'apprentissage et au développement personnel.
              </p>
              <p>
                <strong>Adresse e-mail officielle :</strong>{' '}
                <a href="mailto:contact@sandrino.tg" className="text-brand-green font-bold hover:underline">
                  contact@sandrino.tg
                </a>
              </p>
              <p>
                <strong>Contact WhatsApp officiel :</strong> +228 92 39 57 27 (Togo)
              </p>
              <p>
                <strong>Propriété intellectuelle :</strong> L'ensemble des contenus (textes, visuels, présentations et marques) proposés sur SANDRINO sont protégés et destinés à un usage strictement personnel.
              </p>
            </div>
          </section>

          <hr className="border-brand-grey" />

          {/* 2. Politique de confidentialité */}
          <section id="confidentialite" className="scroll-mt-28 space-y-4">
            <div className="flex items-center gap-3 text-brand-navy">
              <div className="h-10 w-10 rounded-xl bg-brand-green/10 text-brand-green flex items-center justify-center shrink-0">
                <Lock size={20} />
              </div>
              <h2 className="text-xl font-black uppercase tracking-tight">2. Politique de confidentialité</h2>
            </div>
            <div className="text-sm text-brand-navy/75 leading-relaxed space-y-3 pl-0 sm:pl-13">
              <p>
                <strong>Données collectées :</strong> Nous collectons uniquement les informations nécessaires à la création de votre compte membre unique, à la préparation de vos documents sur SANDRINO DOCS, au suivi de vos commandes, à la validation des paiements Mobile Money (Mixx by Yas Togo / Moov Money Flooz) et au traitement de vos demandes d&apos;assistance.
              </p>
              <p>
                <strong>Confidentialité et protection des documents privés :</strong> Vos brouillons, documents générés, exports PDF/DOCX/TXT, justificatifs de paiement et échanges d&apos;assistance sont isolés par compte et protégés par des contrôles d&apos;accès stricts côté serveur. Seuls vous-même et l&apos;administration autorisée de SANDRINO pouvez y accéder dans le cadre du support ou de la validation.
              </p>
              <p>
                <strong>Conservation et droits :</strong> Vos données ne sont jamais vendues ni partagées à des tiers commerciaux. Pour toute demande d&apos;accès, de rectification ou de suppression de compte, contactez{' '}
                <a href="mailto:contact@sandrino.tg" className="text-brand-green font-bold hover:underline">
                  contact@sandrino.tg
                </a>
                .
              </p>
            </div>
          </section>

          <hr className="border-brand-grey" />

          {/* 3. Conditions d'utilisation */}
          <section id="conditions" className="scroll-mt-28 space-y-4">
            <div className="flex items-center gap-3 text-brand-navy">
              <div className="h-10 w-10 rounded-xl bg-brand-green/10 text-brand-green flex items-center justify-center shrink-0">
                <ShieldCheck size={20} />
              </div>
              <h2 className="text-xl font-black uppercase tracking-tight">3. Conditions d&apos;utilisation</h2>
            </div>
            <div className="text-sm text-brand-navy/75 leading-relaxed space-y-3 pl-0 sm:pl-13">
              <p>
                <strong>Commandes et paiements Mobile Money :</strong> Toute commande de produit numérique, de service ou d&apos;abonnement SANDRINO DOCS fait l&apos;objet d&apos;un règlement manuel vérifié (Mixx by Yas Togo ou Moov Money Flooz). L&apos;envoi d&apos;une demande de paiement ne vaut pas confirmation : l&apos;abonnement, les crédits et le reçu PDF officiel ne sont activés qu&apos;après vérification et validation par l&apos;administration.
              </p>
              <p>
                <strong>Utilisation de SANDRINO DOCS &amp; Crédits :</strong> Chaque génération réussie consomme les crédits prévus selon le volume du document. Une génération échouée ne débite aucun crédit. Les documents à portée juridique, administrative ou financière peuvent nécessiter une relecture professionnelle avant usage officiel.
              </p>
              <p>
                <strong>Programme de parrainage et fidélité :</strong> Les crédits bonus de parrainage ne sont attribués qu&apos;après confirmation réelle d&apos;un abonnement payant du filleul. L&apos;auto-parrainage, la création de multiples comptes ou toute tentative de contournement entraînent l&apos;annulation des bonus et la suspension du programme de récompenses sur le compte concerné.
              </p>
              <p>
                <strong>Usage personnel :</strong> Les ressources acquises sont réservées à votre usage personnel ou professionnel propre. Toute revente, redistribution non autorisée ou partage public des fichiers de la boutique est interdit.
              </p>
            </div>
          </section>

          <div className="pt-6 border-t border-brand-grey flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <p className="text-xs text-brand-navy/60">
              Une question concernant ces conditions ou vos données personnelles ?
            </p>
            <Link to="/contact">
              <Button variant="secondary" size="sm" className="rounded-xl">
                <Mail size={16} className="mr-2" />
                Contacter SANDRINO
              </Button>
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
    </>
  );
};
