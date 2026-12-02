import { ChannelType, SlashCommandBuilder, type GuildMember, type TextChannel } from 'discord.js';
import type { SlashCommand } from '../../types/bot.js';
import { errorEmbed, safeReplyEphemeral, successEmbed } from '../../utils/embeds.js';

export const ticketReopenCommand: SlashCommand = {
  category: 'Tickets',
  data: new SlashCommandBuilder()
    .setName('ticket-reopen')
    .setDescription('Reopen a closed ticket in this channel'),

  async execute(interaction, ctx) {
    if (!interaction.guild || !interaction.channel || interaction.channel.type !== ChannelType.GuildText) {
      await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'Run this command inside a ticket channel.'));
      return;
    }

    const ticket = ctx.ticketService.getTicketByChannel(interaction.guild.id, interaction.channel.id);
    if (!ticket) {
      await safeReplyEphemeral(interaction, errorEmbed('Not a Ticket', 'This channel is not a ticket channel.'));
      return;
    }

    const actor = interaction.member as GuildMember;
    const reopened = await ctx.ticketService.reopenTicket(
      interaction.guild,
      interaction.channel as TextChannel,
      actor,
      ticket.id,
    );

    await interaction.reply({
      embeds: [
        successEmbed(
          'Ticket Reopened',
          `Ticket #${String(reopened.ticketNumber).padStart(4, '0')} has been reopened by <@${actor.id}>.`,
        ),
      ],
      components: [ctx.ticketService.buildTicketControls(reopened)],
    });
  },
};
