import React, { useMemo, useState } from 'react';
import { BarChart3, Calendar, RefreshCw, TrendingUp } from 'lucide-react';
import {
  AffiliateStatsGranularity,
  AffiliateStatsPeriodPreset,
  AffiliateTimeSeriesPoint,
} from '../../types/sandrino';

interface AffiliateChartsPanelProps {
  title?: string;
  subtitle?: string;
  period: AffiliateStatsPeriodPreset;
  granularity: AffiliateStatsGranularity;
  customStartDate: string;
  customEndDate: string;
  onChangePeriod: (p: AffiliateStatsPeriodPreset) => void;
  onChangeGranularity: (g: AffiliateStatsGranularity) => void;
  onChangeCustomStartDate: (d: string) => void;
  onChangeCustomEndDate: (d: string) => void;
  onApplyCustomRange: () => void;
  onRefresh?: () => void;
  loading?: boolean;
  hasAnyActivityInRange: boolean;
  timeSeries: AffiliateTimeSeriesPoint[];
}

const PERIOD_OPTIONS: Array<{ id: AffiliateStatsPeriodPreset; label: string }> = [
  { id: 'today', label: "Aujourd'hui" },
  { id: '7d', label: '7 derniers jours' },
  { id: '30d', label: '30 derniers jours' },
  { id: 'this_month', label: 'Ce mois' },
  { id: 'last_month', label: 'Mois précédent' },
  { id: 'custom', label: 'Personnalisée' },
  { id: 'all', label: 'Tout' },
];

const GRANULARITY_OPTIONS: Array<{ id: AffiliateStatsGranularity; label: string }> = [
  { id: 'day', label: 'Jour' },
  { id: 'week', label: 'Semaine' },
  { id: 'month', label: 'Mois' },
];

