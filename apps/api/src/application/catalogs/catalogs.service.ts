import type {
  CatalogBootstrapResponse,
  GenreDto,
  InstrumentDto,
  LocationsQuery,
  LocationsResponse,
} from '@hueso/shared';
import type { CatalogsRepository } from '../../domain/ports/catalogs.repository.port.js';

export class CatalogsService {
  constructor(private readonly catalogsRepo: CatalogsRepository) {}

  public listInstruments(): Promise<InstrumentDto[]> {
    return this.catalogsRepo.listInstruments();
  }

  public listGenres(): Promise<GenreDto[]> {
    return this.catalogsRepo.listGenres();
  }

  public listLocations(query: LocationsQuery): Promise<LocationsResponse> {
    return this.catalogsRepo.listLocations(query);
  }

  public getBootstrap(): Promise<CatalogBootstrapResponse> {
    return this.catalogsRepo.getBootstrap();
  }
}
