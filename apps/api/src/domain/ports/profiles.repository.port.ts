import type {
  BlockedDateDto,
  BlockedDatesQuery,
  CreateBlockedDateRequest,
  ListMusiciansQuery,
  MusicianCalendarResponseDto,
  MusicianDirectoryCardDto,
  MyProfileDto,
  PatchMyProfileRequest,
  PublicMusicianProfileDto,
  PublicProfileDto,
  UpdateMyProfileRequest,
  WeeklyAvailabilitySlotDto,
} from '@hueso/shared';
import type { PaginatedResult } from './gigs.repository.port.js';

export interface ProfilesRepository {
  findMyProfileByUserId(userId: string): Promise<MyProfileDto | null>;
  findPublicProfileById(profileId: string): Promise<PublicProfileDto | null>;
  findPublicMusicianByUserId(userId: string): Promise<PublicMusicianProfileDto | null>;
  getMusicianCalendar(userId: string, month?: string): Promise<MusicianCalendarResponseDto | null>;
  listMusicians(query: ListMusiciansQuery): Promise<PaginatedResult<MusicianDirectoryCardDto>>;
  updateMyProfileByUserId(userId: string, input: UpdateMyProfileRequest): Promise<MyProfileDto>;
  patchMyProfileByUserId(userId: string, input: PatchMyProfileRequest): Promise<MyProfileDto>;
  updateAvatarUrlByUserId(userId: string, avatarUrl: string): Promise<string>;
  updateBannerUrlByUserId(userId: string, bannerUrl: string | null): Promise<string | null>;
  replaceWeeklyAvailability(
    userId: string,
    slots: WeeklyAvailabilitySlotDto[],
  ): Promise<WeeklyAvailabilitySlotDto[]>;
  listBlockedDates(userId: string, query: BlockedDatesQuery): Promise<BlockedDateDto[]>;
  createManualBlockedDate(userId: string, input: CreateBlockedDateRequest): Promise<BlockedDateDto>;
  deleteManualBlockedDate(userId: string, slotId: string): Promise<void>;
}
