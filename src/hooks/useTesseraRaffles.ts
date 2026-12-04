import { useState, useEffect, useCallback } from 'react';

export interface TesseraTier {
  name: string;
  count: number;
}

export interface TesseraRoleBoost {
  roleName: string;
  multiplier: number;
}

export interface TesseraRequirement {
  id: string;
  type: string;
  label: string;
  value: string;
  guildName: string | null;
  inviteLink: string | null;
  tweetId: string | null;
}

export interface TesseraRaffle {
  raffleId: string;
  slug: string;
  title: string;
  description: string;
  raffleUrl: string;
  status: 'active' | 'ended';
  createdAt: string;
  startAt: string;
  endAt: string;
  endedAt: string | null;
  entryCount: number;
  participantCount: number;
  winnerCount: number;
  tiers: TesseraTier[];
  drawn: boolean;
  requiredWalletType: string;
  image: string;
  banner: string | null;
  teamName: string;
  teamId: string;
  teamPfp: string;
  discordInvite: string;
  partnerXHandle: string | null;
  runner: {
    displayName: string;
    discordUsername: string;
    discordId: string;
    xUsername: string;
  };
  roleBoosts: TesseraRoleBoost[];
  requirements: TesseraRequirement[];
}

export interface TesseraWinner {
  rank: number;
  username: string;
  discordId: string;
  xHandle: string;
  wallet: string;
  tierName: string;
  status: string;
}

export interface TesseraRafflesState {
  activeRaffles: TesseraRaffle[];
  endedRaffles: TesseraRaffle[];
  stats: {
    activeCount: number;
    endedCount: number;
    totalActiveWinners: number;
    totalActiveEntries: number;
  };
  syncedAt: string | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  fetchWinners: (idOrSlug: string) => Promise<{
    ready: boolean;
    winnerCount: number;
    winners: TesseraWinner[];
    reason?: string;
  }>;
}

const INITIAL_ACTIVE_RAFFLES: TesseraRaffle[] = [];

const INITIAL_ENDED_RAFFLES: TesseraRaffle[] = [];

const toSafeNumber = (val: unknown, fallback = 0): number => {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
};

const normalizeRaffle = (r: any, idx: number): TesseraRaffle | null => {
  if (!r || typeof r !== 'object') return null;
  const raffleId = String(r.raffleId || r.slug || `raffle-${idx}`);
  return {
    raffleId,
    slug: String(r.slug || raffleId),
    title: String(r.title || 'Alpha Collective Raffle'),
    description: String(r.description || ''),
    raffleUrl: String(r.raffleUrl || 'https://tesserapp.org'),
    status: r.status === 'active' ? 'active' : 'ended',
    createdAt: String(r.createdAt || ''),
    startAt: String(r.startAt || ''),
    endAt: String(r.endAt || r.endsAt || ''),
    endedAt: r.endedAt ? String(r.endedAt) : null,
    entryCount: toSafeNumber(r.entryCount, 0),
    participantCount: toSafeNumber(r.participantCount, 0),
    winnerCount: toSafeNumber(r.winnerCount, 1),
    tiers: Array.isArray(r.tiers)
      ? r.tiers
          .filter((t: any) => t && typeof t === 'object')
          .map((t: any) => ({
            name: String(t.name || 'WL'),
            count: toSafeNumber(t.count, 0),
          }))
      : [],
    drawn: Boolean(r.drawn),
    requiredWalletType: String(r.requiredWalletType || 'EVM'),
    image: typeof r.image === 'string' ? r.image : '',
    banner: typeof r.banner === 'string' ? r.banner : null,
    teamName: String(r.teamName || 'Alpha Collective'),
    teamId: String(r.teamId || ''),
    teamPfp: typeof r.teamPfp === 'string' ? r.teamPfp : '',
    discordInvite: String(r.discordInvite || 'https://discord.gg/awSJ7sRYMu'),
    partnerXHandle: typeof r.partnerXHandle === 'string' ? r.partnerXHandle : null,
    runner: {
      displayName: String(r.runner?.displayName || 'Alpha Collective'),
      discordUsername: String(r.runner?.discordUsername || ''),
      discordId: String(r.runner?.discordId || ''),
      xUsername: String(r.runner?.xUsername || ''),
    },
    roleBoosts: Array.isArray(r.roleBoosts)
      ? r.roleBoosts
          .filter((rb: any) => rb && typeof rb === 'object')
          .map((rb: any) => ({
            roleName: String(rb.roleName || 'Role'),
            multiplier: toSafeNumber(rb.multiplier, 1),
          }))
      : [],
    requirements: Array.isArray(r.requirements)
      ? r.requirements.filter((req: any) => req && typeof req === 'object')
      : [],
  };
};

