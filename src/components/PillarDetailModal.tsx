import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Ticket,
  TrendingUp,
  Sparkles,
  ExternalLink,
  RotateCcw,
  Radio,
  Clock,
  Gift,
  RefreshCw,
  Info,
} from 'lucide-react';
import {
  TesseraRafflesState,
} from '../hooks/useTesseraRaffles';
import {
  DailyMintsState,
} from '../hooks/useDiscordDailyMints';
import {
  CryptoMarketsState,
  CryptoMarketCoin,
} from '../hooks/useCryptoMarkets';

export type PillarType =
  | 'raffles'
  | 'daily-mints'
  | 'trends'
  | 'markets';

interface PillarDetailModalProps {
  pillar: PillarType | null;
  onClose: () => void;
  tesseraState: TesseraRafflesState;
  dailyMintsState: DailyMintsState;
  cryptoMarketsState: CryptoMarketsState;
}

function safeModalFixed(val: unknown, digits = 2, fallback = '0.00'): string {
  const n = Number(val);
  return Number.isFinite(n) ? n.toFixed(digits) : fallback;
}

function safeFormatDateTime(iso: unknown, mode: 'datetime' | 'time' = 'datetime'): string {
  if (!iso || typeof iso !== 'string') return 'Recently';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recently';
  return mode === 'time' ? d.toLocaleTimeString() : d.toLocaleString();
}

function formatCountdown(endAtIso: string, nowMs: number): string {
  if (!endAtIso) return 'Live now';
  const normalized =
    endAtIso.endsWith('Z') || endAtIso.includes('+') ? endAtIso : `${endAtIso}Z`;
  const target = new Date(normalized).getTime();
  if (Number.isNaN(target)) return 'Live now';

  const diff = target - nowMs;
  if (diff <= 0) return 'Drawing soon';

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m left`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s left`;
  }
  return `${minutes}m ${seconds}s left`;
}


