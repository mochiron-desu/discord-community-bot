import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  PermissionFlagsBits,
  RoleSelectMenuBuilder,
  type ButtonInteraction,
  type ChannelSelectMenuInteraction,
  type EmbedBuilder,
  type Guild,
  type GuildMember,
  type RoleSelectMenuInteraction,
} from 'discord.js';
import type { BotContext } from '../types/bot.js';
import { BrandColors, baseEmbed, errorEmbed, safeReplyEphemeral } from '../utils/embeds.js';
import { isGuildAdmin } from '../utils/permissions.js';

const STARTER_TICKET_CATEGORIES = [
  {
    slug: 'general-support',
    name: 'General Support',
    description: 'Questions about the community, server rules, or onboarding.',
    emoji: '💬',
    buttonStyle: 'Primary' as const,
  },
  {
    slug: 'bug-report',
    name: 'Bug Report',
    description: 'Report broken channels, bot issues, or technical glitches.',
    emoji: '🐛',
    buttonStyle: 'Danger' as const,
  },
  {
    slug: 'billing-inquiry',
    name: 'Membership & Billing',
    description: 'Private inquiries regarding perks, subscriptions, or orders.',
    emoji: '💳',
    buttonStyle: 'Success' as const,
  },
  {
    slug: 'partnership',
    name: 'Partnerships',
    description: 'Collaborations, sponsorships, and community events.',
    emoji: '🤝',
    buttonStyle: 'Secondary' as const,
  },
];

export type ConfigComponentInteraction =
  | ButtonInteraction
  | ChannelSelectMenuInteraction
  | RoleSelectMenuInteraction;

