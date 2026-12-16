import type {
  ApplicationDecision,
  ApplicationStatus,
  CreateApplicationRequest,
  ListApplicationsQuery,
  MyApplicationDto,
  OrganizerApplicationDto,
} from '@hueso/shared';
import type { ApplicationsRepository } from '../../domain/ports/applications.repository.port.js';
import type { PaginatedResult } from '../../domain/ports/gigs.repository.port.js';

export class ApplicationsService {
  constructor(private readonly applicationsRepo: ApplicationsRepository) {}

  public applyToGig(params: {
    gigId: string;
    applicantUserId: string;
    input: CreateApplicationRequest;
  }): Promise<MyApplicationDto> {
    return this.applicationsRepo.applyToGig(params);
  }

  public listGigApplications(params: {
    gigId: string;
    organizerUserId: string;
    status?: ApplicationStatus;
  }): Promise<OrganizerApplicationDto[]> {
    return this.applicationsRepo.listGigApplications(params);
  }

  public listMyApplications(params: {
    applicantUserId: string;
    query: ListApplicationsQuery;
  }): Promise<PaginatedResult<MyApplicationDto>> {
    return this.applicationsRepo.listMyApplications(params);
  }

  public decideApplication(params: {
    applicationId: string;
    organizerUserId: string;
    decision: ApplicationDecision;
  }): Promise<OrganizerApplicationDto> {
    return this.applicationsRepo.decideApplication(params);
  }

  public withdrawApplication(params: {
    applicationId: string;
    applicantUserId: string;
  }): Promise<MyApplicationDto> {
    return this.applicationsRepo.withdrawApplication(params);
  }

  public revokeApplication(params: {
    applicationId: string;
    organizerUserId: string;
    reopenGig: boolean;
  }): Promise<OrganizerApplicationDto> {
    return this.applicationsRepo.revokeApplication(params);
  }
}
