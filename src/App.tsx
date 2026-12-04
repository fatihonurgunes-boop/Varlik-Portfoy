import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  LayoutGrid,
  LineChart,
  Moon,
  RefreshCw,
  Store,
  Sun,
  TrendingDown,
  TrendingUp,
  Upload,
  Wallet,
} from 'lucide-react';
import type {
  ChartRange,
  HistoryPoint,
  MarketAsset,
  MarketsResponse,
  PortfolioTransaction,
  TransactionType,
  ValuationMode,
  WalletAccount,
} from './types/portfolio';
import {
  buildPortfolioChartSeries,
  buildSampleTransactions,
  computeHoldings,
} from './utils/portfolio';
import { formatPercent, formatTRY } from './utils/format';
import { MarketCatalog } from './components/MarketCatalog';
import { WalletSection } from './components/WalletSection';
import { PortfolioChart } from './components/PortfolioChart';
import { AllocationCard } from './components/AllocationCard';
import { TransactionModal } from './components/TransactionModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

const STORAGE_WALLETS_KEY = 'varlikpusula_wallets_v1';
const STORAGE_ACTIVE_WALLET_KEY = 'varlikpusula_active_wallet_v1';
const STORAGE_TX_KEY = 'varlikpusula_transactions_v1';
const STORAGE_CUSTOM_ASSETS_KEY = 'varlikpusula_custom_assets_v1';
const STORAGE_THEME_KEY = 'varlikpusula_theme_v1';
const STORAGE_VALUATION_KEY = 'varlikpusula_valuation_v1';

const DEFAULT_WALLET: WalletAccount = {
  id: 'default-wallet',
  name: 'Ana Cüzdanım',
  createdAt: '2026-01-01T00:00:00.000Z',
};

function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [assets, setAssets] = useState<MarketAsset[]>([]);
  const [customAssets, setCustomAssets] = useState<MarketAsset[]>(() =>
    loadStoredJson<MarketAsset[]>(STORAGE_CUSTOM_ASSETS_KEY, []),
  );
  const [wallets, setWallets] = useState<WalletAccount[]>(() => {
    const stored = loadStoredJson<WalletAccount[]>(STORAGE_WALLETS_KEY, []);
    return stored.length > 0 ? stored : [DEFAULT_WALLET];
  });
  const [activeWalletId, setActiveWalletId] = useState<string>(() =>
    loadStoredJson<string>(STORAGE_ACTIVE_WALLET_KEY, 'default-wallet'),
  );
  const [transactions, setTransactions] = useState<PortfolioTransaction[]>(() => {
    const raw = loadStoredJson<PortfolioTransaction[]>(STORAGE_TX_KEY, []);
    return raw.map((tx) => ({
      ...tx,
      walletId: tx.walletId || 'default-wallet',
    }));
  });
  const [valuationMode, setValuationMode] = useState<ValuationMode>(() =>
    loadStoredJson<ValuationMode>(STORAGE_VALUATION_KEY, 'buy'),
  );
  const [darkMode, setDarkMode] = useState<boolean>(() =>
    loadStoredJson<boolean>(STORAGE_THEME_KEY, false),
  );

  const [marketsLoading, setMarketsLoading] = useState<boolean>(true);
  const [marketsError, setMarketsError] = useState<string>('');
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [sources, setSources] = useState<string[]>([]);

  const [chartRange, setChartRange] = useState<ChartRange>('1mo');
  const [chartMode, setChartMode] = useState<'holdings' | 'ledger'>('holdings');
  const [historySeries, setHistorySeries] = useState<Record<string, HistoryPoint[]>>({});
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);

