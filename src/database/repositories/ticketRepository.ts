import type { DatabaseManager } from '../connection.js';
import type {
  TicketButtonStyle,
  TicketCategory,
  TicketParticipant,
  TicketRecord,
  TicketStatus,
} from '../../types/database.js';
import type { GuildConfigRepository } from './guildConfigRepository.js';

interface TicketCategoryRow {
  id: number;
  guild_id: string;
  slug: string;
  name: string;
  description: string;
  emoji: string | null;
  staff_role_id: string | null;
  parent_channel_id: string | null;
  button_style: TicketButtonStyle;
  created_at: string;
}

interface TicketRow {
  id: number;
  guild_id: string;
  ticket_number: number;
  channel_id: string | null;
  category_id: number | null;
  category_name: string;
  creator_id: string;
  claimed_by_id: string | null;
  status: TicketStatus;
  subject: string | null;
  transcript_path: string | null;
  transcript_message_url: string | null;
  created_at: string;
  claimed_at: string | null;
  closed_at: string | null;
  closed_by_id: string | null;
  close_reason: string | null;
  resolution_seconds: number | null;
}

interface TicketParticipantRow {
  ticket_id: number;
  guild_id: string;
  user_id: string;
  added_by_id: string;
  added_at: string;
}

function mapCategory(row: TicketCategoryRow): TicketCategory {
  return {
    id: row.id,
    guildId: row.guild_id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    emoji: row.emoji,
    staffRoleId: row.staff_role_id,
    parentChannelId: row.parent_channel_id,
    buttonStyle: row.button_style,
    createdAt: row.created_at,
  };
}

function mapTicket(row: TicketRow): TicketRecord {
  return {
    id: row.id,
    guildId: row.guild_id,
    ticketNumber: row.ticket_number,
    channelId: row.channel_id,
    categoryId: row.category_id,
    categoryName: row.category_name,
    creatorId: row.creator_id,
    claimedById: row.claimed_by_id,
    status: row.status,
    subject: row.subject,
    transcriptPath: row.transcript_path,
    transcriptMessageUrl: row.transcript_message_url,
    createdAt: row.created_at,
    claimedAt: row.claimed_at,
    closedAt: row.closed_at,
    closedById: row.closed_by_id,
    closeReason: row.close_reason,
    resolutionSeconds: row.resolution_seconds,
  };
}

function mapParticipant(row: TicketParticipantRow): TicketParticipant {
  return {
    ticketId: row.ticket_id,
    guildId: row.guild_id,
    userId: row.user_id,
    addedById: row.added_by_id,
    addedAt: row.added_at,
  };
}

export interface UpsertTicketCategoryInput {
  guildId: string;
  slug: string;
  name: string;
  description: string;
  emoji?: string | null;
  staffRoleId?: string | null;
  parentChannelId?: string | null;
  buttonStyle?: TicketButtonStyle;
}

export interface CreateTicketInput {
  guildId: string;
  channelId: string | null;
  categoryId: number | null;
  categoryName: string;
  creatorId: string;
  subject?: string | null;
  createdAt?: string;
}

export interface TicketStatsSummary {
  openCount: number;
  claimedCount: number;
  closedCount: number;
  totalCount: number;
  avgResolutionSeconds: number | null;
  topCategories: Array<{ categoryName: string; count: number }>;
}

export class TicketRepository {
  constructor(
    private readonly db: DatabaseManager,
    private readonly guildConfigRepo: GuildConfigRepository,
  ) {}

  // --- Categories ---

