import type {
  BlockedDateDto,
  BlockedDatesQuery,
  CreateBlockedDateRequest,
  MyProfileDto,
  PublicProfileDto,
  UpdateMyProfileRequest,
  WeeklyAvailabilitySlotDto,
} from '@hueso/shared';

export interface ProfilesRepository {
  findMyProfileByUserId(userId: string): Promise<MyProfileDto | null>;
  findPublicProfileById(profileId: string): Promise<PublicProfileDto | null>;
  updateMyProfileByUserId(userId: string, input: UpdateMyProfileRequest): Promise<MyProfileDto>;
  replaceWeeklyAvailability(
    userId: string,
    slots: WeeklyAvailabilitySlotDto[],
  ): Promise<WeeklyAvailabilitySlotDto[]>;
  listBlockedDates(userId: string, query: BlockedDatesQuery): Promise<BlockedDateDto[]>;
  createManualBlockedDate(userId: string, input: CreateBlockedDateRequest): Promise<BlockedDateDto>;
  deleteManualBlockedDate(userId: string, slotId: string): Promise<void>;
}
