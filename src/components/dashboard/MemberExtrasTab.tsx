import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ClipboardCheck,
  Copy,
  ExternalLink,
  Lightbulb,
  Trash2,
} from 'lucide-react';
import {
  platformModulesService,
  type EventRegistrationRecord,
  type QuizAttempt,
  type SavedBusinessIdea,
} from '../../lib/platformModulesService';
import { Button } from '../ui/Button';

interface MemberExtrasTabProps {
  mode: 'tests' | 'idees' | 'evenements';
  userId: string;
  userEmail?: string;
  onBack?: () => void;
}

export const MemberExtrasTab: React.FC<MemberExtrasTabProps> = ({
  mode,
  userId,
  userEmail,
  onBack,
}) => {
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [ideas, setIdeas] = useState<SavedBusinessIdea[]>([]);
  const [regs, setRegs] = useState<EventRegistrationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const run = async () => {
      if (mode === 'tests') {
        const list = await platformModulesService.getQuizAttempts(userId);
        if (active) setAttempts(list);
      } else if (mode === 'idees') {
        const list = await platformModulesService.getSavedBusinessIdeas(userId);
        if (active) setIdeas(list);
      } else {
        const list = await platformModulesService.getMyEventRegistrations(userId, userEmail);
        if (active) setRegs(list);
      }
    };
    run()
      .catch((err: any) => {
        if (active) setError(err?.message || 'Erreur lors du chargement.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, userId, userEmail]);

  const handleDeleteIdea = async (id: string) => {
    setError('');
    try {
      await platformModulesService.deleteSavedBusinessIdea(userId, id);
      setIdeas((prev) => prev.filter((item) => item.id !== id));
    } catch (err: any) {
      setError(err?.message || 'Suppression impossible.');
    }
  };

  const handleCopyIdea = async (item: SavedBusinessIdea) => {
    const text = [
      `IDÉE BUSINESS : ${item.idea.name}`,
      `Concept : ${item.idea.concept}`,
      `Clients ciblés : ${item.idea.targetCustomers}`,
      `Produits / Services : ${item.idea.productsServices}`,
      `Budget estimatif : ${item.idea.estimatedStartupBudget}`,
      `Acquisition clients : ${item.idea.customerAcquisition}`,
      `Stratégie marketing : ${item.idea.marketingStrategy}`,
      `Développement : ${item.idea.growthPotential}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((p) => (p === item.id ? null : p)), 2000);
    } catch {
      setError('Copie automatique indisponible.');
    }
  };

  const title =
    mode === 'tests'
      ? 'Historique de mes Tests'
      : mode === 'idees'
      ? 'Mes Idées Business Sauvegardées'
      : 'Mes Inscriptions aux Événements';

  const cta =
    mode === 'tests'
      ? { to: '/tests', label: 'Passer un test' }
      : mode === 'idees'
      ? { to: '/idees-business', label: 'Générer de nouvelles idées' }
      : { to: '/evenements', label: 'Voir les événements' };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-navy/70 hover:text-brand-green mb-1 cursor-pointer"
            >
              <ArrowLeft size={14} /> Retour au tableau de bord
            </button>
          )}
          <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight">
            {title}
          </h2>
        </div>
        <Link to={cta.to}>
          <Button variant="secondary" size="sm" className="rounded-xl text-xs font-extrabold">
            {cta.label}
          </Button>
        </Link>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-3xl border border-brand-grey p-10 text-center text-sm text-brand-navy/60 font-semibold">
          Chargement...
        </div>
      ) : mode === 'tests' ? (
        attempts.length === 0 ? (
          <div className="bg-white rounded-3xl border border-brand-grey p-10 text-center space-y-2">
            <ClipboardCheck size={32} className="mx-auto text-brand-navy/30" />
            <p className="text-sm font-bold text-brand-navy">Aucun test passé pour le moment</p>
          </div>
        ) : (
          <div className="space-y-3">
            {attempts.map((a) => (
              <div
                key={a.id}
                className="bg-white rounded-2xl border border-brand-grey p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-black text-brand-navy">{a.quizTitle}</div>
                  <div className="text-xs text-brand-navy/60">
                    {a.category} · {a.difficulty} · {new Date(a.createdAt).toLocaleString('fr-FR')}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-black text-brand-green tabular-nums">
                    {a.score}/{a.total} ({a.percent} %)
                  </div>
                  <div className="text-[11px] text-brand-navy/55">{a.durationSeconds} s</div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : mode === 'idees' ? (
        ideas.length === 0 ? (
          <div className="bg-white rounded-3xl border border-brand-grey p-10 text-center space-y-2">
            <Lightbulb size={32} className="mx-auto text-brand-navy/30" />
            <p className="text-sm font-bold text-brand-navy">Aucune idée sauvegardée</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {ideas.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-3xl border border-brand-grey p-5 space-y-3 flex flex-col"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-brand-green uppercase">
                      {item.inputs.domain} · {item.inputs.country}
                    </div>
                    <h3 className="text-base font-black text-brand-navy mt-0.5">
                      {item.idea.name}
                    </h3>
                  </div>
                  <span className="text-[11px] text-brand-navy/50">
                    {new Date(item.createdAt).toLocaleDateString('fr-FR')}
                  </span>
                </div>
                <p className="text-xs text-brand-navy/80 leading-relaxed">{item.idea.concept}</p>
                <div className="text-xs text-brand-navy/75 space-y-1">
                  <div><strong>Budget estimatif :</strong> {item.idea.estimatedStartupBudget}</div>
                  <div><strong>Cible :</strong> {item.idea.targetCustomers}</div>
                  <div><strong>Stratégie :</strong> {item.idea.marketingStrategy}</div>
                </div>
                <div className="mt-auto pt-3 border-t border-brand-grey flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyIdea(item)}
                    className="h-9 px-3 rounded-xl bg-brand-grey hover:bg-brand-green hover:text-white text-brand-navy text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === item.id ? <Check size={13} /> : <Copy size={13} />}
                    {copiedId === item.id ? 'Copié' : 'Copier'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteIdea(item.id)}
                    className="h-9 px-3 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ml-auto"
                  >
                    <Trash2 size={13} /> Supprimer
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : regs.length === 0 ? (
        <div className="bg-white rounded-3xl border border-brand-grey p-10 text-center space-y-2">
          <CalendarDays size={32} className="mx-auto text-brand-navy/30" />
          <p className="text-sm font-bold text-brand-navy">Aucune inscription enregistrée</p>
        </div>
      ) : (
        <div className="space-y-3">
          {regs.map((r) => (
            <div
              key={r.id}
              className="bg-white rounded-2xl border border-brand-grey p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <div className="text-sm font-black text-brand-navy">{r.eventTitle}</div>
                <div className="text-xs text-brand-navy/60">
                  {r.startsAt ? new Date(r.startsAt).toLocaleString('fr-FR') : ''}
                  {r.speaker ? ` · ${r.speaker}` : ''}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                    r.status === 'confirmed'
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {r.status === 'confirmed' ? 'Confirmée' : 'Paiement en attente'}
                </span>
                {r.joinUrl && (
                  <a
                    href={r.joinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-3 rounded-lg bg-brand-navy text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    Rejoindre <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
