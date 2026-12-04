import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Loader2,
  Plus,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { AssetCategory, GoldFilterGroup, MarketAsset } from '../types/portfolio';
import { formatPercent, formatTRY, formatUSD } from '../utils/format';

type SortOrder = 'default' | 'change_desc' | 'change_asc';

interface MarketCatalogProps {
  assets: MarketAsset[];
  loading: boolean;
  walletQuantities: Map<string, number>;
  onSelectAsset: (asset: MarketAsset) => void;
  onAddCustomStock: (symbol: string) => Promise<{ ok: boolean; error?: string; asset?: MarketAsset }>;
}

const CATEGORY_TABS: Array<{ id: 'all' | AssetCategory; label: string }> = [
  { id: 'all', label: 'Tümü' },
  { id: 'gold', label: 'Altın Çeşitleri' },
  { id: 'bist', label: 'BIST Hisseleri' },
  { id: 'forex', label: 'Döviz Kurları' },
  { id: 'silver', label: 'Gümüş & Madenler' },
];

const GOLD_SUB_FILTERS: Array<{ id: GoldFilterGroup; label: string }> = [
  { id: 'all', label: 'Tüm Altınlar' },
  { id: 'gram24', label: '24 Ayar (0,25g · 0,50g · 1g+)' },
  { id: 'gram22', label: '22 Ayar (0,25g · 0,50g · Bilezik)' },
  { id: 'coin', label: 'Ziynet & Sikke (Çeyrek · Tam · Ata)' },
  { id: 'other', label: 'Has · 18/14 Ayar · Ons' },
];

function normalizeTrSearch(value: string): string {
  return value
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .replace(/Ş/g, 's')
    .replace(/ş/g, 's')
    .replace(/Ğ/g, 'g')
    .replace(/ğ/g, 'g')
    .replace(/Ü/g, 'u')
    .replace(/ü/g, 'u')
    .replace(/Ö/g, 'o')
    .replace(/ö/g, 'o')
    .replace(/Ç/g, 'c')
    .replace(/ç/g, 'c')
    .toLowerCase();
}

function compactSearch(value: string): string {
  return normalizeTrSearch(value).replace(/[.\s/_-]+/g, '');
}

