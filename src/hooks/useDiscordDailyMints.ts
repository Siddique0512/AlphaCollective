import { useState, useEffect, useCallback, useRef } from 'react';

export interface DailyMintItem {
  id: string;
  sequence: number;
  title: string;
  chain: string;
  mintPrice: string;
  supply: string;
  mintTime: string;
  status: string;
  postedAt: string;
  notes: string;
  officialUrl?: string;
  discordMessageUrl: string;
  author: {
    name: string;
    handle: string;
    avatar: string;
  };
}

export interface DailyMintsChannelMeta {
  channelId: string;
  channelName: string;
  guildId: string;
  guildName: string;
  topic: string;
}

export interface DailyMintsState {
  mints: DailyMintItem[];
  channel: DailyMintsChannelMeta;
  liveConnected: boolean;
  webhookConfigured: boolean;
  webhookConnected: boolean;
  botConfigured: boolean;
  dailyBatchDate: string;
  isSyncing: boolean;
  syncedAt: string | null;
  error: string | null;
  syncMints: (forceRefresh?: boolean, channelIdOverride?: string) => Promise<void>;
}

const DEFAULT_CHANNEL: DailyMintsChannelMeta = {
  channelId: '1510205687886647317',
  channelName: '#daily-mints',
  guildId: '1505079950317715589',
  guildName: 'AlphaCollective',
  topic: 'Daily mint schedule & allowlist drops synced in sequence from #daily-mints',
};

const normalizeChannelMeta = (raw: any, fallbackId: string): DailyMintsChannelMeta => {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CHANNEL, channelId: fallbackId || DEFAULT_CHANNEL.channelId };
  }
  return {
    channelId: String(raw.channelId || fallbackId || DEFAULT_CHANNEL.channelId),
    channelName: String(raw.channelName || DEFAULT_CHANNEL.channelName),
    guildId: String(raw.guildId || DEFAULT_CHANNEL.guildId),
    guildName: String(raw.guildName || DEFAULT_CHANNEL.guildName),
    topic: String(raw.topic || DEFAULT_CHANNEL.topic),
  };
};

const normalizeMintItem = (raw: any, idx: number): DailyMintItem | null => {
  if (!raw || typeof raw !== 'object') return null;
  const seqNum = Number(raw.sequence);
  const sequence = Number.isFinite(seqNum) && seqNum > 0 ? seqNum : idx + 1;
  const authorObj = raw.author && typeof raw.author === 'object' ? raw.author : {};
  return {
    id: String(raw.id || `mint-${sequence}-${idx}`),
    sequence,
    title: String(raw.title || `Daily Mint #${sequence}`),
    chain: String(raw.chain || 'Multi-Chain'),
    mintPrice: String(raw.mintPrice || 'TBA'),
    supply: String(raw.supply || 'TBA'),
    mintTime: String(raw.mintTime || 'TBA'),
    status: String(raw.status || 'TODAY'),
    postedAt: String(raw.postedAt || new Date().toISOString()),
    notes: String(raw.notes || ''),
    officialUrl: typeof raw.officialUrl === 'string' ? raw.officialUrl : undefined,
    discordMessageUrl: String(raw.discordMessageUrl || ''),
    author: {
      name: String(authorObj.name || 'Alpha Team'),
      handle: String(authorObj.handle || 'alphacollective'),
      avatar: String(authorObj.avatar || '/assets/team/NFTGuroETH.jpg'),
    },
  };
};

const DAILY_REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000;
const ROLLOVER_CHECK_INTERVAL_MS = 15 * 60 * 1000;

export const useDiscordDailyMints = (initialChannelId?: string): DailyMintsState => {
  const [mints, setMints] = useState<DailyMintItem[]>([]);
  const [channel, setChannel] = useState<DailyMintsChannelMeta>({
    ...DEFAULT_CHANNEL,
    channelId: initialChannelId || DEFAULT_CHANNEL.channelId,
  });
  const [liveConnected, setLiveConnected] = useState<boolean>(false);
  const [webhookConfigured, setWebhookConfigured] = useState<boolean>(false);
  const [webhookConnected, setWebhookConnected] = useState<boolean>(false);
  const [botConfigured, setBotConfigured] = useState<boolean>(false);
  const [dailyBatchDate, setDailyBatchDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [isSyncing, setIsSyncing] = useState<boolean>(true);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const channelIdRef = useRef(channel.channelId);
  channelIdRef.current = channel.channelId;
  const lastRolloverUtcRef = useRef(new Date().toISOString().slice(0, 10));

  const syncMints = useCallback(
    async (forceRefresh = false, channelIdOverride?: string) => {
      setIsSyncing(true);
      setError(null);
      const targetChannel = String(channelIdOverride || channelIdRef.current).trim();

      try {
        const params = new URLSearchParams();
        if (/^\d{15,22}$/.test(targetChannel)) {
          params.set('channelId', targetChannel);
        }
        if (forceRefresh) {
          params.set('refresh', '1');
        }

        const res = await fetch(`/api/discord/daily-mints?${params.toString()}`);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = await res.json().catch(() => null);
        if (!data || typeof data !== 'object') {
          throw new Error('Invalid daily-mints response');
        }
        setChannel(normalizeChannelMeta(data.channel, targetChannel));
        const normalizedMints = Array.isArray(data.mints)
          ? data.mints
              .map((m: any, idx: number) => normalizeMintItem(m, idx))
              .filter((m: DailyMintItem | null): m is DailyMintItem => m !== null)
          : [];
        setMints(normalizedMints);
        setLiveConnected(Boolean(data.liveConnected));
        setWebhookConfigured(Boolean(data.webhookConfigured));
        setWebhookConnected(Boolean(data.webhookConnected));
        setBotConfigured(Boolean(data.botConfigured));
        if (data.dailyBatchDate) {
          setDailyBatchDate(String(data.dailyBatchDate));
        }
        setSyncedAt(
          typeof data.syncedAt === 'string' ? data.syncedAt : new Date().toISOString()
        );
      } catch (err: any) {
        setError(err?.message || 'Unable to sync #daily-mints feed');
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  // Initial daily fetch on mount + daily auto-refresh + UTC day-rollover check
  useEffect(() => {
    syncMints(false);

    const dailyTimer = setInterval(() => {
      syncMints(true);
    }, DAILY_REFRESH_INTERVAL_MS);

    const rolloverCheck = setInterval(() => {
      const todayUtc = new Date().toISOString().slice(0, 10);
      if (todayUtc !== lastRolloverUtcRef.current) {
        lastRolloverUtcRef.current = todayUtc;
        syncMints(true);
      }
    }, ROLLOVER_CHECK_INTERVAL_MS);

    return () => {
      clearInterval(dailyTimer);
      clearInterval(rolloverCheck);
    };
  }, [syncMints]);

  return {
    mints,
    channel,
    liveConnected,
    webhookConfigured,
    webhookConnected,
    botConfigured,
    dailyBatchDate,
    isSyncing,
    syncedAt,
    error,
    syncMints,
  };
};
