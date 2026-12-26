import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  Clock,
  Coins,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  platformModulesService,
  type ConversionResult,
  type CurrencyOption,
} from '../lib/platformModulesService';
import { Button } from '../components/ui/Button';
import { NavyPhotoBackdrop } from '../components/ui/NavyPhotoBackdrop';

const FALLBACK_LABELS: CurrencyOption[] = [
  { code: 'XOF', label: 'Franc CFA BCEAO', symbol: 'FCFA' },
  { code: 'EUR', label: 'Euro', symbol: '€' },
  { code: 'USD', label: 'Dollar américain', symbol: '$' },
  { code: 'GBP', label: 'Livre sterling', symbol: '£' },
  { code: 'CHF', label: 'Franc suisse', symbol: 'CHF' },
];

export const CurrencyConverter = () => {
  const navigate = useNavigate();
  const [currencies, setCurrencies] = useState<CurrencyOption[]>(FALLBACK_LABELS);
  const [from, setFrom] = useState('EUR');
  const [to, setTo] = useState('XOF');
  const [amount, setAmount] = useState('100');
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleBack = () => {
    const idx =
      typeof window !== 'undefined' && window.history.state && typeof window.history.state.idx === 'number'
        ? window.history.state.idx
        : 0;
    if (idx > 0) navigate(-1);
    else navigate('/');
  };

  useEffect(() => {
    platformModulesService
      .getCurrencies()
      .then((list) => {
        if (list.length > 0) setCurrencies(list);
      })
      .catch(() => {
        // list will still display primary currencies; real conversion stays server-verified
      });
  }, []);

  const runConversion = async (srcFrom = from, srcTo = to, srcAmount = amount) => {
    const numeric = Number(srcAmount);
    if (!Number.isFinite(numeric) || numeric < 0) {
      setError('Veuillez saisir un montant numérique valide.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await platformModulesService.convertCurrency(srcFrom, srcTo, numeric);
      setResult(data);
    } catch (err: any) {
      setResult(null);
      setError(
        err?.message ||
          'Le service de taux de change est temporairement indisponible. Aucun taux inventé n’est affiché.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runConversion('EUR', 'XOF', '100');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSwap = () => {
    const nextFrom = to;
    const nextTo = from;
    setFrom(nextFrom);
    setTo(nextTo);
    void runConversion(nextFrom, nextTo, amount);
  };

  const formattedUpdatedAt = result?.updatedAtUtc
    ? (() => {
        const d = new Date(result.updatedAtUtc);
        return Number.isFinite(d.getTime())
          ? d.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })
          : result.updatedAtUtc;
      })()
    : '';

  return (
    <div className="min-h-screen bg-brand-grey pb-20">
      <section className="relative overflow-hidden bg-brand-navy text-white pt-10 pb-12 px-4 sm:px-6 border-b border-white/10">
        <NavyPhotoBackdrop imageKey="service_web_consulting" />
        <div className="relative z-10 mx-auto max-w-4xl">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold mb-5 transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            Retour
          </button>
          <div className="inline-flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-[0.2em] mb-3">
            <Coins size={14} />
            Taux réels en direct
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight leading-tight">
            Convertisseur de Devises
          </h1>
          <p className="text-sm sm:text-base text-white/75 mt-3 max-w-2xl leading-relaxed">
            Convertissez instantanément vos montants entre FCFA, Euro, Dollar, Livre sterling, Franc suisse et d&apos;autres devises grâce à une source officielle de taux de change.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 sm:px-6 -mt-6 space-y-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runConversion();
          }}
          className="bg-white rounded-3xl border border-brand-grey p-6 sm:p-8 shadow-sm space-y-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-end">
            <label className="block space-y-1.5 md:col-span-3">
              <span className="text-xs font-bold text-brand-navy">Montant</span>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full h-12 px-4 rounded-xl border border-brand-grey text-base font-black text-brand-navy tabular-nums focus:outline-none focus:border-brand-green"
              />
            </label>
            <label className="block space-y-1.5 md:col-span-3">
              <span className="text-xs font-bold text-brand-navy">De</span>
              <select
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="w-full h-12 px-3 rounded-xl border border-brand-grey text-xs font-bold text-brand-navy focus:outline-none focus:border-brand-green bg-white"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="md:col-span-2 flex justify-center">
              <button
                type="button"
                onClick={handleSwap}
                aria-label="Inverser les devises"
                className="h-12 w-full md:w-12 rounded-xl bg-brand-grey hover:bg-brand-navy hover:text-white text-brand-navy flex items-center justify-center transition-colors cursor-pointer"
              >
                <ArrowLeftRight size={18} />
              </button>
            </div>
            <label className="block space-y-1.5 md:col-span-3">
              <span className="text-xs font-bold text-brand-navy">Vers</span>
              <select
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="w-full h-12 px-3 rounded-xl border border-brand-grey text-xs font-bold text-brand-navy focus:outline-none focus:border-brand-green bg-white"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap justify-between items-center gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'EUR → FCFA', f: 'EUR', t: 'XOF' },
                { label: 'USD → FCFA', f: 'USD', t: 'XOF' },
                { label: 'GBP → FCFA', f: 'GBP', t: 'XOF' },
                { label: 'CHF → FCFA', f: 'CHF', t: 'XOF' },
              ].map((quick) => (
                <button
                  key={quick.label}
                  type="button"
                  onClick={() => {
                    setFrom(quick.f);
                    setTo(quick.t);
                    void runConversion(quick.f, quick.t, amount);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-brand-grey hover:bg-brand-green/15 text-[11px] font-bold text-brand-navy cursor-pointer"
                >
                  {quick.label}
                </button>
              ))}
            </div>
            <Button
              type="submit"
              variant="secondary"
              size="md"
              disabled={loading}
              className="rounded-xl text-xs font-extrabold px-6"
            >
              {loading ? (
                <>
                  <Loader2 size={14} className="mr-1.5 animate-spin" />
                  Conversion...
                </>
              ) : (
                <>
                  <RefreshCw size={14} className="mr-1.5" />
                  Convertir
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

        {result && (
          <div className="relative overflow-hidden bg-brand-navy text-white rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
            <NavyPhotoBackdrop imageKey="service_web_consulting" opacityClassName="opacity-25" />
            <div className="relative z-10 text-xs font-bold uppercase tracking-wider text-emerald-400">
              Résultat en direct
            </div>
            <div className="relative z-10 flex flex-wrap items-baseline gap-3">
              <span className="text-lg sm:text-xl font-bold text-white/75 tabular-nums">
                {result.amount.toLocaleString('fr-FR', { maximumFractionDigits: 4 })} {result.from} =
              </span>
              <span className="text-3xl sm:text-4xl font-black text-emerald-400 tabular-nums">
                {result.convertedAmount.toLocaleString('fr-FR', {
                  minimumFractionDigits: result.to === 'XOF' || result.to === 'XAF' ? 0 : 2,
                  maximumFractionDigits: result.to === 'XOF' || result.to === 'XAF' ? 0 : 2,
                })}{' '}
                {result.to}
              </span>
            </div>
            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
              <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10">
                <div className="text-white/60">Taux utilisé</div>
                <div className="font-extrabold text-white mt-0.5 tabular-nums">
                  1 {result.from} = {result.rate.toLocaleString('fr-FR', { maximumFractionDigits: 6 })} {result.to}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-white/10 border border-white/10">
                <div className="text-white/60 inline-flex items-center gap-1">
                  <Clock size={12} /> Mise à jour du taux
                </div>
                <div className="font-extrabold text-white mt-0.5">{formattedUpdatedAt}</div>
              </div>
            </div>
            <div className="relative z-10 text-[11px] text-white/55">Source réelle : {result.source}</div>
          </div>
        )}
      </div>
    </div>
  );
};
