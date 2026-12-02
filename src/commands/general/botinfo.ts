import { MessageFlags, SlashCommandBuilder, version as djsVersion } from 'discord.js';
import type { SlashCommand } from '../../types/bot.js';
import { BrandColors, baseEmbed, discordTimestamp, formatDuration } from '../../utils/embeds.js';

export const botInfoCommand: SlashCommand = {
  category: 'General',
  data: new SlashCommandBuilder()
    .setName('botinfo')
    .setDescription('Display bot health, runtime versions, and uptime'),

  async execute(interaction, ctx) {
    const uptimeSeconds = Math.floor((Date.now() - ctx.startedAt.getTime()) / 1000);
    const dbOk = ctx.db.healthCheck();
    const memoryMb = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);

    const embed = baseEmbed(BrandColors.Primary)
      .setTitle('🤖 Bot Information & Health')
      .addFields(
        { name: 'Uptime', value: formatDuration(uptimeSeconds), inline: true },
        { name: 'Started', value: discordTimestamp(ctx.startedAt, 'R'), inline: true },
        { name: 'Database (SQLite)', value: dbOk ? '🟢 Healthy' : '🔴 Unreachable', inline: true },
        { name: 'Servers', value: String(interaction.client.guilds.cache.size), inline: true },
        { name: 'Memory (RSS)', value: `${memoryMb} MB`, inline: true },
        { name: 'Gateway Ping', value: `${Math.round(interaction.client.ws.ping)} ms`, inline: true },
        { name: 'Node.js', value: process.version, inline: true },
        { name: 'Discord.js', value: `v${djsVersion}`, inline: true },
      );

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
