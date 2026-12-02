import { MessageFlags, type GuildMember, type StringSelectMenuInteraction } from 'discord.js';
import type { BotContext } from '../../types/bot.js';
import { errorEmbed, safeReplyEphemeral, successEmbed } from '../../utils/embeds.js';

export async function handleSelectMenu(
  interaction: StringSelectMenuInteraction,
  ctx: BotContext,
): Promise<void> {
  if (!interaction.guild) {
    await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'This menu must be used in a server.'));
    return;
  }

  const member = interaction.member as GuildMember;

  if (interaction.customId === 'ticket:create_select') {
    const selected = interaction.values[0];
    const categoryId = selected ? Number.parseInt(selected, 10) : Number.NaN;
    if (!Number.isInteger(categoryId)) {
      await safeReplyEphemeral(interaction, errorEmbed('Invalid Selection', 'Please select a valid ticket category.'));
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const { ticket, channel } = await ctx.ticketService.createTicket(
      interaction.guild,
      member,
      categoryId,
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

  if (interaction.customId.startsWith('role:select:')) {
    const panelId = Number.parseInt(interaction.customId.split(':')[2] ?? '', 10);
    if (!Number.isInteger(panelId)) {
      await safeReplyEphemeral(interaction, errorEmbed('Invalid Panel', 'This role menu is malformed.'));
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const result = await ctx.roleService.syncSelectRolesForMember(
      interaction.guild,
      member,
      panelId,
      interaction.values,
    );

    const lines: string[] = [];
    if (result.added.length > 0) lines.push(`**Added:** ${result.added.join(', ')}`);
    if (result.removed.length > 0) lines.push(`**Removed:** ${result.removed.join(', ')}`);
    if (result.skipped.length > 0) {
      lines.push(`**Skipped (permission/hierarchy):** ${result.skipped.join(', ')}`);
    }
    if (lines.length === 0) {
      lines.push('No role changes were needed.');
    }

    await interaction.editReply({
      embeds: [successEmbed('Roles Updated', lines.join('\n'))],
    });
  }
}
