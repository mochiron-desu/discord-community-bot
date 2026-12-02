import type { Interaction } from 'discord.js';
import type { BotContext } from '../types/bot.js';
import { commandMap } from '../commands/index.js';
import { handleTicketButton } from './buttons/ticketButtons.js';
import { handleRoleButton } from './buttons/roleButtons.js';
import { handleSelectMenu } from './selectMenus/panelSelectMenus.js';
import { handleTicketModal } from './modals/ticketModals.js';
import { handleConfigInteraction } from './configSetup.js';
import { errorEmbed, safeReplyEphemeral, type RepliableAppInteraction } from '../utils/embeds.js';
import { logger } from '../utils/logger.js';

/**
 * Returns a safe, user-facing message without leaking stack traces or internal DB details.
 */
function toSafeUserError(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message;
    // Block leaking SQLite / filesystem / low-level Node errors to end users
    if (
      msg.includes('SQLITE_') ||
      msg.includes('ENOENT') ||
      msg.includes('EACCES') ||
      msg.includes('stack')
    ) {
      return 'An internal error occurred while processing your request. Please try again or contact an administrator.';
    }
    return msg;
  }
  return 'Something went wrong while handling this interaction.';
}

export async function routeInteraction(interaction: Interaction, ctx: BotContext): Promise<void> {
  try {
    if (interaction.isChatInputCommand()) {
      const command = commandMap.get(interaction.commandName);
      if (!command) {
        await safeReplyEphemeral(
          interaction,
          errorEmbed('Unknown Command', 'This command is not currently available.'),
        );
        return;
      }
      await command.execute(interaction, ctx);
      return;
    }

    if (interaction.isButton()) {
      if (interaction.customId.startsWith('ticket:')) {
        await handleTicketButton(interaction, ctx);
      } else if (interaction.customId.startsWith('role:')) {
        await handleRoleButton(interaction, ctx);
      } else if (interaction.customId.startsWith('config:')) {
        await handleConfigInteraction(interaction, ctx);
      }
      return;
    }

    if (interaction.isStringSelectMenu()) {
      await handleSelectMenu(interaction, ctx);
      return;
    }

    if (interaction.isChannelSelectMenu() || interaction.isRoleSelectMenu()) {
      if (interaction.customId.startsWith('config:')) {
        await handleConfigInteraction(interaction, ctx);
      }
      return;
    }

    if (interaction.isModalSubmit()) {
      if (interaction.customId.startsWith('ticket:')) {
        await handleTicketModal(interaction, ctx);
      }
    }
  } catch (err) {
    logger.error(
      {
        err,
        interactionId: interaction.id,
        guildId: interaction.guildId,
        userId: interaction.user.id,
        type: interaction.type,
      },
      'Interaction handler error',
    );

    if (
      interaction.isChatInputCommand() ||
      interaction.isButton() ||
      interaction.isStringSelectMenu() ||
      interaction.isChannelSelectMenu() ||
      interaction.isRoleSelectMenu() ||
      interaction.isModalSubmit()
    ) {
      try {
        await safeReplyEphemeral(
          interaction as RepliableAppInteraction,
          errorEmbed('Action Could Not Be Completed', toSafeUserError(err)),
        );
      } catch (replyErr) {
        logger.warn({ err: replyErr }, 'Failed to send error response to Discord interaction');
      }
    }
  }
}