  public upsertCategory(input: UpsertTicketCategoryInput): TicketCategory {
    this.guildConfigRepo.ensureGuild(input.guildId);
    const now = new Date().toISOString();
    const slug = input.slug.toLowerCase().trim();

    this.db.sqlite
      .prepare(
        `INSERT INTO ticket_categories
           (guild_id, slug, name, description, emoji, staff_role_id, parent_channel_id, button_style, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(guild_id, slug) DO UPDATE SET
           name = excluded.name,
           description = excluded.description,
           emoji = excluded.emoji,
           staff_role_id = excluded.staff_role_id,
           parent_channel_id = excluded.parent_channel_id,
           button_style = excluded.button_style`,
      )
      .run(
        input.guildId,
        slug,
        input.name.trim(),
        input.description.trim(),
        input.emoji ?? null,
        input.staffRoleId ?? null,
        input.parentChannelId ?? null,
        input.buttonStyle ?? 'Primary',
        now,
      );

    const created = this.getCategoryBySlug(input.guildId, slug);
    if (!created) {
      throw new Error(`Failed to upsert ticket category ${slug}`);
    }
    return created;
  }

  public getCategoryById(guildId: string, id: number): TicketCategory | null {
    const row = this.db.sqlite
      .prepare('SELECT * FROM ticket_categories WHERE guild_id = ? AND id = ?')
      .get(guildId, id) as TicketCategoryRow | undefined;
    return row ? mapCategory(row) : null;
  }

  public getCategoryBySlug(guildId: string, slug: string): TicketCategory | null {
    const row = this.db.sqlite
      .prepare('SELECT * FROM ticket_categories WHERE guild_id = ? AND slug = ?')
      .get(guildId, slug.toLowerCase().trim()) as TicketCategoryRow | undefined;
    return row ? mapCategory(row) : null;
  }

  public listCategories(guildId: string): TicketCategory[] {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM ticket_categories WHERE guild_id = ? ORDER BY id ASC')
      .all(guildId) as TicketCategoryRow[];
    return rows.map(mapCategory);
  }

  public deleteCategory(guildId: string, slug: string): boolean {
    const result = this.db.sqlite
      .prepare('DELETE FROM ticket_categories WHERE guild_id = ? AND slug = ?')
      .run(guildId, slug.toLowerCase().trim());
    return result.changes > 0;
  }

  // --- Tickets ---

