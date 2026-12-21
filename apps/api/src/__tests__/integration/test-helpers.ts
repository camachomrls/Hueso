import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AuthSessionResponse } from '@hueso/shared';
import { config as loadDotenv } from 'dotenv';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { FastifyInstance } from 'fastify';
import type { EmailSender } from '../../domain/ports/email-sender.port.js';
import { loadEnv } from '../../infrastructure/config/env.js';
import {
  createDatabase,
  type AppDatabase,
  type DatabaseHandle,
} from '../../infrastructure/database/client.js';
import { seedCatalogs } from '../../infrastructure/database/seed/run-seed.js';
import { buildApp } from '../../presentation/app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const apiRoot = path.resolve(__dirname, '../../..');

loadDotenv({ path: path.join(apiRoot, '.env') });

let migrated = false;

export async function setupTestDatabase(): Promise<DatabaseHandle> {
  const env = loadEnv();
  const testDbUrl = env.TEST_DATABASE_URL;
  if (!testDbUrl) {
    throw new Error(
      'TEST_DATABASE_URL must be configured in apps/api/.env to run integration tests.',
    );
  }
  const parsed = new URL(testDbUrl);
  if (!parsed.pathname.includes('hueso_test')) {
    throw new Error(
      `Refusing to run destructive test truncation on non-test DB: ${parsed.pathname}`,
    );
  }

  const handle = createDatabase(testDbUrl);
  if (!migrated) {
    await migrate(handle.db, { migrationsFolder: path.join(apiRoot, 'drizzle') });
    await seedCatalogs(handle.db);
    migrated = true;
  }
  return handle;
}

export async function resetTestData(db: AppDatabase): Promise<void> {
  await db.execute(
    sql`TRUNCATE TABLE reviews, direct_requests, gig_applications, gig_instruments, gig_genres, profile_blocked_dates, profile_weekly_availability, profile_portfolio_links, profile_genres, profile_instruments, gigs, musician_profiles, password_reset_tokens, refresh_tokens, users, local_sponsors RESTART IDENTITY CASCADE`,
  );
}

export async function createIntegrationApp(
  handle: DatabaseHandle,
  options?: { emailSender?: EmailSender },
): Promise<FastifyInstance> {
  const env = loadEnv({
    ...process.env,
    NODE_ENV: 'test',
  });
  return buildApp({
    env,
    db: handle.db,
    checkDbHealth: handle.checkHealth,
    emailSender: options?.emailSender,
  });
}

export async function registerTestUser(
  app: FastifyInstance,
  params: {
    email: string;
    password?: string;
    displayName: string;
    whatsappPhone?: string;
    municipalityId?: number;
  },
): Promise<AuthSessionResponse> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: {
      email: params.email,
      password: params.password ?? 'ClaveSegura123',
      displayName: params.displayName,
      ...(params.whatsappPhone ? { whatsappPhone: params.whatsappPhone } : {}),
      ...(params.municipalityId ? { municipalityId: params.municipalityId } : {}),
    },
  });

  if (res.statusCode !== 201) {
    throw new Error(`Failed to register test user ${params.email}: ${res.statusCode} ${res.body}`);
  }

  return res.json<AuthSessionResponse>();
}
