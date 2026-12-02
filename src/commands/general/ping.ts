import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { SlashCommand } from '../../types/bot.js';
import { BrandColors, baseEmbed } from '../../utils/embeds.js';

export const pingCommand: SlashCommand = {
  category: 'General',
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Check bot response time and Discord gateway latency'),

  async execute(interaction) {
    const start = Date.now();
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const restMs = Date.now() - start;
    const wsMs = Math.round(interaction.client.ws.ping);

    const embed = baseEmbed(BrandColors.Success)
      .setTitle('🏓 Pong!')
      .addFields(
        { name: 'Gateway Ping', value: `${wsMs} ms`, inline: true },
        { name: 'API Roundtrip', value: `${restMs} ms`, inline: true },
      );

    await interaction.editReply({ embeds: [embed] });
  },
};
