import { ChannelType, MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { SlashCommand } from '../../types/bot.js';
import { errorEmbed, safeReplyEphemeral, warningEmbed } from '../../utils/embeds.js';

export const ticketCloseCommand: SlashCommand = {
  category: 'Tickets',
  data: new SlashCommandBuilder()
    .setName('ticket-close')
    .setDescription('Close the current ticket (prompts for confirmation and saves a transcript)')
    .addStringOption((opt) =>
      opt
        .setName('reason')
        .setDescription('Optional reason for closing this ticket')
        .setMaxLength(200),
    ),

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
    if (ticket.status === 'closed') {
      await safeReplyEphemeral(interaction, errorEmbed('Already Closed', 'This ticket is already closed.'));
      return;
    }

    const reason = interaction.options.getString('reason');
    const padded = String(ticket.ticketNumber).padStart(4, '0');

    await interaction.reply({
      embeds: [
        warningEmbed(
          `Confirm Close: Ticket #${padded}`,
          `Closing this ticket will generate a transcript, archive it if configured, and lock this channel.${reason ? `\n\n**Reason:** ${reason}` : ''}`,
        ),
      ],
      components: [ctx.ticketService.buildCloseConfirmationRow(ticket.id)],
      flags: MessageFlags.Ephemeral,
    });
  },
};
