import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  Minus,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AssetCategory,
  MarketAsset,
  TransactionType,
  ValuationMode,
  WalletAccount,
  WalletHolding,
} from '../types/portfolio';
import {
  formatDateTR,
  formatPercent,
  formatQuantity,
  formatTRY,
} from '../utils/format';
import { CATEGORY_LABELS } from '../utils/portfolio';

interface WalletSectionProps {
  wallets: WalletAccount[];
  activeWalletId: string;
  onSelectWallet: (walletId: string) => void;
  onCreateWallet: (name: string) => void;
  onRenameWallet: (walletId: string, name: string) => void;
  onDeleteWallet: (walletId: string) => void;
  holdings: WalletHolding[];
  assetsMap: Map<string, MarketAsset>;
  valuationMode: ValuationMode;
  onValuationModeChange: (mode: ValuationMode) => void;
  onOpenTransaction: (asset: MarketAsset, type: TransactionType) => void;
  onDeleteTransaction: (txId: string) => void;
  onLoadSamplePortfolio: () => void;
  onJumpToMarkets: () => void;
  onClearWallet: () => void;
}

const WALLET_CATEGORY_FILTERS: Array<{ id: 'all' | AssetCategory; label: string }> = [
  { id: 'all', label: 'Tümü' },
  { id: 'bist', label: 'Hisse (BIST)' },
  { id: 'gold', label: 'Altın' },
  { id: 'forex', label: 'Döviz' },
  { id: 'silver', label: 'Gümüş & Maden' },
];

