import { useState, useEffect, useCallback } from 'react';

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

export interface CryptoMarketsState {
  coins: CryptoMarketCoin[];
  globalStats: CryptoGlobalStats | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  syncedAt: string | null;
  refresh: (force?: boolean) => Promise<void>;
}

const REFRESH_INTERVAL_MS = 60 * 1000;

const downsampleSparkline = (prices: unknown, targetPoints = 24): number[] => {
  if (!Array.isArray(prices) || prices.length === 0) return [];
  const nums = prices.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (nums.length <= targetPoints) return nums;
  const step = (nums.length - 1) / (targetPoints - 1);
  const out: number[] = [];
  for (let i = 0; i < targetPoints; i++) {
    out.push(nums[Math.round(i * step)]);
  }
  return out;
};

const toFiniteNumber = (val: unknown, fallback = 0): number => {
  if (val === null || val === undefined || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
};

const normalizeCoin = (c: any, idx: number): CryptoMarketCoin | null => {
  if (!c || typeof c !== 'object') return null;
  const currentPrice = toFiniteNumber(c.currentPrice ?? c.current_price, 0);
  const symbol = String(c.symbol || '').trim().toUpperCase();
  const name = String(c.name || symbol || 'Asset').trim();
  const id = String(c.id || symbol || `coin-${idx}`).trim();
  if (!id && !symbol) return null;

  const rawImage = typeof c.image === 'string' ? c.image.trim() : '';
  const image = rawImage.startsWith('https://') ? rawImage : '';

  return {
    id,
    rank: toFiniteNumber(c.rank ?? c.market_cap_rank, idx + 1),
    symbol: symbol || id.toUpperCase(),
    name,
    image,
    currentPrice,
    high24h: toFiniteNumber(c.high24h ?? c.high_24h, currentPrice),
    low24h: toFiniteNumber(c.low24h ?? c.low_24h, currentPrice),
    priceChange24h: toFiniteNumber(c.priceChange24h ?? c.price_change_24h, 0),
    priceChangePercentage24h: toFiniteNumber(
      c.priceChangePercentage24h ?? c.price_change_percentage_24h,
      0
    ),
    marketCap: toFiniteNumber(c.marketCap ?? c.market_cap, 0),
    volume24h: toFiniteNumber(c.volume24h ?? c.total_volume, 0),
    circulatingSupply: toFiniteNumber(c.circulatingSupply ?? c.circulating_supply, 0),
    ath: toFiniteNumber(c.ath, currentPrice),
    athChangePercentage: toFiniteNumber(
      c.athChangePercentage ?? c.ath_change_percentage,
      0
    ),
    sparkline7d: downsampleSparkline(
      c.sparkline7d ?? c.sparkline_in_7d?.price,
      24
    ),
    lastUpdated: String(c.lastUpdated || c.last_updated || new Date().toISOString()),
  };
};

const normalizeGlobalStats = (g: any): CryptoGlobalStats | null => {
  if (!g || typeof g !== 'object') return null;
  return {
    totalMarketCapUsd: toFiniteNumber(g.totalMarketCapUsd ?? g.total_market_cap?.usd, 0),
    totalVolume24hUsd: toFiniteNumber(g.totalVolume24hUsd ?? g.total_volume?.usd, 0),
    btcDominance: toFiniteNumber(g.btcDominance ?? g.market_cap_percentage?.btc, 0),
    marketCapChange24hPct: toFiniteNumber(
      g.marketCapChange24hPct ?? g.market_cap_change_percentage_24h_usd,
      0
    ),
  };
};

async function fetchCryptoMarketsDirectFromBrowser(limit: number): Promise<{
  coins: CryptoMarketCoin[];
  globalStats: CryptoGlobalStats | null;
}> {
  const [marketsRes, globalRes] = await Promise.all([
    fetch(
      `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${limit}&page=1&sparkline=true&price_change_percentage=24h`
    ),
    fetch('https://api.coingecko.com/api/v3/global').catch(() => null),
  ]);

  if (!marketsRes.ok) {
    throw new Error(`HTTP ${marketsRes.status}`);
  }

  const rawCoins = await marketsRes.json();
  const coins: CryptoMarketCoin[] = (Array.isArray(rawCoins) ? rawCoins : [])
    .map((c, idx) => normalizeCoin(c, idx))
    .filter((c): c is CryptoMarketCoin => c !== null);

  let globalStats: CryptoGlobalStats | null = null;
  if (globalRes && globalRes.ok) {
    const globalJson = await globalRes.json().catch(() => null);
    const d = globalJson?.data;
    if (d) {
      globalStats = normalizeGlobalStats(d);
    }
  }

  return { coins, globalStats };
}

export const useCryptoMarkets = (limit = 12): CryptoMarketsState => {
  const [coins, setCoins] = useState<CryptoMarketCoin[]>([]);
  const [globalStats, setGlobalStats] = useState<CryptoGlobalStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);

  const fetchMarkets = useCallback(
    async (force = false) => {
      if (force) {
        setIsRefreshing(true);
      }
      setError(null);

      try {
        const params = new URLSearchParams({ limit: String(limit) });
        if (force) {
          params.set('refresh', '1');
        }
        const res = await fetch(`/api/crypto/markets?${params.toString()}`);
        const contentType = res.headers.get('content-type') || '';
        const data = contentType.includes('application/json')
          ? await res.json().catch(() => null)
          : null;

        const normalizedCoins = Array.isArray(data?.coins)
          ? data.coins
              .map((c: any, idx: number) => normalizeCoin(c, idx))
              .filter((c: CryptoMarketCoin | null): c is CryptoMarketCoin => c !== null)
          : [];

        if (!res.ok || !data?.ok || normalizedCoins.length === 0) {
          throw new Error(data?.error || `HTTP ${res.status}`);
        }

        setCoins(normalizedCoins);
        setGlobalStats(normalizeGlobalStats(data.globalStats));
        setSyncedAt(typeof data.syncedAt === 'string' ? data.syncedAt : new Date().toISOString());
      } catch (apiErr: any) {
        try {
          const direct = await fetchCryptoMarketsDirectFromBrowser(limit);
          if (direct.coins.length === 0) {
            throw new Error(apiErr?.message || 'Empty market response');
          }
          setCoins(direct.coins);
          if (direct.globalStats) {
            setGlobalStats(direct.globalStats);
          }
          setSyncedAt(new Date().toISOString());
        } catch (fallbackErr: any) {
          setError(fallbackErr?.message || apiErr?.message || 'Unable to load live crypto prices');
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [limit]
  );

  useEffect(() => {
    fetchMarkets(false);
    const interval = setInterval(() => {
      fetchMarkets(false);
    }, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [fetchMarkets]);

  return {
    coins,
    globalStats,
    isLoading,
    isRefreshing,
    error,
    syncedAt,
    refresh: fetchMarkets,
  };
};
