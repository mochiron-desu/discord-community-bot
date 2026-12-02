import { REST, Routes } from 'discord.js';
import { loadBotEnv } from '../src/config/env.js';
import { allCommands } from '../src/commands/index.js';

function getArgValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return undefined;
}

async function main(): Promise<void> {
  const env = loadBotEnv();
  const isGlobal = process.argv.includes('--global');
  const guildId = isGlobal ? undefined : (getArgValue('--guild') ?? env.DISCORD_DEV_GUILD_ID);

  const rest = new REST({ version: '10' }).setToken(env.DISCORD_TOKEN);
  const body = allCommands.map((cmd) => cmd.data.toJSON());

  if (guildId) {
    console.log(`[deploy:commands] Registering ${body.length} guild slash commands for guild ${guildId}...`);
    await rest.put(Routes.applicationGuildCommands(env.DISCORD_CLIENT_ID, guildId), { body });
    console.log('[deploy:commands] Guild slash commands registered instantly.');
  } else {
    console.log(`[deploy:commands] Registering ${body.length} global slash commands...`);
    await rest.put(Routes.applicationCommands(env.DISCORD_CLIENT_ID), { body });
    console.log('[deploy:commands] Global slash commands registered (may take up to 1 hour to propagate).');
  }
}

main().catch((err) => {
  console.error('[deploy:commands] Failed to deploy commands:', err);
  process.exit(1);
});
