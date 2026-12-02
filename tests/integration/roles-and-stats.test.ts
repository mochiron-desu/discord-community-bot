import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DatabaseManager } from '../../src/database/connection.js';
import { GuildConfigRepository } from '../../src/database/repositories/guildConfigRepository.js';
import { TicketRepository } from '../../src/database/repositories/ticketRepository.js';
import { RolePanelRepository } from '../../src/database/repositories/rolePanelRepository.js';
import { ActivityLogRepository } from '../../src/database/repositories/activityLogRepository.js';
import { RoleService } from '../../src/services/roleService.js';
import { StatisticsService } from '../../src/services/statisticsService.js';
import { createBotContext } from '../../src/index.js';
import { buildQuickSetupView, seedStarterTicketCategories } from '../../src/interactions/configSetup.js';
import { seedDemoGuild } from '../../scripts/setup-demo.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('Role panels, demo setup idempotency & statistics service', () => {
  it('builds button and select-menu role panel messages from SQLite', () => {
    const db = new DatabaseManager(':memory:');
    db.migrate();
    const guildRepo = new GuildConfigRepository(db);
    const roleRepo = new RolePanelRepository(db, guildRepo);
    const roleService = new RoleService(roleRepo);

    const btnPanel = roleService.createOrUpdatePanel({
      guildId: 'g-1',
      slug: 'notifs',
      title: 'Notifications',
      description: 'Pick your pings',
      category: 'notifications',
      mode: 'buttons',
    });
    roleRepo.upsertOption({
      guildId: 'g-1',
      panelId: btnPanel.id,
      roleId: 'r-1',
      label: 'News',
      emoji: '📰',
    });

    const fullBtn = roleService.getPanelBySlug('g-1', 'notifs')!;
    const renderedBtn = roleService.buildPanelMessage(fullBtn);
    expect(renderedBtn.components).toHaveLength(1);
    expect(renderedBtn.embed.data.title).toBe('Notifications');

    const selectPanel = roleService.createOrUpdatePanel({
      guildId: 'g-1',
      slug: 'gaming',
      title: 'Gaming Roles',
      description: 'Pick up to 2 games',
      category: 'gaming',
      mode: 'select',
      maxRoles: 2,
    });
    roleRepo.upsertOption({
      guildId: 'g-1',
      panelId: selectPanel.id,
      roleId: 'r-2',
      label: 'Valorant',
    });
    roleRepo.upsertOption({
      guildId: 'g-1',
      panelId: selectPanel.id,
      roleId: 'r-3',
      label: 'Minecraft',
    });

    const fullSelect = roleService.getPanelBySlug('g-1', 'gaming')!;
    const renderedSelect = roleService.buildPanelMessage(fullSelect);
    expect(renderedSelect.components).toHaveLength(1);
    expect(renderedSelect.embed.data.footer?.text).toContain('Max selectable: 2');

    db.close();
  });

  it('seeds demo guild idempotently and populates statistics accurately', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dcb-demo-'));
    tempDirs.push(dir);
    const dbPath = path.join(dir, 'demo.db');

    const run1 = seedDemoGuild({
      databasePath: dbPath,
      guildId: 'demo-guild',
      withSampleHistory: true,
    });
    expect(run1.categoriesCount).toBe(4);
    expect(run1.rolePanelsCount).toBe(2);
    expect(run1.sampleTicketsSeeded).toBe(4);

    // Re-running demo:setup must not duplicate categories, role panels, or historical tickets
    const run2 = seedDemoGuild({
      databasePath: dbPath,
      guildId: 'demo-guild',
      withSampleHistory: true,
    });
    expect(run2.categoriesCount).toBe(4);
    expect(run2.rolePanelsCount).toBe(2);
    expect(run2.sampleTicketsSeeded).toBe(0);

    const db = new DatabaseManager(dbPath);
    const guildRepo = new GuildConfigRepository(db);
    const ticketRepo = new TicketRepository(db, guildRepo);
    const logRepo = new ActivityLogRepository(db, guildRepo);
    const statsService = new StatisticsService(db, ticketRepo, logRepo, new Date());

    const stats = statsService.getOfflineGuildStats('demo-guild', 120);
    expect(stats.databaseHealthy).toBe(true);
    expect(stats.totalMembers).toBe(120);
    expect(stats.tickets.closedCount).toBe(4);
    expect(stats.memberGrowth.net7d).toBe(7);

    db.close();
  });

  it('builds the /config quick setup view and reflects essentials completion', () => {
    const ctx = createBotContext(':memory:', os.tmpdir());
    try {
      const initial = buildQuickSetupView('guild-setup', 'Test Server', ctx);
      expect(initial.components).toHaveLength(5);
      expect(initial.embed.data.footer?.text).toContain('Complete the items');

      ctx.guildConfigRepo.update('guild-setup', {
        ticketCategoryChannelId: 'cat-1',
        ticketArchiveChannelId: 'arch-1',
        logChannelId: 'log-1',
      });
      const seeded = seedStarterTicketCategories('guild-setup', ctx, 'role-staff');
      expect(seeded).toBe(4);

      const ready = buildQuickSetupView('guild-setup', 'Test Server', ctx, 'Setup complete');
      expect(ready.embed.data.footer?.text).toContain('Essentials ready');
      expect(ready.embed.data.description).toContain('Setup complete');
    } finally {
      ctx.db.close();
    }
  });
});
