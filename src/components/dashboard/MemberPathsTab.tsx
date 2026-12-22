import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Circle,
  Award,
  ArrowLeft,
  ArrowRight,
  Compass,
  Loader2,
  Download,
  AlertCircle,
} from 'lucide-react';
import { retentionService, type GuidedPathItem } from '../../lib/retentionService';
import { Button } from '../ui/Button';

interface MemberPathsTabProps {
  userId: string;
  memberName: string;
  onBack?: () => void;
}

export const MemberPathsTab: React.FC<MemberPathsTabProps> = ({ userId, memberName, onBack }) => {
  const [paths, setPaths] = useState<GuidedPathItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyStep, setBusyStep] = useState<string | null>(null);
  const [activePathId, setActivePathId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const list = await retentionService.getPaths(userId);
        if (active) {
          setPaths(list);
          if (list.length > 0) setActivePathId(list[0].id);
        }
      } catch {
        if (active) setErrorMsg('Impossible de charger vos parcours pour le moment.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const handleToggleStep = async (pathId: string, stepId: string) => {
    setBusyStep(`${pathId}:${stepId}`);
    setErrorMsg('');
    try {
      const updated = await retentionService.togglePathStep(userId, pathId, stepId);
      setPaths(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible de mettre à jour cette étape.');
    } finally {
      setBusyStep(null);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-3xl border border-brand-grey p-12 text-center text-xs text-brand-navy/60">
        <Loader2 size={22} className="animate-spin mx-auto text-brand-green mb-2" />
        Chargement de vos parcours guidés...
      </div>
    );
  }

  const activePath = paths.find((p) => p.id === activePathId) || paths[0];

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-brand-grey hover:bg-brand-navy hover:text-white text-brand-navy text-xs font-bold mb-4 transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            Retour au tableau de bord
          </button>
        )}
        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            {errorMsg}
          </div>
        )}
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-brand-green mb-1">
          <Compass size={14} />
          Parcours guidés « Objectif 30 jours »
        </span>
        <h2 className="text-xl sm:text-2xl font-black text-brand-navy uppercase tracking-tight">
          Avancez étape par étape vers un résultat concret
        </h2>
        <p className="text-xs sm:text-sm text-brand-navy/65 mt-1">
          Choisissez votre objectif, cochez chaque étape réalisée et téléchargez votre attestation PDF officielle à 100 %.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
          {paths.map((path) => {
            const selected = activePath?.id === path.id;
            return (
              <button
                key={path.id}
                type="button"
                onClick={() => setActivePathId(path.id)}
                className={`text-left p-5 rounded-2xl border transition-all cursor-pointer space-y-3 ${
                  selected
                    ? 'bg-brand-navy text-white border-brand-navy shadow-md'
                    : 'bg-brand-grey/40 text-brand-navy border-brand-grey hover:border-brand-green'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-extrabold uppercase tracking-wider ${
                      selected ? 'text-emerald-400' : 'text-brand-green'
                    }`}
                  >
                    {path.category} · {path.durationLabel}
                  </span>
                  {path.completed && <Award size={16} className="text-amber-400 shrink-0" />}
                </div>
                <div className="font-black text-sm leading-snug">{path.title}</div>
                <div className="space-y-1.5">
                  <div className={`w-full h-2 rounded-full overflow-hidden ${selected ? 'bg-white/15' : 'bg-white'}`}>
                    <div
                      className="h-full bg-brand-green transition-all duration-300"
                      style={{ width: `${path.percent}%` }}
                    />
                  </div>
                  <div className={`text-[11px] font-bold tabular-nums ${selected ? 'text-white/80' : 'text-brand-navy/65'}`}>
                    {path.completedStepIds.length}/{path.steps.length} étapes · {path.percent} %
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {activePath && (
        <div className="bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-brand-grey">
            <div>
              <h3 className="text-lg sm:text-xl font-black text-brand-navy">{activePath.title}</h3>
              <p className="text-xs sm:text-sm text-brand-navy/65 mt-1">{activePath.subtitle}</p>
            </div>
            {activePath.completed ? (
              <a
                href={retentionService.getPathCertificateUrl(userId, activePath.id, memberName)}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold transition-colors shrink-0"
              >
                <Download size={15} />
                Télécharger mon attestation PDF
              </a>
            ) : (
              <div className="px-4 py-2 rounded-xl bg-brand-grey/60 text-xs font-bold text-brand-navy shrink-0 tabular-nums">
                Progression : {activePath.percent} %
              </div>
            )}
          </div>

          <div className="space-y-3">
            {activePath.steps.map((step) => {
              const done = activePath.completedStepIds.includes(step.id);
              const isBusy = busyStep === `${activePath.id}:${step.id}`;
              return (
                <div
                  key={step.id}
                  className={`p-4 sm:p-5 rounded-2xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    done
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : 'bg-brand-grey/35 border-brand-grey'
                  }`}
                >
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggleStep(activePath.id, step.id)}
                    className="flex items-start gap-3.5 text-left flex-1 cursor-pointer disabled:opacity-60"
                  >
                    {isBusy ? (
                      <Loader2 size={20} className="animate-spin text-brand-green shrink-0 mt-0.5" />
                    ) : done ? (
                      <CheckCircle2 size={20} className="text-brand-green shrink-0 mt-0.5" />
                    ) : (
                      <Circle size={20} className="text-brand-navy/30 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-brand-green">
                        {step.dayRange}
                      </div>
                      <div
                        className={`text-sm font-extrabold ${
                          done ? 'text-emerald-900 line-through decoration-brand-green/60' : 'text-brand-navy'
                        }`}
                      >
                        {step.title}
                      </div>
                      <p className="text-xs text-brand-navy/65 mt-0.5 leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  </button>
                  <Link to={step.ctaHref} className="shrink-0">
                    <Button variant={done ? 'outline' : 'secondary'} size="sm" className="rounded-xl text-xs font-bold w-full sm:w-auto">
                      {step.ctaLabel}
                      <ArrowRight size={13} className="ml-1" />
                    </Button>
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
