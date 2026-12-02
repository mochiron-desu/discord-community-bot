export interface Migration {
  version: number;
  name: string;
  up: string;
}

export const migration001InitialSchema: Migration = {
  version: 1,
  name: '001_initial_schema',
  up: `
    CREATE TABLE IF NOT EXISTS guild_configs (
      guild_id TEXT PRIMARY KEY,
      ticket_category_channel_id TEXT,
      ticket_archive_channel_id TEXT,
      max_open_tickets_per_user INTEGER NOT NULL DEFAULT 3 CHECK(max_open_tickets_per_user >= 1 AND max_open_tickets_per_user <= 20),
      ticket_counter INTEGER NOT NULL DEFAULT 0 CHECK(ticket_counter >= 0),
      log_channel_id TEXT,
      log_messages_channel_id TEXT,
      log_members_channel_id TEXT,
      log_moderation_channel_id TEXT,
      log_tickets_channel_id TEXT,
      log_server_channel_id TEXT,
      log_enabled INTEGER NOT NULL DEFAULT 1 CHECK(log_enabled IN (0, 1)),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ticket_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      slug TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      emoji TEXT,
      staff_role_id TEXT,
      parent_channel_id TEXT,
      button_style TEXT NOT NULL DEFAULT 'Primary' CHECK(button_style IN ('Primary', 'Secondary', 'Success', 'Danger')),
      created_at TEXT NOT NULL,
      UNIQUE(guild_id, slug),
      FOREIGN KEY (guild_id) REFERENCES guild_configs(guild_id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_ticket_categories_guild
      ON ticket_categories(guild_id);

    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      ticket_number INTEGER NOT NULL,
      channel_id TEXT UNIQUE,
      category_id INTEGER,
      category_name TEXT NOT NULL,
      creator_id TEXT NOT NULL,
      claimed_by_id TEXT,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'claimed', 'closed')),
      subject TEXT,
      transcript_path TEXT,
      transcript_message_url TEXT,
      created_at TEXT NOT NULL,
      claimed_at TEXT,
      closed_at TEXT,
      closed_by_id TEXT,
      close_reason TEXT,
      resolution_seconds INTEGER,
      UNIQUE(guild_id, ticket_number),
      FOREIGN KEY (guild_id) REFERENCES guild_configs(guild_id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES ticket_categories(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tickets_guild_status
      ON tickets(guild_id, status);
    CREATE INDEX IF NOT EXISTS idx_tickets_guild_creator_status
      ON tickets(guild_id, creator_id, status);
    CREATE INDEX IF NOT EXISTS idx_tickets_channel
      ON tickets(channel_id);

    CREATE TABLE IF NOT EXISTS ticket_participants (
      ticket_id INTEGER NOT NULL,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      added_by_id TEXT NOT NULL,
      added_at TEXT NOT NULL,
      PRIMARY KEY (ticket_id, user_id),
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
      FOREIGN KEY (guild_id) REFERENCES guild_configs(guild_id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_ticket_participants_guild_user
      ON ticket_participants(guild_id, user_id);

    CREATE TABLE IF NOT EXISTS role_panels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      slug TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      mode TEXT NOT NULL DEFAULT 'buttons' CHECK(mode IN ('buttons', 'select')),
      max_roles INTEGER CHECK(max_roles IS NULL OR max_roles >= 1),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(guild_id, slug),
      FOREIGN KEY (guild_id) REFERENCES guild_configs(guild_id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_role_panels_guild
      ON role_panels(guild_id);

    CREATE TABLE IF NOT EXISTS role_panel_options (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      panel_id INTEGER NOT NULL,
      guild_id TEXT NOT NULL,
      role_id TEXT NOT NULL,
      label TEXT NOT NULL,
      description TEXT,
      emoji TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE(panel_id, role_id),
      FOREIGN KEY (panel_id) REFERENCES role_panels(id) ON DELETE CASCADE,
      FOREIGN KEY (guild_id) REFERENCES guild_configs(guild_id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_role_panel_options_panel
      ON role_panel_options(panel_id, sort_order);

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      actor_id TEXT,
      target_id TEXT,
      channel_id TEXT,
      summary TEXT NOT NULL,
      metadata_json TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (guild_id) REFERENCES guild_configs(guild_id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_activity_logs_guild_created
      ON activity_logs(guild_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_guild_type
      ON activity_logs(guild_id, event_type);

    CREATE TABLE IF NOT EXISTS member_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      event_type TEXT NOT NULL CHECK(event_type IN ('join', 'leave')),
      created_at TEXT NOT NULL,
      FOREIGN KEY (guild_id) REFERENCES guild_configs(guild_id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_member_events_guild_created
      ON member_events(guild_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS ticket_daily_stats (
      guild_id TEXT NOT NULL,
      stat_date TEXT NOT NULL,
      category_name TEXT NOT NULL,
      opened_count INTEGER NOT NULL DEFAULT 0,
      closed_count INTEGER NOT NULL DEFAULT 0,
      total_resolution_seconds INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (guild_id, stat_date, category_name),
      FOREIGN KEY (guild_id) REFERENCES guild_configs(guild_id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_ticket_daily_stats_guild_date
      ON ticket_daily_stats(guild_id, stat_date DESC);
  `,
};
