import type { DatabaseManager } from '../connection.js';
import type {
  RolePanel,
  RolePanelMode,
  RolePanelOption,
  RolePanelWithOptions,
} from '../../types/database.js';
import type { GuildConfigRepository } from './guildConfigRepository.js';

interface RolePanelRow {
  id: number;
  guild_id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  mode: RolePanelMode;
  max_roles: number | null;
  created_at: string;
  updated_at: string;
}

interface RolePanelOptionRow {
  id: number;
  panel_id: number;
  guild_id: string;
  role_id: string;
  label: string;
  description: string | null;
  emoji: string | null;
  sort_order: number;
}

function mapPanel(row: RolePanelRow): RolePanel {
  return {
    id: row.id,
    guildId: row.guild_id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    category: row.category,
    mode: row.mode,
    maxRoles: row.max_roles,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapOption(row: RolePanelOptionRow): RolePanelOption {
  return {
    id: row.id,
    panelId: row.panel_id,
    guildId: row.guild_id,
    roleId: row.role_id,
    label: row.label,
    description: row.description,
    emoji: row.emoji,
    sortOrder: row.sort_order,
  };
}

export interface UpsertRolePanelInput {
  guildId: string;
  slug: string;
  title: string;
  description: string;
  category?: string;
  mode?: RolePanelMode;
  maxRoles?: number | null;
}

export interface UpsertRoleOptionInput {
  guildId: string;
  panelId: number;
  roleId: string;
  label: string;
  description?: string | null;
  emoji?: string | null;
  sortOrder?: number;
}

export class RolePanelRepository {
  constructor(
    private readonly db: DatabaseManager,
    private readonly guildConfigRepo: GuildConfigRepository,
  ) {}

  public upsertPanel(input: UpsertRolePanelInput): RolePanel {
    this.guildConfigRepo.ensureGuild(input.guildId);
    const now = new Date().toISOString();
    const slug = input.slug.toLowerCase().trim();

    this.db.sqlite
      .prepare(
        `INSERT INTO role_panels (guild_id, slug, title, description, category, mode, max_roles, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(guild_id, slug) DO UPDATE SET
           title = excluded.title,
           description = excluded.description,
           category = excluded.category,
           mode = excluded.mode,
           max_roles = excluded.max_roles,
           updated_at = excluded.updated_at`,
      )
      .run(
        input.guildId,
        slug,
        input.title.trim(),
        input.description.trim(),
        (input.category ?? 'general').toLowerCase().trim(),
        input.mode ?? 'buttons',
        input.maxRoles ?? null,
        now,
        now,
      );

    const panel = this.getPanelBySlug(input.guildId, slug);
    if (!panel) {
      throw new Error(`Failed to upsert role panel ${slug}`);
    }
    return panel;
  }

  public getPanelById(guildId: string, panelId: number): RolePanelWithOptions | null {
    const row = this.db.sqlite
      .prepare('SELECT * FROM role_panels WHERE guild_id = ? AND id = ?')
      .get(guildId, panelId) as RolePanelRow | undefined;
    if (!row) {
      return null;
    }
    return {
      ...mapPanel(row),
      options: this.listOptions(guildId, row.id),
    };
  }

  public getPanelBySlug(guildId: string, slug: string): RolePanelWithOptions | null {
    const row = this.db.sqlite
      .prepare('SELECT * FROM role_panels WHERE guild_id = ? AND slug = ?')
      .get(guildId, slug.toLowerCase().trim()) as RolePanelRow | undefined;
    if (!row) {
      return null;
    }
    return {
      ...mapPanel(row),
      options: this.listOptions(guildId, row.id),
    };
  }

  public listPanels(guildId: string): RolePanelWithOptions[] {
    const rows = this.db.sqlite
      .prepare('SELECT * FROM role_panels WHERE guild_id = ? ORDER BY category ASC, slug ASC')
      .all(guildId) as RolePanelRow[];

    return rows.map((row) => ({
      ...mapPanel(row),
      options: this.listOptions(guildId, row.id),
    }));
  }

  public deletePanel(guildId: string, slug: string): boolean {
    const result = this.db.sqlite
      .prepare('DELETE FROM role_panels WHERE guild_id = ? AND slug = ?')
      .run(guildId, slug.toLowerCase().trim());
    return result.changes > 0;
  }

  public upsertOption(input: UpsertRoleOptionInput): RolePanelOption {
    const nextOrder =
      input.sortOrder !== undefined
        ? input.sortOrder
        : this.listOptions(input.guildId, input.panelId).length;

    this.db.sqlite
      .prepare(
        `INSERT INTO role_panel_options (panel_id, guild_id, role_id, label, description, emoji, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(panel_id, role_id) DO UPDATE SET
           label = excluded.label,
           description = excluded.description,
           emoji = excluded.emoji,
           sort_order = excluded.sort_order`,
      )
      .run(
        input.panelId,
        input.guildId,
        input.roleId,
        input.label.trim(),
        input.description?.trim() ?? null,
        input.emoji?.trim() ?? null,
        nextOrder,
      );

    const row = this.db.sqlite
      .prepare(
        'SELECT * FROM role_panel_options WHERE guild_id = ? AND panel_id = ? AND role_id = ?',
      )
      .get(input.guildId, input.panelId, input.roleId) as RolePanelOptionRow;

    return mapOption(row);
  }

  public removeOption(guildId: string, panelId: number, roleId: string): boolean {
    const result = this.db.sqlite
      .prepare(
        'DELETE FROM role_panel_options WHERE guild_id = ? AND panel_id = ? AND role_id = ?',
      )
      .run(guildId, panelId, roleId);
    return result.changes > 0;
  }

  public listOptions(guildId: string, panelId: number): RolePanelOption[] {
    const rows = this.db.sqlite
      .prepare(
        `SELECT * FROM role_panel_options
         WHERE guild_id = ? AND panel_id = ?
         ORDER BY sort_order ASC, id ASC`,
      )
      .all(guildId, panelId) as RolePanelOptionRow[];
    return rows.map(mapOption);
  }

  public isApprovedRoleInPanel(guildId: string, panelId: number, roleId: string): boolean {
    const row = this.db.sqlite
      .prepare(
        'SELECT 1 AS ok FROM role_panel_options WHERE guild_id = ? AND panel_id = ? AND role_id = ?',
      )
      .get(guildId, panelId, roleId) as { ok: number } | undefined;
    return row?.ok === 1;
  }
}
