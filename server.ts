import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { MarketAsset, HistoryPoint } from './src/types/portfolio.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const BIST_PRESETS: Array<{ symbol: string; name: string; sector: string }> = [
  { symbol: 'THYAO', name: 'Türk Hava Yolları', sector: 'Ulaştırma' },
  { symbol: 'ASELS', name: 'Aselsan Elektronik', sector: 'Savunma' },
  { symbol: 'EREGL', name: 'Ereğli Demir Çelik', sector: 'Metal Ana' },
  { symbol: 'SISE', name: 'Türkiye Şişe ve Cam', sector: 'Holding & Cam' },
  { symbol: 'AKBNK', name: 'Akbank', sector: 'Bankacılık' },
  { symbol: 'GARAN', name: 'Garanti BBVA', sector: 'Bankacılık' },
  { symbol: 'YKBNK', name: 'Yapı Kredi Bankası', sector: 'Bankacılık' },
  { symbol: 'ISCTR', name: 'İş Bankası (C)', sector: 'Bankacılık' },
  { symbol: 'KCHOL', name: 'Koç Holding', sector: 'Holding' },
  { symbol: 'SAHOL', name: 'Sabancı Holding', sector: 'Holding' },
  { symbol: 'TUPRS', name: 'Tüpraş Petrol Rafinerileri', sector: 'Enerji' },
  { symbol: 'BIMAS', name: 'BİM Birleşik Mağazalar', sector: 'Perakende' },
  { symbol: 'MGROS', name: 'Migros Ticaret', sector: 'Perakende' },
  { symbol: 'FROTO', name: 'Ford Otosan', sector: 'Otomotiv' },
  { symbol: 'TOASO', name: 'Tofaş Oto Fabrikaları', sector: 'Otomotiv' },
  { symbol: 'PGSUS', name: 'Pegasus Hava Taşımacılığı', sector: 'Ulaştırma' },
  { symbol: 'TCELL', name: 'Turkcell İletişim', sector: 'Telekom' },
  { symbol: 'TTKOM', name: 'Türk Telekom', sector: 'Telekom' },
  { symbol: 'ASTOR', name: 'Astor Enerji', sector: 'Enerji Teknolojisi' },
  { symbol: 'KONTR', name: 'Kontrolmatik Teknoloji', sector: 'Teknoloji' },
  { symbol: 'ENKAI', name: 'Enka İnşaat', sector: 'İnşaat & Enerji' },
  { symbol: 'SASA', name: 'Sasa Polyester', sector: 'Kimya' },
  { symbol: 'ARCLK', name: 'Arçelik', sector: 'Dayanıklı Tüketim' },
  { symbol: 'TRALT', name: 'Türk Altın İşletmeleri', sector: 'Madencilik' },
];

const FOREX_LIST: Array<{ code: string; name: string }> = [
  { code: 'USD', name: 'ABD Doları' },
  { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'İngiliz Sterlini' },
  { code: 'CHF', name: 'İsviçre Frangı' },
  { code: 'JPY', name: 'Japon Yeni' },
  { code: 'CAD', name: 'Kanada Doları' },
  { code: 'AUD', name: 'Avustralya Doları' },
  { code: 'SAR', name: 'Suudi Riyali' },
  { code: 'NOK', name: 'Norveç Kronu' },
  { code: 'SEK', name: 'İsveç Kronu' },
  { code: 'DKK', name: 'Danimarka Kronu' },
  { code: 'CNY', name: 'Çin Yuanı' },
];

function parseTrNumber(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  if (typeof raw !== 'string') return 0;
  const cleaned = raw
    .replace(/[$€₺%\s]/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function parseTruncgilJson(rawText: string): Record<string, any> | null {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('{')) return null;

  const candidates = [trimmed];
  if (!trimmed.endsWith('}')) {
    candidates.push(`${trimmed}}`);
  }

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as Record<string, any>;
    } catch {
      // try next candidate
    }
  }

  // Recover up to last complete object entry if truncated mid-entry
  const lastBrace = trimmed.lastIndexOf('},');
  if (lastBrace > 0) {
    try {
      return JSON.parse(`${trimmed.slice(0, lastBrace + 1)}}`) as Record<string, any>;
    } catch {
      return null;
    }
  }
  return null;
}

