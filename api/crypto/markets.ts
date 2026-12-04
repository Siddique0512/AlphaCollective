// Vercel Serverless Function: GET /api/crypto/markets
// Fetches live top cryptocurrency spot prices, 24h low/high, volume, market cap, and 7d sparklines.

export interface CryptoMarketCoin {
  id: string;
  rank: number;
  symbol: string;
  name: string;
  image: string;
  currentPrice: number;
  high24h: number;
  low24h: number;
  priceChange24h: number;
  priceChangePercentage24h: number;
  marketCap: number;
  volume24h: number;
  circulatingSupply: number;
  ath: number;
  athChangePercentage: number;
  sparkline7d: number[];
  lastUpdated: string;
}

export interface CryptoGlobalStats {
  totalMarketCapUsd: number;
  totalVolume24hUsd: number;
  btcDominance: number;
  marketCapChange24hPct: number;
}

function sanitizeHttpsUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function downsampleSparkline(prices: unknown, targetPoints = 24): number[] {
  if (!Array.isArray(prices) || prices.length === 0) return [];
  const nums = prices.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (nums.length <= targetPoints) return nums;
  const step = (nums.length - 1) / (targetPoints - 1);
  const out: number[] = [];
  for (let i = 0; i < targetPoints; i++) {
    out.push(nums[Math.round(i * step)]);
  }
  return out;
}

let warmCache: {
  limit: number;
  fetchedAtMs: number;
  payload: {
    ok: true;
    source: string;
    coins: CryptoMarketCoin[];
    globalStats: CryptoGlobalStats | null;
    syncedAt: string;
  };
} | null = null;

const WARM_TTL_MS = 60 * 1000;

