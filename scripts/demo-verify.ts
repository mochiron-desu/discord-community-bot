import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { DatabaseManager } from '../src/database/connection.js';
import { GuildConfigRepository } from '../src/database/repositories/guildConfigRepository.js';
import { TicketRepository } from '../src/database/repositories/ticketRepository.js';
import { RolePanelRepository } from '../src/database/repositories/rolePanelRepository.js';
import { ActivityLogRepository } from '../src/database/repositories/activityLogRepository.js';
import { StatisticsService } from '../src/services/statisticsService.js';
import { saveTranscriptFile } from '../src/utils/transcript.js';
import { seedDemoGuild } from './setup-demo.js';

async function main(): Promise<void> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'discord-bot-demo-verify-'));
  const dbPath = path.join(tmpDir, 'demo.db');
  const transcriptsDir = path.join(tmpDir, 'transcripts');

  try {
    console.log('[1/6] Seeding reproducible demo guild & verifying clean migrations...');
    const seed = seedDemoGuild({
      databasePath: dbPath,
      guildId: 'guild-alpha',
      withSampleHistory: true,
    });
    assert.equal(seed.categoriesCount, 4);
    assert.equal(seed.rolePanelsCount, 2);
    assert.equal(seed.sampleTicketsSeeded, 4);

    // Open fresh connection (simulating bot boot after setup)
    let db = new DatabaseManager(dbPath);
    let guildRepo = new GuildConfigRepository(db);
    let ticketRepo = new TicketRepository(db, guildRepo);
    let roleRepo = new RolePanelRepository(db, guildRepo);
    let logRepo = new ActivityLogRepository(db, guildRepo);

    console.log('[2/6] Verifying multi-guild isolation...');
    guildRepo.ensureGuild('guild-beta');
    ticketRepo.upsertCategory({
      guildId: 'guild-beta',
      slug: 'vip-support',
      name: 'VIP Support',
      description: 'Dedicated queue for Guild Beta',
    });
    assert.equal(ticketRepo.listCategories('guild-alpha').length, 4);
    assert.equal(ticketRepo.listCategories('guild-beta').length, 1);
    assert.equal(roleRepo.listPanels('guild-beta').length, 0);

    console.log('[3/6] Running end-to-end ticket workflow & transcript archival...');
    const supportCat = ticketRepo.getCategoryBySlug('guild-alpha', 'general-support');
    assert.ok(supportCat, 'Expected general-support category');

    const ticket = ticketRepo.createTicket({
      guildId: 'guild-alpha',
      channelId: 'chan-ticket-101',
      categoryId: supportCat.id,
      categoryName: supportCat.name,
      creatorId: 'user-alice',
      subject: 'Cannot access member lounge',
    });
    assert.equal(ticket.ticketNumber, 5); // 4 historical + 1 new
    assert.equal(ticketRepo.countActiveTicketsForUser('guild-alpha', 'user-alice'), 1);

    const claimed = ticketRepo.claimTicket('guild-alpha', ticket.id, 'staff-bob');
    assert.equal(claimed?.status, 'claimed');
    assert.equal(claimed?.claimedById, 'staff-bob');

    ticketRepo.addParticipant('guild-alpha', ticket.id, 'user-charlie', 'staff-bob');
    assert.equal(ticketRepo.listParticipants('guild-alpha', ticket.id).length, 2);

    const transcript = await saveTranscriptFile(
      transcriptsDir,
      claimed!,
      'Demo Community Server',
      [
        {
          authorTag: 'alice#0001',
          authorId: 'user-alice',
          createdAt: new Date().toISOString(),
          content: 'Hi! I need help accessing the member lounge.',
          attachments: [],
          embedCount: 0,
        },
        {
          authorTag: 'bob#0002',
          authorId: 'staff-bob',
          createdAt: new Date().toISOString(),
          content: 'Fixed your channel permissions. Let us know if you need anything else!',
          attachments: [],
          embedCount: 0,
        },
      ],
      'bob#0002',
      'Permissions resolved',
    );
    assert.ok(fs.existsSync(transcript.filePath), 'Transcript file should exist on disk');

    const closed = ticketRepo.closeTicket(
      'guild-alpha',
      ticket.id,
      'staff-bob',
      'Permissions resolved',
      transcript.filePath,
      null,
    );
    assert.equal(closed?.status, 'closed');

    const reopened = ticketRepo.reopenTicket('guild-alpha', ticket.id);
    assert.equal(reopened?.status, 'claimed');

    console.log('[4/6] Verifying role panel approval enforcement...');
    const notifPanel = roleRepo.getPanelBySlug('guild-alpha', 'notifications');
    assert.ok(notifPanel);
    assert.equal(
      roleRepo.isApprovedRoleInPanel('guild-alpha', notifPanel.id, '100000000000000001'),
      true,
    );
    assert.equal(
      roleRepo.isApprovedRoleInPanel('guild-alpha', notifPanel.id, '999999999999999999'),
      false,
    );

    console.log('[5/6] Simulating bot restart and verifying SQLite persistence...');
    db.close();
    db = new DatabaseManager(dbPath);
    assert.equal(db.migrate(), 0, 'Re-running migrations on initialized DB should apply 0 migrations');
    guildRepo = new GuildConfigRepository(db);
    ticketRepo = new TicketRepository(db, guildRepo);
    logRepo = new ActivityLogRepository(db, guildRepo);

    const persisted = ticketRepo.getTicketByChannelId('guild-alpha', 'chan-ticket-101');
    assert.ok(persisted);
    assert.equal(persisted.status, 'claimed');
    assert.equal(persisted.claimedById, 'staff-bob');

    console.log('[6/6] Verifying community statistics aggregation...');
    const statsService = new StatisticsService(db, ticketRepo, logRepo, new Date(Date.now() - 120_000));
    const stats = statsService.getOfflineGuildStats('guild-alpha', 250);
    assert.equal(stats.databaseHealthy, true);
    assert.equal(stats.tickets.totalCount, 5);
    assert.equal(stats.tickets.closedCount, 4);
    assert.equal(stats.tickets.claimedCount, 1);
    assert.ok(stats.tickets.avgResolutionSeconds !== null && stats.tickets.avgResolutionSeconds > 0);
    assert.equal(stats.memberGrowth.joins7d, 8);
    assert.equal(stats.memberGrowth.leaves7d, 1);
    assert.equal(stats.memberGrowth.net7d, 7);

    db.close();
    console.log('\n✅ All 6 reproducible demo verification checks passed!\n');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('❌ Demo verification failed:', err);
  process.exit(1);
});