async function fetchWithTimeout(url: string, timeoutMs = 6000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
        Accept: 'application/json, text/xml, */*',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

interface YahooQuote {
  symbol: string;
  price: number;
  prevClose: number;
  changePct: number;
  bid?: number;
  ask?: number;
  longName?: string;
}

async function fetchYahooQuote(yahooSymbol: string): Promise<YahooQuote | null> {
  const safeSym = encodeURIComponent(yahooSymbol);
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  for (const host of hosts) {
    try {
      const res = await fetchWithTimeout(
        `https://${host}/v8/finance/chart/${safeSym}?interval=1d&range=5d`,
        6000,
      );
      if (!res.ok) continue;
      const data = (await res.json()) as any;
      const result = data?.chart?.result?.[0];
      const meta = result?.meta;
      if (!meta) continue;

      const closes: number[] = (result?.indicators?.quote?.[0]?.close ?? []).filter(
        (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v),
      );
      const price =
        typeof meta.regularMarketPrice === 'number'
          ? meta.regularMarketPrice
          : closes[closes.length - 1] ?? 0;
      const prevClose =
        typeof meta.chartPreviousClose === 'number'
          ? meta.chartPreviousClose
          : typeof meta.previousClose === 'number'
            ? meta.previousClose
            : closes.length > 1
              ? closes[closes.length - 2]
              : price;

      if (!price || price <= 0) continue;
      const changePct = prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0;

      return {
        symbol: yahooSymbol,
        price,
        prevClose,
        changePct,
        bid: typeof meta.bid === 'number' && meta.bid > 0 ? meta.bid : undefined,
        ask: typeof meta.ask === 'number' && meta.ask > 0 ? meta.ask : undefined,
        longName: typeof meta.longName === 'string' ? meta.longName : meta.shortName,
      };
    } catch {
      // try next Yahoo host
    }
  }
  return null;
}

async function fetchTradingViewBistBatch(
  tvSymbols: string[],
): Promise<Map<string, YahooQuote>> {
  const map = new Map<string, YahooQuote>();
  if (tvSymbols.length === 0) return map;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    let res: Response;
    try {
      res = await fetch('https://scanner.tradingview.com/turkey/scan', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
        },
        body: JSON.stringify({
          symbols: { tickers: tvSymbols.map((s) => `BIST:${s}`) },
          columns: ['name', 'description', 'close', 'change', 'bid', 'ask'],
        }),
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) return map;
    const data = (await res.json()) as any;
    const rows = Array.isArray(data?.data) ? data.data : [];
    for (const item of rows) {
      const fullSym = typeof item?.s === 'string' ? item.s : '';
      const tvSym = fullSym.replace(/^BIST:/i, '');
      const row = item?.d;
      if (!tvSym || !Array.isArray(row)) continue;
      const price = typeof row[2] === 'number' ? row[2] : 0;
      const changePct = typeof row[3] === 'number' ? row[3] : 0;
      const bid = typeof row[4] === 'number' && row[4] > 0 ? row[4] : undefined;
      const ask = typeof row[5] === 'number' && row[5] > 0 ? row[5] : undefined;
      if (price <= 0) continue;
      const prevClose = changePct !== -100 ? price / (1 + changePct / 100) : price;
      map.set(tvSym, {
        symbol: tvSym,
        price,
        prevClose,
        changePct,
        bid,
        ask,
        longName: typeof row[1] === 'string' ? row[1] : tvSym,
      });
    }
  } catch {
    // ignore batch failure
  }
  return map;
}

async function fetchTradingViewBistQuote(tvSymbol: string): Promise<YahooQuote | null> {
  const map = await fetchTradingViewBistBatch([tvSymbol]);
  return map.get(tvSymbol) ?? null;
}

async function fetchYahooHistory(
  yahooSymbol: string,
  range: '1mo' | '3mo' | '1y',
): Promise<HistoryPoint[]> {
  try {
    const safeSym = encodeURIComponent(yahooSymbol);
    const interval = range === '1y' ? '1wk' : '1d';
    const res = await fetchWithTimeout(
      `https://query1.finance.yahoo.com/v8/finance/chart/${safeSym}?interval=${interval}&range=${range}`,
      7000,
    );
    if (!res.ok) return [];
    const data = (await res.json()) as any;
    const result = data?.chart?.result?.[0];
    const timestamps: number[] = result?.timestamp ?? [];
    const closes: Array<number | null> = result?.indicators?.quote?.[0]?.close ?? [];
    const points: HistoryPoint[] = [];

    for (let i = 0; i < timestamps.length; i++) {
      const ts = timestamps[i];
      const close = closes[i];
      if (typeof ts === 'number' && typeof close === 'number' && Number.isFinite(close) && close > 0) {
        const date = new Date(ts * 1000).toISOString().slice(0, 10);
        points.push({ date, close });
      }
    }
    return points;
  } catch {
    return [];
  }
}

async function fetchTcmbRates(): Promise<Record<string, { buy: number; sell: number }>> {
  const rates: Record<string, { buy: number; sell: number }> = {};
  try {
    const res = await fetchWithTimeout('https://www.tcmb.gov.tr/kurlar/today.xml', 6000);
    if (!res.ok) return rates;
    const xml = await res.text();
    const blocks = xml.match(/<Currency[^>]*Code="([A-Z]{3})"[^>]*>[\s\S]*?<\/Currency>/g) ?? [];
    for (const block of blocks) {
      const codeMatch = block.match(/Code="([A-Z]{3})"/);
      const unitMatch = block.match(/<Unit>(\d+)<\/Unit>/);
      const buyMatch = block.match(/<ForexBuying>([\d.]+)<\/ForexBuying>/);
      const sellMatch = block.match(/<ForexSelling>([\d.]+)<\/ForexSelling>/);
      if (codeMatch && buyMatch && sellMatch) {
        const code = codeMatch[1];
        const unit = unitMatch ? Number(unitMatch[1]) || 1 : 1;
        const buy = Number.parseFloat(buyMatch[1]) / unit;
        const sell = Number.parseFloat(sellMatch[1]) / unit;
        if (buy > 0 && sell > 0) {
          rates[code] = { buy, sell };
        }
      }
    }
  } catch {
    // ignore TCMB failure
  }
  return rates;
}

interface CachedMarkets {
  timestamp: number;
  assets: MarketAsset[];
  updatedAt: string;
  sources: string[];
  usdTry: number;
}

let marketsCache: CachedMarkets | null = null;
const CACHE_TTL_MS = 45_000;