export function buildQuickSetupView(
  guildId: string,
  guildName: string,
  ctx: BotContext,
  statusBanner?: string,
): {
  embed: EmbedBuilder;
  components: Array<
    | ActionRowBuilder<ChannelSelectMenuBuilder>
    | ActionRowBuilder<RoleSelectMenuBuilder>
    | ActionRowBuilder<ButtonBuilder>
  >;
} {
  const cfg = ctx.guildConfigRepo.ensureGuild(guildId);
  const categories = ctx.ticketService.listCategories(guildId);
  const rolePanels = ctx.roleService.listPanels(guildId);

  const check = (ok: boolean) => (ok ? '✅' : '⚠️');
  const chan = (id: string | null) => (id ? `<#${id}>` : '_Not configured_');

  const assignedStaffRoles = [
    ...new Set(categories.map((c) => c.staffRoleId).filter((id): id is string => Boolean(id))),
  ];

  const essentialsReady =
    Boolean(cfg.ticketCategoryChannelId) &&
    Boolean(cfg.ticketArchiveChannelId) &&
    Boolean(cfg.logChannelId) &&
    categories.length > 0;

  const descriptionLines = [
    statusBanner ? `> ${statusBanner}\n` : null,
    'Use the selectors below to configure your server essentials, or click **Auto-Create Channels** + **Add Default Categories** for instant setup.',
  ].filter(Boolean);

  const embed = baseEmbed(essentialsReady ? BrandColors.Success : BrandColors.Primary)
    .setTitle(`⚙️ Quick Setup & Configuration | ${guildName}`)
    .setDescription(descriptionLines.join('\n'))
    .addFields(
      {
        name: 'Essentials Checklist',
        value: [
          `${check(Boolean(cfg.ticketCategoryChannelId))} **Ticket Category:** ${chan(cfg.ticketCategoryChannelId)}`,
          `${check(Boolean(cfg.ticketArchiveChannelId))} **Transcript Archive:** ${chan(cfg.ticketArchiveChannelId)}`,
          `${check(Boolean(cfg.logChannelId))} **Activity Logs:** ${chan(cfg.logChannelId)} (${cfg.logEnabled ? 'Enabled' : 'Disabled'})`,
          `${check(categories.length > 0)} **Ticket Categories:** ${categories.length} configured`,
          `${check(assignedStaffRoles.length > 0)} **Staff Roles:** ${assignedStaffRoles.length > 0 ? assignedStaffRoles.map((r) => `<@&${r}>`).join(', ') : '_Optional (defaults to Admins)_'}`,
        ].join('\n'),
        inline: false,
      },
      {
        name: 'Tickets & Role Panels',
        value: [
          `**Max Open Tickets / User:** ${cfg.maxOpenTicketsPerUser}`,
          `**Total Tickets Issued:** ${cfg.ticketCounter}`,
          `**Role Panels:** ${rolePanels.length > 0 ? rolePanels.map((p) => `\`${p.slug}\` (${p.options.length})`).join(', ') : '_None yet (use `/config-roles create-panel`)_'}`,
        ].join('\n'),
        inline: false,
      },
    )
    .setFooter({
      text: essentialsReady
        ? 'Essentials ready! Deploy panels with /ticket-panel and /role-panel'
        : 'Complete the items marked ⚠️ to finish setup',
    });

  const ticketCategorySelect = new ChannelSelectMenuBuilder()
    .setCustomId('config:set_ticket_category')
    .setPlaceholder('1. Select Ticket Category Channel (where tickets open)')
    .setChannelTypes(ChannelType.GuildCategory)
    .setMinValues(1)
    .setMaxValues(1);

  const archiveChannelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('config:set_archive_channel')
    .setPlaceholder('2. Select Transcript Archive Channel')
    .setChannelTypes(ChannelType.GuildText)
    .setMinValues(1)
    .setMaxValues(1);

  const logChannelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('config:set_log_channel')
    .setPlaceholder('3. Select Default Activity Log Channel')
    .setChannelTypes(ChannelType.GuildText)
    .setMinValues(1)
    .setMaxValues(1);

  const staffRoleSelect = new RoleSelectMenuBuilder()
    .setCustomId('config:set_staff_role')
    .setPlaceholder('4. Select Default Support Staff Role (applies to categories)')
    .setMinValues(1)
    .setMaxValues(1);

  const actionButtons = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId('config:auto_provision')
      .setLabel('Auto-Create Channels')
      .setEmoji('⚡')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('config:seed_categories')
      .setLabel('Add Default Categories')
      .setEmoji('🎫')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('config:refresh')
      .setLabel('Refresh')
      .setEmoji('🔄')
      .setStyle(ButtonStyle.Secondary),
  );

  return {
    embed,
    components: [
      new ActionRowBuilder<ChannelSelectMenuBuilder>().addComponents(ticketCategorySelect),
      new ActionRowBuilder<ChannelSelectMenuBuilder>().addComponents(archiveChannelSelect),
      new ActionRowBuilder<ChannelSelectMenuBuilder>().addComponents(logChannelSelect),
      new ActionRowBuilder<RoleSelectMenuBuilder>().addComponents(staffRoleSelect),
      actionButtons,
    ],
  };
}

async function autoProvisionEssentialChannels(
  guild: Guild,
  actorId: string,
  ctx: BotContext,
): Promise<string> {
  const me = guild.members.me;
  if (!me?.permissions.has(PermissionFlagsBits.ManageChannels)) {
    throw new Error('The bot needs the **Manage Channels** permission to auto-create channels.');
  }

  const cfg = ctx.guildConfigRepo.ensureGuild(guild.id);
  const created: string[] = [];

  let ticketCategoryId = cfg.ticketCategoryChannelId;
  if (!ticketCategoryId || !guild.channels.cache.has(ticketCategoryId)) {
    const category = await guild.channels.create({
      name: 'Support Tickets',
      type: ChannelType.GuildCategory,
      reason: 'Quick setup auto-provisioned ticket category',
    });
    ticketCategoryId = category.id;
    created.push(`<#${category.id}>`);
  }

  let archiveChannelId = cfg.ticketArchiveChannelId;
  if (!archiveChannelId || !guild.channels.cache.has(archiveChannelId)) {
    const archiveChan = await guild.channels.create({
      name: 'ticket-transcripts',
      type: ChannelType.GuildText,
      parent: ticketCategoryId,
      topic: 'Archived support ticket transcripts',
      permissionOverwrites: [
        { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
        {
          id: me.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.AttachFiles,
            PermissionFlagsBits.EmbedLinks,
          ],
        },
        {
          id: actorId,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
        },
      ],
      reason: 'Quick setup auto-provisioned transcript archive channel',
    });
    archiveChannelId = archiveChan.id;
    created.push(`<#${archiveChan.id}>`);
  }

  let logChannelId = cfg.logChannelId;
  if (!logChannelId || !guild.channels.cache.has(logChannelId)) {
    const logChan = await guild.channels.create({
      name: 'bot-logs',
      type: ChannelType.GuildText,
      topic: 'Automated server activity and moderation logs',
      permissionOverwrites: [
        { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
        {
          id: me.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.EmbedLinks,
          ],
        },
        {
          id: actorId,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
        },
      ],
      reason: 'Quick setup auto-provisioned activity log channel',
    });
    logChannelId = logChan.id;
    created.push(`<#${logChan.id}>`);
  }

  ctx.guildConfigRepo.update(guild.id, {
    ticketCategoryChannelId: ticketCategoryId,
    ticketArchiveChannelId: archiveChannelId,
    logChannelId,
    logEnabled: true,
  });

  if (created.length === 0) {
    return 'All essential channels are already configured and exist in this server.';
  }
  return `Auto-created and configured: ${created.join(', ')}.`;
}

export function seedStarterTicketCategories(
  guildId: string,
  ctx: BotContext,
  staffRoleId?: string | null,
): number {
  let count = 0;
  for (const cat of STARTER_TICKET_CATEGORIES) {
    const existing = ctx.ticketService
      .listCategories(guildId)
      .find((c) => c.slug === cat.slug);
    ctx.ticketService.upsertCategory({
      guildId,
      ...cat,
      staffRoleId: staffRoleId !== undefined ? staffRoleId : (existing?.staffRoleId ?? null),
    });
    count += 1;
  }
  return count;
}

