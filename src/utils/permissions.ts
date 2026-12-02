import {
  PermissionFlagsBits,
  type Guild,
  type GuildMember,
  type Role,
} from 'discord.js';

export interface RoleValidationResult {
  valid: boolean;
  reason?: string;
}

export function isGuildAdmin(member: GuildMember): boolean {
  return (
    member.permissions.has(PermissionFlagsBits.Administrator) ||
    member.permissions.has(PermissionFlagsBits.ManageGuild)
  );
}

export function canManageTickets(member: GuildMember, staffRoleId: string | null): boolean {
  if (isGuildAdmin(member) || member.permissions.has(PermissionFlagsBits.ManageChannels)) {
    return true;
  }
  if (staffRoleId && member.roles.cache.has(staffRoleId)) {
    return true;
  }
  return false;
}

/**
 * Validates that a role is safe and assignable by the bot in the target guild.
 * Rejects @everyone, managed/integration roles, and roles at or above the bot's highest role.
 */
export function validateAssignableRole(
  guild: Guild,
  role: Role,
  actor?: GuildMember,
): RoleValidationResult {
  if (role.id === guild.id) {
    return { valid: false, reason: 'The @everyone role cannot be self-assigned.' };
  }

  if (role.managed) {
    return {
      valid: false,
      reason: `Role **${role.name}** is managed by an external integration or boost and cannot be assigned manually.`,
    };
  }

  const botMember = guild.members.me;
  if (!botMember) {
    return { valid: false, reason: 'Bot member context is unavailable in this server.' };
  }

  if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
    return { valid: false, reason: 'The bot is missing the **Manage Roles** permission.' };
  }

  if (role.position >= botMember.roles.highest.position) {
    return {
      valid: false,
      reason: `Role **${role.name}** is positioned at or above the bot's highest role. Move the bot's role higher in Server Settings -> Roles.`,
    };
  }

  if (
    actor &&
    actor.id !== guild.ownerId &&
    !actor.permissions.has(PermissionFlagsBits.Administrator) &&
    role.position >= actor.roles.highest.position
  ) {
    return {
      valid: false,
      reason: `You cannot configure role **${role.name}** because it is at or above your highest role.`,
    };
  }

  return { valid: true };
}