async function buildLiveMarkets(forceRefresh = false): Promise<CachedMarkets> {
  if (!forceRefresh && marketsCache && Date.now() - marketsCache.timestamp < CACHE_TTL_MS) {
    return marketsCache;
  }

  const nowIso = new Date().toISOString();
  const sources: string[] = [];

  const [truncgilRaw, tcmbRates, usdQuote, goldOzQuote, silverOzQuote, tvBatch] =
    await Promise.all([
      fetchWithTimeout('https://finans.truncgil.com/today.json', 6000)
        .then((r) => (r.ok ? r.text() : ''))
        .catch(() => ''),
      fetchTcmbRates(),
      fetchYahooQuote('USDTRY=X'),
      fetchYahooQuote('GC=F'),
      fetchYahooQuote('SI=F'),
      fetchTradingViewBistBatch(['ALTIN', ...BIST_PRESETS.map((b) => b.symbol)]),
    ]);

  const altinS1Quote = tvBatch.get('ALTIN') ?? null;
  const bistResults = await Promise.all(
    BIST_PRESETS.map(async (item) => {
      const tvQuote = tvBatch.get(item.symbol) ?? null;
      if (tvQuote) {
        return {
          preset: item,
          quote: tvQuote,
          provider: 'TradingView (BIST)',
        };
      }
      const yahooQuote = await fetchYahooQuote(`${item.symbol}.IS`);
      return {
        preset: item,
        quote: yahooQuote,
        provider: 'Yahoo Finance (BIST)',
      };
    }),
  );

  const truncgil = truncgilRaw ? parseTruncgilJson(truncgilRaw) : null;
  if (truncgil) sources.push('Truncgil Finans');
  if (Object.keys(tcmbRates).length > 0) sources.push('TCMB Kurlar');
  if (tvBatch.size > 0) sources.push('TradingView (BIST)');
  if (
    bistResults.some((b) => b.quote !== null && b.provider === 'Yahoo Finance (BIST)') ||
    goldOzQuote ||
    usdQuote
  ) {
    sources.push('Yahoo Finance');
  }

  const assets: MarketAsset[] = [];

  // Determine USD/TRY baseline
  const truncgilUsd = truncgil?.USD;
  const usdBuy =
    (truncgilUsd ? parseTrNumber(truncgilUsd.Alış) : 0) ||
    tcmbRates.USD?.buy ||
    usdQuote?.price ||
    0;
  const usdSell =
    (truncgilUsd ? parseTrNumber(truncgilUsd.Satış) : 0) ||
    tcmbRates.USD?.sell ||
    (usdBuy > 0 ? usdBuy * 1.002 : 0);

  // 1. FOREX ASSETS
  for (const fx of FOREX_LIST) {
    const tItem = truncgil?.[fx.code];
    const tcmbItem = tcmbRates[fx.code];
    let buy = tItem ? parseTrNumber(tItem.Alış) : 0;
    let sell = tItem ? parseTrNumber(tItem.Satış) : 0;
    let changePct = tItem ? parseTrNumber(tItem.Değişim) : 0;
    let sourceLabel = 'Truncgil Finans';

    if ((!buy || !sell) && tcmbItem) {
      buy = tcmbItem.buy;
      sell = tcmbItem.sell;
      sourceLabel = 'TCMB Resmi Kur';
    }

    if ((!buy || !sell) && fx.code === 'USD' && usdQuote) {
      buy = usdQuote.price * 0.999;
      sell = usdQuote.price * 1.001;
      changePct = usdQuote.changePct;
      sourceLabel = 'Yahoo Finance';
    }

    if (buy > 0 && sell > 0) {
      assets.push({
        id: `FX_${fx.code}`,
        symbol: `${fx.code}/TRY`,
        name: fx.name,
        category: 'forex',
        subCategory: 'Döviz Kuru',
        unit: fx.code,
        buyPrice: Number(buy.toFixed(4)),
        sellPrice: Number(sell.toFixed(4)),
        changePct: Number(changePct.toFixed(2)),
        currency: 'TRY',
        historyKey: fx.code === 'USD' ? 'USDTRY=X' : `${fx.code}TRY=X`,
        historyMultiplier: 1,
        source: sourceLabel,
        updatedAt: truncgil?.Update_Date || nowIso,
      });
    }
  }

  // 2. GOLD & PRECIOUS METALS (including 0.25g, 0.50g and all Turkish gold types)
  const fallbackGramGold =
    goldOzQuote && usdBuy > 0 ? (goldOzQuote.price * usdBuy) / 31.1034768 : 0;
  const fallbackGramSilver =
    silverOzQuote && usdBuy > 0 ? (silverOzQuote.price * usdBuy) / 31.1034768 : 0;

  const readGold = (key: string, fallbackBuy: number, fallbackSell: number, fallbackChange: number) => {
    const entry = truncgil?.[key];
    if (entry) {
      const b = parseTrNumber(entry.Alış);
      const s = parseTrNumber(entry.Satış);
      const c = parseTrNumber(entry.Değişim);
      if (b > 0 && s > 0) {
        return { buy: b, sell: s, changePct: c, src: 'Truncgil / Kapalıçarşı' };
      }
    }
    return { buy: fallbackBuy, sell: fallbackSell, changePct: fallbackChange, src: 'Piyasa Hesaplama' };
  };

  const gramGold = readGold(
    'gram-altin',
    fallbackGramGold * 0.998,
    fallbackGramGold * 1.002,
    goldOzQuote?.changePct ?? 0,
  );
  const gramHas = readGold(
    'gram-has-altin',
    gramGold.buy * 0.995,
    gramGold.sell * 0.995,
    gramGold.changePct,
  );
  const bilezik22 = readGold(
    '22-ayar-bilezik',
    gramHas.buy * 0.916,
    gramHas.sell * 0.96,
    gramGold.changePct,
  );
  const ayar18 = readGold(
    '18-ayar-altin',
    gramHas.buy * 0.72,
    gramHas.sell * 0.82,
    gramGold.changePct,
  );
  const ayar14 = readGold(
    '14-ayar-altin',
    gramHas.buy * 0.56,
    gramHas.sell * 0.75,
    gramGold.changePct,
  );
  const ceyrek = readGold(
    'ceyrek-altin',
    gramHas.buy * 1.63,
    gramHas.sell * 1.68,
    gramGold.changePct,
  );
  const yarim = readGold(
    'yarim-altin',
    ceyrek.buy * 2,
    ceyrek.sell * 2,
    gramGold.changePct,
  );
  const tam = readGold(
    'tam-altin',
    ceyrek.buy * 4,
    ceyrek.sell * 4,
    gramGold.changePct,
  );
  const cumhuriyet = readGold(
    'cumhuriyet-altini',
    gramHas.buy * 6.8,
    gramHas.sell * 6.88,
    gramGold.changePct,
  );
  const ata = readGold(
    'ata-altin',
    cumhuriyet.buy,
    cumhuriyet.sell,
    gramGold.changePct,
  );
  const resat = readGold(
    'resat-altin',
    cumhuriyet.buy,
    cumhuriyet.sell,
    gramGold.changePct,
  );
  const hamit = readGold(
    'hamit-altin',
    cumhuriyet.buy,
    cumhuriyet.sell,
    gramGold.changePct,
  );
  const gremse = readGold(
    'gremse-altin',
    ceyrek.buy * 10,
    ceyrek.sell * 10,
    gramGold.changePct,
  );
  const ikibucuk = readGold(
    'ikibucuk-altin',
    ceyrek.buy * 10,
    ceyrek.sell * 10,
    gramGold.changePct,
  );
  const besli = readGold(
    'besli-altin',
    cumhuriyet.buy * 5,
    cumhuriyet.sell * 5,
    gramGold.changePct,
  );

  const onsEntry = truncgil?.ons;
  const onsUsdBuy = onsEntry ? parseTrNumber(onsEntry.Alış) : goldOzQuote?.price ?? 0;
  const onsUsdSell = onsEntry ? parseTrNumber(onsEntry.Satış) : (goldOzQuote?.price ?? 0) * 1.0005;
  const onsChange = onsEntry ? parseTrNumber(onsEntry.Değişim) : goldOzQuote?.changePct ?? 0;

  const goldCatalog: Array<Omit<MarketAsset, 'updatedAt'>> = [
    {
      id: 'ALTIN_025',
      symbol: '0.25 GR 24K',
      name: '0,25 Gram Altın (24 Ayar)',
      category: 'gold',
      subCategory: '24 Ayar Altın',
      unit: 'Adet',
      buyPrice: Number((gramGold.buy * 0.25).toFixed(2)),
      sellPrice: Number((gramGold.sell * 0.25).toFixed(2)),
      changePct: Number(gramGold.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 0.25,
      source: gramGold.src,
    },
    {
      id: 'ALTIN_050',
      symbol: '0.50 GR 24K',
      name: '0,50 Gram Altın (24 Ayar)',
      category: 'gold',
      subCategory: '24 Ayar Altın',
      unit: 'Adet',
      buyPrice: Number((gramGold.buy * 0.5).toFixed(2)),
      sellPrice: Number((gramGold.sell * 0.5).toFixed(2)),
      changePct: Number(gramGold.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 0.5,
      source: gramGold.src,
    },
    {
      id: 'ALTIN_1G',
      symbol: '1 GR 24K',
      name: '1 Gram Altın (24 Ayar)',
      category: 'gold',
      subCategory: '24 Ayar Altın',
      unit: 'Gram',
      buyPrice: Number(gramGold.buy.toFixed(2)),
      sellPrice: Number(gramGold.sell.toFixed(2)),
      changePct: Number(gramGold.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 1,
      source: gramGold.src,
    },
    {
      id: 'ALTIN_2_5G',
      symbol: '2.5 GR 24K',
      name: '2,5 Gram Altın (24 Ayar)',
      category: 'gold',
      subCategory: '24 Ayar Altın',
      unit: 'Adet',
      buyPrice: Number((gramGold.buy * 2.5).toFixed(2)),
      sellPrice: Number((gramGold.sell * 2.5).toFixed(2)),
      changePct: Number(gramGold.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 2.5,
      source: gramGold.src,
    },
    {
      id: 'ALTIN_5G',
      symbol: '5 GR 24K',
      name: '5 Gram Altın (24 Ayar)',
      category: 'gold',
      subCategory: '24 Ayar Altın',
      unit: 'Adet',
      buyPrice: Number((gramGold.buy * 5).toFixed(2)),
      sellPrice: Number((gramGold.sell * 5).toFixed(2)),
      changePct: Number(gramGold.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 5,
      source: gramGold.src,
    },
    {
      id: 'ALTIN_10G',
      symbol: '10 GR 24K',
      name: '10 Gram Altın (24 Ayar)',
      category: 'gold',
      subCategory: '24 Ayar Altın',
      unit: 'Adet',
      buyPrice: Number((gramGold.buy * 10).toFixed(2)),
      sellPrice: Number((gramGold.sell * 10).toFixed(2)),
      changePct: Number(gramGold.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 10,
      source: gramGold.src,
    },
    {
      id: 'ALTIN_22_025',
      symbol: '0.25 GR 22K',
      name: '0,25 Gram Altın (22 Ayar)',
      category: 'gold',
      subCategory: '22 Ayar Altın',
      unit: 'Adet',
      buyPrice: Number((bilezik22.buy * 0.25).toFixed(2)),
      sellPrice: Number((bilezik22.sell * 0.25).toFixed(2)),
      changePct: Number(bilezik22.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 0.229,
      source: bilezik22.src,
    },
    {
      id: 'ALTIN_22_050',
      symbol: '0.50 GR 22K',
      name: '0,50 Gram Altın (22 Ayar)',
      category: 'gold',
      subCategory: '22 Ayar Altın',
      unit: 'Adet',
      buyPrice: Number((bilezik22.buy * 0.5).toFixed(2)),
      sellPrice: Number((bilezik22.sell * 0.5).toFixed(2)),
      changePct: Number(bilezik22.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 0.458,
      source: bilezik22.src,
    },
    {
      id: 'ALTIN_22_1G',
      symbol: '1 GR 22K',
      name: '1 Gram Altın (22 Ayar)',
      category: 'gold',
      subCategory: '22 Ayar Altın',
      unit: 'Gram',
      buyPrice: Number(bilezik22.buy.toFixed(2)),
      sellPrice: Number(bilezik22.sell.toFixed(2)),
      changePct: Number(bilezik22.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 0.916,
      source: bilezik22.src,
    },
    {
      id: 'ALTIN_22_2_5G',
      symbol: '2.5 GR 22K',
      name: '2,5 Gram Altın (22 Ayar)',
      category: 'gold',
      subCategory: '22 Ayar Altın',
      unit: 'Adet',
      buyPrice: Number((bilezik22.buy * 2.5).toFixed(2)),
      sellPrice: Number((bilezik22.sell * 2.5).toFixed(2)),
      changePct: Number(bilezik22.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 2.29,
      source: bilezik22.src,
    },
    {
      id: 'ALTIN_22_5G',
      symbol: '5 GR 22K',
      name: '5 Gram Altın (22 Ayar)',
      category: 'gold',
      subCategory: '22 Ayar Altın',
      unit: 'Adet',
      buyPrice: Number((bilezik22.buy * 5).toFixed(2)),
      sellPrice: Number((bilezik22.sell * 5).toFixed(2)),
      changePct: Number(bilezik22.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 4.58,
      source: bilezik22.src,
    },
    {
      id: 'ALTIN_22G',
      symbol: '22 AYAR',
      name: '22 Ayar Bilezik (Gram)',
      category: 'gold',
      subCategory: '22 Ayar Altın',
      unit: 'Gram',
      buyPrice: Number(bilezik22.buy.toFixed(2)),
      sellPrice: Number(bilezik22.sell.toFixed(2)),
      changePct: Number(bilezik22.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 0.916,
      source: bilezik22.src,
    },
    {
      id: 'ALTIN_HAS',
      symbol: 'HAS',
      name: 'Has Altın (0,995 Gram)',
      category: 'gold',
      subCategory: 'Ayar Altın',
      unit: 'Gram',
      buyPrice: Number(gramHas.buy.toFixed(2)),
      sellPrice: Number(gramHas.sell.toFixed(2)),
      changePct: Number(gramHas.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 0.995,
      source: gramHas.src,
    },
    {
      id: 'ALTIN_18G',
      symbol: '18 AYAR',
      name: '18 Ayar Altın (Gram)',
      category: 'gold',
      subCategory: 'Ayar Altın',
      unit: 'Gram',
      buyPrice: Number(ayar18.buy.toFixed(2)),
      sellPrice: Number(ayar18.sell.toFixed(2)),
      changePct: Number(ayar18.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 0.75,
      source: ayar18.src,
    },
    {
      id: 'ALTIN_14G',
      symbol: '14 AYAR',
      name: '14 Ayar Altın (Gram)',
      category: 'gold',
      subCategory: 'Ayar Altın',
      unit: 'Gram',
      buyPrice: Number(ayar14.buy.toFixed(2)),
      sellPrice: Number(ayar14.sell.toFixed(2)),
      changePct: Number(ayar14.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 0.585,
      source: ayar14.src,
    },
    {
      id: 'ALTIN_CEYREK',
      symbol: 'ÇEYREK',
      name: 'Çeyrek Altın',
      category: 'gold',
      subCategory: 'Ziynet & Sikke',
      unit: 'Adet',
      buyPrice: Number(ceyrek.buy.toFixed(2)),
      sellPrice: Number(ceyrek.sell.toFixed(2)),
      changePct: Number(ceyrek.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 1.605,
      source: ceyrek.src,
    },
    {
      id: 'ALTIN_YARIM',
      symbol: 'YARIM',
      name: 'Yarım Altın',
      category: 'gold',
      subCategory: 'Ziynet & Sikke',
      unit: 'Adet',
      buyPrice: Number(yarim.buy.toFixed(2)),
      sellPrice: Number(yarim.sell.toFixed(2)),
      changePct: Number(yarim.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 3.21,
      source: yarim.src,
    },
    {
      id: 'ALTIN_TAM',
      symbol: 'TAM',
      name: 'Tam Altın (Ziynet)',
      category: 'gold',
      subCategory: 'Ziynet & Sikke',
      unit: 'Adet',
      buyPrice: Number(tam.buy.toFixed(2)),
      sellPrice: Number(tam.sell.toFixed(2)),
      changePct: Number(tam.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 6.42,
      source: tam.src,
    },
    {
      id: 'ALTIN_CUMHURIYET',
      symbol: 'CUMHURİYET',
      name: 'Cumhuriyet Altını',
      category: 'gold',
      subCategory: 'Ziynet & Sikke',
      unit: 'Adet',
      buyPrice: Number(cumhuriyet.buy.toFixed(2)),
      sellPrice: Number(cumhuriyet.sell.toFixed(2)),
      changePct: Number(cumhuriyet.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 6.61,
      source: cumhuriyet.src,
    },
    {
      id: 'ALTIN_ATA',
      symbol: 'ATA',
      name: 'Ata Altın',
      category: 'gold',
      subCategory: 'Ziynet & Sikke',
      unit: 'Adet',
      buyPrice: Number(ata.buy.toFixed(2)),
      sellPrice: Number(ata.sell.toFixed(2)),
      changePct: Number(ata.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 6.61,
      source: ata.src,
    },
    {
      id: 'ALTIN_RESAT',
      symbol: 'REŞAT',
      name: 'Reşat Altın',
      category: 'gold',
      subCategory: 'Ziynet & Sikke',
      unit: 'Adet',
      buyPrice: Number(resat.buy.toFixed(2)),
      sellPrice: Number(resat.sell.toFixed(2)),
      changePct: Number(resat.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 6.6,
      source: resat.src,
    },
    {
      id: 'ALTIN_HAMIT',
      symbol: 'HAMİT',
      name: 'Hamit Altın',
      category: 'gold',
      subCategory: 'Ziynet & Sikke',
      unit: 'Adet',
      buyPrice: Number(hamit.buy.toFixed(2)),
      sellPrice: Number(hamit.sell.toFixed(2)),
      changePct: Number(hamit.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 6.6,
      source: hamit.src,
    },
    {
      id: 'ALTIN_GREMSE',
      symbol: 'GREMSE',
      name: 'Gremse Altın (2,5’luk)',
      category: 'gold',
      subCategory: 'Ziynet & Sikke',
      unit: 'Adet',
      buyPrice: Number(gremse.buy.toFixed(2)),
      sellPrice: Number(gremse.sell.toFixed(2)),
      changePct: Number(gremse.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 16.05,
      source: gremse.src,
    },
    {
      id: 'ALTIN_IKIBUCUK',
      symbol: 'İKİBUÇUK',
      name: 'İkibuçukluk Altın',
      category: 'gold',
      subCategory: 'Ziynet & Sikke',
      unit: 'Adet',
      buyPrice: Number(ikibucuk.buy.toFixed(2)),
      sellPrice: Number(ikibucuk.sell.toFixed(2)),
      changePct: Number(ikibucuk.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 16.05,
      source: ikibucuk.src,
    },
    {
      id: 'ALTIN_BESLI',
      symbol: 'BEŞLİ',
      name: 'Beşli Altın (5’lik)',
      category: 'gold',
      subCategory: 'Ziynet & Sikke',
      unit: 'Adet',
      buyPrice: Number(besli.buy.toFixed(2)),
      sellPrice: Number(besli.sell.toFixed(2)),
      changePct: Number(besli.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 33.05,
      source: besli.src,
    },
  ];

  if (onsUsdBuy > 0 && usdBuy > 0) {
    goldCatalog.push({
      id: 'ALTIN_ONS',
      symbol: 'XAU/ONS',
      name: 'Ons Altın (31,10 Gram)',
      category: 'gold',
      subCategory: 'Ons',
      unit: 'Ons',
      buyPrice: Number((onsUsdBuy * usdBuy).toFixed(2)),
      sellPrice: Number((onsUsdSell * usdSell).toFixed(2)),
      changePct: Number(onsChange.toFixed(2)),
      currency: 'TRY',
      usdPrice: Number(onsUsdSell.toFixed(2)),
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 31.1034768,
      source: onsEntry ? 'Truncgil / XAU' : 'Yahoo Finance (GC=F)',
    });
  }

  for (const g of goldCatalog) {
    if (g.buyPrice > 0 && g.sellPrice > 0) {
      assets.push({ ...g, updatedAt: truncgil?.Update_Date || nowIso });
    }
  }

  // 3. SILVER & OTHER METALS
  const silverGram = readGold(
    'gumus',
    fallbackGramSilver * 0.996,
    fallbackGramSilver * 1.004,
    silverOzQuote?.changePct ?? 0,
  );
  if (silverGram.buy > 0) {
    assets.push({
      id: 'GUMUS_GRAM',
      symbol: 'GÜMÜŞ',
      name: 'Gram Gümüş (TRY)',
      category: 'silver',
      subCategory: 'Kıymetli Maden',
      unit: 'Gram',
      buyPrice: Number(silverGram.buy.toFixed(2)),
      sellPrice: Number(silverGram.sell.toFixed(2)),
      changePct: Number(silverGram.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'SILVER_GRAM_TRY',
      historyMultiplier: 1,
      source: silverGram.src,
      updatedAt: truncgil?.Update_Date || nowIso,
    });
  }

  const silverOnsUsd = silverOzQuote?.price ?? (usdBuy > 0 ? (silverGram.sell * 31.1034768) / usdBuy : 0);
  if (silverOnsUsd > 0 && usdBuy > 0) {
    assets.push({
      id: 'GUMUS_ONS',
      symbol: 'XAG/ONS',
      name: 'Ons Gümüş (31,10 Gram)',
      category: 'silver',
      subCategory: 'Ons',
      unit: 'Ons',
      buyPrice: Number((silverOnsUsd * usdBuy * 0.998).toFixed(2)),
      sellPrice: Number((silverOnsUsd * usdSell * 1.002).toFixed(2)),
      changePct: Number((silverOzQuote?.changePct ?? silverGram.changePct).toFixed(2)),
      currency: 'TRY',
      usdPrice: Number(silverOnsUsd.toFixed(2)),
      historyKey: 'SILVER_GRAM_TRY',
      historyMultiplier: 31.1034768,
      source: silverOzQuote ? 'Yahoo Finance (SI=F)' : 'Truncgil Finans',
      updatedAt: nowIso,
    });
  }

  const platinGram = readGold('gram-platin', 0, 0, 0);
  if (platinGram.buy > 0) {
    assets.push({
      id: 'PLATIN_GRAM',
      symbol: 'PLATİN',
      name: 'Gram Platin (TRY)',
      category: 'silver',
      subCategory: 'Kıymetli Maden',
      unit: 'Gram',
      buyPrice: Number(platinGram.buy.toFixed(2)),
      sellPrice: Number(platinGram.sell.toFixed(2)),
      changePct: Number(platinGram.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'PLATINUM_GRAM_TRY',
      historyMultiplier: 1,
      source: platinGram.src,
      updatedAt: truncgil?.Update_Date || nowIso,
    });
  }

  const paladyumGram = readGold('gram-paladyum', 0, 0, 0);
  if (paladyumGram.buy > 0) {
    assets.push({
      id: 'PALADYUM_GRAM',
      symbol: 'PALADYUM',
      name: 'Gram Paladyum (TRY)',
      category: 'silver',
      subCategory: 'Kıymetli Maden',
      unit: 'Gram',
      buyPrice: Number(paladyumGram.buy.toFixed(2)),
      sellPrice: Number(paladyumGram.sell.toFixed(2)),
      changePct: Number(paladyumGram.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 0.27,
      source: paladyumGram.src,
      updatedAt: truncgil?.Update_Date || nowIso,
    });
  }

  // 4. BIST STOCKS (including Darphane Altın Sertifikası ALTIN.S1)
  if (altinS1Quote) {
    const buyPrice =
      altinS1Quote.bid && altinS1Quote.bid > 0
        ? altinS1Quote.bid
        : altinS1Quote.price * 0.999;
    const sellPrice =
      altinS1Quote.ask && altinS1Quote.ask > 0
        ? altinS1Quote.ask
        : altinS1Quote.price * 1.001;
    assets.push({
      id: 'BIST_ALTIN_S1',
      symbol: 'ALTIN.S1',
      name: 'Darphane Altın Sertifikası (S1)',
      category: 'bist',
      subCategory: 'BIST · Altın Sertifikası',
      unit: 'Lot',
      buyPrice: Number(buyPrice.toFixed(2)),
      sellPrice: Number(sellPrice.toFixed(2)),
      changePct: Number(altinS1Quote.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: 'GOLD_GRAM_TRY',
      historyMultiplier: 0.01,
      source: 'TradingView (BIST)',
      updatedAt: nowIso,
    });
  }

  for (const { preset, quote, provider } of bistResults) {
    if (!quote) continue;
    const buyPrice = quote.bid && quote.bid > 0 ? quote.bid : quote.price * 0.999;
    const sellPrice = quote.ask && quote.ask > 0 ? quote.ask : quote.price * 1.001;
    assets.push({
      id: `BIST_${preset.symbol}`,
      symbol: preset.symbol,
      name: preset.name,
      category: 'bist',
      subCategory: `BIST · ${preset.sector}`,
      unit: 'Lot',
      buyPrice: Number(buyPrice.toFixed(2)),
      sellPrice: Number(sellPrice.toFixed(2)),
      changePct: Number(quote.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: `${preset.symbol}.IS`,
      historyMultiplier: 1,
      source: provider,
      updatedAt: nowIso,
    });
  }

  if (assets.length === 0 && marketsCache) {
    return marketsCache;
  }

  marketsCache = {
    timestamp: Date.now(),
    assets,
    updatedAt: nowIso,
    sources,
    usdTry: usdSell,
  };
  return marketsCache;
}

const app = express();
app.use(express.json());

app.get('/api/markets/all', async (req, res) => {
  try {
    const force = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await buildLiveMarkets(force);
    res.json({
      assets: data.assets,
      updatedAt: data.updatedAt,
      sources: data.sources,
      usdTry: data.usdTry,
    });
  } catch (err) {
    console.error('Error fetching markets:', err);
    res.status(500).json({ error: 'Canlı piyasa verileri alınamadı.' });
  }
});

app.get('/api/markets/stock/:symbol', async (req, res) => {
  try {
    const raw = (req.params.symbol || '').toUpperCase().trim().replace(/\.IS$/, '');
    const isAltinS1Alias =
      raw === 'ALTIN.S1' || raw === 'ALTINS1' || raw === 'ALTIN-S1' || raw === 'ALTIN' || raw === 'S1';

    if (!isAltinS1Alias && !/^[A-Z0-9]{2,8}$/.test(raw)) {
      res.status(400).json({ error: 'Geçersiz BIST hisse kodu.' });
      return;
    }

    if (isAltinS1Alias) {
      const s1Quote = await fetchTradingViewBistQuote('ALTIN');
      if (!s1Quote) {
        res.status(404).json({ error: 'ALTIN.S1 verisi şu anda alınamadı.' });
        return;
      }
      const buyPrice = s1Quote.bid && s1Quote.bid > 0 ? s1Quote.bid : s1Quote.price * 0.999;
      const sellPrice = s1Quote.ask && s1Quote.ask > 0 ? s1Quote.ask : s1Quote.price * 1.001;
      res.json({
        asset: {
          id: 'BIST_ALTIN_S1',
          symbol: 'ALTIN.S1',
          name: 'Darphane Altın Sertifikası (S1)',
          category: 'bist',
          subCategory: 'BIST · Altın Sertifikası',
          unit: 'Lot',
          buyPrice: Number(buyPrice.toFixed(2)),
          sellPrice: Number(sellPrice.toFixed(2)),
          changePct: Number(s1Quote.changePct.toFixed(2)),
          currency: 'TRY',
          historyKey: 'GOLD_GRAM_TRY',
          historyMultiplier: 0.01,
          source: 'TradingView (BIST)',
          updatedAt: new Date().toISOString(),
          isCustom: true,
        } satisfies MarketAsset,
      });
      return;
    }

    let quote = await fetchYahooQuote(`${raw}.IS`);
    let source = 'Yahoo Finance (BIST)';
    if (!quote) {
      quote = await fetchTradingViewBistQuote(raw);
      source = 'TradingView (BIST)';
    }
    if (!quote) {
      res.status(404).json({ error: `${raw} hissesi BIST üzerinde bulunamadı.` });
      return;
    }

    const buyPrice = quote.bid && quote.bid > 0 ? quote.bid : quote.price * 0.999;
    const sellPrice = quote.ask && quote.ask > 0 ? quote.ask : quote.price * 1.001;

    const asset: MarketAsset = {
      id: `BIST_${raw}`,
      symbol: raw,
      name: quote.longName || `${raw} Hisse Senedi`,
      category: 'bist',
      subCategory: 'BIST · Hisse Senedi',
      unit: 'Lot',
      buyPrice: Number(buyPrice.toFixed(2)),
      sellPrice: Number(sellPrice.toFixed(2)),
      changePct: Number(quote.changePct.toFixed(2)),
      currency: 'TRY',
      historyKey: `${raw}.IS`,
      historyMultiplier: 1,
      source,
      updatedAt: new Date().toISOString(),
      isCustom: true,
    };

    res.json({ asset });
  } catch (err) {
    console.error('Error fetching custom BIST stock:', err);
    res.status(500).json({ error: 'Hisse senedi verisi alınırken hata oluştu.' });
  }
});

app.get('/api/markets/history', async (req, res) => {
  try {
    const rangeParam = String(req.query.range || '1mo');
    const range: '1mo' | '3mo' | '1y' =
      rangeParam === '1y' ? '1y' : rangeParam === '3mo' ? '3mo' : '1mo';

    const rawKeys = String(req.query.keys || '')
      .split(',')
      .map((k) => k.trim())
      .filter((k) => k.length > 0 && /^[A-Z0-9.=_-]{1,24}$/i.test(k))
      .slice(0, 25);

    if (rawKeys.length === 0) {
      res.json({ range, series: {} });
      return;
    }

    const needsUsd = rawKeys.some(
      (k) =>
        k === 'GOLD_GRAM_TRY' ||
        k === 'SILVER_GRAM_TRY' ||
        k === 'PLATINUM_GRAM_TRY',
    );
    const needsGold = rawKeys.includes('GOLD_GRAM_TRY');
    const needsSilver = rawKeys.includes('SILVER_GRAM_TRY');
    const needsPlat = rawKeys.includes('PLATINUM_GRAM_TRY');

    const directYahooKeys = rawKeys.filter(
      (k) => !['GOLD_GRAM_TRY', 'SILVER_GRAM_TRY', 'PLATINUM_GRAM_TRY'].includes(k),
    );
    if (needsUsd && !directYahooKeys.includes('USDTRY=X')) directYahooKeys.push('USDTRY=X');
    if (needsGold) directYahooKeys.push('GC=F');
    if (needsSilver) directYahooKeys.push('SI=F');
    if (needsPlat) directYahooKeys.push('PL=F');

    const fetchedEntries = await Promise.all(
      directYahooKeys.map(async (sym) => [sym, await fetchYahooHistory(sym, range)] as const),
    );
    const yahooMap: Record<string, HistoryPoint[]> = Object.fromEntries(fetchedEntries);

    const usdSeries = yahooMap['USDTRY=X'] ?? [];
    const usdByDate = new Map<string, number>();
    for (const pt of usdSeries) usdByDate.set(pt.date, pt.close);

    const buildMetalTrySeries = (metalPoints: HistoryPoint[]): HistoryPoint[] => {
      if (metalPoints.length === 0) return [];
      let lastUsd = usdSeries[0]?.close ?? 1;
      return metalPoints.map((pt) => {
        const fx = usdByDate.get(pt.date) ?? lastUsd;
        lastUsd = fx;
        return {
          date: pt.date,
          close: Number(((pt.close * fx) / 31.1034768).toFixed(2)),
        };
      });
    };

    const series: Record<string, HistoryPoint[]> = {};
    for (const key of rawKeys) {
      if (key === 'GOLD_GRAM_TRY') {
        series[key] = buildMetalTrySeries(yahooMap['GC=F'] ?? []);
      } else if (key === 'SILVER_GRAM_TRY') {
        series[key] = buildMetalTrySeries(yahooMap['SI=F'] ?? []);
      } else if (key === 'PLATINUM_GRAM_TRY') {
        series[key] = buildMetalTrySeries(yahooMap['PL=F'] ?? []);
      } else {
        series[key] = yahooMap[key] ?? [];
      }
    }

    res.json({ range, series });
  } catch (err) {
    console.error('Error fetching history:', err);
    res.status(500).json({ error: 'Geçmiş piyasa verileri alınamadı.' });
  }
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VarlıkPusula server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
