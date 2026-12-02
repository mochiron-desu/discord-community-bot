import {
  AuditLogEvent,
  ChannelType,
  Events,
  PermissionFlagsBits,
  type Client,
  type Guild,
} from 'discord.js';
import type { BotContext } from '../types/bot.js';
import { discordTimestamp } from '../utils/embeds.js';

function truncatePreview(text: string, maxLen = 250): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 3)}...`;
}

async function fetchLatestAuditModerator(
  guild: Guild,
  event: AuditLogEvent.MemberBanAdd | AuditLogEvent.MemberBanRemove,
  targetId: string,
): Promise<{ executorId: string | null; reason: string | null }> {
  const me = guild.members.me;
  if (!me?.permissions.has(PermissionFlagsBits.ViewAuditLog)) {
    return { executorId: null, reason: null };
  }

  try {
    const logs = await guild.fetchAuditLogs({ type: event, limit: 5 });
    const entry = logs.entries.find(
      (e) => e.targetId === targetId && Date.now() - e.createdTimestamp < 15_000,
    );
    return {
      executorId: entry?.executorId ?? null,
      reason: entry?.reason ?? null,
    };
  } catch {
    return { executorId: null, reason: null };
  }
}

export function registerLoggingEvents(client: Client, ctx: BotContext): void {
  // Message deleted (do not store raw content in SQLite)
  client.on(Events.MessageDelete, async (message) => {
    if (!message.guild || message.author?.bot) return;

    const authorLabel = message.author ? `<@${message.author.id}> (${message.author.tag})` : 'Unknown user';
    const charLength = message.content?.length ?? 0;
    const attachmentCount = message.attachments.size;

    const fields: Array<{ name: string; value: string; inline?: boolean }> = [
      { name: 'Author', value: authorLabel, inline: true },
      { name: 'Channel', value: `<#${message.channelId}>`, inline: true },
      { name: 'Message ID', value: `\`${message.id}\``, inline: true },
    ];

    if (attachmentCount > 0) {
      fields.push({ name: 'Attachments', value: String(attachmentCount), inline: true });
    }
    if (message.content && message.content.trim().length > 0) {
      fields.push({
        name: 'Preview (Not Stored)',
        value: truncatePreview(message.content),
        inline: false,
      });
    }

    await ctx.loggingService.logEvent({
      guild: message.guild,
      category: 'messages',
      eventType: 'message_delete',
      title: '🗑️ Message Deleted',
      description: `A message was deleted in <#${message.channelId}>.`,
      summary: `Message deleted in #${message.channelId} (${charLength} chars, ${attachmentCount} attachments)`,
      actorId: message.author?.id ?? null,
      targetId: message.id,
      channelId: message.channelId,
      fields,
      metadata: { charLength, attachmentCount },
    });
  });

  // Message edited (do not store raw content in SQLite)
  client.on(Events.MessageUpdate, async (oldMessage, newMessage) => {
    if (!newMessage.guild || newMessage.author?.bot) return;
    if (oldMessage.content === newMessage.content) return;

    const authorLabel = newMessage.author
      ? `<@${newMessage.author.id}> (${newMessage.author.tag})`
      : 'Unknown user';

    const fields: Array<{ name: string; value: string; inline?: boolean }> = [
      { name: 'Author', value: authorLabel, inline: true },
      { name: 'Channel', value: `<#${newMessage.channelId}>`, inline: true },
      { name: 'Jump', value: `[Go to message](${newMessage.url})`, inline: true },
    ];

    if (oldMessage.content) {
      fields.push({
        name: 'Before (Not Stored)',
        value: truncatePreview(oldMessage.content, 200),
        inline: false,
      });
    }
    if (newMessage.content) {
      fields.push({
        name: 'After (Not Stored)',
        value: truncatePreview(newMessage.content, 200),
        inline: false,
      });
    }

    await ctx.loggingService.logEvent({
      guild: newMessage.guild,
      category: 'messages',
      eventType: 'message_edit',
      title: '✏️ Message Edited',
      description: `A message was edited in <#${newMessage.channelId}>.`,
      summary: `Message edited in #${newMessage.channelId} by ${newMessage.author?.tag ?? 'unknown'}`,
      actorId: newMessage.author?.id ?? null,
      targetId: newMessage.id,
      channelId: newMessage.channelId,
      fields,
    });
  });

  // Member joined
  client.on(Events.GuildMemberAdd, async (member) => {
    ctx.loggingService.recordMemberEvent(member.guild.id, member.id, 'join');

    await ctx.loggingService.logEvent({
      guild: member.guild,
      category: 'members',
      eventType: 'member_join',
      title: '👋 Member Joined',
      description: `<@${member.id}> (**${member.user.tag}**) joined the server.`,
      summary: `${member.user.tag} joined the server`,
      targetId: member.id,
      fields: [
        { name: 'Account Created', value: discordTimestamp(member.user.createdAt, 'R'), inline: true },
        { name: 'Member Count', value: String(member.guild.memberCount), inline: true },
      ],
    });
  });

  // Member left
  client.on(Events.GuildMemberRemove, async (member) => {
    ctx.loggingService.recordMemberEvent(member.guild.id, member.id, 'leave');

    const tag = member.user?.tag ?? member.id;
    await ctx.loggingService.logEvent({
      guild: member.guild,
      category: 'members',
      eventType: 'member_leave',
      title: '🚪 Member Left',
      description: `<@${member.id}> (**${tag}**) left the server.`,
      summary: `${tag} left the server`,
      targetId: member.id,
      fields: [{ name: 'Member Count', value: String(member.guild.memberCount), inline: true }],
    });
  });

  // Member roles changed
  client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
    const oldRoles = oldMember.roles.cache;
    const newRoles = newMember.roles.cache;

    const added = newRoles.filter((r) => !oldRoles.has(r.id));
    const removed = oldRoles.filter((r) => !newRoles.has(r.id));

    if (added.size === 0 && removed.size === 0) return;

    const fields: Array<{ name: string; value: string; inline?: boolean }> = [];
    if (added.size > 0) {
      fields.push({
        name: 'Roles Added',
        value: added.map((r) => `<@&${r.id}>`).join(', '),
        inline: false,
      });
    }
    if (removed.size > 0) {
      fields.push({
        name: 'Roles Removed',
        value: removed.map((r) => `<@&${r.id}>`).join(', '),
        inline: false,
      });
    }

    await ctx.loggingService.logEvent({
      guild: newMember.guild,
      category: 'members',
      eventType: 'role_update',
      title: '🎭 Member Roles Updated',
      description: `Roles changed for <@${newMember.id}> (**${newMember.user.tag}**).`,
      summary: `Roles updated for ${newMember.user.tag} (+${added.size}/-${removed.size})`,
      targetId: newMember.id,
      fields,
    });
  });

  // Channel created
  client.on(Events.ChannelCreate, async (channel) => {
    if (!('guild' in channel) || !channel.guild) return;

    await ctx.loggingService.logEvent({
      guild: channel.guild,
      category: 'server',
      eventType: 'channel_create',
      title: '📁 Channel Created',
      description: `Channel <#${channel.id}> (**#${channel.name}**) was created.`,
      summary: `Channel #${channel.name} created`,
      channelId: channel.id,
      fields: [{ name: 'Type', value: ChannelType[channel.type] ?? String(channel.type), inline: true }],
    });
  });

  // Channel updated
  client.on(Events.ChannelUpdate, async (oldChannel, newChannel) => {
    if (!('guild' in newChannel) || !newChannel.guild || !('name' in oldChannel)) return;

    const changes: string[] = [];
    if (oldChannel.name !== newChannel.name) {
      changes.push(`Name: \`${oldChannel.name}\` -> \`${newChannel.name}\``);
    }
    if ('topic' in oldChannel && 'topic' in newChannel && oldChannel.topic !== newChannel.topic) {
      changes.push('Topic updated');
    }

    if (changes.length === 0) return;

    await ctx.loggingService.logEvent({
      guild: newChannel.guild,
      category: 'server',
      eventType: 'channel_update',
      title: '🛠️ Channel Updated',
      description: `Channel <#${newChannel.id}> was modified.`,
      summary: `Channel #${newChannel.name} updated (${changes.join(', ')})`,
      channelId: newChannel.id,
      fields: [{ name: 'Changes', value: changes.join('\n'), inline: false }],
    });
  });

  // Channel deleted
  client.on(Events.ChannelDelete, async (channel) => {
    if (!('guild' in channel) || !channel.guild) return;

    await ctx.loggingService.logEvent({
      guild: channel.guild,
      category: 'server',
      eventType: 'channel_delete',
      title: '🗑️ Channel Deleted',
      description: `Channel **#${channel.name}** (\`${channel.id}\`) was deleted.`,
      summary: `Channel #${channel.name} deleted`,
      channelId: channel.id,
    });
  });

  // Member banned
  client.on(Events.GuildBanAdd, async (ban) => {
    const audit = await fetchLatestAuditModerator(ban.guild, AuditLogEvent.MemberBanAdd, ban.user.id);
    const fields: Array<{ name: string; value: string; inline?: boolean }> = [
      { name: 'User', value: `<@${ban.user.id}> (${ban.user.tag})`, inline: true },
    ];
    if (audit.executorId) {
      fields.push({ name: 'Moderator', value: `<@${audit.executorId}>`, inline: true });
    }
    if (audit.reason ?? ban.reason) {
      fields.push({ name: 'Reason', value: audit.reason ?? ban.reason ?? 'None', inline: false });
    }

    await ctx.loggingService.logEvent({
      guild: ban.guild,
      category: 'moderation',
      eventType: 'member_ban',
      title: '🔨 Member Banned',
      description: `<@${ban.user.id}> (**${ban.user.tag}**) was banned from the server.`,
      summary: `${ban.user.tag} was banned`,
      actorId: audit.executorId,
      targetId: ban.user.id,
      fields,
    });
  });

  // Member unbanned
  client.on(Events.GuildBanRemove, async (ban) => {
    const audit = await fetchLatestAuditModerator(ban.guild, AuditLogEvent.MemberBanRemove, ban.user.id);
    const fields: Array<{ name: string; value: string; inline?: boolean }> = [
      { name: 'User', value: `<@${ban.user.id}> (${ban.user.tag})`, inline: true },
    ];
    if (audit.executorId) {
      fields.push({ name: 'Moderator', value: `<@${audit.executorId}>`, inline: true });
    }

    await ctx.loggingService.logEvent({
      guild: ban.guild,
      category: 'moderation',
      eventType: 'member_unban',
      title: '🔓 Member Unbanned',
      description: `<@${ban.user.id}> (**${ban.user.tag}**) was unbanned.`,
      summary: `${ban.user.tag} was unbanned`,
      actorId: audit.executorId,
      targetId: ban.user.id,
      fields,
    });
  });
}
