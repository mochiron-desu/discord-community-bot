import type { DatabaseManager } from '../connection.js';
import type { ActivityEventType, ActivityLogRecord } from '../../types/database.js';
import type { GuildConfigRepository } from './guildConfigRepository.js';

interface ActivityLogRow {
  id: number;
  guild_id: string;
  event_type: ActivityEventType;
  actor_id: string | null;
  target_id: string | null;
  channel_id: string | null;
  summary: string;
  metadata_json: string | null;
  created_at: string;
}

function mapLog(row: ActivityLogRow): ActivityLogRecord {
  return {
    id: row.id,
    guildId: row.guild_id,
    eventType: row.event_type,
    actorId: row.actor_id,
    targetId: row.target_id,
    channelId: row.channel_id,
    summary: row.summary,
    metadataJson: row.metadata_json,
    createdAt: row.created_at,
  };
}

export interface CreateActivityLogInput {
  guildId: string;
  eventType: ActivityEventType;
  actorId?: string | null;
  targetId?: string | null;
  channelId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt?: string;
}

export interface MemberGrowthSummary {
  joins7d: number;
  leaves7d: number;
  net7d: number;
  joins30d: number;
  leaves30d: number;
  net30d: number;
}

export class ActivityLogRepository {
  constructor(
    private readonly db: DatabaseManager,
    private readonly guildConfigRepo: GuildConfigRepository,
  ) {}

  public recordActivity(input: CreateActivityLogInput): ActivityLogRecord {
    this.guildConfigRepo.ensureGuild(input.guildId);
    const now = input.createdAt ?? new Date().toISOString();
    const metadataJson = input.metadata ? JSON.stringify(input.metadata) : null;

    const result = this.db.sqlite
      .prepare(
        `INSERT INTO activity_logs
           (guild_id, event_type, actor_id, target_id, channel_id, summary, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.guildId,
        input.eventType,
        input.actorId ?? null,
        input.targetId ?? null,
        input.channelId ?? null,
        input.summary,
        metadataJson,
        now,
      );

    const row = this.db.sqlite
      .prepare('SELECT * FROM activity_logs WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as ActivityLogRow;
    return mapLog(row);
  }

  public listRecent(guildId: string, limit = 15, eventType?: ActivityEventType): ActivityLogRecord[] {
    if (eventType) {
      const rows = this.db.sqlite
        .prepare(
          `SELECT * FROM activity_logs
           WHERE guild_id = ? AND event_type = ?
           ORDER BY created_at DESC, id DESC
           LIMIT ?`,
        )
        .all(guildId, eventType, limit) as ActivityLogRow[];
      return rows.map(mapLog);
    }

    const rows = this.db.sqlite
      .prepare(
        `SELECT * FROM activity_logs
         WHERE guild_id = ?
         ORDER BY created_at DESC, id DESC
         LIMIT ?`,
      )
      .all(guildId, limit) as ActivityLogRow[];
    return rows.map(mapLog);
  }

  public recordMemberEvent(
    guildId: string,
    userId: string,
    eventType: 'join' | 'leave',
    createdAt?: string,
  ): void {
    this.guildConfigRepo.ensureGuild(guildId);
    const now = createdAt ?? new Date().toISOString();
    this.db.sqlite
      .prepare(
        `INSERT INTO member_events (guild_id, user_id, event_type, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(guildId, userId, eventType, now);
  }

  public getMemberGrowth(guildId: string, referenceDate = new Date()): MemberGrowthSummary {
    const since7d = new Date(referenceDate.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const since30d = new Date(referenceDate.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

    const row = this.db.sqlite
      .prepare(
        `SELECT
           SUM(CASE WHEN event_type = 'join' AND created_at >= ? THEN 1 ELSE 0 END) AS joins_7d,
           SUM(CASE WHEN event_type = 'leave' AND created_at >= ? THEN 1 ELSE 0 END) AS leaves_7d,
           SUM(CASE WHEN event_type = 'join' AND created_at >= ? THEN 1 ELSE 0 END) AS joins_30d,
           SUM(CASE WHEN event_type = 'leave' AND created_at >= ? THEN 1 ELSE 0 END) AS leaves_30d
         FROM member_events
         WHERE guild_id = ?`,
      )
      .get(since7d, since7d, since30d, since30d, guildId) as {
      joins_7d: number | null;
      leaves_7d: number | null;
      joins_30d: number | null;
      leaves_30d: number | null;
    };

    const joins7d = row.joins_7d ?? 0;
    const leaves7d = row.leaves_7d ?? 0;
    const joins30d = row.joins_30d ?? 0;
    const leaves30d = row.leaves_30d ?? 0;

    return {
      joins7d,
      leaves7d,
      net7d: joins7d - leaves7d,
      joins30d,
      leaves30d,
      net30d: joins30d - leaves30d,
    };
  }
}
