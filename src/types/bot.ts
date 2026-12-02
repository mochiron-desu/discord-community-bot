import type {
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  SlashCommandOptionsOnlyBuilder,
  SlashCommandSubcommandsOnlyBuilder,
} from 'discord.js';
import type { DatabaseManager } from '../database/connection.js';
import type { TicketService } from '../services/ticketService.js';
import type { RoleService } from '../services/roleService.js';
import type { LoggingService } from '../services/loggingService.js';
import type { StatisticsService } from '../services/statisticsService.js';
import type { GuildConfigRepository } from '../database/repositories/guildConfigRepository.js';

export interface BotContext {
  db: DatabaseManager;
  guildConfigRepo: GuildConfigRepository;
  ticketService: TicketService;
  roleService: RoleService;
  loggingService: LoggingService;
  statisticsService: StatisticsService;
  startedAt: Date;
}

export type SlashCommandData =
  | SlashCommandBuilder
  | SlashCommandOptionsOnlyBuilder
  | SlashCommandSubcommandsOnlyBuilder;

export interface SlashCommand {
  data: SlashCommandData;
  category: 'General' | 'Tickets' | 'Roles' | 'Configuration';
  execute: (interaction: ChatInputCommandInteraction, ctx: BotContext) => Promise<void>;
}