export const AffiliateChartsPanel: React.FC<AffiliateChartsPanelProps> = ({
  title = 'Évolution des performances',
  subtitle = 'Courbes calculées en temps réel à partir des données enregistrées en base',
  period,
  granularity,
  customStartDate,
  customEndDate,
  onChangePeriod,
  onChangeGranularity,
  onChangeCustomStartDate,
  onChangeCustomEndDate,
  onApplyCustomRange,
  onRefresh,
  loading = false,
  hasAnyActivityInRange,
  timeSeries,
}) => {
  const [hoveredTrafficIdx, setHoveredTrafficIdx] = useState<number | null>(null);
  const [hoveredRevenueIdx, setHoveredRevenueIdx] = useState<number | null>(null);

  const visibleSeries = useMemo(() => {
    if (timeSeries.length <= 36) return timeSeries;
    return timeSeries.slice(-36);
  }, [timeSeries]);

  const maxTrafficValue = useMemo(() => {
    let maxVal = 1;
    for (const p of visibleSeries) {
      maxVal = Math.max(maxVal, p.clicks, p.attributedOrders, p.confirmedSales);
    }
    return maxVal;
  }, [visibleSeries]);

  const maxFinanceValue = useMemo(() => {
    let maxVal = 1;
    for (const p of visibleSeries) {
      maxVal = Math.max(maxVal, p.commissionsGeneratedFcfa, p.confirmedSalesVolumeFcfa);
    }
    return maxVal;
  }, [visibleSeries]);

  const svgWidth = 560;
  const svgHeight = 200;
  const padLeft = 42;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 30;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const getX = (idx: number, total: number) => {
    if (total <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (total - 1)) * plotW;
  };

  const getY = (val: number, maxVal: number) => {
    const ratio = Math.min(1, Math.max(0, val / Math.max(1, maxVal)));
    return padTop + plotH - ratio * plotH;
  };

  const buildPolyline = (getter: (p: AffiliateTimeSeriesPoint) => number, maxVal: number) =>
    visibleSeries
      .map((p, idx) => `${getX(idx, visibleSeries.length).toFixed(1)},${getY(getter(p), maxVal).toFixed(1)}`)
      .join(' ');

  const labelStep = Math.max(1, Math.ceil(visibleSeries.length / 6));

  return (
    <div className="p-4 sm:p-6 rounded-2xl bg-white border border-slate-200 space-y-5">
      {/* EN-TÊTE + CONTRÔLES DE PÉRIODE ET GRANULARITÉ */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h4 className="text-sm sm:text-base font-black text-brand-navy flex items-center gap-2">
            <TrendingUp size={17} className="text-brand-green shrink-0" />
            {title}
          </h4>
          <p className="text-[11px] sm:text-xs text-brand-navy/60 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
            {GRANULARITY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeGranularity(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  granularity === opt.id
                    ? 'bg-brand-navy text-white shadow-xs'
                    : 'text-brand-navy/70 hover:text-brand-navy'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-brand-navy hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              Actualiser
            </button>
          )}
        </div>
      </div>

      {/* BARRE DES FILTRES TEMPORELS */}
      <div className="flex flex-wrap items-center gap-1.5">
        {PERIOD_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChangePeriod(opt.id)}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
              period === opt.id
                ? 'bg-brand-green/15 text-brand-navy border-brand-green'
                : 'bg-slate-50 text-brand-navy/70 border-slate-200 hover:bg-slate-100'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {period === 'custom' && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-brand-navy/60 mb-1">
              Du
            </label>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => onChangeCustomStartDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-brand-navy font-semibold"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-brand-navy/60 mb-1">
              Au
            </label>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => onChangeCustomEndDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-brand-navy font-semibold"
            />
          </div>
          <button
            type="button"
            onClick={onApplyCustomRange}
            disabled={!customStartDate || !customEndDate || loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand-navy text-white text-xs font-bold hover:bg-brand-navy/90 disabled:opacity-50"
          >
            <Calendar size={13} />
            Appliquer
          </button>
        </div>
      )}

      {/* ÉTAT VIDE HONNÊTE SI AUCUNE DONNÉE RÉELLE SUR LA PÉRIODE */}
      {!hasAnyActivityInRange || visibleSeries.length === 0 ? (
        <div className="p-8 rounded-2xl bg-slate-50/90 border border-dashed border-slate-200 text-center space-y-2">
          <BarChart3 size={28} className="mx-auto text-brand-navy/35" />
          <p className="text-sm font-bold text-brand-navy">
            Aucune donnée enregistrée sur la période sélectionnée
          </p>
          <p className="text-xs text-brand-navy/60 max-w-md mx-auto">
            Aucun clic, aucune commande attribuée et aucune commission n&apos;ont été enregistrés pour cet intervalle. Les graphiques s&apos;afficheront automatiquement dès les premières activités réelles.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {/* GRAPHIQUE 1 : CLICS, COMMANDES ATTRIBUÉES & VENTES CONFIRMÉES */}
          <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h5 className="text-xs font-black text-brand-navy uppercase tracking-wider">
                Clics, commandes &amp; ventes confirmées
              </h5>
              <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold">
                <span className="inline-flex items-center gap-1 text-brand-navy">
                  <span className="h-2 w-2 rounded-full bg-[#0B1730]" /> Clics
                </span>
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <span className="h-2 w-2 rounded-full bg-[#D97706]" /> Attribuées
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-[#16A36A]" /> Confirmées
                </span>
              </div>
            </div>

            <div className="relative">
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full h-auto overflow-visible"
                role="img"
                aria-label="Graphique d'évolution des clics et ventes"
              >
                {[0, 0.5, 1].map((step) => {
                  const yPos = padTop + plotH * (1 - step);
                  const tickVal = Math.round(maxTrafficValue * step);
                  return (
                    <g key={step}>
                      <line
                        x1={padLeft}
                        y1={yPos}
                        x2={svgWidth - padRight}
                        y2={yPos}
                        stroke="#E2E8F0"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={padLeft - 6}
                        y={yPos + 3}
                        textAnchor="end"
                        className="fill-slate-400 text-[9px] font-semibold"
                      >
                        {tickVal}
                      </text>
                    </g>
                  );
                })}

                {visibleSeries.length > 1 && (
                  <>
                    <polyline
                      fill="none"
                      stroke="#0B1730"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={buildPolyline((p) => p.clicks, maxTrafficValue)}
                    />
                    <polyline
                      fill="none"
                      stroke="#D97706"
                      strokeWidth="2"
                      strokeDasharray="4 3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={buildPolyline((p) => p.attributedOrders, maxTrafficValue)}
                    />
                    <polyline
                      fill="none"
                      stroke="#16A36A"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={buildPolyline((p) => p.confirmedSales, maxTrafficValue)}
                    />
                  </>
                )}

                {visibleSeries.map((pt, idx) => {
                  const cx = getX(idx, visibleSeries.length);
                  const yClicks = getY(pt.clicks, maxTrafficValue);
                  const yOrders = getY(pt.attributedOrders, maxTrafficValue);
                  const yPaid = getY(pt.confirmedSales, maxTrafficValue);
                  const isHovered = hoveredTrafficIdx === idx;
                  const showLabel = idx % labelStep === 0 || idx === visibleSeries.length - 1;
                  return (
                    <g
                      key={pt.bucketKey}
                      onMouseEnter={() => setHoveredTrafficIdx(idx)}
                      onMouseLeave={() => setHoveredTrafficIdx(null)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={cx - Math.max(8, plotW / Math.max(1, visibleSeries.length) / 2)}
                        y={padTop}
                        width={Math.max(16, plotW / Math.max(1, visibleSeries.length))}
                        height={plotH + padBottom}
                        fill="transparent"
                      />
                      {isHovered && (
                        <line
                          x1={cx}
                          y1={padTop}
                          x2={cx}
                          y2={padTop + plotH}
                          stroke="#CBD5E1"
                          strokeWidth="1"
                        />
                      )}
                      <circle cx={cx} cy={yClicks} r={isHovered ? 4.5 : 3} fill="#0B1730" />
                      <circle cx={cx} cy={yOrders} r={isHovered ? 4 : 2.5} fill="#D97706" />
                      <circle cx={cx} cy={yPaid} r={isHovered ? 4.5 : 3} fill="#16A36A" />
                      {showLabel && (
                        <text
                          x={cx}
                          y={svgHeight - 8}
                          textAnchor="middle"
                          className="fill-slate-500 text-[9px] font-semibold"
                        >
                          {pt.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>

              {hoveredTrafficIdx !== null && visibleSeries[hoveredTrafficIdx] && (
                <div className="mt-2 p-2.5 rounded-xl bg-white border border-slate-200 text-[11px] flex flex-wrap items-center justify-between gap-2 shadow-xs">
                  <strong className="text-brand-navy">
                    {visibleSeries[hoveredTrafficIdx].label}
                  </strong>
                  <div className="flex flex-wrap items-center gap-3 tabular-nums">
                    <span className="text-brand-navy">
                      Clics : <strong>{visibleSeries[hoveredTrafficIdx].clicks}</strong> (
                      {visibleSeries[hoveredTrafficIdx].validClicks} valides)
                    </span>
                    <span className="text-amber-700">
                      Commandes : <strong>{visibleSeries[hoveredTrafficIdx].attributedOrders}</strong>
                    </span>
                    <span className="text-emerald-700">
                      Confirmées : <strong>{visibleSeries[hoveredTrafficIdx].confirmedSales}</strong>
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* GRAPHIQUE 2 : COMMISSIONS GÉNÉRÉES & VOLUME VENTES CONFIRMÉES (FCFA) */}
          <div className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h5 className="text-xs font-black text-brand-navy uppercase tracking-wider">
                Ventes confirmées &amp; commissions (FCFA)
              </h5>
              <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold">
                <span className="inline-flex items-center gap-1 text-brand-navy">
                  <span className="h-2 w-2 rounded-xs bg-[#0B1730]" /> CA confirmé
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <span className="h-2 w-2 rounded-xs bg-[#16A36A]" /> Commissions
                </span>
              </div>
            </div>

            <div className="relative">
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full h-auto overflow-visible"
                role="img"
                aria-label="Graphique d'évolution des revenus et commissions en FCFA"
              >
                {[0, 0.5, 1].map((step) => {
                  const yPos = padTop + plotH * (1 - step);
                  const tickVal = Math.round(maxFinanceValue * step);
                  const formatted =
                    tickVal >= 1000 ? `${Math.round(tickVal / 1000)}k` : String(tickVal);
                  return (
                    <g key={step}>
                      <line
                        x1={padLeft}
                        y1={yPos}
                        x2={svgWidth - padRight}
                        y2={yPos}
                        stroke="#E2E8F0"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={padLeft - 6}
                        y={yPos + 3}
                        textAnchor="end"
                        className="fill-slate-400 text-[9px] font-semibold"
                      >
                        {formatted}
                      </text>
                    </g>
                  );
                })}

                {visibleSeries.map((pt, idx) => {
                  const slotW = plotW / Math.max(1, visibleSeries.length);
                  const barW = Math.max(3, Math.min(14, slotW * 0.34));
                  const centerX =
                    visibleSeries.length === 1
                      ? padLeft + plotW / 2
                      : padLeft + slotW * idx + slotW / 2;

                  const volY = getY(pt.confirmedSalesVolumeFcfa, maxFinanceValue);
                  const volH = Math.max(0, padTop + plotH - volY);
                  const commY = getY(pt.commissionsGeneratedFcfa, maxFinanceValue);
                  const commH = Math.max(0, padTop + plotH - commY);
                  const isHovered = hoveredRevenueIdx === idx;
                  const showLabel = idx % labelStep === 0 || idx === visibleSeries.length - 1;

                  return (
                    <g
                      key={pt.bucketKey}
                      onMouseEnter={() => setHoveredRevenueIdx(idx)}
                      onMouseLeave={() => setHoveredRevenueIdx(null)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={centerX - slotW / 2}
                        y={padTop}
                        width={slotW}
                        height={plotH + padBottom}
                        fill={isHovered ? '#F1F5F9' : 'transparent'}
                      />
                      <rect
                        x={centerX - barW - 1}
                        y={volY}
                        width={barW}
                        height={volH}
                        rx="2"
                        fill="#0B1730"
                        opacity={pt.confirmedSalesVolumeFcfa > 0 ? 0.9 : 0.15}
                      />
                      <rect
                        x={centerX + 1}
                        y={commY}
                        width={barW}
                        height={commH}
                        rx="2"
                        fill="#16A36A"
                        opacity={pt.commissionsGeneratedFcfa > 0 ? 0.95 : 0.15}
                      />
                      {showLabel && (
                        <text
                          x={centerX}
                          y={svgHeight - 8}
                          textAnchor="middle"
                          className="fill-slate-500 text-[9px] font-semibold"
                        >
                          {pt.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>

              {hoveredRevenueIdx !== null && visibleSeries[hoveredRevenueIdx] && (
                <div className="mt-2 p-2.5 rounded-xl bg-white border border-slate-200 text-[11px] flex flex-wrap items-center justify-between gap-2 shadow-xs">
                  <strong className="text-brand-navy">
                    {visibleSeries[hoveredRevenueIdx].label}
                  </strong>
                  <div className="flex flex-wrap items-center gap-3 tabular-nums">
                    <span className="text-brand-navy">
                      CA confirmé :{' '}
                      <strong>
                        {visibleSeries[hoveredRevenueIdx].confirmedSalesVolumeFcfa.toLocaleString(
                          'fr-FR'
                        )}{' '}
                        FCFA
                      </strong>
                    </span>
                    <span className="text-emerald-700">
                      Commissions :{' '}
                      <strong>
                        {visibleSeries[hoveredRevenueIdx].commissionsGeneratedFcfa.toLocaleString(
                          'fr-FR'
                        )}{' '}
                        FCFA
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
