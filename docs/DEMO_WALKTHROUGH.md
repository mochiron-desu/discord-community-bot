# Reproducible Demonstration Walkthrough

This guide lets any reviewer or client reproduce the full bot demonstration from scratch in under 10 minutes using real bot functionality.

---

## Part 1: Quick Offline Verification (Optional, 5 Seconds)

Before creating a Discord test server, you can verify the SQLite migrations, multi-guild isolation, ticket lifecycle, transcript generation, role approval checks, restart recovery, and statistics aggregation locally:

```bash
npm install
npm test
npm run demo:verify
```

---

## Part 2: Setting Up a Discord Test Server

### 1. Create the Discord Application & Bot
1. Open the [Discord Developer Portal](https://discord.com/developers/applications) and click **New Application**.
2. Go to **Bot** -> **Reset Token** and copy the token into `.env` as `DISCORD_TOKEN`.
3. Under **Bot -> Privileged Gateway Intents**, enable:
   - **Server Members Intent** (needed for join/leave/role logging)
   - **Message Content Intent** (needed for ticket transcripts and live edit/delete previews)
4. Go to **OAuth2 -> General** and copy the **Client ID** into `.env` as `DISCORD_CLIENT_ID`.
5. Go to **OAuth2 -> URL Generator**:
   - Scopes: `bot`, `applications.commands`
   - Bot Permissions (minimum required):
     - `Manage Roles`
     - `Manage Channels`
     - `View Channels`
     - `Send Messages`
     - `Embed Links`
     - `Attach Files`
     - `Read Message History`
     - `View Audit Log` (optional, enables moderator attribution on bans/unbans)
6. Open the generated URL and invite the bot to your test server.

### 2. Create Recommended Test Server Structure
Create a fresh Discord server and add:

**Roles** (make sure the bot's own role is dragged ABOVE the self-assignable roles in Server Settings -> Roles):
- `Support Staff` (assigned to your staff account)
- `Announcements` (self-assignable)
- `Community Events` (self-assignable)
- `Tech & Coding` (self-assignable)
- `Gaming Squad` (self-assignable)

**Channels & Categories**:
- Category: `Support Tickets` (copy its Channel ID)
- Text channel: `#support-desk` (where the ticket panel will be deployed)
- Text channel: `#ticket-transcripts` (archive channel for closed transcripts)
- Text channel: `#self-roles` (where role panels will be deployed)
- Text channel: `#bot-logs` (activity log output)
- Text channel: `#general` (general chat for testing message edit/delete logging)

*(Tip: Enable **Developer Mode** in Discord User Settings -> Advanced to right-click any server, role, or channel and click **Copy ID**.)*

### 3. Seed the Reproducible Demo Configuration
Add your test server IDs to `.env` (see `.env.example`), then run:

```bash
npm run demo:setup -- --guild <YOUR_TEST_GUILD_ID> --with-sample-history
npm run deploy:commands -- --guild <YOUR_TEST_GUILD_ID>
npm run dev
```

*(Note: `demo:setup` is idempotent. You can re-run it after updating role/channel IDs in `.env` without creating duplicate rows.)*

### 4. Deploy the Demonstration Panels in Discord
Run these slash commands in your test server:
1. In `#support-desk`:
   ```text
   /ticket-panel channel:#support-desk style:Buttons
   ```
2. In `#self-roles`:
   ```text
   /role-panel panel:notifications channel:#self-roles
   /role-panel panel:interests channel:#self-roles
   ```
3. Configure channels if you did not set them in `.env`:
   ```text
   /config-tickets settings category_channel:#Support Tickets archive_channel:#ticket-transcripts max_open_per_user:3
   /config-logs set-channel category:default channel:#bot-logs
   ```

---

## Part 3: The 7 Demonstration Scenarios

### Scenario 1: A Member Creates a Support Ticket
1. In `#support-desk`, click **General Support** on the ticket panel embed.
2. **Expected Result**:
   - The bot replies ephemerally with a link to a newly created private channel (e.g. `#ticket-0005-username`).
   - Only the creator, the configured staff role, and the bot can view the channel.
   - The channel opens with a structured overview embed (creator, status, category, timestamp) and control buttons (`Claim`, `Rename`, `Close`).
   - `#bot-logs` receives a **Ticket Created** log embed.

### Scenario 2: A Staff Member Claims, Manages, and Resolves a Ticket
1. Inside the ticket channel, click **Claim** (or run `/ticket-claim`).
   - The overview embed updates to **Claimed** with the staff member listed.
2. Optionally run `/ticket-add user:@AnotherMember` or click **Rename** to test the rename modal.
3. Exchange 2-3 test messages in the ticket channel.
4. Click **Close** (or run `/ticket-close reason:Issue resolved`), then click **Confirm Close & Generate Transcript**.
5. **Expected Result**:
   - A Markdown transcript file is saved under `data/transcripts/<guildId>/` and uploaded to `#ticket-transcripts`.
   - The ticket channel is locked and renamed to `#closed-0005` with **Reopen Ticket** and **Delete Channel** buttons.
   - `#bot-logs` receives a **Ticket Closed** embed showing resolution duration and message count.

### Scenario 3: A Member Selects Self-Assignable Roles
1. In `#self-roles`, click **Announcements** on the Notification Preferences button panel.
   - **Expected Result**: Ephemeral confirmation that the role was added. Clicking again removes it.
2. On the Community Interests dropdown panel, pick **Tech & Coding** and **Gaming Squad**.
   - **Expected Result**: Both roles are synced cleanly. Attempting to configure a role higher than the bot via `/role-add` is blocked with a clear hierarchy error.

### Scenario 4: An Administrator Configures Logging
1. Run `/config-logs set-channel category:messages channel:#bot-logs` and `/config` to inspect the live configuration.
2. **Expected Result**: `/config` displays all ticket, logging, and role panel settings for the current server, and a **Config Update** audit event is logged.

### Scenario 5: A Moderator Reviews Server Activity Logs
1. Post a message in `#general`, edit it, and then delete it.
2. Create and delete a temporary test channel.
3. Check `#bot-logs` for real-time structured embeds, then run `/config-logs recent limit:10`.
4. **Expected Result**: Recent events appear with Discord relative timestamps and non-sensitive summaries (no raw message bodies are stored in SQLite).

### Scenario 6: An Administrator Inspects Community Statistics
1. Run `/stats` and `/botinfo`.
2. **Expected Result**: `/stats` displays total members, 7d/30d member growth, active/closed ticket counts, average resolution time, most active ticket categories, uptime, and SQLite health.

### Scenario 7: Restart Persistence Verification
1. Open a new ticket and claim it.
2. Stop the bot (`Ctrl+C` in the terminal) and start it again (`npm run dev`).
3. Click **Unclaim** or **Close** on the existing ticket panel message, and click a button on `#self-roles`.
4. Run `/config` and `/stats`.
5. **Expected Result**: All buttons, tickets, counters, role panels, and stats work seamlessly across restarts because zero critical state is held in memory.

---

## Part 4: Capturing Portfolio Screenshots & Demo GIF

For your GitHub repository or client portfolio, capture these 5 clean screenshots in Discord Dark Mode:
1. `docs/assets/ticket-panel.png` - The deployed `#support-desk` ticket panel embed.
2. `docs/assets/ticket-channel.png` - An active claimed ticket channel with control buttons.
3. `docs/assets/role-panels.png` - Both button and select-menu role panels in `#self-roles`.
4. `docs/assets/activity-logs.png` - Structured embeds in `#bot-logs` (ticket + message + member events).
5. `docs/assets/community-stats.png` - Output of `/stats`.

For a 30-second demo GIF/video, record Scenarios 1 through 3 in one continuous flow (open ticket -> claim -> close with transcript -> toggle role).
