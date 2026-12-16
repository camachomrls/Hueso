import type {
  CreateGigRequest,
  GigDetailDto,
  GigSummaryDto,
  ListGigsQuery,
  ListMyGigsQuery,
  MyGigSummaryDto,
  PaginationMeta,
  UpdateGigRequest,
  UpdateGigStatusRequest,
} from '@hueso/shared';

export interface PaginatedResult<T> {
  data: T[];
  pagination: PaginationMeta;
}

export interface GigsRepository {
  createGig(organizerUserId: string, input: CreateGigRequest): Promise<GigDetailDto>;
  listOpenGigs(
    query: ListGigsQuery,
    viewerUserId?: string,
  ): Promise<PaginatedResult<GigSummaryDto>>;
  listMyGigs(
    organizerUserId: string,
    query: ListMyGigsQuery,
  ): Promise<PaginatedResult<MyGigSummaryDto>>;
  findGigDetailById(gigId: string, viewerUserId?: string): Promise<GigDetailDto | null>;
  updateGig(params: {
    gigId: string;
    organizerUserId: string;
    input: UpdateGigRequest;
  }): Promise<GigDetailDto>;
  updateGigStatus(params: {
    gigId: string;
    organizerUserId: string;
    status: UpdateGigStatusRequest['status'];
  }): Promise<GigDetailDto>;
}
