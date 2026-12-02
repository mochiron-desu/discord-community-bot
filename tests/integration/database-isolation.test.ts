import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DatabaseManager } from '../../src/database/connection.js';
import { GuildConfigRepository } from '../../src/database/repositories/guildConfigRepository.js';
import { TicketRepository } from '../../src/database/repositories/ticketRepository.js';
import { RolePanelRepository } from '../../src/database/repositories/rolePanelRepository.js';
import { ActivityLogRepository } from '../../src/database/repositories/activityLogRepository.js';

const tempDirs: string[] = [];

function createTempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dcb-test-'));
  tempDirs.push(dir);
  return path.join(dir, 'test.db');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('SQLite migrations, multi-guild isolation & restart persistence', () => {
  it('runs migrations cleanly and is idempotent on re-run', () => {
    const db = new DatabaseManager(':memory:');
    expect(db.migrate()).toBe(1);
    expect(db.migrate()).toBe(0);
    expect(db.healthCheck()).toBe(true);
    db.close();
  });

  it('keeps configurations, tickets, role panels, and logs completely isolated across guilds', () => {
    const db = new DatabaseManager(':memory:');
    db.migrate();

    const guildRepo = new GuildConfigRepository(db);
    const ticketRepo = new TicketRepository(db, guildRepo);
    const roleRepo = new RolePanelRepository(db, guildRepo);
    const logRepo = new ActivityLogRepository(db, guildRepo);

    guildRepo.update('guild-A', { logChannelId: 'log-A', maxOpenTicketsPerUser: 2 });
    guildRepo.update('guild-B', { logChannelId: 'log-B', maxOpenTicketsPerUser: 5 });

    const catA = ticketRepo.upsertCategory({
      guildId: 'guild-A',
      slug: 'support',
      name: 'Support A',
      description: 'Guild A support',
    });
    const catB = ticketRepo.upsertCategory({
      guildId: 'guild-B',
      slug: 'support',
      name: 'Support B',
      description: 'Guild B support',
    });

    const tA1 = ticketRepo.createTicket({
      guildId: 'guild-A',
      channelId: 'ch-A1',
      categoryId: catA.id,
      categoryName: catA.name,
      creatorId: 'user-1',
    });
    const tB1 = ticketRepo.createTicket({
      guildId: 'guild-B',
      channelId: 'ch-B1',
      categoryId: catB.id,
      categoryName: catB.name,
      creatorId: 'user-1',
    });

    // Sequential ticket numbers are independent per guild
    expect(tA1.ticketNumber).toBe(1);
    expect(tB1.ticketNumber).toBe(1);

    // Cross-guild lookup returns null
    expect(ticketRepo.getTicketById('guild-A', tB1.id)).toBeNull();
    expect(ticketRepo.getTicketByChannelId('guild-B', 'ch-A1')).toBeNull();

    // Role panels isolated
    const panelA = roleRepo.upsertPanel({
      guildId: 'guild-A',
      slug: 'roles',
      title: 'Roles A',
      description: 'Guild A roles',
    });
    roleRepo.upsertOption({
      guildId: 'guild-A',
      panelId: panelA.id,
      roleId: 'role-1',
      label: 'Member',
    });
    expect(roleRepo.listPanels('guild-A')).toHaveLength(1);
    expect(roleRepo.listPanels('guild-B')).toHaveLength(0);
    expect(roleRepo.isApprovedRoleInPanel('guild-B', panelA.id, 'role-1')).toBe(false);

    // Logs isolated
    logRepo.recordActivity({ guildId: 'guild-A', eventType: 'config_update', summary: 'A updated' });
    expect(logRepo.listRecent('guild-A')).toHaveLength(1);
    expect(logRepo.listRecent('guild-B')).toHaveLength(0);

    db.close();
  });

  it('persists full operational state across database restarts', () => {
    const dbPath = createTempDbPath();

    // Boot 1
    let db = new DatabaseManager(dbPath);
    db.migrate();
    let guildRepo = new GuildConfigRepository(db);
    let ticketRepo = new TicketRepository(db, guildRepo);

    guildRepo.update('guild-persist', { logChannelId: 'chan-logs', maxOpenTicketsPerUser: 4 });
    const cat = ticketRepo.upsertCategory({
      guildId: 'guild-persist',
      slug: 'help',
      name: 'Help Desk',
      description: 'General help',
    });
    const created = ticketRepo.createTicket({
      guildId: 'guild-persist',
      channelId: 'chan-ticket-99',
      categoryId: cat.id,
      categoryName: cat.name,
      creatorId: 'user-42',
    });
    ticketRepo.claimTicket('guild-persist', created.id, 'staff-9');
    db.close();

    // Boot 2 (Simulated Restart)
    db = new DatabaseManager(dbPath);
    expect(db.migrate()).toBe(0);
    guildRepo = new GuildConfigRepository(db);
    ticketRepo = new TicketRepository(db, guildRepo);

    const cfg = guildRepo.getByGuildId('guild-persist');
    expect(cfg?.logChannelId).toBe('chan-logs');
    expect(cfg?.maxOpenTicketsPerUser).toBe(4);
    expect(cfg?.ticketCounter).toBe(1);

    const persistedTicket = ticketRepo.getTicketByChannelId('guild-persist', 'chan-ticket-99');
    expect(persistedTicket?.status).toBe('claimed');
    expect(persistedTicket?.claimedById).toBe('staff-9');

    db.close();
  });
});
