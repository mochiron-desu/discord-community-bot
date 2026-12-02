import {
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type GuildMember,
  type Role,
} from 'discord.js';
import type { SlashCommand } from '../../types/bot.js';
import { errorEmbed, safeReplyEphemeral, successEmbed } from '../../utils/embeds.js';

export const roleAddCommand: SlashCommand = {
  category: 'Roles',
  data: new SlashCommandBuilder()
    .setName('role-add')
    .setDescription('Add an approved self-assignable role to an existing role panel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addStringOption((opt) =>
      opt.setName('panel').setDescription('Role panel slug').setRequired(true).setMaxLength(32),
    )
    .addRoleOption((opt) =>
      opt.setName('role').setDescription('Discord role to allow members to self-assign').setRequired(true),
    )
    .addStringOption((opt) =>
      opt.setName('label').setDescription('Button or menu label').setRequired(true).setMaxLength(80),
    )
    .addStringOption((opt) =>
      opt.setName('description').setDescription('Short description shown on the panel').setMaxLength(100),
    )
    .addStringOption((opt) =>
      opt.setName('emoji').setDescription('Optional emoji for this role button/option').setMaxLength(32),
    ),

  async execute(interaction, ctx) {
    if (!interaction.guild) {
      await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'Run this command inside a server.'));
      return;
    }

    const panelSlug = interaction.options.getString('panel', true);
    const role = interaction.options.getRole('role', true) as Role;
    const label = interaction.options.getString('label', true);
    const description = interaction.options.getString('description');
    const emoji = interaction.options.getString('emoji');
    const actor = interaction.member as GuildMember;

    ctx.roleService.addRoleToPanel({
      guild: interaction.guild,
      actor,
      panelSlug,
      role,
      label,
      description,
      emoji,
    });

    await ctx.loggingService.logEvent({
      guild: interaction.guild,
      category: 'server',
      eventType: 'config_update',
      title: 'Role Panel Option Added',
      description: `<@${actor.id}> added <@&${role.id}> to role panel \`${panelSlug}\`.`,
      summary: `Added role ${role.name} to role panel ${panelSlug}`,
      actorId: actor.id,
      targetId: role.id,
    });

    await interaction.reply({
      embeds: [
        successEmbed(
          'Role Added to Panel',
          `Added <@&${role.id}> as **${label}** to panel \`${panelSlug}\`. Re-run \`/role-panel\` to post an updated panel.`,
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
