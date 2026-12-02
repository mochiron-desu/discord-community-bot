import { loadBaseEnv } from '../src/config/env.js';
import { DatabaseManager } from '../src/database/connection.js';

function main(): void {
  const env = loadBaseEnv();
  const db = new DatabaseManager(env.DATABASE_PATH);
  try {
    const count = db.migrate();
    console.log(
      `[db:migrate] Database ready at ${env.DATABASE_PATH} (${count} new migration(s) applied).`,
    );
  } finally {
    db.close();
  }
}

main();
