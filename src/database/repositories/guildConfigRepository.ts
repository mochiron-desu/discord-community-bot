import type { DatabaseManager } from '../connection.js';
import type { GuildConfig, LogCategory } from '../../types/database.js';

interface GuildConfigRow {
  guild_id: string;
  ticket_category_channel_id: string | null;
  ticket_archive_channel_id: string | null;
  max_open_tickets_per_user: number;
  ticket_counter: number;
  log_channel_id: string | null;
  log_messages_channel_id: string | null;
  log_members_channel_id: string | null;
  log_moderation_channel_id: string | null;
  log_tickets_channel_id: string | null;
  log_server_channel_id: string | null;
  log_enabled: number;
  created_at: string;
  updated_at: string;
}

function mapRow(row: GuildConfigRow): GuildConfig {
  return {
    guildId: row.guild_id,
    ticketCategoryChannelId: row.ticket_category_channel_id,
    ticketArchiveChannelId: row.ticket_archive_channel_id,
    maxOpenTicketsPerUser: row.max_open_tickets_per_user,
    ticketCounter: row.ticket_counter,
    logChannelId: row.log_channel_id,
    logMessagesChannelId: row.log_messages_channel_id,
    logMembersChannelId: row.log_members_channel_id,
    logModerationChannelId: row.log_moderation_channel_id,
    logTicketsChannelId: row.log_tickets_channel_id,
    logServerChannelId: row.log_server_channel_id,
    logEnabled: row.log_enabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface UpdateGuildConfigInput {
  ticketCategoryChannelId?: string | null;
  ticketArchiveChannelId?: string | null;
  maxOpenTicketsPerUser?: number;
  logChannelId?: string | null;
  logMessagesChannelId?: string | null;
  logMembersChannelId?: string | null;
  logModerationChannelId?: string | null;
  logTicketsChannelId?: string | null;
  logServerChannelId?: string | null;
  logEnabled?: boolean;
}

export class GuildConfigRepository {
  constructor(private readonly db: DatabaseManager) {}

  public ensureGuild(guildId: string): GuildConfig {
    const existing = this.getByGuildId(guildId);
    if (existing) {
      return existing;
    }
    const now = new Date().toISOString();
    this.db.sqlite
      .prepare(
        `INSERT OR IGNORE INTO guild_configs (guild_id, created_at, updated_at)
         VALUES (?, ?, ?)`,
      )
      .run(guildId, now, now);

    const created = this.getByGuildId(guildId);
    if (!created) {
      throw new Error(`Failed to initialize guild config for guild ${guildId}`);
    }
    return created;
  }

  public getByGuildId(guildId: string): GuildConfig | null {
    const row = this.db.sqlite
      .prepare('SELECT * FROM guild_configs WHERE guild_id = ?')
      .get(guildId) as GuildConfigRow | undefined;
    return row ? mapRow(row) : null;
  }

  public update(guildId: string, patch: UpdateGuildConfigInput): GuildConfig {
    const current = this.ensureGuild(guildId);
    const now = new Date().toISOString();

    const next = {
      ticketCategoryChannelId:
        patch.ticketCategoryChannelId !== undefined
          ? patch.ticketCategoryChannelId
          : current.ticketCategoryChannelId,
      ticketArchiveChannelId:
        patch.ticketArchiveChannelId !== undefined
          ? patch.ticketArchiveChannelId
          : current.ticketArchiveChannelId,
      maxOpenTicketsPerUser:
        patch.maxOpenTicketsPerUser !== undefined
          ? patch.maxOpenTicketsPerUser
          : current.maxOpenTicketsPerUser,
      logChannelId:
        patch.logChannelId !== undefined ? patch.logChannelId : current.logChannelId,
      logMessagesChannelId:
        patch.logMessagesChannelId !== undefined
          ? patch.logMessagesChannelId
          : current.logMessagesChannelId,
      logMembersChannelId:
        patch.logMembersChannelId !== undefined
          ? patch.logMembersChannelId
          : current.logMembersChannelId,
      logModerationChannelId:
        patch.logModerationChannelId !== undefined
          ? patch.logModerationChannelId
          : current.logModerationChannelId,
      logTicketsChannelId:
        patch.logTicketsChannelId !== undefined
          ? patch.logTicketsChannelId
          : current.logTicketsChannelId,
      logServerChannelId:
        patch.logServerChannelId !== undefined
          ? patch.logServerChannelId
          : current.logServerChannelId,
      logEnabled: patch.logEnabled !== undefined ? patch.logEnabled : current.logEnabled,
    };

    this.db.sqlite
      .prepare(
        `UPDATE guild_configs
         SET ticket_category_channel_id = ?,
             ticket_archive_channel_id = ?,
             max_open_tickets_per_user = ?,
             log_channel_id = ?,
             log_messages_channel_id = ?,
             log_members_channel_id = ?,
             log_moderation_channel_id = ?,
             log_tickets_channel_id = ?,
             log_server_channel_id = ?,
             log_enabled = ?,
             updated_at = ?
         WHERE guild_id = ?`,
      )
      .run(
        next.ticketCategoryChannelId,
        next.ticketArchiveChannelId,
        next.maxOpenTicketsPerUser,
        next.logChannelId,
        next.logMessagesChannelId,
        next.logMembersChannelId,
        next.logModerationChannelId,
        next.logTicketsChannelId,
        next.logServerChannelId,
        next.logEnabled ? 1 : 0,
        now,
        guildId,
      );

    return this.ensureGuild(guildId);
  }

  public setLogChannel(guildId: string, category: LogCategory, channelId: string | null): GuildConfig {
    switch (category) {
      case 'default':
        return this.update(guildId, { logChannelId: channelId });
      case 'messages':
        return this.update(guildId, { logMessagesChannelId: channelId });
      case 'members':
        return this.update(guildId, { logMembersChannelId: channelId });
      case 'moderation':
        return this.update(guildId, { logModerationChannelId: channelId });
      case 'tickets':
        return this.update(guildId, { logTicketsChannelId: channelId });
      case 'server':
        return this.update(guildId, { logServerChannelId: channelId });
    }
  }

  public resolveLogChannelId(config: GuildConfig, category: LogCategory): string | null {
    if (!config.logEnabled) {
      return null;
    }
    switch (category) {
      case 'messages':
        return config.logMessagesChannelId ?? config.logChannelId;
      case 'members':
        return config.logMembersChannelId ?? config.logChannelId;
      case 'moderation':
        return config.logModerationChannelId ?? config.logChannelId;
      case 'tickets':
        return config.logTicketsChannelId ?? config.logChannelId;
      case 'server':
        return config.logServerChannelId ?? config.logChannelId;
      case 'default':
      default:
        return config.logChannelId;
    }
  }

  public incrementTicketCounter(guildId: string): number {
    this.ensureGuild(guildId);
    const now = new Date().toISOString();
    const row = this.db.sqlite
      .prepare(
        `UPDATE guild_configs
         SET ticket_counter = ticket_counter + 1, updated_at = ?
         WHERE guild_id = ?
         RETURNING ticket_counter`,
      )
      .get(now, guildId) as { ticket_counter: number } | undefined;

    if (!row) {
      throw new Error(`Failed to increment ticket counter for guild ${guildId}`);
    }
    return row.ticket_counter;
  }

  public listAllGuildIds(): string[] {
    const rows = this.db.sqlite
      .prepare('SELECT guild_id FROM guild_configs ORDER BY guild_id ASC')
      .all() as Array<{ guild_id: string }>;
    return rows.map((r) => r.guild_id);
  }
}
