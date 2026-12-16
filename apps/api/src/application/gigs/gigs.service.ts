import {
  ERROR_CODES,
  type CreateGigRequest,
  type GigDetailDto,
  type GigSummaryDto,
  type ListGigsQuery,
  type ListMyGigsQuery,
  type MyGigSummaryDto,
  type UpdateGigRequest,
  type UpdateGigStatusRequest,
} from '@hueso/shared';
import { AppError } from '../../domain/errors/app-error.js';
import type { GigsRepository, PaginatedResult } from '../../domain/ports/gigs.repository.port.js';

export class GigsService {
  constructor(private readonly gigsRepo: GigsRepository) {}

  public createGig(organizerUserId: string, input: CreateGigRequest): Promise<GigDetailDto> {
    return this.gigsRepo.createGig(organizerUserId, input);
  }

  public listOpenGigs(
    query: ListGigsQuery,
    viewerUserId?: string,
  ): Promise<PaginatedResult<GigSummaryDto>> {
    return this.gigsRepo.listOpenGigs(query, viewerUserId);
  }

  public listMyGigs(
    organizerUserId: string,
    query: ListMyGigsQuery,
  ): Promise<PaginatedResult<MyGigSummaryDto>> {
    return this.gigsRepo.listMyGigs(organizerUserId, query);
  }

  public async getGigDetail(gigId: string, viewerUserId?: string): Promise<GigDetailDto> {
    const gig = await this.gigsRepo.findGigDetailById(gigId, viewerUserId);
    if (!gig) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'El hueso solicitado no existe.',
      });
    }
    return gig;
  }

  public updateGig(params: {
    gigId: string;
    organizerUserId: string;
    input: UpdateGigRequest;
  }): Promise<GigDetailDto> {
    return this.gigsRepo.updateGig(params);
  }

  public updateGigStatus(params: {
    gigId: string;
    organizerUserId: string;
    status: UpdateGigStatusRequest['status'];
  }): Promise<GigDetailDto> {
    return this.gigsRepo.updateGigStatus(params);
  }
}
