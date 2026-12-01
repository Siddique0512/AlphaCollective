// Vercel Serverless Function: GET /api/social-wall
// Aggregates live X posts (via X_BEARER_TOKEN or public syndication) and Discord/collective announcements.

const ALPHA_GUILD_ID = '1505079950317715589';
const DEFAULT_X_USERNAME = 'AlphaCollectiv3';
const DEFAULT_ANNOUNCEMENTS_CHANNEL_ID = '1555848318960013342';
const TESSERA_API_BASE = 'https://api.tesserapp.org';
const FALLBACK_TESSERA_API_KEY =
  'tess_vL1uVhuq9Nn6HM0Ea4CLrmjfb5w1RtUEqCug0E8-kWI';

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

function sanitizeHttpUrl(rawUrl: unknown): string | undefined {
  if (typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

async function fetchXPosts(username: string, bearerToken: string): Promise<{
  connected: boolean;
  posts: SocialWallPost[];
}> {
  if (bearerToken) {
    try {
      const userRes = await fetch(
        `https://api.twitter.com/2/users/by/username/${encodeURIComponent(username)}?user.fields=profile_image_url,name,username`,
        {
          headers: {
            Authorization: `Bearer ${bearerToken}`,
            'User-Agent': 'AlphaCollectiveApp/1.0',
          },
          signal: AbortSignal.timeout(6000),
        }
      );

      if (userRes.ok) {
        const userJson: any = await userRes.json();
        const user = userJson?.data;
        if (user?.id) {
          const tweetsRes = await fetch(
            `https://api.twitter.com/2/users/${user.id}/tweets?max_results=8&exclude=retweets,replies&tweet.fields=created_at,public_metrics&expansions=attachments.media_keys&media.fields=url,preview_image_url`,
            {
              headers: {
                Authorization: `Bearer ${bearerToken}`,
                'User-Agent': 'AlphaCollectiveApp/1.0',
              },
              signal: AbortSignal.timeout(6000),
            }
          );

          if (tweetsRes.ok) {
            const tweetsJson: any = await tweetsRes.json();
            const mediaList: any[] = Array.isArray(tweetsJson?.includes?.media)
              ? tweetsJson.includes.media
              : [];
            const mediaByKey = new Map<string, string>();
            for (const m of mediaList) {
              const url = sanitizeHttpUrl(m?.url || m?.preview_image_url);
              if (m?.media_key && url) mediaByKey.set(String(m.media_key), url);
            }

            const tweets: any[] = Array.isArray(tweetsJson?.data) ? tweetsJson.data : [];
            const avatar =
              sanitizeHttpUrl(String(user.profile_image_url || '').replace('_normal', '_400x400')) ||
              `https://unavatar.io/x/${encodeURIComponent(username)}`;

            const posts: SocialWallPost[] = tweets.map((t) => {
              const firstKey = t?.attachments?.media_keys?.[0];
              const mediaUrl = firstKey ? mediaByKey.get(String(firstKey)) : undefined;
              return {
                id: `x-${t.id}`,
                source: 'x',
                category: 'X Post',
                authorName: user.name || 'Alpha Collective',
                authorHandle: `@${user.username || username}`,
                authorAvatar: avatar,
                content: String(t.text || '').trim(),
                mediaUrl,
                externalUrl: `https://x.com/${user.username || username}/status/${t.id}`,
                linkLabel: 'View on X',
                publishedAt: t.created_at || new Date().toISOString(),
                metrics: {
                  likes: Number(t.public_metrics?.like_count || 0),
                  reposts: Number(t.public_metrics?.retweet_count || 0),
                  replies: Number(t.public_metrics?.reply_count || 0),
                },
              };
            });

            return { connected: true, posts };
          }
        }
      }
    } catch {
      // Fall through to public syndication attempt
    }
  }

  // Optional public syndication fallback
  try {
    const synRes = await fetch(
      `https://syndication.twitter.com/srv/timeline-profile/screen-name/${encodeURIComponent(username)}`,
      {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (synRes.ok) {
      const html = await synRes.text();
      const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
      if (match?.[1]) {
        const nextData = JSON.parse(match[1]);
        const entries: any[] = nextData?.props?.pageProps?.timeline?.entries || [];
        const posts: SocialWallPost[] = entries
          .filter((e) => e?.type === 'tweet' && e?.content?.tweet)
          .slice(0, 6)
          .map((e) => {
            const tw = e.content.tweet;
            const u = tw.user || {};
            const mediaUrl = sanitizeHttpUrl(
              tw.entities?.media?.[0]?.media_url_https || tw.photos?.[0]?.url
            );
            return {
              id: `x-${tw.id_str}`,
              source: 'x' as const,
              category: 'X Post',
              authorName: u.name || 'Alpha Collective',
              authorHandle: `@${u.screen_name || username}`,
              authorAvatar:
                sanitizeHttpUrl(String(u.profile_image_url_https || '').replace('_normal', '_400x400')) ||
                `https://unavatar.io/x/${encodeURIComponent(username)}`,
              content: String(tw.full_text || tw.text || '').trim(),
              mediaUrl,
              externalUrl: `https://x.com/${u.screen_name || username}/status/${tw.id_str}`,
              linkLabel: 'View on X',
              publishedAt: tw.created_at ? new Date(tw.created_at).toISOString() : new Date().toISOString(),
              metrics: {
                likes: Number(tw.favorite_count || 0),
                reposts: Number(tw.retweet_count || 0),
              },
            };
          });
        if (posts.length > 0) {
          return { connected: true, posts };
        }
      }
    }
  } catch {
    // Graceful when rate-limited
  }

  return { connected: false, posts: [] };
}

async function fetchDiscordAnnouncements(botToken: string, channelId: string): Promise<{
  connected: boolean;
  posts: SocialWallPost[];
}> {
  if (!botToken) return { connected: false, posts: [] };
  try {
    const res = await fetch(
      `https://discord.com/api/v10/channels/${channelId}/messages?limit=12`,
      {
        headers: {
          Authorization: `Bot ${botToken}`,
          'User-Agent': 'AlphaCollectiveApp/1.0',
        },
        signal: AbortSignal.timeout(6000),
      }
    );

    if (!res.ok) return { connected: false, posts: [] };
    const messages = await res.json();
    if (!Array.isArray(messages)) return { connected: false, posts: [] };

    const posts: SocialWallPost[] = messages
      .filter((m) => m && (String(m.content || '').trim() || (Array.isArray(m.embeds) && m.embeds.length > 0)))
      .slice(0, 8)
      .map((m) => {
        const firstEmbed = m.embeds?.[0];
        const cleanText = String(m.content || firstEmbed?.description || '')
          .replace(/<@!?\d+>/g, '@member')
          .replace(/<#\d+>/g, '#channel')
          .replace(/\*\*/g, '')
          .trim();

        const mediaUrl = sanitizeHttpUrl(
          m.attachments?.[0]?.url || firstEmbed?.image?.url || firstEmbed?.thumbnail?.url
        );

        return {
          id: `dc-${m.id}`,
          source: 'discord',
          category: 'Discord Announcement',
          authorName: m.author?.global_name || m.author?.username || 'Alpha Collective',
          authorHandle: `@${m.author?.username || 'alphacollective'}`,
          authorAvatar: m.author?.avatar
            ? `https://cdn.discordapp.com/avatars/${m.author.id}/${m.author.avatar}.png`
            : '/assets/team/NFTGuroETH.jpg',
          title: firstEmbed?.title ? String(firstEmbed.title).slice(0, 90) : undefined,
          content: cleanText.slice(0, 320),
          mediaUrl,
          externalUrl: `https://discord.com/channels/${ALPHA_GUILD_ID}/${channelId}/${m.id}`,
          linkLabel: 'Open in Discord',
          publishedAt: m.timestamp || new Date().toISOString(),
        };
      });

    return { connected: true, posts };
  } catch {
    return { connected: false, posts: [] };
  }
}

async function fetchCollectiveAnnouncements(): Promise<{
  connected: boolean;
  posts: SocialWallPost[];
}> {
  const apiKey = (process.env.TESSERA_API_KEY || '').trim() || FALLBACK_TESSERA_API_KEY;
  try {
    const res = await fetch(`${TESSERA_API_BASE}/partner/v1/raffles?status=active&limit=10`, {
      headers: {
        'X-API-Key': apiKey,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) return { connected: false, posts: [] };
    const data: any = await res.json();
    const list: any[] = Array.isArray(data?.raffles) ? data.raffles : Array.isArray(data) ? data : [];

    const posts: SocialWallPost[] = list
      .filter((r) => {
        const title = String(r?.title || '').toLowerCase();
        const hostedName = String(r?.hostedFor?.name || '').toLowerCase();
        return title.includes('alpha') || hostedName.includes('alpha') || Boolean(r?.raffleUrl);
      })
      .slice(0, 6)
      .map((r) => {
        const partnerHandle =
          r?.requirements?.find((req: any) => req.type === 'twitter_follow' && req.value)?.value ||
          r?.project?.xUsername ||
          '';
        const cleanPartner = String(partnerHandle).replace(/^@/, '').trim();
        const slots = Number(r?.allocation?.totalWinners || r?.winnerCount || 1);
        const entries = Number(r?.entryCount || r?.participantCount || 0);
        const wallet = String(r?.requiredWalletType || 'EVM').toUpperCase();

        return {
          id: `ann-${r.raffleId || r.slug}`,
          source: 'announcement',
          category: r.status === 'active' ? 'Live Partner Drop' : 'Partner Recap',
          authorName: r.title || 'Alpha Collective Partner Drop',
          authorHandle: cleanPartner ? `@${cleanPartner}` : '@AlphaCollectiv3',
          authorAvatar:
            sanitizeHttpUrl(r?.project?.pfpUrl) ||
            (cleanPartner
              ? `https://unavatar.io/x/${encodeURIComponent(cleanPartner)}`
              : 'https://unavatar.io/x/AlphaCollectiv3'),
          title: r.title || 'Community Allocation Live',
          content:
            String(r.description || '').trim() ||
            `Community allocation open for ${slots} ${slots === 1 ? 'winner' : 'winners'} (${wallet} wallet).${
              cleanPartner ? ` Partner: @${cleanPartner}.` : ''
            }`,
          externalUrl: sanitizeHttpUrl(r.raffleUrl) || 'https://discord.gg/awSJ7sRYMu',
          linkLabel: 'View Drop',
          publishedAt: r.createdAt || r.startAt || new Date().toISOString(),
          metrics: {
            slots,
            entries,
          },
        };
      });

    return { connected: posts.length > 0, posts };
  } catch {
    return { connected: false, posts: [] };
  }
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

  const xUsername = String(process.env.X_USERNAME || DEFAULT_X_USERNAME).replace(/^@/, '');
  const xBearerToken = (process.env.X_BEARER_TOKEN || '').trim();
  const discordBotToken = (process.env.DISCORD_BOT_TOKEN || '').trim();
  const announcementsChannelId = String(
    process.env.DISCORD_ANNOUNCEMENTS_CHANNEL_ID ||
      process.env.DISCORD_TRENDS_CHANNEL_ID ||
      DEFAULT_ANNOUNCEMENTS_CHANNEL_ID
  ).trim();

  const [xResult, discordResult, announcementResult] = await Promise.all([
    fetchXPosts(xUsername, xBearerToken),
    fetchDiscordAnnouncements(discordBotToken, announcementsChannelId),
    fetchCollectiveAnnouncements(),
  ]);

  const items = [...xResult.posts, ...discordResult.posts, ...announcementResult.posts].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  );

  res.status(200).json({
    ok: true,
    sources: {
      xConnected: xResult.connected,
      xUsername,
      discordConnected: discordResult.connected,
      announcementsConnected: announcementResult.connected,
    },
    totalCount: items.length,
    items,
    syncedAt: new Date().toISOString(),
  });
}
