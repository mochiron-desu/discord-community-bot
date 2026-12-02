import { loadBaseEnv } from '../src/config/env.js';
import { DatabaseManager } from '../src/database/connection.js';
import { GuildConfigRepository } from '../src/database/repositories/guildConfigRepository.js';
import { TicketRepository } from '../src/database/repositories/ticketRepository.js';
import { RolePanelRepository } from '../src/database/repositories/rolePanelRepository.js';
import { ActivityLogRepository } from '../src/database/repositories/activityLogRepository.js';

function getArgValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return undefined;
}

function envOrPlaceholder(key: string, placeholder: string): string {
  const val = process.env[key]?.trim();
  return val && val.length > 0 ? val : placeholder;
}

export interface DemoSetupOptions {
  databasePath: string;
  guildId: string;
  withSampleHistory?: boolean;
}

export function seedDemoGuild(options: DemoSetupOptions): {
  guildId: string;
  categoriesCount: number;
  rolePanelsCount: number;
  sampleTicketsSeeded: number;
} {
  const db = new DatabaseManager(options.databasePath);
  try {
    db.migrate();

    const guildConfigRepo = new GuildConfigRepository(db);
    const ticketRepo = new TicketRepository(db, guildConfigRepo);
    const rolePanelRepo = new RolePanelRepository(db, guildConfigRepo);
    const activityLogRepo = new ActivityLogRepository(db, guildConfigRepo);

    const guildId = options.guildId;
    const supportRoleId = envOrPlaceholder('DEMO_SUPPORT_ROLE_ID', 'REPLACE_WITH_SUPPORT_ROLE_ID');
    const adminRoleId = envOrPlaceholder('DEMO_ADMIN_ROLE_ID', 'REPLACE_WITH_ADMIN_ROLE_ID');

    guildConfigRepo.update(guildId, {
      ticketCategoryChannelId: process.env.DEMO_TICKET_CATEGORY_CHANNEL_ID?.trim() || null,
      ticketArchiveChannelId: process.env.DEMO_TICKET_ARCHIVE_CHANNEL_ID?.trim() || null,
      logChannelId: process.env.DEMO_LOG_CHANNEL_ID?.trim() || null,
      maxOpenTicketsPerUser: 3,
      logEnabled: true,
    });

    // 1. Sample ticket categories
    const categories = [
      {
        slug: 'general-support',
        name: 'General Support',
        description: 'Questions about the community, server rules, or onboarding.',
        emoji: '💬',
        staffRoleId: supportRoleId.startsWith('REPLACE_') ? null : supportRoleId,
        buttonStyle: 'Primary' as const,
      },
      {
        slug: 'bug-report',
        name: 'Bug Report',
        description: 'Report broken channels, bot issues, or technical glitches.',
        emoji: '🐛',
        staffRoleId: supportRoleId.startsWith('REPLACE_') ? null : supportRoleId,
        buttonStyle: 'Danger' as const,
      },
      {
        slug: 'billing-inquiry',
        name: 'Membership & Billing',
        description: 'Private inquiries regarding perks, subscriptions, or orders.',
        emoji: '💳',
        staffRoleId: adminRoleId.startsWith('REPLACE_') ? null : adminRoleId,
        buttonStyle: 'Success' as const,
      },
      {
        slug: 'partnership',
        name: 'Partnerships',
        description: 'Collaborations, sponsorships, and community events.',
        emoji: '🤝',
        staffRoleId: adminRoleId.startsWith('REPLACE_') ? null : adminRoleId,
        buttonStyle: 'Secondary' as const,
      },
    ];

    for (const cat of categories) {
      ticketRepo.upsertCategory({ guildId, ...cat });
    }

    // 2. Sample role panels across multiple categories
    const notificationsPanel = rolePanelRepo.upsertPanel({
      guildId,
      slug: 'notifications',
      title: '🔔 Notification Preferences',
      description: 'Choose which community updates you want to be pinged for.',
      category: 'notifications',
      mode: 'buttons',
      maxRoles: null,
    });

    rolePanelRepo.upsertOption({
      guildId,
      panelId: notificationsPanel.id,
      roleId: envOrPlaceholder('DEMO_ROLE_ANNOUNCEMENTS_ID', '100000000000000001'),
      label: 'Announcements',
      description: 'Major server updates and releases',
      emoji: '📢',
      sortOrder: 0,
    });
    rolePanelRepo.upsertOption({
      guildId,
      panelId: notificationsPanel.id,
      roleId: envOrPlaceholder('DEMO_ROLE_EVENTS_ID', '100000000000000002'),
      label: 'Community Events',
      description: 'Game nights, AMAs, and workshops',
      emoji: '🎉',
      sortOrder: 1,
    });

    const interestsPanel = rolePanelRepo.upsertPanel({
      guildId,
      slug: 'interests',
      title: '✨ Community Interests',
      description: 'Pick topics that match what you are here for.',
      category: 'interests',
      mode: 'select',
      maxRoles: 2,
    });

    rolePanelRepo.upsertOption({
      guildId,
      panelId: interestsPanel.id,
      roleId: envOrPlaceholder('DEMO_ROLE_TECH_ID', '100000000000000003'),
      label: 'Tech & Coding',
      description: 'Software engineering, bots, and dev discussions',
      emoji: '💻',
      sortOrder: 0,
    });
    rolePanelRepo.upsertOption({
      guildId,
      panelId: interestsPanel.id,
      roleId: envOrPlaceholder('DEMO_ROLE_GAMING_ID', '100000000000000004'),
      label: 'Gaming Squad',
      description: 'Multiplayer lobbies and co-op sessions',
      emoji: '🎮',
      sortOrder: 1,
    });

    let sampleTicketsSeeded = 0;

    // 3. Optional historical stats for immediate /stats demo preview
    if (options.withSampleHistory && ticketRepo.listTickets(guildId, undefined, 1).length === 0) {
      const now = Date.now();
      const historicalSamples = [
        { categoryName: 'General Support', creatorId: 'demo-user-1', ageHours: 48, resolutionMins: 18 },
        { categoryName: 'Bug Report', creatorId: 'demo-user-2', ageHours: 36, resolutionMins: 42 },
        { categoryName: 'General Support', creatorId: 'demo-user-3', ageHours: 14, resolutionMins: 12 },
        { categoryName: 'Membership & Billing', creatorId: 'demo-user-4', ageHours: 6, resolutionMins: 25 },
      ];

      for (const sample of historicalSamples) {
        const createdAt = new Date(now - sample.ageHours * 3600_000).toISOString();
        const closedAt = new Date(
          now - sample.ageHours * 3600_000 + sample.resolutionMins * 60_000,
        ).toISOString();
        const created = ticketRepo.createTicket({
          guildId,
          channelId: null,
          categoryId: null,
          categoryName: sample.categoryName,
          creatorId: sample.creatorId,
          createdAt,
        });
        ticketRepo.closeTicket(
          guildId,
          created.id,
          'demo-staff-1',
          'Resolved during demo seed',
          null,
          null,
          closedAt,
        );
        sampleTicketsSeeded += 1;
      }

      for (let i = 1; i <= 8; i++) {
        activityLogRepo.recordMemberEvent(
          guildId,
          `demo-member-${i}`,
          'join',
          new Date(now - i * 18 * 3600_000).toISOString(),
        );
      }
      activityLogRepo.recordMemberEvent(
        guildId,
        'demo-member-left-1',
        'leave',
        new Date(now - 3 * 24 * 3600_000).toISOString(),
      );
    }

    activityLogRepo.recordActivity({
      guildId,
      eventType: 'config_update',
      summary: 'Initialized reproducible demonstration guild configuration',
    });

    return {
      guildId,
      categoriesCount: ticketRepo.listCategories(guildId).length,
      rolePanelsCount: rolePanelRepo.listPanels(guildId).length,
      sampleTicketsSeeded,
    };
  } finally {
    db.close();
  }
}

