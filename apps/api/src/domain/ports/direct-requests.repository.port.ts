import type { CreateDirectRequest, DirectRequestDto, ListDirectRequestsQuery } from '@hueso/shared';
import type { PaginatedResult } from './gigs.repository.port.js';

export interface DirectRequestsRepository {
  createDirectRequest(params: {
    requesterId: string;
    input: CreateDirectRequest;
  }): Promise<DirectRequestDto>;
  listReceivedDirectRequests(params: {
    musicianId: string;
    query: ListDirectRequestsQuery;
  }): Promise<PaginatedResult<DirectRequestDto>>;
  listSentDirectRequests(params: {
    requesterId: string;
    query: ListDirectRequestsQuery;
  }): Promise<PaginatedResult<DirectRequestDto>>;
  acceptDirectRequest(params: {
    requestId: string;
    musicianId: string;
    responseNote?: string;
  }): Promise<DirectRequestDto>;
  rejectDirectRequest(params: {
    requestId: string;
    musicianId: string;
    responseNote?: string;
  }): Promise<DirectRequestDto>;
  cancelDirectRequest(params: {
    requestId: string;
    requesterId: string;
  }): Promise<DirectRequestDto>;
}
