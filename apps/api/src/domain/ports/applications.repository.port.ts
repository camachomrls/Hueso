import type {
  ApplicationDecision,
  ApplicationStatus,
  CreateApplicationRequest,
  ListApplicationsQuery,
  MyApplicationDto,
  OrganizerApplicationDto,
} from '@hueso/shared';
import type { PaginatedResult } from './gigs.repository.port.js';

export interface ApplicationsRepository {
  applyToGig(params: {
    gigId: string;
    applicantUserId: string;
    input: CreateApplicationRequest;
  }): Promise<MyApplicationDto>;
  listGigApplications(params: {
    gigId: string;
    organizerUserId: string;
    status?: ApplicationStatus;
  }): Promise<OrganizerApplicationDto[]>;
  listMyApplications(params: {
    applicantUserId: string;
    query: ListApplicationsQuery;
  }): Promise<PaginatedResult<MyApplicationDto>>;
  decideApplication(params: {
    applicationId: string;
    organizerUserId: string;
    decision: ApplicationDecision;
  }): Promise<OrganizerApplicationDto>;
  withdrawApplication(params: {
    applicationId: string;
    applicantUserId: string;
  }): Promise<MyApplicationDto>;
  revokeApplication(params: {
    applicationId: string;
    organizerUserId: string;
    reopenGig: boolean;
  }): Promise<OrganizerApplicationDto>;
}
