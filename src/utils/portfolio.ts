import type {
  AssetCategory,
  HistoryPoint,
  MarketAsset,
  PortfolioSummary,
  PortfolioTransaction,
  ValuationMode,
  WalletHolding,
} from '../types/portfolio';

export const CATEGORY_LABELS: Record<AssetCategory, string> = {
  bist: 'BIST Hisseleri',
  gold: 'Altın Çeşitleri',
  silver: 'Gümüş & Madenler',
  forex: 'Döviz Kurları',
};

export function computeHoldings(
  transactions: PortfolioTransaction[],
  assetsMap: Map<string, MarketAsset>,
  valuationMode: ValuationMode,
): { holdings: WalletHolding[]; summary: PortfolioSummary } {
  const grouped = new Map<string, PortfolioTransaction[]>();
  const sorted = [...transactions].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    return dateCmp !== 0 ? dateCmp : a.createdAt.localeCompare(b.createdAt);
  });

  for (const tx of sorted) {
    const list = grouped.get(tx.assetId) ?? [];
    list.push(tx);
    grouped.set(tx.assetId, list);
  }

  const holdings: WalletHolding[] = [];
  let totalMarketValue = 0;
  let totalCost = 0;
  let totalRealizedPnl = 0;
  let totalDailyChangeTry = 0;

  const categoryTotals: Record<AssetCategory, { value: number; cost: number }> = {
    bist: { value: 0, cost: 0 },
    gold: { value: 0, cost: 0 },
    silver: { value: 0, cost: 0 },
    forex: { value: 0, cost: 0 },
  };

  for (const [assetId, txs] of grouped.entries()) {
    let qty = 0;
    let cost = 0;
    let avgCost = 0;
    let realizedPnl = 0;
    const qtyByWallet = new Map<string, number>();

    for (const tx of txs) {
      const wId = tx.walletId || 'default-wallet';
      const wQty = qtyByWallet.get(wId) ?? 0;
      if (tx.type === 'BUY') {
        cost += tx.quantity * tx.unitPrice;
        qty += tx.quantity;
        avgCost = qty > 0 ? cost / qty : 0;
        qtyByWallet.set(wId, wQty + tx.quantity);
      } else {
        const sellQty = Math.min(tx.quantity, qty);
        const removedCost = sellQty * avgCost;
        realizedPnl += sellQty * tx.unitPrice - removedCost;
        qty = Math.max(0, qty - sellQty);
        cost = Math.max(0, cost - removedCost);
        qtyByWallet.set(wId, Math.max(0, wQty - sellQty));
        if (qty < 1e-8) {
          qty = 0;
          cost = 0;
          avgCost = 0;
        }
      }
    }

    totalRealizedPnl += realizedPnl;
    if (qty <= 0) continue;

    const walletBreakdown = Array.from(qtyByWallet.entries())
      .filter(([, q]) => q > 1e-8)
      .map(([walletId, quantity]) => ({ walletId, quantity }));

    const latestTx = txs[txs.length - 1];
    const live = assetsMap.get(assetId);

    const currentBuyPrice = live?.buyPrice ?? latestTx.unitPrice;
    const currentSellPrice = live?.sellPrice ?? latestTx.unitPrice;
    const valuationPrice = valuationMode === 'buy' ? currentBuyPrice : currentSellPrice;
    const changePct = live?.changePct ?? 0;

    const marketValue = qty * valuationPrice;
    const unrealizedPnl = marketValue - cost;
    const unrealizedPnlPct = cost > 0 ? (unrealizedPnl / cost) * 100 : 0;
    const dailyChangeTry =
      changePct !== -100 ? marketValue - marketValue / (1 + changePct / 100) : 0;

    totalMarketValue += marketValue;
    totalCost += cost;
    totalDailyChangeTry += dailyChangeTry;

    const cat = live?.category ?? latestTx.category;
    categoryTotals[cat].value += marketValue;
    categoryTotals[cat].cost += cost;

    holdings.push({
      assetId,
      symbol: live?.symbol ?? latestTx.symbol,
      name: live?.name ?? latestTx.name,
      category: cat,
      unit: live?.unit ?? latestTx.unit,
      totalQuantity: qty,
      avgCost,
      totalCost: cost,
      realizedPnl,
      currentBuyPrice,
      currentSellPrice,
      marketValue,
      unrealizedPnl,
      unrealizedPnlPct,
      dailyChangeTry,
      dailyChangePct: changePct,
      walletBreakdown,
      transactions: [...txs].reverse(),
    });
  }

  holdings.sort((a, b) => b.marketValue - a.marketValue);

  const totalUnrealizedPnl = totalMarketValue - totalCost;
  const totalUnrealizedPnlPct = totalCost > 0 ? (totalUnrealizedPnl / totalCost) * 100 : 0;
  const prevTotalValue = totalMarketValue - totalDailyChangeTry;
  const dailyChangePct = prevTotalValue > 0 ? (totalDailyChangeTry / prevTotalValue) * 100 : 0;

  const categoryBreakdown = (Object.keys(categoryTotals) as AssetCategory[])
    .map((cat) => {
      const val = categoryTotals[cat].value;
      const cst = categoryTotals[cat].cost;
      return {
        category: cat,
        label: CATEGORY_LABELS[cat],
        value: val,
        cost: cst,
        pnl: val - cst,
        pct: totalMarketValue > 0 ? (val / totalMarketValue) * 100 : 0,
      };
    })
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value);

  return {
    holdings,
    summary: {
      totalMarketValue,
      totalCost,
      totalUnrealizedPnl,
      totalUnrealizedPnlPct,
      totalRealizedPnl,
      dailyChangeTry: totalDailyChangeTry,
      dailyChangePct,
      categoryBreakdown,
    },
  };
}

