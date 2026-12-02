# Database Schema Documentation (SQLite)

The bot uses **SQLite** via `better-sqlite3` configured with:
- `PRAGMA journal_mode = WAL` (concurrent reads and durable writes)
- `PRAGMA foreign_keys = ON` (strict referential integrity)
- `PRAGMA busy_timeout = 5000`
- Versioned migrations tracked in `schema_migrations`
- 100% parameterized queries and multi-statement transactions for ticket creation and closure

---

## Entity Relationship Diagram

```mermaid
erDiagram
    guild_configs ||--o{ ticket_categories : "has"
    guild_configs ||--o{ tickets : "owns"
    guild_configs ||--o{ role_panels : "owns"
    guild_configs ||--o{ activity_logs : "records"
    guild_configs ||--o{ member_events : "tracks"
    guild_configs ||--o{ ticket_daily_stats : "aggregates"

    ticket_categories ||--o{ tickets : "categorizes"
    tickets ||--o{ ticket_participants : "includes"
    role_panels ||--o{ role_panel_options : "contains"

    guild_configs {
        TEXT guild_id PK
        TEXT ticket_category_channel_id
        TEXT ticket_archive_channel_id
        INTEGER max_open_tickets_per_user
        INTEGER ticket_counter
        TEXT log_channel_id
        TEXT log_messages_channel_id
        TEXT log_members_channel_id
        TEXT log_moderation_channel_id
        TEXT log_tickets_channel_id
        TEXT log_server_channel_id
        INTEGER log_enabled
        TEXT created_at
        TEXT updated_at
    }

    ticket_categories {
        INTEGER id PK
        TEXT guild_id FK
        TEXT slug
        TEXT name
        TEXT description
        TEXT emoji
        TEXT staff_role_id
        TEXT parent_channel_id
        TEXT button_style
        TEXT created_at
    }

    tickets {
        INTEGER id PK
        TEXT guild_id FK
        INTEGER ticket_number
        TEXT channel_id
        INTEGER category_id FK
        TEXT category_name
        TEXT creator_id
        TEXT claimed_by_id
        TEXT status
        TEXT subject
        TEXT transcript_path
        TEXT transcript_message_url
        TEXT created_at
        TEXT claimed_at
        TEXT closed_at
        TEXT closed_by_id
        TEXT close_reason
        INTEGER resolution_seconds
    }

    ticket_participants {
        INTEGER ticket_id PK_FK
        TEXT user_id PK
        TEXT guild_id FK
        TEXT added_by_id
        TEXT added_at
    }

    role_panels {
        INTEGER id PK
        TEXT guild_id FK
        TEXT slug
        TEXT title
        TEXT description
        TEXT category
        TEXT mode
        INTEGER max_roles
        TEXT created_at
        TEXT updated_at
    }

    role_panel_options {
        INTEGER id PK
        INTEGER panel_id FK
        TEXT guild_id FK
        TEXT role_id
        TEXT label
        TEXT description
        TEXT emoji
        INTEGER sort_order
    }

    activity_logs {
        INTEGER id PK
        TEXT guild_id FK
        TEXT event_type
        TEXT actor_id
        TEXT target_id
        TEXT channel_id
        TEXT summary
        TEXT metadata_json
        TEXT created_at
    }

    member_events {
        INTEGER id PK
        TEXT guild_id FK
        TEXT user_id
        TEXT event_type
        TEXT created_at
    }

    ticket_daily_stats {
        TEXT guild_id PK_FK
        TEXT stat_date PK
        TEXT category_name PK
        INTEGER opened_count
        INTEGER closed_count
        INTEGER total_resolution_seconds
    }
```

---

## Multi-Guild Isolation

Every table stores `guild_id` and enforces a foreign key to `guild_configs(guild_id) ON DELETE CASCADE`.
- Every repository method requires `guildId` in its `WHERE` clause, preventing cross-server data leakage even if a component ID were tampered with.
- Per-guild sequential ticket numbers (`tickets.ticket_number`) are incremented atomically inside `guild_configs.ticket_counter` per server, so Guild A's tickets never affect Guild B's numbering.
- Unique constraints (`UNIQUE(guild_id, slug)`, `UNIQUE(guild_id, ticket_number)`) allow different servers to reuse the same category or panel slugs independently.

---

## Indexes

- `idx_ticket_categories_guild` on `ticket_categories(guild_id)`
- `idx_tickets_guild_status` on `tickets(guild_id, status)`
- `idx_tickets_guild_creator_status` on `tickets(guild_id, creator_id, status)`
- `idx_tickets_channel` on `tickets(channel_id)`
- `idx_ticket_participants_guild_user` on `ticket_participants(guild_id, user_id)`
- `idx_role_panels_guild` on `role_panels(guild_id)`
- `idx_role_panel_options_panel` on `role_panel_options(panel_id, sort_order)`
- `idx_activity_logs_guild_created` on `activity_logs(guild_id, created_at DESC)`
- `idx_activity_logs_guild_type` on `activity_logs(guild_id, event_type)`
- `idx_member_events_guild_created` on `member_events(guild_id, created_at DESC)`
- `idx_ticket_daily_stats_guild_date` on `ticket_daily_stats(guild_id, stat_date DESC)`