let sharedCache: {
  activeRaffles: TesseraRaffle[];
  endedRaffles: TesseraRaffle[];
  stats: {
    activeCount: number;
    endedCount: number;
    totalActiveWinners: number;
    totalActiveEntries: number;
  };
  syncedAt: string | null;
} | null = null;

export function useTesseraRaffles(): TesseraRafflesState {
  const [activeRaffles, setActiveRaffles] = useState<TesseraRaffle[]>(
    sharedCache?.activeRaffles ?? INITIAL_ACTIVE_RAFFLES
  );
  const [endedRaffles, setEndedRaffles] = useState<TesseraRaffle[]>(
    sharedCache?.endedRaffles ?? INITIAL_ENDED_RAFFLES
  );
  const [stats, setStats] = useState(
    sharedCache?.stats ?? {
      activeCount: 0,
      endedCount: 0,
      totalActiveWinners: 0,
      totalActiveEntries: 0,
    }
  );
  const [syncedAt, setSyncedAt] = useState<string | null>(
    sharedCache?.syncedAt ?? null
  );
  const [isLoading, setIsLoading] = useState<boolean>(!sharedCache);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadRaffles = useCallback(async (force = false) => {
    try {
      if (force) {
        setIsRefreshing(true);
      }
      setError(null);
      const url = force
        ? '/api/tessera/raffles?refresh=1'
        : '/api/tessera/raffles';
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json().catch(() => null);
      if (data && Array.isArray(data.activeRaffles)) {
        const safeActive = data.activeRaffles
          .map((r: any, idx: number) => normalizeRaffle(r, idx))
          .filter((r: TesseraRaffle | null): r is TesseraRaffle => r !== null);
        const safeEnded = Array.isArray(data.endedRaffles)
          ? data.endedRaffles
              .map((r: any, idx: number) => normalizeRaffle(r, idx))
              .filter((r: TesseraRaffle | null): r is TesseraRaffle => r !== null)
          : [];

        const rawStats = data.stats && typeof data.stats === 'object' ? data.stats : null;
        const nextStats = {
          activeCount: toSafeNumber(rawStats?.activeCount, safeActive.length),
          endedCount: toSafeNumber(rawStats?.endedCount, safeEnded.length),
          totalActiveWinners: toSafeNumber(
            rawStats?.totalActiveWinners,
            safeActive.reduce((acc, r) => acc + r.winnerCount, 0)
          ),
          totalActiveEntries: toSafeNumber(
            rawStats?.totalActiveEntries,
            safeActive.reduce((acc, r) => acc + r.entryCount, 0)
          ),
        };
        const nextSyncedAt =
          typeof data.syncedAt === 'string' ? data.syncedAt : new Date().toISOString();

        setActiveRaffles(safeActive);
        setEndedRaffles(safeEnded);
        setStats(nextStats);
        setSyncedAt(nextSyncedAt);
        sharedCache = {
          activeRaffles: safeActive,
          endedRaffles: safeEnded,
          stats: nextStats,
          syncedAt: nextSyncedAt,
        };
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to reach Tessera sync service');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadRaffles(false);
    const interval = setInterval(() => {
      loadRaffles(false);
    }, 45_000);
    return () => clearInterval(interval);
  }, [loadRaffles]);

  const refresh = useCallback(async () => {
    await loadRaffles(true);
  }, [loadRaffles]);

  const fetchWinners = useCallback(async (idOrSlug: string) => {
    try {
      const res = await fetch(
        `/api/tessera/raffles/${encodeURIComponent(idOrSlug)}/winners`
      );
      if (!res.ok) {
        return { ready: false, winnerCount: 0, winners: [], reason: 'error' };
      }
      const data = await res.json();
      return {
        ready: Boolean(data.ready),
        winnerCount: Number(data.winnerCount || 0),
        winners: Array.isArray(data.winners) ? data.winners : [],
        reason: data.reason,
      };
    } catch {
      return { ready: false, winnerCount: 0, winners: [], reason: 'error' };
    }
  }, []);

  return {
    activeRaffles,
    endedRaffles,
    stats,
    syncedAt,
    isLoading,
    isRefreshing,
    error,
    refresh,
    fetchWinners,
  };
}
