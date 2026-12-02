import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  type EmbedBuilder,
  type Guild,
  type GuildMember,
  type OverwriteResolvable,
  type TextChannel,
} from 'discord.js';
import type { TicketButtonStyle, TicketCategory, TicketRecord } from '../types/database.js';
import type { GuildConfigRepository } from '../database/repositories/guildConfigRepository.js';
import type { TicketRepository } from '../database/repositories/ticketRepository.js';
import type { LoggingService } from './loggingService.js';
import {
  BrandColors,
  baseEmbed,
  discordTimestamp,
  formatDuration,
  normalizeSlug,
  sanitizeChannelName,
} from '../utils/embeds.js';
import { canManageTickets } from '../utils/permissions.js';
import { fetchChannelTranscriptMessages, saveTranscriptFile } from '../utils/transcript.js';
import { logger } from '../utils/logger.js';

function mapButtonStyle(style: TicketButtonStyle): ButtonStyle {
  switch (style) {
    case 'Secondary':
      return ButtonStyle.Secondary;
    case 'Success':
      return ButtonStyle.Success;
    case 'Danger':
      return ButtonStyle.Danger;
    case 'Primary':
    default:
      return ButtonStyle.Primary;
  }
}

export class TicketService {
  constructor(
    private readonly guildConfigRepo: GuildConfigRepository,
    private readonly ticketRepo: TicketRepository,
    private readonly loggingService: LoggingService,
    private readonly transcriptsDir: string,
  ) {}

  // --- Category Management ---

  public upsertCategory(input: {
    guildId: string;
    slug: string;
    name: string;
    description: string;
    emoji?: string | null;
    staffRoleId?: string | null;
    parentChannelId?: string | null;
    buttonStyle?: TicketButtonStyle;
  }): TicketCategory {
    const slug = normalizeSlug(input.slug);
    if (!slug) {
      throw new Error('Category slug must contain at least one letter or number.');
    }
    return this.ticketRepo.upsertCategory({ ...input, slug });
  }

  public deleteCategory(guildId: string, slug: string): boolean {
    return this.ticketRepo.deleteCategory(guildId, normalizeSlug(slug));
  }

  public listCategories(guildId: string): TicketCategory[] {
    return this.ticketRepo.listCategories(guildId);
  }

  public getTicketByChannel(guildId: string, channelId: string): TicketRecord | null {
    return this.ticketRepo.getTicketByChannelId(guildId, channelId);
  }

  public getTicketById(guildId: string, ticketId: number): TicketRecord | null {
    return this.ticketRepo.getTicketById(guildId, ticketId);
  }

  // --- Panel Rendering ---

