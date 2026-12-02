import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type TextChannel,
} from 'discord.js';
import type { SlashCommand } from '../../types/bot.js';
import { errorEmbed, safeReplyEphemeral, successEmbed } from '../../utils/embeds.js';

export const rolePanelCommand: SlashCommand = {
  category: 'Roles',
  data: new SlashCommandBuilder()
    .setName('role-panel')
    .setDescription('Deploy a configured self-assignable role panel to any text channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addStringOption((opt) =>
      opt
        .setName('panel')
        .setDescription('Slug of the role panel to deploy (see /config-roles list-panels)')
        .setRequired(true)
        .setMaxLength(32),
    )
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('Target channel (defaults to current channel)')
        .addChannelTypes(ChannelType.GuildText),
    ),

  async execute(interaction, ctx) {
    if (!interaction.guild) {
      await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'Run this command inside a server.'));
      return;
    }

    const slug = interaction.options.getString('panel', true);
    const panel = ctx.roleService.getPanelBySlug(interaction.guild.id, slug);
    if (!panel) {
      await safeReplyEphemeral(
        interaction,
        errorEmbed('Panel Not Found', `No role panel found with slug \`${slug}\`. Run \`/config-roles list-panels\` to view available panels.`),
      );
      return;
    }

    const target = (interaction.options.getChannel('channel') ?? interaction.channel) as TextChannel | null;
    if (!target || target.type !== ChannelType.GuildText) {
      await safeReplyEphemeral(interaction, errorEmbed('Invalid Channel', 'Please select a text channel.'));
      return;
    }

    const { embed, components } = ctx.roleService.buildPanelMessage(panel);
    await target.send({ embeds: [embed], components });

    await interaction.reply({
      embeds: [
        successEmbed(
          'Role Panel Deployed',
          `Deployed role panel **${panel.title}** (\`${panel.slug}\`) to <#${target.id}>.`,
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
