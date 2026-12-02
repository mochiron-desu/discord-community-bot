import type { Guild } from 'discord.js';
import type { DatabaseManager } from '../database/connection.js';
import type {
  TicketRepository,
  TicketStatsSummary,
} from '../database/repositories/ticketRepository.js';
import type {
  ActivityLogRepository,
  MemberGrowthSummary,
} from '../database/repositories/activityLogRepository.js';

export interface CommunityStats {
  guildName: string;
  guildId: string;
  totalMembers: number;
  memberGrowth: MemberGrowthSummary;
  tickets: TicketStatsSummary;
  uptimeSeconds: number;
  databaseHealthy: boolean;
}

export class StatisticsService {
  constructor(
    private readonly db: DatabaseManager,
    private readonly ticketRepo: TicketRepository,
    private readonly activityLogRepo: ActivityLogRepository,
    private readonly startedAt: Date,
  ) {}

  public getGuildStats(guild: Guild): CommunityStats {
    return {
      guildName: guild.name,
      guildId: guild.id,
      totalMembers: guild.memberCount,
      memberGrowth: this.activityLogRepo.getMemberGrowth(guild.id),
      tickets: this.ticketRepo.getStatsSummary(guild.id),
      uptimeSeconds: Math.floor((Date.now() - this.startedAt.getTime()) / 1000),
      databaseHealthy: this.db.healthCheck(),
    };
  }

  public getOfflineGuildStats(guildId: string, totalMembers = 0) {
    return {
      guildId,
      totalMembers,
      memberGrowth: this.activityLogRepo.getMemberGrowth(guildId),
      tickets: this.ticketRepo.getStatsSummary(guildId),
      uptimeSeconds: Math.floor((Date.now() - this.startedAt.getTime()) / 1000),
      databaseHealthy: this.db.healthCheck(),
    };
  }
}
