# Discord Community Utility Bot

A production-oriented, multi-guild Discord community management bot built with **Node.js, TypeScript, Discord.js v14, and SQLite**.

Designed as a commission-ready community tool, it replaces fragmented single-purpose bots with one cohesive, restart-resilient application for **support tickets, self-assignable role panels, configurable activity logging, and community statistics**.

---

## Why This Bot Exists

Growing Discord servers usually struggle with three operational bottlenecks:

1. **Unstructured support requests** scattered across public channels with no ownership, no audit trail, and no transcripts.
2. **Manual role assignment** where moderators repeatedly grant notification or interest roles by hand (or risk misconfigured role hierarchies).
3. **Zero visibility into server activity and health** when messages are deleted, roles change, or tickets pile up without resolution metrics.

This bot solves all three with isolated per-server SQLite persistence, stateless interactive Discord components (buttons, select menus, modals), and strict permission validation.

---

## Key Features

### 1. Ticket Management System
- **Deployable Ticket Panels**: Post interactive panels using buttons or a category select menu (`/ticket-panel`).
- **Category-Specific Routing**: Configure distinct ticket categories with dedicated staff roles, emojis, button styles, and optional Discord parent categories (`/config-tickets add-category`).
- **Private Channels & Limits**: Automatically creates private text channels with permission overwrites and enforces per-user simultaneous open ticket limits.
- **Full Staff Workflow**: Claim/unclaim tickets, add or remove participants, rename ticket channels (via command or modal), close with confirmation, reopen closed tickets, or delete archived channels.
- **Automatic Transcripts**: Captures channel history into Markdown transcripts stored on disk and uploaded to the server's archive channel on close.
- **Restart Resilience**: Ticket state, counters, participants, and resolution stats live in SQLite, never in memory.

### 2. Self-Assignable Role System
- **Reusable Multi-Channel Panels**: Create role panels grouped by category (`interests`, `notifications`, `gaming`, etc.) and deploy the same panel to multiple channels (`/role-panel`).
- **Buttons or Select Menus**: Choose toggle buttons or multi-select dropdowns with optional per-panel role limits (`max_roles`).
- **Strict Permission & Hierarchy Validation**: Blocks `@everyone`, managed integration roles, and any role at or above the bot's or configuring moderator's highest role. Only explicitly approved roles stored in SQLite can be assigned.

### 3. Community Activity Logging
- **Configurable Routing**: Route all logs to a default channel or split by category (`messages`, `members`, `moderation`, `tickets`, `server`) via `/config-logs`.
- **Tracked Events**: Message edits/deletions, member joins/leaves, member role changes, channel create/update/delete, bans/unbans (with Audit Log moderator attribution when permitted), ticket lifecycle events, and bot config changes.
- **Privacy-Aware**: Persists structured, non-sensitive audit summaries in SQLite without storing raw user message content on disk.

### 4. Community Statistics & Health
- **`/stats`**: Live member count, 7-day and 30-day member growth, open/claimed/closed ticket counts, average ticket resolution time, top active ticket categories, uptime, and SQLite health.
- **`/botinfo` & `/ping`**: Runtime diagnostics, memory usage, gateway/API latency, and database connectivity.

---

## Architecture Overview

```mermaid
flowchart TD
    Discord["Discord Gateway & Interactions"] --> Router["Interaction Router & Event Listeners"]
    Router --> Commands["Slash Commands (General / Tickets / Roles / Admin)"]
    Router --> Components["Stateless Buttons, Select Menus & Modals"]
    Router --> LogEvents["Guild Activity Event Listeners"]

    Commands --> Services["Domain Services"]
    Components --> Services
    LogEvents --> LoggingSvc["LoggingService"]

    subgraph Services
        TicketSvc["TicketService"]
        RoleSvc["RoleService"]
        StatsSvc["StatisticsService"]
        LoggingSvc
    end

    TicketSvc --> Repos["Typed SQLite Repositories"]
    RoleSvc --> Repos
    StatsSvc --> Repos
    LoggingSvc --> Repos

    Repos --> SQLite[("SQLite (WAL Mode, FKs, Migrations)")]
    TicketSvc --> Transcripts["Markdown Transcripts (data/transcripts/)"]
```

