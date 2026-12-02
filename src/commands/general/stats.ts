import { SlashCommandBuilder } from 'discord.js';
import type { SlashCommand } from '../../types/bot.js';
import { BrandColors, baseEmbed, errorEmbed, formatDuration, safeReplyEphemeral } from '../../utils/embeds.js';

export const statsCommand: SlashCommand = {
  category: 'General',
  data: new SlashCommandBuilder()
    .setName('stats')
    .setDescription('View community growth, ticket metrics, and bot health for this server'),

  async execute(interaction, ctx) {
    if (!interaction.guild) {
      await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'Run this command inside a Discord server.'));
      return;
    }

    const stats = ctx.statisticsService.getGuildStats(interaction.guild);
    const activeTickets = stats.tickets.openCount + stats.tickets.claimedCount;

    const topCategoriesText =
      stats.tickets.topCategories.length > 0
        ? stats.tickets.topCategories
            .map((c, idx) => `${idx + 1}. **${c.categoryName}** (${c.count})`)
            .join('\n')
        : '_No tickets recorded yet._';

    const formatNet = (n: number) => (n >= 0 ? `+${n}` : String(n));

    const embed = baseEmbed(BrandColors.Primary)
      .setTitle(`📊 Community Statistics | ${stats.guildName}`)
      .addFields(
        {
          name: 'Members',
          value: [
            `**Total:** ${stats.totalMembers.toLocaleString()}`,
            `**7d Growth:** ${formatNet(stats.memberGrowth.net7d)} (${stats.memberGrowth.joins7d} joined, ${stats.memberGrowth.leaves7d} left)`,
            `**30d Growth:** ${formatNet(stats.memberGrowth.net30d)} (${stats.memberGrowth.joins30d} joined, ${stats.memberGrowth.leaves30d} left)`,
          ].join('\n'),
          inline: false,
        },
        {
          name: 'Tickets Overview',
          value: [
            `**Active:** ${activeTickets} (${stats.tickets.openCount} open, ${stats.tickets.claimedCount} claimed)`,
            `**Closed:** ${stats.tickets.closedCount}`,
            `**Total:** ${stats.tickets.totalCount}`,
            `**Avg Resolution Time:** ${formatDuration(stats.tickets.avgResolutionSeconds)}`,
          ].join('\n'),
          inline: true,
        },
        {
          name: 'Most Active Categories',
          value: topCategoriesText,
          inline: true,
        },
        {
          name: 'Bot Health',
          value: [
            `**Status:** ${stats.databaseHealthy ? '🟢 Operational' : '🔴 DB Issue'}`,
            `**Uptime:** ${formatDuration(stats.uptimeSeconds)}`,
            `**Ping:** ${Math.round(interaction.client.ws.ping)} ms`,
          ].join('\n'),
          inline: false,
        },
      )
      .setFooter({ text: `Server ID: ${stats.guildId}` });

    await interaction.reply({ embeds: [embed] });
  },
};
