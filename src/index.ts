import { Client, GatewayIntentBits, Partials } from 'discord.js';
import { loadBotEnv } from './config/env.js';
import { DatabaseManager } from './database/connection.js';
import { GuildConfigRepository } from './database/repositories/guildConfigRepository.js';
import { TicketRepository } from './database/repositories/ticketRepository.js';
import { RolePanelRepository } from './database/repositories/rolePanelRepository.js';
import { ActivityLogRepository } from './database/repositories/activityLogRepository.js';
import { LoggingService } from './services/loggingService.js';
import { TicketService } from './services/ticketService.js';
import { RoleService } from './services/roleService.js';
import { StatisticsService } from './services/statisticsService.js';
import { registerEvents } from './events/registerEvents.js';
import { logger } from './utils/logger.js';
import type { BotContext } from './types/bot.js';

export function createBotContext(databasePath: string, transcriptsDir: string): BotContext {
  const db = new DatabaseManager(databasePath);
  db.migrate();

  const guildConfigRepo = new GuildConfigRepository(db);
  const ticketRepo = new TicketRepository(db, guildConfigRepo);
  const rolePanelRepo = new RolePanelRepository(db, guildConfigRepo);
  const activityLogRepo = new ActivityLogRepository(db, guildConfigRepo);

  const startedAt = new Date();
  const loggingService = new LoggingService(guildConfigRepo, activityLogRepo);
  const ticketService = new TicketService(
    guildConfigRepo,
    ticketRepo,
    loggingService,
    transcriptsDir,
  );
  const roleService = new RoleService(rolePanelRepo);
  const statisticsService = new StatisticsService(db, ticketRepo, activityLogRepo, startedAt);

  return {
    db,
    guildConfigRepo,
    ticketService,
    roleService,
    loggingService,
    statisticsService,
    startedAt,
  };
}

async function main(): Promise<void> {
  const env = loadBotEnv();
  const ctx = createBotContext(env.DATABASE_PATH, env.TRANSCRIPTS_DIR);

  // Minimum Discord Gateway Intents required for tickets, role panels, and activity logging
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildModeration,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
    partials: [Partials.Message, Partials.Channel, Partials.GuildMember],
  });

  registerEvents(client, ctx);

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down gracefully...');
    try {
      await client.destroy();
    } catch (err) {
      logger.warn({ err }, 'Error destroying Discord client');
    }
    try {
      ctx.db.close();
    } catch (err) {
      logger.warn({ err }, 'Error closing SQLite database');
    }
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await client.login(env.DISCORD_TOKEN);
}

const isDirectExecution =
  process.argv[1] !== undefined && import.meta.url === new URL(`file://${process.argv[1]}`).href;

if (isDirectExecution) {
  main().catch((err) => {
    logger.fatal({ err }, 'Fatal error during bot startup');
    process.exit(1);
  });
}
