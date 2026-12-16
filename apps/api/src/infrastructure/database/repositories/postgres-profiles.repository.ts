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
import { and, asc, eq, gt, inArray, lt, type SQL } from 'drizzle-orm';
import { AppError } from '../../../domain/errors/app-error.js';
import type { ProfilesRepository } from '../../../domain/ports/profiles.repository.port.js';
import type { AppDatabase } from '../client.js';
import {
  genres,
  instruments,
  municipalities,
  musicianProfiles,
  profileBlockedDates,
  profileGenres,
  profileInstruments,
  profilePortfolioLinks,
  profileWeeklyAvailability,
} from '../schema/index.js';
import {
  hydrateMyProfileByUserId,
  hydratePublicProfilesMap,
  normalizeSqlTime,
} from './repository-helpers.js';

export class PostgresProfilesRepository implements ProfilesRepository {
  constructor(private readonly db: AppDatabase) {}

  public async findMyProfileByUserId(userId: string): Promise<MyProfileDto | null> {
    return hydrateMyProfileByUserId(this.db, userId);
  }

  public async findPublicProfileById(profileId: string): Promise<PublicProfileDto | null> {
    const map = await hydratePublicProfilesMap(this.db, [profileId]);
    return map.get(profileId) ?? null;
  }

  public async updateMyProfileByUserId(
    userId: string,
    input: UpdateMyProfileRequest,
  ): Promise<MyProfileDto> {
    return this.db.transaction(async (tx) => {
      const [profile] = await tx
        .select()
        .from(musicianProfiles)
        .where(eq(musicianProfiles.userId, userId))
        .limit(1);

      if (!profile) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'No encontramos tu perfil de músico.',
        });
      }

      const [muni] = await tx
        .select({ id: municipalities.id })
        .from(municipalities)
        .where(eq(municipalities.id, input.municipalityId))
        .limit(1);

      if (!muni) {
        throw new AppError({
          code: ERROR_CODES.VALIDATION_ERROR,
          statusCode: 400,
          message: 'El municipio seleccionado no existe.',
          details: [{ field: 'municipalityId', message: 'Municipio inválido' }],
        });
      }

      if (input.instruments.length > 0) {
        const requestedIds = input.instruments.map((item) => item.instrumentId);
        const found = await tx
          .select({ id: instruments.id })
          .from(instruments)
          .where(inArray(instruments.id, requestedIds));
        if (found.length !== requestedIds.length) {
          throw new AppError({
            code: ERROR_CODES.VALIDATION_ERROR,
            statusCode: 400,
            message: 'Uno o más instrumentos seleccionados no existen.',
            details: [{ field: 'instruments', message: 'Instrumento inválido' }],
          });
        }
      }

      if (input.genreIds.length > 0) {
        const foundGenres = await tx
          .select({ id: genres.id })
          .from(genres)
          .where(inArray(genres.id, input.genreIds));
        if (foundGenres.length !== input.genreIds.length) {
          throw new AppError({
            code: ERROR_CODES.VALIDATION_ERROR,
            statusCode: 400,
            message: 'Uno o más géneros musicales seleccionados no existen.',
            details: [{ field: 'genreIds', message: 'Género inválido' }],
          });
        }
      }

      const nextPhone =
        input.whatsappPhone === undefined ? profile.whatsappPhone : input.whatsappPhone;

      await tx
        .update(musicianProfiles)
        .set({
          displayName: input.displayName,
          municipalityId: input.municipalityId,
          bio: input.bio ?? null,
          yearsExperience: input.yearsExperience,
          whatsappPhone: nextPhone,
          ownsInstrument: input.ownsInstrument,
          ownsTransportation: input.ownsTransportation,
          updatedAt: new Date(),
        })
        .where(eq(musicianProfiles.id, profile.id));

      await tx.delete(profileInstruments).where(eq(profileInstruments.profileId, profile.id));
      if (input.instruments.length > 0) {
        await tx.insert(profileInstruments).values(
          input.instruments.map((item) => ({
            profileId: profile.id,
            instrumentId: item.instrumentId,
            proficiencyLevel: item.proficiencyLevel,
            isPrimary: item.isPrimary,
          })),
        );
      }

      await tx.delete(profileGenres).where(eq(profileGenres.profileId, profile.id));
      if (input.genreIds.length > 0) {
        await tx.insert(profileGenres).values(
          input.genreIds.map((genreId) => ({
            profileId: profile.id,
            genreId,
          })),
        );
      }

      await tx.delete(profilePortfolioLinks).where(eq(profilePortfolioLinks.profileId, profile.id));
      if (input.portfolioLinks.length > 0) {
        await tx.insert(profilePortfolioLinks).values(
          input.portfolioLinks.map((link, index) => ({
            profileId: profile.id,
            platform: link.platform,
            label: link.label,
            url: link.url,
            sortOrder: index,
          })),
        );
      }

