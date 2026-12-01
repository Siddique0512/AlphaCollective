// Vercel Serverless Function: GET /api/discord/daily-mints
// Fetches and sequences Daily Mints from Discord #daily-mints (channel 1510205687886647317).

const DEFAULT_DAILY_MINTS_CHANNEL_ID = '1510205687886647317';
const ALPHA_GUILD_ID = '1505079950317715589';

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

function isAllowedDiscordWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'discord.com' || parsed.hostname === 'discordapp.com') &&
      parsed.pathname.startsWith('/api/webhooks/')
    );
  } catch {
    return false;
  }
}

function extractField(fields: any[], keywords: string[]): string | undefined {
  if (!Array.isArray(fields)) return undefined;
  const match = fields.find((f) => {
    const name = String(f?.name || '').toLowerCase();
    return keywords.some((kw) => name.includes(kw));
  });
  return match?.value ? String(match.value).trim() : undefined;
}

function extractLineValue(text: string, patterns: RegExp[]): string | undefined {
  for (const re of patterns) {
    const match = text.match(re);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  return undefined;
}

function extractFirstUrl(text: string): string | undefined {
  const urlMatch = text.match(/https?:\/\/[^\s)>]+/i);
  return urlMatch ? sanitizeHttpUrl(urlMatch[0]) : undefined;
}