const isDirectExecution =
  process.argv[1] !== undefined && import.meta.url === new URL(`file://${process.argv[1]}`).href;

if (isDirectExecution) {
  const env = loadBaseEnv();
  const guildId =
    getArgValue('--guild') ??
    process.env.DEMO_GUILD_ID?.trim() ??
    process.env.DISCORD_DEV_GUILD_ID?.trim() ??
    'demo-guild-001';
  const withSampleHistory = process.argv.includes('--with-sample-history');

  const result = seedDemoGuild({
    databasePath: env.DATABASE_PATH,
    guildId,
    withSampleHistory,
  });

  console.log('\n=== Demo Environment Initialized ===');
  console.log(`Database:           ${env.DATABASE_PATH}`);
  console.log(`Guild ID:           ${result.guildId}`);
  console.log(`Ticket Categories:  ${result.categoriesCount}`);
  console.log(`Role Panels:        ${result.rolePanelsCount}`);
  console.log(`Sample History:     ${result.sampleTicketsSeeded} historical tickets seeded`);
  console.log('\nNext steps in your Discord test server:');
  console.log('  1. Run: npm run deploy:commands -- --guild ' + result.guildId);
  console.log('  2. Start the bot: npm run dev');
  console.log('  3. Run /config in Discord to verify settings');
  console.log('  4. Run /ticket-panel to deploy the support ticket panel');
  console.log('  5. Run /role-panel panel:notifications and /role-panel panel:interests');
  console.log('  6. Run /config-logs set-channel category:default channel:#bot-logs\n');
}