### Project Structure

```text
src/
├── commands/
│   ├── general/          # /help, /stats, /ping, /botinfo
│   ├── tickets/          # /ticket-panel, /ticket-claim, /ticket-add, /ticket-remove, /ticket-rename, /ticket-close, /ticket-reopen
│   ├── roles/            # /role-panel, /role-add, /role-remove
│   └── admin/            # /config, /config-logs, /config-roles, /config-tickets
├── events/               # Discord Gateway & activity logging listeners
├── interactions/         # Stateless buttons, select menus, modals & central error router
├── services/             # TicketService, RoleService, LoggingService, StatisticsService
├── database/
│   ├── connection.ts     # SQLite connection manager (WAL, foreign keys, transactions)
│   ├── migrations/       # Versioned schema migrations
│   └── repositories/     # Parameterized, multi-guild-scoped data access
├── utils/                # Embeds, permission validation, transcript generator, Pino logger
├── config/               # Zod-validated environment configuration
├── types/                # Shared domain and Discord bot interfaces
└── index.ts              # Application entrypoint & graceful shutdown

scripts/
├── migrate.ts            # Standalone SQLite migration runner
├── deploy-commands.ts    # Guild or global slash command registration
├── setup-demo.ts         # Reproducible, idempotent demo environment seeder
└── demo-verify.ts        # Offline end-to-end verification script

docs/
├── DEMO_WALKTHROUGH.md   # Step-by-step Discord test server setup & 7 demo scenarios
└── DATABASE_SCHEMA.md    # SQLite ERD, table definitions, and multi-guild design
```

---

## Quick Start

### Prerequisites
- **Node.js 22+** and **npm**
- A Discord Bot Application from the [Discord Developer Portal](https://discord.com/developers/applications)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env
```
Fill in `DISCORD_TOKEN` and `DISCORD_CLIENT_ID` (and optionally `DISCORD_DEV_GUILD_ID` for instant command registration in your test server).

### 3. Run Database Migrations
```bash
npm run db:migrate
```

### 4. Register Slash Commands
For instant registration in a test guild:
```bash
npm run deploy:commands -- --guild <YOUR_TEST_GUILD_ID>
```
Or globally across all servers:
```bash
npm run deploy:commands -- --global
```

### 5. Start the Bot
Development mode (auto-reload):
```bash
npm run dev
```
Production build:
```bash
npm run build
npm start
```

---

## Reproducible Portfolio Demonstration

Anyone reviewing this repository can verify and reproduce the demo in two ways:

### Option A: Instant Offline Verification (No Discord Token Needed)
Runs clean migrations, seeds a demo guild, tests multi-guild isolation, runs a full ticket + transcript + reopen lifecycle, simulates a bot restart, and verifies stats aggregation in an isolated temporary SQLite database:
```bash
npm run demo:verify
```

### Option B: Live Discord Test Server Demo
1. Seed the demo configuration (ticket categories + role panels + optional sample stats):
   ```bash
   npm run demo:setup -- --guild <YOUR_TEST_GUILD_ID> --with-sample-history
   ```
2. Follow the complete walkthrough in [docs/DEMO_WALKTHROUGH.md](docs/DEMO_WALKTHROUGH.md), which covers:
   - Creating a Discord test server with roles and channels
   - All 7 live demonstration scenarios (tickets, claiming, roles, logging, stats, and restart persistence)
   - Capturing screenshots and a short demo GIF for portfolio presentation

---

## Testing

Run the full unit and integration test suite (Vitest):
```bash
npm test
```

Type-check without emitting build artifacts:
```bash
npm run typecheck
```

---

## Documentation

- [Database Schema & Multi-Guild Design](docs/DATABASE_SCHEMA.md)
- [Reproducible Demo Setup & Walkthrough](docs/DEMO_WALKTHROUGH.md)
- [Environment Configuration Template](.env.example)

---

## Future Improvements

- Optional HTML transcript viewer alongside Markdown transcripts
- Scheduled inactive ticket auto-close reminders
- Ticket feedback rating prompt (1-5 stars) after closure
- Web dashboard backed by the same SQLite repositories and OAuth2 guild auth
- Exportable CSV reports for monthly ticket resolution SLAs