function parseDailyMintsFromMessages(
  messages: any[],
  guildId: string,
  channelId: string
): { mints: DailyMintItem[]; batchDate: string } {
  const validMessages = (Array.isArray(messages) ? messages : [])
    .filter((m) => m && (String(m.content || '').trim() || (Array.isArray(m.embeds) && m.embeds.length > 0)))
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  if (validMessages.length === 0) {
    return {
      mints: [],
      batchDate: new Date().toISOString().slice(0, 10),
    };
  }

  // Prefer the latest 24h daily batch; fall back to latest day's messages if older
  const nowMs = Date.now();
  const last24h = validMessages.filter((m) => {
    const ts = new Date(m.timestamp).getTime();
    return !Number.isNaN(ts) && nowMs - ts <= 24 * 60 * 60 * 1000;
  });

  const latestMessageDate = new Date(
    validMessages[validMessages.length - 1].timestamp
  )
    .toISOString()
    .slice(0, 10);

  const selectedMessages =
    last24h.length > 0
      ? last24h
      : validMessages.filter(
          (m) => new Date(m.timestamp).toISOString().slice(0, 10) === latestMessageDate
        );

  const mints: DailyMintItem[] = [];
  let seq = 1;

  for (const msg of selectedMessages) {
    const rawContent = String(msg.content || '').trim();
    const embeds = Array.isArray(msg.embeds) ? msg.embeds : [];
    const authorName = msg.author?.global_name || msg.author?.username || 'Alpha Team';
    const authorHandle = msg.author?.username || 'alphacollective';
    const authorAvatar = msg.author?.avatar
      ? `https://cdn.discordapp.com/avatars/${msg.author.id}/${msg.author.avatar}.png`
      : '/assets/team/NFTGuroETH.jpg';
    const discordMessageUrl = `https://discord.com/channels/${guildId}/${channelId}/${msg.id}`;

    // If the message contains multiple numbered lines (e.g. "1. Project...\n2. Project...")
    const numberedItems = rawContent
      .split(/\n(?=\s*(?:\d{1,2}[.)]\s+|•\s+|\-\s+\*\*))/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (embeds.length === 0 && numberedItems.length > 1) {
      for (let i = 0; i < numberedItems.length; i++) {
        const block = numberedItems[i];
        const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
        const firstLine = (lines[0] || '')
          .replace(/^\s*(?:\d{1,2}[.)]|•|-)\s*/, '')
          .replace(/\*\*/g, '')
          .trim();
        const title = firstLine.split(/[|—–-]\s+/)[0]?.trim().slice(0, 80) || `Daily Mint #${seq}`;

        mints.push({
          id: `${msg.id}-${i + 1}`,
          sequence: seq++,
          title,
          chain:
            extractLineValue(block, [/chain[:\s-]+([^\n|•]+)/i, /network[:\s-]+([^\n|•]+)/i]) ||
            'EVM',
          mintPrice:
            extractLineValue(block, [/price[:\s-]+([^\n|•]+)/i, /mint[:\s-]+([^\n|•]+)/i]) ||
            (block.toLowerCase().includes('free') ? 'FREE MINT' : 'TBA'),
          supply: extractLineValue(block, [/supply[:\s-]+([^\n|•]+)/i]) || 'TBA',
          mintTime:
            extractLineValue(block, [/time[:\s-]+([^\n|•]+)/i, /utc[:\s-]+([^\n|•]+)/i]) ||
            new Date(msg.timestamp).toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
              timeZone: 'UTC',
            }) + ' UTC',
          status: block.toLowerCase().includes('free')
            ? 'FREE MINT'
            : block.toLowerCase().includes('wl') || block.toLowerCase().includes('allowlist')
            ? 'WL / AL'
            : 'LIVE TODAY',
          postedAt: msg.timestamp,
          notes: block.replace(/\*\*/g, ''),
          officialUrl: extractFirstUrl(block),
          discordMessageUrl,
          author: {
            name: authorName,
            handle: authorHandle,
            avatar: authorAvatar,
          },
        });
      }
      continue;
    }

    const firstEmbed = embeds[0];
    const embedFields = Array.isArray(firstEmbed?.fields) ? firstEmbed.fields : [];
    const combinedText = [
      rawContent,
      firstEmbed?.title || '',
      firstEmbed?.description || '',
      ...embedFields.map((f: any) => `${f?.name || ''}: ${f?.value || ''}`),
    ]
      .filter(Boolean)
      .join('\n');

    const rawTitle =
      firstEmbed?.title ||
      rawContent.split('\n')[0]?.replace(/^#+\s*/, '').replace(/\*\*/g, '').replace(/^\d+[.)]\s*/, '') ||
      `Daily Mint #${seq}`;

    const mintPrice =
      extractField(embedFields, ['price', 'cost', 'mint price']) ||
      extractLineValue(combinedText, [/price[:\s-]+([^\n|]+)/i, /cost[:\s-]+([^\n|]+)/i]) ||
      (combinedText.toLowerCase().includes('free') ? 'FREE MINT' : 'TBA');

    const chain =
      extractField(embedFields, ['chain', 'network']) ||
      extractLineValue(combinedText, [/chain[:\s-]+([^\n|]+)/i, /network[:\s-]+([^\n|]+)/i]) ||
      'Multi-Chain';

    const supply =
      extractField(embedFields, ['supply']) ||
      extractLineValue(combinedText, [/supply[:\s-]+([^\n|]+)/i]) ||
      'TBA';

    const mintTime =
      extractField(embedFields, ['time', 'date', 'when', 'utc']) ||
      extractLineValue(combinedText, [/time[:\s-]+([^\n|]+)/i]) ||
      new Date(msg.timestamp).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'UTC',
      }) + ' UTC';

    mints.push({
      id: String(msg.id),
      sequence: seq++,
      title: String(rawTitle).slice(0, 90),
      chain,
      mintPrice,
      supply,
      mintTime,
      status: mintPrice.toLowerCase().includes('free')
        ? 'FREE MINT'
        : combinedText.toLowerCase().includes('wl') || combinedText.toLowerCase().includes('allowlist')
        ? 'WL / AL'
        : 'TODAY',
      postedAt: msg.timestamp,
      notes: (firstEmbed?.description || rawContent || 'Posted in #daily-mints').replace(/\*\*/g, ''),
      officialUrl: sanitizeHttpUrl(firstEmbed?.url) || extractFirstUrl(combinedText),
      discordMessageUrl,
      author: {
        name: authorName,
        handle: authorHandle,
        avatar: authorAvatar,
      },
    });
  }

  return {
    mints,
    batchDate: last24h.length > 0 ? new Date().toISOString().slice(0, 10) : latestMessageDate,
  };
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

  let channelId = String(
    req.query?.channelId ||
      process.env.DISCORD_DAILY_MINTS_CHANNEL_ID ||
      DEFAULT_DAILY_MINTS_CHANNEL_ID
  ).trim();
  if (!/^\d{15,22}$/.test(channelId)) {
    channelId = DEFAULT_DAILY_MINTS_CHANNEL_ID;
  }

  const webhookUrl = (process.env.DISCORD_DAILY_MINTS_WEBHOOK_URL || '').trim();
  const botToken = (process.env.DISCORD_BOT_TOKEN || '').trim();

  let webhookConnected = false;
  let guildId = ALPHA_GUILD_ID;

  if (webhookUrl && isAllowedDiscordWebhookUrl(webhookUrl)) {
    try {
      const hookRes = await fetch(webhookUrl, { signal: AbortSignal.timeout(6000) });
      if (hookRes.ok) {
        const hookMeta = await hookRes.json();
        webhookConnected = true;
        if (hookMeta?.channel_id && !req.query?.channelId) {
          channelId = String(hookMeta.channel_id);
        }
        if (hookMeta?.guild_id) {
          guildId = String(hookMeta.guild_id);
        }
      }
    } catch (err) {
      console.warn('Daily Mints webhook metadata check failed:', err);
    }
  }

  let mints: DailyMintItem[] = [];
  let batchDate = new Date().toISOString().slice(0, 10);
  let liveConnected = false;

  if (botToken) {
    try {
      const msgRes = await fetch(
        `https://discord.com/api/v10/channels/${channelId}/messages?limit=50`,
        {
          headers: {
            Authorization: `Bot ${botToken}`,
            'User-Agent': 'AlphaCollectiveApp/1.0',
          },
          signal: AbortSignal.timeout(8000),
        }
      );

      if (msgRes.ok) {
        const messages = await msgRes.json();
        liveConnected = true;
        const parsed = parseDailyMintsFromMessages(messages, guildId, channelId);
        mints = parsed.mints;
        batchDate = parsed.batchDate;
      }
    } catch (err) {
      console.warn('Daily Mints Discord Bot fetch failed:', err);
    }
  }

  res.status(200).json({
    ok: true,
    channel: {
      channelId,
      channelName: '#daily-mints',
      guildId,
      guildName: 'AlphaCollective',
      topic: 'Daily mint schedule & allowlist drops synced in sequence from #daily-mints',
    },
    liveConnected,
    webhookConfigured: Boolean(webhookUrl),
    webhookConnected,
    botConfigured: Boolean(botToken),
    dailyBatchDate: batchDate,
    totalCount: mints.length,
    mints,
    syncedAt: new Date().toISOString(),
  });
}
