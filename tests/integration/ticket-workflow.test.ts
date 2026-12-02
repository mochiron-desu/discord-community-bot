import { describe, expect, it } from 'vitest';
import { DatabaseManager } from '../../src/database/connection.js';
import { GuildConfigRepository } from '../../src/database/repositories/guildConfigRepository.js';
import { TicketRepository } from '../../src/database/repositories/ticketRepository.js';

describe('Ticket lifecycle & statistics integration', () => {
  it('supports create -> claim -> unclaim -> participants -> close -> reopen and tracks stats', () => {
    const db = new DatabaseManager(':memory:');
    db.migrate();

    const guildRepo = new GuildConfigRepository(db);
    const ticketRepo = new TicketRepository(db, guildRepo);
    const guildId = 'guild-tickets';

    const cat = ticketRepo.upsertCategory({
      guildId,
      slug: 'bug-report',
      name: 'Bug Report',
      description: 'Report bugs',
      staffRoleId: 'role-devs',
    });

    const createdAt = '2026-06-01T10:00:00.000Z';
    const closedAt = '2026-06-01T10:30:00.000Z'; // 1800 seconds

    const ticket = ticketRepo.createTicket({
      guildId,
      channelId: 'chan-100',
      categoryId: cat.id,
      categoryName: cat.name,
      creatorId: 'user-1',
      createdAt,
    });

    expect(ticket.status).toBe('open');
    expect(ticket.ticketNumber).toBe(1);
    expect(ticketRepo.countActiveTicketsForUser(guildId, 'user-1')).toBe(1);

    // Creator is auto-added as participant
    expect(ticketRepo.listParticipants(guildId, ticket.id)).toHaveLength(1);

    // Add & remove another participant
    ticketRepo.addParticipant(guildId, ticket.id, 'user-2', 'staff-1');
    expect(ticketRepo.listParticipants(guildId, ticket.id)).toHaveLength(2);
    expect(ticketRepo.removeParticipant(guildId, ticket.id, 'user-2')).toBe(true);
    expect(ticketRepo.listParticipants(guildId, ticket.id)).toHaveLength(1);

    // Claim & unclaim & reclaim
    const claimed = ticketRepo.claimTicket(guildId, ticket.id, 'staff-1');
    expect(claimed?.status).toBe('claimed');
    expect(claimed?.claimedById).toBe('staff-1');

    const unclaimed = ticketRepo.unclaimTicket(guildId, ticket.id);
    expect(unclaimed?.status).toBe('open');
    expect(unclaimed?.claimedById).toBeNull();

    ticketRepo.claimTicket(guildId, ticket.id, 'staff-2');

    // Close ticket
    const closed = ticketRepo.closeTicket(
      guildId,
      ticket.id,
      'staff-2',
      'Fixed in v1.2',
      '/tmp/transcript.md',
      'https://discord.com/channels/1/2/3',
      closedAt,
    );
    expect(closed?.status).toBe('closed');
    expect(closed?.resolutionSeconds).toBe(1800);
    expect(closed?.transcriptPath).toBe('/tmp/transcript.md');
    expect(ticketRepo.countActiveTicketsForUser(guildId, 'user-1')).toBe(0);

    // Stats reflect closed ticket & avg resolution time
    const stats = ticketRepo.getStatsSummary(guildId);
    expect(stats.closedCount).toBe(1);
    expect(stats.openCount).toBe(0);
    expect(stats.avgResolutionSeconds).toBe(1800);
    expect(stats.topCategories[0]).toEqual({ categoryName: 'Bug Report', count: 1 });

    // Reopen restores claimed status since claimedById is set
    const reopened = ticketRepo.reopenTicket(guildId, ticket.id);
    expect(reopened?.status).toBe('claimed');
    expect(reopened?.closedAt).toBeNull();

    db.close();
  });
});
