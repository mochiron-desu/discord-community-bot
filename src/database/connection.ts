import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { migrations } from './migrations/index.js';
import { logger } from '../utils/logger.js';

export class DatabaseManager {
  public readonly sqlite: Database.Database;
  public readonly filePath: string;

  constructor(databasePath: string) {
    this.filePath = databasePath;

    if (databasePath !== ':memory:') {
      const dir = path.dirname(databasePath);
      fs.mkdirSync(dir, { recursive: true });
    }

    this.sqlite = new Database(databasePath);
    this.sqlite.pragma('journal_mode = WAL');
    this.sqlite.pragma('foreign_keys = ON');
    this.sqlite.pragma('busy_timeout = 5000');
  }

  public migrate(): number {
    this.sqlite.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = this.sqlite
      .prepare('SELECT version FROM schema_migrations')
      .all() as Array<{ version: number }>;
    const applied = new Set(appliedRows.map((row) => row.version));

    let appliedCount = 0;
    const insertMigration = this.sqlite.prepare(
      'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
    );

    for (const migration of migrations) {
      if (applied.has(migration.version)) {
        continue;
      }

      const runMigration = this.sqlite.transaction(() => {
        this.sqlite.exec(migration.up);
        insertMigration.run(migration.version, migration.name, new Date().toISOString());
      });

      runMigration();
      appliedCount += 1;
      logger.info({ version: migration.version, name: migration.name }, 'Applied SQLite migration');
    }

    return appliedCount;
  }

  public transaction<T>(fn: () => T): T {
    return this.sqlite.transaction(fn)();
  }

  public healthCheck(): boolean {
    try {
      const row = this.sqlite.prepare('SELECT 1 AS ok').get() as { ok: number } | undefined;
      return row?.ok === 1;
    } catch {
      return false;
    }
  }

  public close(): void {
    if (this.sqlite.open) {
      this.sqlite.close();
    }
  }
}
