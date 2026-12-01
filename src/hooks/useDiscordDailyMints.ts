import { useState, useEffect, useCallback } from 'react';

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

  const syncMints = useCallback(
    async (forceRefresh = false, channelIdOverride?: string) => {
      setIsSyncing(true);
      setError(null);
      const targetChannel = (channelIdOverride || channel.channelId).trim();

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

        const data = await res.json();
        if (data?.channel) {
          setChannel(data.channel);
        }
        setMints(Array.isArray(data?.mints) ? data.mints : []);
        setLiveConnected(Boolean(data?.liveConnected));
        setWebhookConfigured(Boolean(data?.webhookConfigured));
        setWebhookConnected(Boolean(data?.webhookConnected));
        setBotConfigured(Boolean(data?.botConfigured));
        if (data?.dailyBatchDate) {
          setDailyBatchDate(String(data.dailyBatchDate));
        }
        setSyncedAt(data?.syncedAt || new Date().toISOString());
      } catch (err: any) {
        setError(err?.message || 'Unable to sync #daily-mints feed');
      } finally {
        setIsSyncing(false);
      }
    },
    [channel.channelId]
  );

  // Initial daily fetch on mount + daily auto-refresh + UTC day-rollover check
  useEffect(() => {
    syncMints(false);

    const dailyTimer = setInterval(() => {
      syncMints(true);
    }, DAILY_REFRESH_INTERVAL_MS);

    const rolloverCheck = setInterval(() => {
      const todayUtc = new Date().toISOString().slice(0, 10);
      if (todayUtc !== dailyBatchDate) {
        syncMints(true);
      }
    }, ROLLOVER_CHECK_INTERVAL_MS);

    return () => {
      clearInterval(dailyTimer);
      clearInterval(rolloverCheck);
    };
  }, [syncMints, dailyBatchDate]);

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
