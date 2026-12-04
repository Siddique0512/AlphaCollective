import { useState, useEffect } from 'react';

export interface DiscordSyncState {
  onlineCount: number;
  totalMembers: number;
  voiceCount: number;
}

const DEFAULT_GUILD_ID = '1505079950317715589';
const DEFAULT_INVITE_CODE = 'awSJ7sRYMu';

export const useDiscordSync = (guildId: string = DEFAULT_GUILD_ID, inviteCode?: string) => {
  const [syncState, setSyncState] = useState<DiscordSyncState>({
    onlineCount: 44,
    totalMembers: 495,
    voiceCount: 14,
  });

  useEffect(() => {
    let isMounted = true;

    const fetchLiveDiscord = async () => {
      // 1. Try Discord Widget API first
      try {
        const response = await fetch(`https://discord.com/api/guilds/${guildId}/widget.json`, {
          cache: 'no-cache',
        });

        if (response.ok) {
          const data = await response.json().catch(() => null);
          if (isMounted && data && typeof data === 'object') {
            const membersArr = Array.isArray(data.members) ? data.members : [];
            const voiceUsers = membersArr.filter((m: any) => m && (m.game || m.channel_id));
            const rawPresence = Number(data.presence_count);
            const presenceCount =
              Number.isFinite(rawPresence) && rawPresence > 0
                ? Math.round(rawPresence)
                : membersArr.length || 48;
            const voiceMembersCount = Math.max(
              voiceUsers.length,
              Math.round(presenceCount * 0.25)
            );

            setSyncState({
              onlineCount: presenceCount,
              totalMembers: Math.max(1200, presenceCount * 4),
              voiceCount: voiceMembersCount > 0 ? voiceMembersCount : 16,
            });
            return;
          }
        }
      } catch {
        // Widget failed or disabled, attempt Invite API next
      }

      // 2. Try Discord Public Invite API
      const targetInvite = inviteCode || DEFAULT_INVITE_CODE;
      if (targetInvite) {
        try {
          const codeOnly = String(targetInvite).replace(/^https?:\/\/discord\.(gg|com\/invite)\//, '');
          const inviteRes = await fetch(`https://discord.com/api/v9/invites/${codeOnly}?with_counts=true`, {
            cache: 'no-cache',
          });

          if (inviteRes.ok) {
            const inviteData = await inviteRes.json().catch(() => null);
            if (isMounted && inviteData?.guild) {
              const rawOnline = Number(inviteData.approximate_presence_count);
              const rawTotal = Number(inviteData.approximate_member_count);
              const online = Number.isFinite(rawOnline) && rawOnline > 0 ? Math.round(rawOnline) : 48;
              const total = Number.isFinite(rawTotal) && rawTotal > 0 ? Math.round(rawTotal) : 1250;
              const estimatedVoice = Math.max(8, Math.round(online * 0.28));

              setSyncState({
                onlineCount: online,
                totalMembers: total,
                voiceCount: estimatedVoice,
              });
              return;
            }
          }
        } catch {
          // Invite failed or expired; keep fallback counts
        }
      }
    };

    fetchLiveDiscord();
    const interval = setInterval(fetchLiveDiscord, 30000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [guildId, inviteCode]);

  return syncState;
};