export async function handleConfigInteraction(
  interaction: ConfigComponentInteraction,
  ctx: BotContext,
): Promise<void> {
  if (!interaction.guild) {
    await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'Run this inside a server.'));
    return;
  }

  const member = interaction.member as GuildMember;
  if (!isGuildAdmin(member)) {
    await safeReplyEphemeral(
      interaction,
      errorEmbed('Permission Denied', 'Only server administrators (Manage Server) can modify bot configuration.'),
    );
    return;
  }

  const guild = interaction.guild;
  let banner = 'Configuration refreshed.';

  if (interaction.isChannelSelectMenu()) {
    const selectedId = interaction.values[0];
    if (!selectedId) {
      await safeReplyEphemeral(interaction, errorEmbed('No Selection', 'Please select a channel.'));
      return;
    }

    if (interaction.customId === 'config:set_ticket_category') {
      ctx.guildConfigRepo.update(guild.id, { ticketCategoryChannelId: selectedId });
      banner = `Ticket category set to <#${selectedId}>.`;
    } else if (interaction.customId === 'config:set_archive_channel') {
      ctx.guildConfigRepo.update(guild.id, { ticketArchiveChannelId: selectedId });
      banner = `Transcript archive channel set to <#${selectedId}>.`;
    } else if (interaction.customId === 'config:set_log_channel') {
      ctx.guildConfigRepo.update(guild.id, { logChannelId: selectedId, logEnabled: true });
      banner = `Default activity log channel set to <#${selectedId}>.`;
    }

    await ctx.loggingService.logEvent({
      guild,
      category: 'server',
      eventType: 'config_update',
      title: 'Quick Setup Updated',
      description: `<@${member.id}> updated server settings via \`/config\`: ${banner}`,
      summary: `Quick setup updated by ${member.user.tag}`,
      actorId: member.id,
      channelId: selectedId,
    });
  } else if (interaction.isRoleSelectMenu()) {
    const roleId = interaction.values[0];
    if (!roleId || roleId === guild.id) {
      await safeReplyEphemeral(interaction, errorEmbed('Invalid Role', 'Please select a staff role other than @everyone.'));
      return;
    }

    const existing = ctx.ticketService.listCategories(guild.id);
    if (existing.length === 0) {
      seedStarterTicketCategories(guild.id, ctx, roleId);
      banner = `Seeded starter ticket categories and assigned <@&${roleId}> as their staff role.`;
    } else {
      for (const cat of existing) {
        ctx.ticketService.upsertCategory({
          guildId: guild.id,
          slug: cat.slug,
          name: cat.name,
          description: cat.description,
          emoji: cat.emoji,
          staffRoleId: roleId,
          parentChannelId: cat.parentChannelId,
          buttonStyle: cat.buttonStyle,
        });
      }
      banner = `Assigned <@&${roleId}> as staff role across ${existing.length} ticket categor${existing.length === 1 ? 'y' : 'ies'}.`;
    }

    await ctx.loggingService.logEvent({
      guild,
      category: 'server',
      eventType: 'config_update',
      title: 'Staff Role Configured',
      description: `<@${member.id}> assigned <@&${roleId}> via \`/config\` quick setup.`,
      summary: `Assigned staff role ${roleId} via quick setup`,
      actorId: member.id,
      targetId: roleId,
    });
  } else if (interaction.isButton()) {
    if (interaction.customId === 'config:auto_provision') {
      await interaction.deferUpdate();
      banner = await autoProvisionEssentialChannels(guild, member.id, ctx);

      await ctx.loggingService.logEvent({
        guild,
        category: 'server',
        eventType: 'config_update',
        title: 'Quick Setup Auto-Provisioned',
        description: `<@${member.id}> ran Quick Setup auto-provisioning. ${banner}`,
        summary: `Auto-provisioned essential channels via quick setup`,
        actorId: member.id,
      });

      const view = buildQuickSetupView(guild.id, guild.name, ctx, banner);
      await interaction.editReply({ embeds: [view.embed], components: view.components });
      return;
    }

    if (interaction.customId === 'config:seed_categories') {
      const count = seedStarterTicketCategories(guild.id, ctx);
      banner = `Added/updated ${count} default ticket categories. Deploy them anytime with \`/ticket-panel\`.`;

      await ctx.loggingService.logEvent({
        guild,
        category: 'server',
        eventType: 'config_update',
        title: 'Default Ticket Categories Added',
        description: `<@${member.id}> seeded ${count} starter ticket categories via \`/config\`.`,
        summary: `Seeded ${count} default ticket categories`,
        actorId: member.id,
      });
    }
  }

  const view = buildQuickSetupView(guild.id, guild.name, ctx, banner);
  await interaction.update({ embeds: [view.embed], components: view.components });
}
