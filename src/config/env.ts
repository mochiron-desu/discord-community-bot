import 'dotenv/config';
import path from 'node:path';
import { z } from 'zod';

const baseSchema = z.object({
  DATABASE_PATH: z.string().default('./data/bot.db'),
  TRANSCRIPTS_DIR: z.string().default('./data/transcripts'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
});

const botSchema = baseSchema.extend({
  DISCORD_TOKEN: z.string().min(1, 'DISCORD_TOKEN is required'),
  DISCORD_CLIENT_ID: z.string().min(1, 'DISCORD_CLIENT_ID is required'),
  DISCORD_DEV_GUILD_ID: z.string().optional().transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined)),
});

export type BaseEnv = z.infer<typeof baseSchema>;
export type BotEnv = z.infer<typeof botSchema>;

export function loadBaseEnv(overrides?: Partial<NodeJS.ProcessEnv>): BaseEnv {
  const parsed = baseSchema.safeParse({ ...process.env, ...overrides });
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return {
    ...parsed.data,
    DATABASE_PATH: path.resolve(parsed.data.DATABASE_PATH),
    TRANSCRIPTS_DIR: path.resolve(parsed.data.TRANSCRIPTS_DIR),
  };
}

export function loadBotEnv(overrides?: Partial<NodeJS.ProcessEnv>): BotEnv {
  const parsed = botSchema.safeParse({ ...process.env, ...overrides });
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid bot environment configuration: ${details}`);
  }
  return {
    ...parsed.data,
    DATABASE_PATH: path.resolve(parsed.data.DATABASE_PATH),
    TRANSCRIPTS_DIR: path.resolve(parsed.data.TRANSCRIPTS_DIR),
  };
}
