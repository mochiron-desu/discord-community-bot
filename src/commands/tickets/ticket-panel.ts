import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type TextChannel,
} from 'discord.js';
import type { SlashCommand } from '../../types/bot.js';
import { errorEmbed, safeReplyEphemeral, successEmbed } from '../../utils/embeds.js';

export const ticketPanelCommand: SlashCommand = {
  category: 'Tickets',
  data: new SlashCommandBuilder()
    .setName('ticket-panel')
    .setDescription('Deploy an interactive ticket creation panel to a channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('Channel to send the ticket panel to (defaults to current channel)')
        .addChannelTypes(ChannelType.GuildText),
    )
    .addStringOption((opt) =>
      opt
        .setName('title')
        .setDescription('Custom title for the ticket panel embed')
        .setMaxLength(100),
    )
    .addStringOption((opt) =>
      opt
        .setName('description')
        .setDescription('Custom description shown above the category list')
        .setMaxLength(500),
    )
    .addStringOption((opt) =>
      opt
        .setName('style')
        .setDescription('Display categories as buttons or a dropdown menu')
        .addChoices(
          { name: 'Buttons (Recommended)', value: 'buttons' },
          { name: 'Select Menu', value: 'select' },
        ),
    ),

  async execute(interaction, ctx) {
    if (!interaction.guild) {
      await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'Run this command inside a server.'));
      return;
    }

    const target = (interaction.options.getChannel('channel') ?? interaction.channel) as TextChannel | null;
    if (!target || target.type !== ChannelType.GuildText) {
      await safeReplyEphemeral(interaction, errorEmbed('Invalid Channel', 'Please select a text channel.'));
      return;
    }

    const title = interaction.options.getString('title') ?? undefined;
    const description = interaction.options.getString('description') ?? undefined;
    const style = (interaction.options.getString('style') as 'buttons' | 'select' | null) ?? 'buttons';

    const { embed, components } = ctx.ticketService.buildTicketPanelMessage(
      interaction.guild.id,
      title,
      description,
      style,
    );

    await target.send({ embeds: [embed], components });
    await interaction.reply({
      embeds: [successEmbed('Ticket Panel Deployed', `Ticket panel sent to <#${target.id}>.`)],
      flags: MessageFlags.Ephemeral,
    });
  },
};
