import { Link } from 'react-router-dom';
import { ArrowLeft, Sparkles, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DocsCatalogBrowser } from '../components/docs/DocsCatalogBrowser';
import { PageBanner } from '../components/ui/PageBanner';
import { Button } from '../components/ui/Button';

export const SandrinoDocsCatalog = () => {
  const { user } = useAuth();

  return (
    <>
      <PageBanner
        image="sandrino_docs"
        imageAlt="Catalogue des modèles SANDRINO DOCS"
        align="left"
        compact
        topBreadcrumb={
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Link
              to="/docs"
              className="inline-flex items-center gap-2 hover:text-emerald-400 transition-colors"
            >
              <ArrowLeft size={15} />
              Présentation SANDRINO DOCS
            </Link>
            {user ? (
              <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-emerald-400 hover:underline">
                <UserCheck size={14} />
                Mon Espace Membre
              </Link>
            ) : (
              <span>Compte unique SANDRINO · Membre &amp; visiteur</span>
            )}
          </div>
        }
        kicker="Modèles professionnels prêts à remplir"
        title={
          <>
            CATALOGUE <span className="text-emerald-400">SANDRINO DOCS</span>
          </>
        }
        subtitle="Sélectionnez un modèle guidé ou confiez directement vos idées à l’Assistant IA pour rédiger et structurer votre document en quelques instants."
        rightSlot={
          <Link to="/docs/assistant" className="w-full sm:w-auto block min-w-0">
            <Button variant="secondary" size="lg" className="w-full sm:w-auto rounded-2xl sm:whitespace-nowrap shadow-xl shadow-brand-green/20">
              <Sparkles size={16} className="mr-2 shrink-0" />
              Générer depuis mes idées
            </Button>
          </Link>
        }
      />

      <DocsCatalogBrowser headingAs="h2" sectionId="catalogue-documents" />
    </>
  );
};