export const WalletSection: React.FC<WalletSectionProps> = ({
  wallets,
  activeWalletId,
  onSelectWallet,
  onCreateWallet,
  onRenameWallet,
  onDeleteWallet,
  holdings,
  assetsMap,
  valuationMode,
  onValuationModeChange,
  onOpenTransaction,
  onDeleteTransaction,
  onLoadSamplePortfolio,
  onJumpToMarkets,
  onClearWallet,
}) => {
  const [expandedAssetId, setExpandedAssetId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<'all' | AssetCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [isCreatingWallet, setIsCreatingWallet] = useState(false);
  const [newWalletName, setNewWalletName] = useState('');

  const [isRenamingWallet, setIsRenamingWallet] = useState(false);
  const [renameValue, setRenameValue] = useState('');

  const activeWallet = wallets.find((w) => w.id === activeWalletId);
  const isAllView = activeWalletId === 'ALL';

  const categoryCounts = useMemo(() => {
    const counts: Record<'all' | AssetCategory, number> = {
      all: holdings.length,
      bist: 0,
      gold: 0,
      forex: 0,
      silver: 0,
    };
    for (const h of holdings) {
      counts[h.category] += 1;
    }
    return counts;
  }, [holdings]);

  const filteredHoldings = useMemo(() => {
    const normalizeTr = (s: string) =>
      s
        .replace(/[İIı]/g, 'i')
        .replace(/[Şş]/g, 's')
        .replace(/[Ğğ]/g, 'g')
        .replace(/[Üü]/g, 'u')
        .replace(/[Öö]/g, 'o')
        .replace(/[Çç]/g, 'c')
        .toLowerCase();
    const q = normalizeTr(searchQuery.trim());
    const qCompact = q.replace(/[.\s/_-]+/g, '');
    return holdings.filter((h) => {
      if (categoryFilter !== 'all' && h.category !== categoryFilter) return false;
      if (!q) return true;
      const hay = normalizeTr(`${h.symbol} ${h.name} ${CATEGORY_LABELS[h.category]}`);
      const hayCompact = hay.replace(/[.\s/_-]+/g, '');
      return hay.includes(q) || (qCompact.length > 0 && hayCompact.includes(qCompact));
    });
  }, [holdings, categoryFilter, searchQuery]);

  const filteredTotals = useMemo(() => {
    let value = 0;
    let cost = 0;
    for (const h of filteredHoldings) {
      value += h.marketValue;
      cost += h.totalCost;
    }
    const pnl = value - cost;
    const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0;
    return { value, cost, pnl, pnlPct };
  }, [filteredHoldings]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newWalletName.trim();
    if (!trimmed) return;
    onCreateWallet(trimmed);
    setNewWalletName('');
    setIsCreatingWallet(false);
  };

  const startRenaming = () => {
    if (!activeWallet) return;
    setRenameValue(activeWallet.name);
    setIsRenamingWallet(true);
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWallet) return;
    const trimmed = renameValue.trim();
    if (!trimmed) return;
    onRenameWallet(activeWallet.id, trimmed);
    setIsRenamingWallet(false);
  };

  const buildFallbackAsset = (h: WalletHolding): MarketAsset =>
    assetsMap.get(h.assetId) ?? {
      id: h.assetId,
      symbol: h.symbol,
      name: h.name,
      category: h.category,
      subCategory: CATEGORY_LABELS[h.category],
      unit: h.unit,
      buyPrice: h.currentBuyPrice,
      sellPrice: h.currentSellPrice,
      changePct: h.dailyChangePct,
      currency: 'TRY',
      historyKey: h.assetId,
      historyMultiplier: 1,
      source: 'Kayıtlı Fiyat',
      updatedAt: new Date().toISOString(),
    };

  return (
    <section
      id="cuzdan"
      className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Top Bar: Named Wallets Switcher & Management */}
      <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-4 sm:px-6 dark:border-slate-800 dark:bg-slate-950/40">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Cüzdanlar:
            </span>
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
              {wallets.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectWallet('ALL');
                    setIsRenamingWallet(false);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isAllView
                      ? 'bg-slate-900 text-white shadow-sm dark:bg-teal-600'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  Tüm Cüzdanlar ({wallets.length})
                </button>
              )}
              {wallets.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    onSelectWallet(w.id);
                    setIsRenamingWallet(false);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeWalletId === w.id
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {w.name}
                </button>
              ))}
            </div>

            {/* Rename Active Wallet */}
            {!isAllView && activeWallet && !isRenamingWallet && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={startRenaming}
                  title="Cüzdan adını düzenle"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Pencil className="h-3 w-3" />
                  Adlandır
                </button>
                {wallets.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteWallet(activeWallet.id)}
                    title="Seçili cüzdanı sil"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:border-rose-200 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3 w-3" />
                    Sil
                  </button>
                )}
              </div>
            )}

            {/* Inline Rename Form */}
            {isRenamingWallet && activeWallet && (
              <form onSubmit={handleRenameSubmit} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  maxLength={32}
                  autoFocus
                  placeholder="Yeni cüzdan adı"
                  className="w-44 rounded-lg border border-teal-600 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 focus:outline-none dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-teal-600 p-1.5 text-white hover:bg-teal-700"
                  aria-label="Kaydet"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsRenamingWallet(false)}
                  className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                  aria-label="İptal"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </form>
            )}
          </div>

          {/* Create New Wallet Control */}
          <div>
            {isCreatingWallet ? (
              <form onSubmit={handleCreateSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newWalletName}
                  onChange={(e) => setNewWalletName(e.target.value)}
                  maxLength={32}
                  autoFocus
                  placeholder="Cüzdan adı (örn: Altın & Hisse)"
                  className="w-52 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                >
                  Oluştur
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingWallet(false);
                    setNewWalletName('');
                  }}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                >
                  İptal
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setIsCreatingWallet(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                Yeni Cüzdan Oluştur
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Section Header & Valuation Controls */}
      <div className="border-b border-slate-200 px-4 py-4 sm:px-6 sm:py-5 dark:border-slate-800">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isAllView ? 'Tüm Cüzdanlar Birleşik Görünüm' : activeWallet?.name ?? 'Cüzdanım'} — Maliyet ve Varlık Analizi
            </h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Aynı cüzdan içinde BIST hisse, altın, döviz ve gümüş tutabilir; varlık türüne göre filtreleyebilirsiniz.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
              role="group"
              aria-label="Değerleme Fiyat Türü"
            >
              <button
                type="button"
                onClick={() => onValuationModeChange('buy')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  valuationMode === 'buy'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Alış (Bozdurma) Bazlı
              </button>
              <button
                type="button"
                onClick={() => onValuationModeChange('sell')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  valuationMode === 'sell'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Satış (Piyasa) Bazlı
              </button>
            </div>

            {holdings.length > 0 && (
              <button
                type="button"
                onClick={onClearWallet}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 whitespace-nowrap dark:border-slate-700 dark:text-slate-400 dark:hover:border-rose-900 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
              >
                {isAllView ? 'Tüm İşlemleri Temizle' : 'Cüzdanı Boşalt'}
              </button>
            )}
          </div>
        </div>

        {/* In-Wallet Filter Bar (Altın, Hisse, Döviz, Gümüş) */}
        {holdings.length > 0 && (
          <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {WALLET_CATEGORY_FILTERS.map((flt) => {
                const count = categoryCounts[flt.id];
                return (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => setCategoryFilter(flt.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      categoryFilter === flt.id
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {flt.label} ({count})
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cüzdan içinde ara..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>
        )}

        {/* Filtered Subset Summary when a specific filter/search is active */}
        {holdings.length > 0 && (categoryFilter !== 'all' || searchQuery.trim() !== '') && (
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/50">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Filtre Özeti ({filteredHoldings.length} varlık):
            </span>
            <span className="font-mono text-slate-600 dark:text-slate-400">
              Güncel Değer:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {formatTRY(filteredTotals.value)}
              </strong>
            </span>
            <span className="font-mono text-slate-600 dark:text-slate-400">
              Maliyet:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {formatTRY(filteredTotals.cost)}
              </strong>
            </span>
            <span
              className={`font-mono font-semibold ${
                filteredTotals.pnl >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              Kâr / Zarar: {filteredTotals.pnl >= 0 ? '+' : ''}
              {formatTRY(filteredTotals.pnl)} ({formatPercent(filteredTotals.pnlPct)})
            </span>
          </div>
        )}
      </div>

      {holdings.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Wallet className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">
            {isAllView
              ? 'Cüzdanlarınızda henüz varlık yok'
              : `"${activeWallet?.name ?? 'Bu cüzdan'}" henüz boş`}
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Aşağıdaki piyasa menüsünden BIST hissesi, 24 veya 22 ayar altın (0,25 / 0,50 gram dahil), gümüş veya döviz seçip bu cüzdana ekleyin.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onJumpToMarkets}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <Plus className="h-4 w-4" />
              Piyasalardan Varlık Ekle
            </button>
            <button
              type="button"
              onClick={onLoadSamplePortfolio}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Sparkles className="h-4 w-4" />
              Örnek Portföy ile Dene
            </button>
          </div>
        </div>
      ) : filteredHoldings.length === 0 ? (
        <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
          Seçili kategori veya arama kriteriyle eşleşen varlık bulunamadı.
        </div>
      ) : (
        <>
          {/* Mobile & Tablet Fit-to-Screen Holdings List (< lg) */}
          <div className="divide-y divide-slate-200 lg:hidden dark:divide-slate-800">
            {filteredHoldings.map((h) => {
              const isExpanded = expandedAssetId === h.assetId;
              const isProfit = h.unrealizedPnl >= 0;
              const assetObj = buildFallbackAsset(h);
              return (
                <div key={h.assetId} className="space-y-3 px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedAssetId(isExpanded ? null : h.assetId)
                      }
                      className="flex min-w-0 flex-1 items-start gap-1.5 text-left"
                    >
                      <span className="mt-0.5 shrink-0 text-slate-400">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                            {h.symbol}
                          </span>
                          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                            {h.name}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {formatQuantity(h.totalQuantity)} {h.unit} · Ort.{' '}
                          <span className="font-mono tabular-nums">{formatTRY(h.avgCost)}</span>
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenTransaction(assetObj, 'BUY')}
                        className="inline-flex items-center gap-0.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Plus className="h-3 w-3" />
                        Al
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenTransaction(assetObj, 'SELL')}
                        className="inline-flex items-center gap-0.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-rose-400"
                      >
                        <Minus className="h-3 w-3" />
                        Sat
                      </button>
                    </div>
                  </div>

                  {/* Mobile 2x2 Metrics Grid */}
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs dark:bg-slate-950/60">
                    <div>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Güncel Değer
                      </span>
                      <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatTRY(h.marketValue)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Net Kâr / Zarar
                      </span>
                      <span
                        className={`font-mono text-sm font-bold tabular-nums ${
                          isProfit
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {isProfit ? '+' : ''}
                        {formatTRY(h.unrealizedPnl)} ({formatPercent(h.unrealizedPnlPct)})
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Alış / Satış Fiyatı
                      </span>
                      <span className="font-mono text-xs font-medium tabular-nums text-slate-800 dark:text-slate-200">
                        {formatTRY(h.currentBuyPrice)} / {formatTRY(h.currentSellPrice)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Toplam Maliyet
                      </span>
                      <span className="font-mono text-xs font-medium tabular-nums text-slate-800 dark:text-slate-200">
                        {formatTRY(h.totalCost)}
                      </span>
                    </div>
                  </div>

                  {/* Category + Wallet Metadata AFTER Prices */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      {CATEGORY_LABELS[h.category]} · {h.transactions.length} işlem
                    </span>
                    {isAllView && (
                      <div className="flex flex-wrap items-center gap-x-2">
                        {h.walletBreakdown.map((wb) => {
                          const wName =
                            wallets.find((w) => w.id === wb.walletId)?.name ??
                            'Ana Cüzdanım';
                          return (
                            <button
                              key={wb.walletId}
                              type="button"
                              onClick={() => onSelectWallet(wb.walletId)}
                              className="font-semibold text-teal-700 hover:underline dark:text-teal-400"
                            >
                              {wName}
                              {h.walletBreakdown.length > 1
                                ? ` (${formatQuantity(wb.quantity)})`
                                : ''}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
                      <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        İşlem Geçmişi ({h.symbol})
                      </div>
                      <div className="mt-2 divide-y divide-slate-200/80 border-t border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                        {h.transactions.map((tx) => {
                          const walletName = wallets.find((w) => w.id === tx.walletId)?.name;
                          return (
                            <div
                              key={tx.id}
                              className="flex items-center justify-between gap-2 py-2 text-xs"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`font-semibold ${
                                      tx.type === 'BUY'
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-rose-700 dark:text-rose-400'
                                    }`}
                                  >
                                    {tx.type === 'BUY' ? 'ALIŞ' : 'SATIŞ'}
                                  </span>
                                  <span className="font-mono text-slate-500 dark:text-slate-400">
                                    {formatDateTR(tx.date)}
                                  </span>
                                  {isAllView && walletName && (
                                    <span className="text-slate-600 dark:text-slate-300">
                                      {walletName}
                                    </span>
                                  )}
                                </div>
                                <div className="font-mono text-slate-800 dark:text-slate-200">
                                  {formatQuantity(tx.quantity)} {tx.unit} × {formatTRY(tx.unitPrice)}
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                                  {formatTRY(tx.quantity * tx.unitPrice)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onDeleteTransaction(tx.id)}
                                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                                  aria-label="İşlemi sil"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= lg) */}
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                  <th className="py-3 pl-6 pr-3">Varlık</th>
                  {isAllView && <th className="px-3 py-3">Bulunduğu Cüzdan</th>}
                  <th className="px-3 py-3 text-right">Miktar</th>
                  <th className="px-3 py-3 text-right">Ort. Maliyet</th>
                  <th className="px-3 py-3 text-right">Toplam Maliyet</th>
                  <th className="px-3 py-3 text-right">Canlı Alış / Satış</th>
                  <th className="px-3 py-3 text-right">Güncel Değer</th>
                  <th className="px-3 py-3 text-right">Net Kâr / Zarar</th>
                  <th className="py-3 pl-3 pr-6 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm dark:divide-slate-800/80">
                {filteredHoldings.map((h) => {
                  const isExpanded = expandedAssetId === h.assetId;
                  const isProfit = h.unrealizedPnl >= 0;
                  const assetObj = buildFallbackAsset(h);
                  return (
                    <React.Fragment key={h.assetId}>
                      <tr className="transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/40">
                        <td className="py-3.5 pl-6 pr-3">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedAssetId(isExpanded ? null : h.assetId)
                            }
                            className="group flex items-start gap-2 text-left"
                          >
                            <span className="mt-0.5 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200">
                              {isExpanded ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </span>
                            <div>
                              <div className="flex items-baseline gap-2">
                                <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                                  {h.symbol}
                                </span>
                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                  {h.name}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                {CATEGORY_LABELS[h.category]} · {h.transactions.length} işlem
                              </p>
                            </div>
                          </button>
                        </td>
                        {isAllView && (
                          <td className="px-3 py-3.5 text-xs">
                            <div className="flex flex-col gap-0.5">
                              {h.walletBreakdown.map((wb) => {
                                const wName =
                                  wallets.find((w) => w.id === wb.walletId)?.name ??
                                  'Ana Cüzdanım';
                                return (
                                  <button
                                    key={wb.walletId}
                                    type="button"
                                    onClick={() => onSelectWallet(wb.walletId)}
                                    className="inline-flex items-baseline gap-1 text-left font-medium text-teal-700 hover:underline dark:text-teal-400"
                                  >
                                    <span>{wName}</span>
                                    {h.walletBreakdown.length > 1 && (
                                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                        ({formatQuantity(wb.quantity)})
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        )}
                        <td className="px-3 py-3.5 text-right font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                          {formatQuantity(h.totalQuantity)}{' '}
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {h.unit}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatTRY(h.avgCost)}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono font-medium tabular-nums text-slate-800 dark:text-slate-200">
                          {formatTRY(h.totalCost)}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums">
                          <div className="text-slate-900 dark:text-slate-100">
                            Alış: {formatTRY(h.currentBuyPrice)}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400">
                            Satış: {formatTRY(h.currentSellPrice)}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                          {formatTRY(h.marketValue)}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums">
                          <div
                            className={`inline-flex items-center justify-end gap-1 font-bold ${
                              isProfit
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {isProfit ? (
                              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {isProfit ? '+' : ''}
                              {formatTRY(h.unrealizedPnl)}
                            </span>
                          </div>
                          <div
                            className={`text-xs font-semibold ${
                              isProfit
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {formatPercent(h.unrealizedPnlPct)} · {isProfit ? 'Kâr' : 'Zarar'}
                          </div>
                        </td>
                        <td className="py-3.5 pl-3 pr-6 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenTransaction(assetObj, 'BUY')}
                              title="Alış Ekle"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                              <Plus className="h-3 w-3" />
                              Al
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenTransaction(assetObj, 'SELL')}
                              title="Satış Kaydet"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 transition-colors hover:border-rose-200 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
                            >
                              <Minus className="h-3 w-3" />
                              Sat
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/70 dark:bg-slate-950/50">
                          <td colSpan={isAllView ? 9 : 8} className="px-10 py-3">
                            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                              İşlem Geçmişi ({h.symbol})
                            </div>
                            <div className="mt-2 divide-y divide-slate-200/80 border-t border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                              {h.transactions.map((tx) => {
                                const walletName = wallets.find((w) => w.id === tx.walletId)?.name;
                                return (
                                  <div
                                    key={tx.id}
                                    className="flex flex-wrap items-center justify-between gap-3 py-2 text-xs"
                                  >
                                    <div className="flex flex-wrap items-center gap-3">
                                      <span
                                        className={`font-semibold ${
                                          tx.type === 'BUY'
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : 'text-rose-700 dark:text-rose-400'
                                        }`}
                                      >
                                        {tx.type === 'BUY' ? 'ALIŞ' : 'SATIŞ'}
                                      </span>
                                      <span className="font-mono text-slate-500 dark:text-slate-400">
                                        {formatDateTR(tx.date)}
                                      </span>
                                      {isAllView && walletName && (
                                        <span className="text-slate-600 dark:text-slate-300">
                                          {walletName}
                                        </span>
                                      )}
                                      <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                                        {formatQuantity(tx.quantity)} {tx.unit} ×{' '}
                                        {formatTRY(tx.unitPrice)}
                                      </span>
                                      {tx.note && (
                                        <span className="text-slate-500 dark:text-slate-400">
                                          · {tx.note}
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-4">
                                      <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                                        {formatTRY(tx.quantity * tx.unitPrice)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => onDeleteTransaction(tx.id)}
                                        className="rounded p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                                        aria-label="İşlemi sil"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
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