  public buildTicketPanelMessage(
    guildId: string,
    title = 'Support & Community Tickets',
    description = 'Need help from the team? Select a category below to open a private ticket channel.',
    mode: 'buttons' | 'select' = 'buttons',
  ): {
    embed: EmbedBuilder;
    components: Array<ActionRowBuilder<ButtonBuilder> | ActionRowBuilder<StringSelectMenuBuilder>>;
  } {
    const categories = this.ticketRepo.listCategories(guildId);
    if (categories.length === 0) {
      throw new Error(
        'No ticket categories are configured for this server yet. Add one with `/config-tickets add-category`.',
      );
    }

    const lines = categories.map((cat) => {
      const icon = cat.emoji ? `${cat.emoji} ` : '🎫 ';
      return `${icon}**${cat.name}** - ${cat.description}`;
    });

    const embed = baseEmbed(BrandColors.Primary)
      .setTitle(title)
      .setDescription(`${description}\n\n${lines.join('\n')}`)
      .setFooter({ text: 'Private channels • Transcripts archived on close' });

    if (mode === 'select') {
      const menu = new StringSelectMenuBuilder()
        .setCustomId('ticket:create_select')
        .setPlaceholder('Choose a ticket category...')
        .addOptions(
          categories.slice(0, 25).map((cat) => {
            const opt = new StringSelectMenuOptionBuilder()
              .setLabel(cat.name.slice(0, 100))
              .setValue(String(cat.id))
              .setDescription(cat.description.slice(0, 100));
            if (cat.emoji) {
              opt.setEmoji(cat.emoji);
            }
            return opt;
          }),
        );

      return {
        embed,
        components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)],
      };
    }

    const rows: ActionRowBuilder<ButtonBuilder>[] = [];
    for (let i = 0; i < Math.min(categories.length, 25); i += 5) {
      const chunk = categories.slice(i, i + 5);
      const row = new ActionRowBuilder<ButtonBuilder>();
      for (const cat of chunk) {
        const btn = new ButtonBuilder()
          .setCustomId(`ticket:create:${cat.id}`)
          .setLabel(cat.name.slice(0, 80))
          .setStyle(mapButtonStyle(cat.buttonStyle));
        if (cat.emoji) {
          btn.setEmoji(cat.emoji);
        }
        row.addComponents(btn);
      }
      rows.push(row);
    }

    return { embed, components: rows };
  }

  public buildTicketOverviewEmbed(ticket: TicketRecord): EmbedBuilder {
    const padded = String(ticket.ticketNumber).padStart(4, '0');
    const statusLabel =
      ticket.status === 'open'
        ? '🟢 Open (Unclaimed)'
        : ticket.status === 'claimed'
          ? '🔵 Claimed'
          : '🔴 Closed';

    const embed = baseEmbed(
      ticket.status === 'closed'
        ? BrandColors.Danger
        : ticket.status === 'claimed'
          ? BrandColors.Info
          : BrandColors.Success,
    )
      .setTitle(`Ticket #${padded} | ${ticket.categoryName}`)
      .setDescription(
        ticket.status === 'closed'
          ? 'This ticket is closed. Staff can reopen it or permanently delete this channel below.'
          : 'A staff member will be with you shortly. Please describe your request clearly so we can assist you quickly.',
      )
      .addFields(
        { name: 'Creator', value: `<@${ticket.creatorId}>`, inline: true },
        {
          name: 'Assigned Staff',
          value: ticket.claimedById ? `<@${ticket.claimedById}>` : '_Unassigned_',
          inline: true,
        },
        { name: 'Status', value: statusLabel, inline: true },
        { name: 'Category', value: ticket.categoryName, inline: true },
        { name: 'Created', value: discordTimestamp(ticket.createdAt, 'R'), inline: true },
      )
      .setFooter({ text: `Ticket ID: ${ticket.id}` });

    if (ticket.subject) {
      embed.addFields({ name: 'Subject', value: ticket.subject, inline: false });
    }

    return embed;
  }

  public buildTicketControls(ticket: TicketRecord): ActionRowBuilder<ButtonBuilder> {
    if (ticket.status === 'closed') {
      return new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(`ticket:reopen:${ticket.id}`)
          .setLabel('Reopen Ticket')
          .setEmoji('🔓')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`ticket:delete:${ticket.id}`)
          .setLabel('Delete Channel')
          .setEmoji('🗑️')
          .setStyle(ButtonStyle.Danger),
      );
    }

    const claimButton =
      ticket.status === 'claimed'
        ? new ButtonBuilder()
            .setCustomId(`ticket:unclaim:${ticket.id}`)
            .setLabel('Unclaim')
            .setEmoji('↩️')
            .setStyle(ButtonStyle.Secondary)
        : new ButtonBuilder()
            .setCustomId(`ticket:claim:${ticket.id}`)
            .setLabel('Claim')
            .setEmoji('🙋')
            .setStyle(ButtonStyle.Primary);

    return new ActionRowBuilder<ButtonBuilder>().addComponents(
      claimButton,
      new ButtonBuilder()
        .setCustomId(`ticket:rename_modal:${ticket.id}`)
        .setLabel('Rename')
        .setEmoji('✏️')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`ticket:close_prompt:${ticket.id}`)
        .setLabel('Close')
        .setEmoji('🔒')
        .setStyle(ButtonStyle.Danger),
    );
  }

  public buildCloseConfirmationRow(ticketId: number): ActionRowBuilder<ButtonBuilder> {
    return new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`ticket:close_confirm:${ticketId}`)
        .setLabel('Confirm Close & Generate Transcript')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId(`ticket:close_cancel:${ticketId}`)
        .setLabel('Cancel')
        .setStyle(ButtonStyle.Secondary),
    );
  }

  // --- Ticket Lifecycle ---

  public async createTicket(
    guild: Guild,
    creator: GuildMember,
    categoryId: number,
    subject?: string | null,
  ): Promise<{ ticket: TicketRecord; channel: TextChannel }> {
    const config = this.guildConfigRepo.ensureGuild(guild.id);
    const category = this.ticketRepo.getCategoryById(guild.id, categoryId);
    if (!category) {
      throw new Error('This ticket category no longer exists.');
    }

    const activeCount = this.ticketRepo.countActiveTicketsForUser(guild.id, creator.id);
    if (activeCount >= config.maxOpenTicketsPerUser) {
      throw new Error(
        `You already have **${activeCount}** open ticket(s). The limit for this server is **${config.maxOpenTicketsPerUser}**.`,
      );
    }

    const me = guild.members.me;
    if (!me || !me.permissions.has(PermissionFlagsBits.ManageChannels)) {
      throw new Error('The bot is missing the **Manage Channels** permission to create tickets.');
    }

    // Reserve ticket record first to obtain an atomic per-guild sequential number
    const ticket = this.ticketRepo.createTicket({
      guildId: guild.id,
      channelId: null,
      categoryId: category.id,
      categoryName: category.name,
      creatorId: creator.id,
      subject: subject ?? null,
    });

    const padded = String(ticket.ticketNumber).padStart(4, '0');
    const channelName = sanitizeChannelName(`ticket-${padded}-${creator.user.username}`);

    const overwrites: OverwriteResolvable[] = [
      {
        id: guild.id,
        deny: [PermissionFlagsBits.ViewChannel],
      },
      {
        id: creator.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.AttachFiles,
          PermissionFlagsBits.EmbedLinks,
        ],
      },
      {
        id: me.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.ManageChannels,
          PermissionFlagsBits.AttachFiles,
          PermissionFlagsBits.EmbedLinks,
        ],
      },
    ];

    if (category.staffRoleId && guild.roles.cache.has(category.staffRoleId)) {
      overwrites.push({
        id: category.staffRoleId,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.AttachFiles,
          PermissionFlagsBits.EmbedLinks,
        ],
      });
    }

    const parentId = category.parentChannelId ?? config.ticketCategoryChannelId;
    const validParent =
      parentId && guild.channels.cache.get(parentId)?.type === ChannelType.GuildCategory
        ? parentId
        : undefined;

    let channel: TextChannel;
    try {
      channel = await guild.channels.create({
        name: channelName,
        type: ChannelType.GuildText,
        parent: validParent,
        topic: `Ticket #${padded} | Category: ${category.name} | Creator: ${creator.user.tag}`,
        permissionOverwrites: overwrites,
        reason: `Ticket #${padded} opened by ${creator.user.tag}`,
      });
    } catch (err) {
      // Roll back DB ticket state if channel creation fails
      this.ticketRepo.closeTicket(
        guild.id,
        ticket.id,
        me.id,
        'Channel creation failed',
        null,
        null,
      );
      throw err;
    }

    const updatedTicket = this.ticketRepo.setChannelId(guild.id, ticket.id, channel.id) ?? ticket;

    const mentions = [
      `<@${creator.id}>`,
      category.staffRoleId ? `<@&${category.staffRoleId}>` : null,
    ]
      .filter(Boolean)
      .join(' ');

    await channel.send({
      content: mentions,
      embeds: [this.buildTicketOverviewEmbed(updatedTicket)],
      components: [this.buildTicketControls(updatedTicket)],
    });

    await this.loggingService.logEvent({
      guild,
      category: 'tickets',
      eventType: 'ticket_create',
      title: `Ticket #${padded} Created`,
      description: `<@${creator.id}> opened a new **${category.name}** ticket in <#${channel.id}>.`,
      summary: `Ticket #${padded} (${category.name}) opened by ${creator.user.tag}`,
      actorId: creator.id,
      targetId: String(updatedTicket.id),
      channelId: channel.id,
      fields: [
        { name: 'Category', value: category.name, inline: true },
        { name: 'Channel', value: `<#${channel.id}>`, inline: true },
      ],
    });

    return { ticket: updatedTicket, channel };
  }

  public async claimTicket(
    guild: Guild,
    actor: GuildMember,
    ticketId: number,
  ): Promise<TicketRecord> {
    const ticket = this.ticketRepo.getTicketById(guild.id, ticketId);
    if (!ticket) {
      throw new Error('Ticket record was not found.');
    }
    if (ticket.status === 'closed') {
      throw new Error('Cannot claim a closed ticket.');
    }

    const category = ticket.categoryId
      ? this.ticketRepo.getCategoryById(guild.id, ticket.categoryId)
      : null;

    if (!canManageTickets(actor, category?.staffRoleId ?? null)) {
      throw new Error('Only designated staff members or administrators can claim tickets.');
    }

    if (ticket.claimedById === actor.id) {
      throw new Error('You have already claimed this ticket.');
    }

    const updated = this.ticketRepo.claimTicket(guild.id, ticket.id, actor.id);
    if (!updated) {
      throw new Error('Failed to claim ticket.');
    }

    const padded = String(updated.ticketNumber).padStart(4, '0');
    await this.loggingService.logEvent({
      guild,
      category: 'tickets',
      eventType: 'ticket_claim',
      title: `Ticket #${padded} Claimed`,
      description: `<@${actor.id}> claimed ticket <#${updated.channelId}>.`,
      summary: `Ticket #${padded} claimed by ${actor.user.tag}`,
      actorId: actor.id,
      targetId: String(updated.id),
      channelId: updated.channelId,
    });

    return updated;
  }

  public async unclaimTicket(
    guild: Guild,
    actor: GuildMember,
    ticketId: number,
  ): Promise<TicketRecord> {
    const ticket = this.ticketRepo.getTicketById(guild.id, ticketId);
    if (!ticket) {
      throw new Error('Ticket record was not found.');
    }
    if (ticket.status !== 'claimed') {
      throw new Error('This ticket is not currently claimed.');
    }

    const category = ticket.categoryId
      ? this.ticketRepo.getCategoryById(guild.id, ticket.categoryId)
      : null;

    if (ticket.claimedById !== actor.id && !canManageTickets(actor, category?.staffRoleId ?? null)) {
      throw new Error('Only the assigned staff member or an administrator can unclaim this ticket.');
    }

    const updated = this.ticketRepo.unclaimTicket(guild.id, ticket.id);
    if (!updated) {
      throw new Error('Failed to unclaim ticket.');
    }

    const padded = String(updated.ticketNumber).padStart(4, '0');
    await this.loggingService.logEvent({
      guild,
      category: 'tickets',
      eventType: 'ticket_unclaim',
      title: `Ticket #${padded} Unclaimed`,
      description: `<@${actor.id}> released their claim on ticket <#${updated.channelId}>.`,
      summary: `Ticket #${padded} unclaimed by ${actor.user.tag}`,
      actorId: actor.id,
      targetId: String(updated.id),
      channelId: updated.channelId,
    });

    return updated;
  }

  public async addParticipant(
    guild: Guild,
    channel: TextChannel,
    actor: GuildMember,
    target: GuildMember,
  ): Promise<TicketRecord> {
    const ticket = this.ticketRepo.getTicketByChannelId(guild.id, channel.id);
    if (!ticket) {
      throw new Error('This channel is not an active ticket channel.');
    }
    if (ticket.status === 'closed') {
      throw new Error('Cannot add members to a closed ticket.');
    }

    const category = ticket.categoryId
      ? this.ticketRepo.getCategoryById(guild.id, ticket.categoryId)
      : null;

    if (ticket.creatorId !== actor.id && !canManageTickets(actor, category?.staffRoleId ?? null)) {
      throw new Error('Only the ticket creator or staff can add members to this ticket.');
    }

    await channel.permissionOverwrites.edit(target.id, {
      ViewChannel: true,
      SendMessages: true,
      ReadMessageHistory: true,
      AttachFiles: true,
    });

    this.ticketRepo.addParticipant(guild.id, ticket.id, target.id, actor.id);
    return ticket;
  }

  public async removeParticipant(
    guild: Guild,
    channel: TextChannel,
    actor: GuildMember,
    target: GuildMember,
  ): Promise<TicketRecord> {
    const ticket = this.ticketRepo.getTicketByChannelId(guild.id, channel.id);
    if (!ticket) {
      throw new Error('This channel is not an active ticket channel.');
    }
    if (target.id === ticket.creatorId) {
      throw new Error('The ticket creator cannot be removed from their own ticket.');
    }

    const category = ticket.categoryId
      ? this.ticketRepo.getCategoryById(guild.id, ticket.categoryId)
      : null;

    if (!canManageTickets(actor, category?.staffRoleId ?? null)) {
      throw new Error('Only staff or administrators can remove members from a ticket.');
    }

    await channel.permissionOverwrites.delete(target.id).catch(() => null);
    this.ticketRepo.removeParticipant(guild.id, ticket.id, target.id);
    return ticket;
  }

  public async renameTicket(
    guild: Guild,
    channel: TextChannel,
    actor: GuildMember,
    newName: string,
  ): Promise<{ ticket: TicketRecord; channelName: string }> {
    const ticket = this.ticketRepo.getTicketByChannelId(guild.id, channel.id);
    if (!ticket) {
      throw new Error('This channel is not an active ticket channel.');
    }

    const category = ticket.categoryId
      ? this.ticketRepo.getCategoryById(guild.id, ticket.categoryId)
      : null;

    if (ticket.creatorId !== actor.id && !canManageTickets(actor, category?.staffRoleId ?? null)) {
      throw new Error('Only the ticket creator or staff can rename this ticket.');
    }

    const sanitized = sanitizeChannelName(newName);
    await channel.setName(sanitized, `Renamed by ${actor.user.tag}`);
    return { ticket, channelName: sanitized };
  }

  public async closeTicket(
    guild: Guild,
    channel: TextChannel,
    actor: GuildMember,
    ticketId: number,
    reason: string | null = null,
  ): Promise<{ ticket: TicketRecord; transcriptPath: string | null; messageCount: number }> {
    const ticket = this.ticketRepo.getTicketById(guild.id, ticketId);
    if (!ticket) {
      throw new Error('Ticket record was not found.');
    }
    if (ticket.status === 'closed') {
      throw new Error('This ticket is already closed.');
    }

    const category = ticket.categoryId
      ? this.ticketRepo.getCategoryById(guild.id, ticket.categoryId)
      : null;

    if (ticket.creatorId !== actor.id && !canManageTickets(actor, category?.staffRoleId ?? null)) {
      throw new Error('Only the ticket creator or staff can close this ticket.');
    }

    // 1. Generate and save transcript
    let transcriptPath: string | null = null;
    let transcriptMessageUrl: string | null = null;
    let messageCount = 0;

    try {
      const messages = await fetchChannelTranscriptMessages(channel);
      const saved = await saveTranscriptFile(
        this.transcriptsDir,
        ticket,
        guild.name,
        messages,
        actor.user.tag,
        reason,
      );
      transcriptPath = saved.filePath;
      messageCount = saved.messageCount;

      // 2. Post transcript to configured archive channel (if any)
      const config = this.guildConfigRepo.ensureGuild(guild.id);
      if (config.ticketArchiveChannelId) {
        const archiveChan =
          guild.channels.cache.get(config.ticketArchiveChannelId) ??
          (await guild.channels.fetch(config.ticketArchiveChannelId).catch(() => null));

        if (archiveChan && archiveChan.type === ChannelType.GuildText) {
          const padded = String(ticket.ticketNumber).padStart(4, '0');
          const attachment = new AttachmentBuilder(Buffer.from(saved.content, 'utf8'), {
            name: saved.fileName,
          });
          const archiveEmbed = baseEmbed(BrandColors.Neutral)
            .setTitle(`📄 Transcript | Ticket #${padded}`)
            .addFields(
              { name: 'Category', value: ticket.categoryName, inline: true },
              { name: 'Creator', value: `<@${ticket.creatorId}>`, inline: true },
              { name: 'Closed By', value: `<@${actor.id}>`, inline: true },
              { name: 'Messages', value: String(messageCount), inline: true },
              { name: 'Reason', value: reason ?? 'No reason provided', inline: false },
            );

          const archiveMsg = await archiveChan
            .send({ embeds: [archiveEmbed], files: [attachment] })
            .catch(() => null);
          transcriptMessageUrl = archiveMsg?.url ?? null;
        }
      }
    } catch (err) {
      logger.warn({ err, guildId: guild.id, ticketId }, 'Transcript generation encountered an error');
    }

    // 3. Persist closed status + resolution time in SQLite
    const closedTicket = this.ticketRepo.closeTicket(
      guild.id,
      ticket.id,
      actor.id,
      reason,
      transcriptPath,
      transcriptMessageUrl,
    );
    if (!closedTicket) {
      throw new Error('Failed to persist closed ticket state.');
    }

    // 4. Lock channel for creator and participants so staff can review, reopen, or delete
    const participants = this.ticketRepo.listParticipants(guild.id, ticket.id);
    for (const participant of participants) {
      await channel.permissionOverwrites
        .edit(participant.userId, { SendMessages: false })
        .catch(() => null);
    }

    const padded = String(closedTicket.ticketNumber).padStart(4, '0');
    await channel
      .setName(sanitizeChannelName(`closed-${padded}`), `Ticket #${padded} closed`)
      .catch(() => null);

    await channel.send({
      embeds: [
        baseEmbed(BrandColors.Danger)
          .setTitle(`🔒 Ticket #${padded} Closed`)
          .setDescription(
            `Closed by <@${actor.id}>${reason ? `\n**Reason:** ${reason}` : ''}\nTranscript saved (${messageCount} messages).${transcriptMessageUrl ? `\n[View Archived Transcript](${transcriptMessageUrl})` : ''}`,
          )
          .addFields({
            name: 'Resolution Time',
            value: formatDuration(closedTicket.resolutionSeconds),
            inline: true,
          }),
      ],
      components: [this.buildTicketControls(closedTicket)],
    });

    await this.loggingService.logEvent({
      guild,
      category: 'tickets',
      eventType: 'ticket_close',
      title: `Ticket #${padded} Closed`,
      description: `<@${actor.id}> closed ticket #${padded} (${closedTicket.categoryName}).`,
      summary: `Ticket #${padded} closed by ${actor.user.tag} in ${formatDuration(closedTicket.resolutionSeconds)}`,
      actorId: actor.id,
      targetId: String(closedTicket.id),
      channelId: channel.id,
      fields: [
        { name: 'Resolution Time', value: formatDuration(closedTicket.resolutionSeconds), inline: true },
        { name: 'Transcript Messages', value: String(messageCount), inline: true },
        ...(reason ? [{ name: 'Reason', value: reason, inline: false }] : []),
      ],
    });

    return { ticket: closedTicket, transcriptPath, messageCount };
  }

  public async reopenTicket(
    guild: Guild,
    channel: TextChannel,
    actor: GuildMember,
    ticketId: number,
  ): Promise<TicketRecord> {
    const ticket = this.ticketRepo.getTicketById(guild.id, ticketId);
    if (!ticket) {
      throw new Error('Ticket record was not found.');
    }
    if (ticket.status !== 'closed') {
      throw new Error('This ticket is already open.');
    }

    const category = ticket.categoryId
      ? this.ticketRepo.getCategoryById(guild.id, ticket.categoryId)
      : null;

    if (!canManageTickets(actor, category?.staffRoleId ?? null)) {
      throw new Error('Only staff or administrators can reopen a closed ticket.');
    }

    const reopened = this.ticketRepo.reopenTicket(guild.id, ticket.id);
    if (!reopened) {
      throw new Error('Failed to reopen ticket.');
    }

    const participants = this.ticketRepo.listParticipants(guild.id, ticket.id);
    for (const participant of participants) {
      await channel.permissionOverwrites
        .edit(participant.userId, { ViewChannel: true, SendMessages: true })
        .catch(() => null);
    }

    const padded = String(reopened.ticketNumber).padStart(4, '0');
    await channel
      .setName(sanitizeChannelName(`ticket-${padded}`), `Ticket #${padded} reopened`)
      .catch(() => null);

    await this.loggingService.logEvent({
      guild,
      category: 'tickets',
      eventType: 'ticket_reopen',
      title: `Ticket #${padded} Reopened`,
      description: `<@${actor.id}> reopened ticket <#${channel.id}>.`,
      summary: `Ticket #${padded} reopened by ${actor.user.tag}`,
      actorId: actor.id,
      targetId: String(reopened.id),
      channelId: channel.id,
    });

    return reopened;
  }

  public async deleteTicketChannel(
    guild: Guild,
    channel: TextChannel,
    actor: GuildMember,
    ticketId: number,
  ): Promise<void> {
    const ticket = this.ticketRepo.getTicketById(guild.id, ticketId);
    if (!ticket) {
      throw new Error('Ticket record was not found.');
    }
    if (ticket.status !== 'closed') {
      throw new Error('Close the ticket before deleting its channel so a transcript is saved.');
    }

    const category = ticket.categoryId
      ? this.ticketRepo.getCategoryById(guild.id, ticket.categoryId)
      : null;

    if (!canManageTickets(actor, category?.staffRoleId ?? null)) {
      throw new Error('Only staff or administrators can delete closed ticket channels.');
    }

    this.ticketRepo.setChannelId(guild.id, ticket.id, null);
    await channel.delete(`Closed ticket #${ticket.ticketNumber} deleted by ${actor.user.tag}`);
  }
}
