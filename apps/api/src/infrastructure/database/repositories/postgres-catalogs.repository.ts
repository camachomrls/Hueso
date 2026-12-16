import type {
  CatalogBootstrapResponse,
  GenreDto,
  InstrumentDto,
  LocationsQuery,
  LocationsResponse,
} from '@hueso/shared';
import { and, asc, desc, eq, ilike, type SQL } from 'drizzle-orm';
import type { CatalogsRepository } from '../../../domain/ports/catalogs.repository.port.js';
import type { AppDatabase } from '../client.js';
import { genres, instruments, municipalities, states } from '../schema/index.js';
import {
  mapGenreRow,
  mapInstrumentRow,
  mapMunicipalityRow,
  mapStateRow,
} from './repository-helpers.js';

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
      conditions.push(ilike(municipalities.name, `%${query.search}%`));
    }

    const [stateRows, municipalityRows] = await Promise.all([
      this.db.select().from(states).orderBy(desc(states.isPriority), asc(states.name)),
      this.db
        .select()
        .from(municipalities)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(municipalities.isPriority), asc(municipalities.name)),
    ]);

    return {
      states: stateRows.map(mapStateRow),
      municipalities: municipalityRows.map(mapMunicipalityRow),
    };
  }

  public async getBootstrap(): Promise<CatalogBootstrapResponse> {
    const [instrumentList, genreList, locationData] = await Promise.all([
      this.listInstruments(),
      this.listGenres(),
      this.listLocations({}),
    ]);

    return {
      instruments: instrumentList,
      genres: genreList,
      states: locationData.states,
      municipalities: locationData.municipalities,
    };
  }
}
