import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import type { SlashCommand } from '../../types/bot.js';
import { errorEmbed, safeReplyEphemeral } from '../../utils/embeds.js';
import { buildQuickSetupView } from '../../interactions/configSetup.js';

export const configCommand: SlashCommand = {
  category: 'Configuration',
  data: new SlashCommandBuilder()
    .setName('config')
    .setDescription('Launch the interactive quick setup wizard to configure server essentials')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction, ctx) {
    if (!interaction.guild) {
      await safeReplyEphemeral(interaction, errorEmbed('Server Only', 'Run this command inside a server.'));
      return;
    }

    const view = buildQuickSetupView(interaction.guild.id, interaction.guild.name, ctx);
    await interaction.reply({
      embeds: [view.embed],
      components: view.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
