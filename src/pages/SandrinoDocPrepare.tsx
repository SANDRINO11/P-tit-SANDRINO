import { useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, FileText, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DocCategory, DocDraft, DocTemplate } from '../types/sandrino';
import { docsCatalogService } from '../lib/docsCatalogService';
import { docDraftsService } from '../lib/docDraftsService';
import { DocIcon } from '../components/docs/DocIcon';
import { SmartDocumentForm } from '../components/docs/SmartDocumentForm';
import { resolveMediaUrl } from '../lib/mediaAssets';
import { PageBanner } from '../components/ui/PageBanner';
import { Button } from '../components/ui/Button';

export const SandrinoDocPrepare = () => {
  const { docId } = useParams<{ docId: string }>();
  const [searchParams] = useSearchParams();
  const draftParam = searchParams.get('draft');
  const location = useLocation();
  const { user, profile, loading: authLoading } = useAuth();

  const initialSync = docId
    ? docsCatalogService.getTemplateByIdSync(docId)
    : { template: null, category: null };

  const [loading, setLoading] = useState<boolean>(
    () => Boolean(docId) && (!initialSync.template || Boolean(draftParam))
  );
  const [template, setTemplate] = useState<DocTemplate | null>(initialSync.template);
  const [category, setCategory] = useState<DocCategory | null>(initialSync.category);
  const [initialDraft, setInitialDraft] = useState<DocDraft | null>(null);
  const [draftAccessError, setDraftAccessError] = useState(false);

  useEffect(() => {
    let active = true;

    const load = async (silent = false) => {
      if (!docId) {
        if (active) {
          setTemplate(null);
          setCategory(null);
          setInitialDraft(null);
          setDraftAccessError(false);
          setLoading(false);
        }
        return;
      }

      const syncFound = docsCatalogService.getTemplateByIdSync(docId);
      if (!silent && syncFound.template) {
        setTemplate(syncFound.template);
        setCategory(syncFound.category);
        if (!draftParam) {
          setLoading(false);
        }
      } else if (!silent && !syncFound.template) {
        setLoading(true);
      }

      if (!draftParam) {
        setInitialDraft(null);
        setDraftAccessError(false);
      }

      try {
        const found = await docsCatalogService.getTemplateById(docId);
        let loadedDraft: DocDraft | null = null;
        let accessDenied = false;

        if (draftParam) {
          if (!user) {
            if (!authLoading) {
              accessDenied = true;
            }
          } else {
            const fetchedDraft = await docDraftsService.getUserDraft(draftParam, user.id);
            if (!fetchedDraft || fetchedDraft.userId !== user.id) {
              accessDenied = true;
            } else {
              loadedDraft = fetchedDraft;
            }
          }
        }

        if (active) {
          if (found.template || !syncFound.template) {
            setTemplate(found.template);
            setCategory(found.category);
          }
          if (!draftParam || user || !authLoading) {
            setInitialDraft(loadedDraft);
            setDraftAccessError(accessDenied);
            setLoading(false);
          }
        }
      } catch {
        if (active) {
          setLoading(false);
        }
      }
    };

    void load(false);

    const onUpdate = () => {
      if (!docId) return;
      const syncFound = docsCatalogService.getTemplateByIdSync(docId);
      if (syncFound.template) {
        setTemplate(syncFound.template);
        setCategory(syncFound.category);
      } else {
        void load(true);
      }
    };
    window.addEventListener('sandrino:docs-catalog-updated', onUpdate);
    return () => {
      active = false;
      window.removeEventListener('sandrino:docs-catalog-updated', onUpdate);
    };
  }, [docId, draftParam, user?.id, authLoading]);

  if (loading) {
    return (
      <section className="py-24 bg-white">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 text-center">
          <p className="text-sm font-semibold text-brand-navy/65">
            Chargement du formulaire intelligent...
          </p>
        </div>
      </section>
    );
  }

  if (!template || !template.isActive) {
    return (
      <>
        <PageBanner
          image="sandrino_docs"
          compact
          kicker="SANDRINO DOCS"
          title={
            <>
              MODÈLE <span className="text-emerald-400">INDISPONIBLE</span>
            </>
          }
          subtitle="Ce modèle n'est pas actif actuellement dans le catalogue SANDRINO DOCS ou son identifiant est invalide."
        />
        <section className="py-16 sm:py-20 bg-brand-grey min-h-[55vh]">
          <div className="mx-auto max-w-2xl px-4 sm:px-6">
            <div className="bg-white p-8 sm:p-10 rounded-3xl border border-brand-grey shadow-sm text-center space-y-5">
              <div className="h-14 w-14 rounded-2xl bg-brand-grey text-brand-navy flex items-center justify-center mx-auto">
                <FileText size={26} />
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-brand-navy uppercase">
                Document introuvable ou inactif
              </h2>
              <p className="text-sm sm:text-base text-brand-navy/70 leading-relaxed">
                Parcourez le catalogue complet pour sélectionner un modèle actif ou utilisez l&apos;Assistant IA libre.
              </p>
              <div className="pt-2">
                <Link to="/docs/catalogue">
                  <Button variant="primary" size="md">
                    <ArrowLeft size={16} className="mr-2" />
                    Retour au catalogue SANDRINO DOCS
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </>
    );
  }

  const requiresMemberLogin = template.accessLevel === 'members_only' && !user;

  return (
    <>
      {/* EN-TÊTE NAVY DU FORMULAIRE */}
      <section className="relative overflow-hidden bg-brand-navy text-white py-12 sm:py-16 border-b border-white/10">
        <div className="absolute inset-0 z-0 pointer-events-none select-none">
          <img
            src={resolveMediaUrl('sandrino_docs')}
            alt="Préparation de document SANDRINO DOCS"
            referrerPolicy="no-referrer"
            decoding="async"
            className="h-full w-full object-cover opacity-25 scale-[1.02]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#071024]/92 via-[#0B1730]/82 to-[#0B1730]/96" />
        </div>
        <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6">
          <div className="mb-5 flex flex-wrap items-center gap-3 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Link
              to="/docs/catalogue"
              className="inline-flex items-center gap-2 hover:text-emerald-400 transition-colors"
            >
              <ArrowLeft size={15} />
              Retour au catalogue
            </Link>
            <span className="text-white/25" aria-hidden="true">/</span>
            <span>{category ? `${category.code}. ${category.name}` : 'SANDRINO DOCS'}</span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-start gap-5">
            <div className="h-14 w-14 rounded-2xl bg-brand-green text-white flex items-center justify-center shrink-0">
              <DocIcon iconKey={template.iconKey} size={26} />
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">
                Formulaire intelligent · {template.id}
              </p>
              <h1 className="text-2xl sm:text-4xl font-extrabold uppercase tracking-tight text-white text-balance">
                {template.name}
              </h1>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
                {template.description}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CORPS DU FORMULAIRE */}
      <section className="py-10 sm:py-14 bg-brand-grey min-h-[60vh]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          {draftAccessError ? (
            <div className="bg-white p-8 sm:p-10 rounded-3xl border border-brand-grey shadow-sm space-y-5">
              <div className="h-12 w-12 rounded-2xl bg-brand-navy text-white flex items-center justify-center">
                <Lock size={22} />
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-brand-navy uppercase">
                Accès privé à ce brouillon
              </h2>
              <p className="text-sm sm:text-base text-brand-navy/75 leading-relaxed max-w-2xl">
                Ce brouillon est rattaché à un compte membre privé. Connecte-toi avec le compte propriétaire du document ou démarre un nouveau document.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                {!user && (
                  <Link to="/login" state={{ from: location }}>
                    <Button variant="primary" size="md">
                      Se connecter
                      <ArrowRight size={16} className="ml-2" />
                    </Button>
                  </Link>
                )}
                <Link to={`/docs/creer/${template.id}`}>
                  <Button variant="outline" size="md">
                    Démarrer un nouveau formulaire
                  </Button>
                </Link>
              </div>
            </div>
          ) : requiresMemberLogin ? (
            <div className="bg-white p-8 sm:p-10 rounded-3xl border border-brand-grey shadow-sm space-y-5">
              <div className="h-12 w-12 rounded-2xl bg-brand-navy text-white flex items-center justify-center">
                <Lock size={22} />
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-brand-navy uppercase">
                Modèle réservé aux membres connectés
              </h2>
              <p className="text-sm sm:text-base text-brand-navy/75 leading-relaxed max-w-2xl">
                Ce modèle de document est configuré pour les membres SANDRINO. Connecte-toi ou crée ton compte unique SANDRINO pour remplir le formulaire.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link to="/login" state={{ from: location }}>
                  <Button variant="primary" size="md">
                    Se connecter
                    <ArrowRight size={16} className="ml-2" />
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="outline" size="md">
                    Créer un compte membre
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <SmartDocumentForm
              key={`${template.id}-${initialDraft?.id || 'new'}`}
              template={template}
              category={category}
              initialDraft={initialDraft}
              user={user}
              profile={profile}
            />
          )}
        </div>
      </section>
    </>
  );
};
