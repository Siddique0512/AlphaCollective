import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowUpRight,
  Ticket,
  TrendingUp,
  Gift,
  Sparkles,
  CheckCircle2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  X,
  ShieldCheck,
  Radio,
  Activity,
} from 'lucide-react';
import { COMMUNITY_WINS_DATA } from '../content/ecosystem';
import { CommunityWin } from '../types';
import { PillarDetailModal, PillarType } from './PillarDetailModal';
import { useTesseraRaffles } from '../hooks/useTesseraRaffles';
import { useDiscordDailyMints } from '../hooks/useDiscordDailyMints';
import { useCryptoMarkets } from '../hooks/useCryptoMarkets';

function safeFixed(val: unknown, digits = 2, fallback = '0.00'): string {
  const n = Number(val);
  return Number.isFinite(n) ? n.toFixed(digits) : fallback;
}

function formatUsdCompact(num: number): string {
  const n = Number(num);
  if (!Number.isFinite(n) || n <= 0) return '$0';
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  return `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

function formatSpotPrice(price: number): string {
  const n = Number(price);
  if (!Number.isFinite(n)) return '$0.00';
  if (n >= 1000) {
    return `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  }
  if (n >= 1) {
    return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;
}

interface WhatWeDoProps {
  openRafflesSignal?: number;
}

