import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Flame,
  Trophy,
  CheckCircle2,
  Circle,
  Gift,
  Copy,
  Check,
  BellRing,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { retentionService, type RetentionSummary } from '../../lib/retentionService';
import type { Order } from '../../types/sandrino';
import { Button } from '../ui/Button';

interface MemberRetentionPanelProps {
  userId: string;
  daysUntilExpiry: number | null;
  orders: Order[];
}

export const MemberRetentionPanel: React.FC<MemberRetentionPanelProps> = ({
  userId,
  daysUntilExpiry,
  orders,
}) => {
  const [summary, setSummary] = useState<RetentionSummary | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [claimedCode, setClaimedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const data = await retentionService.getSummary(userId);
      if (active && data) {
        setSummary(data);
        if (data.weeklyChallenge.claimedCode) {
          setClaimedCode(data.weeklyChallenge.claimedCode);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const handleClaim = async () => {
    setClaiming(true);
    setClaimError('');
    try {
      const res = await retentionService.claimWeeklyReward(userId);
      setClaimedCode(res.code);
      const refreshed = await retentionService.getSummary(userId);
      if (refreshed) setSummary(refreshed);
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Impossible de réclamer le code.');
    } finally {
      setClaiming(false);
    }
  };

  const handleCopyCode = async () => {
    if (!claimedCode) return;
    try {
      await navigator.clipboard.writeText(claimedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const unpaidOrders = orders.filter((o) => o.paymentStatus === 'pending_payment');
  const expiringVerySoon = daysUntilExpiry !== null && daysUntilExpiry >= 0 && daysUntilExpiry <= 3;

  return (
    <div className="space-y-5">
      {/* Rappels utiles */}
      {(expiringVerySoon || unpaidOrders.length > 0) && (
        <div className="rounded-3xl border border-amber-200 bg-amber-50 p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-900">
            <BellRing size={15} className="text-amber-600" />
            Rappels utiles
          </div>
          {expiringVerySoon && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 bg-white/80 rounded-2xl px-4 py-3 border border-amber-200/80">
              <span>
                Votre accès SANDRINO DOCS arrive à échéance dans{' '}
                <strong>
                  {daysUntilExpiry === 0
                    ? "moins d'une journée"
                    : `${daysUntilExpiry} jour${daysUntilExpiry! > 1 ? 's' : ''}`}
                </strong>
                .
              </span>
              <Link to="/subscriptions" className="font-extrabold text-brand-green hover:underline inline-flex items-center gap-1 shrink-0">
                Renouveler <ArrowRight size={13} />
              </Link>
            </div>
          )}
          {unpaidOrders.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 bg-white/80 rounded-2xl px-4 py-3 border border-amber-200/80">
              <span>
                Vous avez <strong>{unpaidOrders.length} commande(s)</strong> en attente de paiement.
              </span>
              <Link to="/dashboard?tab=orders" className="font-extrabold text-brand-green hover:underline inline-flex items-center gap-1 shrink-0">
                Finaliser <ArrowRight size={13} />
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Série, Défi hebdo & Badges */}
      {summary && (
        <div className="bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-brand-grey">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                <Flame size={24} />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-brand-green">
                  Série d&apos;activité &amp; Défi hebdomadaire
                </div>
                <div className="text-xl font-black text-brand-navy tabular-nums">
                  {summary.streak.currentStreak} jour{summary.streak.currentStreak > 1 ? 's' : ''} de suite
                  <span className="text-xs font-semibold text-brand-navy/55 ml-2">
                    (record : {summary.streak.longestStreak} j)
                  </span>
                </div>
              </div>
            </div>

            {claimedCode ? (
              <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                <Gift size={16} className="text-brand-green shrink-0" />
                <div className="text-xs">
                  <span className="block text-emerald-900 font-semibold">Code -10 % débloqué :</span>
                  <strong className="font-black text-brand-navy tracking-wider">{claimedCode}</strong>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="ml-1 p-1.5 rounded-lg bg-white border border-emerald-200 text-brand-green hover:bg-emerald-100 cursor-pointer"
                  aria-label="Copier le code promo"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!summary.weeklyChallenge.completed || claiming}
                onClick={handleClaim}
                className="rounded-xl text-xs font-extrabold disabled:opacity-50"
              >
                {claiming ? <Loader2 size={14} className="animate-spin mr-1.5" /> : <Gift size={14} className="mr-1.5" />}
                {summary.weeklyChallenge.completed
                  ? 'Réclamer mon code -10 %'
                  : `Défi : ${summary.weeklyChallenge.progress}/${summary.weeklyChallenge.goal}`}
              </Button>
            )}
          </div>

          {claimError && <p className="text-xs font-semibold text-red-600">{claimError}</p>}

          {/* Tâches de la semaine */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {summary.weeklyChallenge.tasks.map((task) => (
              <Link
                key={task.id}
                to={task.href}
                className={`p-4 rounded-2xl border flex items-center gap-3 transition-colors ${
                  task.done
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-brand-grey/40 border-brand-grey hover:border-brand-green text-brand-navy'
                }`}
              >
                {task.done ? (
                  <CheckCircle2 size={18} className="text-brand-green shrink-0" />
                ) : (
                  <Circle size={18} className="text-brand-navy/30 shrink-0" />
                )}
                <span className="text-xs font-bold leading-snug">{task.label}</span>
              </Link>
            ))}
          </div>

          {/* Badges */}
          <div className="pt-2 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-brand-navy/55 flex items-center gap-1.5">
              <Trophy size={13} className="text-amber-500" />
              Badges débloqués ({summary.badges.filter((b) => b.unlocked).length}/{summary.badges.length})
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {summary.badges.map((badge) => (
                <div
                  key={badge.id}
                  title={badge.description}
                  className={`p-3 rounded-2xl border text-center ${
                    badge.unlocked
                      ? 'bg-amber-50 border-amber-200 text-brand-navy'
                      : 'bg-brand-grey/30 border-brand-grey text-brand-navy/40'
                  }`}
                >
                  <Trophy
                    size={16}
                    className={`mx-auto mb-1 ${badge.unlocked ? 'text-amber-500' : 'text-brand-navy/25'}`}
                  />
                  <div className="text-[11px] font-extrabold leading-tight">{badge.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
