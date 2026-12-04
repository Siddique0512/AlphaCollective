import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import express from "express";
dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3e3;
const TESSERA_API_BASE = "https://api.tesserapp.org";
const FALLBACK_TESSERA_API_KEY = "tess_vL1uVhuq9Nn6HM0Ea4CLrmjfb5w1RtUEqCug0E8-kWI";
const ENV_TESSERA_API_KEY = (process.env.TESSERA_API_KEY || "").trim();
const TESSERA_API_KEY = ENV_TESSERA_API_KEY && ENV_TESSERA_API_KEY !== "YOUR_TESSERA_API_KEY" ? ENV_TESSERA_API_KEY : FALLBACK_TESSERA_API_KEY;
const TESSERA_WEBHOOK_SECRET = process.env.TESSERA_WEBHOOK_SECRET || "";
const RECENTLY_ENDED_WINDOW_MS = 72 * 60 * 60 * 1e3;
function parseTesseraTimeMs(iso) {
  if (!iso || typeof iso !== "string") return 0;
  const trimmed = iso.trim();
  if (!trimmed) return 0;
  const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  const normalized = hasTz ? trimmed : `${trimmed}Z`;
  const ms = new Date(normalized).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}
const ALPHA_TEAM_IDS = /* @__PURE__ */ new Set([
  "71179f50-23e2-4b2f-9dc0-8bc000fc54a5",
  "7c85df3c-480f-45f7-b101-196de322fc38"
]);
const ALPHA_GUILD_ID = "1505079950317715589";
const ALPHA_TEAM_DISCORD_IDS = /* @__PURE__ */ new Set([
  "1541106547990470762",
  // NFTGuroETH
  "756948444546990251",
  // Finisher
  "906953108960190506",
  // Salman Ali
  "1020626038604189727",
  // Dex
  "1295941152943378527",
  // Rkaay
  "1322108528369995872",
  // Retinz
  "1304743405045157968"
  // Light
]);
let rafflesCache = null;
const CACHE_TTL_MS = 3e4;
function isAlphaCollectiveRaffle(raffle) {
  if (!raffle) return false;
  const reqs = Array.isArray(raffle.requirements) ? raffle.requirements : [];
  const serverReqs = reqs.filter((r) => r.type === "discord_server");
  const hasAlphaGuild = serverReqs.some(
    (req) => String(req.guildId || "") === ALPHA_GUILD_ID || String(req.value || "") === ALPHA_GUILD_ID || String(req.guildName || "").toLowerCase().includes("alphacollectiv")
  );
  const hasForeignGuildOnly = serverReqs.length > 0 && !hasAlphaGuild;
  const hostedFor = raffle.hostedFor || {};
  const isHostedForAlpha = hostedFor.teamId && ALPHA_TEAM_IDS.has(String(hostedFor.teamId)) || hostedFor.projectId && ALPHA_TEAM_IDS.has(String(hostedFor.projectId)) || String(hostedFor.name || "").toLowerCase().includes("alphacollectiv") || String(hostedFor.slug || "").toLowerCase().includes("alphacollectiv");
  const project = raffle.project || {};
  const isAlphaProject = project.projectId && ALPHA_TEAM_IDS.has(String(project.projectId)) || String(project.xUsername || "").toLowerCase() === "alphacollective" || String(project.xUsername || "").toLowerCase() === "alphacollectiv3" || String(project.name || "").toLowerCase().includes("alphacollectiv");
  const title = String(raffle.title || raffle.name || "").toLowerCase();
  const slug = String(raffle.slug || "").toLowerCase();
  const hasAlphaInTitle = title.includes("alphacollectiv") || slug.includes("alphacollectiv") || title.includes("alpha collective") || slug.includes("alpha-collective");
  const hasAlphaTwitterReq = reqs.some(
    (req) => req.type === "twitter_follow" && (String(req.value || "").replace(/^@/, "").toLowerCase() === "alphacollective" || String(req.value || "").replace(/^@/, "").toLowerCase() === "alphacollectiv3")
  );
  if (hasForeignGuildOnly && !isHostedForAlpha && !hasAlphaInTitle) {
    return false;
  }
  return hasAlphaGuild || isHostedForAlpha || isAlphaProject || hasAlphaInTitle || hasAlphaTwitterReq;
}
function parseAllocationTiers(tiersRaw) {
  if (!tiersRaw) return [];
  if (Array.isArray(tiersRaw)) {
    return tiersRaw.filter((t) => t && typeof t.name === "string").map((t) => ({ name: String(t.name), count: Number(t.count) || 0 }));
  }
  if (typeof tiersRaw === "string") {
    try {
      const parsed = JSON.parse(tiersRaw);
      if (Array.isArray(parsed)) {
        return parsed.filter((t) => t && typeof t.name === "string").map((t) => ({ name: String(t.name), count: Number(t.count) || 0 }));
      }
    } catch {
      return [];
    }
  }
  return [];
}
function extractRoleBoosts(requirements) {
  if (!Array.isArray(requirements)) return [];
  const serverReq = requirements.find(
    (r) => r.type === "discord_server" && (r.roleMultipliers || r.roleNames)
  );
  if (!serverReq) return [];
  const roleIds = Array.isArray(serverReq.roleIds) ? serverReq.roleIds : [];
  const roleNames = Array.isArray(serverReq.roleNames) ? serverReq.roleNames : [];
  const multipliers = serverReq.roleMultipliers || {};
  const boosts = [];
  for (let i = 0; i < roleNames.length; i++) {
    const roleId = roleIds[i];
    const roleName = roleNames[i];
    const mult = roleId && multipliers[roleId] ? Number(multipliers[roleId]) : 1;
    boosts.push({ roleName, multiplier: mult });
  }
  return boosts.sort((a, b) => b.multiplier - a.multiplier);
}
function extractPartnerTwitterHandle(raffle) {
  const runnerX = String(raffle.runner?.xUsername || "").toLowerCase();
  if (Array.isArray(raffle.requirements)) {
    const followReqs = raffle.requirements.filter((r) => r.type === "twitter_follow" && r.value);
    for (const req of followReqs) {
      const handle = String(req.value).replace(/^@/, "").trim();
      const lower = handle.toLowerCase();
      if (lower && lower !== "alphacollective" && lower !== "alphacollectiv3" && lower !== runnerX) {
        return handle;
      }
    }
    if (followReqs.length > 0) {
      return String(followReqs[0].value).replace(/^@/, "").trim();
    }
  }
  const projectX = String(raffle.project?.xUsername || "").replace(/^@/, "").trim();
  if (projectX && projectX.toLowerCase() !== "alphacollective" && projectX.toLowerCase() !== "alphacollectiv3") {
    return projectX;
  }
  return null;
}
async function fetchTesseraJson(endpoint, timeoutMs = 5500) {
  const doFetch = async (apiKey) => fetch(`${TESSERA_API_BASE}${endpoint}`, {
    headers: {
      "X-API-Key": apiKey,
      Accept: "application/json"
    },
    signal: AbortSignal.timeout(timeoutMs)
  });
  let res = await doFetch(TESSERA_API_KEY);
  if ((res.status === 401 || res.status === 403) && TESSERA_API_KEY !== FALLBACK_TESSERA_API_KEY) {
    res = await doFetch(FALLBACK_TESSERA_API_KEY);
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}
async function enrichSingleRaffle(raffle) {
  const slugFromUrl = String(raffle.raffleUrl || "").split("/raffle/").pop()?.replace(/\/$/, "");
  const lookupKey = slugFromUrl || raffle.slug || raffle.raffleId;
  let partnerDetail = null;
  try {
    const { status, data } = await fetchTesseraJson(
      `/partner/v1/raffles/${encodeURIComponent(lookupKey)}`,
      3500
    );
    if (status === 200 && data) {
      partnerDetail = data;
    }
  } catch {
    partnerDetail = null;
  }
  const tiers = parseAllocationTiers(raffle.allocation?.tiers);
  const roleBoosts = extractRoleBoosts(raffle.requirements || []);
  const partnerXHandle = extractPartnerTwitterHandle(raffle);
  const fallbackAvatar = partnerXHandle ? `https://unavatar.io/x/${encodeURIComponent(partnerXHandle)}` : "https://unavatar.io/x/AlphaCollectiv3";
  return {
    raffleId: raffle.raffleId,
    slug: partnerDetail?.slug || slugFromUrl || raffle.raffleId,
    title: raffle.title || partnerDetail?.title || "Alpha Collective Raffle",
    description: raffle.description || "",
    raffleUrl: raffle.raffleUrl || partnerDetail?.raffleUrl || "https://tesserapp.org",
    status: raffle.status === "active" ? "active" : "ended",
    createdAt: raffle.createdAt,
    startAt: raffle.startAt,
    endAt: partnerDetail?.endsAt || raffle.endAt,
    endedAt: raffle.endedAt || (raffle.status !== "active" ? partnerDetail?.endsAt || raffle.endsAt || raffle.endAt : null),
    entryCount: Number(partnerDetail?.entryCount ?? raffle.entryCount ?? 0),
    participantCount: Number(raffle.participantCount ?? partnerDetail?.entryCount ?? 0),
    winnerCount: Number(
      partnerDetail?.winnerCount ?? raffle.allocation?.totalWinners ?? 1
    ),
    tiers,
    drawn: Boolean(partnerDetail?.drawn ?? (raffle.drawnBy !== null && raffle.status === "ended")),
    requiredWalletType: partnerDetail?.requiredWalletType || raffle.project?.chain || "EVM",
    image: partnerDetail?.image || fallbackAvatar,
    banner: partnerDetail?.banner || null,
    teamName: partnerDetail?.teamName || "Alpha Collective",
    teamId: partnerDetail?.teamId || "71179f50-23e2-4b2f-9dc0-8bc000fc54a5",
    teamPfp: partnerDetail?.teamPfp || "https://unavatar.io/x/AlphaCollectiv3",
    discordInvite: partnerDetail?.discordInvite || raffle.project?.discordInvite || "https://discord.gg/awSJ7sRYMu",
    partnerXHandle,
    runner: {
      displayName: raffle.runner?.displayName || "Alpha Collective",
      discordUsername: raffle.runner?.discordUsername || "",
      discordId: raffle.runner?.discordId || "",
      xUsername: raffle.runner?.xUsername || ""
    },
    roleBoosts,
    requirements: Array.isArray(raffle.requirements) ? raffle.requirements.map((req) => ({
      id: req.id || req.type,
      type: req.type,
      label: req.label,
      value: req.value || "",
      guildName: req.guildName || null,
      inviteLink: req.inviteLink || null,
      tweetId: req.tweetId || null
    })) : []
  };
}
async function getAlphaCollectiveRaffles(forceRefresh = false) {
  if (!forceRefresh && rafflesCache && Date.now() - rafflesCache.timestamp < CACHE_TTL_MS) {
    return rafflesCache.data;
  }
  const [
    teamsRes,
    partnerActiveRes,
    ...providerResults
  ] = await Promise.allSettled([
    fetchTesseraJson("/partner/v1/teams"),
    fetchTesseraJson("/partner/v1/raffles"),
    fetchTesseraJson("/provider/raffles?status=active&limit=200&offset=0"),
    fetchTesseraJson("/provider/raffles?status=active&limit=200&offset=200"),
    fetchTesseraJson("/provider/raffles?status=active&limit=200&offset=400"),
    fetchTesseraJson("/provider/raffles?status=ended&limit=200&offset=0"),
    fetchTesseraJson("/provider/raffles?status=ended&limit=200&offset=200"),
    fetchTesseraJson("/provider/raffles?status=ended&limit=200&offset=400"),
    fetchTesseraJson("/provider/raffles?status=ended&limit=200&offset=600"),
    fetchTesseraJson("/provider/raffles?status=ended&limit=200&offset=800"),
    fetchTesseraJson("/provider/raffles?status=ended&limit=200&offset=1000"),
    fetchTesseraJson("/provider/raffles?status=ended&limit=200&offset=1200")
  ]);
  const teamInfo = teamsRes.status === "fulfilled" && teamsRes.value.status === 200 ? teamsRes.value.data?.teams?.[0] || {
    teamId: "71179f50-23e2-4b2f-9dc0-8bc000fc54a5",
    name: "AlphaCollective",
    slug: "alphacollective-2"
  } : {
    teamId: "71179f50-23e2-4b2f-9dc0-8bc000fc54a5",
    name: "AlphaCollective",
    slug: "alphacollective-2"
  };
  const rawList = [];
  for (const res of [...providerResults, partnerActiveRes]) {
    if (res.status === "fulfilled" && Array.isArray(res.value.data?.raffles)) {
      rawList.push(...res.value.data.raffles);
    }
  }
  const nowMs = Date.now();
  const seenIds = /* @__PURE__ */ new Set();
  const matchedRaffles = [];
  for (const r of rawList) {
    if (!r?.raffleId || seenIds.has(r.raffleId)) continue;
    if (!isAlphaCollectiveRaffle(r)) continue;
    if (r.status !== "active") {
      const endedMs = parseTesseraTimeMs(r.endedAt || r.endAt || r.endsAt || r.createdAt);
      if (!endedMs || nowMs - endedMs > RECENTLY_ENDED_WINDOW_MS) {
        continue;
      }
    }
    seenIds.add(r.raffleId);
    matchedRaffles.push(r);
  }
  const enriched = await Promise.all(matchedRaffles.map((r) => enrichSingleRaffle(r)));
  const activeRaffles = enriched.filter((r) => r.status === "active").sort((a, b) => parseTesseraTimeMs(a.endAt) - parseTesseraTimeMs(b.endAt));
  const endedRaffles = enriched.filter((r) => {
    if (r.status === "active") return false;
    const endedMs = parseTesseraTimeMs(r.endedAt || r.endAt || r.createdAt);
    return endedMs > 0 && nowMs - endedMs <= RECENTLY_ENDED_WINDOW_MS;
  }).sort((a, b) => {
    const timeA = parseTesseraTimeMs(a.endedAt || a.endAt || a.createdAt);
    const timeB = parseTesseraTimeMs(b.endedAt || b.endAt || b.createdAt);
    return timeB - timeA;
  });
  const totalActiveWinners = activeRaffles.reduce(
    (sum, r) => sum + (Number(r.winnerCount) || 0),
    0
  );
  const totalActiveEntries = activeRaffles.reduce(
    (sum, r) => sum + (Number(r.entryCount) || 0),
    0
  );
  const payload = {
    team: teamInfo,
    activeRaffles,
    endedRaffles,
    stats: {
      activeCount: activeRaffles.length,
      endedCount: endedRaffles.length,
      totalActiveWinners,
      totalActiveEntries
    },
    syncedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  rafflesCache = {
    timestamp: Date.now(),
    data: payload
  };
  return payload;
}
async function startServer() {
  const app = express();
  app.post(
    "/api/tessera/webhook",
    express.raw({ type: "application/json" }),
    (req, res) => {
      const signature = req.header("X-Tessera-Signature") || "";
      const eventType = req.header("X-Tessera-Event") || "";
      const eventId = req.header("X-Tessera-Id") || "";
      if (TESSERA_WEBHOOK_SECRET && Buffer.isBuffer(req.body)) {
        const expected = "sha256=" + crypto.createHmac("sha256", TESSERA_WEBHOOK_SECRET).update(req.body).digest("hex");
        const sigBuf = Buffer.from(signature);
        const expBuf = Buffer.from(expected);
        if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
          res.status(401).json({ error: "Invalid webhook signature" });
          return;
        }
      }
      rafflesCache = null;
      res.status(200).json({
        ok: true,
        eventId,
        eventType
      });
    }
  );
  app.use(express.json());
  app.get("/api/tessera/ping", async (_req, res) => {
    try {
      const { status, data } = await fetchTesseraJson("/partner/v1/ping");
      res.status(status).json(data || { ok: status === 200 });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Tessera ping failed" });
    }
  });
  app.get("/api/tessera/raffles", async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
      const data = await getAlphaCollectiveRaffles(forceRefresh);
      res.json(data);
    } catch (err) {
      console.error("Error fetching Tessera raffles:", err);
      res.status(500).json({
        error: "Failed to synchronize raffles from Tessera API",
        detail: err?.message || "Unknown error"
      });
    }
  });
  app.get("/api/tessera/raffles/:id/winners", async (req, res) => {
    const idOrSlug = String(req.params.id || "").trim();
    if (!idOrSlug) {
      res.status(400).json({ error: "Missing raffle ID or slug" });
      return;
    }
    try {
      const partnerRes = await fetchTesseraJson(
        `/partner/v1/raffles/${encodeURIComponent(idOrSlug)}/winners`
      );
      if (partnerRes.status === 200 && Array.isArray(partnerRes.data?.winners)) {
        res.json({
          raffleId: partnerRes.data.raffleId || idOrSlug,
          ready: true,
          winnerCount: partnerRes.data.winners.length,
          winners: partnerRes.data.winners.map((w, idx) => ({
            rank: w.rank ?? idx + 1,
            username: w.username || w.displayName || "Winner",
            discordId: w.discordId || "",
            xHandle: w.xHandle || w.xUsername || "",
            wallet: w.wallet || "",
            tierName: w.tierName || "WL",
            status: w.status || "confirmed"
          }))
        });
        return;
      }
      const providerRes = await fetchTesseraJson(
        `/provider/raffles/${encodeURIComponent(idOrSlug)}/winners`
      );
      if (providerRes.status === 200 && Array.isArray(providerRes.data?.winners)) {
        res.json({
          raffleId: providerRes.data.raffleId || idOrSlug,
          ready: true,
          winnerCount: providerRes.data.winnerCount ?? providerRes.data.winners.length,
          winners: providerRes.data.winners.map((w, idx) => ({
            rank: w.rank ?? idx + 1,
            username: w.displayName || w.username || "Winner",
            discordId: w.discordId || "",
            xHandle: w.xUsername || w.xHandle || "",
            wallet: w.wallet || "",
            tierName: w.tierName || "WL",
            status: w.status || "confirmed"
          }))
        });
        return;
      }
      if (partnerRes.status === 409) {
        res.status(200).json({
          raffleId: idOrSlug,
          ready: false,
          reason: partnerRes.data?.detail?.reason || "not_drawn",
          winnerCount: 0,
          winners: []
        });
        return;
      }
      res.status(200).json({
        raffleId: idOrSlug,
        ready: false,
        reason: "unavailable",
        winnerCount: 0,
        winners: []
      });
    } catch (err) {
      res.status(500).json({
        error: "Failed to load raffle winners",
        detail: err?.message || "Unknown error"
      });
    }
  });
  const DEFAULT_AIRDROP_WEBHOOK_URL = "https://discord.com/api/webhooks/1559546892252352592/kOJuuMgNYiEsMfnjFXvEt70NEb2rR2-CEp34hewUkdHrc74YH0NfXyn-BIn_AyUDSAYB";
  const DISCORD_AIRDROP_WEBHOOK_URL = process.env.DISCORD_AIRDROP_WEBHOOK_URL || DEFAULT_AIRDROP_WEBHOOK_URL;
  const DEFAULT_TRENDS_WEBHOOK_URL = "https://discord.com/api/webhooks/1559576791503343717/9GACy32EApMOlGboE0QKdXTJN-gqO0c3OHcPjBxTb2gHL0UEmV-wqB0PYPKDWKOqEXee";
  const DISCORD_TRENDS_WEBHOOK_URL = process.env.DISCORD_TRENDS_WEBHOOK_URL || DEFAULT_TRENDS_WEBHOOK_URL;
  const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN || "";
  const DEFAULT_DAILY_MINTS_CHANNEL_ID = process.env.DISCORD_DAILY_MINTS_CHANNEL_ID || "1510205687886647317";
  const DISCORD_DAILY_MINTS_WEBHOOK_URL = (process.env.DISCORD_DAILY_MINTS_WEBHOOK_URL || "").trim();
  const sanitizeDailyMintUrl = (rawUrl) => {
    if (typeof rawUrl !== "string") return void 0;
    const trimmed = rawUrl.trim();
    if (!trimmed) return void 0;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.toString();
      }
    } catch {
      return void 0;
    }
    return void 0;
  };
  const isAllowedDiscordWebhookUrl = (rawUrl) => {
    try {
      const parsed = new URL(rawUrl);
      return parsed.protocol === "https:" && (parsed.hostname === "discord.com" || parsed.hostname === "discordapp.com") && parsed.pathname.startsWith("/api/webhooks/");
    } catch {
      return false;
    }
  };
  const extractEmbedField = (fields, keywords) => {
    if (!Array.isArray(fields)) return void 0;
    const match = fields.find((f) => {
      const name = String(f?.name || "").toLowerCase();
      return keywords.some((kw) => name.includes(kw));
    });
    return match?.value ? String(match.value).trim() : void 0;
  };
  const extractMintLineValue = (text, patterns) => {
    for (const re of patterns) {
      const match = text.match(re);
      if (match?.[1]) {
        return match[1].trim();
      }
    }
    return void 0;
  };
  const extractFirstMintUrl = (text) => {
    const urlMatch = text.match(/https?:\/\/[^\s)>]+/i);
    return urlMatch ? sanitizeDailyMintUrl(urlMatch[0]) : void 0;
  };
  const safeIsoDate = (rawTs) => {
    if (!rawTs) return null;
    const d = new Date(String(rawTs));
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  };
  const parseDailyMintsFromMessages = (messages, guildId, channelId) => {
    const validMessages = (Array.isArray(messages) ? messages : []).filter(
      (m) => m && safeIsoDate(m.timestamp) !== null && (String(m.content || "").trim() || Array.isArray(m.embeds) && m.embeds.length > 0)
    ).sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    if (validMessages.length === 0) {
      return {
        mints: [],
        batchDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
      };
    }
    const nowMs = Date.now();
    const last24h = validMessages.filter((m) => {
      const ts = new Date(m.timestamp).getTime();
      return !Number.isNaN(ts) && nowMs - ts <= 24 * 60 * 60 * 1e3;
    });
    const latestMessageDate = (safeIsoDate(validMessages[validMessages.length - 1].timestamp) || (/* @__PURE__ */ new Date()).toISOString()).slice(0, 10);
    const selectedMessages = last24h.length > 0 ? last24h : validMessages.filter(
      (m) => (safeIsoDate(m.timestamp) || "").slice(0, 10) === latestMessageDate
    );
    const mints = [];
    let seq = 1;
    for (const msg of selectedMessages) {
      const rawContent = String(msg.content || "").trim();
      const embeds = Array.isArray(msg.embeds) ? msg.embeds : [];
      const authorName = msg.author?.global_name || msg.author?.username || "Alpha Team";
      const authorHandle = msg.author?.username || "alphacollective";
      const authorAvatar = msg.author?.avatar ? `https://cdn.discordapp.com/avatars/${msg.author.id}/${msg.author.avatar}.png` : "/assets/team/NFTGuroETH.jpg";
      const discordMessageUrl = `https://discord.com/channels/${guildId}/${channelId}/${msg.id}`;
      const numberedItems = rawContent.split(/\n(?=\s*(?:\d{1,2}[.)]\s+|•\s+|\-\s+\*\*))/).map((s) => s.trim()).filter(Boolean);
      if (embeds.length === 0 && numberedItems.length > 1) {
        for (let i = 0; i < numberedItems.length; i++) {
          const block = numberedItems[i];
          const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
          const firstLine = (lines[0] || "").replace(/^\s*(?:\d{1,2}[.)]|•|-)\s*/, "").replace(/\*\*/g, "").trim();
          const title = firstLine.split(/[|—–-]\s+/)[0]?.trim().slice(0, 80) || `Daily Mint #${seq}`;
          mints.push({
            id: `${msg.id}-${i + 1}`,
            sequence: seq++,
            title,
            chain: extractMintLineValue(block, [/chain[:\s-]+([^\n|•]+)/i, /network[:\s-]+([^\n|•]+)/i]) || "EVM",
            mintPrice: extractMintLineValue(block, [/price[:\s-]+([^\n|•]+)/i, /mint[:\s-]+([^\n|•]+)/i]) || (block.toLowerCase().includes("free") ? "FREE MINT" : "TBA"),
            supply: extractMintLineValue(block, [/supply[:\s-]+([^\n|•]+)/i]) || "TBA",
            mintTime: extractMintLineValue(block, [/time[:\s-]+([^\n|•]+)/i, /utc[:\s-]+([^\n|•]+)/i]) || new Date(msg.timestamp).toLocaleTimeString("en-US", {
              hour: "2-digit",
              minute: "2-digit",
              timeZone: "UTC"
            }) + " UTC",
            status: block.toLowerCase().includes("free") ? "FREE MINT" : block.toLowerCase().includes("wl") || block.toLowerCase().includes("allowlist") ? "WL / AL" : "TODAY",
            postedAt: msg.timestamp,
            notes: block.replace(/\*\*/g, ""),
            officialUrl: extractFirstMintUrl(block),
            discordMessageUrl,
            author: {
              name: authorName,
              handle: authorHandle,
              avatar: authorAvatar
            }
          });
        }
        continue;
      }
      const firstEmbed = embeds[0];
      const embedFields = Array.isArray(firstEmbed?.fields) ? firstEmbed.fields : [];
      const combinedText = [
        rawContent,
        firstEmbed?.title || "",
        firstEmbed?.description || "",
        ...embedFields.map((f) => `${f?.name || ""}: ${f?.value || ""}`)
      ].filter(Boolean).join("\n");
      const rawTitle = firstEmbed?.title || rawContent.split("\n")[0]?.replace(/^#+\s*/, "").replace(/\*\*/g, "").replace(/^\d+[.)]\s*/, "") || `Daily Mint #${seq}`;
      const mintPrice = extractEmbedField(embedFields, ["price", "cost", "mint price"]) || extractMintLineValue(combinedText, [/price[:\s-]+([^\n|]+)/i, /cost[:\s-]+([^\n|]+)/i]) || (combinedText.toLowerCase().includes("free") ? "FREE MINT" : "TBA");
      const chain = extractEmbedField(embedFields, ["chain", "network"]) || extractMintLineValue(combinedText, [/chain[:\s-]+([^\n|]+)/i, /network[:\s-]+([^\n|]+)/i]) || "Multi-Chain";
      const supply = extractEmbedField(embedFields, ["supply"]) || extractMintLineValue(combinedText, [/supply[:\s-]+([^\n|]+)/i]) || "TBA";
      const mintTime = extractEmbedField(embedFields, ["time", "date", "when", "utc"]) || extractMintLineValue(combinedText, [/time[:\s-]+([^\n|]+)/i]) || new Date(msg.timestamp).toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "UTC"
      }) + " UTC";
      mints.push({
        id: String(msg.id),
        sequence: seq++,
        title: String(rawTitle).slice(0, 90),
        chain,
        mintPrice,
        supply,
        mintTime,
        status: mintPrice.toLowerCase().includes("free") ? "FREE MINT" : combinedText.toLowerCase().includes("wl") || combinedText.toLowerCase().includes("allowlist") ? "WL / AL" : "TODAY",
        postedAt: msg.timestamp,
        notes: (firstEmbed?.description || rawContent || "Posted in #daily-mints").replace(/\*\*/g, ""),
        officialUrl: sanitizeDailyMintUrl(firstEmbed?.url) || extractFirstMintUrl(combinedText),
        discordMessageUrl,
        author: {
          name: authorName,
          handle: authorHandle,
          avatar: authorAvatar
        }
      });
    }
    return {
      mints,
      batchDate: last24h.length > 0 ? (/* @__PURE__ */ new Date()).toISOString().slice(0, 10) : latestMessageDate
    };
  };
  let dailyMintsCache = null;
  const DAILY_MINTS_TTL_MS = 24 * 60 * 60 * 1e3;
  const fetchAndBuildDailyMints = async (requestedChannelId, hasQueryOverride) => {
    let channelId = requestedChannelId;
    let webhookConnected = false;
    let guildId = ALPHA_GUILD_ID;
    if (DISCORD_DAILY_MINTS_WEBHOOK_URL && isAllowedDiscordWebhookUrl(DISCORD_DAILY_MINTS_WEBHOOK_URL)) {
      try {
        const hookRes = await fetch(DISCORD_DAILY_MINTS_WEBHOOK_URL, {
          signal: AbortSignal.timeout(6e3)
        });
        if (hookRes.ok) {
          const hookMeta = await hookRes.json();
          webhookConnected = true;
          if (hookMeta?.channel_id && !hasQueryOverride) {
            channelId = String(hookMeta.channel_id);
          }
          if (hookMeta?.guild_id) {
            guildId = String(hookMeta.guild_id);
          }
        }
      } catch (err) {
        console.warn("Daily Mints webhook metadata check failed:", err);
      }
    }
    let mints = [];
    let batchDate = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    let liveConnected = false;
    if (DISCORD_BOT_TOKEN) {
      try {
        const msgRes = await fetch(
          `https://discord.com/api/v10/channels/${channelId}/messages?limit=50`,
          {
            headers: {
              Authorization: `Bot ${DISCORD_BOT_TOKEN}`,
              "User-Agent": "AlphaCollectiveApp/1.0"
            },
            signal: AbortSignal.timeout(8e3)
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
        console.warn("Daily Mints Discord Bot fetch failed:", err);
      }
    }
    const payload = {
      ok: true,
      channel: {
        channelId,
        channelName: "#daily-mints",
        guildId,
        guildName: "AlphaCollective",
        topic: "Daily mint schedule & allowlist drops synced in sequence from #daily-mints"
      },
      liveConnected,
      webhookConfigured: Boolean(DISCORD_DAILY_MINTS_WEBHOOK_URL),
      webhookConnected,
      botConfigured: Boolean(DISCORD_BOT_TOKEN),
      dailyBatchDate: batchDate,
      totalCount: mints.length,
      mints,
      syncedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const todayUtc = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    dailyMintsCache = {
      channelId,
      fetchedAtMs: Date.now(),
      fetchedUtcDate: todayUtc,
      payload
    };
    return payload;
  };
  if (DISCORD_BOT_TOKEN) {
    setInterval(() => {
      fetchAndBuildDailyMints(DEFAULT_DAILY_MINTS_CHANNEL_ID, false).catch(
        (err) => console.warn("Scheduled Daily Mints refresh failed:", err)
      );
    }, DAILY_MINTS_TTL_MS).unref();
  }
  app.get("/api/discord/daily-mints", async (req, res) => {
    const rawChannelQuery = typeof req.query.channelId === "string" ? req.query.channelId.trim() : "";
    const hasQueryOverride = /^\d{15,22}$/.test(rawChannelQuery);
    const channelId = hasQueryOverride ? rawChannelQuery : DEFAULT_DAILY_MINTS_CHANNEL_ID;
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    const todayUtc = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    try {
      if (!forceRefresh && dailyMintsCache && dailyMintsCache.channelId === channelId && dailyMintsCache.fetchedUtcDate === todayUtc && Date.now() - dailyMintsCache.fetchedAtMs < DAILY_MINTS_TTL_MS) {
        res.json(dailyMintsCache.payload);
        return;
      }
      const payload = await fetchAndBuildDailyMints(channelId, hasQueryOverride);
      res.json(payload);
    } catch (err) {
      console.error("Error building daily mints feed:", err);
      if (dailyMintsCache?.payload) {
        res.json(dailyMintsCache.payload);
        return;
      }
      res.status(500).json({
        ok: false,
        error: err?.message || "Failed to sync daily mints feed",
        mints: []
      });
    }
  });
  let cryptoMarketsCache = null;
  const CRYPTO_MARKETS_TTL_MS = 60 * 1e3;
  const sanitizeCryptoHttpsUrl = (rawUrl) => {
    if (typeof rawUrl !== "string") return "";
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol === "https:") {
        return parsed.toString();
      }
    } catch {
      return "";
    }
    return "";
  };
  const downsampleCryptoSparkline = (prices, targetPoints = 24) => {
    if (!Array.isArray(prices) || prices.length === 0) return [];
    const nums = prices.filter((v) => typeof v === "number" && Number.isFinite(v));
    if (nums.length <= targetPoints) return nums;
    const step = (nums.length - 1) / (targetPoints - 1);
    const out = [];
    for (let i = 0; i < targetPoints; i++) {
      out.push(nums[Math.round(i * step)]);
    }
    return out;
  };
  const toFiniteCryptoNumber = (val, fallback = 0) => {
    if (val === null || val === void 0 || val === "") return fallback;
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  };
  app.get("/api/crypto/markets", async (req, res) => {
    const rawLimit = Number(req.query?.limit || 12);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.round(rawLimit), 1), 20) : 12;
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    if (!forceRefresh && cryptoMarketsCache && cryptoMarketsCache.limit === limit && Date.now() - cryptoMarketsCache.fetchedAtMs < CRYPTO_MARKETS_TTL_MS) {
      res.json(cryptoMarketsCache.payload);
      return;
    }
    try {
      const [marketsRes, globalRes] = await Promise.all([
        fetch(
          `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${limit}&page=1&sparkline=true&price_change_percentage=24h`,
          {
            headers: {
              Accept: "application/json",
              "User-Agent": "AlphaCollectiveApp/1.0"
            },
            signal: AbortSignal.timeout(8e3)
          }
        ),
        fetch("https://api.coingecko.com/api/v3/global", {
          headers: {
            Accept: "application/json",
            "User-Agent": "AlphaCollectiveApp/1.0"
          },
          signal: AbortSignal.timeout(8e3)
        }).catch(() => null)
      ]);
      if (!marketsRes.ok) {
        throw new Error(`CoinGecko markets returned HTTP ${marketsRes.status}`);
      }
      const rawCoins = await marketsRes.json();
      const coins = (Array.isArray(rawCoins) ? rawCoins : []).filter((c) => c && typeof c === "object").map((c, idx) => {
        const currentPrice = toFiniteCryptoNumber(c.current_price, 0);
        return {
          id: String(c.id || `coin-${idx}`),
          rank: toFiniteCryptoNumber(c.market_cap_rank, idx + 1),
          symbol: String(c.symbol || "").toUpperCase(),
          name: String(c.name || ""),
          image: sanitizeCryptoHttpsUrl(c.image),
          currentPrice,
          high24h: toFiniteCryptoNumber(c.high_24h, currentPrice),
          low24h: toFiniteCryptoNumber(c.low_24h, currentPrice),
          priceChange24h: toFiniteCryptoNumber(c.price_change_24h, 0),
          priceChangePercentage24h: toFiniteCryptoNumber(c.price_change_percentage_24h, 0),
          marketCap: toFiniteCryptoNumber(c.market_cap, 0),
          volume24h: toFiniteCryptoNumber(c.total_volume, 0),
          circulatingSupply: toFiniteCryptoNumber(c.circulating_supply, 0),
          ath: toFiniteCryptoNumber(c.ath, currentPrice),
          athChangePercentage: toFiniteCryptoNumber(c.ath_change_percentage, 0),
          sparkline7d: downsampleCryptoSparkline(c.sparkline_in_7d?.price, 24),
          lastUpdated: String(c.last_updated || (/* @__PURE__ */ new Date()).toISOString())
        };
      });
      let globalStats = cryptoMarketsCache?.payload.globalStats || null;
      if (globalRes && globalRes.ok) {
        const globalJson = await globalRes.json().catch(() => null);
        const d = globalJson?.data;
        if (d) {
          globalStats = {
            totalMarketCapUsd: toFiniteCryptoNumber(d.total_market_cap?.usd, 0),
            totalVolume24hUsd: toFiniteCryptoNumber(d.total_volume?.usd, 0),
            btcDominance: toFiniteCryptoNumber(d.market_cap_percentage?.btc, 0),
            marketCapChange24hPct: toFiniteCryptoNumber(d.market_cap_change_percentage_24h_usd, 0)
          };
        }
      }
      const payload = {
        ok: true,
        source: "coingecko",
        coins,
        globalStats,
        syncedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      cryptoMarketsCache = {
        limit,
        fetchedAtMs: Date.now(),
        payload
      };
      res.json(payload);
    } catch (err) {
      try {
        const [tickersRes, globalRes] = await Promise.all([
          fetch(`https://api.coinpaprika.com/v1/tickers?limit=${limit}`, {
            headers: { Accept: "application/json", "User-Agent": "AlphaCollectiveApp/1.0" },
            signal: AbortSignal.timeout(8e3)
          }),
          fetch("https://api.coinpaprika.com/v1/global", {
            headers: { Accept: "application/json", "User-Agent": "AlphaCollectiveApp/1.0" },
            signal: AbortSignal.timeout(8e3)
          }).catch(() => null)
        ]);
        if (tickersRes.ok) {
          const rawTickers = await tickersRes.json();
          const coins = (Array.isArray(rawTickers) ? rawTickers : []).filter((t) => t && typeof t === "object").slice(0, limit).map((t, idx) => {
            const q = t?.quotes?.USD || {};
            const price = toFiniteCryptoNumber(q.price, 0);
            const pct24h = toFiniteCryptoNumber(q.percent_change_24h, 0);
            const pct1h = toFiniteCryptoNumber(q.percent_change_1h, 0);
            const pct6h = toFiniteCryptoNumber(q.percent_change_6h, 0);
            const pct12h = toFiniteCryptoNumber(q.percent_change_12h, 0);
            const prev24h = pct24h !== -100 ? price / (1 + pct24h / 100) : price;
            const spreadPad = Math.max(Math.abs(price - prev24h) * 0.25, price * 8e-3);
            const paprikaId = String(t.id || `coin-${idx}`);
            return {
              id: paprikaId,
              rank: toFiniteCryptoNumber(t.rank, idx + 1),
              symbol: String(t.symbol || "").toUpperCase(),
              name: String(t.name || ""),
              image: paprikaId ? `https://static.coinpaprika.com/coin/${paprikaId}/logo.png` : "",
              currentPrice: price,
              high24h: Math.max(price, prev24h) + spreadPad,
              low24h: Math.max(0, Math.min(price, prev24h) - spreadPad),
              priceChange24h: price - prev24h,
              priceChangePercentage24h: pct24h,
              marketCap: toFiniteCryptoNumber(q.market_cap, 0),
              volume24h: toFiniteCryptoNumber(q.volume_24h, 0),
              circulatingSupply: toFiniteCryptoNumber(t.total_supply, 0),
              ath: toFiniteCryptoNumber(q.ath_price, price),
              athChangePercentage: toFiniteCryptoNumber(q.percent_from_price_ath, 0),
              sparkline7d: [pct12h, pct6h, pct1h, 0].map(
                (p) => p !== -100 ? price / (1 + p / 100) : price
              ),
              lastUpdated: String(t.last_updated || (/* @__PURE__ */ new Date()).toISOString())
            };
          });
          let globalStats = cryptoMarketsCache?.payload.globalStats || null;
          if (globalRes && globalRes.ok) {
            const g = await globalRes.json().catch(() => null);
            if (g) {
              globalStats = {
                totalMarketCapUsd: toFiniteCryptoNumber(g.market_cap_usd, 0),
                totalVolume24hUsd: toFiniteCryptoNumber(g.volume_24h_usd, 0),
                btcDominance: toFiniteCryptoNumber(g.bitcoin_dominance_percentage, 0),
                marketCapChange24hPct: toFiniteCryptoNumber(g.market_cap_change_24h, 0)
              };
            }
          }
          const payload = {
            ok: true,
            source: "coinpaprika",
            coins,
            globalStats,
            syncedAt: (/* @__PURE__ */ new Date()).toISOString()
          };
          cryptoMarketsCache = { limit, fetchedAtMs: Date.now(), payload };
          res.json(payload);
          return;
        }
      } catch {
      }
      if (cryptoMarketsCache && cryptoMarketsCache.payload.coins.length > 0) {
        res.json(cryptoMarketsCache.payload);
        return;
      }
      res.status(502).json({
        ok: false,
        error: err?.message || "Unable to fetch live cryptocurrency market data",
        coins: [],
        globalStats: null,
        syncedAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
  });
  let socialWallCache = null;
  const SOCIAL_WALL_TTL_MS = 5 * 60 * 1e3;
  const sanitizeSocialHttpUrl = (rawUrl) => {
    if (typeof rawUrl !== "string") return void 0;
    const trimmed = rawUrl.trim();
    if (!trimmed) return void 0;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.toString();
      }
    } catch {
      return void 0;
    }
    return void 0;
  };
  const fetchSocialWallXPosts = async (username, bearerToken) => {
    if (bearerToken) {
      try {
        const userRes = await fetch(
          `https://api.twitter.com/2/users/by/username/${encodeURIComponent(username)}?user.fields=profile_image_url,name,username`,
          {
            headers: {
              Authorization: `Bearer ${bearerToken}`,
              "User-Agent": "AlphaCollectiveApp/1.0"
            },
            signal: AbortSignal.timeout(6e3)
          }
        );
        if (userRes.ok) {
          const userJson = await userRes.json();
          const user = userJson?.data;
          if (user?.id) {
            const tweetsRes = await fetch(
              `https://api.twitter.com/2/users/${user.id}/tweets?max_results=8&exclude=retweets,replies&tweet.fields=created_at,public_metrics&expansions=attachments.media_keys&media.fields=url,preview_image_url`,
              {
                headers: {
                  Authorization: `Bearer ${bearerToken}`,
                  "User-Agent": "AlphaCollectiveApp/1.0"
                },
                signal: AbortSignal.timeout(6e3)
              }
            );
            if (tweetsRes.ok) {
              const tweetsJson = await tweetsRes.json();
              const mediaList = Array.isArray(tweetsJson?.includes?.media) ? tweetsJson.includes.media : [];
              const mediaByKey = /* @__PURE__ */ new Map();
              for (const m of mediaList) {
                const url = sanitizeSocialHttpUrl(m?.url || m?.preview_image_url);
                if (m?.media_key && url) mediaByKey.set(String(m.media_key), url);
              }
              const tweets = Array.isArray(tweetsJson?.data) ? tweetsJson.data : [];
              const avatar = sanitizeSocialHttpUrl(
                String(user.profile_image_url || "").replace("_normal", "_400x400")
              ) || `https://unavatar.io/x/${encodeURIComponent(username)}`;
              const posts = tweets.map((t) => {
                const firstKey = t?.attachments?.media_keys?.[0];
                const mediaUrl = firstKey ? mediaByKey.get(String(firstKey)) : void 0;
                return {
                  id: `x-${t.id}`,
                  source: "x",
                  category: "X Post",
                  authorName: user.name || "Alpha Collective",
                  authorHandle: `@${user.username || username}`,
                  authorAvatar: avatar,
                  content: String(t.text || "").trim(),
                  mediaUrl,
                  externalUrl: `https://x.com/${user.username || username}/status/${t.id}`,
                  linkLabel: "View on X",
                  publishedAt: t.created_at || (/* @__PURE__ */ new Date()).toISOString(),
                  metrics: {
                    likes: Number(t.public_metrics?.like_count || 0),
                    reposts: Number(t.public_metrics?.retweet_count || 0),
                    replies: Number(t.public_metrics?.reply_count || 0)
                  }
                };
              });
              return { connected: true, posts };
            }
          }
        }
      } catch (err) {
        console.warn("Social Wall X API v2 fetch failed:", err);
      }
    }
    try {
      const synRes = await fetch(
        `https://syndication.twitter.com/srv/timeline-profile/screen-name/${encodeURIComponent(username)}`,
        {
          headers: { "User-Agent": "Mozilla/5.0" },
          signal: AbortSignal.timeout(4500)
        }
      );
      if (synRes.ok) {
        const html = await synRes.text();
        const match = html.match(
          /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
        );
        if (match?.[1]) {
          const nextData = JSON.parse(match[1]);
          const entries = nextData?.props?.pageProps?.timeline?.entries || [];
          const posts = entries.filter((e) => e?.type === "tweet" && e?.content?.tweet).slice(0, 6).map((e) => {
            const tw = e.content.tweet;
            const u = tw.user || {};
            const mediaUrl = sanitizeSocialHttpUrl(
              tw.entities?.media?.[0]?.media_url_https || tw.photos?.[0]?.url
            );
            return {
              id: `x-${tw.id_str}`,
              source: "x",
              category: "X Post",
              authorName: u.name || "Alpha Collective",
              authorHandle: `@${u.screen_name || username}`,
              authorAvatar: sanitizeSocialHttpUrl(
                String(u.profile_image_url_https || "").replace("_normal", "_400x400")
              ) || `https://unavatar.io/x/${encodeURIComponent(username)}`,
              content: String(tw.full_text || tw.text || "").trim(),
              mediaUrl,
              externalUrl: `https://x.com/${u.screen_name || username}/status/${tw.id_str}`,
              linkLabel: "View on X",
              publishedAt: tw.created_at ? new Date(tw.created_at).toISOString() : (/* @__PURE__ */ new Date()).toISOString(),
              metrics: {
                likes: Number(tw.favorite_count || 0),
                reposts: Number(tw.retweet_count || 0)
              }
            };
          });
          if (posts.length > 0) {
            return { connected: true, posts };
          }
        }
      }
    } catch {
    }
    return { connected: false, posts: [] };
  };
  const fetchSocialWallDiscordAnnouncements = async (channelId) => {
    if (!DISCORD_BOT_TOKEN) return { connected: false, posts: [] };
    try {
      const msgRes = await fetch(
        `https://discord.com/api/v10/channels/${channelId}/messages?limit=12`,
        {
          headers: {
            Authorization: `Bot ${DISCORD_BOT_TOKEN}`,
            "User-Agent": "AlphaCollectiveApp/1.0"
          },
          signal: AbortSignal.timeout(6e3)
        }
      );
      if (!msgRes.ok) return { connected: false, posts: [] };
      const messages = await msgRes.json();
      if (!Array.isArray(messages)) return { connected: false, posts: [] };
      const posts = messages.filter(
        (m) => m && (String(m.content || "").trim() || Array.isArray(m.embeds) && m.embeds.length > 0)
      ).slice(0, 8).map((m) => {
        const firstEmbed = m.embeds?.[0];
        const cleanText = String(m.content || firstEmbed?.description || "").replace(/<@!?\d+>/g, "@member").replace(/<#\d+>/g, "#channel").replace(/\*\*/g, "").trim();
        const mediaUrl = sanitizeSocialHttpUrl(
          m.attachments?.[0]?.url || firstEmbed?.image?.url || firstEmbed?.thumbnail?.url
        );
        return {
          id: `dc-${m.id}`,
          source: "discord",
          category: "Discord Announcement",
          authorName: m.author?.global_name || m.author?.username || "Alpha Collective",
          authorHandle: `@${m.author?.username || "alphacollective"}`,
          authorAvatar: m.author?.avatar ? `https://cdn.discordapp.com/avatars/${m.author.id}/${m.author.avatar}.png` : "/assets/team/NFTGuroETH.jpg",
          title: firstEmbed?.title ? String(firstEmbed.title).slice(0, 90) : void 0,
          content: cleanText.slice(0, 320),
          mediaUrl,
          externalUrl: `https://discord.com/channels/${ALPHA_GUILD_ID}/${channelId}/${m.id}`,
          linkLabel: "Open in Discord",
          publishedAt: m.timestamp || (/* @__PURE__ */ new Date()).toISOString()
        };
      });
      return { connected: true, posts };
    } catch (err) {
      console.warn("Social Wall Discord announcements fetch failed:", err);
      return { connected: false, posts: [] };
    }
  };
  const fetchSocialWallPartnerAnnouncements = async () => {
    try {
      const [activeRes, endedRes] = await Promise.all([
        fetchTesseraJson("/partner/v1/raffles?status=active&limit=10", 5500),
        fetchTesseraJson("/partner/v1/raffles?status=ended&limit=10", 5500)
      ]);
      const activeList = Array.isArray(activeRes.data?.raffles) ? activeRes.data.raffles : Array.isArray(activeRes.data) ? activeRes.data : [];
      const endedList = Array.isArray(endedRes.data?.raffles) ? endedRes.data.raffles : Array.isArray(endedRes.data) ? endedRes.data : [];
      const merged = [...activeList, ...endedList].filter(isAlphaCollectiveRaffle);
      const seen = /* @__PURE__ */ new Set();
      const unique = [];
      for (const r of merged) {
        const key = String(r.raffleId || r.slug || r.title);
        if (!seen.has(key)) {
          seen.add(key);
          unique.push(r);
        }
      }
      const enriched = await Promise.all(unique.slice(0, 6).map((r) => enrichSingleRaffle(r)));
      const posts = enriched.map((r) => {
        const partnerX = r.partnerXHandle ? String(r.partnerXHandle).replace(/^@/, "").trim() : "";
        const slots = Number(r.winnerCount || 1);
        const entries = Number(r.entryCount || 0);
        const wallet = String(r.requiredWalletType || "EVM").toUpperCase();
        const isLive = String(r.status || "").toLowerCase() === "active";
        const rawTs = r.createdAt || r.startAt || r.endAt;
        const normalizedTs = rawTs && typeof rawTs === "string" && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(rawTs.trim()) ? `${rawTs.trim()}Z` : rawTs || (/* @__PURE__ */ new Date()).toISOString();
        return {
          id: `ann-${r.raffleId || r.slug}`,
          source: "announcement",
          category: isLive ? "Live Partner Drop" : "Partner Recap",
          authorName: r.title || "Alpha Collective Partner Drop",
          authorHandle: partnerX ? `@${partnerX}` : "@AlphaCollectiv3",
          authorAvatar: sanitizeSocialHttpUrl(r.image) || (partnerX ? `https://unavatar.io/x/${encodeURIComponent(partnerX)}` : "https://unavatar.io/x/AlphaCollectiv3"),
          title: r.title || "Community Allocation Live",
          content: String(r.description || "").trim() || `${isLive ? "Community allowlist allocation open" : "Partner raffle completed"} for ${slots} ${slots === 1 ? "winner" : "winners"} (${wallet} wallet)${partnerX ? ` with @${partnerX}` : ""}.`,
          externalUrl: sanitizeSocialHttpUrl(r.raffleUrl) || "https://discord.gg/awSJ7sRYMu",
          linkLabel: isLive ? "View Drop" : "View Recap",
          publishedAt: normalizedTs,
          metrics: {
            slots,
            entries
          }
        };
      });
      return { connected: posts.length > 0, posts };
    } catch (err) {
      console.warn("Social Wall partner announcements fetch failed:", err);
      return { connected: false, posts: [] };
    }
  };
  app.get("/api/social-wall", async (req, res) => {
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    if (!forceRefresh && socialWallCache && Date.now() - socialWallCache.fetchedAtMs < SOCIAL_WALL_TTL_MS) {
      res.json(socialWallCache.payload);
      return;
    }
    const xUsername = String(process.env.X_USERNAME || "AlphaCollectiv3").replace(/^@/, "");
    const xBearerToken = (process.env.X_BEARER_TOKEN || "").trim();
    const announcementsChannelId = String(
      process.env.DISCORD_ANNOUNCEMENTS_CHANNEL_ID || process.env.DISCORD_TRENDS_CHANNEL_ID || "1555848318960013342"
    ).trim();
    let resolvedChannelId = announcementsChannelId;
    if (!process.env.DISCORD_ANNOUNCEMENTS_CHANNEL_ID && DISCORD_TRENDS_WEBHOOK_URL && isAllowedDiscordWebhookUrl(DISCORD_TRENDS_WEBHOOK_URL)) {
      try {
        const hookRes = await fetch(DISCORD_TRENDS_WEBHOOK_URL, {
          signal: AbortSignal.timeout(4e3)
        });
        if (hookRes.ok) {
          const info = await hookRes.json();
          if (info?.channel_id) {
            resolvedChannelId = String(info.channel_id);
          }
        }
      } catch {
      }
    }
    const [xResult, discordResult, announcementResult] = await Promise.all([
      fetchSocialWallXPosts(xUsername, xBearerToken),
      fetchSocialWallDiscordAnnouncements(resolvedChannelId),
      fetchSocialWallPartnerAnnouncements()
    ]);
    const items = [...xResult.posts, ...discordResult.posts, ...announcementResult.posts].sort(
      (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    );
    const payload = {
      ok: true,
      sources: {
        xConnected: xResult.connected,
        xUsername,
        discordConnected: discordResult.connected,
        announcementsConnected: announcementResult.connected
      },
      totalCount: items.length,
      items,
      syncedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    socialWallCache = {
      fetchedAtMs: Date.now(),
      payload
    };
    res.json(payload);
  });
  const DATA_DIR = path.join(__dirname, "data");
  const APPS_FILE = path.join(DATA_DIR, "applications.json");
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  } catch (err) {
    console.error("Error creating data directory:", err);
  }
  let applicationsStore = [];
  try {
    if (fs.existsSync(APPS_FILE)) {
      const raw = fs.readFileSync(APPS_FILE, "utf-8");
      applicationsStore = JSON.parse(raw);
    }
  } catch (err) {
    console.warn("Could not read existing applications.json, initializing fresh store:", err);
    applicationsStore = [];
  }
  const saveApplicationsToDisk = () => {
    try {
      fs.writeFileSync(APPS_FILE, JSON.stringify(applicationsStore, null, 2), "utf-8");
    } catch (err) {
      console.error("Failed to persist applications to disk:", err);
    }
  };
  const GOOGLE_FORM_RESPONSE_URL = "https://docs.google.com/forms/d/e/1FAIpQLSe_yxrxl83nn0okPlrJep2zCVecWbbYuhZH9KGARuEZXQ_w1g/formResponse";
  const DEFAULT_APPLICATIONS_CHANNEL_ID = "1559546521861619802";
  const DEFAULT_APPLICATIONS_CHANNEL_NAME = "invite-applications";
  const DEFAULT_APPLICATIONS_WEBHOOK_URL = "https://discord.com/api/webhooks/1559546595899342938/ghji0QZHJvqQ7FGxHc0V4MuaV0Ub73T9PPD3ApeIQzXuVCaBaOuck75BxUKrbjrhzG2k";
  const DISCORD_APPLICATIONS_WEBHOOK_URL = process.env.DISCORD_APPLICATIONS_WEBHOOK_URL || DEFAULT_APPLICATIONS_WEBHOOK_URL;
  const FOCUS_AREA_LABELS = {
    airdrops: "\u{1FA82} Airdrop Hunting & Testnets",
    nfts: "\u{1F5BC}\uFE0F NFT Minting & Secondary Whitelists",
    defi: "\u{1F4C8} DeFi Yield, Staking & Perpetuals",
    dev: "\u{1F4BB} Web3 & Smart Contract Dev",
    gaming: "\u{1F3AE} Web3 Gaming & Tournaments",
    mod: "\u270D\uFE0F Content Creation & Community Mod"
  };
  app.post("/api/applications", async (req, res) => {
    try {
      const {
        fullName,
        email,
        xUsername,
        discordHandle,
        yearsInWeb3,
        focusAreas,
        weeklyActivity,
        whyJoin,
        valuesBrought,
        previousCommunities,
        walletAddress,
        referralSource
      } = req.body || {};
      if (!fullName || !xUsername || !whyJoin) {
        res.status(400).json({ error: "Missing required application fields" });
        return;
      }
      const allInputText = `${fullName} ${whyJoin} ${valuesBrought || ""} ${referralSource || ""} ${xUsername}`.toLowerCase();
      const spamPatterns = ["t.me/", "telegram.me", "apt_loot", "apt_cult", "join our channel", "to use this bot"];
      if (spamPatterns.some((pattern) => allInputText.includes(pattern))) {
        res.status(400).json({ error: "Application rejected by automated security filter." });
        return;
      }
      const appId = `AC-APP-${Date.now().toString(36).toUpperCase()}-${Math.floor(
        1e3 + Math.random() * 9e3
      )}`;
      const newApp = {
        appId,
        fullName: String(fullName).trim(),
        email: String(email || "").trim(),
        xUsername: String(xUsername).trim(),
        discordHandle: String(discordHandle || "").trim(),
        yearsInWeb3: String(yearsInWeb3 || "Less than 1 year"),
        focusAreas: Array.isArray(focusAreas) ? focusAreas : [],
        weeklyActivity: String(weeklyActivity || "5 \u2013 15 hours / week"),
        whyJoin: String(whyJoin).trim(),
        valuesBrought: String(valuesBrought || "").trim(),
        previousCommunities: String(previousCommunities || "").trim(),
        walletAddress: String(walletAddress || "").trim(),
        referralSource: String(referralSource || "").trim(),
        status: "PENDING_REVIEW",
        submittedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      applicationsStore.unshift(newApp);
      saveApplicationsToDisk();
      const deliveryTasks = [];
      if (DISCORD_APPLICATIONS_WEBHOOK_URL) {
        try {
          const cleanX = String(newApp.xUsername || "").replace(/^@/, "");
          const xLink = cleanX ? `[@${cleanX}](https://x.com/${cleanX})` : "N/A";
          const focusListFormatted = newApp.focusAreas.length > 0 ? newApp.focusAreas.map((f) => FOCUS_AREA_LABELS[f] || `\u2022 ${f}`).join("\n") : "General Web3 Exploration";
          const cardPayload = {
            username: "Alpha Collective Gatekeeper",
            avatar_url: "https://cdn.discordapp.com/icons/1505079950317715589/a_065e88d011f0c29f.png",
            embeds: [
              {
                author: {
                  name: "Alpha Collective \u2022 Portal Gatekeeper",
                  icon_url: "https://cdn.discordapp.com/icons/1505079950317715589/a_065e88d011f0c29f.png"
                },
                title: `\u{1F6E1}\uFE0F New Alpha Application: ${newApp.fullName}`,
                description: `A prospective member has submitted an official application for Alpha Collective membership.

**Application ID:** \`${appId}\`
**Status:** \u{1F7E1} \`PENDING COUNCIL REVIEW\``,
                color: 14096672,
                thumbnail: {
                  url: "https://cdn.discordapp.com/icons/1505079950317715589/a_065e88d011f0c29f.png"
                },
                fields: [
                  {
                    name: "\u{1F464} Moniker / Name",
                    value: `**${newApp.fullName}**`,
                    inline: true
                  },
                  ...newApp.email ? [
                    {
                      name: "\u2709\uFE0F Email",
                      value: `\`${newApp.email}\``,
                      inline: true
                    }
                  ] : [],
                  {
                    name: "\u{1F426} X (Twitter)",
                    value: xLink,
                    inline: true
                  },
                  {
                    name: "\u{1F4AC} Discord Handle",
                    value: newApp.discordHandle ? `\`${newApp.discordHandle}\`` : "*Not provided*",
                    inline: true
                  },
                  {
                    name: "\u23F3 Experience in Web3",
                    value: `\`${newApp.yearsInWeb3}\``,
                    inline: true
                  },
                  {
                    name: "\u23F1\uFE0F Weekly Commitment",
                    value: `\`${newApp.weeklyActivity}\``,
                    inline: true
                  },
                  {
                    name: "\u{1F4E2} Referral Source",
                    value: newApp.referralSource ? `*${newApp.referralSource}*` : "Direct Portal",
                    inline: true
                  },
                  {
                    name: "\u{1F3AF} Core Focus Areas",
                    value: focusListFormatted,
                    inline: false
                  },
                  {
                    name: "\u{1F4A1} Why Join Alpha Collective?",
                    value: `>>> ${newApp.whyJoin}`,
                    inline: false
                  },
                  {
                    name: "\u{1F48E} Values Brought to Alpha Collective",
                    value: newApp.valuesBrought ? `>>> ${newApp.valuesBrought}` : "*None specified*",
                    inline: false
                  },
                  {
                    name: "\u{1F310} Previous DAOs / Roles",
                    value: newApp.previousCommunities ? `>>> ${newApp.previousCommunities}` : "*None specified*",
                    inline: false
                  },
                  {
                    name: "\u{1F4B3} EVM / SOL Whitelist Wallet",
                    value: newApp.walletAddress ? `\`${newApp.walletAddress}\`` : "*None provided*",
                    inline: false
                  }
                ],
                footer: {
                  text: "Alpha Collective \u2022 #invite-applications Council Gatekeeper",
                  icon_url: "https://cdn.discordapp.com/icons/1505079950317715589/a_065e88d011f0c29f.png"
                },
                timestamp: (/* @__PURE__ */ new Date()).toISOString()
              }
            ]
          };
          const mainDeliveryPromise = fetch(DISCORD_APPLICATIONS_WEBHOOK_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(cardPayload)
          }).then((res2) => {
            if (res2.ok) {
              console.log(`[DISCORD] Successfully delivered structured card for application ${appId} (Status: ${res2.status})`);
            } else {
              console.warn(`[DISCORD] Webhook returned status ${res2.status} for ${appId}`);
            }
            return { ok: res2.ok, status: res2.status };
          }).catch((err) => {
            console.warn("[DISCORD] Webhook transmission network error:", err?.message);
            return { ok: false, error: err?.message };
          });
          deliveryTasks.push(mainDeliveryPromise);
        } catch (webhookErr) {
          console.warn("[DISCORD] Webhook dispatch preparation error:", webhookErr);
        }
        if (Array.isArray(newApp.focusAreas) && newApp.focusAreas.includes("airdrops") && DISCORD_AIRDROP_WEBHOOK_URL) {
          try {
            const airdropApplicantPayload = {
              username: "Alpha Collective Portal",
              avatar_url: "https://cdn.discordapp.com/icons/1505079950317715589/a_065e88d011f0c29f.png",
              embeds: [
                {
                  title: "\u{1FA82} New Airdrop Hunter Candidate Applied!",
                  description: `**${newApp.fullName}** submitted an application with a key focus on **Airdrop Hunting & Testnets**!`,
                  color: 3718648,
                  // Light blue
                  fields: [
                    {
                      name: "\u{1F464} Candidate",
                      value: newApp.fullName,
                      inline: true
                    },
                    {
                      name: "\u{1F426} X / Twitter",
                      value: `[${newApp.xUsername}](https://x.com/${newApp.xUsername.replace(/^@/, "")})`,
                      inline: true
                    },
                    {
                      name: "\u{1F4AC} Discord Handle",
                      value: `\`${newApp.discordHandle}\``,
                      inline: true
                    },
                    {
                      name: "\u23F3 Web3 Experience",
                      value: newApp.yearsInWeb3,
                      inline: true
                    },
                    {
                      name: "\u26A1 Weekly Commitment",
                      value: newApp.weeklyActivity,
                      inline: true
                    },
                    {
                      name: "\u{1F4B3} Whitelist Wallet",
                      value: newApp.walletAddress ? `\`${newApp.walletAddress}\`` : "*None*",
                      inline: true
                    },
                    {
                      name: "\u{1F4A1} Why Join / Value",
                      value: newApp.whyJoin.slice(0, 400),
                      inline: false
                    }
                  ],
                  footer: {
                    text: "Alpha Collective \u2022 Airdrop Division Dispatch",
                    icon_url: "https://cdn.discordapp.com/icons/1505079950317715589/a_065e88d011f0c29f.png"
                  },
                  timestamp: (/* @__PURE__ */ new Date()).toISOString()
                }
              ]
            };
            const airdropDeliveryPromise = fetch(DISCORD_AIRDROP_WEBHOOK_URL, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(airdropApplicantPayload)
            }).catch((err) => {
              console.warn("[DISCORD] Airdrop channel webhook dispatch notice:", err?.message);
            });
            deliveryTasks.push(airdropDeliveryPromise);
          } catch (airdropErr) {
            console.warn("[DISCORD] Airdrop webhook dispatch error:", airdropErr);
          }
        }
        if (Array.isArray(newApp.focusAreas) && (newApp.focusAreas.includes("nfts") || newApp.focusAreas.includes("defi")) && DISCORD_TRENDS_WEBHOOK_URL) {
          try {
            const trendsApplicantPayload = {
              username: "Alpha Collective Portal",
              avatar_url: "https://cdn.discordapp.com/icons/1505079950317715589/a_065e88d011f0c29f.png",
              embeds: [
                {
                  title: "\u{1F4C8} New NFT / Market Trends Candidate Applied!",
                  description: `**${newApp.fullName}** submitted an application focusing on **${newApp.focusAreas.filter((f) => f === "nfts" || f === "defi").map((f) => FOCUS_AREA_LABELS[f] || f).join(" & ")}**!`,
                  color: 15680580,
                  // Red
                  fields: [
                    {
                      name: "\u{1F464} Candidate",
                      value: newApp.fullName,
                      inline: true
                    },
                    {
                      name: "\u{1F426} X / Twitter",
                      value: `[${newApp.xUsername}](https://x.com/${newApp.xUsername.replace(/^@/, "")})`,
                      inline: true
                    },
                    {
                      name: "\u{1F4AC} Discord Handle",
                      value: `\`${newApp.discordHandle}\``,
                      inline: true
                    },
                    {
                      name: "\u23F3 Web3 Experience",
                      value: newApp.yearsInWeb3,
                      inline: true
                    },
                    {
                      name: "\u26A1 Weekly Commitment",
                      value: newApp.weeklyActivity,
                      inline: true
                    },
                    {
                      name: "\u{1F4A1} Why Join / Value",
                      value: newApp.whyJoin.slice(0, 400),
                      inline: false
                    }
                  ],
                  footer: {
                    text: "Alpha Collective \u2022 Trends Division Dispatch",
                    icon_url: "https://cdn.discordapp.com/icons/1505079950317715589/a_065e88d011f0c29f.png"
                  },
                  timestamp: (/* @__PURE__ */ new Date()).toISOString()
                }
              ]
            };
            const trendsDeliveryPromise = fetch(DISCORD_TRENDS_WEBHOOK_URL, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(trendsApplicantPayload)
            }).catch((err) => {
              console.warn("[DISCORD] Trends channel webhook dispatch notice:", err?.message);
            });
            deliveryTasks.push(trendsDeliveryPromise);
          } catch (trendsErr) {
            console.warn("[DISCORD] Trends webhook dispatch error:", trendsErr);
          }
        }
      }
      try {
        const params = new URLSearchParams();
        params.append("entry.1536574840", newApp.fullName);
        params.append("entry.572848926", newApp.xUsername);
        params.append("entry.954633512", newApp.yearsInWeb3);
        params.append(
          "entry.969560273",
          `${newApp.whyJoin}${newApp.valuesBrought ? `

[Values to Collective: ${newApp.valuesBrought}]` : ""}

[DC: ${newApp.discordHandle} | Focus: ${newApp.focusAreas.join(
            ", "
          )} | Activity: ${newApp.weeklyActivity}]`
        );
        params.append(
          "entry.673122536",
          `${newApp.previousCommunities || "None provided"}
[Wallet: ${newApp.walletAddress || "N/A"}]`
        );
        const formDeliveryPromise = fetch(GOOGLE_FORM_RESPONSE_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded"
          },
          body: params.toString()
        }).catch((e) => {
          console.warn("Google Form submission ping notice:", e?.message);
        });
        deliveryTasks.push(formDeliveryPromise);
      } catch (err) {
        console.warn("Google Form forward error:", err);
      }
      const deliveryResults = await Promise.allSettled(deliveryTasks);
      const mainResult = deliveryResults[0]?.status === "fulfilled" ? deliveryResults[0].value : null;
      const isMainDelivered = mainResult ? Boolean(mainResult.ok) : false;
      res.status(200).json({
        ok: true,
        appId,
        discordDelivered: isMainDelivered,
        message: "Application transmitted and stored successfully",
        storage: "Persistent JSON database (data/applications.json) & Google Form sync",
        reviewWindow: "24-48 hours"
      });
    } catch (err) {
      console.error("Application submission error:", err);
      res.status(500).json({ error: "Failed to record application" });
    }
  });
  app.get("/api/applications", (_req, res) => {
    res.json({
      count: applicationsStore.length,
      storageFile: "data/applications.json",
      applications: applicationsStore
    });
  });
  app.get("/api/applications/stats", (_req, res) => {
    res.json({
      totalReceived: applicationsStore.length + 154,
      pendingReview: applicationsStore.filter((a) => a.status === "PENDING_REVIEW").length + 12,
      averageReviewHours: 24
    });
  });
  app.use("/api/*", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found" });
  });
  const httpServer = http.createServer(app);
  const distPath = path.join(__dirname, "dist");
  const isBuiltEntry = path.basename(__filename) === "server.mjs" && fs.existsSync(path.join(distPath, "index.html"));
  const isProduction = process.env.NODE_ENV === "production" || isBuiltEntry;
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
        watch: null
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}
startServer();
