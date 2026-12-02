import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  type EmbedBuilder,
  type Guild,
  type GuildMember,
  type Role,
} from 'discord.js';
import type { RolePanelMode, RolePanelWithOptions } from '../types/database.js';
import type { RolePanelRepository } from '../database/repositories/rolePanelRepository.js';
import { BrandColors, baseEmbed, normalizeSlug } from '../utils/embeds.js';
import { validateAssignableRole } from '../utils/permissions.js';

export interface RoleToggleResult {
  action: 'added' | 'removed';
  roleId: string;
  roleName: string;
}

export interface RoleSyncResult {
  added: string[];
  removed: string[];
  skipped: string[];
}

export class RoleService {
  constructor(private readonly rolePanelRepo: RolePanelRepository) {}

  public createOrUpdatePanel(input: {
    guildId: string;
    slug: string;
    title: string;
    description: string;
    category?: string;
    mode?: RolePanelMode;
    maxRoles?: number | null;
  }) {
    const slug = normalizeSlug(input.slug);
    if (!slug) {
      throw new Error('Panel slug must contain at least one letter or number.');
    }
    return this.rolePanelRepo.upsertPanel({
      ...input,
      slug,
    });
  }

  public deletePanel(guildId: string, slug: string): boolean {
    return this.rolePanelRepo.deletePanel(guildId, normalizeSlug(slug));
  }

  public getPanelBySlug(guildId: string, slug: string): RolePanelWithOptions | null {
    return this.rolePanelRepo.getPanelBySlug(guildId, normalizeSlug(slug));
  }

  public getPanelById(guildId: string, panelId: number): RolePanelWithOptions | null {
    return this.rolePanelRepo.getPanelById(guildId, panelId);
  }

  public listPanels(guildId: string): RolePanelWithOptions[] {
    return this.rolePanelRepo.listPanels(guildId);
  }

  public addRoleToPanel(input: {
    guild: Guild;
    actor: GuildMember;
    panelSlug: string;
    role: Role;
    label: string;
    description?: string | null;
    emoji?: string | null;
  }) {
    const panel = this.getPanelBySlug(input.guild.id, input.panelSlug);
    if (!panel) {
      throw new Error(`Role panel \`${input.panelSlug}\` does not exist. Create it with \`/config-roles create-panel\`.`);
    }

    if (panel.options.length >= 25 && !panel.options.some((o) => o.roleId === input.role.id)) {
      throw new Error('A role panel can contain at most 25 roles due to Discord component limits.');
    }

    const validation = validateAssignableRole(input.guild, input.role, input.actor);
    if (!validation.valid) {
      throw new Error(validation.reason ?? 'This role cannot be assigned by the bot.');
    }

    return this.rolePanelRepo.upsertOption({
      guildId: input.guild.id,
      panelId: panel.id,
      roleId: input.role.id,
      label: input.label,
      description: input.description ?? null,
      emoji: input.emoji ?? null,
    });
  }

  public removeRoleFromPanel(guildId: string, panelSlug: string, roleId: string): boolean {
    const panel = this.getPanelBySlug(guildId, panelSlug);
    if (!panel) {
      throw new Error(`Role panel \`${panelSlug}\` was not found.`);
    }
    return this.rolePanelRepo.removeOption(guildId, panel.id, roleId);
  }

