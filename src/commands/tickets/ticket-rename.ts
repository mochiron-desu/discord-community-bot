import { ChannelType, SlashCommandBuilder, type GuildMember, type TextChannel } from 'discord.js';
import type { SlashCommand } from '../../types/bot.js';
import { errorEmbed, safeReplyEphemeral, successEmbed } from '../../utils/embeds.js';

export const ticketRenameCommand: SlashCommand = {
  category: 'Tickets',
  data: new SlashCommandBuilder()
    .setName('ticket-rename')
    .setDescription('Rename the current ticket channel')
    .addStringOption((opt) =>
      opt
        .setName('name')
        .setDescription('New channel name (letters, numbers, hyphens)')
        .setRequired(true)
        .setMaxLength(80),
    ),

  async execute(interaction, ctx) {
    if (!interaction.guild || !interaction.channel || interaction.channel.type !== ChannelType.GuildText) {
      await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'Run this command inside a ticket channel.'));
      return;
    }

    const newName = interaction.options.getString('name', true);
    const actor = interaction.member as GuildMember;

    const { channelName } = await ctx.ticketService.renameTicket(
      interaction.guild,
      interaction.channel as TextChannel,
      actor,
      newName,
    );

    await interaction.reply({
      embeds: [successEmbed('Ticket Renamed', `Channel renamed to **#${channelName}**.`)],
    });
  },
};