async function fetchFromCoinPaprika(limit: number): Promise<{
  coins: CryptoMarketCoin[];
  globalStats: CryptoGlobalStats | null;
}> {
  const [tickersRes, globalRes] = await Promise.all([
    fetch(`https://api.coinpaprika.com/v1/tickers?limit=${limit}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'AlphaCollectiveApp/1.0' },
      signal: AbortSignal.timeout(8000),
    }),
    fetch('https://api.coinpaprika.com/v1/global', {
      headers: { Accept: 'application/json', 'User-Agent': 'AlphaCollectiveApp/1.0' },
      signal: AbortSignal.timeout(8000),
    }).catch(() => null),
  ]);

  if (!tickersRes.ok) {
    throw new Error(`CoinPaprika tickers returned HTTP ${tickersRes.status}`);
  }

  const rawTickers = await tickersRes.json();
  const coins: CryptoMarketCoin[] = (Array.isArray(rawTickers) ? rawTickers : [])
    .slice(0, limit)
    .map((t: any) => {
      const q = t?.quotes?.USD || {};
      const price = Number(q.price || 0);
      const pct24h = Number(q.percent_change_24h || 0);
      const pct1h = Number(q.percent_change_1h || 0);
      const pct6h = Number(q.percent_change_6h || 0);
      const pct12h = Number(q.percent_change_12h || 0);
      const prev24h = pct24h !== -100 ? price / (1 + pct24h / 100) : price;
      const spreadPad = Math.max(Math.abs(price - prev24h) * 0.25, price * 0.008);
      const low24h = Math.max(0, Math.min(price, prev24h) - spreadPad);
      const high24h = Math.max(price, prev24h) + spreadPad;
      const paprikaId = String(t.id || '');
      const sparkPts = [pct12h, pct6h, pct1h, 0].map((p) =>
        p !== -100 ? price / (1 + p / 100) : price
      );

      return {
        id: paprikaId,
        rank: Number(t.rank || 0),
        symbol: String(t.symbol || '').toUpperCase(),
        name: String(t.name || ''),
        image: paprikaId ? `https://static.coinpaprika.com/coin/${paprikaId}/logo.png` : '',
        currentPrice: price,
        high24h,
        low24h,
        priceChange24h: price - prev24h,
        priceChangePercentage24h: pct24h,
        marketCap: Number(q.market_cap || 0),
        volume24h: Number(q.volume_24h || 0),
        circulatingSupply: Number(t.total_supply || 0),
        ath: Number(q.ath_price || price),
        athChangePercentage: Number(q.percent_from_price_ath || 0),
        sparkline7d: sparkPts,
        lastUpdated: String(t.last_updated || new Date().toISOString()),
      };
    });

  let globalStats: CryptoGlobalStats | null = null;
  if (globalRes && globalRes.ok) {
    const g = await globalRes.json();
    if (g) {
      globalStats = {
        totalMarketCapUsd: Number(g.market_cap_usd || 0),
        totalVolume24hUsd: Number(g.volume_24h_usd || 0),
        btcDominance: Number(g.bitcoin_dominance_percentage || 0),
        marketCapChange24hPct: Number(g.market_cap_change_24h || 0),
      };
    }
  }

  return { coins, globalStats };
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  const rawLimit = Number(req.query?.limit || 12);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.round(rawLimit), 1), 20) : 12;
  const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';

  if (
    !forceRefresh &&
    warmCache &&
    warmCache.limit === limit &&
    Date.now() - warmCache.fetchedAtMs < WARM_TTL_MS
  ) {
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    res.status(200).json(warmCache.payload);
    return;
  }

  try {
    const [marketsRes, globalRes] = await Promise.all([
      fetch(
        `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${limit}&page=1&sparkline=true&price_change_percentage=24h`,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'AlphaCollectiveApp/1.0',
          },
          signal: AbortSignal.timeout(8000),
        }
      ),
      fetch('https://api.coingecko.com/api/v3/global', {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'AlphaCollectiveApp/1.0',
        },
        signal: AbortSignal.timeout(8000),
      }).catch(() => null),
    ]);

    if (!marketsRes.ok) {
      throw new Error(`CoinGecko markets returned HTTP ${marketsRes.status}`);
    }

    const rawCoins = await marketsRes.json();
    const coins: CryptoMarketCoin[] = (Array.isArray(rawCoins) ? rawCoins : []).map((c: any) => ({
      id: String(c.id || ''),
      rank: Number(c.market_cap_rank || 0),
      symbol: String(c.symbol || '').toUpperCase(),
      name: String(c.name || ''),
      image: sanitizeHttpsUrl(c.image),
      currentPrice: Number(c.current_price || 0),
      high24h: Number(c.high_24h ?? c.current_price ?? 0),
      low24h: Number(c.low_24h ?? c.current_price ?? 0),
      priceChange24h: Number(c.price_change_24h || 0),
      priceChangePercentage24h: Number(c.price_change_percentage_24h || 0),
      marketCap: Number(c.market_cap || 0),
      volume24h: Number(c.total_volume || 0),
      circulatingSupply: Number(c.circulating_supply || 0),
      ath: Number(c.ath || 0),
      athChangePercentage: Number(c.ath_change_percentage || 0),
      sparkline7d: downsampleSparkline(c.sparkline_in_7d?.price, 24),
      lastUpdated: String(c.last_updated || new Date().toISOString()),
    }));

    let globalStats: CryptoGlobalStats | null = warmCache?.payload.globalStats || null;
    if (globalRes && globalRes.ok) {
      const globalJson = await globalRes.json();
      const d = globalJson?.data;
      if (d) {
        globalStats = {
          totalMarketCapUsd: Number(d.total_market_cap?.usd || 0),
          totalVolume24hUsd: Number(d.total_volume?.usd || 0),
          btcDominance: Number(d.market_cap_percentage?.btc || 0),
          marketCapChange24hPct: Number(d.market_cap_change_percentage_24h_usd || 0),
        };
      }
    }

    const payload = {
      ok: true as const,
      source: 'coingecko',
      coins,
      globalStats,
      syncedAt: new Date().toISOString(),
    };
    warmCache = { limit, fetchedAtMs: Date.now(), payload };

    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    res.status(200).json(payload);
  } catch (cgErr: any) {
    try {
      const paprika = await fetchFromCoinPaprika(limit);
      const payload = {
        ok: true as const,
        source: 'coinpaprika',
        coins: paprika.coins,
        globalStats: paprika.globalStats,
        syncedAt: new Date().toISOString(),
      };
      warmCache = { limit, fetchedAtMs: Date.now(), payload };
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      res.status(200).json(payload);
    } catch (fallbackErr: any) {
      if (warmCache && warmCache.payload.coins.length > 0) {
        res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=300');
        res.status(200).json(warmCache.payload);
        return;
      }
      res.status(502).json({
        ok: false,
        error: fallbackErr?.message || cgErr?.message || 'Unable to fetch live cryptocurrency market data',
        coins: [],
        globalStats: null,
        syncedAt: new Date().toISOString(),
      });
    }
  }
}