      const updated = await hydrateMyProfileByUserId(tx, userId);
      if (!updated) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'No encontramos tu perfil actualizado.',
        });
      }
      return updated;
    });
  }

  public async replaceWeeklyAvailability(
    userId: string,
    slots: WeeklyAvailabilitySlotDto[],
  ): Promise<WeeklyAvailabilitySlotDto[]> {
    return this.db.transaction(async (tx) => {
      const [profile] = await tx
        .select({ id: musicianProfiles.id })
        .from(musicianProfiles)
        .where(eq(musicianProfiles.userId, userId))
        .limit(1);

      if (!profile) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'No encontramos tu perfil de músico.',
        });
      }

      await tx
        .delete(profileWeeklyAvailability)
        .where(eq(profileWeeklyAvailability.profileId, profile.id));

      if (slots.length > 0) {
        await tx.insert(profileWeeklyAvailability).values(
          slots.map((slot) => ({
            profileId: profile.id,
            dayOfWeek: slot.dayOfWeek,
            startTime: slot.startTime,
            endTime: slot.endTime,
            isAvailable: slot.isAvailable,
          })),
        );
      }

      const saved = await tx
        .select()
        .from(profileWeeklyAvailability)
        .where(eq(profileWeeklyAvailability.profileId, profile.id))
        .orderBy(asc(profileWeeklyAvailability.dayOfWeek));

      return saved.map((row) => ({
        dayOfWeek: row.dayOfWeek,
        startTime: normalizeSqlTime(row.startTime),
        endTime: normalizeSqlTime(row.endTime),
        isAvailable: row.isAvailable,
      }));
    });
  }

  public async listBlockedDates(
    userId: string,
    query: BlockedDatesQuery,
  ): Promise<BlockedDateDto[]> {
    const [profile] = await this.db
      .select({ id: musicianProfiles.id })
      .from(musicianProfiles)
      .where(eq(musicianProfiles.userId, userId))
      .limit(1);

    if (!profile) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'No encontramos tu perfil de músico.',
      });
    }

    const conditions: SQL[] = [eq(profileBlockedDates.profileId, profile.id)];
    if (query.from) {
      conditions.push(gt(profileBlockedDates.endsAt, new Date(query.from)));
    }
    if (query.to) {
      conditions.push(lt(profileBlockedDates.startsAt, new Date(query.to)));
    }

    const rows = await this.db
      .select()
      .from(profileBlockedDates)
      .where(and(...conditions))
      .orderBy(asc(profileBlockedDates.startsAt));

    return rows.map((row) => ({
      id: row.id,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      source: row.source,
      gigId: row.gigId,
      reason: row.reason,
    }));
  }

  public async createManualBlockedDate(
    userId: string,
    input: CreateBlockedDateRequest,
  ): Promise<BlockedDateDto> {
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);

    return this.db.transaction(async (tx) => {
      const [profile] = await tx
        .select({ id: musicianProfiles.id })
        .from(musicianProfiles)
        .where(eq(musicianProfiles.userId, userId))
        .limit(1);

      if (!profile) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'No encontramos tu perfil de músico.',
        });
      }

      const overlapping = await tx
        .select({ id: profileBlockedDates.id })
        .from(profileBlockedDates)
        .where(
          and(
            eq(profileBlockedDates.profileId, profile.id),
            lt(profileBlockedDates.startsAt, endsAt),
            gt(profileBlockedDates.endsAt, startsAt),
          ),
        )
        .limit(1);

      if (overlapping.length > 0) {
        throw new AppError({
          code: ERROR_CODES.SCHEDULE_CONFLICT,
          statusCode: 409,
          message: 'Ya tienes un evento o bloqueo en ese horario.',
        });
      }

      const [created] = await tx
        .insert(profileBlockedDates)
        .values({
          profileId: profile.id,
          startsAt,
          endsAt,
          source: 'MANUAL',
          gigId: null,
          reason: input.reason ?? null,
        })
        .returning();

      if (!created) {
        throw new AppError({
          code: ERROR_CODES.INTERNAL_SERVER_ERROR,
          statusCode: 500,
          message: 'No se pudo guardar el bloqueo de fecha.',
        });
      }

      return {
        id: created.id,
        startsAt: created.startsAt.toISOString(),
        endsAt: created.endsAt.toISOString(),
        source: created.source,
        gigId: created.gigId,
        reason: created.reason,
      };
    });
  }

  public async deleteManualBlockedDate(userId: string, slotId: string): Promise<void> {
    const [profile] = await this.db
      .select({ id: musicianProfiles.id })
      .from(musicianProfiles)
      .where(eq(musicianProfiles.userId, userId))
      .limit(1);

    if (!profile) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'No encontramos tu perfil de músico.',
      });
    }

    const [slot] = await this.db
      .select()
      .from(profileBlockedDates)
      .where(eq(profileBlockedDates.id, slotId))
      .limit(1);

    if (!slot) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'El bloqueo de calendario no existe.',
      });
    }

    if (slot.profileId !== profile.id) {
      throw new AppError({
        code: ERROR_CODES.FORBIDDEN,
        statusCode: 403,
        message: 'No tienes permiso para eliminar este bloqueo.',
      });
    }

    if (slot.source === 'GIG_ACCEPTED') {
      throw new AppError({
        code: ERROR_CODES.CANNOT_DELETE_AUTOMATIC_BLOCK,
        statusCode: 409,
        message: 'Este horario está bloqueado automáticamente por un hueso confirmado.',
      });
    }

    await this.db.delete(profileBlockedDates).where(eq(profileBlockedDates.id, slotId));
  }
}
