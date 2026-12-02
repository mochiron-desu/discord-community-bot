import { MessageFlags, type ButtonInteraction, type GuildMember } from 'discord.js';
import type { BotContext } from '../../types/bot.js';
import { errorEmbed, safeReplyEphemeral, successEmbed } from '../../utils/embeds.js';

export async function handleRoleButton(
  interaction: ButtonInteraction,
  ctx: BotContext,
): Promise<void> {
  if (!interaction.guild) {
    await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'This action must be used in a server.'));
    return;
  }

  const parts = interaction.customId.split(':');
  const action = parts[1];
  const panelId = parts[2] ? Number.parseInt(parts[2], 10) : Number.NaN;
  const roleId = parts[3];

  if (action !== 'toggle' || !Number.isInteger(panelId) || !roleId) {
    await safeReplyEphemeral(interaction, errorEmbed('Invalid Action', 'This role button is malformed.'));
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const member = interaction.member as GuildMember;
  const result = await ctx.roleService.toggleRoleForMember(
    interaction.guild,
    member,
    panelId,
    roleId,
  );

  await interaction.editReply({
    embeds: [
      successEmbed(
        result.action === 'added' ? 'Role Added' : 'Role Removed',
        result.action === 'added'
          ? `You now have the <@&${result.roleId}> role.`
          : `Removed the <@&${result.roleId}> role from your profile.`,
      ),
    ],
  });
}
