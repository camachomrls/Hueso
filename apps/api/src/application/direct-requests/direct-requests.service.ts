import type { CreateDirectRequest, DirectRequestDto, ListDirectRequestsQuery } from '@hueso/shared';
import type { DirectRequestsRepository } from '../../domain/ports/direct-requests.repository.port.js';
import type { PaginatedResult } from '../../domain/ports/gigs.repository.port.js';

export class DirectRequestsService {
  constructor(private readonly directRequestsRepo: DirectRequestsRepository) {}

  public createDirectRequest(params: {
    requesterId: string;
    input: CreateDirectRequest;
  }): Promise<DirectRequestDto> {
    return this.directRequestsRepo.createDirectRequest(params);
  }

  public listReceivedDirectRequests(params: {
    musicianId: string;
    query: ListDirectRequestsQuery;
  }): Promise<PaginatedResult<DirectRequestDto>> {
    return this.directRequestsRepo.listReceivedDirectRequests(params);
  }

  public listSentDirectRequests(params: {
    requesterId: string;
    query: ListDirectRequestsQuery;
  }): Promise<PaginatedResult<DirectRequestDto>> {
    return this.directRequestsRepo.listSentDirectRequests(params);
  }

  public acceptDirectRequest(params: {
    requestId: string;
    musicianId: string;
    responseNote?: string;
  }): Promise<DirectRequestDto> {
    return this.directRequestsRepo.acceptDirectRequest(params);
  }

  public rejectDirectRequest(params: {
    requestId: string;
    musicianId: string;
    responseNote?: string;
  }): Promise<DirectRequestDto> {
    return this.directRequestsRepo.rejectDirectRequest(params);
  }

  public cancelDirectRequest(params: {
    requestId: string;
    requesterId: string;
  }): Promise<DirectRequestDto> {
    return this.directRequestsRepo.cancelDirectRequest(params);
  }
}
