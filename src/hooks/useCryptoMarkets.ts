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
        const data = await res.json();

        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || `HTTP ${res.status}`);
        }

        setCoins(Array.isArray(data.coins) ? data.coins : []);
        setGlobalStats(data.globalStats || null);
        setSyncedAt(data.syncedAt || new Date().toISOString());
      } catch (err: any) {
        setError(err?.message || 'Unable to load live crypto prices');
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
