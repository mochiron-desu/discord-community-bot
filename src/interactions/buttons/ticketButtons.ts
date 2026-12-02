import {
  ActionRowBuilder,
  ChannelType,
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type GuildMember,
  type TextChannel,
} from 'discord.js';
import type { BotContext } from '../../types/bot.js';
import { errorEmbed, safeReplyEphemeral, successEmbed, warningEmbed } from '../../utils/embeds.js';

export async function handleTicketButton(
  interaction: ButtonInteraction,
  ctx: BotContext,
): Promise<void> {
  if (!interaction.guild) {
    await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'This action must be used in a server.'));
    return;
  }

  const parts = interaction.customId.split(':');
  const action = parts[1];
  const rawId = parts[2];
  const numericId = rawId ? Number.parseInt(rawId, 10) : Number.NaN;

  if (!action || !Number.isInteger(numericId)) {
    await safeReplyEphemeral(interaction, errorEmbed('Invalid Action', 'This button payload is malformed.'));
    return;
  }

  const member = interaction.member as GuildMember;

  if (action === 'create') {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const { ticket, channel } = await ctx.ticketService.createTicket(
      interaction.guild,
      member,
      numericId,
    );
    const padded = String(ticket.ticketNumber).padStart(4, '0');
    await interaction.editReply({
      embeds: [
        successEmbed(
          `Ticket #${padded} Created`,
          `Your private ticket channel is ready: <#${channel.id}>.`,
        ),
      ],
    });
    return;
  }

  if (action === 'claim') {
    const updated = await ctx.ticketService.claimTicket(interaction.guild, member, numericId);
    await interaction.update({
      embeds: [ctx.ticketService.buildTicketOverviewEmbed(updated)],
      components: [ctx.ticketService.buildTicketControls(updated)],
    });
    return;
  }

  if (action === 'unclaim') {
    const updated = await ctx.ticketService.unclaimTicket(interaction.guild, member, numericId);
    await interaction.update({
      embeds: [ctx.ticketService.buildTicketOverviewEmbed(updated)],
      components: [ctx.ticketService.buildTicketControls(updated)],
    });
    return;
  }

  if (action === 'rename_modal') {
    const modal = new ModalBuilder()
      .setCustomId(`ticket:rename_submit:${numericId}`)
      .setTitle('Rename Ticket Channel');

    const input = new TextInputBuilder()
      .setCustomId('new_channel_name')
      .setLabel('New channel name')
      .setPlaceholder('e.g. billing-invoice-402')
      .setStyle(TextInputStyle.Short)
      .setMinLength(2)
      .setMaxLength(80)
      .setRequired(true);

    modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
    await interaction.showModal(modal);
    return;
  }

  if (action === 'close_prompt') {
    const ticket = ctx.ticketService.getTicketById(interaction.guild.id, numericId);
    if (!ticket) {
      await safeReplyEphemeral(interaction, errorEmbed('Not Found', 'This ticket no longer exists.'));
      return;
    }
    const padded = String(ticket.ticketNumber).padStart(4, '0');
    await interaction.reply({
      embeds: [
        warningEmbed(
          `Confirm Close: Ticket #${padded}`,
          'Are you sure you want to close this ticket? A transcript will be generated and the channel will be locked.',
        ),
      ],
      components: [ctx.ticketService.buildCloseConfirmationRow(ticket.id)],
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (action === 'close_cancel') {
    await interaction.update({
      embeds: [successEmbed('Close Cancelled', 'This ticket remains open.')],
      components: [],
    });
    return;
  }

  if (action === 'close_confirm') {
    if (!interaction.channel || interaction.channel.type !== ChannelType.GuildText) {
      await safeReplyEphemeral(interaction, errorEmbed('Invalid Channel', 'This must be run in a ticket text channel.'));
      return;
    }

    await interaction.deferUpdate();
    const { ticket, messageCount } = await ctx.ticketService.closeTicket(
      interaction.guild,
      interaction.channel as TextChannel,
      member,
      numericId,
    );
    const padded = String(ticket.ticketNumber).padStart(4, '0');
    await interaction.editReply({
      embeds: [
        successEmbed(
          `Ticket #${padded} Closed`,
          `Ticket closed and transcript archived (${messageCount} messages captured).`,
        ),
      ],
      components: [],
    });
    return;
  }

  if (action === 'reopen') {
    if (!interaction.channel || interaction.channel.type !== ChannelType.GuildText) {
      await safeReplyEphemeral(interaction, errorEmbed('Invalid Channel', 'This must be run in a ticket text channel.'));
      return;
    }

    const reopened = await ctx.ticketService.reopenTicket(
      interaction.guild,
      interaction.channel as TextChannel,
      member,
      numericId,
    );

    await interaction.update({
      embeds: [ctx.ticketService.buildTicketOverviewEmbed(reopened)],
      components: [ctx.ticketService.buildTicketControls(reopened)],
    });
    return;
  }

  if (action === 'delete') {
    if (!interaction.channel || interaction.channel.type !== ChannelType.GuildText) {
      await safeReplyEphemeral(interaction, errorEmbed('Invalid Channel', 'This must be run in a ticket text channel.'));
      return;
    }

    await interaction.reply({
      embeds: [warningEmbed('Deleting Channel', 'Removing this closed ticket channel now...')],
      flags: MessageFlags.Ephemeral,
    });

    await ctx.ticketService.deleteTicketChannel(
      interaction.guild,
      interaction.channel as TextChannel,
      member,
      numericId,
    );
  }
}
