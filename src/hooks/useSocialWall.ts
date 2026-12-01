import { useState, useEffect, useCallback } from 'react';

export interface SocialWallPost {
  id: string;
  source: 'x' | 'discord' | 'announcement';
  category: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  content: string;
  title?: string;
  mediaUrl?: string;
  externalUrl: string;
  linkLabel: string;
  publishedAt: string;
  metrics?: {
    likes?: number;
    reposts?: number;
    replies?: number;
    slots?: number;
    entries?: number;
  };
}

export interface SocialWallSources {
  xConnected: boolean;
  xUsername: string;
  discordConnected: boolean;
  announcementsConnected: boolean;
}

export interface SocialWallState {
  items: SocialWallPost[];
  sources: SocialWallSources;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  syncedAt: string | null;
  refresh: (force?: boolean) => Promise<void>;
}

const DEFAULT_SOURCES: SocialWallSources = {
  xConnected: false,
  xUsername: 'AlphaCollectiv3',
  discordConnected: false,
  announcementsConnected: false,
};

const POLL_INTERVAL_MS = 120_000;

export const useSocialWall = (): SocialWallState => {
  const [items, setItems] = useState<SocialWallPost[]>([]);
  const [sources, setSources] = useState<SocialWallSources>(DEFAULT_SOURCES);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);

  const refresh = useCallback(async (force = false) => {
    if (force) {
      setIsRefreshing(true);
    }
    setError(null);

    try {
      const url = force ? '/api/social-wall?refresh=1' : '/api/social-wall';
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      setItems(Array.isArray(data?.items) ? data.items : []);
      if (data?.sources) {
        setSources(data.sources);
      }
      setSyncedAt(data?.syncedAt || new Date().toISOString());
    } catch (err: any) {
      setError(err?.message || 'Unable to load social wall updates');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    refresh(false);
    const interval = setInterval(() => {
      refresh(false);
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [refresh]);

  return {
    items,
    sources,
    isLoading,
    isRefreshing,
    error,
    syncedAt,
    refresh,
  };
};
