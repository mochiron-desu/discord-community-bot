import { describe, expect, it } from 'vitest';
import { PermissionFlagsBits, type Guild, type GuildMember, type Role } from 'discord.js';
import { formatDuration, normalizeSlug, sanitizeChannelName } from '../../src/utils/embeds.js';
import { validateAssignableRole } from '../../src/utils/permissions.js';
import { renderTranscriptMarkdown } from '../../src/utils/transcript.js';
import type { TicketRecord } from '../../src/types/database.js';

function createMockGuild(botHighestPos: number, hasManageRoles = true): Guild {
  return {
    id: 'guild-1',
    ownerId: 'owner-1',
    members: {
      me: {
        permissions: {
          has: (flag: bigint) => hasManageRoles && flag === PermissionFlagsBits.ManageRoles,
        },
        roles: {
          highest: { position: botHighestPos },
        },
      },
    },
  } as unknown as Guild;
}

function createMockRole(id: string, name: string, position: number, managed = false): Role {
  return { id, name, position, managed } as unknown as Role;
}

describe('Utility functions', () => {
  it('normalizes slugs cleanly', () => {
    expect(normalizeSlug('  General Support! ')).toBe('general-support');
    expect(normalizeSlug('VIP___Access 2026')).toBe('vip-access-2026');
  });

  it('sanitizes Discord channel names', () => {
    expect(sanitizeChannelName('Ticket #0001 / Alice!')).toBe('ticket-0001-alice');
    expect(sanitizeChannelName('   ')).toBe('ticket');
  });

  it('formats durations into human-readable strings', () => {
    expect(formatDuration(null)).toBe('N/A');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(125)).toBe('2m 5s');
    expect(formatDuration(3665)).toBe('1h 1m');
    expect(formatDuration(90000)).toBe('1d 1h');
  });

  it('renders ticket transcripts in Markdown', () => {
    const ticket: TicketRecord = {
      id: 7,
      guildId: 'guild-1',
      ticketNumber: 12,
      channelId: 'chan-1',
      categoryId: 1,
      categoryName: 'General Support',
      creatorId: 'user-1',
      claimedById: 'staff-1',
      status: 'claimed',
      subject: null,
      transcriptPath: null,
      transcriptMessageUrl: null,
      createdAt: '2026-01-01T10:00:00.000Z',
      claimedAt: '2026-01-01T10:05:00.000Z',
      closedAt: null,
      closedById: null,
      closeReason: null,
      resolutionSeconds: null,
    };

    const md = renderTranscriptMarkdown(
      ticket,
      'Test Community',
      [
        {
          authorTag: 'alice#0001',
          authorId: 'user-1',
          createdAt: '2026-01-01T10:01:00.000Z',
          content: 'Hello support!',
          attachments: [],
          embedCount: 0,
        },
      ],
      'staff#0002',
      'Resolved',
    );

    expect(md).toContain('# Ticket #0012 Transcript');
    expect(md).toContain('Test Community');
    expect(md).toContain('Hello support!');
    expect(md).toContain('Resolved');
  });
});

describe('Role hierarchy & permission validation', () => {
  it('rejects @everyone role', () => {
    const guild = createMockGuild(10);
    const everyoneRole = createMockRole('guild-1', '@everyone', 0);
    const result = validateAssignableRole(guild, everyoneRole);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('@everyone');
  });

  it('rejects managed/integration roles', () => {
    const guild = createMockGuild(10);
    const managedRole = createMockRole('role-bot', 'Booster', 5, true);
    const result = validateAssignableRole(guild, managedRole);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('managed');
  });

  it('rejects roles at or above bot highest role', () => {
    const guild = createMockGuild(10);
    const highRole = createMockRole('role-admin', 'Admin', 10);
    const result = validateAssignableRole(guild, highRole);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('highest role');
  });

  it('rejects when bot lacks ManageRoles permission', () => {
    const guild = createMockGuild(10, false);
    const role = createMockRole('role-1', 'Announcements', 3);
    const result = validateAssignableRole(guild, role);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('Manage Roles');
  });

  it('rejects when non-admin actor tries to configure role >= actor highest role', () => {
    const guild = createMockGuild(20);
    const role = createMockRole('role-mod', 'Moderator', 12);
    const actor = {
      id: 'mod-1',
      permissions: { has: () => false },
      roles: { highest: { position: 10 } },
    } as unknown as GuildMember;

    const result = validateAssignableRole(guild, role, actor);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('your highest role');
  });

  it('accepts a valid self-assignable role below bot and actor', () => {
    const guild = createMockGuild(20);
    const role = createMockRole('role-gamer', 'Gaming', 4);
    const actor = {
      id: 'admin-1',
      permissions: { has: () => true },
      roles: { highest: { position: 15 } },
    } as unknown as GuildMember;

    const result = validateAssignableRole(guild, role, actor);
    expect(result.valid).toBe(true);
  });
});
