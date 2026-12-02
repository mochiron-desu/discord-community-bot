import {
  ChannelType,
  EmbedBuilder,
  PermissionFlagsBits,
  type Guild,
  type TextChannel,
} from 'discord.js';
import type { ActivityEventType, LogCategory } from '../types/database.js';
import type { GuildConfigRepository } from '../database/repositories/guildConfigRepository.js';
import type { ActivityLogRepository } from '../database/repositories/activityLogRepository.js';
import { BrandColors, baseEmbed } from '../utils/embeds.js';
import { logger } from '../utils/logger.js';

export interface LogDispatchInput {
  guild: Guild;
  category: LogCategory;
  eventType: ActivityEventType;
  title: string;
  description: string;
  summary: string;
  actorId?: string | null;
  targetId?: string | null;
  channelId?: string | null;
  fields?: Array<{ name: string; value: string; inline?: boolean }>;
  metadata?: Record<string, unknown>;
  color?: number;
}

const CATEGORY_COLORS: Record<LogCategory, number> = {
  default: BrandColors.Info,
  messages: BrandColors.LogMessage,
  members: BrandColors.LogMember,
  moderation: BrandColors.LogModeration,
  tickets: BrandColors.LogTicket,
  server: BrandColors.LogServer,
};

export class LoggingService {
  constructor(
    private readonly guildConfigRepo: GuildConfigRepository,
    private readonly activityLogRepo: ActivityLogRepository,
  ) {}

  public recordOnly(input: {
    guildId: string;
    eventType: ActivityEventType;
    actorId?: string | null;
    targetId?: string | null;
    channelId?: string | null;
    summary: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.activityLogRepo.recordActivity(input);
  }

  public recordMemberEvent(guildId: string, userId: string, eventType: 'join' | 'leave'): void {
    this.activityLogRepo.recordMemberEvent(guildId, userId, eventType);
  }

  public getRecentLogs(guildId: string, limit = 15, eventType?: ActivityEventType) {
    return this.activityLogRepo.listRecent(guildId, limit, eventType);
  }

  public async logEvent(input: LogDispatchInput): Promise<void> {
    // 1. Always persist non-sensitive audit metadata to SQLite
    try {
      this.activityLogRepo.recordActivity({
        guildId: input.guild.id,
        eventType: input.eventType,
        actorId: input.actorId ?? null,
        targetId: input.targetId ?? null,
        channelId: input.channelId ?? null,
        summary: input.summary,
        metadata: input.metadata,
      });
    } catch (err) {
      logger.error({ err, guildId: input.guild.id, eventType: input.eventType }, 'Failed to persist activity log');
    }

    // 2. Dispatch structured embed to the guild's configured log channel
    const config = this.guildConfigRepo.ensureGuild(input.guild.id);
    const targetChannelId = this.guildConfigRepo.resolveLogChannelId(config, input.category);
    if (!targetChannelId) {
      return;
    }

    try {
      const channel = await this.resolveLogChannel(input.guild, targetChannelId);
      if (!channel) {
        return;
      }

      const embed: EmbedBuilder = baseEmbed(input.color ?? CATEGORY_COLORS[input.category])
        .setTitle(input.title)
        .setDescription(input.description)
        .setFooter({ text: `Event: ${input.eventType} • Guild: ${input.guild.id}` });

      if (input.fields && input.fields.length > 0) {
        embed.addFields(input.fields.slice(0, 25));
      }

      await channel.send({ embeds: [embed] });
    } catch (err) {
      logger.warn(
        { err, guildId: input.guild.id, targetChannelId, eventType: input.eventType },
        'Failed to deliver log embed to Discord channel',
      );
    }
  }

  private async resolveLogChannel(guild: Guild, channelId: string): Promise<TextChannel | null> {
    const cached = guild.channels.cache.get(channelId);
    const channel = cached ?? (await guild.channels.fetch(channelId).catch(() => null));

    if (!channel || channel.type !== ChannelType.GuildText) {
      return null;
    }

    const me = guild.members.me;
    if (!me) {
      return null;
    }

    const perms = channel.permissionsFor(me);
    if (
      !perms?.has(PermissionFlagsBits.ViewChannel) ||
      !perms.has(PermissionFlagsBits.SendMessages) ||
      !perms.has(PermissionFlagsBits.EmbedLinks)
    ) {
      return null;
    }

    return channel;
  }
}
