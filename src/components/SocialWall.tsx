import React, { useState, useMemo } from 'react';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { useSocialWall, SocialWallPost } from '../hooks/useSocialWall';
import { OFFICIAL_LINKS } from '../content/ecosystem';

type WallFilter = 'all' | 'x' | 'announcements';

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'Recent';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function getInitials(name: string): string {
  const parts = String(name || 'AC')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

const PostAvatar: React.FC<{ src: string; name: string }> = ({ src, name }) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div className="w-10 h-10 rounded-xl bg-[#1C1C22] border border-[#2B2D35] text-[#D4D4D0] text-xs font-mono font-bold flex items-center justify-center shrink-0">
        {getInitials(name)}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-10 h-10 rounded-xl object-cover border border-[#2B2D35] bg-[#1C1C22] shrink-0"
    />
  );
};

export const SocialWall: React.FC = () => {
  const { items, sources, isLoading, isRefreshing, error, syncedAt, refresh } = useSocialWall();
  const [filter, setFilter] = useState<WallFilter>('all');

  const xCount = useMemo(() => items.filter((i) => i.source === 'x').length, [items]);
  const announcementCount = useMemo(
    () => items.filter((i) => i.source === 'discord' || i.source === 'announcement').length,
    [items]
  );

  const visibleItems = useMemo(() => {
    if (filter === 'x') return items.filter((i) => i.source === 'x');
    if (filter === 'announcements') {
      return items.filter((i) => i.source === 'discord' || i.source === 'announcement');
    }
    return items;
  }, [items, filter]);

  const formatMetricFooter = (post: SocialWallPost): string => {
    if (post.source === 'x' && post.metrics) {
      const likes = post.metrics.likes ?? 0;
      const reposts = post.metrics.reposts ?? 0;
      return `${likes} Likes · ${reposts} Reposts`;
    }
    if (post.source === 'announcement' && post.metrics) {
      const slots = post.metrics.slots ?? 0;
      const entries = post.metrics.entries ?? 0;
      return `${slots} Slots · ${entries} Entries`;
    }
    return 'Alpha Collective';
  };

  return (
    <section
      id="social-wall-section"
      className="bg-[#0B0B0C] text-[#F5F5F3] py-24 sm:py-32 border-b border-[#29292B] relative"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header + Filter Controls */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <h2 className="text-3xl sm:text-5xl md:text-6xl font-sans font-bold text-white uppercase tracking-tight text-balance">
              SOCIAL <span className="text-[#A8A8A5] font-light">WALL</span>
            </h2>
            <p className="mt-3 text-sm sm:text-base font-sans text-[#9A9A96] leading-relaxed">
              Fresh updates, announcements, and partner dispatches pulled directly from our live collective feeds.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Segmented Filter Control */}
            <div
              role="tablist"
              aria-label="Filter social wall updates"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#141416] border border-[#26262B]"
            >
              {(
                [
                  { id: 'all', label: `All (${items.length})` },
                  { id: 'x', label: `X Posts (${xCount})` },
                  { id: 'announcements', label: `Announcements (${announcementCount})` },
                ] as { id: WallFilter; label: string }[]
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-sans font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D71920] ${
                      active
                        ? 'bg-[#222227] text-white'
                        : 'text-[#8E8E8A] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => refresh(true)}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#141416] hover:bg-[#1C1C21] border border-[#26262B] text-xs font-sans font-medium text-[#E0E0DD] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#D71920]"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#D71920] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Refreshing' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Feed States: Loading / Error / Empty / Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-2xl bg-[#141416] border border-[#26262B] p-6 space-y-4 animate-pulse"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#1E1E24]" />
                  <div className="space-y-2 flex-1">
                    <div className="h-3.5 w-32 bg-[#1E1E24] rounded" />
                    <div className="h-3 w-44 bg-[#1A1A20] rounded" />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="h-3.5 w-full bg-[#1A1A20] rounded" />
                  <div className="h-3.5 w-5/6 bg-[#1A1A20] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : error && items.length === 0 ? (
          <div className="rounded-2xl bg-[#141416] border border-[#26262B] p-10 text-center space-y-4">
            <p className="text-sm font-sans text-[#C8C8C5]">
              Unable to reach the live social feed right now ({error}).
            </p>
            <button
              type="button"
              onClick={() => refresh(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D71920] hover:bg-[#B8151B] text-white text-xs font-sans font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="rounded-2xl bg-[#141416] border border-[#26262B] p-10 text-center space-y-4">
            <h3 className="text-lg font-sans font-semibold text-white">
              {filter === 'x' && !sources.xConnected
                ? `Connect @${sources.xUsername} on X to stream live posts`
                : 'No updates match this filter yet'}
            </h3>
            <p className="text-sm font-sans text-[#9A9A96] max-w-lg mx-auto leading-relaxed">
              {filter === 'x' && !sources.xConnected
                ? 'Add X_BEARER_TOKEN in your server environment to automatically stream recent tweets alongside community announcements.'
                : 'Check back soon or switch back to All Updates to see active collective dispatches.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {filter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="px-4 py-2 rounded-lg bg-[#1E1E24] hover:bg-[#27272F] text-white text-xs font-sans font-medium transition-colors cursor-pointer"
                >
                  Show All Updates
                </button>
              )}
              <a
                href={OFFICIAL_LINKS.xTwitter}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D71920] hover:bg-[#B8151B] text-white text-xs font-sans font-semibold transition-colors"
              >
                <span>Follow @{sources.xUsername} on X</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleItems.map((post) => (
              <article
                key={post.id}
                className="rounded-2xl bg-[#141416] border border-[#26262B] hover:border-[#3A3A44] transition-colors p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  {/* Author + Unboxed Metadata Row */}
                  <div className="flex items-start gap-3">
                    <PostAvatar src={post.authorAvatar} name={post.authorName} />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-sans font-semibold text-white truncate">
                        {post.authorName}
                      </h3>
                      <p className="text-xs font-mono text-[#8E8E8A] truncate tabular-nums">
                        {post.authorHandle} · {formatRelativeTime(post.publishedAt)} · {post.category}
                      </p>
                    </div>
                  </div>

                  {/* Post Content */}
                  <div className="space-y-2.5">
                    {post.title && post.title !== post.authorName && (
                      <h4 className="text-base font-sans font-semibold text-white leading-snug">
                        {post.title}
                      </h4>
                    )}
                    <p className="text-sm font-sans text-[#D4D4D0] leading-relaxed whitespace-pre-line">
                      {post.content}
                    </p>
                  </div>

                  {/* Optional Media Thumbnail */}
                  {post.mediaUrl && (
                    <div className="overflow-hidden rounded-xl bg-[#0B0B0C]">
                      <img
                        src={post.mediaUrl}
                        alt={post.title || `${post.authorName} post media`}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full aspect-[16/9] object-cover"
                      />
                    </div>
                  )}
                </div>

                {/* Hairline Footer with Real Metrics + Single Action Link */}
                <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between gap-3">
                  <span className="text-xs font-mono text-[#8E8E8A] tabular-nums truncate">
                    {formatMetricFooter(post)}
                  </span>

                  <a
                    href={post.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-sans font-semibold text-[#F5F5F3] hover:text-[#D71920] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{post.linkLabel}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Quiet Sync Footer Bar */}
        <div className="mt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-sans text-[#777775]">
          <span>
            {sources.xConnected ? `@${sources.xUsername} on X` : `Partner & Community Dispatches`}
            {sources.discordConnected ? ' · Discord Announcements Connected' : ''}
            {syncedAt ? ` · Updated ${formatRelativeTime(syncedAt)}` : ''}
          </span>

          <div className="flex items-center gap-5">
            <a
              href={OFFICIAL_LINKS.xTwitter}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#A8A8A5] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <span>@{sources.xUsername} on X</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
            <a
              href={OFFICIAL_LINKS.discordInvitePlaceholder}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#A8A8A5] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <span>Discord Server</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
