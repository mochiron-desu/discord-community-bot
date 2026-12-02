import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { SlashCommand } from '../../types/bot.js';
import { BrandColors, baseEmbed } from '../../utils/embeds.js';

export const helpCommand: SlashCommand = {
  category: 'General',
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('View all available commands grouped by category'),

  async execute(interaction) {
    const embed = baseEmbed(BrandColors.Primary)
      .setTitle('Community Utility Bot | Command Guide')
      .setDescription(
        'Manage support tickets, self-assignable roles, activity logs, and community statistics.',
      )
      .addFields(
        {
          name: 'General',
          value: [
            '`/help` - Show this command guide',
            '`/stats` - View community & ticket statistics',
            '`/ping` - Check bot WebSocket and REST latency',
            '`/botinfo` - View bot version, uptime, and database health',
          ].join('\n'),
        },
        {
          name: 'Tickets',
          value: [
            '`/ticket-panel` - Deploy an interactive ticket panel',
            '`/ticket-claim` - Claim or unclaim the current ticket',
            '`/ticket-add` - Add a member to the current ticket',
            '`/ticket-remove` - Remove a member from the current ticket',
            '`/ticket-rename` - Rename the current ticket channel',
            '`/ticket-close` - Close the current ticket with confirmation & transcript',
            '`/ticket-reopen` - Reopen a closed ticket',
          ].join('\n'),
        },
        {
          name: 'Self-Assignable Roles',
          value: [
            '`/role-panel` - Deploy a configured role panel to any channel',
            '`/role-add` - Add an approved role option to a panel',
            '`/role-remove` - Remove a role option from a panel',
          ].join('\n'),
        },
        {
          name: 'Configuration (Admin)',
          value: [
            '`/config` - Launch interactive quick setup wizard & inspect server config',
            '`/config-tickets` - Manage ticket categories, archive channel, and limits',
            '`/config-roles` - Create, list, or delete role panels',
            '`/config-logs` - Configure log channels, toggle logging, or view recent audit events',
          ].join('\n'),
        },
      )
      .setFooter({ text: 'Multi-guild isolated • Backed by SQLite' });

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
