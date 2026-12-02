import {
  Colors,
  EmbedBuilder,
  type ChatInputCommandInteraction,
  type MessageComponentInteraction,
  type ModalSubmitInteraction,
  MessageFlags,
} from 'discord.js';

export const BrandColors = {
  Primary: 0x5865f2,
  Success: 0x2ecc71,
  Warning: 0xf39c12,
  Danger: 0xe74c3c,
  Info: 0x3498db,
  Neutral: 0x2b2d31,
  LogMessage: 0x9b59b6,
  LogMember: 0x1abc9c,
  LogModeration: 0xe67e22,
  LogTicket: 0x5865f2,
  LogServer: Colors.Blurple,
} as const;

export function baseEmbed(color: number = BrandColors.Primary): EmbedBuilder {
  return new EmbedBuilder().setColor(color).setTimestamp();
}

export function successEmbed(title: string, description: string): EmbedBuilder {
  return baseEmbed(BrandColors.Success).setTitle(`✅ ${title}`).setDescription(description);
}

export function warningEmbed(title: string, description: string): EmbedBuilder {
  return baseEmbed(BrandColors.Warning).setTitle(`⚠️ ${title}`).setDescription(description);
}

export function errorEmbed(title: string, description: string): EmbedBuilder {
  return baseEmbed(BrandColors.Danger).setTitle(`❌ ${title}`).setDescription(description);
}

export function infoEmbed(title: string, description: string): EmbedBuilder {
  return baseEmbed(BrandColors.Info).setTitle(`ℹ️ ${title}`).setDescription(description);
}

export function discordTimestamp(isoOrDate: string | Date, style: 'R' | 'F' | 'f' | 't' | 'd' = 'f'): string {
  const ms = typeof isoOrDate === 'string' ? Date.parse(isoOrDate) : isoOrDate.getTime();
  const unix = Math.floor((Number.isFinite(ms) ? ms : Date.now()) / 1000);
  return `<t:${unix}:${style}>`;
}

export function formatDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined || !Number.isFinite(totalSeconds)) {
    return 'N/A';
  }
  const secs = Math.max(0, Math.round(totalSeconds));
  const days = Math.floor(secs / 86400);
  const hours = Math.floor((secs % 86400) / 3600);
  const minutes = Math.floor((secs % 3600) / 60);
  const seconds = secs % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (parts.length === 0 || (days === 0 && hours === 0 && seconds > 0)) {
    parts.push(`${seconds}s`);
  }
  return parts.join(' ');
}

export function normalizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

export function sanitizeChannelName(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
  return cleaned.length > 0 ? cleaned : 'ticket';
}

export type RepliableAppInteraction =
  | ChatInputCommandInteraction
  | MessageComponentInteraction
  | ModalSubmitInteraction;

export async function safeReplyEphemeral(
  interaction: RepliableAppInteraction,
  embed: EmbedBuilder,
): Promise<void> {
  if (interaction.replied || interaction.deferred) {
    await interaction.followUp({ embeds: [embed], flags: MessageFlags.Ephemeral });
  } else {
    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  }
}
