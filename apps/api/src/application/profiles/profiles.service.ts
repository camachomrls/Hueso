import {
  ERROR_CODES,
  type BlockedDateDto,
  type BlockedDatesQuery,
  type CreateBlockedDateRequest,
  type ListMusiciansQuery,
  type MusicianCalendarResponseDto,
  type MusicianDirectoryCardDto,
  type MyProfileDto,
  type PatchMyProfileRequest,
  type PublicMusicianProfileDto,
  type PublicProfileDto,
  type UpdateMyProfileRequest,
  type WeeklyAvailabilitySlotDto,
} from '@hueso/shared';
import { AppError } from '../../domain/errors/app-error.js';
import type { PaginatedResult } from '../../domain/ports/gigs.repository.port.js';
import type {
  AllowedMediaMimeType,
  MediaStoragePort,
} from '../../domain/ports/media-storage.port.js';
import type { ProfilesRepository } from '../../domain/ports/profiles.repository.port.js';

export class ProfilesService {
  constructor(
    private readonly profilesRepo: ProfilesRepository,
    private readonly mediaStorage: MediaStoragePort,
  ) {}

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

  public patchMyProfile(userId: string, input: PatchMyProfileRequest): Promise<MyProfileDto> {
    return this.profilesRepo.patchMyProfileByUserId(userId, input);
  }

  public async uploadAvatar(params: {
    userId: string;
    buffer: Buffer;
    mimeType: AllowedMediaMimeType;
    publicBaseUrl?: string;
  }): Promise<{ avatarUrl: string }> {
    const { url } = await this.mediaStorage.uploadAvatar(params);
    const savedUrl = await this.profilesRepo.updateAvatarUrlByUserId(params.userId, url);
    return { avatarUrl: savedUrl };
  }

  public async uploadBanner(params: {
    userId: string;
    buffer: Buffer;
    mimeType: AllowedMediaMimeType;
    publicBaseUrl?: string;
  }): Promise<{ bannerUrl: string }> {
    const { url } = await this.mediaStorage.uploadBanner(params);
    const savedUrl = await this.profilesRepo.updateBannerUrlByUserId(params.userId, url);
    if (!savedUrl) {
      throw new AppError({
        code: ERROR_CODES.INTERNAL_SERVER_ERROR,
        statusCode: 500,
        message: 'No pudimos guardar tu foto de portada.',
      });
    }
    return { bannerUrl: savedUrl };
  }

  public async deleteBanner(userId: string): Promise<void> {
    await this.profilesRepo.updateBannerUrlByUserId(userId, null);
    try {
      await this.mediaStorage.deleteBanner(userId);
    } catch {
      // Best-effort cleanup of remote asset; DB pointer is already cleared.
    }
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

  public listMusicians(
    query: ListMusiciansQuery,
  ): Promise<PaginatedResult<MusicianDirectoryCardDto>> {
    return this.profilesRepo.listMusicians(query);
  }

  public async getPublicMusicianByUserId(userId: string): Promise<PublicMusicianProfileDto> {
    const profile = await this.profilesRepo.findPublicMusicianByUserId(userId);
    if (!profile) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'El perfil del músico no existe.',
      });
    }
    return profile;
  }

  public async getMusicianCalendar(
    userId: string,
    month?: string,
  ): Promise<MusicianCalendarResponseDto> {
    const calendar = await this.profilesRepo.getMusicianCalendar(userId, month);
    if (!calendar) {
      throw new AppError({
        code: ERROR_CODES.MUSICIAN_NOT_FOUND,
        statusCode: 404,
        message: 'El perfil del músico no existe.',
      });
    }
    return calendar;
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
