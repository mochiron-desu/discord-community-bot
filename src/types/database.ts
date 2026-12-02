export type TicketStatus = 'open' | 'claimed' | 'closed';
export type TicketButtonStyle = 'Primary' | 'Secondary' | 'Success' | 'Danger';
export type RolePanelMode = 'buttons' | 'select';

export type LogCategory =
  | 'default'
  | 'messages'
  | 'members'
  | 'moderation'
  | 'tickets'
  | 'server';

export type ActivityEventType =
  | 'message_delete'
  | 'message_edit'
  | 'member_join'
  | 'member_leave'
  | 'role_update'
  | 'channel_create'
  | 'channel_update'
  | 'channel_delete'
  | 'member_ban'
  | 'member_unban'
  | 'ticket_create'
  | 'ticket_claim'
  | 'ticket_unclaim'
  | 'ticket_close'
  | 'ticket_reopen'
  | 'config_update';

export interface GuildConfig {
  guildId: string;
  ticketCategoryChannelId: string | null;
  ticketArchiveChannelId: string | null;
  maxOpenTicketsPerUser: number;
  ticketCounter: number;
  logChannelId: string | null;
  logMessagesChannelId: string | null;
  logMembersChannelId: string | null;
  logModerationChannelId: string | null;
  logTicketsChannelId: string | null;
  logServerChannelId: string | null;
  logEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TicketCategory {
  id: number;
  guildId: string;
  slug: string;
  name: string;
  description: string;
  emoji: string | null;
  staffRoleId: string | null;
  parentChannelId: string | null;
  buttonStyle: TicketButtonStyle;
  createdAt: string;
}

export interface TicketRecord {
  id: number;
  guildId: string;
  ticketNumber: number;
  channelId: string | null;
  categoryId: number | null;
  categoryName: string;
  creatorId: string;
  claimedById: string | null;
  status: TicketStatus;
  subject: string | null;
  transcriptPath: string | null;
  transcriptMessageUrl: string | null;
  createdAt: string;
  claimedAt: string | null;
  closedAt: string | null;
  closedById: string | null;
  closeReason: string | null;
  resolutionSeconds: number | null;
}

export interface TicketParticipant {
  ticketId: number;
  guildId: string;
  userId: string;
  addedById: string;
  addedAt: string;
}

export interface RolePanel {
  id: number;
  guildId: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  mode: RolePanelMode;
  maxRoles: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface RolePanelOption {
  id: number;
  panelId: number;
  guildId: string;
  roleId: string;
  label: string;
  description: string | null;
  emoji: string | null;
  sortOrder: number;
}

export interface RolePanelWithOptions extends RolePanel {
  options: RolePanelOption[];
}

export interface ActivityLogRecord {
  id: number;
  guildId: string;
  eventType: ActivityEventType;
  actorId: string | null;
  targetId: string | null;
  channelId: string | null;
  summary: string;
  metadataJson: string | null;
  createdAt: string;
}

export interface TicketDailyStat {
  guildId: string;
  statDate: string;
  categoryName: string;
  openedCount: number;
  closedCount: number;
  totalResolutionSeconds: number;
}
