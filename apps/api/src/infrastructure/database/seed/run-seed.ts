import 'dotenv/config';
import { inArray } from 'drizzle-orm';
import { loadEnv } from '../../config/env.js';
import { createDatabase, type AppDatabase } from '../client.js';
import { genres, instruments, municipalities, states } from '../schema/index.js';
import { SEED_GENRES, SEED_INSTRUMENTS, SEED_MUNICIPALITIES, SEED_STATES } from './catalog-data.js';

export interface SeedSummary {
  statesTotal: number;
  municipalitiesTotal: number;
  instrumentsTotal: number;
  genresTotal: number;
}

export async function seedCatalogs(db: AppDatabase): Promise<SeedSummary> {
  return db.transaction(async (tx) => {
    await tx
      .insert(states)
      .values(
        SEED_STATES.map((s) => ({
          code: s.code,
          name: s.name,
          ianaTimezone: s.ianaTimezone,
          isPriority: s.isPriority,
        })),
      )
      .onConflictDoNothing({ target: states.code });

    const stateCodes = [...new Set(SEED_MUNICIPALITIES.map((m) => m.stateCode))];
    const stateRows = await tx
      .select({ id: states.id, code: states.code })
      .from(states)
      .where(inArray(states.code, stateCodes));

    const stateIdByCode = new Map(stateRows.map((row) => [row.code, row.id]));

    const municipalityValues = SEED_MUNICIPALITIES.map((m) => {
      const stateId = stateIdByCode.get(m.stateCode);
      if (!stateId) {
        throw new Error(`Missing seeded state for code: ${m.stateCode}`);
      }
      return {
        stateId,
        name: m.name,
        slug: m.slug,
        isPriority: m.isPriority,
      };
    });

    await tx
      .insert(municipalities)
      .values(municipalityValues)
      .onConflictDoNothing({ target: [municipalities.stateId, municipalities.slug] });

    await tx
      .insert(instruments)
      .values(
        SEED_INSTRUMENTS.map((i) => ({
          slug: i.slug,
          name: i.name,
          category: i.category,
          sortOrder: i.sortOrder,
        })),
      )
      .onConflictDoNothing({ target: instruments.slug });

    await tx
      .insert(genres)
      .values(
        SEED_GENRES.map((g) => ({
          slug: g.slug,
          name: g.name,
          sortOrder: g.sortOrder,
        })),
      )
      .onConflictDoNothing({ target: genres.slug });

    const [statesCount, municipalitiesCount, instrumentsCount, genresCount] = await Promise.all([
      tx.$count(states),
      tx.$count(municipalities),
      tx.$count(instruments),
      tx.$count(genres),
    ]);

    return {
      statesTotal: statesCount,
      municipalitiesTotal: municipalitiesCount,
      instrumentsTotal: instrumentsCount,
      genresTotal: genresCount,
    };
  });
}

async function main(): Promise<void> {
  const env = loadEnv();
  const handle = createDatabase(env.DATABASE_URL);
  try {
    const summary = await seedCatalogs(handle.db);
    console.info('Hueso catalog seed complete:', summary);
  } finally {
    await handle.close();
  }
}

const isEntrypoint =
  process.argv[1]?.endsWith('run-seed.ts') || process.argv[1]?.endsWith('run-seed.js');
if (isEntrypoint) {
  main().catch((err) => {
    console.error('Failed to seed Hueso catalogs:', err);
    process.exitCode = 1;
  });
}
