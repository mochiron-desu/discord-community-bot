import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';
import type { LogCategory } from '../../types/database.js';
import type { SlashCommand } from '../../types/bot.js';
import {
  BrandColors,
  baseEmbed,
  discordTimestamp,
  errorEmbed,
  safeReplyEphemeral,
  successEmbed,
} from '../../utils/embeds.js';

export const configLogsCommand: SlashCommand = {
  category: 'Configuration',
  data: new SlashCommandBuilder()
    .setName('config-logs')
    .setDescription('Configure server activity logging channels and inspect recent audit events')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('set-channel')
        .setDescription('Set or clear the log channel for all events or a specific category')
        .addStringOption((opt) =>
          opt
            .setName('category')
            .setDescription('Event category to route')
            .setRequired(true)
            .addChoices(
              { name: 'Default (All Events)', value: 'default' },
              { name: 'Messages (Edits / Deletes)', value: 'messages' },
              { name: 'Members (Joins / Leaves / Roles)', value: 'members' },
              { name: 'Moderation (Bans / Unbans)', value: 'moderation' },
              { name: 'Tickets', value: 'tickets' },
              { name: 'Server & Config Changes', value: 'server' },
            ),
        )
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Target text channel (leave empty to clear)')
            .addChannelTypes(ChannelType.GuildText),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('toggle')
        .setDescription('Enable or disable Discord log delivery for this server')
        .addBooleanOption((opt) =>
          opt.setName('enabled').setDescription('Whether logging embeds are sent').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('recent')
        .setDescription('Show recent persisted server activity log events')
        .addIntegerOption((opt) =>
          opt
            .setName('limit')
            .setDescription('Number of events to show (1-20)')
            .setMinValue(1)
            .setMaxValue(20),
        ),
    ),

  async execute(interaction, ctx) {
    if (!interaction.guild) {
      await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'Run this command inside a server.'));
      return;
    }

    const sub = interaction.options.getSubcommand(true);

    if (sub === 'set-channel') {
      const category = interaction.options.getString('category', true) as LogCategory;
      const channel = interaction.options.getChannel('channel');
      ctx.guildConfigRepo.setLogChannel(interaction.guild.id, category, channel?.id ?? null);

      await ctx.loggingService.logEvent({
        guild: interaction.guild,
        category: 'server',
        eventType: 'config_update',
        title: 'Log Channel Updated',
        description: `<@${interaction.user.id}> updated **${category}** log channel to ${channel ? `<#${channel.id}>` : '_cleared_'}.`,
        summary: `Updated ${category} log channel`,
        actorId: interaction.user.id,
        channelId: channel?.id ?? null,
      });

      await interaction.reply({
        embeds: [
          successEmbed(
            'Logging Channel Updated',
            channel
              ? `**${category}** events will now be logged to <#${channel.id}>.`
              : `Cleared custom channel for **${category}** events.`,
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (sub === 'toggle') {
      const enabled = interaction.options.getBoolean('enabled', true);
      ctx.guildConfigRepo.update(interaction.guild.id, { logEnabled: enabled });

      await ctx.loggingService.logEvent({
        guild: interaction.guild,
        category: 'server',
        eventType: 'config_update',
        title: 'Logging Toggled',
        description: `<@${interaction.user.id}> ${enabled ? 'enabled' : 'disabled'} Discord activity logging.`,
        summary: `${enabled ? 'Enabled' : 'Disabled'} activity logging`,
        actorId: interaction.user.id,
      });

      await interaction.reply({
        embeds: [
          successEmbed(
            'Logging Updated',
            `Activity logging is now **${enabled ? 'enabled' : 'disabled'}** for this server.`,
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (sub === 'recent') {
      const limit = interaction.options.getInteger('limit') ?? 10;
      const logs = ctx.loggingService.getRecentLogs(interaction.guild.id, limit);

      const description =
        logs.length > 0
          ? logs
              .map(
                (entry) =>
                  `${discordTimestamp(entry.createdAt, 'R')} **\`${entry.eventType}\`** - ${entry.summary}`,
              )
              .join('\n')
          : '_No activity events recorded yet._';

      const embed = baseEmbed(BrandColors.Info)
        .setTitle(`📋 Recent Activity Logs (Last ${logs.length})`)
        .setDescription(description.slice(0, 4000));

      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }
  },
};
