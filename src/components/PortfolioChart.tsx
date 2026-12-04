import React, { useMemo, useState } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import type { ChartRange } from '../types/portfolio';
import type { PortfolioChartPoint } from '../utils/portfolio';
import { formatDateTR, formatPercent, formatShortDateTR, formatTRY } from '../utils/format';

interface PortfolioChartProps {
  series: PortfolioChartPoint[];
  range: ChartRange;
  onRangeChange: (range: ChartRange) => void;
  chartMode: 'holdings' | 'ledger';
  onChartModeChange: (mode: 'holdings' | 'ledger') => void;
  loading: boolean;
  hasHoldings: boolean;
}

const RANGE_OPTIONS: Array<{ id: ChartRange; label: string }> = [
  { id: '1mo', label: '1 Ay (Aylık)' },
  { id: '3mo', label: '3 Ay' },
  { id: '1y', label: '1 Yıl (Yıllık)' },
];

export const PortfolioChart: React.FC<PortfolioChartProps> = ({
  series,
  range,
  onRangeChange,
  chartMode,
  onChartModeChange,
  loading,
  hasHoldings,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const stats = useMemo(() => {
    if (series.length === 0) return null;
    const values = series.map((p) => p.value);
    const costs = series.map((p) => p.cost);
    const minVal = Math.min(...values, ...costs.filter((c) => c > 0));
    const maxVal = Math.max(...values, ...costs);
    const first = series[0];
    const last = series[series.length - 1];
    const periodDiff = last.value - first.value;
    const periodDiffPct = first.value > 0 ? (periodDiff / first.value) * 100 : 0;

    return {
      minVal,
      maxVal,
      first,
      last,
      periodDiff,
      periodDiffPct,
      peak: Math.max(...values),
      trough: Math.min(...values),
    };
  }, [series]);

  // Monthly aggregated bars for 1Y view (or multi-month breakdown)
  const monthlyBars = useMemo(() => {
    if (series.length < 2) return [];
    const byMonth = new Map<string, { start: number; end: number; label: string }>();
    for (const pt of series) {
      const ym = pt.date.slice(0, 7);
      const existing = byMonth.get(ym);
      if (!existing) {
        const d = new Date(`${ym}-15T12:00:00`);
        const label = d.toLocaleDateString('tr-TR', { month: 'short', year: '2-digit' });
        byMonth.set(ym, { start: pt.value, end: pt.value, label });
      } else {
        existing.end = pt.value;
      }
    }
    const entries = Array.from(byMonth.entries());
    return entries.map(([ym, info], idx) => {
      const prevEnd = idx > 0 ? entries[idx - 1][1].end : info.start;
      const base = prevEnd > 0 ? prevEnd : info.start;
      const pct = base > 0 ? ((info.end - base) / base) * 100 : 0;
      return { ym, label: info.label, pct, endValue: info.end };
    });
  }, [series]);

  const width = 820;
  const height = 270;
  const padLeft = 72;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const { linePath, areaPath, costPath, coords, yTicks } = useMemo(() => {
    if (!stats || series.length === 0) {
      return { linePath: '', areaPath: '', costPath: '', coords: [], yTicks: [] };
    }

    const span = stats.maxVal - stats.minVal;
    const pad = span > 0 ? span * 0.14 : Math.max(stats.maxVal * 0.1, 100);
    const yMin = Math.max(0, stats.minVal - pad);
    const yMax = stats.maxVal + pad;
    const ySpan = yMax - yMin || 1;

    const getX = (i: number) =>
      series.length === 1
        ? padLeft + plotW / 2
        : padLeft + (i / (series.length - 1)) * plotW;
    const getY = (val: number) => padTop + plotH - ((val - yMin) / ySpan) * plotH;

    const pts = series.map((pt, i) => ({
      x: getX(i),
      y: getY(pt.value),
      costY: getY(pt.cost),
      point: pt,
    }));

    const line = pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const cost = pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.costY.toFixed(1)}`)
      .join(' ');
    const area =
      pts.length > 0
        ? `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
        : '';

    const ticks = Array.from({ length: 4 }, (_, idx) => {
      const ratio = idx / 3;
      const val = yMin + (1 - ratio) * ySpan;
      return { val, y: padTop + ratio * plotH };
    });

    return { linePath: line, areaPath: area, costPath: cost, coords: pts, yTicks: ticks };
  }, [series, stats, plotW, plotH]);

  const activePoint =
    hoverIdx !== null && coords[hoverIdx]
      ? coords[hoverIdx]
      : coords.length > 0
        ? coords[coords.length - 1]
        : null;

  const isPeriodUp = (stats?.periodDiff ?? 0) >= 0;
  const strokeColor = isPeriodUp ? '#059669' : '#dc2626';

  const handlePointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (coords.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    let closest = 0;
    let minDist = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const dist = Math.abs(coords[i].x - relX);
      if (dist < minDist) {
        minDist = dist;
        closest = i;
      }
    }
    setHoverIdx(closest);
  };

  return (
    <section
      id="grafik"
      className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Portföy Değişim Grafiği
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Seçili varlıkların aylık ve yıllık piyasa değer değişimi ile maliyet karşılaştırması.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onChartModeChange('holdings')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                chartMode === 'holdings'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Varlık Performansı
            </button>
            <button
              type="button"
              onClick={() => onChartModeChange('ledger')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                chartMode === 'ledger'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              İşlem Tarihli Bakiye
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onRangeChange(opt.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  range === opt.id
                    ? 'bg-slate-900 text-white shadow-sm dark:bg-teal-600'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!hasHoldings ? (
        <div className="flex h-64 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
          Grafiği görüntülemek için cüzdanınıza en az bir varlık ekleyin.
        </div>
      ) : loading && series.length === 0 ? (
        <div className="mt-5 h-64 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
      ) : (
        <div className="mt-5 space-y-5">
          {/* Active Point Readout Bar */}
          {activePoint && stats && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                <div>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {hoverIdx !== null ? 'Seçili Tarih' : 'Güncel Tarih'}
                  </span>
                  <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {formatDateTR(activePoint.point.date)}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Portföy Değeri
                  </span>
                  <span className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatTRY(activePoint.point.value)}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Toplam Maliyet
                  </span>
                  <span className="font-mono text-sm font-medium tabular-nums text-slate-700 dark:text-slate-300">
                    {formatTRY(activePoint.point.cost)}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Maliyete Göre Kâr / Zarar
                  </span>
                  <span
                    className={`font-mono text-sm font-bold tabular-nums ${
                      activePoint.point.pnl >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {activePoint.point.pnl >= 0 ? '+' : ''}
                    {formatTRY(activePoint.point.pnl)} ({formatPercent(activePoint.point.pnlPct)})
                  </span>
                </div>
              </div>

              <div className="text-right">
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Dönem İçi Değişim
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-mono text-sm font-bold tabular-nums ${
                    isPeriodUp
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {isPeriodUp ? (
                    <TrendingUp className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <TrendingDown className="h-4 w-4" aria-hidden="true" />
                  )}
                  {stats.periodDiff >= 0 ? '+' : ''}
                  {formatTRY(stats.periodDiff)} ({formatPercent(stats.periodDiffPct)})
                </span>
              </div>
            </div>
          )}

          {/* SVG Chart */}
          <div className="relative w-full">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="h-64 w-full select-none overflow-visible"
              onMouseMove={handlePointerMove}
              onMouseLeave={() => setHoverIdx(null)}
              role="img"
              aria-label="Portföy değer değişimi grafiği"
            >
              <defs>
                <linearGradient id="portfolioAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal Grid & Y Labels */}
              {yTicks.map((t, i) => (
                <g key={i}>
                  <line
                    x1={padLeft}
                    x2={width - padRight}
                    y1={t.y}
                    y2={t.y}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-slate-800"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padLeft - 8}
                    y={t.y + 4}
                    textAnchor="end"
                    className="fill-slate-500 font-mono text-[10px] tabular-nums dark:fill-slate-400"
                  >
                    {t.val >= 1000000
                      ? `₺${(t.val / 1000000).toFixed(1)}M`
                      : t.val >= 1000
                        ? `₺${Math.round(t.val / 1000)}B`
                        : `₺${Math.round(t.val)}`}
                  </text>
                </g>
              ))}

              {/* Cost Basis Reference Line */}
              {costPath && (
                <path
                  d={costPath}
                  fill="none"
                  stroke="#64748b"
                  strokeWidth="1.5"
                  strokeDasharray="5 4"
                />
              )}

              {/* Portfolio Value Area & Line */}
              {areaPath && <path d={areaPath} fill="url(#portfolioAreaGrad)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}

              {/* X-Axis Labels */}
              {coords.length > 0 &&
                [0, Math.floor(coords.length / 3), Math.floor((coords.length * 2) / 3), coords.length - 1]
                  .filter((idx, i, arr) => arr.indexOf(idx) === i && coords[idx])
                  .map((idx) => (
                    <text
                      key={idx}
                      x={coords[idx].x}
                      y={height - 8}
                      textAnchor="middle"
                      className="fill-slate-500 font-mono text-[10px] dark:fill-slate-400"
                    >
                      {formatShortDateTR(coords[idx].point.date)}
                    </text>
                  ))}

              {/* Active Crosshair */}
              {activePoint && (
                <g>
                  <line
                    x1={activePoint.x}
                    x2={activePoint.x}
                    y1={padTop}
                    y2={padTop + plotH}
                    stroke="currentColor"
                    className="text-slate-400 dark:text-slate-600"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={activePoint.x}
                    cy={activePoint.y}
                    r="5"
                    fill={strokeColor}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                </g>
              )}
            </svg>

            {/* Legend */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-5">
                <span className="inline-flex items-center gap-2">
                  <span
                    className="inline-block h-0.5 w-4"
                    style={{ backgroundColor: strokeColor }}
                  />
                  Portföy Piyasa Değeri
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-slate-500" />
                  Yatırılan Maliyet
                </span>
              </div>
              {stats && (
                <div className="font-mono tabular-nums">
                  En Düşük: {formatTRY(stats.trough)} · En Yüksek: {formatTRY(stats.peak)}
                </div>
              )}
            </div>
          </div>

          {/* Monthly Breakdown Bars (especially informative in 1Y / 3M views) */}
          {monthlyBars.length > 1 && (
            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Aylık Performans Dağılımı
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Ay sonu değer değişimi (%)
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-12">
                {monthlyBars.slice(-12).map((bar) => {
                  const up = bar.pct >= 0;
                  return (
                    <div
                      key={bar.ym}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-center dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {bar.label}
                      </div>
                      <div
                        className={`mt-1 font-mono text-xs font-bold tabular-nums ${
                          up
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {formatPercent(bar.pct)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
