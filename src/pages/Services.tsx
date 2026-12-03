import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Briefcase, Handshake, Loader2, MessageSquare, ShieldCheck } from 'lucide-react';
import { Service } from '../types/sandrino';
import { serviceService } from '../lib/serviceService';
import { ServiceCard } from '../components/services/ServiceCard';
import { Button } from '../components/ui/Button';
import { PageBanner } from '../components/ui/PageBanner';

export const Services = () => {
  const [services, setServices] = useState<Service[]>(() =>
    serviceService.getLocalServicesSync()
  );
  const [loading, setLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('Tous');

  useEffect(() => {
    let active = true;
    const refresh = () => {
      serviceService.getAllServices().then((list) => {
        if (active) {
          setServices(list);
          setLoading(false);
        }
      });
    };
    const handleSync = () => {
      if (active) setServices(serviceService.getLocalServicesSync());
    };
    refresh();
    window.addEventListener('sandrino:catalog-updated', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      active = false;
      window.removeEventListener('sandrino:catalog-updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(services.map((s) => s.category)));
    return ['Tous', ...unique];
  }, [services]);

  const filteredServices = useMemo(() => {
    if (selectedCategory === 'Tous') return services;
    return services.filter((s) => s.category === selectedCategory);
  }, [services, selectedCategory]);

  return (
    <>
      <PageBanner
        image="service_web_consulting"
        imageAlt="Prestations et accompagnement sur mesure SANDRINO"
        kicker={
          <>
            <Briefcase size={14} />
            Prestations &amp; Accompagnement Sur Mesure
          </>
        }
        title={
          <>
            DES SERVICES POUR <span className="text-emerald-400">CONCRÉTISER</span> VOS AMBITIONS
          </>
        }
        subtitle="Création de sites web professionnels, applications connectées au Mobile Money, conseil entrepreneurial et mentorat individuel. Un accompagnement direct avec Pétit SANDRINO."
        footerMeta={
          <>
            <span className="inline-flex items-center gap-2">
              <ShieldCheck size={15} className="text-emerald-400" />
              Devis transparent en FCFA
            </span>
            <span className="text-white/25" aria-hidden="true">·</span>
            <span>Suivi personnalisé sur WhatsApp &amp; Espace Membre</span>
          </>
        }
      />

      <section className="py-16 sm:py-20 bg-brand-grey min-h-[60vh]">
        <div className="mx-auto max-w-7xl px-6">
          <div className="bg-white p-5 rounded-3xl border border-brand-grey shadow-sm mb-10 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-brand-navy text-white'
                      : 'bg-brand-grey text-brand-navy/70 hover:text-brand-navy'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <Link to="/contact">
              <Button variant="outline" size="sm" className="rounded-xl text-xs">
                <MessageSquare size={14} className="mr-1.5" />
                Demander un devis sur mesure
              </Button>
            </Link>
          </div>

          {loading ? (
            <div className="py-24 text-center">
              <Loader2 className="animate-spin text-brand-green mx-auto mb-3" size={32} />
              <p className="text-sm font-medium text-brand-navy/60">Chargement des services...</p>
            </div>
          ) : filteredServices.length === 0 ? (
            <div className="bg-white p-14 rounded-3xl border border-brand-grey text-center">
              <p className="text-sm font-bold text-brand-navy mb-2">
                Aucun service disponible dans cette catégorie pour le moment.
              </p>
              {selectedCategory !== 'Tous' && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedCategory('Tous')}
                >
                  Voir tous les services
                </Button>
              )}
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="grid grid-cols-1 md:grid-cols-2 gap-8"
            >
              {filteredServices.map((service) => (
                <ServiceCard key={service.id} service={service} />
              ))}
            </motion.div>
          )}

          {/* BANDEAU SANDRINO AFFILIATION */}
          <div className="mt-14 rounded-3xl bg-brand-navy text-white p-6 sm:p-10 border border-emerald-500/25 overflow-hidden flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-2 min-w-0">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">
                <Handshake size={15} className="shrink-0" />
                SANDRINO AFFILIATION · Services Pro
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-white">
                Apportez des clients pour nos services et soyez rémunéré
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                Recommandez nos prestations de création web et d&apos;accompagnement avec votre code affilié et suivez vos commissions en temps réel.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap gap-3 w-full lg:w-auto min-w-0">
              <Link to="/affiliation" className="w-full sm:w-auto block min-w-0">
                <Button variant="secondary" size="md" className="w-full sm:w-auto px-4 sm:px-6 text-xs sm:text-sm sm:whitespace-nowrap">
                  Rejoindre l&apos;affiliation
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
    </>
  );
};
