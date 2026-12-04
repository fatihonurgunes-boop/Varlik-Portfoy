export type AssetCategory = 'bist' | 'gold' | 'silver' | 'forex';

export type GoldFilterGroup = 'all' | 'gram24' | 'gram22' | 'coin' | 'other';

export type TransactionType = 'BUY' | 'SELL';

export type ValuationMode = 'buy' | 'sell';

export type ChartRange = '1mo' | '3mo' | '1y';

export interface MarketAsset {
  id: string;
  symbol: string;
  name: string;
  category: AssetCategory;
  subCategory: string;
  unit: string;
  buyPrice: number;
  sellPrice: number;
  changePct: number;
  currency: 'TRY' | 'USD';
  usdPrice?: number;
  historyKey: string;
  historyMultiplier: number;
  source: string;
  updatedAt: string;
  isCustom?: boolean;
}

export interface WalletAccount {
  id: string;
  name: string;
  createdAt: string;
}

export interface PortfolioTransaction {
  id: string;
  walletId: string;
  assetId: string;
  symbol: string;
  name: string;
  category: AssetCategory;
  unit: string;
  type: TransactionType;
  quantity: number;
  unitPrice: number;
  date: string;
  note?: string;
  createdAt: string;
}

export interface WalletHolding {
  assetId: string;
  symbol: string;
  name: string;
  category: AssetCategory;
  unit: string;
  totalQuantity: number;
  avgCost: number;
  totalCost: number;
  realizedPnl: number;
  currentBuyPrice: number;
  currentSellPrice: number;
  marketValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  dailyChangeTry: number;
  dailyChangePct: number;
  walletBreakdown: Array<{ walletId: string; quantity: number }>;
  transactions: PortfolioTransaction[];
}

export interface PortfolioSummary {
  totalMarketValue: number;
  totalCost: number;
  totalUnrealizedPnl: number;
  totalUnrealizedPnlPct: number;
  totalRealizedPnl: number;
  dailyChangeTry: number;
  dailyChangePct: number;
  categoryBreakdown: Array<{
    category: AssetCategory;
    label: string;
    value: number;
    cost: number;
    pnl: number;
    pct: number;
  }>;
}

export interface HistoryPoint {
  date: string;
  close: number;
}

export interface MarketsResponse {
  assets: MarketAsset[];
  updatedAt: string;
  sources: string[];
  usdTry: number;
}
