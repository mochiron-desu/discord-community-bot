import {
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type GuildMember,
} from 'discord.js';
import type { SlashCommand } from '../../types/bot.js';
import { errorEmbed, safeReplyEphemeral, successEmbed } from '../../utils/embeds.js';

export const roleRemoveCommand: SlashCommand = {
  category: 'Roles',
  data: new SlashCommandBuilder()
    .setName('role-remove')
    .setDescription('Remove a role option from a self-assignable role panel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addStringOption((opt) =>
      opt.setName('panel').setDescription('Role panel slug').setRequired(true).setMaxLength(32),
    )
    .addRoleOption((opt) =>
      opt.setName('role').setDescription('Role to remove from the panel').setRequired(true),
    ),

  async execute(interaction, ctx) {
    if (!interaction.guild) {
      await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'Run this command inside a server.'));
      return;
    }

    const panelSlug = interaction.options.getString('panel', true);
    const role = interaction.options.getRole('role', true);
    const actor = interaction.member as GuildMember;

    const removed = ctx.roleService.removeRoleFromPanel(interaction.guild.id, panelSlug, role.id);
    if (!removed) {
      await safeReplyEphemeral(
        interaction,
        errorEmbed('Role Not Found', `<@&${role.id}> is not configured on panel \`${panelSlug}\`.`),
      );
      return;
    }

    await ctx.loggingService.logEvent({
      guild: interaction.guild,
      category: 'server',
      eventType: 'config_update',
      title: 'Role Panel Option Removed',
      description: `<@${actor.id}> removed <@&${role.id}> from role panel \`${panelSlug}\`.`,
      summary: `Removed role ${role.name} from role panel ${panelSlug}`,
      actorId: actor.id,
      targetId: role.id,
    });

    await interaction.reply({
      embeds: [
        successEmbed(
          'Role Removed from Panel',
          `Removed <@&${role.id}> from panel \`${panelSlug}\`.`,
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