  public createTicket(input: CreateTicketInput): TicketRecord {
    return this.db.transaction(() => {
      const ticketNumber = this.guildConfigRepo.incrementTicketCounter(input.guildId);
      const now = input.createdAt ?? new Date().toISOString();
      const statDate = now.slice(0, 10);

      const result = this.db.sqlite
        .prepare(
          `INSERT INTO tickets
             (guild_id, ticket_number, channel_id, category_id, category_name, creator_id, status, subject, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
        )
        .run(
          input.guildId,
          ticketNumber,
          input.channelId,
          input.categoryId,
          input.categoryName,
          input.creatorId,
          input.subject ?? null,
          now,
        );

      const ticketId = Number(result.lastInsertRowid);

      // Always record creator as a participant
      this.db.sqlite
        .prepare(
          `INSERT OR IGNORE INTO ticket_participants (ticket_id, guild_id, user_id, added_by_id, added_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run(ticketId, input.guildId, input.creatorId, input.creatorId, now);

      // Update daily stats rollup
      this.db.sqlite
        .prepare(
          `INSERT INTO ticket_daily_stats (guild_id, stat_date, category_name, opened_count, closed_count, total_resolution_seconds)
           VALUES (?, ?, ?, 1, 0, 0)
           ON CONFLICT(guild_id, stat_date, category_name) DO UPDATE SET
             opened_count = opened_count + 1`,
        )
        .run(input.guildId, statDate, input.categoryName);

      const ticket = this.getTicketById(input.guildId, ticketId);
      if (!ticket) {
        throw new Error('Failed to load newly created ticket');
      }
      return ticket;
    });
  }

  public setChannelId(guildId: string, ticketId: number, channelId: string | null): TicketRecord | null {
    this.db.sqlite
      .prepare('UPDATE tickets SET channel_id = ? WHERE guild_id = ? AND id = ?')
      .run(channelId, guildId, ticketId);
    return this.getTicketById(guildId, ticketId);
  }

  public getTicketById(guildId: string, ticketId: number): TicketRecord | null {
    const row = this.db.sqlite
      .prepare('SELECT * FROM tickets WHERE guild_id = ? AND id = ?')
      .get(guildId, ticketId) as TicketRow | undefined;
    return row ? mapTicket(row) : null;
  }

  public getTicketByChannelId(guildId: string, channelId: string): TicketRecord | null {
    const row = this.db.sqlite
      .prepare('SELECT * FROM tickets WHERE guild_id = ? AND channel_id = ?')
      .get(guildId, channelId) as TicketRow | undefined;
    return row ? mapTicket(row) : null;
  }

  public countActiveTicketsForUser(guildId: string, userId: string): number {
    const row = this.db.sqlite
      .prepare(
        `SELECT COUNT(*) AS count
         FROM tickets
         WHERE guild_id = ? AND creator_id = ? AND status IN ('open', 'claimed')`,
      )
      .get(guildId, userId) as { count: number };
    return row.count;
  }

  public listTickets(guildId: string, status?: TicketStatus, limit = 50): TicketRecord[] {
    if (status) {
      const rows = this.db.sqlite
        .prepare(
          `SELECT * FROM tickets
           WHERE guild_id = ? AND status = ?
           ORDER BY created_at DESC LIMIT ?`,
        )
        .all(guildId, status, limit) as TicketRow[];
      return rows.map(mapTicket);
    }

    const rows = this.db.sqlite
      .prepare(
        `SELECT * FROM tickets
         WHERE guild_id = ?
         ORDER BY created_at DESC LIMIT ?`,
      )
      .all(guildId, limit) as TicketRow[];
    return rows.map(mapTicket);
  }

  public claimTicket(guildId: string, ticketId: number, staffUserId: string): TicketRecord | null {
    const now = new Date().toISOString();
    this.db.sqlite
      .prepare(
        `UPDATE tickets
         SET status = 'claimed', claimed_by_id = ?, claimed_at = ?
         WHERE guild_id = ? AND id = ? AND status IN ('open', 'claimed')`,
      )
      .run(staffUserId, now, guildId, ticketId);
    return this.getTicketById(guildId, ticketId);
  }

  public unclaimTicket(guildId: string, ticketId: number): TicketRecord | null {
    this.db.sqlite
      .prepare(
        `UPDATE tickets
         SET status = 'open', claimed_by_id = NULL, claimed_at = NULL
         WHERE guild_id = ? AND id = ? AND status = 'claimed'`,
      )
      .run(guildId, ticketId);
    return this.getTicketById(guildId, ticketId);
  }

  public closeTicket(
    guildId: string,
    ticketId: number,
    closedById: string,
    reason: string | null,
    transcriptPath: string | null,
    transcriptMessageUrl: string | null,
    closedAtOverride?: string,
  ): TicketRecord | null {
    return this.db.transaction(() => {
      const existing = this.getTicketById(guildId, ticketId);
      if (!existing || existing.status === 'closed') {
        return existing;
      }

      const closedAt = closedAtOverride ?? new Date().toISOString();
      const createdMs = Date.parse(existing.createdAt);
      const closedMs = Date.parse(closedAt);
      const resolutionSeconds = Number.isFinite(createdMs) && Number.isFinite(closedMs)
        ? Math.max(0, Math.round((closedMs - createdMs) / 1000))
        : 0;
      const statDate = closedAt.slice(0, 10);

      this.db.sqlite
        .prepare(
          `UPDATE tickets
           SET status = 'closed',
               closed_at = ?,
               closed_by_id = ?,
               close_reason = ?,
               transcript_path = ?,
               transcript_message_url = ?,
               resolution_seconds = ?
           WHERE guild_id = ? AND id = ?`,
        )
        .run(
          closedAt,
          closedById,
          reason,
          transcriptPath,
          transcriptMessageUrl,
          resolutionSeconds,
          guildId,
          ticketId,
        );

      this.db.sqlite
        .prepare(
          `INSERT INTO ticket_daily_stats (guild_id, stat_date, category_name, opened_count, closed_count, total_resolution_seconds)
           VALUES (?, ?, ?, 0, 1, ?)
           ON CONFLICT(guild_id, stat_date, category_name) DO UPDATE SET
             closed_count = closed_count + 1,
             total_resolution_seconds = total_resolution_seconds + excluded.total_resolution_seconds`,
        )
        .run(guildId, statDate, existing.categoryName, resolutionSeconds);

      return this.getTicketById(guildId, ticketId);
    });
  }

  public reopenTicket(guildId: string, ticketId: number): TicketRecord | null {
    this.db.sqlite
      .prepare(
        `UPDATE tickets
         SET status = CASE WHEN claimed_by_id IS NOT NULL THEN 'claimed' ELSE 'open' END,
             closed_at = NULL,
             closed_by_id = NULL,
             close_reason = NULL
         WHERE guild_id = ? AND id = ? AND status = 'closed'`,
      )
      .run(guildId, ticketId);
    return this.getTicketById(guildId, ticketId);
  }

  // --- Participants ---

  public addParticipant(
    guildId: string,
    ticketId: number,
    userId: string,
    addedById: string,
  ): TicketParticipant {
    const now = new Date().toISOString();
    this.db.sqlite
      .prepare(
        `INSERT OR IGNORE INTO ticket_participants (ticket_id, guild_id, user_id, added_by_id, added_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(ticketId, guildId, userId, addedById, now);

    const row = this.db.sqlite
      .prepare(
        'SELECT * FROM ticket_participants WHERE guild_id = ? AND ticket_id = ? AND user_id = ?',
      )
      .get(guildId, ticketId, userId) as TicketParticipantRow;
    return mapParticipant(row);
  }

  public removeParticipant(guildId: string, ticketId: number, userId: string): boolean {
    const result = this.db.sqlite
      .prepare(
        'DELETE FROM ticket_participants WHERE guild_id = ? AND ticket_id = ? AND user_id = ?',
      )
      .run(guildId, ticketId, userId);
    return result.changes > 0;
  }

  public listParticipants(guildId: string, ticketId: number): TicketParticipant[] {
    const rows = this.db.sqlite
      .prepare(
        'SELECT * FROM ticket_participants WHERE guild_id = ? AND ticket_id = ? ORDER BY added_at ASC',
      )
      .all(guildId, ticketId) as TicketParticipantRow[];
    return rows.map(mapParticipant);
  }

  // --- Statistics ---

  public getStatsSummary(guildId: string): TicketStatsSummary {
    const counts = this.db.sqlite
      .prepare(
        `SELECT
           SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_count,
           SUM(CASE WHEN status = 'claimed' THEN 1 ELSE 0 END) AS claimed_count,
           SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) AS closed_count,
           COUNT(*) AS total_count,
           AVG(CASE WHEN status = 'closed' AND resolution_seconds IS NOT NULL THEN resolution_seconds END) AS avg_resolution_seconds
         FROM tickets
         WHERE guild_id = ?`,
      )
      .get(guildId) as {
      open_count: number | null;
      claimed_count: number | null;
      closed_count: number | null;
      total_count: number;
      avg_resolution_seconds: number | null;
    };

    const topRows = this.db.sqlite
      .prepare(
        `SELECT category_name, COUNT(*) AS count
         FROM tickets
         WHERE guild_id = ?
         GROUP BY category_name
         ORDER BY count DESC, category_name ASC
         LIMIT 5`,
      )
      .all(guildId) as Array<{ category_name: string; count: number }>;

    return {
      openCount: counts.open_count ?? 0,
      claimedCount: counts.claimed_count ?? 0,
      closedCount: counts.closed_count ?? 0,
      totalCount: counts.total_count ?? 0,
      avgResolutionSeconds:
        counts.avg_resolution_seconds !== null ? Math.round(counts.avg_resolution_seconds) : null,
      topCategories: topRows.map((r) => ({ categoryName: r.category_name, count: r.count })),
    };
  }
}
