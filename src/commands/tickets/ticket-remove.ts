import { ChannelType, SlashCommandBuilder, type GuildMember, type TextChannel } from 'discord.js';
import type { SlashCommand } from '../../types/bot.js';
import { errorEmbed, safeReplyEphemeral, successEmbed } from '../../utils/embeds.js';

export const ticketRemoveCommand: SlashCommand = {
  category: 'Tickets',
  data: new SlashCommandBuilder()
    .setName('ticket-remove')
    .setDescription('Remove a member from the current ticket channel')
    .addUserOption((opt) =>
      opt.setName('user').setDescription('Member to remove from this ticket').setRequired(true),
    ),

  async execute(interaction, ctx) {
    if (!interaction.guild || !interaction.channel || interaction.channel.type !== ChannelType.GuildText) {
      await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'Run this command inside a ticket channel.'));
      return;
    }

    const user = interaction.options.getUser('user', true);
    const targetMember = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (!targetMember) {
      await safeReplyEphemeral(interaction, errorEmbed('Member Not Found', 'That user is not in this server.'));
      return;
    }

    const actor = interaction.member as GuildMember;
    const ticket = await ctx.ticketService.removeParticipant(
      interaction.guild,
      interaction.channel as TextChannel,
      actor,
      targetMember,
    );

    await interaction.reply({
      embeds: [
        successEmbed(
          'Participant Removed',
          `<@${targetMember.id}> has been removed from ticket #${String(ticket.ticketNumber).padStart(4, '0')}.`,
        ),
      ],
    });
  },
};
