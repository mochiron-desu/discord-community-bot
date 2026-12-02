import type { SlashCommand } from '../types/bot.js';
import { helpCommand } from './general/help.js';
import { pingCommand } from './general/ping.js';
import { botInfoCommand } from './general/botinfo.js';
import { statsCommand } from './general/stats.js';
import { ticketPanelCommand } from './tickets/ticket-panel.js';
import { ticketClaimCommand } from './tickets/ticket-claim.js';
import { ticketAddCommand } from './tickets/ticket-add.js';
import { ticketRemoveCommand } from './tickets/ticket-remove.js';
import { ticketRenameCommand } from './tickets/ticket-rename.js';
import { ticketCloseCommand } from './tickets/ticket-close.js';
import { ticketReopenCommand } from './tickets/ticket-reopen.js';
import { rolePanelCommand } from './roles/role-panel.js';
import { roleAddCommand } from './roles/role-add.js';
import { roleRemoveCommand } from './roles/role-remove.js';
import { configCommand } from './admin/config.js';
import { configLogsCommand } from './admin/config-logs.js';
import { configRolesCommand } from './admin/config-roles.js';
import { configTicketsCommand } from './admin/config-tickets.js';

export const allCommands: SlashCommand[] = [
  helpCommand,
  pingCommand,
  botInfoCommand,
  statsCommand,
  ticketPanelCommand,
  ticketClaimCommand,
  ticketAddCommand,
  ticketRemoveCommand,
  ticketRenameCommand,
  ticketCloseCommand,
  ticketReopenCommand,
  rolePanelCommand,
  roleAddCommand,
  roleRemoveCommand,
  configCommand,
  configLogsCommand,
  configRolesCommand,
  configTicketsCommand,
];

export const commandMap = new Map<string, SlashCommand>(
  allCommands.map((cmd) => [cmd.data.name, cmd]),
);
