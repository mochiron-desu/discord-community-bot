import fs from 'node:fs/promises';
import path from 'node:path';
import type { Collection, Message, TextChannel } from 'discord.js';
import type { TicketRecord } from '../types/database.js';

export interface TranscriptMessage {
  authorTag: string;
  authorId: string;
  createdAt: string;
  content: string;
  attachments: string[];
  embedCount: number;
}

export interface GeneratedTranscript {
  filePath: string;
  fileName: string;
  content: string;
  messageCount: number;
}

export async function fetchChannelTranscriptMessages(
  channel: TextChannel,
  maxMessages = 500,
): Promise<TranscriptMessage[]> {
  const collected: Message[] = [];
  let beforeId: string | undefined;

  while (collected.length < maxMessages) {
    const batchSize = Math.min(100, maxMessages - collected.length);
    const batch: Collection<string, Message> = await channel.messages.fetch({
      limit: batchSize,
      ...(beforeId ? { before: beforeId } : {}),
    });

    if (batch.size === 0) {
      break;
    }

    const items = [...batch.values()];
    collected.push(...items);
    beforeId = items[items.length - 1]?.id;

    if (batch.size < batchSize) {
      break;
    }
  }

  // Oldest first
  collected.reverse();

  return collected.map((msg) => ({
    authorTag: msg.author.tag,
    authorId: msg.author.id,
    createdAt: msg.createdAt.toISOString(),
    content: msg.content,
    attachments: [...msg.attachments.values()].map((a) => `${a.name} (${a.url})`),
    embedCount: msg.embeds.length,
  }));
}

export function renderTranscriptMarkdown(
  ticket: TicketRecord,
  guildName: string,
  messages: TranscriptMessage[],
  closedByTag: string,
  closeReason: string | null,
): string {
  const lines: string[] = [
    `# Ticket #${String(ticket.ticketNumber).padStart(4, '0')} Transcript`,
    '',
    `- **Server:** ${guildName} (${ticket.guildId})`,
    `- **Category:** ${ticket.categoryName}`,
    `- **Creator ID:** ${ticket.creatorId}`,
    `- **Claimed By ID:** ${ticket.claimedById ?? 'Unclaimed'}`,
    `- **Created At:** ${ticket.createdAt}`,
    `- **Closed At:** ${new Date().toISOString()}`,
    `- **Closed By:** ${closedByTag}`,
    `- **Close Reason:** ${closeReason ?? 'No reason provided'}`,
    `- **Messages Captured:** ${messages.length}`,
    '',
    '---',
    '',
  ];

  if (messages.length === 0) {
    lines.push('_No messages were recorded in this ticket._');
  } else {
    for (const msg of messages) {
      lines.push(`### [${msg.createdAt}] ${msg.authorTag} (${msg.authorId})`);
      if (msg.content.trim().length > 0) {
        lines.push(msg.content);
      } else if (msg.embedCount > 0) {
        lines.push(`_[${msg.embedCount} embed(s)]_`);
      } else {
        lines.push('_[No text content]_');
      }
      if (msg.attachments.length > 0) {
        lines.push(`Attachments: ${msg.attachments.join(', ')}`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

export async function saveTranscriptFile(
  transcriptsDir: string,
  ticket: TicketRecord,
  guildName: string,
  messages: TranscriptMessage[],
  closedByTag: string,
  closeReason: string | null,
): Promise<GeneratedTranscript> {
  const guildDir = path.join(transcriptsDir, ticket.guildId);
  await fs.mkdir(guildDir, { recursive: true });

  const padded = String(ticket.ticketNumber).padStart(4, '0');
  const fileName = `ticket-${padded}-${Date.now()}.md`;
  const filePath = path.join(guildDir, fileName);
  const content = renderTranscriptMarkdown(ticket, guildName, messages, closedByTag, closeReason);

  await fs.writeFile(filePath, content, 'utf8');

  return {
    filePath,
    fileName,
    content,
    messageCount: messages.length,
  };
}
