import React from 'react';
import type { AssetCategory, PortfolioSummary } from '../types/portfolio';
import { formatPercent, formatTRY } from '../utils/format';

interface AllocationCardProps {
  summary: PortfolioSummary;
}

const CATEGORY_COLORS: Record<AssetCategory, string> = {
  gold: '#d97706',
  bist: '#0f766e',
  forex: '#2563eb',
  silver: '#64748b',
};

export const AllocationCard: React.FC<AllocationCardProps> = ({ summary }) => {
  const { categoryBreakdown, totalMarketValue } = summary;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
        <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Varlık Dağılımı
        </h2>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Portföyünüzün kategori bazlı ağırlığı ve getirisi.
        </p>
      </div>

      {totalMarketValue <= 0 ? (
        <div className="flex h-52 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
          Dağılım verisi cüzdan oluşturulduğunda hesaplanır.
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {/* Stacked Proportional Bar */}
          <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            {categoryBreakdown.map((item) => (
              <div
                key={item.category}
                style={{
                  width: `${Math.max(item.pct, 2)}%`,
                  backgroundColor: CATEGORY_COLORS[item.category],
                }}
                title={`${item.label}: %${item.pct.toFixed(1)}`}
              />
            ))}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {categoryBreakdown.map((item) => {
              const pnlPct = item.cost > 0 ? (item.pnl / item.cost) * 100 : 0;
              const isProfit = item.pnl >= 0;
              return (
                <div
                  key={item.category}
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: CATEGORY_COLORS[item.category] }}
                    />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {item.label}
                      </div>
                      <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        Ağırlık: %{item.pct.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}
                      </div>
                    </div>
                  </div>

                  <div className="text-right font-mono tabular-nums">
                    <div className="font-bold text-slate-900 dark:text-slate-100">
                      {formatTRY(item.value)}
                    </div>
                    <div
                      className={`text-xs font-semibold ${
                        isProfit
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {isProfit ? '+' : ''}
                      {formatTRY(item.pnl)} ({formatPercent(pnlPct)})
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
