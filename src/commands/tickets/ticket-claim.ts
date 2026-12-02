import { SlashCommandBuilder, type GuildMember } from 'discord.js';
import type { SlashCommand } from '../../types/bot.js';
import { errorEmbed, safeReplyEphemeral, successEmbed } from '../../utils/embeds.js';

export const ticketClaimCommand: SlashCommand = {
  category: 'Tickets',
  data: new SlashCommandBuilder()
    .setName('ticket-claim')
    .setDescription('Claim or unclaim the current ticket channel')
    .addBooleanOption((opt) =>
      opt
        .setName('unclaim')
        .setDescription('Set true to release your claim on this ticket'),
    ),

  async execute(interaction, ctx) {
    if (!interaction.guild || !interaction.channel) {
      await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'Run this command inside a ticket channel.'));
      return;
    }

    const ticket = ctx.ticketService.getTicketByChannel(interaction.guild.id, interaction.channel.id);
    if (!ticket) {
      await safeReplyEphemeral(interaction, errorEmbed('Not a Ticket', 'This channel is not a ticket channel.'));
      return;
    }

    const member = interaction.member as GuildMember;
    const unclaim = interaction.options.getBoolean('unclaim') ?? false;

    const updated = unclaim
      ? await ctx.ticketService.unclaimTicket(interaction.guild, member, ticket.id)
      : await ctx.ticketService.claimTicket(interaction.guild, member, ticket.id);

    await interaction.reply({
      embeds: [
        successEmbed(
          unclaim ? 'Ticket Unclaimed' : 'Ticket Claimed',
          unclaim
            ? `<@${member.id}> released their claim on ticket #${String(updated.ticketNumber).padStart(4, '0')}.`
            : `<@${member.id}> is now assigned to ticket #${String(updated.ticketNumber).padStart(4, '0')}.`,
        ),
      ],
    });
  },
};