  public buildPanelMessage(panel: RolePanelWithOptions): {
    embed: EmbedBuilder;
    components: Array<ActionRowBuilder<ButtonBuilder> | ActionRowBuilder<StringSelectMenuBuilder>>;
  } {
    if (panel.options.length === 0) {
      throw new Error(
        `Role panel \`${panel.slug}\` has no roles yet. Add roles with \`/role-add\`.`,
      );
    }

    const roleLines = panel.options.map((opt) => {
      const prefix = opt.emoji ? `${opt.emoji} ` : '• ';
      const desc = opt.description ? ` - ${opt.description}` : '';
      return `${prefix}<@&${opt.roleId}>${desc}`;
    });

    const footerParts = [`Category: ${panel.category}`, `Panel: ${panel.slug}`];
    if (panel.maxRoles) {
      footerParts.push(`Max selectable: ${panel.maxRoles}`);
    }

    const embed = baseEmbed(BrandColors.Primary)
      .setTitle(panel.title)
      .setDescription(`${panel.description}\n\n${roleLines.join('\n')}`)
      .setFooter({ text: footerParts.join(' • ') });

    if (panel.mode === 'select') {
      const maxValues = panel.maxRoles
        ? Math.min(panel.maxRoles, panel.options.length)
        : panel.options.length;

      const select = new StringSelectMenuBuilder()
        .setCustomId(`role:select:${panel.id}`)
        .setPlaceholder('Select your roles...')
        .setMinValues(0)
        .setMaxValues(Math.max(1, maxValues))
        .addOptions(
          panel.options.slice(0, 25).map((opt) => {
            const option = new StringSelectMenuOptionBuilder()
              .setLabel(opt.label.slice(0, 100))
              .setValue(opt.roleId);
            if (opt.description) {
              option.setDescription(opt.description.slice(0, 100));
            }
            if (opt.emoji) {
              option.setEmoji(opt.emoji);
            }
            return option;
          }),
        );

      return {
        embed,
        components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select)],
      };
    }

    const rows: ActionRowBuilder<ButtonBuilder>[] = [];
    for (let i = 0; i < Math.min(panel.options.length, 25); i += 5) {
      const chunk = panel.options.slice(i, i + 5);
      const row = new ActionRowBuilder<ButtonBuilder>();
      for (const opt of chunk) {
        const btn = new ButtonBuilder()
          .setCustomId(`role:toggle:${panel.id}:${opt.roleId}`)
          .setLabel(opt.label.slice(0, 80))
          .setStyle(ButtonStyle.Secondary);
        if (opt.emoji) {
          btn.setEmoji(opt.emoji);
        }
        row.addComponents(btn);
      }
      rows.push(row);
    }

    return { embed, components: rows };
  }

  public async toggleRoleForMember(
    guild: Guild,
    member: GuildMember,
    panelId: number,
    roleId: string,
  ): Promise<RoleToggleResult> {
    const panel = this.rolePanelRepo.getPanelById(guild.id, panelId);
    if (!panel) {
      throw new Error('This role panel is no longer configured.');
    }

    if (!this.rolePanelRepo.isApprovedRoleInPanel(guild.id, panelId, roleId)) {
      throw new Error('That role is not authorized on this panel.');
    }

    const role = guild.roles.cache.get(roleId) ?? (await guild.roles.fetch(roleId).catch(() => null));
    if (!role) {
      throw new Error('This role no longer exists in the server. Please notify an administrator.');
    }

    const validation = validateAssignableRole(guild, role);
    if (!validation.valid) {
      throw new Error(validation.reason ?? 'The bot cannot manage this role.');
    }

    if (member.roles.cache.has(role.id)) {
      await member.roles.remove(role, `Self-removed via role panel ${panel.slug}`);
      return { action: 'removed', roleId: role.id, roleName: role.name };
    }

    if (panel.maxRoles !== null) {
      const panelRoleIds = new Set(panel.options.map((o) => o.roleId));
      const currentCount = member.roles.cache.filter((r) => panelRoleIds.has(r.id)).size;
      if (currentCount >= panel.maxRoles) {
        throw new Error(
          `You can hold at most **${panel.maxRoles}** role(s) from this panel. Remove one before adding another.`,
        );
      }
    }

    await member.roles.add(role, `Self-assigned via role panel ${panel.slug}`);
    return { action: 'added', roleId: role.id, roleName: role.name };
  }

  public async syncSelectRolesForMember(
    guild: Guild,
    member: GuildMember,
    panelId: number,
    selectedRoleIds: string[],
  ): Promise<RoleSyncResult> {
    const panel = this.rolePanelRepo.getPanelById(guild.id, panelId);
    if (!panel) {
      throw new Error('This role panel is no longer configured.');
    }

    const approvedIds = new Set(panel.options.map((o) => o.roleId));
    const desiredIds = new Set(selectedRoleIds.filter((id) => approvedIds.has(id)));

    if (panel.maxRoles !== null && desiredIds.size > panel.maxRoles) {
      throw new Error(`You can select at most **${panel.maxRoles}** role(s) from this panel.`);
    }

    const added: string[] = [];
    const removed: string[] = [];
    const skipped: string[] = [];

    for (const option of panel.options) {
      const role =
        guild.roles.cache.get(option.roleId) ??
        (await guild.roles.fetch(option.roleId).catch(() => null));

      if (!role) {
        skipped.push(option.label);
        continue;
      }

      const validation = validateAssignableRole(guild, role);
      if (!validation.valid) {
        skipped.push(role.name);
        continue;
      }

      const hasRole = member.roles.cache.has(role.id);
      const wantsRole = desiredIds.has(role.id);

      if (wantsRole && !hasRole) {
        await member.roles.add(role, `Self-assigned via role panel ${panel.slug}`);
        added.push(role.name);
      } else if (!wantsRole && hasRole) {
        await member.roles.remove(role, `Self-removed via role panel ${panel.slug}`);
        removed.push(role.name);
      }
    }

    return { added, removed, skipped };
  }
}
