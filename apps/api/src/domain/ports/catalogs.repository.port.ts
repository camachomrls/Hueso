import type {
  CatalogBootstrapResponse,
  GenreDto,
  InstrumentDto,
  LocationsQuery,
  LocationsResponse,
} from '@hueso/shared';

export interface CatalogsRepository {
  listInstruments(): Promise<InstrumentDto[]>;
  listGenres(): Promise<GenreDto[]>;
  listLocations(query: LocationsQuery): Promise<LocationsResponse>;
  getBootstrap(): Promise<CatalogBootstrapResponse>;
}
