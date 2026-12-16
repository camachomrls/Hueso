import type {
  CatalogBootstrapResponse,
  GenreDto,
  InstrumentDto,
  LocationsQuery,
  LocationsResponse,
} from '@hueso/shared';
import { and, asc, desc, eq, sql, type SQL } from 'drizzle-orm';
import type { CatalogsRepository } from '../../../domain/ports/catalogs.repository.port.js';
import type { AppDatabase } from '../client.js';
import { genres, instruments, municipalities, states } from '../schema/index.js';
import {
  mapGenreRow,
  mapInstrumentRow,
  mapMunicipalityRow,
  mapStateRow,
} from './repository-helpers.js';

const ACCENTED_CHARS = 'áéíóúàèìòùäëïöüñÁÉÍÓÚÀÈÌÒÙÄËÏÖÜÑ';
const UNACCENTED_CHARS = 'aeiouaeiouaeiounAEIOUAEIOUAEIOUN';

function normalizeSearchTerm(term: string): string {
  return term
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export class PostgresCatalogsRepository implements CatalogsRepository {
  constructor(private readonly db: AppDatabase) {}

  public async listInstruments(): Promise<InstrumentDto[]> {
    const rows = await this.db
      .select()
      .from(instruments)
      .orderBy(asc(instruments.sortOrder), asc(instruments.name));
    return rows.map(mapInstrumentRow);
  }

  public async listGenres(): Promise<GenreDto[]> {
    const rows = await this.db
      .select()
      .from(genres)
      .orderBy(asc(genres.sortOrder), asc(genres.name));
    return rows.map(mapGenreRow);
  }

  public async listLocations(query: LocationsQuery): Promise<LocationsResponse> {
    const conditions: SQL[] = [];
    if (query.stateId !== undefined) {
      conditions.push(eq(municipalities.stateId, query.stateId));
    }
    if (query.search) {
      const normalized = normalizeSearchTerm(query.search);
      if (normalized.length > 0) {
        const pattern = `%${normalized}%`;
        conditions.push(
          sql`(
            translate(lower(${municipalities.name}), ${ACCENTED_CHARS}, ${UNACCENTED_CHARS}) LIKE ${pattern}
            OR translate(lower(coalesce(${municipalities.searchAliases}, '')), ${ACCENTED_CHARS}, ${UNACCENTED_CHARS}) LIKE ${pattern}
            OR ${municipalities.slug} LIKE ${pattern}
          )`,
        );
      }
    }

    const effectiveLimit = query.limit ?? (query.stateId !== undefined ? 600 : 150);

    const [stateRows, municipalityRows] = await Promise.all([
      this.db.select().from(states).orderBy(desc(states.isPriority), asc(states.name)),
      this.db
        .select({ municipality: municipalities })
        .from(municipalities)
        .innerJoin(states, eq(municipalities.stateId, states.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(states.isPriority), desc(municipalities.isPriority), asc(municipalities.name))
        .limit(effectiveLimit),
    ]);

    return {
      states: stateRows.map(mapStateRow),
      municipalities: municipalityRows.map((row) => mapMunicipalityRow(row.municipality)),
    };
  }

  public async getBootstrap(): Promise<CatalogBootstrapResponse> {
    const [instrumentList, genreList, stateRows, priorityMunicipalities] = await Promise.all([
      this.listInstruments(),
      this.listGenres(),
      this.db.select().from(states).orderBy(desc(states.isPriority), asc(states.name)),
      this.db
        .select({ municipality: municipalities })
        .from(municipalities)
        .innerJoin(states, eq(municipalities.stateId, states.id))
        .where(eq(states.isPriority, true))
        .orderBy(desc(municipalities.isPriority), asc(municipalities.name)),
    ]);

    return {
      instruments: instrumentList,
      genres: genreList,
      states: stateRows.map(mapStateRow),
      municipalities: priorityMunicipalities.map((row) => mapMunicipalityRow(row.municipality)),
    };
  }
}