export interface PortfolioChartPoint {
  date: string;
  value: number;
  cost: number;
  pnl: number;
  pnlPct: number;
}

export function buildPortfolioChartSeries(
  holdings: WalletHolding[],
  transactions: PortfolioTransaction[],
  assetsMap: Map<string, MarketAsset>,
  historySeries: Record<string, HistoryPoint[]>,
  mode: 'holdings' | 'ledger',
  valuationMode: ValuationMode,
): PortfolioChartPoint[] {
  if (holdings.length === 0 && transactions.length === 0) return [];

  // Collect all unique sorted dates from fetched history
  const dateSet = new Set<string>();
  for (const h of holdings) {
    const live = assetsMap.get(h.assetId);
    const key = live?.historyKey;
    if (key && historySeries[key]) {
      for (const pt of historySeries[key]) {
        dateSet.add(pt.date);
      }
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  dateSet.add(today);

  const sortedDates = Array.from(dateSet).sort();
  if (sortedDates.length === 0) return [];

  // Build quick price lookup per historyKey with forward-fill
  const priceLookup = new Map<string, Map<string, number>>();
  for (const [key, points] of Object.entries(historySeries)) {
    const rawMap = new Map<string, number>();
    for (const p of points) rawMap.set(p.date, p.close);

    const filled = new Map<string, number>();
    let lastKnown = points[0]?.close ?? 0;
    for (const d of sortedDates) {
      if (rawMap.has(d)) lastKnown = rawMap.get(d)!;
      if (lastKnown > 0) filled.set(d, lastKnown);
    }
    priceLookup.set(key, filled);
  }

  const sortedTxs = [...transactions].sort((a, b) => a.date.localeCompare(b.date));

  return sortedDates.map((date) => {
    let dayValue = 0;
    let dayCost = 0;

    if (mode === 'holdings') {
      for (const h of holdings) {
        const live = assetsMap.get(h.assetId);
        const livePrice =
          valuationMode === 'buy' ? h.currentBuyPrice : h.currentSellPrice;

        let unitPrice = livePrice;
        if (date !== today && live?.historyKey) {
          const histVal = priceLookup.get(live.historyKey)?.get(date);
          if (histVal && histVal > 0) {
            // Calibrate historical series proportionally to current live market price
            // so 0.25g, 0.50g, Çeyrek, 22 Ayar, and BIST spreads align seamlessly on today's anchor
            const seriesPoints = historySeries[live.historyKey];
            const lastHist = seriesPoints?.[seriesPoints.length - 1]?.close ?? histVal;
            if (lastHist > 0) {
              unitPrice = (histVal / lastHist) * livePrice;
            } else {
              unitPrice = histVal * (live.historyMultiplier || 1);
            }
          }
        }

        dayValue += h.totalQuantity * unitPrice;
        dayCost += h.totalCost;
      }
    } else {
      // Replay transactions up to `date`
      const qtyMap = new Map<string, { qty: number; cost: number; avg: number; lastPrice: number; cat: AssetCategory }>();
      for (const tx of sortedTxs) {
        if (tx.date > date) break;
        const curr = qtyMap.get(tx.assetId) ?? {
          qty: 0,
          cost: 0,
          avg: 0,
          lastPrice: tx.unitPrice,
          cat: tx.category,
        };
        if (tx.type === 'BUY') {
          curr.cost += tx.quantity * tx.unitPrice;
          curr.qty += tx.quantity;
          curr.avg = curr.qty > 0 ? curr.cost / curr.qty : 0;
        } else {
          const sq = Math.min(tx.quantity, curr.qty);
          curr.cost = Math.max(0, curr.cost - sq * curr.avg);
          curr.qty = Math.max(0, curr.qty - sq);
        }
        curr.lastPrice = tx.unitPrice;
        qtyMap.set(tx.assetId, curr);
      }

      for (const [assetId, pos] of qtyMap.entries()) {
        if (pos.qty <= 0) continue;
        const live = assetsMap.get(assetId);
        const livePrice = live
          ? valuationMode === 'buy'
            ? live.buyPrice
            : live.sellPrice
          : pos.lastPrice;

        let unitPrice = livePrice;
        if (date !== today && live?.historyKey) {
          const histVal = priceLookup.get(live.historyKey)?.get(date);
          const seriesPoints = historySeries[live.historyKey];
          const lastHist = seriesPoints?.[seriesPoints.length - 1]?.close ?? histVal;
          if (histVal && lastHist && lastHist > 0) {
            unitPrice = (histVal / lastHist) * livePrice;
          }
        }
        dayValue += pos.qty * unitPrice;
        dayCost += pos.cost;
      }
    }

    const pnl = dayValue - dayCost;
    const pnlPct = dayCost > 0 ? (pnl / dayCost) * 100 : 0;
    return {
      date,
      value: Number(dayValue.toFixed(2)),
      cost: Number(dayCost.toFixed(2)),
      pnl: Number(pnl.toFixed(2)),
      pnlPct: Number(pnlPct.toFixed(2)),
    };
  });
}

export function buildSampleTransactions(
  assets: MarketAsset[],
  walletId = 'default-wallet',
): PortfolioTransaction[] {
  const findAsset = (id: string) => assets.find((a) => a.id === id);
  const now = new Date();
  const monthsAgo = (m: number) => {
    const d = new Date(now);
    d.setMonth(d.getMonth() - m);
    return d.toISOString().slice(0, 10);
  };

  const picks: Array<{ id: string; qty: number; discount: number; months: number; note: string }> = [
    { id: 'BIST_THYAO', qty: 120, discount: 0.88, months: 6, note: 'BIST uzun vade' },
    { id: 'BIST_ASELS', qty: 200, discount: 0.84, months: 4, note: 'Savunma hisse alımı' },
    { id: 'ALTIN_025', qty: 12, discount: 0.91, months: 5, note: '0,25 gr 24 ayar birikim' },
    { id: 'ALTIN_22_050', qty: 6, discount: 0.92, months: 3, note: '0,50 gr 22 ayar birikim' },
    { id: 'ALTIN_CEYREK', qty: 4, discount: 0.89, months: 7, note: 'Fiziki çeyrek' },
    { id: 'GUMUS_GRAM', qty: 350, discount: 0.86, months: 4, note: 'Gümüş pozisyonu' },
    { id: 'FX_USD', qty: 1200, discount: 0.94, months: 5, note: 'Döviz rezervi' },
    { id: 'FX_EUR', qty: 650, discount: 0.95, months: 2, note: 'Euro nakit' },
  ];

  const txs: PortfolioTransaction[] = [];
  for (const p of picks) {
    const asset = findAsset(p.id);
    if (!asset) continue;
    txs.push({
      id: `sample-${walletId}-${p.id}-${Date.now()}`,
      walletId,
      assetId: asset.id,
      symbol: asset.symbol,
      name: asset.name,
      category: asset.category,
      unit: asset.unit,
      type: 'BUY',
      quantity: p.qty,
      unitPrice: Number((asset.sellPrice * p.discount).toFixed(2)),
      date: monthsAgo(p.months),
      note: p.note,
      createdAt: new Date(Date.now() - p.months * 30 * 86400 * 1000).toISOString(),
    });
  }
  return txs;
}