type MobileTab = 'overview' | 'wallet' | 'charts' | 'markets';

  const [mobileTab, setMobileTab] = useState<MobileTab>('overview');
  const [modalState, setModalState] = useState<{
    asset: MarketAsset | null;
    type: TransactionType;
  }>({ asset: null, type: 'BUY' });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSelectMobileTab = (tab: MobileTab) => {
    setMobileTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem(STORAGE_THEME_KEY, JSON.stringify(darkMode));
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem(STORAGE_WALLETS_KEY, JSON.stringify(wallets));
  }, [wallets]);

  useEffect(() => {
    localStorage.setItem(STORAGE_ACTIVE_WALLET_KEY, JSON.stringify(activeWalletId));
  }, [activeWalletId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_TX_KEY, JSON.stringify(transactions));
  }, [transactions]);

  useEffect(() => {
    localStorage.setItem(STORAGE_CUSTOM_ASSETS_KEY, JSON.stringify(customAssets));
  }, [customAssets]);

  useEffect(() => {
    localStorage.setItem(STORAGE_VALUATION_KEY, JSON.stringify(valuationMode));
  }, [valuationMode]);

  // Keep activeWalletId valid if wallets list changes
  useEffect(() => {
    if (
      activeWalletId !== 'ALL' &&
      !wallets.some((w) => w.id === activeWalletId)
    ) {
      setActiveWalletId(wallets[0]?.id ?? 'default-wallet');
    }
    if (activeWalletId === 'ALL' && wallets.length <= 1) {
      setActiveWalletId(wallets[0]?.id ?? 'default-wallet');
    }
  }, [wallets, activeWalletId]);

  const fetchMarkets = useCallback(async (forceRefresh = false) => {
    setMarketsLoading(true);
    setMarketsError('');
    try {
      const res = await fetch(
        forceRefresh ? '/api/markets/all?refresh=1' : '/api/markets/all',
        { cache: 'no-store' },
      );
      if (!res.ok) throw new Error('Sunucu yanıt vermedi');
      const data = (await res.json()) as MarketsResponse;
      setAssets(data.assets);
      setLastUpdated(data.updatedAt);
      setSources(data.sources);
    } catch {
      setMarketsError(
        'Canlı piyasa verileri alınırken bağlantı hatası oluştu. Yeniden deneyin.',
      );
    } finally {
      setMarketsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMarkets(false);
  }, [fetchMarkets]);

  // Merge standard live assets with any user-fetched custom BIST stocks
  const mergedAssets = useMemo(() => {
    const map = new Map<string, MarketAsset>();
    for (const a of assets) map.set(a.id, a);
    for (const ca of customAssets) {
      if (!map.has(ca.id)) map.set(ca.id, ca);
    }
    return Array.from(map.values());
  }, [assets, customAssets]);

  const assetsMap = useMemo(() => {
    const map = new Map<string, MarketAsset>();
    for (const a of mergedAssets) map.set(a.id, a);
    return map;
  }, [mergedAssets]);

  const activeTransactions = useMemo(() => {
    if (activeWalletId === 'ALL') return transactions;
    return transactions.filter((tx) => tx.walletId === activeWalletId);
  }, [transactions, activeWalletId]);

  const { holdings, summary } = useMemo(
    () => computeHoldings(activeTransactions, assetsMap, valuationMode),
    [activeTransactions, assetsMap, valuationMode],
  );

  const walletQuantities = useMemo(() => {
    const m = new Map<string, number>();
    for (const h of holdings) m.set(h.assetId, h.totalQuantity);
    return m;
  }, [holdings]);

  const getHoldingForWallet = useCallback(
    (walletId: string, assetId: string) => {
      const walletTxs = transactions.filter((tx) => tx.walletId === walletId);
      const { holdings: walletHoldings } = computeHoldings(
        walletTxs,
        assetsMap,
        valuationMode,
      );
      return walletHoldings.find((h) => h.assetId === assetId);
    },
    [transactions, assetsMap, valuationMode],
  );

  // Fetch live historical series whenever holdings or chartRange change
  const historyKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const h of holdings) {
      const asset = assetsMap.get(h.assetId);
      if (asset?.historyKey) keys.add(asset.historyKey);
    }
    return Array.from(keys).sort();
  }, [holdings, assetsMap]);

  const historyKeysStr = historyKeys.join(',');

  useEffect(() => {
    if (!historyKeysStr) {
      setHistorySeries({});
      return;
    }
    let cancelled = false;
    setHistoryLoading(true);
    fetch(
      `/api/markets/history?range=${encodeURIComponent(chartRange)}&keys=${encodeURIComponent(historyKeysStr)}`,
    )
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: { series?: Record<string, HistoryPoint[]> }) => {
        if (!cancelled && data?.series) {
          setHistorySeries(data.series);
        }
      })
      .catch(() => {
        // retain previous series if transient error
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [chartRange, historyKeysStr]);

  const chartSeries = useMemo(
    () =>
      buildPortfolioChartSeries(
        holdings,
        activeTransactions,
        assetsMap,
        historySeries,
        chartMode,
        valuationMode,
      ),
    [holdings, activeTransactions, assetsMap, historySeries, chartMode, valuationMode],
  );

  const handleAddCustomStock = async (symbol: string) => {
    try {
      const res = await fetch(`/api/markets/stock/${encodeURIComponent(symbol)}`);
      const data = (await res.json()) as { asset?: MarketAsset; error?: string };
      if (!res.ok || !data.asset) {
        return { ok: false, error: data.error || 'Hisse bulunamadı.' };
      }
      setCustomAssets((prev) => {
        const filtered = prev.filter((item) => item.id !== data.asset!.id);
        return [data.asset!, ...filtered];
      });
      return { ok: true, asset: data.asset };
    } catch {
      return { ok: false, error: 'Hisse bilgisi alınamadı.' };
    }
  };

  const handleCreateWallet = (name: string) => {
    const id = `wallet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newWallet: WalletAccount = {
      id,
      name,
      createdAt: new Date().toISOString(),
    };
    setWallets((prev) => [...prev, newWallet]);
    setActiveWalletId(id);
  };

  const handleRenameWallet = (walletId: string, name: string) => {
    setWallets((prev) =>
      prev.map((w) => (w.id === walletId ? { ...w, name } : w)),
    );
  };

  const handleDeleteWallet = (walletId: string) => {
    if (wallets.length <= 1) return;
    const remaining = wallets.filter((w) => w.id !== walletId);
    setWallets(remaining);
    setTransactions((prev) => prev.filter((tx) => tx.walletId !== walletId));
    if (activeWalletId === walletId) {
      setActiveWalletId(remaining[0].id);
    }
  };

  const handleTransactionSubmit = (payload: {
    walletId: string;
    asset: MarketAsset;
    type: TransactionType;
    quantity: number;
    unitPrice: number;
    date: string;
    note?: string;
  }) => {
    const newTx: PortfolioTransaction = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      walletId: payload.walletId,
      assetId: payload.asset.id,
      symbol: payload.asset.symbol,
      name: payload.asset.name,
      category: payload.asset.category,
      unit: payload.asset.unit,
      type: payload.type,
      quantity: payload.quantity,
      unitPrice: payload.unitPrice,
      date: payload.date,
      note: payload.note,
      createdAt: new Date().toISOString(),
    };
    setTransactions((prev) => [...prev, newTx]);
  };

  const handleDeleteTransaction = (txId: string) => {
    setTransactions((prev) => prev.filter((t) => t.id !== txId));
  };

  const handleLoadSample = () => {
    if (mergedAssets.length === 0) return;
    const targetWalletId =
      activeWalletId === 'ALL' ? wallets[0]?.id ?? 'default-wallet' : activeWalletId;
    const sampleTxs = buildSampleTransactions(mergedAssets, targetWalletId);
    setTransactions((prev) => [...prev, ...sampleTxs]);
  };

  const handleClearWallet = () => {
    if (activeWalletId === 'ALL') {
      setTransactions([]);
    } else {
      setTransactions((prev) => prev.filter((tx) => tx.walletId !== activeWalletId));
    }
  };

  const handleExportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ wallets, transactions, customAssets }, null, 2)],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `varlik-pusula-portfoy-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as {
          wallets?: WalletAccount[];
          transactions?: PortfolioTransaction[];
          customAssets?: MarketAsset[];
        };
        if (Array.isArray(parsed.wallets) && parsed.wallets.length > 0) {
          setWallets(parsed.wallets);
          setActiveWalletId(parsed.wallets[0].id);
        }
        if (Array.isArray(parsed.transactions)) {
          setTransactions(
            parsed.transactions.map((tx) => ({
              ...tx,
              walletId: tx.walletId || 'default-wallet',
            })),
          );
        }
        if (Array.isArray(parsed.customAssets)) {
          setCustomAssets(parsed.customAssets);
        }
      } catch {
        setMarketsError('İçe aktarılan JSON dosyası okunamadı.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const pulseItems = useMemo(() => {
    const ids = [
      'FX_USD',
      'FX_EUR',
      'ALTIN_025',
      'ALTIN_050',
      'ALTIN_1G',
      'ALTIN_22_1G',
      'GUMUS_GRAM',
    ];
    return ids
      .map((id) => assetsMap.get(id))
      .filter((a): a is MarketAsset => Boolean(a));
  }, [assetsMap]);

  const activeWalletLabel =
    activeWalletId === 'ALL'
      ? 'Tüm Cüzdanlar'
      : wallets.find((w) => w.id === activeWalletId)?.name ?? 'Ana Cüzdanım';

  const isTotalProfit = summary.totalUnrealizedPnl >= 0;
  const isDailyProfit = summary.dailyChangeTry >= 0;

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {/* Strict 3-Zone Top Header (sticky on tablet/desktop, normal flow on mobile to respect mobile sticky cap) */}
      <header className="relative z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm md:sticky md:top-0 dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6 md:gap-8">
          <a
            href="#ozet"
            className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
          >
            <img
              src="/pwa-192x192.png"
              alt="Varlık Pusula"
              className="h-8 w-8 rounded-lg object-cover shadow-xs"
              referrerPolicy="no-referrer"
            />
            <span>Varlık Pusula</span>
          </a>

          <nav className="hidden items-center gap-5 text-sm font-medium text-slate-600 md:flex lg:gap-7 dark:text-slate-300">
            <a
              href="#ozet"
              className="hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0 dark:hover:text-white"
            >
              Genel Bakış
            </a>
            <a
              href="#cuzdan"
              className="hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0 dark:hover:text-white"
            >
              Cüzdanlar
            </a>
            <a
              href="#grafik"
              className="hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0 dark:hover:text-white"
            >
              Grafik Analiz
            </a>
            <a
              href="#piyasalar"
              className="hover:text-slate-900 hover:underline hover:underline-offset-4 whitespace-nowrap shrink-0 dark:hover:text-white"
            >
              Piyasalar
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => fetchMarkets(true)}
              disabled={marketsLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0 sm:px-4 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${marketsLoading ? 'animate-spin' : ''}`}
              />
              Canlı Verileri Yenile
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 pb-24 pt-5 sm:px-6 md:py-6">
        {/* Workspace Metadata & Utility Toolbar */}
        <div
          id="ozet"
          className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
        >
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Varlık Pusula — BIST, Döviz &amp; Altın Portföy Takip
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              <span>Aktif görünüm: {activeWalletLabel}</span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span>
                {lastUpdated
                  ? `Son güncelleme: ${new Date(lastUpdated).toLocaleTimeString('tr-TR', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}`
                  : 'Canlı veriler yükleniyor'}
              </span>
              {sources.length > 0 && (
                <>
                  <span className="mx-2" aria-hidden="true">
                    ·
                  </span>
                  <span>Kaynaklar: {sources.join(' · ')}</span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Clear Gündüz / Gece Color Mode Switch */}
            <div
              className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900"
              role="group"
              aria-label="Renk Modu"
            >
              <button
                type="button"
                onClick={() => setDarkMode(false)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  !darkMode
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                Gündüz
              </button>
              <button
                type="button"
                onClick={() => setDarkMode(true)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  darkMode
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Gece
              </button>
            </div>

            <PWAInstallButton />
            <button
              type="button"
              onClick={handleExportJson}
              disabled={transactions.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Yedek İndir
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Upload className="h-3.5 w-3.5" />
              Yedek Yükle
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportJson}
              className="hidden"
            />
          </div>
        </div>

        {marketsError && (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <span>{marketsError}</span>
            <button
              type="button"
              onClick={() => fetchMarkets(true)}
              className="font-semibold underline underline-offset-2"
            >
              Tekrar Dene
            </button>
          </div>
        )}

        {/* Genel Bakış (Always shown on tablet/desktop; shown on mobile when overview tab active) */}
        <div
          className={
            mobileTab === 'overview' ? 'space-y-6' : 'hidden space-y-6 md:block'
          }
        >
          {/* 4-Column KPI Summary Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Toplam Portföy Değeri ({valuationMode === 'buy' ? 'Alış Bazlı' : 'Satış Bazlı'})
              </div>
              <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {formatTRY(summary.totalMarketValue)}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {activeWalletLabel} · {holdings.length} pozisyon
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Toplam Yatırılan Maliyet
              </div>
              <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {formatTRY(summary.totalCost)}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Ağırlıklı ortalama maliyet toplamı
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Toplam Kâr / Zarar Oranı
              </div>
              <div
                className={`mt-1.5 flex items-baseline gap-2 font-mono text-2xl font-bold tabular-nums ${
                  isTotalProfit
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                <span>
                  {isTotalProfit ? '+' : ''}
                  {formatTRY(summary.totalUnrealizedPnl)}
                </span>
              </div>
              <div
                className={`mt-1 inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums ${
                  isTotalProfit
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {isTotalProfit ? (
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {formatPercent(summary.totalUnrealizedPnlPct)} ·{' '}
                  {isTotalProfit ? 'Net Kâr' : 'Net Zarar'}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Günlük Portföy Değişimi
              </div>
              <div
                className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
                  isDailyProfit
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {isDailyProfit ? '+' : ''}
                {formatTRY(summary.dailyChangeTry)}
              </div>
              <div className="mt-1 flex items-center justify-between text-xs">
                <span
                  className={`inline-flex items-center gap-1 font-mono font-semibold tabular-nums ${
                    isDailyProfit
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {formatPercent(summary.dailyChangePct)} (Bugün)
                </span>
                {summary.totalRealizedPnl !== 0 && (
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    Realize: {formatTRY(summary.totalRealizedPnl)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Live Market Reference Strip */}
          {pulseItems.length > 0 && (
            <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-4 lg:grid-cols-7 lg:divide-x lg:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {pulseItems.map((item) => {
                const up = item.changePct >= 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setModalState({ asset: item, type: 'BUY' })}
                    className="px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                        {item.symbol}
                      </span>
                      <span
                        className={`font-mono text-[11px] font-semibold tabular-nums ${
                          up
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {formatPercent(item.changePct)}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatTRY(item.sellPrice)}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      Alış: {formatTRY(item.buyPrice)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Named Wallets & In-Wallet Filtered Ledger */}
        <div className={mobileTab === 'wallet' ? 'block' : 'hidden md:block'}>
          <WalletSection
            wallets={wallets}
            activeWalletId={activeWalletId}
            onSelectWallet={setActiveWalletId}
            onCreateWallet={handleCreateWallet}
            onRenameWallet={handleRenameWallet}
            onDeleteWallet={handleDeleteWallet}
            holdings={holdings}
            assetsMap={assetsMap}
            valuationMode={valuationMode}
            onValuationModeChange={setValuationMode}
            onOpenTransaction={(asset, type) => setModalState({ asset, type })}
            onDeleteTransaction={handleDeleteTransaction}
            onLoadSamplePortfolio={handleLoadSample}
            onJumpToMarkets={() => {
              setMobileTab('markets');
              setTimeout(() => {
                document.getElementById('piyasalar')?.scrollIntoView({ behavior: 'smooth' });
              }, 50);
            }}
            onClearWallet={handleClearWallet}
          />
        </div>

        {/* Charts & Allocation Grid */}
        <div
          className={
            mobileTab === 'charts'
              ? 'grid grid-cols-1 gap-6 lg:grid-cols-12'
              : 'hidden grid-cols-1 gap-6 md:grid lg:grid-cols-12'
          }
        >
          <div className="lg:col-span-8">
            <PortfolioChart
              series={chartSeries}
              range={chartRange}
              onRangeChange={setChartRange}
              chartMode={chartMode}
              onChartModeChange={setChartMode}
              loading={historyLoading}
              hasHoldings={holdings.length > 0}
            />
          </div>
          <div className="lg:col-span-4">
            <AllocationCard summary={summary} />
          </div>
        </div>

        {/* Interactive Market Catalog */}
        <div className={mobileTab === 'markets' ? 'block' : 'hidden md:block'}>
          <MarketCatalog
            assets={mergedAssets}
            loading={marketsLoading}
            walletQuantities={walletQuantities}
            onSelectAsset={(asset) => setModalState({ asset, type: 'BUY' })}
            onAddCustomStock={handleAddCustomStock}
          />
        </div>
      </main>

      <footer className="mt-8 hidden border-t border-slate-200 bg-white px-6 py-5 text-center text-xs text-slate-500 md:block dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Varlık Pusula — BIST, Döviz &amp; Altın Portföy Takip · Canlı veriler bilgilendirme amaçlıdır; portföy kayıtlarınız tarayıcınızda güvenle saklanır.
      </footer>

      {/* Mobile Bottom Tab Navigation Bar */}
      <nav
        aria-label="Mobil Alt Menü"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-sm md:hidden dark:border-slate-800 dark:bg-slate-900/95"
      >
        <div className="grid h-14 grid-cols-4">
          <button
            type="button"
            onClick={() => handleSelectMobileTab('overview')}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              mobileTab === 'overview'
                ? 'text-slate-900 dark:text-teal-400'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {mobileTab === 'overview' && (
              <span className="absolute top-0 h-0.5 w-10 rounded-full bg-slate-900 dark:bg-teal-400" />
            )}
            <LayoutGrid className="h-4 w-4" />
            <span>Genel Bakış</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectMobileTab('wallet')}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              mobileTab === 'wallet'
                ? 'text-slate-900 dark:text-teal-400'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {mobileTab === 'wallet' && (
              <span className="absolute top-0 h-0.5 w-10 rounded-full bg-slate-900 dark:bg-teal-400" />
            )}
            <Wallet className="h-4 w-4" />
            <span>Cüzdanlar</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectMobileTab('charts')}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              mobileTab === 'charts'
                ? 'text-slate-900 dark:text-teal-400'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {mobileTab === 'charts' && (
              <span className="absolute top-0 h-0.5 w-10 rounded-full bg-slate-900 dark:bg-teal-400" />
            )}
            <LineChart className="h-4 w-4" />
            <span>Grafik</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectMobileTab('markets')}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              mobileTab === 'markets'
                ? 'text-slate-900 dark:text-teal-400'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {mobileTab === 'markets' && (
              <span className="absolute top-0 h-0.5 w-10 rounded-full bg-slate-900 dark:bg-teal-400" />
            )}
            <Store className="h-4 w-4" />
            <span>Piyasalar</span>
          </button>
        </div>
      </nav>

      <TransactionModal
        asset={modalState.asset}
        wallets={wallets}
        defaultWalletId={
          activeWalletId === 'ALL' ? wallets[0]?.id ?? 'default-wallet' : activeWalletId
        }
        getHoldingForWallet={getHoldingForWallet}
        initialType={modalState.type}
        onClose={() => setModalState({ asset: null, type: 'BUY' })}
        onSubmit={handleTransactionSubmit}
      />
      <OfflineIndicator />
    </div>
  );
}
