import { Events, type Client } from 'discord.js';
import type { BotContext } from '../types/bot.js';
import { routeInteraction } from '../interactions/router.js';
import { registerLoggingEvents } from './loggingEvents.js';
import { logger } from '../utils/logger.js';

export function registerEvents(client: Client, ctx: BotContext): void {
  client.once(Events.ClientReady, (readyClient) => {
    logger.info(
      {
        botTag: readyClient.user.tag,
        guildCount: readyClient.guilds.cache.size,
      },
      'Discord Community Utility Bot is online',
    );

    // Ensure every connected guild has an initialized SQLite configuration record
    for (const guild of readyClient.guilds.cache.values()) {
      ctx.guildConfigRepo.ensureGuild(guild.id);
    }
  });

  client.on(Events.GuildCreate, (guild) => {
    ctx.guildConfigRepo.ensureGuild(guild.id);
    logger.info({ guildId: guild.id, guildName: guild.name }, 'Joined new guild and initialized config');
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    await routeInteraction(interaction, ctx);
  });

  client.on(Events.Error, (err) => {
    logger.error({ err }, 'Discord client error');
  });

  client.on(Events.Warn, (warning) => {
    logger.warn({ warning }, 'Discord client warning');
  });

  registerLoggingEvents(client, ctx);
}
