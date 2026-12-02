import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';
import type { TicketButtonStyle } from '../../types/database.js';
import type { SlashCommand } from '../../types/bot.js';
import {
  BrandColors,
  baseEmbed,
  errorEmbed,
  safeReplyEphemeral,
  successEmbed,
} from '../../utils/embeds.js';

export const configTicketsCommand: SlashCommand = {
  category: 'Configuration',
  data: new SlashCommandBuilder()
    .setName('config-tickets')
    .setDescription('Configure ticket channels, limits, and ticket categories')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('settings')
        .setDescription('Configure default ticket category channel, archive channel, and user limit')
        .addChannelOption((opt) =>
          opt
            .setName('category_channel')
            .setDescription('Discord category where new ticket channels are created')
            .addChannelTypes(ChannelType.GuildCategory),
        )
        .addChannelOption((opt) =>
          opt
            .setName('archive_channel')
            .setDescription('Text channel where closed ticket transcripts are posted')
            .addChannelTypes(ChannelType.GuildText),
        )
        .addIntegerOption((opt) =>
          opt
            .setName('max_open_per_user')
            .setDescription('Maximum simultaneous open tickets per member (1-20)')
            .setMinValue(1)
            .setMaxValue(20),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('add-category')
        .setDescription('Create or update a ticket category')
        .addStringOption((opt) =>
          opt.setName('slug').setDescription('Short unique key (e.g. support, billing)').setRequired(true).setMaxLength(32),
        )
        .addStringOption((opt) =>
          opt.setName('name').setDescription('Display name shown on the ticket panel').setRequired(true).setMaxLength(60),
        )
        .addStringOption((opt) =>
          opt.setName('description').setDescription('Short explanation of when to pick this category').setRequired(true).setMaxLength(150),
        )
        .addRoleOption((opt) =>
          opt.setName('staff_role').setDescription('Staff role granted access and pinged for this category'),
        )
        .addChannelOption((opt) =>
          opt
            .setName('parent_category')
            .setDescription('Optional Discord category channel override for this ticket type')
            .addChannelTypes(ChannelType.GuildCategory),
        )
        .addStringOption((opt) =>
          opt.setName('emoji').setDescription('Optional emoji for the button/menu option').setMaxLength(32),
        )
        .addStringOption((opt) =>
          opt
            .setName('button_style')
            .setDescription('Button color style')
            .addChoices(
              { name: 'Primary (Blurple)', value: 'Primary' },
              { name: 'Secondary (Grey)', value: 'Secondary' },
              { name: 'Success (Green)', value: 'Success' },
              { name: 'Danger (Red)', value: 'Danger' },
            ),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove-category')
        .setDescription('Delete a ticket category')
        .addStringOption((opt) =>
          opt.setName('slug').setDescription('Category slug to remove').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName('list-categories').setDescription('List all ticket categories configured for this server'),
    ),

  async execute(interaction, ctx) {
    if (!interaction.guild) {
      await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'Run this command inside a server.'));
      return;
    }

    const sub = interaction.options.getSubcommand(true);

    if (sub === 'settings') {
      const categoryChan = interaction.options.getChannel('category_channel');
      const archiveChan = interaction.options.getChannel('archive_channel');
      const maxOpen = interaction.options.getInteger('max_open_per_user');

      if (!categoryChan && !archiveChan && maxOpen === null) {
        await safeReplyEphemeral(
          interaction,
          errorEmbed('No Changes Provided', 'Provide at least one setting to update.'),
        );
        return;
      }

      const updated = ctx.guildConfigRepo.update(interaction.guild.id, {
        ...(categoryChan ? { ticketCategoryChannelId: categoryChan.id } : {}),
        ...(archiveChan ? { ticketArchiveChannelId: archiveChan.id } : {}),
        ...(maxOpen !== null ? { maxOpenTicketsPerUser: maxOpen } : {}),
      });

      await ctx.loggingService.logEvent({
        guild: interaction.guild,
        category: 'server',
        eventType: 'config_update',
        title: 'Ticket Settings Updated',
        description: `<@${interaction.user.id}> updated server ticket settings.`,
        summary: 'Updated ticket settings',
        actorId: interaction.user.id,
      });

      await interaction.reply({
        embeds: [
          successEmbed(
            'Ticket Settings Updated',
            [
              `**Ticket Category:** ${updated.ticketCategoryChannelId ? `<#${updated.ticketCategoryChannelId}>` : '_Not set_'}`,
              `**Transcript Archive:** ${updated.ticketArchiveChannelId ? `<#${updated.ticketArchiveChannelId}>` : '_Not set_'}`,
              `**Max Open Per User:** ${updated.maxOpenTicketsPerUser}`,
            ].join('\n'),
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (sub === 'add-category') {
      const slug = interaction.options.getString('slug', true);
      const name = interaction.options.getString('name', true);
      const description = interaction.options.getString('description', true);
      const staffRole = interaction.options.getRole('staff_role');
      const parentChan = interaction.options.getChannel('parent_category');
      const emoji = interaction.options.getString('emoji');
      const buttonStyle =
        (interaction.options.getString('button_style') as TicketButtonStyle | null) ?? 'Primary';

      const cat = ctx.ticketService.upsertCategory({
        guildId: interaction.guild.id,
        slug,
        name,
        description,
        staffRoleId: staffRole?.id ?? null,
        parentChannelId: parentChan?.id ?? null,
        emoji,
        buttonStyle,
      });

      await ctx.loggingService.logEvent({
        guild: interaction.guild,
        category: 'server',
        eventType: 'config_update',
        title: 'Ticket Category Saved',
        description: `<@${interaction.user.id}> configured ticket category **${cat.name}** (\`${cat.slug}\`).`,
        summary: `Saved ticket category ${cat.slug}`,
        actorId: interaction.user.id,
      });

      await interaction.reply({
        embeds: [
          successEmbed(
            'Ticket Category Saved',
            `Saved **${cat.name}** (\`${cat.slug}\`)${cat.staffRoleId ? ` with staff role <@&${cat.staffRoleId}>` : ''}.`,
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (sub === 'remove-category') {
      const slug = interaction.options.getString('slug', true);
      const deleted = ctx.ticketService.deleteCategory(interaction.guild.id, slug);
      if (!deleted) {
        await safeReplyEphemeral(
          interaction,
          errorEmbed('Not Found', `Ticket category \`${slug}\` does not exist.`),
        );
        return;
      }

      await ctx.loggingService.logEvent({
        guild: interaction.guild,
        category: 'server',
        eventType: 'config_update',
        title: 'Ticket Category Removed',
        description: `<@${interaction.user.id}> removed ticket category \`${slug}\`.`,
        summary: `Removed ticket category ${slug}`,
        actorId: interaction.user.id,
      });

      await interaction.reply({
        embeds: [successEmbed('Ticket Category Removed', `Deleted category \`${slug}\`.`)],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (sub === 'list-categories') {
      const categories = ctx.ticketService.listCategories(interaction.guild.id);
      const embed = baseEmbed(BrandColors.Info)
        .setTitle(`🎫 Ticket Categories (${categories.length})`)
        .setDescription(
          categories.length > 0
            ? categories
                .map(
                  (c) =>
                    `${c.emoji ? `${c.emoji} ` : ''}**${c.name}** (\`${c.slug}\`)\n${c.description}\nStaff Role: ${c.staffRoleId ? `<@&${c.staffRoleId}>` : '_Any admin/manage-channels_'}`,
                )
                .join('\n\n')
            : '_No ticket categories configured yet. Add one with `/config-tickets add-category`._',
        );

      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }
  },
};
