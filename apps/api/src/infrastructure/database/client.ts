import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema/index.js';

export type AppDatabase = NodePgDatabase<typeof schema>;

export interface DatabaseHandle {
  db: AppDatabase;
  pool: Pool;
  checkHealth: () => Promise<boolean>;
  close: () => Promise<void>;
}

export interface DatabaseOptions {
  ssl?: boolean;
}

export function createDatabase(databaseUrl: string, options?: DatabaseOptions): DatabaseHandle {
  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: options?.ssl ? { rejectUnauthorized: false } : undefined,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  const db = drizzle(pool, { schema });

  return {
    db,
    pool,
    async checkHealth(): Promise<boolean> {
      try {
        await db.execute(sql`SELECT 1`);
        return true;
      } catch {
        return false;
      }
    },
    async close(): Promise<void> {
      await pool.end();
    },
  };
}
