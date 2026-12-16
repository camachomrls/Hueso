import {
  ERROR_CODES,
  type BlockedDateDto,
  type BlockedDatesQuery,
  type CreateBlockedDateRequest,
  type MyProfileDto,
  type PublicProfileDto,
  type UpdateMyProfileRequest,
  type WeeklyAvailabilitySlotDto,
} from '@hueso/shared';
import { AppError } from '../../domain/errors/app-error.js';
import type { ProfilesRepository } from '../../domain/ports/profiles.repository.port.js';

export class ProfilesService {
  constructor(private readonly profilesRepo: ProfilesRepository) {}

  public async getMyProfile(userId: string): Promise<MyProfileDto> {
    const profile = await this.profilesRepo.findMyProfileByUserId(userId);
    if (!profile) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'No encontramos tu perfil de músico.',
      });
    }
    return profile;
  }

  public updateMyProfile(userId: string, input: UpdateMyProfileRequest): Promise<MyProfileDto> {
    return this.profilesRepo.updateMyProfileByUserId(userId, input);
  }

  public async getPublicProfile(profileId: string): Promise<PublicProfileDto> {
    const profile = await this.profilesRepo.findPublicProfileById(profileId);
    if (!profile) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'El perfil del músico no existe.',
      });
    }
    return profile;
  }

  public replaceWeeklyAvailability(
    userId: string,
    slots: WeeklyAvailabilitySlotDto[],
  ): Promise<WeeklyAvailabilitySlotDto[]> {
    return this.profilesRepo.replaceWeeklyAvailability(userId, slots);
  }

  public listBlockedDates(userId: string, query: BlockedDatesQuery): Promise<BlockedDateDto[]> {
    return this.profilesRepo.listBlockedDates(userId, query);
  }

  public createManualBlockedDate(
    userId: string,
    input: CreateBlockedDateRequest,
  ): Promise<BlockedDateDto> {
    return this.profilesRepo.createManualBlockedDate(userId, input);
  }

  public deleteManualBlockedDate(userId: string, slotId: string): Promise<void> {
    return this.profilesRepo.deleteManualBlockedDate(userId, slotId);
  }
}
