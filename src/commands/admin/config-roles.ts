import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import type { RolePanelMode } from '../../types/database.js';
import type { SlashCommand } from '../../types/bot.js';
import {
  BrandColors,
  baseEmbed,
  errorEmbed,
  safeReplyEphemeral,
  successEmbed,
} from '../../utils/embeds.js';

export const configRolesCommand: SlashCommand = {
  category: 'Configuration',
  data: new SlashCommandBuilder()
    .setName('config-roles')
    .setDescription('Create, list, or delete self-assignable role panels')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand((sub) =>
      sub
        .setName('create-panel')
        .setDescription('Create or update a role panel')
        .addStringOption((opt) =>
          opt.setName('slug').setDescription('Short unique identifier (e.g. interests, gaming)').setRequired(true).setMaxLength(32),
        )
        .addStringOption((opt) =>
          opt.setName('title').setDescription('Panel embed title').setRequired(true).setMaxLength(100),
        )
        .addStringOption((opt) =>
          opt.setName('description').setDescription('Panel embed description').setRequired(true).setMaxLength(500),
        )
        .addStringOption((opt) =>
          opt
            .setName('category')
            .setDescription('Role category (e.g. interests, notifications, gaming)')
            .setMaxLength(32),
        )
        .addStringOption((opt) =>
          opt
            .setName('mode')
            .setDescription('Interaction style')
            .addChoices(
              { name: 'Buttons', value: 'buttons' },
              { name: 'Select Menu', value: 'select' },
            ),
        )
        .addIntegerOption((opt) =>
          opt
            .setName('max_roles')
            .setDescription('Optional maximum roles a member can hold from this panel')
            .setMinValue(1)
            .setMaxValue(25),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('delete-panel')
        .setDescription('Delete a configured role panel')
        .addStringOption((opt) =>
          opt.setName('slug').setDescription('Slug of the panel to delete').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName('list-panels').setDescription('List all configured role panels for this server'),
    ),

  async execute(interaction, ctx) {
    if (!interaction.guild) {
      await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'Run this command inside a server.'));
      return;
    }

    const sub = interaction.options.getSubcommand(true);

    if (sub === 'create-panel') {
      const slug = interaction.options.getString('slug', true);
      const title = interaction.options.getString('title', true);
      const description = interaction.options.getString('description', true);
      const category = interaction.options.getString('category') ?? 'general';
      const mode = (interaction.options.getString('mode') as RolePanelMode | null) ?? 'buttons';
      const maxRoles = interaction.options.getInteger('max_roles');

      const panel = ctx.roleService.createOrUpdatePanel({
        guildId: interaction.guild.id,
        slug,
        title,
        description,
        category,
        mode,
        maxRoles,
      });

      await ctx.loggingService.logEvent({
        guild: interaction.guild,
        category: 'server',
        eventType: 'config_update',
        title: 'Role Panel Saved',
        description: `<@${interaction.user.id}> created/updated role panel \`${panel.slug}\` (${panel.mode}).`,
        summary: `Saved role panel ${panel.slug}`,
        actorId: interaction.user.id,
      });

      await interaction.reply({
        embeds: [
          successEmbed(
            'Role Panel Saved',
            `Panel **${panel.title}** (\`${panel.slug}\`) is ready. Add roles with \`/role-add\` and deploy it with \`/role-panel\`.`,
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (sub === 'delete-panel') {
      const slug = interaction.options.getString('slug', true);
      const deleted = ctx.roleService.deletePanel(interaction.guild.id, slug);
      if (!deleted) {
        await safeReplyEphemeral(
          interaction,
          errorEmbed('Not Found', `Role panel \`${slug}\` does not exist.`),
        );
        return;
      }

      await ctx.loggingService.logEvent({
        guild: interaction.guild,
        category: 'server',
        eventType: 'config_update',
        title: 'Role Panel Deleted',
        description: `<@${interaction.user.id}> deleted role panel \`${slug}\`.`,
        summary: `Deleted role panel ${slug}`,
        actorId: interaction.user.id,
      });

      await interaction.reply({
        embeds: [successEmbed('Role Panel Deleted', `Deleted role panel \`${slug}\`.`)],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (sub === 'list-panels') {
      const panels = ctx.roleService.listPanels(interaction.guild.id);
      const embed = baseEmbed(BrandColors.Info)
        .setTitle(`🎭 Configured Role Panels (${panels.length})`)
        .setDescription(
          panels.length > 0
            ? panels
                .map(
                  (p) =>
                    `**${p.title}** (\`${p.slug}\`)\nCategory: \`${p.category}\` • Mode: \`${p.mode}\` • Roles: **${p.options.length}**${p.maxRoles ? ` • Max: ${p.maxRoles}` : ''}`,
                )
                .join('\n\n')
            : '_No role panels configured yet. Create one with `/config-roles create-panel`._',
        );

      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }
  },
};