export const WhatWeDo: React.FC<WhatWeDoProps> = ({
  openRafflesSignal = 0,
}) => {
  const tessera = useTesseraRaffles();
  const dailyMints = useDiscordDailyMints();
  const cryptoMarkets = useCryptoMarkets(12);
  const [activeScreenshotWin, setActiveScreenshotWin] = useState<CommunityWin | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [activePillarModal, setActivePillarModal] = useState<PillarType | null>(null);
  const [winSlideIndex, setWinSlideIndex] = useState<number>(0);
  const [isWinSliderPaused, setIsWinSliderPaused] = useState<boolean>(false);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  useEffect(() => {
    if (openRafflesSignal > 0) {
      setActivePillarModal('raffles');
    }
  }, [openRafflesSignal]);
  const handlePrevScreenshot = useCallback(() => {
    if (!activeScreenshotWin) return;
    const currentIndex = COMMUNITY_WINS_DATA.findIndex((w) => w.id === activeScreenshotWin.id);
    const prevIndex = (currentIndex - 1 + COMMUNITY_WINS_DATA.length) % COMMUNITY_WINS_DATA.length;
    setActiveScreenshotWin(COMMUNITY_WINS_DATA[prevIndex]);
    setZoomLevel(1);
  }, [activeScreenshotWin]);

  const handleNextScreenshot = useCallback(() => {
    if (!activeScreenshotWin) return;
    const currentIndex = COMMUNITY_WINS_DATA.findIndex((w) => w.id === activeScreenshotWin.id);
    const nextIndex = (currentIndex + 1) % COMMUNITY_WINS_DATA.length;
    setActiveScreenshotWin(COMMUNITY_WINS_DATA[nextIndex]);
    setZoomLevel(1);
  }, [activeScreenshotWin]);

  // Keyboard controls for 4K lightbox
  useEffect(() => {
    if (!activeScreenshotWin) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveScreenshotWin(null);
        setZoomLevel(1);
      } else if (e.key === 'ArrowLeft') {
        handlePrevScreenshot();
      } else if (e.key === 'ArrowRight') {
        handleNextScreenshot();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeScreenshotWin, handlePrevScreenshot, handleNextScreenshot]);

  // Auto-advance Community Wins slider
  useEffect(() => {
    if (COMMUNITY_WINS_DATA.length <= 1 || isWinSliderPaused || activeScreenshotWin) return;
    const timer = setInterval(() => {
      setWinSlideIndex((prev) => (prev + 1) % COMMUNITY_WINS_DATA.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [isWinSliderPaused, activeScreenshotWin]);

  const handlePrevWinSlide = useCallback(() => {
    if (COMMUNITY_WINS_DATA.length === 0) return;
    setWinSlideIndex(
      (prev) => (prev - 1 + COMMUNITY_WINS_DATA.length) % COMMUNITY_WINS_DATA.length
    );
  }, []);

  const handleNextWinSlide = useCallback(() => {
    if (COMMUNITY_WINS_DATA.length === 0) return;
    setWinSlideIndex((prev) => (prev + 1) % COMMUNITY_WINS_DATA.length);
  }, []);

  return (
    <section
      id="what-we-do-section"
      className="bg-[#0B0B0C] text-[#F5F5F3] py-16 sm:py-32 border-b border-[#29292B] relative select-none"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 sm:mb-16 gap-4 sm:gap-6">
          <div>
            <h2 className="text-3xl sm:text-5xl md:text-6xl font-sans font-bold text-white uppercase tracking-tight">
              WHAT WE <span className="text-[#A8A8A5] font-light">DO</span>
            </h2>
          </div>
        </div>

        {/* 4 Large Enhanced Interactive Experience Panels */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-8 mb-16 sm:mb-24">
          
          {/* ============================================================== */}
          {/* PILLAR 1: RAFFLES                                              */}
          {/* ============================================================== */}
          <div
            id="pillar-card-raffles"
            onClick={() => setActivePillarModal('raffles')}
            className="group relative bg-[#141416] border border-[#26262B] hover:border-[#10B981]/50 rounded-2xl p-5 sm:p-8 flex flex-col justify-between min-h-0 sm:min-h-[460px] transition-all duration-300 shadow-[0_10px_35px_rgba(0,0,0,0.6)] hover:shadow-[0_0_35px_rgba(16,185,129,0.12)] cursor-pointer overflow-hidden"
          >
            {/* Ambient Corner Glow */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.08)_0%,transparent_70%)] pointer-events-none group-hover:scale-110 transition-transform duration-500" />
            
            {/* Large Watermark Number */}
            <div className="absolute -bottom-6 -right-4 font-sans font-bold text-7xl sm:text-9xl text-[#1A1A1E] select-none pointer-events-none group-hover:text-[#1F2321] transition-colors duration-300">
              01
            </div>

            {/* Top Row: Identifier, Status & Badge */}
            <div className="flex flex-wrap items-center justify-between gap-2 relative z-10">
              <span className="text-xs font-mono font-medium text-[#888885] tracking-wider uppercase">
                01 / RAFFLES
              </span>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#10B981]/10 text-[#34D399] border border-[#10B981]/25 text-[10px] font-mono">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                  {tessera.stats.activeCount} LIVE ON DISCORD
                </span>

                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0B0B0C] border border-[#29292B] text-[10px] font-sans font-medium text-[#A8A8A5] uppercase tracking-wider">
                  <Ticket className="w-3.5 h-3.5 text-[#34D399]" />
                  <span>TESSERA</span>
                </div>
              </div>
            </div>

            {/* Title & Tagline */}
            <div className="space-y-1.5 relative z-10 mt-5">
              <div className="flex items-center gap-2">
                <h3 className="text-2xl sm:text-3xl font-sans font-bold text-white uppercase tracking-tight leading-none group-hover:translate-x-1 transition-transform">
                  RAFFLES
                </h3>
                <span className="text-[10px] font-mono font-bold text-[#34D399] bg-[#10B981]/15 px-2 py-0.5 rounded border border-[#10B981]/30">
                  500+ DRAWN
                </span>
              </div>
            </div>

            {/* Dynamic Live Tessera Micro-Widget */}
            <div className="bg-[#0B0B0C] border border-[#1F1F24] rounded-xl p-3.5 my-4 space-y-2.5 relative z-10 group-hover:border-[#10B981]/30 transition-colors">
              <div className="flex items-center justify-between text-[11px] font-mono border-b border-[#1A1A1F] pb-2">
                <span className="text-white font-semibold flex items-center gap-1.5 truncate pr-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                  <span className="truncate">
                    {tessera.activeRaffles.length > 0
                      ? `Active: ${tessera.activeRaffles
                          .filter(Boolean)
                          .map((r) => String(r.title || 'Raffle'))
                          .join(' & ')}`
                      : 'Tessera Discord Raffles Synced'}
                  </span>
                </span>
                <span className="text-[10px] text-[#34D399] bg-[#10B981]/10 px-1.5 py-0.5 rounded border border-[#10B981]/20 shrink-0">
                  TESSERA LIVE
                </span>
              </div>

              {/* Active Raffles Preview Rows */}
              {tessera.activeRaffles.length > 0 ? (
                <div className="space-y-1.5">
                  {tessera.activeRaffles.slice(0, 2).map((r) => (
                    <div
                      key={r.raffleId}
                      className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded bg-[#141416] border border-[#222226] text-[10px] font-mono"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={
                            r.image ||
                            (r.partnerXHandle
                              ? `https://unavatar.io/x/${encodeURIComponent(r.partnerXHandle)}`
                              : '/favicon.svg')
                          }
                          alt={r.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const img = e.currentTarget as HTMLImageElement;
                            const step = img.dataset.fallbackStep || '';
                            if (!step && r.partnerXHandle) {
                              img.dataset.fallbackStep = 'unavatar';
                              img.src = `https://unavatar.io/x/${encodeURIComponent(r.partnerXHandle)}`;
                            } else if (step !== 'local') {
                              img.dataset.fallbackStep = 'local';
                              img.src = '/favicon.svg';
                            }
                          }}
                          className="w-5 h-5 rounded object-cover border border-[#2C2C32] shrink-0"
                        />
                        <span className="text-white font-bold truncate">{r.title}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[#34D399] font-bold">{r.winnerCount} WL</span>
                        <span className="text-[#888885]">•</span>
                        <span className="text-[#A8A8A5]">{r.entryCount} Entries</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 text-center text-[10px] font-mono py-1 px-1.5 rounded bg-[#141416] border border-[#222226]">
                  <div>
                    <span className="text-[#888885] text-[9px] block">TOTAL RAFFLES</span>
                    <span className="text-[#34D399] font-bold">500+ Raffles</span>
                  </div>
                  <div>
                    <span className="text-[#888885] text-[9px] block">FLASH DROPS</span>
                    <span className="text-[#F59E0B] font-bold">Daily Discord</span>
                  </div>
                </div>
              )}

              {/* 3 Live Metrics */}
              <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-mono">
                <div className="p-2 rounded bg-[#141416] border border-[#222226]">
                  <span className="text-[#888885] text-[9px] block">ACTIVE NOW</span>
                  <span className="text-[#34D399] font-bold">
                    {tessera.stats.activeCount} {tessera.stats.activeCount === 1 ? 'Raffle' : 'Raffles'}
                  </span>
                </div>
                <div className="p-2 rounded bg-[#141416] border border-[#222226]">
                  <span className="text-[#888885] text-[9px] block">LIVE SLOTS</span>
                  <span className="text-white font-bold">{tessera.stats.totalActiveWinners} Winners</span>
                </div>
                <div className="p-2 rounded bg-[#141416] border border-[#222226]">
                  <span className="text-[#888885] text-[9px] block">ENTRANTS</span>
                  <span className="text-[#38BDF8] font-bold">{tessera.stats.totalActiveEntries} Joined</span>
                </div>
              </div>

              {/* Interactive Modal Trigger */}
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-1 text-[10px] font-mono text-[#888885]">
                  <CheckCircle2 className="w-3 h-3 text-[#10B981]" />
                  <span>Synced with Discord & Tessera</span>
                </div>
                <span className="px-2 py-1 rounded bg-[#1A1A1E] text-[10px] font-mono text-[#34D399] font-semibold border border-[#26262B] group-hover:bg-[#10B981] group-hover:text-black transition-colors flex items-center gap-1">
                  <Ticket className="w-3 h-3" />
                  ACTIVE RAFFLES
                </span>
              </div>
            </div>

            {/* Bottom Status Line */}
            <div className="pt-3 border-t border-[#222225] flex items-center justify-between relative z-10 text-[11px] font-sans font-medium text-[#777775]">
              <span>ALPHA COLLECTIVE × TESSERA</span>
              <span className="group-hover:text-white transition-colors flex items-center gap-1 font-mono">
                VIEW ACTIVE RAFFLES <ArrowUpRight className="w-3 h-3 text-[#10B981]" />
              </span>
            </div>
          </div>

          {/* ============================================================== */}
          {/* PILLAR 2: DAILY MINTS                                          */}
          {/* ============================================================== */}
          <div
            id="pillar-card-daily-mints"
            onClick={() => setActivePillarModal('daily-mints')}
            className="group relative bg-[#141416] border border-[#26262B] hover:border-[#38BDF8]/50 rounded-2xl p-5 sm:p-8 flex flex-col justify-between min-h-0 sm:min-h-[460px] transition-all duration-300 shadow-[0_10px_35px_rgba(0,0,0,0.6)] hover:shadow-[0_0_35px_rgba(56,189,248,0.12)] cursor-pointer overflow-hidden"
          >
            {/* Ambient Corner Glow */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-[radial-gradient(circle_at_top_right,rgba(56,189,248,0.08)_0%,transparent_70%)] pointer-events-none group-hover:scale-110 transition-transform duration-500" />
            
            {/* Large Watermark Number */}
            <div className="absolute -bottom-6 -right-4 font-sans font-bold text-7xl sm:text-9xl text-[#1A1A1E] select-none pointer-events-none group-hover:text-[#18232E] transition-colors duration-300">
              02
            </div>

            {/* Top Row: Identifier, Status & Badge */}
            <div className="flex flex-wrap items-center justify-between gap-2 relative z-10">
              <span className="text-xs font-mono font-medium text-[#888885] tracking-wider uppercase">
                02 / DAILY MINTS
              </span>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#38BDF8]/10 text-[#38BDF8] border border-[#38BDF8]/25 text-[10px] font-mono">
                  <Sparkles className="w-3 h-3 text-[#38BDF8] animate-pulse" />
                  {dailyMints.mints.length > 0
                    ? `${dailyMints.mints.length} IN SEQUENCE`
                    : '#DAILY-MINTS'}
                </span>

                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0B0B0C] border border-[#29292B] text-[10px] font-sans font-medium text-[#A8A8A5] uppercase tracking-wider">
                  <Gift className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>DAILY SCHEDULE</span>
                </div>
              </div>
            </div>

            {/* Title & Tagline */}
            <div className="space-y-1.5 relative z-10 mt-5">
              <h3 className="text-2xl sm:text-3xl font-sans font-bold text-white uppercase tracking-tight leading-none group-hover:translate-x-1 transition-transform">
                DAILY MINTS
              </h3>
              <p className="text-sm sm:text-base font-sans font-medium text-[#C8C8C5] tracking-wide">
                Today&apos;s curated mint lineup in sequence.
              </p>
              <p className="text-xs font-sans text-[#888885] leading-relaxed">
                Synced daily from our Discord #daily-mints feed and displayed in chronological sequence from #01 onward.
              </p>
            </div>

            {/* Dynamic Interactive Micro-Widget */}
            <div className="bg-[#0B0B0C] border border-[#1F1F24] rounded-xl p-3.5 my-4 space-y-2.5 relative z-10 group-hover:border-[#38BDF8]/30 transition-colors">
              <div className="flex items-center justify-between text-[11px] font-mono border-b border-[#1A1A1F] pb-2">
                <span className="text-white font-semibold flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-[#38BDF8]" />
                  Discord Feed: #{String(dailyMints.channel?.channelName || 'daily-mints').replace('#', '')}
                </span>
                {dailyMints.liveConnected ? (
                  <span className="text-[10px] text-[#34D399] flex items-center gap-1 font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    SYNCED LIVE
                  </span>
                ) : (
                  <span className="text-[10px] text-[#38BDF8] flex items-center gap-1 font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8]" />
                    {dailyMints.isSyncing ? 'SYNCING...' : 'CHANNEL LINKED'}
                  </span>
                )}
              </div>

              {/* Sequenced Daily Mint Previews */}
              {dailyMints.mints.length > 0 ? (
                <div className="space-y-1.5 text-[10px] font-mono">
                  {dailyMints.mints.slice(0, 3).map((mint) => (
                    <div
                      key={mint.id}
                      className="flex items-center justify-between gap-2 bg-[#141416] p-2 rounded-lg border border-[#222226]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded bg-[#38BDF8]/15 border border-[#38BDF8]/30 text-[#38BDF8] font-bold text-[10px] flex items-center justify-center shrink-0">
                          {String(mint.sequence).padStart(2, '0')}
                        </span>
                        <div className="space-y-0.5 min-w-0">
                          <div className="text-white font-bold text-xs truncate">
                            {mint.title}
                          </div>
                          <div className="text-[10px] text-[#888885] truncate">
                            {mint.chain} • {mint.mintTime}
                          </div>
                        </div>
                      </div>
                      <span className="text-[#34D399] font-bold shrink-0">
                        {mint.mintPrice}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-[#141416] p-3 rounded-lg border border-[#222226] text-[10px] font-mono space-y-1">
                  <div className="flex items-center justify-between text-white font-semibold">
                    <span>Channel #daily-mints Connected</span>
                    <span className="text-[#38BDF8]">DAILY SYNC</span>
                  </div>
                  <p className="text-[#888885] font-sans text-[11px] leading-relaxed">
                    {dailyMints.isSyncing
                      ? 'Fetching today’s sequential mint drops from Discord...'
                      : dailyMints.botConfigured
                      ? 'No new mint entries posted in the current daily batch yet.'
                      : 'Open to view the sequential Daily Mints feed and complete live bot token setup.'}
                  </p>
                </div>
              )}

              {/* Sequence Footer */}
              <div className="flex items-center justify-between pt-1 text-[10px] font-mono">
                <span className="text-[#888885]">
                  Sequence Order:{' '}
                  <strong className="text-white">
                    #{String(1).padStart(2, '0')} → #{String(Math.max(dailyMints.mints.length, 1)).padStart(2, '0')}
                  </strong>
                </span>
                <span className="text-[#38BDF8] font-semibold">
                  BATCH: {dailyMints.dailyBatchDate}
                </span>
              </div>
            </div>

            {/* Bottom Status Line */}
            <div className="pt-3 border-t border-[#222225] flex items-center justify-between relative z-10 text-[11px] font-sans font-medium text-[#777775]">
              <span>ALPHA DAILY MINTS</span>
              <span className="group-hover:text-white transition-colors flex items-center gap-1 font-mono">
                VIEW DAILY MINTS <ArrowUpRight className="w-3 h-3 text-[#38BDF8]" />
              </span>
            </div>
          </div>

          {/* ============================================================== */}
          {/* PILLAR 3: X TRENDS                                             */}
          {/* ============================================================== */}
          <div
            id="pillar-card-trends"
            onClick={() => setActivePillarModal('trends')}
            className="group relative bg-[#141416] border border-[#26262B] hover:border-[#D71920]/50 rounded-2xl p-5 sm:p-8 flex flex-col justify-between min-h-0 sm:min-h-[460px] transition-all duration-300 shadow-[0_10px_35px_rgba(0,0,0,0.6)] hover:shadow-[0_0_35px_rgba(215,25,32,0.12)] cursor-pointer overflow-hidden"
          >
            {/* Ambient Corner Glow */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-[radial-gradient(circle_at_top_right,rgba(215,25,32,0.08)_0%,transparent_70%)] pointer-events-none group-hover:scale-110 transition-transform duration-500" />
            
            {/* Large Watermark Number */}
            <div className="absolute -bottom-6 -right-4 font-sans font-bold text-7xl sm:text-9xl text-[#1A1A1E] select-none pointer-events-none group-hover:text-[#231E1F] transition-colors duration-300">
              03
            </div>

            {/* Top Row: Identifier, Status & Badge */}
            <div className="flex flex-wrap items-center justify-between gap-2 relative z-10">
              <span className="text-xs font-mono font-medium text-[#888885] tracking-wider uppercase">
                03 / TRENDS
              </span>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0B0B0C] border border-[#29292B] text-[10px] font-sans font-medium text-[#A8A8A5] uppercase tracking-wider">
                  <TrendingUp className="w-3.5 h-3.5 text-[#EF4444]" />
                  <span>X TRENDS</span>
                </div>
              </div>
            </div>

            {/* Title & Tagline */}
            <div className="space-y-1.5 relative z-10 mt-5">
              <h3 className="text-2xl sm:text-3xl font-sans font-bold text-white uppercase tracking-tight leading-none group-hover:translate-x-1 transition-transform">
                TRENDS
              </h3>
              <p className="text-sm sm:text-base font-sans font-medium text-[#C8C8C5] tracking-wide">
                Live trending topics on X.
              </p>
              <p className="text-xs font-sans text-[#888885] leading-relaxed">
                Real-time X (Twitter) trends feed — awaiting X API connection.
              </p>
            </div>

            {/* Clean Empty State Pending X API Integration */}
            <div className="bg-[#0B0B0C] border border-[#1F1F24] rounded-xl p-4 my-4 space-y-2 relative z-10 group-hover:border-[#D71920]/30 transition-colors">
              <div className="flex items-center justify-between text-[11px] font-mono border-b border-[#1A1A1F] pb-2">
                <span className="text-white font-semibold flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-[#EF4444]" />
                  Source: X (Twitter) Trends API
                </span>
                <span className="text-[10px] text-[#888885] font-bold">
                  SETUP REQUIRED
                </span>
              </div>
              <p className="text-xs font-sans text-[#888885] leading-relaxed py-2">
                No trends displayed yet. Connect an X API Bearer Token (Basic tier or higher) to stream current X trends here.
              </p>
            </div>

            {/* Bottom Status Line */}
            <div className="pt-3 border-t border-[#222225] flex items-center justify-between relative z-10 text-[11px] font-sans font-medium text-[#777775]">
              <span>X TRENDS FEED</span>
              <span className="group-hover:text-white transition-colors flex items-center gap-1 font-mono">
                VIEW REQUIREMENTS <ArrowUpRight className="w-3 h-3 text-[#D71920]" />
              </span>
            </div>
          </div>

          {/* ============================================================== */}
          {/* ============================================================== */}
          {/* PILLAR 4: CRYPTO MARKETS                                       */}
          {/* ============================================================== */}
          <div
            id="pillar-card-markets"
            onClick={() => setActivePillarModal('markets')}
            className="group relative bg-[#141416] border border-[#26262B] hover:border-[#8B5CF6]/50 rounded-2xl p-5 sm:p-8 flex flex-col justify-between min-h-0 sm:min-h-[460px] transition-all duration-300 shadow-[0_10px_35px_rgba(0,0,0,0.6)] hover:shadow-[0_0_35px_rgba(139,92,246,0.12)] cursor-pointer overflow-hidden"
          >
            {/* Ambient Corner Glow */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-[radial-gradient(circle_at_top_right,rgba(139,92,246,0.08)_0%,transparent_70%)] pointer-events-none group-hover:scale-110 transition-transform duration-500" />
            
            {/* Large Watermark Number */}
            <div className="absolute -bottom-6 -right-4 font-sans font-bold text-7xl sm:text-9xl text-[#1A1A1E] select-none pointer-events-none group-hover:text-[#211F25] transition-colors duration-300">
              04
            </div>

            {/* Top Row: Identifier, Status & Badge */}
            <div className="flex flex-wrap items-center justify-between gap-2 relative z-10">
              <span className="text-xs font-mono font-medium text-[#888885] tracking-wider uppercase">
                04 / MARKETS
              </span>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {cryptoMarkets.globalStats && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#8B5CF6]/10 text-[#A78BFA] border border-[#8B5CF6]/25 text-[10px] font-mono">
                    <Activity className="w-3 h-3 text-[#A78BFA]" />
                    BTC {safeFixed(cryptoMarkets.globalStats.btcDominance, 1, '0.0')}% DOM
                  </span>
                )}

                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0B0B0C] border border-[#29292B] text-[10px] font-sans font-medium text-[#A8A8A5] uppercase tracking-wider">
                  <TrendingUp className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>LIVE PRICES</span>
                </div>
              </div>
            </div>

            {/* Title & Tagline */}
            <div className="space-y-1.5 relative z-10 mt-5">
              <h3 className="text-2xl sm:text-3xl font-sans font-bold text-white uppercase tracking-tight leading-none group-hover:translate-x-1 transition-transform">
                CRYPTO MARKETS
              </h3>
              <p className="text-sm sm:text-base font-sans font-medium text-[#C8C8C5] tracking-wide">
                Live prices, 24h ranges & market leaders.
              </p>
              <p className="text-xs font-sans text-[#888885] leading-relaxed">
                Real-time spot prices, 24-hour low/high spread bars, volume, and market cap across top cryptocurrencies.
              </p>
            </div>

            {/* Dynamic Live Crypto Market Micro-Widget */}
            <div className="bg-[#0B0B0C] border border-[#1F1F24] rounded-xl p-3.5 my-4 space-y-2.5 relative z-10 group-hover:border-[#8B5CF6]/30 transition-colors">
              <div className="flex items-center justify-between text-[11px] font-mono border-b border-[#1A1A1F] pb-2">
                <span className="text-white font-semibold flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-[#A78BFA]" />
                  Top Spot Markets (USD)
                </span>
                <span className="text-[10px] text-[#34D399] flex items-center gap-1 font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {cryptoMarkets.isLoading ? 'LOADING...' : 'LIVE 24H'}
                </span>
              </div>

              {cryptoMarkets.coins.length > 0 ? (
                <div className="space-y-2 text-[10px] font-mono">
                  {cryptoMarkets.coins
                    .filter((c) => c && !['USDT', 'USDC', 'FDUSD', 'DAI'].includes(String(c.symbol || '').toUpperCase()))
                    .slice(0, 3)
                    .map((coin) => {
                      const pct24h = Number.isFinite(Number(coin.priceChangePercentage24h))
                        ? Number(coin.priceChangePercentage24h)
                        : 0;
                      const currentPrice = Number.isFinite(Number(coin.currentPrice))
                        ? Number(coin.currentPrice)
                        : 0;
                      const high24h = Number.isFinite(Number(coin.high24h))
                        ? Number(coin.high24h)
                        : currentPrice;
                      const low24h = Number.isFinite(Number(coin.low24h))
                        ? Number(coin.low24h)
                        : currentPrice;
                      const isPos = pct24h >= 0;
                      const range = high24h - low24h;
                      const rawPct =
                        range > 0
                          ? ((currentPrice - low24h) / range) * 100
                          : 50;
                      const markerPct = Math.min(Math.max(Number.isFinite(rawPct) ? rawPct : 50, 4), 96);

                      return (
                        <div
                          key={coin.id}
                          className="bg-[#141416] p-2.5 rounded-lg border border-[#222226] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {coin.image && (
                                <img
                                  src={coin.image}
                                  alt={coin.symbol}
                                  className="w-4 h-4 rounded-full object-cover shrink-0"
                                />
                              )}
                              <span className="text-white font-bold text-xs">
                                {coin.symbol}
                              </span>
                              <span className="text-[#888885] truncate">
                                {coin.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0 tabular-nums">
                              <span className="text-white font-bold text-xs">
                                {formatSpotPrice(currentPrice)}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                                  isPos
                                    ? 'bg-[#10B981]/15 text-[#34D399]'
                                    : 'bg-[#EF4444]/15 text-[#F87171]'
                                }`}
                              >
                                {isPos ? '+' : ''}
                                {safeFixed(pct24h, 2)}%
                              </span>
                            </div>
                          </div>

                          {/* 24h Low - High Range Bar */}
                          <div className="flex items-center gap-2 text-[9px] text-[#888885] tabular-nums">
                            <span className="shrink-0">L {formatSpotPrice(coin.low24h)}</span>
                            <svg viewBox="0 0 100 8" className="flex-1 h-2 overflow-visible">
                              <defs>
                                <linearGradient id={`cardRange-${coin.id}`} x1="0" y1="0" x2="1" y2="0">
                                  <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.8" />
                                  <stop offset="100%" stopColor="#34D399" stopOpacity="1" />
                                </linearGradient>
                              </defs>
                              <rect x="0" y="2" width="100" height="4" rx="2" fill="#242429" />
                              <rect
                                x="0"
                                y="2"
                                width={markerPct.toFixed(1)}
                                height="4"
                                rx="2"
                                fill={`url(#cardRange-${coin.id})`}
                              />
                              <circle
                                cx={markerPct.toFixed(1)}
                                cy="4"
                                r="3.2"
                                fill="#FFFFFF"
                                stroke="#8B5CF6"
                                strokeWidth="1.2"
                              />
                            </svg>
                            <span className="shrink-0">H {formatSpotPrice(coin.high24h)}</span>
                          </div>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <div className="bg-[#141416] p-3 rounded-lg border border-[#222226] text-[10px] font-mono text-[#888885]">
                  {cryptoMarkets.error
                    ? 'Unable to reach market feed right now. Open to retry.'
                    : 'Fetching top cryptocurrency prices & 24h ranges...'}
                </div>
              )}

              {/* Global Market Cap & 24h Volume Strip */}
              <div className="flex items-center justify-between pt-1 text-[10px] font-mono tabular-nums">
                <span className="text-[#888885]">
                  MCAP:{' '}
                  <strong className="text-white">
                    {cryptoMarkets.globalStats
                      ? formatUsdCompact(cryptoMarkets.globalStats.totalMarketCapUsd)
                      : '—'}
                  </strong>
                </span>
                <span className="text-[#A78BFA] font-bold">
                  24H VOL:{' '}
                  {cryptoMarkets.globalStats
                    ? formatUsdCompact(cryptoMarkets.globalStats.totalVolume24hUsd)
                    : '—'}
                </span>
              </div>
            </div>

            {/* Bottom Status Line */}
            <div className="pt-3 border-t border-[#222225] flex items-center justify-between relative z-10 text-[11px] font-sans font-medium text-[#777775]">
              <span>TOP 12 CURRENCIES • 24H TELEMETRY</span>
              <span className="group-hover:text-white transition-colors flex items-center gap-1 font-mono">
                VIEW MARKET BOARD <ArrowUpRight className="w-3 h-3 text-[#8B5CF6]" />
              </span>
            </div>
          </div>

        </div>

        {/* ============================================================== */}
        {/* SUBSECTION: COMMUNITY WINS                                     */}
        {/* ============================================================== */}
        <div className="pt-12 border-t border-[#1C1C20]">
          
          {/* Wins Header */}
          <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <h3 className="text-2xl sm:text-4xl md:text-5xl font-sans font-bold text-white uppercase tracking-tight">
              COMMUNITY <span className="text-[#A8A8A5] font-light">WINS</span>
            </h3>
            {COMMUNITY_WINS_DATA.length > 1 && (
              <span className="text-xs font-mono text-[#888885]">
                {String(winSlideIndex + 1).padStart(2, '0')} /{' '}
                {String(COMMUNITY_WINS_DATA.length).padStart(2, '0')}
              </span>
            )}
          </div>

          {/* Framed Slider Carousel */}
          {COMMUNITY_WINS_DATA.length > 0 && (
            <div
              className="relative max-w-xl mx-auto"
              onMouseEnter={() => setIsWinSliderPaused(true)}
              onMouseLeave={() => setIsWinSliderPaused(false)}
              onTouchStart={(e) => {
                setIsWinSliderPaused(true);
                setTouchStartX(e.touches[0]?.clientX ?? null);
              }}
              onTouchEnd={(e) => {
                const endX = e.changedTouches[0]?.clientX ?? null;
                if (touchStartX !== null && endX !== null) {
                  const deltaX = endX - touchStartX;
                  if (deltaX > 45) {
                    handlePrevWinSlide();
                  } else if (deltaX < -45) {
                    handleNextWinSlide();
                  }
                }
                setTouchStartX(null);
                setIsWinSliderPaused(false);
              }}
            >
              {/* Side Navigation Arrows (Desktop) */}
              {COMMUNITY_WINS_DATA.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrevWinSlide}
                    aria-label="Previous slide"
                    className="hidden sm:flex items-center justify-center absolute -left-14 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#141416]/90 hover:bg-[#1E1E24] border border-[#2B2D31] hover:border-[#38BDF8]/50 text-white shadow-lg transition-all hover:scale-105 cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextWinSlide}
                    aria-label="Next slide"
                    className="hidden sm:flex items-center justify-center absolute -right-14 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#141416]/90 hover:bg-[#1E1E24] border border-[#2B2D31] hover:border-[#38BDF8]/50 text-white shadow-lg transition-all hover:scale-105 cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              {/* Outer Framed Card */}
              <div className="rounded-2xl bg-gradient-to-b from-[#171923] to-[#0F1014] border border-[#2A2D3A] p-2.5 sm:p-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
                <div className="overflow-hidden rounded-xl bg-[#0B0B0C] border border-[#1E2029]">
                  <div
                    className="flex transition-transform duration-500 ease-out"
                    style={{ transform: `translateX(-${winSlideIndex * 100}%)` }}
                  >
                    {COMMUNITY_WINS_DATA.map((win) => (
                      <div
                        key={win.id}
                        id={`screenshot-card-${win.id}`}
                        onClick={() => {
                          setActiveScreenshotWin(win);
                          setZoomLevel(1);
                        }}
                        className="w-full shrink-0 flex items-center justify-center bg-[#0B0B0C] cursor-pointer group"
                      >
                        <img
                          src={win.screenshotUrl}
                          alt={win.project}
                          className="w-full h-[300px] sm:h-[520px] object-contain transition-transform duration-300 group-hover:scale-[1.01]"
                          referrerPolicy="no-referrer"
                          loading="lazy"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Mobile Navigation Controls (< sm) */}
              {COMMUNITY_WINS_DATA.length > 1 && (
                <div className="flex sm:hidden items-center justify-between gap-3 mt-4">
                  <button
                    type="button"
                    onClick={handlePrevWinSlide}
                    aria-label="Previous slide"
                    className="min-h-[44px] px-4 rounded-xl bg-[#141416] active:bg-[#1E1E24] border border-[#2B2D31] text-white text-xs font-mono flex items-center gap-1.5 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>PREV</span>
                  </button>
                  <span className="text-xs font-mono text-[#888885]">
                    {winSlideIndex + 1} / {COMMUNITY_WINS_DATA.length}
                  </span>
                  <button
                    type="button"
                    onClick={handleNextWinSlide}
                    aria-label="Next slide"
                    className="min-h-[44px] px-4 rounded-xl bg-[#141416] active:bg-[#1E1E24] border border-[#2B2D31] text-white text-xs font-mono flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>NEXT</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Bottom Dot / Active Pill Indicators (Single-Row Windowed) */}
              {COMMUNITY_WINS_DATA.length > 1 && (
                <div className="hidden sm:flex mt-5 items-center justify-center gap-2">
                  {(() => {
                    const total = COMMUNITY_WINS_DATA.length;
                    const maxVisible = 9;
                    const visibleCount = Math.min(total, maxVisible);
                    const start =
                      total <= maxVisible
                        ? 0
                        : Math.max(
                            0,
                            Math.min(
                              winSlideIndex - Math.floor(maxVisible / 2),
                              total - maxVisible
                            )
                          );
                    const end = start + visibleCount;

                    return COMMUNITY_WINS_DATA.slice(start, end).map((win, offset) => {
                      const idx = start + offset;
                      const isActive = idx === winSlideIndex;
                      const isOuterEdge =
                        total > maxVisible &&
                        ((idx === start && start > 0) ||
                          (idx === end - 1 && end < total));

                      return (
                        <button
                          key={win.id}
                          type="button"
                          onClick={() => setWinSlideIndex(idx)}
                          aria-label={`Go to community win ${idx + 1}`}
                          className={`rounded-full transition-all duration-300 cursor-pointer ${
                            isActive
                              ? 'w-7 h-2 bg-[#38BDF8] shadow-[0_0_12px_rgba(56,189,248,0.55)]'
                              : isOuterEdge
                              ? 'w-1.5 h-1.5 bg-[#2B2D38]/75 hover:bg-[#52566A]'
                              : 'w-2 h-2 bg-[#2B2D38] hover:bg-[#52566A]'
                          }`}
                        />
                      );
                    });
                  })()}
                </div>
              )}
            </div>
          )}

        </div>

      </div>

      {/* ============================================================== */}
      {/* SCREENSHOT LIGHTBOX VIEWER                                     */}
      {/* ============================================================== */}
      {activeScreenshotWin && (
        <div
          id="screenshot-lightbox"
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-between p-4 sm:p-6"
          onClick={() => {
            setActiveScreenshotWin(null);
            setZoomLevel(1);
          }}
        >
          {/* Top Bar */}
          <div
            className="w-full max-w-6xl flex items-center justify-between py-2 border-b border-[#2B2D31] text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-xs font-mono text-[#A8A8A5]">
              {COMMUNITY_WINS_DATA.findIndex((w) => w.id === activeScreenshotWin.id) + 1} / {COMMUNITY_WINS_DATA.length}
            </div>

            {/* Lightbox Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.max(0.8, z - 0.2))}
                className="min-w-[40px] min-h-[40px] p-2 rounded bg-[#1E1F22] hover:bg-[#2B2D31] border border-[#2B2D31] text-[#949BA4] hover:text-white transition-colors cursor-pointer flex items-center justify-center"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel(1)}
                className="min-h-[40px] px-2.5 py-2 rounded bg-[#1E1F22] hover:bg-[#2B2D31] border border-[#2B2D31] text-xs font-mono text-[#949BA4] hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
                title="Reset Zoom"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{Math.round(zoomLevel * 100)}%</span>
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.min(2.5, z + 0.2))}
                className="min-w-[40px] min-h-[40px] p-2 rounded bg-[#1E1F22] hover:bg-[#2B2D31] border border-[#2B2D31] text-[#949BA4] hover:text-white transition-colors cursor-pointer flex items-center justify-center"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <div className="h-4 w-[1px] bg-[#2B2D31] mx-0.5 sm:mx-1" />
              <button
                type="button"
                onClick={() => {
                  setActiveScreenshotWin(null);
                  setZoomLevel(1);
                }}
                className="min-w-[40px] min-h-[40px] p-2 rounded bg-[#222226] hover:bg-[#D71920] border border-[#2B2D31] hover:border-[#D71920] text-white transition-colors cursor-pointer flex items-center justify-center"
                title="Close (Esc)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Image View Area */}
          <div
            className="relative w-full max-w-6xl flex-1 my-3 sm:my-4 flex items-center justify-center overflow-auto scrollbar-none"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Previous Button */}
            <button
              type="button"
              onClick={handlePrevScreenshot}
              className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-black/70 hover:bg-black/90 border border-white/20 text-white transition-all hover:scale-110 shadow-lg cursor-pointer"
              title="Previous Screenshot"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            {/* The Screenshot Image */}
            <div
              style={{ transform: `scale(${zoomLevel})` }}
              className="transition-transform duration-200 ease-out max-h-full max-w-full flex items-center justify-center p-1 sm:p-2"
            >
              <img
                src={activeScreenshotWin.screenshotUrl}
                alt={activeScreenshotWin.project}
                className="max-h-[72vh] sm:max-h-[80vh] w-auto max-w-full rounded-lg shadow-[0_20px_60px_rgba(0,0,0,0.8)] border border-[#2B2D31]"
                referrerPolicy="no-referrer"
              />
            </div>

            {/* Next Button */}
            <button
              type="button"
              onClick={handleNextScreenshot}
              className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-black/70 hover:bg-black/90 border border-white/20 text-white transition-all hover:scale-110 shadow-lg cursor-pointer"
              title="Next Screenshot"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          {/* Mobile Lightbox Bottom Navigation */}
          <div
            className="flex sm:hidden w-full max-w-md items-center justify-between gap-3 pt-2 border-t border-[#2B2D31]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={handlePrevScreenshot}
              className="min-h-[44px] flex-1 rounded-xl bg-[#1E1F22] active:bg-[#2B2D31] border border-[#2B2D31] text-white text-xs font-mono flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>PREVIOUS</span>
            </button>
            <button
              type="button"
              onClick={handleNextScreenshot}
              className="min-h-[44px] flex-1 rounded-xl bg-[#1E1F22] active:bg-[#2B2D31] border border-[#2B2D31] text-white text-xs font-mono flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>NEXT</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Interactive Pillar Detail Modal (mounted only when open, sharing live feed state) */}
      {activePillarModal && (
        <PillarDetailModal
          pillar={activePillarModal}
          onClose={() => setActivePillarModal(null)}
          tesseraState={tessera}
          dailyMintsState={dailyMints}
          cryptoMarketsState={cryptoMarkets}
        />
      )}
    </section>
  );
};

