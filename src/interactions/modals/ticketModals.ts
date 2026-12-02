import { ChannelType, type GuildMember, type ModalSubmitInteraction, type TextChannel } from 'discord.js';
import type { BotContext } from '../../types/bot.js';
import { errorEmbed, safeReplyEphemeral, successEmbed } from '../../utils/embeds.js';

export async function handleTicketModal(
  interaction: ModalSubmitInteraction,
  ctx: BotContext,
): Promise<void> {
  if (!interaction.guild || !interaction.channel || interaction.channel.type !== ChannelType.GuildText) {
    await safeReplyEphemeral(interaction, errorEmbed('Invalid Channel', 'This modal must be submitted inside a ticket channel.'));
    return;
  }

  if (interaction.customId.startsWith('ticket:rename_submit:')) {
    const newName = interaction.fields.getTextInputValue('new_channel_name');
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
  }
}
