import 'dotenv/config';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { loadEnv } from '../config/env.js';
import { createDatabase } from './client.js';

function resolveMigrationsFolder(): string {
  const fromModule = fileURLToPath(new URL('../../../drizzle', import.meta.url));
  if (existsSync(fromModule)) {
    return fromModule;
  }
  const fromCwd = path.resolve(process.cwd(), 'drizzle');
  if (existsSync(fromCwd)) {
    return fromCwd;
  }
  throw new Error(`Drizzle migrations folder not found at ${fromModule} or ${fromCwd}`);
}

async function main(): Promise<void> {
  const env = loadEnv();
  const handle = createDatabase(env.DATABASE_URL, { ssl: env.DATABASE_SSL });
  const migrationsFolder = resolveMigrationsFolder();

  try {
    await migrate(handle.db, { migrationsFolder });
    console.info('Hueso database migrations applied successfully from:', migrationsFolder);
  } finally {
    await handle.close();
  }
}

main().catch((err) => {
  console.error('Database migration failed:', err);
  process.exit(1);
});