export const PillarDetailModal: React.FC<PillarDetailModalProps> = ({
  pillar,
  onClose,
  tesseraState,
  dailyMintsState,
  cryptoMarketsState,
}) => {
  // 1. RAFFLES STATE (Tessera)
  const {
    activeRaffles,
    endedRaffles,
    stats,
    isLoading: isRafflesLoading,
    isRefreshing: isRafflesRefreshing,
    refresh: refreshRaffles,
  } = tesseraState;

  const [raffleTab, setRaffleTab] = useState<'active' | 'ended'>('active');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // 2. DAILY MINTS STATE (Discord #daily-mints Daily Sequential Sync)
  const {
    mints: dailyMints,
    channel: dailyMintsChannel,
    liveConnected: isDailyMintsLive,
    botConfigured: isDailyMintsBotConfigured,
    dailyBatchDate,
    isSyncing: isDailyMintsSyncing,
    syncedAt: dailyMintsSyncedAt,
    syncMints,
  } = dailyMintsState;

  const [mintFilter, setMintFilter] = useState<'ALL' | 'FREE' | 'WL' | 'TODAY'>('ALL');
  const [customChannelInput, setCustomChannelInput] = useState('');
  const [showChannelConfig, setShowChannelConfig] = useState(false);

  // 3. CRYPTO MARKETS STATE
  const {
    coins: marketCoins,
    globalStats: marketGlobalStats,
    isLoading: isMarketsLoading,
    isRefreshing: isMarketsRefreshing,
    error: marketsError,
    syncedAt: marketsSyncedAt,
    refresh: refreshMarkets,
  } = cryptoMarketsState;
  const [marketSort, setMarketSort] = useState<'rank' | 'gainers' | 'losers' | 'volume'>('rank');

  // Live 1-second ticker for active raffle countdowns
  useEffect(() => {
    if (pillar !== 'raffles') return;
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [pillar]);

  // ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (pillar) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pillar, onClose]);

  const handleCustomChannelSync = (e: React.FormEvent) => {
    e.preventDefault();
    if (customChannelInput.trim()) {
      syncMints(true, customChannelInput.trim());
      setShowChannelConfig(false);
    }
  };

  const sortedMarketCoins = useMemo(() => {
    const list = [...marketCoins];
    if (marketSort === 'gainers') {
      return list.sort((a, b) => b.priceChangePercentage24h - a.priceChangePercentage24h);
    }
    if (marketSort === 'losers') {
      return list.sort((a, b) => a.priceChangePercentage24h - b.priceChangePercentage24h);
    }
    if (marketSort === 'volume') {
      return list.sort((a, b) => b.volume24h - a.volume24h);
    }
    return list.sort((a, b) => a.rank - b.rank);
  }, [marketCoins, marketSort]);

  const topGainerCoin = useMemo(() => {
    if (marketCoins.length === 0) return null;
    return [...marketCoins].sort(
      (a, b) => b.priceChangePercentage24h - a.priceChangePercentage24h
    )[0];
  }, [marketCoins]);

  if (!pillar) return null;

  const displayedRaffles = raffleTab === 'active' ? activeRaffles : endedRaffles;

  const sortedDailyMints = [...dailyMints].filter(Boolean).sort((a, b) => Number(a.sequence || 0) - Number(b.sequence || 0));
  const filteredDailyMints = sortedDailyMints.filter((item) => {
    if (mintFilter === 'ALL') return true;
    if (mintFilter === 'FREE') {
      return (
        item.status === 'FREE MINT' ||
        String(item.mintPrice || '').toLowerCase().includes('free')
      );
    }
    if (mintFilter === 'WL') {
      return item.status === 'WL / AL' || String(item.notes || '').toLowerCase().includes('wl');
    }
    if (mintFilter === 'TODAY') {
      return String(item.postedAt || '').slice(0, 10) === dailyBatchDate || item.status === 'TODAY';
    }
    return true;
  });

  const isSafeExternalUrl = (url?: string): boolean => {
    if (!url || typeof url !== 'string') return false;
    return url.startsWith('https://') || url.startsWith('http://');
  };

  const formatModalUsdCompact = (num: number): string => {
    const n = Number(num);
    if (!Number.isFinite(n) || n <= 0) return '—';
    if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
    if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
    return `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  };

  const formatModalSpotPrice = (price: number): string => {
    const n = Number(price);
    if (!Number.isFinite(n)) return '$0.00';
    if (n >= 1000) {
      return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (n >= 1) {
      return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    return `$${n.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;
  };

  const formatSupplyCompact = (supply: number, symbol: string): string => {
    const n = Number(supply);
    if (!Number.isFinite(n) || n <= 0) return '—';
    if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B ${symbol}`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M ${symbol}`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K ${symbol}`;
    return `${n.toFixed(0)} ${symbol}`;
  };

  const renderCoinSparkline = (coin: CryptoMarketCoin) => {
    const pts = coin.sparkline7d;
    if (!pts || pts.length < 2) return null;
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const span = max - min || 1;
    const width = 96;
    const height = 28;
    const coords = pts.map((v, i) => {
      const x = (i / (pts.length - 1)) * width;
      const y = height - ((v - min) / span) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const stroke = coin.priceChangePercentage24h >= 0 ? '#34D399' : '#F87171';
    return (
      <svg viewBox={`0 0 ${width} ${height}`} className="w-20 sm:w-24 h-7 overflow-visible shrink-0">
        <polyline
          fill="none"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={coords.join(' ')}
        />
      </svg>
    );
  };

  return (
    <div
      id="pillar-detail-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className={`relative w-full ${
          pillar === 'markets'
            ? 'max-w-4xl'
            : pillar === 'raffles' || pillar === 'daily-mints'
            ? 'max-w-3xl'
            : 'max-w-2xl'
        } max-h-[92vh] sm:max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#141416] border border-[#2B2D31] text-[#F5F5F3] shadow-[0_25px_70px_rgba(0,0,0,0.9)] px-4 pt-4 pb-6 sm:p-8`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Drawer Drag Handle */}
        <div className="sm:hidden w-10 h-1 bg-[#2E2E36] rounded-full mx-auto mb-3" />

        {/* Close Button */}
        <button
          onClick={onClose}
          className="sticky sm:absolute top-2 right-0 sm:top-5 sm:right-5 float-right sm:float-none min-w-[44px] min-h-[44px] p-2.5 rounded-lg bg-[#1E1F22] hover:bg-[#2B2D31] text-[#A8A8A5] hover:text-white border border-[#2B2D31] transition-colors cursor-pointer flex items-center justify-center z-20"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        {/* ============================================================== */}
        {/* PILLAR 1: RAFFLES (Tessera Discord Raffles)                    */}
        {/* ============================================================== */}
        {pillar === 'raffles' && (
          <div className="space-y-6">
            {/* Header info */}
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#10B981]/15 text-[#34D399] border border-[#10B981]/30 text-xs font-mono font-bold flex items-center gap-1.5">
                  <Ticket className="w-3.5 h-3.5" />
                  01 / RAFFLES
                </span>
                <span className="text-[11px] font-mono text-[#34D399] bg-[#10B981]/10 px-2.5 py-0.5 rounded-full border border-[#10B981]/25 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-ping" />
                  DISCORD TESSERA SYNC
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-3xl sm:text-4xl font-sans font-bold text-white uppercase tracking-tight">
                    ACTIVE DISCORD RAFFLES
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => refreshRaffles()}
                  disabled={isRafflesRefreshing}
                  className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-[#1C1C21] hover:bg-[#25252B] border border-[#2B2D31] text-xs font-mono text-[#E0E0DD] flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                  title="Force refresh live raffle data from Tessera"
                >
                  <RotateCcw
                    className={`w-3.5 h-3.5 text-[#10B981] ${
                      isRafflesRefreshing ? 'animate-spin' : ''
                    }`}
                  />
                  <span>{isRafflesRefreshing ? 'SYNCING...' : 'REFRESH'}</span>
                </button>
              </div>
            </div>

            {/* Live Stats Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 text-xs font-mono">
              <div className="p-3 rounded-xl bg-[#0B0B0C] border border-[#242428]">
                <span className="text-[#888885] text-[10px] block uppercase">Live Raffles</span>
                <span className="text-lg font-bold text-[#34D399]">
                  {stats.activeCount} ACTIVE
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0B0B0C] border border-[#242428]">
                <span className="text-[#888885] text-[10px] block uppercase">Total Entries</span>
                <span className="text-lg font-bold text-white">
                  {stats.totalActiveEntries}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#0B0B0C] border border-[#242428]">
                <span className="text-[#888885] text-[10px] block uppercase">Tessera Team</span>
                <span className="text-xs font-bold text-[#A8A8A5] truncate block mt-1">
                  ALPHA COLLECTIVE
                </span>
              </div>
            </div>

            {/* Filter Tabs: Active vs Recently Ended */}
            <div className="flex items-center justify-between border-b border-[#242428] pb-2 text-xs font-mono">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRaffleTab('active')}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-2 ${
                    raffleTab === 'active'
                      ? 'bg-[#10B981] text-black font-bold shadow-[0_0_15px_rgba(16,185,129,0.3)]'
                      : 'bg-[#1C1C21] text-[#A8A8A5] hover:text-white border border-[#2B2D31]'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>ACTIVE NOW ({activeRaffles.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRaffleTab('ended')}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                    raffleTab === 'ended'
                      ? 'bg-white text-black font-bold'
                      : 'bg-[#1C1C21] text-[#A8A8A5] hover:text-white border border-[#2B2D31]'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>RECENTLY ENDED ({endedRaffles.length})</span>
                </button>
              </div>
            </div>

            {/* Raffles List */}
            {isRafflesLoading ? (
              <div className="p-12 text-center text-xs font-mono text-[#888885] space-y-3">
                <div className="w-8 h-8 mx-auto border-2 border-[#10B981] border-t-transparent rounded-full animate-spin" />
                <p>Loading live Discord raffles from Tessera API...</p>
              </div>
            ) : displayedRaffles.length === 0 ? (
              <div className="p-10 rounded-xl bg-[#0B0B0C] border border-[#242428] text-center space-y-3">
                <Ticket className="w-8 h-8 mx-auto text-[#666662]" />
                <div className="text-white font-bold text-sm">
                  {raffleTab === 'active'
                    ? 'All current Discord raffles have drawn!'
                    : 'No recently ended raffles recorded.'}
                </div>
                <p className="text-xs font-sans text-[#888885] max-w-md mx-auto">
                  New whitelists drop multiple times per week. Turn on notifications in the Alpha Collective Discord to enter early.
                </p>
                <a
                  href="https://discord.gg/awSJ7sRYMu"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D71920] text-white text-xs font-mono font-semibold"
                >
                  OPEN DISCORD RAFFLES ↗
                </a>
              </div>
            ) : (
              <div className="space-y-4">
                {displayedRaffles.map((raffle) => {
                  const isActive = raffle.status === 'active';
                  const countdown = formatCountdown(raffle.endAt || (raffle as any).endsAt, nowMs);
                  const runnerName = raffle.runner?.displayName || 'Alpha Collective';
                  const walletType = raffle.requiredWalletType || 'EVM';
                  const fallbackUnavatar = raffle.partnerXHandle
                    ? `https://unavatar.io/x/${encodeURIComponent(raffle.partnerXHandle)}`
                    : 'https://unavatar.io/x/AlphaCollectiv3';
                  const logoSrc = raffle.image || fallbackUnavatar;

                  return (
                    <div
                      key={raffle.raffleId}
                      className={`p-5 rounded-xl border transition-all ${
                        isActive
                          ? 'bg-[#0E0E10] border-[#2B2D31] hover:border-[#10B981]/50'
                          : 'bg-[#0E0E10]/80 border-[#222226]'
                      }`}
                    >
                      <div className="flex flex-col gap-4">
                        {/* Header: Avatar, Title, Status & Timer */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={logoSrc}
                              alt={raffle.title || 'Alpha Collective Raffle'}
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                const img = e.currentTarget as HTMLImageElement;
                                const step = img.dataset.fallbackStep || '';
                                if (!step && raffle.partnerXHandle) {
                                  img.dataset.fallbackStep = 'unavatar';
                                  img.src = `https://unavatar.io/x/${encodeURIComponent(raffle.partnerXHandle)}`;
                                } else if (step !== 'local') {
                                  img.dataset.fallbackStep = 'local';
                                  img.src = '/favicon.svg';
                                }
                              }}
                              className="w-12 h-12 rounded-xl object-cover border border-[#2B2D31] bg-[#141416]"
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <h3 className="text-base sm:text-lg font-bold text-white">
                                  {raffle.title || 'Alpha Collective Raffle'}
                                </h3>
                                {raffle.partnerXHandle && (
                                  <a
                                    href={`https://x.com/${raffle.partnerXHandle}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[11px] font-mono text-[#38BDF8] hover:underline"
                                  >
                                    @{raffle.partnerXHandle}
                                  </a>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] font-mono text-[#888885]">
                                <span>{walletType} WALLET</span>
                                <span>•</span>
                                <span>Runner: {runnerName}</span>
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            {isActive ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#10B981]/15 text-[#34D399] border border-[#10B981]/30 text-xs font-mono font-bold">
                                <Clock className="w-3 h-3 animate-pulse" />
                                {countdown}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 text-[#A8A8A5] text-xs font-mono">
                                ENDED
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Middle Stats Bar: Winners, Entries & Tiers */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 rounded-lg bg-[#141416] border border-[#222226] text-xs font-mono">
                          <div>
                            <span className="text-[#888885] text-[10px] block">TOTAL WINNERS</span>
                            <span className="text-white font-bold text-sm">
                              {raffle.winnerCount || 1} Slots
                            </span>
                          </div>
                          <div>
                            <span className="text-[#888885] text-[10px] block">ENTRIES</span>
                            <span className="text-white font-bold text-sm">
                              {raffle.entryCount || 0}
                            </span>
                          </div>
                          <div className="col-span-2 sm:col-span-1">
                            <span className="text-[#888885] text-[10px] block">TIER SPLIT</span>
                            <div className="flex flex-wrap gap-1 mt-0.5">
                              {Array.isArray(raffle.tiers) && raffle.tiers.length > 0 ? (
                                raffle.tiers.map((t, idx) => (
                                  <span
                                    key={idx}
                                    className="text-[10px] px-1.5 py-0.2 rounded bg-[#202025] text-[#D4D4D0] border border-[#2E2E35]"
                                  >
                                    {t?.name || 'WL'}: {t?.count || 0}
                                  </span>
                                ))
                              ) : (
                                <span className="text-[10px] text-[#A8A8A5]">Standard WL</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Discord Multipliers / Boosts */}
                        {Array.isArray(raffle.roleBoosts) && raffle.roleBoosts.length > 0 && (
                          <div className="p-2.5 rounded-lg bg-[#10B981]/5 border border-[#10B981]/20 space-y-1.5">
                            <div className="text-[10px] font-mono font-bold text-[#34D399] uppercase tracking-wider flex items-center gap-1.5">
                              <Sparkles className="w-3 h-3" />
                              Alpha Collective Discord Role Multipliers
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {raffle.roleBoosts.map((rb, idx) => (
                                <span
                                  key={idx}
                                  className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#141416] text-white border border-[#2B2D31] flex items-center gap-1"
                                >
                                  <span>{rb?.roleName || 'Role'}</span>
                                  <strong className="text-[#10B981]">
                                    {rb?.multiplier && rb.multiplier > 1 ? `${rb.multiplier}x` : 'Eligible'}
                                  </strong>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Action Footer */}
                        <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 border-t border-[#1C1C21]">
                          <a
                            href={raffle.raffleUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-4 py-2 rounded-lg bg-[#10B981] hover:bg-[#059669] text-black text-xs font-mono font-bold flex items-center justify-center gap-1.5 transition-all shadow-[0_0_15px_rgba(16,185,129,0.25)]"
                          >
                            <span>{isActive ? 'ENTER RAFFLE ON TESSERA' : 'VIEW ON TESSERA'}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* PILLAR 2: DAILY MINTS (Discord #daily-mints Sequenced Feed)    */}
        {/* ============================================================== */}
        {pillar === 'daily-mints' && (
          <div className="space-y-6">
            {/* Header info */}
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#3B82F6]/15 text-[#60A5FA] border border-[#3B82F6]/30 text-xs font-mono font-bold flex items-center gap-1.5">
                  <Gift className="w-3.5 h-3.5" />
                  02 / DAILY MINTS
                </span>
                <span className="text-[11px] font-mono text-[#38BDF8] bg-[#0284C7]/10 px-2.5 py-0.5 rounded-full border border-[#0284C7]/25 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8] animate-ping" />
                  FEED: {dailyMintsChannel.channelName}
                </span>
                <span className="text-[10px] font-mono text-[#A8A8A5] bg-[#1E1F22] px-2 py-0.5 rounded-full border border-[#2B2D31]">
                  BATCH: {dailyBatchDate}
                </span>
                {isDailyMintsLive && (
                  <span className="text-[10px] font-mono text-[#34D399] bg-[#10B981]/10 px-2 py-0.5 rounded-full border border-[#10B981]/25">
                    SYNCED LIVE
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-3xl sm:text-4xl font-sans font-bold text-white uppercase tracking-tight">
                    DAILY MINTS SEQUENCE
                  </h2>
                  <p className="mt-1 text-sm font-sans text-[#A8A8A5]">
                    Daily mint drops fetched from our Discord #daily-mints channel and ordered sequentially from #01 onward.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => syncMints(true)}
                    disabled={isDailyMintsSyncing}
                    className="px-3 py-1.5 rounded-lg bg-[#1C1C21] hover:bg-[#25252B] border border-[#2B2D31] text-xs font-mono text-[#E0E0DD] flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                    title="Force refresh Daily Mints from Discord #daily-mints"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 text-[#38BDF8] ${
                        isDailyMintsSyncing ? 'animate-spin' : ''
                      }`}
                    />
                    <span>{isDailyMintsSyncing ? 'SYNCING...' : 'SYNC NOW'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowChannelConfig(!showChannelConfig)}
                    className="p-1.5 rounded-lg bg-[#1C1C21] hover:bg-[#25252B] border border-[#2B2D31] text-[#A8A8A5] hover:text-white transition-colors cursor-pointer"
                    title="Configure Discord #daily-mints Channel ID"
                  >
                    <Info className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Optional Channel ID Config Input */}
            {showChannelConfig && (
              <form
                onSubmit={handleCustomChannelSync}
                className="p-3.5 rounded-xl bg-[#0B0B0C] border border-[#26262B] space-y-2 animate-in fade-in"
              >
                <div className="text-xs font-mono text-white font-semibold flex items-center gap-2">
                  <Radio className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>Daily Mints Channel Sync Settings</span>
                </div>
                <p className="text-[11px] font-sans text-[#888885]">
                  Currently synced to channel ID{' '}
                  <strong className="text-white font-mono">{dailyMintsChannel.channelId}</strong>{' '}
                  ({dailyMintsChannel.channelName}).
                  {dailyMintsSyncedAt && (
                    <span> Last synced: {safeFormatDateTime(dailyMintsSyncedAt, 'datetime')}.</span>
                  )}
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={customChannelInput}
                    onChange={(e) => setCustomChannelInput(e.target.value)}
                    placeholder="Enter Discord Channel ID (e.g. 1510205687886647317)"
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-lg bg-[#141416] border border-[#2B2D31] text-base sm:text-xs font-mono text-white placeholder:text-[#555558] focus:outline-none focus:border-[#38BDF8]"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[#38BDF8] text-black font-mono text-xs font-bold hover:bg-[#0ea5e9] transition-colors cursor-pointer"
                  >
                    SYNC NOW
                  </button>
                </div>
              </form>
            )}

            {/* Filter Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-mono">
              {[
                { id: 'ALL', label: `ALL IN SEQUENCE (${sortedDailyMints.length})` },
                { id: 'FREE', label: 'FREE MINT' },
                { id: 'WL', label: 'WL / AL' },
                { id: 'TODAY', label: 'TODAY' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setMintFilter(tab.id as any)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full border transition-colors cursor-pointer shrink-0 ${
                    mintFilter === tab.id
                      ? 'bg-white text-black font-bold border-white'
                      : 'bg-[#141416] text-[#888885] border-[#29292B] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Sequenced Daily Mints List */}
            {isDailyMintsSyncing && sortedDailyMints.length === 0 ? (
              <div className="p-12 text-center text-xs font-mono text-[#888885] space-y-3">
                <div className="w-8 h-8 mx-auto border-2 border-[#38BDF8] border-t-transparent rounded-full animate-spin" />
                <p>Syncing daily mints in sequence from #daily-mints...</p>
              </div>
            ) : filteredDailyMints.length === 0 ? (
              <div className="p-8 rounded-xl bg-[#0B0B0C] border border-[#242428] text-center space-y-3">
                <Gift className="w-8 h-8 mx-auto text-[#38BDF8]" />
                <div className="text-white font-bold text-sm">
                  {sortedDailyMints.length > 0
                    ? 'No mints match this filter.'
                    : isDailyMintsBotConfigured
                    ? 'No mints posted in the latest daily #daily-mints batch yet.'
                    : '#daily-mints Channel Connected — Awaiting Discord Bot Read Token'}
                </div>
                <p className="text-xs font-sans text-[#888885] max-w-lg mx-auto leading-relaxed">
                  {isDailyMintsBotConfigured
                    ? `Channel ${dailyMintsChannel.channelId} (#daily-mints) is synced daily. New entries posted in Discord will automatically appear here in sequence (#01, #02, #03...).`
                    : `Your #daily-mints webhook resolved to Discord channel ${dailyMintsChannel.channelId}. Because Discord webhooks only send messages and cannot list channel message history, add DISCORD_BOT_TOKEN with Read Message History permission in server Secrets to stream daily mint posts in sequence.`}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => syncMints(true)}
                    className="px-3.5 py-2 rounded-lg bg-[#1C1C21] hover:bg-[#25252B] border border-[#2B2D31] text-white text-xs font-mono font-semibold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#38BDF8]" />
                    RETRY DAILY SYNC
                  </button>
                  <a
                    href={`https://discord.com/channels/${dailyMintsChannel.guildId}/${dailyMintsChannel.channelId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#38BDF8] text-black text-xs font-mono font-bold hover:bg-[#0ea5e9] transition-colors"
                  >
                    OPEN #DAILY-MINTS ON DISCORD
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredDailyMints.map((item) => (
                  <div
                    key={item.id}
                    className="p-5 rounded-xl bg-[#0E0E10] border border-[#2B2D31] hover:border-[#38BDF8]/40 transition-all space-y-4"
                  >
                    {/* Top: Sequence Badge, Title & Metadata */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/35 text-[#38BDF8] font-mono font-bold text-sm flex flex-col items-center justify-center shrink-0">
                          <span className="text-[9px] text-[#38BDF8]/70 leading-none">SEQ</span>
                          <span>#{String(item.sequence).padStart(2, '0')}</span>
                        </div>

                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-lg font-bold text-white">
                              {item.title}
                            </h3>

                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#38BDF8]/15 text-[#38BDF8] border border-[#38BDF8]/30 font-bold">
                              {item.chain}
                            </span>

                            <span
                              className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${
                                String(item.mintPrice || '').toLowerCase().includes('free')
                                  ? 'bg-[#10B981]/15 text-[#34D399] border border-[#10B981]/30'
                                  : 'bg-[#F59E0B]/15 text-[#FBBF24] border border-[#F59E0B]/30'
                              }`}
                            >
                              {item.mintPrice || 'TBA'}
                            </span>

                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#1F1F24] text-[#D4D4D0] border border-[#2B2D31]">
                              {item.status || 'TODAY'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs font-mono text-[#A8A8A5]">
                            <img
                              src={item.author?.avatar || '/assets/team/NFTGuroETH.jpg'}
                              alt={item.author?.name || 'Alpha Team'}
                              className="w-4 h-4 rounded-full object-cover border border-white/20"
                            />
                            <span>
                              Posted by <strong className="text-white">@{item.author?.handle || 'alphacollective'}</strong>
                            </span>
                            <span>•</span>
                            <span>Supply: {item.supply || 'TBA'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="sm:text-right shrink-0 p-2 sm:p-0 rounded-lg bg-[#141416] sm:bg-transparent border sm:border-0 border-[#222226]">
                        <span className="text-[10px] font-mono text-[#888885] block">
                          MINT WINDOW
                        </span>
                        <span className="text-sm font-mono font-bold text-[#38BDF8]">
                          {item.mintTime || 'TBA'}
                        </span>
                      </div>
                    </div>

                    {/* Notes */}
                    {item.notes && (
                      <p className="text-xs sm:text-sm font-sans text-[#C8C8C5] leading-relaxed whitespace-pre-line bg-[#141416] p-3 rounded-lg border border-[#1E1E22]">
                        {item.notes}
                      </p>
                    )}

                    {/* Action Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1C1C21] text-xs font-mono">
                      <span className="text-[11px] text-[#888885]">
                        Posted {safeFormatDateTime(item.postedAt, 'datetime')}
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        {isSafeExternalUrl(item.discordMessageUrl) && (
                          <a
                            href={item.discordMessageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-[#1C1C21] hover:bg-[#25252B] border border-[#2B2D31] text-[#E0E0DD] text-xs font-mono font-medium flex items-center gap-1 transition-colors"
                          >
                            <span>DISCORD POST</span>
                            <ExternalLink className="w-3 h-3 text-[#38BDF8]" />
                          </a>
                        )}
                        {isSafeExternalUrl(item.officialUrl) && (
                          <a
                            href={item.officialUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3.5 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#0ea5e9] text-black text-xs font-mono font-bold flex items-center gap-1 transition-all shadow-[0_0_12px_rgba(56,189,248,0.25)]"
                          >
                            <span>MINT LINK</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* PILLAR 3: X TRENDS                                             */}
        {/* ============================================================== */}
        {pillar === 'trends' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#D71920]/15 text-[#EF4444] border border-[#D71920]/30 text-xs font-mono font-bold flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" />
                03 / X TRENDS
              </span>
              <span className="text-[11px] font-mono text-[#A8A8A5] bg-[#1E1F22] px-2.5 py-0.5 rounded-full border border-[#2B2D31]">
                AWAITING X API CONNECTION
              </span>
            </div>

            <div>
              <h2 className="text-3xl sm:text-4xl font-sans font-bold text-white uppercase tracking-tight">
                CURRENT X TRENDS
              </h2>
              <p className="mt-1 text-sm font-sans text-[#A8A8A5]">
                This section is cleared and ready to stream real-time trending topics from X (Twitter).
              </p>
            </div>

            <div className="p-6 rounded-xl bg-[#0B0B0C] border border-[#242428] space-y-4">
              <div className="text-xs font-mono font-bold text-white uppercase tracking-wider">
                What&apos;s Needed to Show Live X Trends
              </div>
              <ul className="space-y-2.5 text-xs sm:text-sm font-sans text-[#C8C8C5]">
                <li className="flex items-start gap-2">
                  <span className="text-[#EF4444] font-mono font-bold">01.</span>
                  <span>
                    <strong className="text-white">X Developer Account (Basic Tier or higher)</strong> — X&apos;s Free tier does not include Trends endpoints; Basic or higher is required for <code className="text-[#38BDF8]">GET /2/trends/by/woeid/:id</code>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[#EF4444] font-mono font-bold">02.</span>
                  <span>
                    <strong className="text-white">Server Secret (<code className="text-[#38BDF8]">X_BEARER_TOKEN</code>)</strong> — Stored safely on the server so API credentials are never exposed in browser code.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-[#EF4444] font-mono font-bold">03.</span>
                  <span>
                    <strong className="text-white">Target Region WOEID</strong> — Optional location ID (for example <code className="text-[#38BDF8]">1</code> for Worldwide or a specific country WOEID).
                  </span>
                </li>
              </ul>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* PILLAR 4: CRYPTO MARKETS DEEP DIVE                             */}
        {/* ============================================================== */}
        {pillar === 'markets' && (
          <div className="space-y-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 text-xs font-mono font-bold flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5" />
                  04 / CRYPTO MARKETS
                </span>
                <span className="text-[11px] font-mono text-[#34D399] bg-[#10B981]/10 px-2.5 py-0.5 rounded-full border border-[#10B981]/25 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  LIVE SPOT TELEMETRY
                </span>
                {marketsSyncedAt && (
                  <span className="text-[10px] font-mono text-[#A8A8A5] bg-[#1E1F22] px-2 py-0.5 rounded-full border border-[#2B2D31]">
                    UPDATED: {safeFormatDateTime(marketsSyncedAt, 'time')}
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-3xl sm:text-4xl font-sans font-bold text-white uppercase tracking-tight">
                    TOP CRYPTOCURRENCIES
                  </h2>
                  <p className="mt-1 text-sm font-sans text-[#A8A8A5]">
                    Live spot prices, 24h low/high spread ranges, 7-day trendlines, volume, market cap, and distance from ATH.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => refreshMarkets(true)}
                  disabled={isMarketsRefreshing}
                  className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-[#1C1C21] hover:bg-[#25252B] border border-[#2B2D31] text-xs font-mono text-[#E0E0DD] flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-[#A78BFA] ${
                      isMarketsRefreshing ? 'animate-spin' : ''
                    }`}
                  />
                  <span>{isMarketsRefreshing ? 'SYNCING...' : 'REFRESH'}</span>
                </button>
              </div>
            </div>

            {/* Global Market Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono tabular-nums">
              <div className="p-3 rounded-xl bg-[#0B0B0C] border border-[#242428]">
                <span className="text-[#888885] text-[10px] block uppercase">Global Market Cap</span>
                <span className="text-base font-bold text-white">
                  {marketGlobalStats
                    ? formatModalUsdCompact(marketGlobalStats.totalMarketCapUsd)
                    : '—'}
                </span>
                {marketGlobalStats && (
                  <span
                    className={`text-[10px] block mt-0.5 ${
                      Number(marketGlobalStats.marketCapChange24hPct) >= 0
                        ? 'text-[#34D399]'
                        : 'text-[#F87171]'
                    }`}
                  >
                    {Number(marketGlobalStats.marketCapChange24hPct) >= 0 ? '+' : ''}
                    {safeModalFixed(marketGlobalStats.marketCapChange24hPct, 2)}% (24h)
                  </span>
                )}
              </div>

              <div className="p-3 rounded-xl bg-[#0B0B0C] border border-[#242428]">
                <span className="text-[#888885] text-[10px] block uppercase">24h Global Volume</span>
                <span className="text-base font-bold text-[#38BDF8]">
                  {marketGlobalStats
                    ? formatModalUsdCompact(marketGlobalStats.totalVolume24hUsd)
                    : '—'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[#0B0B0C] border border-[#242428]">
                <span className="text-[#888885] text-[10px] block uppercase">BTC Dominance</span>
                <span className="text-base font-bold text-[#F59E0B]">
                  {marketGlobalStats
                    ? `${safeModalFixed(marketGlobalStats.btcDominance, 1, '0.0')}%`
                    : '—'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[#0B0B0C] border border-[#242428]">
                <span className="text-[#888885] text-[10px] block uppercase">Top 24h Mover</span>
                {topGainerCoin ? (
                  <div>
                    <span className="text-base font-bold text-[#34D399]">
                      {topGainerCoin.symbol}{' '}
                      {Number(topGainerCoin.priceChangePercentage24h) >= 0 ? '+' : ''}
                      {safeModalFixed(topGainerCoin.priceChangePercentage24h, 2)}%
                    </span>
                  </div>
                ) : (
                  <span className="text-base font-bold text-[#888885]">—</span>
                )}
              </div>
            </div>

            {/* Sort Filter Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-mono">
              {[
                { id: 'rank', label: 'TOP BY MARKET CAP' },
                { id: 'gainers', label: '24H GAINERS' },
                { id: 'losers', label: '24H LOSERS' },
                { id: 'volume', label: 'HIGHEST VOLUME' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setMarketSort(tab.id as any)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full border transition-colors cursor-pointer shrink-0 ${
                    marketSort === tab.id
                      ? 'bg-white text-black font-bold border-white'
                      : 'bg-[#141416] text-[#888885] border-[#29292B] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Coins List */}
            {isMarketsLoading && sortedMarketCoins.length === 0 ? (
              <div className="p-12 text-center text-xs font-mono text-[#888885] space-y-3">
                <div className="w-8 h-8 mx-auto border-2 border-[#8B5CF6] border-t-transparent rounded-full animate-spin" />
                <p>Loading live cryptocurrency prices & 24h ranges...</p>
              </div>
            ) : marketsError && sortedMarketCoins.length === 0 ? (
              <div className="p-8 rounded-xl bg-[#0B0B0C] border border-[#242428] text-center space-y-3">
                <div className="text-white font-bold text-sm">
                  Unable to reach live crypto market feed
                </div>
                <p className="text-xs font-sans text-[#888885]">
                  {marketsError}
                </p>
                <button
                  type="button"
                  onClick={() => refreshMarkets(true)}
                  className="px-4 py-2 rounded-lg bg-[#8B5CF6] text-white text-xs font-mono font-bold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  RETRY
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {sortedMarketCoins.map((coin) => {
                  const isPos = coin.priceChangePercentage24h >= 0;
                  const range = coin.high24h - coin.low24h;
                  const rawPct =
                    range > 0 ? ((coin.currentPrice - coin.low24h) / range) * 100 : 50;
                  const markerPct = Math.min(Math.max(rawPct, 3), 97);

                  return (
                    <div
                      key={coin.id}
                      className="p-4 sm:p-5 rounded-xl bg-[#0E0E10] border border-[#26262B] hover:border-[#8B5CF6]/45 transition-all space-y-3.5"
                    >
                      {/* Top Row: Rank, Asset, Sparkline & Spot Price */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-[#1C1C21] border border-[#2B2D31] text-[11px] font-mono font-bold text-[#A8A8A5] flex items-center justify-center shrink-0">
                            #{coin.rank}
                          </span>
                          {coin.image && (
                            <img
                              src={coin.image}
                              alt={coin.name}
                              className="w-8 h-8 rounded-full object-cover border border-[#2B2D31] shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className="text-base font-bold text-white truncate">
                                {coin.name}
                              </h3>
                              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#1F1F24] text-[#A8A8A5] border border-[#2B2D31]">
                                {coin.symbol}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-[#888885] mt-0.5 tabular-nums">
                              MCap {formatModalUsdCompact(coin.marketCap)} • Vol {formatModalUsdCompact(coin.volume24h)}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                          {renderCoinSparkline(coin)}

                          <div className="text-right tabular-nums">
                            <div className="text-lg font-mono font-bold text-white">
                              {formatModalSpotPrice(coin.currentPrice)}
                            </div>
                            <span
                              className={`inline-block text-[11px] font-mono font-bold px-2 py-0.5 rounded ${
                                isPos
                                  ? 'bg-[#10B981]/15 text-[#34D399]'
                                  : 'bg-[#EF4444]/15 text-[#F87171]'
                              }`}
                            >
                              {isPos ? '▲ +' : '▼ '}
                              {safeModalFixed(coin.priceChangePercentage24h, 2)}% (24h)
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* 24h Low -> Current -> High Range Bar */}
                      <div className="p-3 rounded-lg bg-[#141416] border border-[#1E1E22] space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                          <span className="text-[#888885]">
                            24H LOW: <strong className="text-white">{formatModalSpotPrice(coin.low24h)}</strong>
                          </span>
                          <span className="hidden sm:inline text-[10px] text-[#A78BFA] uppercase tracking-wider">
                            24H PRICE RANGE
                          </span>
                          <span className="text-[#888885]">
                            24H HIGH: <strong className="text-white">{formatModalSpotPrice(coin.high24h)}</strong>
                          </span>
                        </div>

                        <svg viewBox="0 0 200 10" className="w-full h-2.5 overflow-visible">
                          <defs>
                            <linearGradient id={`modalRange-${coin.id}`} x1="0" y1="0" x2="1" y2="0">
                              <stop offset="0%" stopColor="#8B5CF6" />
                              <stop offset="100%" stopColor="#34D399" />
                            </linearGradient>
                          </defs>
                          <rect x="0" y="2.5" width="200" height="5" rx="2.5" fill="#242429" />
                          <rect
                            x="0"
                            y="2.5"
                            width={(markerPct * 2).toFixed(1)}
                            height="5"
                            rx="2.5"
                            fill={`url(#modalRange-${coin.id})`}
                          />
                          <circle
                            cx={(markerPct * 2).toFixed(1)}
                            cy="5"
                            r="4"
                            fill="#FFFFFF"
                            stroke="#8B5CF6"
                            strokeWidth="1.5"
                          />
                        </svg>
                      </div>

                      {/* Extra Telemetry Row */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
                        <div className="px-2.5 py-1.5 rounded bg-[#0B0B0C] border border-[#1E1E22]">
                          <span className="text-[#888885] text-[10px] block">CIRCULATING SUPPLY</span>
                          <span className="text-white font-semibold">
                            {formatSupplyCompact(coin.circulatingSupply, coin.symbol)}
                          </span>
                        </div>
                        <div className="px-2.5 py-1.5 rounded bg-[#0B0B0C] border border-[#1E1E22]">
                          <span className="text-[#888885] text-[10px] block">ALL-TIME HIGH</span>
                          <span className="text-white font-semibold">
                            {formatModalSpotPrice(coin.ath)}
                          </span>
                        </div>
                        <div className="col-span-2 sm:col-span-1 px-2.5 py-1.5 rounded bg-[#0B0B0C] border border-[#1E1E22]">
                          <span className="text-[#888885] text-[10px] block">FROM ATH</span>
                          <span className="text-[#F87171] font-semibold">
                            {safeModalFixed(coin.athChangePercentage, 1, '0.0')}%
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