export const MarketCatalog: React.FC<MarketCatalogProps> = ({
  assets,
  loading,
  walletQuantities,
  onSelectAsset,
  onAddCustomStock,
}) => {
  const [activeCategory, setActiveCategory] = useState<'all' | AssetCategory>('all');
  const [goldSubFilter, setGoldSubFilter] = useState<GoldFilterGroup>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('default');
  const [query, setQuery] = useState('');
  const [customTicker, setCustomTicker] = useState('');
  const [customLoading, setCustomLoading] = useState(false);
  const [customError, setCustomError] = useState('');

  const filteredAssets = useMemo(() => {
    const qNorm = normalizeTrSearch(query.trim());
    const qCompact = compactSearch(query.trim());

    const filtered = assets.filter((asset) => {
      if (activeCategory !== 'all' && asset.category !== activeCategory) return false;
      if (activeCategory === 'gold' && goldSubFilter !== 'all') {
        if (goldSubFilter === 'gram24' && asset.subCategory !== '24 Ayar Altın') return false;
        if (goldSubFilter === 'gram22' && asset.subCategory !== '22 Ayar Altın') return false;
        if (goldSubFilter === 'coin' && asset.subCategory !== 'Ziynet & Sikke') return false;
        if (goldSubFilter === 'other' && asset.subCategory !== 'Ayar Altın' && asset.subCategory !== 'Ons') {
          return false;
        }
      }
      if (!qNorm) return true;
      const catHint =
        asset.category === 'bist'
          ? 'bist hisse senedi'
          : asset.category === 'gold'
            ? 'altin'
            : asset.category === 'forex'
              ? 'doviz kur'
              : 'gumus maden';
      const haystack = normalizeTrSearch(
        `${asset.symbol} ${asset.name} ${asset.subCategory} ${asset.source} ${catHint}`,
      );
      const haystackCompact = compactSearch(
        `${asset.symbol} ${asset.name} ${asset.subCategory} ${catHint}`,
      );
      return haystack.includes(qNorm) || (qCompact.length > 0 && haystackCompact.includes(qCompact));
    });

    if (sortOrder === 'change_desc') {
      return [...filtered].sort((a, b) => b.changePct - a.changePct);
    }
    if (sortOrder === 'change_asc') {
      return [...filtered].sort((a, b) => a.changePct - b.changePct);
    }
    return filtered;
  }, [assets, activeCategory, goldSubFilter, query, sortOrder]);

  const cycleSortOrder = () => {
    setSortOrder((prev) =>
      prev === 'default' ? 'change_desc' : prev === 'change_desc' ? 'change_asc' : 'default',
    );
  };

  const handleCustomFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customTicker.trim().toUpperCase();
    if (!cleaned) return;
    await triggerCustomStockLookup(cleaned);
  };

  const triggerCustomStockLookup = async (ticker: string) => {
    setCustomLoading(true);
    setCustomError('');
    const result = await onAddCustomStock(ticker);
    setCustomLoading(false);
    if (!result.ok) {
      setCustomError(result.error || 'Hisse bulunamadı.');
    } else if (result.asset) {
      setCustomTicker('');
      if (activeCategory !== 'all') {
        setActiveCategory('bist');
      }
      onSelectAsset(result.asset);
    }
  };

  const cleanLookupCandidate = query.trim().toUpperCase().replace(/[^A-Z0-9.]/g, '');

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (
      e.key === 'Enter' &&
      filteredAssets.length === 0 &&
      cleanLookupCandidate.length >= 2 &&
      cleanLookupCandidate.length <= 8 &&
      !customLoading
    ) {
      e.preventDefault();
      void triggerCustomStockLookup(cleanLookupCandidate);
    }
  };

  return (
    <section
      id="piyasalar"
      className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="border-b border-slate-200 px-4 py-4 sm:px-6 sm:py-5 dark:border-slate-800">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Piyasa Menüsü ve Varlık Ekleme
            </h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              BIST hisseleri (ALTIN.S1 dahil), döviz kurları, 24 ve 22 ayar (0,25–0,50 gram dahil) tüm altın çeşitleri ve gümüşten seçim yapıp cüzdana ekleyin.
            </p>
          </div>

          <form
            onSubmit={handleCustomFetch}
            className="flex flex-wrap items-center gap-2 sm:flex-nowrap"
          >
            <input
              type="text"
              value={customTicker}
              onChange={(e) => {
                setCustomTicker(e.target.value.toUpperCase());
                setCustomError('');
              }}
              placeholder="BIST kodu ara (örn: ALTIN.S1, DOAS)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 sm:w-64 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={customLoading || !customTicker.trim()}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              {customLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              Canlı Hisse Getir
            </button>
          </form>
        </div>

        {customError && (
          <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
            {customError}
          </p>
        )}

        {/* Category Tabs & Search */}
        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveCategory(tab.id);
                  setGoldSubFilter('all');
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeCategory === tab.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Tüm listede ara (ALTIN.S1, 0,25 gram, THYAO...)"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Sort Controls by Daily Change % */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Günlük Değişim Sırala:
            </span>
            <div
              className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
              role="group"
              aria-label="Günlük değişim yüzdesi sıralaması"
            >
              <button
                type="button"
                onClick={() => setSortOrder('default')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  sortOrder === 'default'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Varsayılan
              </button>
              <button
                type="button"
                onClick={() => setSortOrder('change_desc')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  sortOrder === 'change_desc'
                    ? 'bg-white text-emerald-700 shadow-sm dark:bg-slate-950 dark:text-emerald-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <ArrowDown className="h-3 w-3" aria-hidden="true" />
                Yüksekten Düşüğe
              </button>
              <button
                type="button"
                onClick={() => setSortOrder('change_asc')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  sortOrder === 'change_asc'
                    ? 'bg-white text-rose-700 shadow-sm dark:bg-slate-950 dark:text-rose-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <ArrowUp className="h-3 w-3" aria-hidden="true" />
                Düşükten Yükseğe
              </button>
            </div>
          </div>

          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {filteredAssets.length} varlık
          </span>
        </div>

        {activeCategory === 'gold' && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {GOLD_SUB_FILTERS.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setGoldSubFilter(sub.id)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  goldSubFilter === sub.id
                    ? 'border-amber-600/40 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Loading / Empty / Responsive Views */}
      {loading && assets.length === 0 ? (
        <div className="space-y-2 p-4 sm:p-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-12 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800"
            />
          ))}
        </div>
      ) : filteredAssets.length === 0 ? (
        <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
          <p>Aramanızla eşleşen varlık bulunamadı.</p>
          {cleanLookupCandidate.length >= 2 && cleanLookupCandidate.length <= 8 && (
            <button
              type="button"
              onClick={() => triggerCustomStockLookup(cleanLookupCandidate)}
              disabled={customLoading}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {customLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              {cleanLookupCandidate} kodunu BIST&apos;ten canlı getir
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile Compact Fit-to-Screen List (< md) */}
          <div className="divide-y divide-slate-100 md:hidden dark:divide-slate-800/80">
            {filteredAssets.map((asset) => {
              const isPositive = asset.changePct >= 0;
              const heldQty = walletQuantities.get(asset.id) ?? 0;
              return (
                <div key={asset.id} className="space-y-2 px-3.5 py-3.5 sm:px-4">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                          {asset.symbol}
                        </span>
                        <span className="text-xs font-medium text-slate-700 sm:text-sm dark:text-slate-300">
                          {asset.name}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectAsset(asset)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap dark:bg-teal-600 dark:hover:bg-teal-500"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Ekle
                    </button>
                  </div>

                  {/* Alış / Satış Prices & Change (Always visible & aligned on mobile) */}
                  <div className="grid grid-cols-3 items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs dark:bg-slate-950/60">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        Alış Fiyatı
                      </span>
                      <span className="block truncate font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatTRY(asset.buyPrice)}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        Satış Fiyatı
                      </span>
                      <span className="block truncate font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatTRY(asset.sellPrice)}
                      </span>
                      {asset.usdPrice !== undefined && asset.usdPrice > 0 && (
                        <span className="block truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {formatUSD(asset.usdPrice)}
                        </span>
                      )}
                    </div>

                    <div className="text-right">
                      <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        Değişim
                      </span>
                      <span
                        className={`inline-flex items-center justify-end gap-0.5 font-mono text-xs font-bold tabular-nums ${
                          isPositive
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {isPositive ? (
                          <TrendingUp className="h-3 w-3 shrink-0" aria-hidden="true" />
                        ) : (
                          <TrendingDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                        )}
                        {formatPercent(asset.changePct)}
                      </span>
                    </div>
                  </div>

                  {/* Kategori / Kaynak AFTER prices */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      {asset.subCategory} · {asset.source}
                    </span>
                    {heldQty > 0 && (
                      <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                        Cüzdanda: {heldQty.toLocaleString('tr-TR', { maximumFractionDigits: 4 })}{' '}
                        {asset.unit}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop & Tablet Table (>= md) with Kategori / Kaynak AFTER Alış / Satış */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                  <th className="py-3 pl-4 pr-2 lg:pl-6 lg:pr-3">Varlık</th>
                  <th className="px-2 py-3 text-right lg:px-3">Alış Fiyatı</th>
                  <th className="px-2 py-3 text-right lg:px-3">Satış Fiyatı</th>
                  <th className="px-2 py-3 text-right lg:px-3">
                    <button
                      type="button"
                      onClick={cycleSortOrder}
                      title="Günlük değişime göre sırala"
                      className={`inline-flex items-center justify-end gap-1 rounded px-1.5 py-0.5 transition-colors hover:bg-slate-200/70 dark:hover:bg-slate-800 ${
                        sortOrder !== 'default'
                          ? 'text-slate-900 dark:text-teal-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <span>Değişim</span>
                      {sortOrder === 'change_desc' ? (
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : sortOrder === 'change_asc' ? (
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                      )}
                    </button>
                  </th>
                  <th className="px-2 py-3 lg:px-3">Kategori / Kaynak</th>
                  <th className="py-3 pl-2 pr-4 text-right lg:pl-3 lg:pr-6">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm dark:divide-slate-800/80">
                {filteredAssets.map((asset) => {
                  const isPositive = asset.changePct >= 0;
                  const heldQty = walletQuantities.get(asset.id) ?? 0;
                  return (
                    <tr
                      key={asset.id}
                      className="transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3 pl-4 pr-2 lg:pl-6 lg:pr-3">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                            {asset.symbol}
                          </span>
                          <span className="text-xs font-medium text-slate-700 lg:text-sm dark:text-slate-300">
                            {asset.name}
                          </span>
                        </div>
                        {heldQty > 0 && (
                          <p className="mt-0.5 font-mono text-xs text-teal-700 dark:text-teal-400">
                            Cüzdanda: {heldQty.toLocaleString('tr-TR', { maximumFractionDigits: 4 })}{' '}
                            {asset.unit}
                          </p>
                        )}
                      </td>
                      <td className="px-2 py-3 text-right font-mono text-xs font-medium tabular-nums text-slate-900 whitespace-nowrap lg:px-3 lg:text-sm dark:text-slate-100">
                        {formatTRY(asset.buyPrice)}
                      </td>
                      <td className="px-2 py-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap lg:px-3 lg:text-sm dark:text-slate-100">
                        <div>{formatTRY(asset.sellPrice)}</div>
                        {asset.usdPrice !== undefined && asset.usdPrice > 0 && (
                          <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                            {formatUSD(asset.usdPrice)}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap lg:px-3 lg:text-sm">
                        <span
                          className={`inline-flex items-center justify-end gap-1 ${
                            isPositive
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {isPositive ? (
                            <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {formatPercent(asset.changePct)}
                        </span>
                      </td>
                      <td className="px-2 py-3 text-xs text-slate-500 lg:px-3 dark:text-slate-400">
                        <span>{asset.subCategory}</span>
                        <span className="mx-1" aria-hidden="true">
                          ·
                        </span>
                        <span>{asset.source}</span>
                      </td>
                      <td className="py-3 pl-2 pr-4 text-right lg:pl-3 lg:pr-6">
                        <button
                          type="button"
                          onClick={() => onSelectAsset(asset)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap lg:px-3 dark:bg-teal-600 dark:hover:bg-teal-500"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>
                            <span className="hidden lg:inline">Cüzdana </span>Ekle
                          </span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
};
