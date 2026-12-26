import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Check,
  Copy,
  Lightbulb,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  platformModulesService,
  type BusinessIdeaStructured,
} from '../lib/platformModulesService';
import { Button } from '../components/ui/Button';
import { NavyPhotoBackdrop } from '../components/ui/NavyPhotoBackdrop';

export const BusinessIdeaGenerator = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [domain, setDomain] = useState('');
  const [budget, setBudget] = useState('');
  const [skills, setSkills] = useState('');
  const [country, setCountry] = useState('Togo');
  const [goal, setGoal] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [ideas, setIdeas] = useState<BusinessIdeaStructured[]>([]);
  const [disclaimer, setDisclaimer] = useState('');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [savedIdx, setSavedIdx] = useState<number[]>([]);
  const [savingIdx, setSavingIdx] = useState<number | null>(null);
  const [notice, setNotice] = useState('');

  const handleBack = () => {
    const idx =
      typeof window !== 'undefined' && window.history.state && typeof window.history.state.idx === 'number'
        ? window.history.state.idx
        : 0;
    if (idx > 0) navigate(-1);
    else navigate('/');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    setIdeas([]);
    setSavedIdx([]);
    try {
      const res = await platformModulesService.generateBusinessIdeas({
        domain,
        budget,
        skills,
        country,
        goal,
      });
      setIdeas(res.ideas || []);
      setDisclaimer(res.disclaimer || '');
    } catch (err: any) {
      setError(err?.message || 'Impossible de générer des idées business pour le moment.');
    } finally {
      setLoading(false);
    }
  };

  const formatIdeaText = (idea: BusinessIdeaStructured) =>
    [
      `IDÉE BUSINESS : ${idea.name}`,
      `Concept : ${idea.concept}`,
      `Clients ciblés : ${idea.targetCustomers}`,
      `Produits / Services : ${idea.productsServices}`,
      `Budget de démarrage estimatif : ${idea.estimatedStartupBudget}`,
      `Trouver des clients : ${idea.customerAcquisition}`,
      `Stratégie de commercialisation : ${idea.marketingStrategy}`,
      `Possibilités de développement : ${idea.growthPotential}`,
      '',
      'Note : Estimations indicatives, aucune garantie de revenus.',
    ].join('\n');

  const handleCopy = async (idea: BusinessIdeaStructured, idx: number) => {
    try {
      await navigator.clipboard.writeText(formatIdeaText(idea));
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx((prev) => (prev === idx ? null : prev)), 2000);
    } catch {
      setNotice('Copie automatique indisponible sur ce navigateur.');
    }
  };

  const handleSave = async (idea: BusinessIdeaStructured, idx: number) => {
    if (!user?.id) {
      setError('Connectez-vous à votre espace membre pour sauvegarder vos idées business.');
      return;
    }
    setSavingIdx(idx);
    setError('');
    setNotice('');
    try {
      await platformModulesService.saveBusinessIdea(
        user.id,
        { domain, budget, skills, country, goal },
        idea
      );
      setSavedIdx((prev) => [...prev, idx]);
      setNotice(`« ${idea.name} » a été sauvegardée dans votre espace membre (onglet Idées business).`);
    } catch (err: any) {
      setError(err?.message || 'Sauvegarde impossible.');
    } finally {
      setSavingIdx(null);
    }
  };

  return (
    <div className="min-h-screen bg-brand-grey pb-20">
      <section className="relative overflow-hidden bg-brand-navy text-white pt-10 pb-12 px-4 sm:px-6 border-b border-white/10">
        <NavyPhotoBackdrop imageKey="hero_learning" />
        <div className="relative z-10 mx-auto max-w-6xl">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold mb-5 transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            Retour
          </button>
          <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-[0.2em] mb-3">
            <Lightbulb size={14} />
            Générateur assisté par IA
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight leading-tight">
            Générateur d&apos;Idées Business
          </h1>
          <p className="text-sm sm:text-base text-white/75 mt-3 max-w-2xl leading-relaxed">
            Indiquez votre domaine, votre budget de départ, vos compétences et votre pays pour recevoir 3 propositions d&apos;activités structurées et adaptées à votre marché.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 -mt-6 space-y-6">
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-brand-navy">Domaine d&apos;intérêt *</span>
              <input
                required
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="Ex : Alimentation, services numériques, mode..."
                className="w-full h-11 px-4 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-brand-navy">Budget de départ *</span>
              <input
                required
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="Ex : 100 000 FCFA, 500 EUR..."
                className="w-full h-11 px-4 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-brand-navy">Pays / Marché ciblé *</span>
              <input
                required
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Ex : Togo, Côte d'Ivoire, Sénégal, France..."
                className="w-full h-11 px-4 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green"
              />
            </label>
            <label className="block space-y-1.5 md:col-span-2 lg:col-span-1">
              <span className="text-xs font-bold text-brand-navy">Vos compétences</span>
              <input
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="Ex : Vente, graphisme, gestion, cuisine..."
                className="w-full h-11 px-4 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green"
              />
            </label>
            <label className="block space-y-1.5 md:col-span-2">
              <span className="text-xs font-bold text-brand-navy">Objectif commercial</span>
              <input
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="Ex : Complément de revenu, lancer une boutique rentable en 6 mois..."
                className="w-full h-11 px-4 rounded-xl border border-brand-grey text-sm focus:outline-none focus:border-brand-green"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <p className="text-[11px] text-brand-navy/60 max-w-xl flex items-start gap-2">
              <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
              <span>
                Les résultats sont produits en direct par IA et ne consomment aucun crédit SANDRINO DOCS. Les budgets sont des estimations indicatives et non des garanties de revenus.
              </span>
            </p>
            <Button
              type="submit"
              variant="secondary"
              size="lg"
              disabled={loading}
              className="rounded-xl text-xs font-extrabold px-6"
            >
              {loading ? (
                <>
                  <Loader2 size={15} className="mr-2 animate-spin" />
                  Génération en cours...
                </>
              ) : (
                <>
                  <Sparkles size={15} className="mr-2" />
                  Générer 3 idées structurées
                </>
              )}
            </Button>
          </div>
        </form>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-bold p-4 rounded-2xl">
            {error}
          </div>
        )}
        {notice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold p-4 rounded-2xl flex flex-wrap items-center justify-between gap-2">
            <span>{notice}</span>
            {user?.id && (
              <Link to="/dashboard?tab=idees" className="underline text-brand-green">
                Voir mes idées sauvegardées
              </Link>
            )}
          </div>
        )}

        {disclaimer && ideas.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold p-4 rounded-2xl flex items-start gap-2.5">
            <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
            <span>{disclaimer}</span>
          </div>
        )}

        {ideas.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {ideas.map((idea, idx) => (
              <div
                key={`${idea.name}-${idx}`}
                className="bg-white rounded-3xl border border-brand-grey p-6 shadow-sm flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-brand-green text-[11px] font-black uppercase">
                    Proposition #{idx + 1}
                  </span>
                </div>
                <h2 className="text-lg font-black text-brand-navy leading-snug">{idea.name}</h2>
                <p className="text-xs text-brand-navy/80 leading-relaxed">{idea.concept}</p>

                <div className="space-y-3 text-xs border-t border-brand-grey pt-3">
                  <div>
                    <div className="font-extrabold text-brand-navy uppercase text-[10px] tracking-wider">
                      Clients ciblés
                    </div>
                    <p className="text-brand-navy/75 mt-0.5">{idea.targetCustomers}</p>
                  </div>
                  <div>
                    <div className="font-extrabold text-brand-navy uppercase text-[10px] tracking-wider">
                      Produits / Services à proposer
                    </div>
                    <p className="text-brand-navy/75 mt-0.5">{idea.productsServices}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-brand-grey/70">
                    <div className="font-extrabold text-brand-navy uppercase text-[10px] tracking-wider">
                      Budget de démarrage estimatif
                    </div>
                    <p className="text-brand-green font-bold mt-0.5">{idea.estimatedStartupBudget}</p>
                  </div>
                  <div>
                    <div className="font-extrabold text-brand-navy uppercase text-[10px] tracking-wider">
                      Moyens de trouver des clients
                    </div>
                    <p className="text-brand-navy/75 mt-0.5">{idea.customerAcquisition}</p>
                  </div>
                  <div>
                    <div className="font-extrabold text-brand-navy uppercase text-[10px] tracking-wider">
                      Stratégie de commercialisation
                    </div>
                    <p className="text-brand-navy/75 mt-0.5">{idea.marketingStrategy}</p>
                  </div>
                  <div>
                    <div className="font-extrabold text-brand-navy uppercase text-[10px] tracking-wider">
                      Possibilités de développement
                    </div>
                    <p className="text-brand-navy/75 mt-0.5">{idea.growthPotential}</p>
                  </div>
                </div>

                <div className="mt-auto pt-4 border-t border-brand-grey flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1 rounded-xl text-xs font-extrabold"
                    onClick={() => handleCopy(idea, idx)}
                  >
                    {copiedIdx === idx ? <Check size={14} className="mr-1" /> : <Copy size={14} className="mr-1" />}
                    {copiedIdx === idx ? 'Copié' : 'Copier'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={savingIdx === idx || savedIdx.includes(idx)}
                    className="flex-1 rounded-xl text-xs font-extrabold"
                    onClick={() => handleSave(idea, idx)}
                  >
                    {savedIdx.includes(idx) ? (
                      <>
                        <Check size={14} className="mr-1" />
                        Sauvegardée
                      </>
                    ) : (
                      <>
                        <Bookmark size={14} className="mr-1" />
                        {savingIdx === idx ? 'Ajout...' : 'Sauvegarder'}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
