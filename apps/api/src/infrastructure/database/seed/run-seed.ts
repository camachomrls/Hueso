import 'dotenv/config';
import { and, eq, inArray, sql } from 'drizzle-orm';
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

    // Preserve row IDs and FKs if legacy pre-INEGI slugs exist in an already-seeded DB
    const legacySlugMigrations: Array<{
      stateCode: string;
      oldSlug: string;
      newSlug: string;
      newName: string;
    }> = [
      {
        stateCode: 'CHP',
        oldSlug: 'cintalapa',
        newSlug: 'cintalapa-de-figueroa',
        newName: 'Cintalapa de Figueroa',
      },
      { stateCode: 'TAB', oldSlug: 'villahermosa', newSlug: 'centro', newName: 'Centro' },
      { stateCode: 'ROO', oldSlug: 'cancun', newSlug: 'benito-juarez', newName: 'Benito Juárez' },
    ];

    for (const migration of legacySlugMigrations) {
      const stateId = stateIdByCode.get(migration.stateCode);
      if (!stateId) continue;

      const [existingTarget] = await tx
        .select({ id: municipalities.id })
        .from(municipalities)
        .where(
          and(eq(municipalities.stateId, stateId), eq(municipalities.slug, migration.newSlug)),
        );

      if (!existingTarget) {
        await tx
          .update(municipalities)
          .set({ slug: migration.newSlug, name: migration.newName })
          .where(
            and(eq(municipalities.stateId, stateId), eq(municipalities.slug, migration.oldSlug)),
          );
      }
    }

    const municipalityValues = SEED_MUNICIPALITIES.map((m) => {
      const stateId = stateIdByCode.get(m.stateCode);
      if (!stateId) {
        throw new Error(`Missing seeded state for code: ${m.stateCode}`);
      }
      return {
        stateId,
        name: m.name,
        slug: m.slug,
        searchAliases: m.searchAliases,
        isPriority: m.isPriority,
      };
    });

    const CHUNK_SIZE = 500;
    for (let i = 0; i < municipalityValues.length; i += CHUNK_SIZE) {
      const chunk = municipalityValues.slice(i, i + CHUNK_SIZE);
      await tx
        .insert(municipalities)
        .values(chunk)
        .onConflictDoUpdate({
          target: [municipalities.stateId, municipalities.slug],
          set: {
            name: sql`excluded.name`,
            searchAliases: sql`excluded.search_aliases`,
            isPriority: sql`excluded.is_priority`,
          },
        });
    }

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

    const statesCount = await tx.$count(states);
    const municipalitiesCount = await tx.$count(municipalities);
    const instrumentsCount = await tx.$count(instruments);
    const genresCount = await tx.$count(genres);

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
  const handle = createDatabase(env.DATABASE_URL, { ssl: env.DATABASE_SSL });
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
