import {
  ERROR_CODES,
  PORTFOLIO_PLATFORM_LABELS,
  normalizeProficiencyLevel,
  type BlockedDateDto,
  type BlockedDatesQuery,
  type CalendarBusyReason,
  type CalendarBusyWindowDto,
  type CalendarDayStatus,
  type CreateBlockedDateRequest,
  type ListMusiciansQuery,
  type MusicianCalendarDayDto,
  type MusicianCalendarResponseDto,
  type MusicianDirectoryCardDto,
  type MyProfileDto,
  type PatchMyProfileRequest,
  type ProfilePortfolioLinkInput,
  type PublicMusicianProfileDto,
  type PublicProfileDto,
  type UpdateMyProfileRequest,
  type WeeklyAvailabilitySlotDto,
} from '@hueso/shared';
import {
  and,
  asc,
  desc,
  eq,
  exists,
  gt,
  inArray,
  lt,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { AppError } from '../../../domain/errors/app-error.js';
import type { PaginatedResult } from '../../../domain/ports/gigs.repository.port.js';
import type { ProfilesRepository } from '../../../domain/ports/profiles.repository.port.js';
import {
  addOneCalendarDay,
  formatGigLocalWindow,
  formatLocalTimeInTimezone,
  getCurrentYearMonthInTimezone,
  getDaysInMonth,
  localDateTimeToUtc,
} from '../../../domain/services/timezone.js';
import type { AppDatabase } from '../client.js';
import {
  directRequests,
  genres,
  gigApplications,
  gigs,
  instruments,
  municipalities,
  musicianProfiles,
  profileBlockedDates,
  profileGenres,
  profileInstruments,
  profilePortfolioLinks,
  profileWeeklyAvailability,
  reviews,
  states,
  users,
} from '../schema/index.js';
import {
  ACCENTED_CHARS,
  UNACCENTED_CHARS,
  hydrateMyProfileByUserId,
  hydratePublicProfilesMap,
  normalizeSearchTerm,
  normalizeSqlTime,
} from './repository-helpers.js';

function resolvePortfolioLinkLabel(link: ProfilePortfolioLinkInput): string {
  const trimmed = link.label?.trim();
  if (trimmed && trimmed.length > 0) {
    return trimmed;
  }
  return PORTFOLIO_PLATFORM_LABELS[link.platform];
}

export class PostgresProfilesRepository implements ProfilesRepository {
  constructor(private readonly db: AppDatabase) {}

  public async findMyProfileByUserId(userId: string): Promise<MyProfileDto | null> {
    return hydrateMyProfileByUserId(this.db, userId);
  }

  public async findPublicProfileById(profileId: string): Promise<PublicProfileDto | null> {
    const map = await hydratePublicProfilesMap(this.db, [profileId]);
    return map.get(profileId) ?? null;
  }

  public async findPublicMusicianByUserId(
    userId: string,
  ): Promise<PublicMusicianProfileDto | null> {
    const [row] = await this.db
      .select({ profileId: musicianProfiles.id })
      .from(musicianProfiles)
      .innerJoin(users, eq(musicianProfiles.userId, users.id))
      .where(and(eq(musicianProfiles.userId, userId), eq(users.isActive, true)))
      .limit(1);

    if (!row) {
      return null;
    }

    const now = new Date();
    const [profileMap, completedRows] = await Promise.all([
      hydratePublicProfilesMap(this.db, [row.profileId]),
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(gigApplications)
        .innerJoin(gigs, eq(gigApplications.gigId, gigs.id))
        .where(
          and(
            eq(gigApplications.applicantUserId, userId),
            eq(gigApplications.status, 'ACCEPTED'),
            lte(gigs.endsAt, now),
            ne(gigs.status, 'CANCELLED'),
          ),
        ),
    ]);

    const profile = profileMap.get(row.profileId);
    if (!profile) {
      return null;
    }

    return {
      ...profile,
      completedGigsCount: completedRows[0]?.total ?? 0,
    };
  }

  public async getMusicianCalendar(
    userId: string,
    month?: string,
  ): Promise<MusicianCalendarResponseDto | null> {
    const [profileRow] = await this.db
      .select({
        profileId: musicianProfiles.id,
        timezone: states.ianaTimezone,
      })
      .from(musicianProfiles)
      .innerJoin(users, eq(musicianProfiles.userId, users.id))
      .leftJoin(municipalities, eq(musicianProfiles.municipalityId, municipalities.id))
      .leftJoin(states, eq(municipalities.stateId, states.id))
      .where(and(eq(musicianProfiles.userId, userId), eq(users.isActive, true)))
      .limit(1);

    if (!profileRow) {
      return null;
    }

    const timezone = profileRow.timezone ?? 'America/Mexico_City';
    const resolvedMonth = month ?? getCurrentYearMonthInTimezone(timezone);
    const daysCount = getDaysInMonth(resolvedMonth);
    const firstDate = `${resolvedMonth}-01`;
    const lastDate = `${resolvedMonth}-${String(daysCount).padStart(2, '0')}`;
    const afterLastDate = addOneCalendarDay(lastDate);

    const monthStartUtc = localDateTimeToUtc(firstDate, '00:00', timezone);
    const monthEndUtc = localDateTimeToUtc(afterLastDate, '00:00', timezone);

    const [blockedRows, acceptedGigRows, acceptedDirectRows, weeklyRows] = await Promise.all([
      this.db
        .select({
          startsAt: profileBlockedDates.startsAt,
          endsAt: profileBlockedDates.endsAt,
          source: profileBlockedDates.source,
        })
        .from(profileBlockedDates)
        .where(
          and(
            eq(profileBlockedDates.profileId, profileRow.profileId),
            lt(profileBlockedDates.startsAt, monthEndUtc),
            gt(profileBlockedDates.endsAt, monthStartUtc),
          ),
        ),
      this.db
        .select({
          startsAt: gigs.startsAt,
          endsAt: gigs.endsAt,
        })
        .from(gigApplications)
        .innerJoin(gigs, eq(gigApplications.gigId, gigs.id))
        .where(
          and(
            eq(gigApplications.applicantUserId, userId),
            eq(gigApplications.status, 'ACCEPTED'),
            ne(gigs.status, 'CANCELLED'),
            lt(gigs.startsAt, monthEndUtc),
            gt(gigs.endsAt, monthStartUtc),
          ),
        ),
      this.db
        .select({
          startsAt: directRequests.startsAt,
          endsAt: directRequests.endsAt,
        })
        .from(directRequests)
        .where(
          and(
            eq(directRequests.musicianId, userId),
            eq(directRequests.status, 'ACCEPTED'),
            lt(directRequests.startsAt, monthEndUtc),
            gt(directRequests.endsAt, monthStartUtc),
          ),
        ),
      this.db
        .select({
          dayOfWeek: profileWeeklyAvailability.dayOfWeek,
          isAvailable: profileWeeklyAvailability.isAvailable,
        })
        .from(profileWeeklyAvailability)
        .where(eq(profileWeeklyAvailability.profileId, profileRow.profileId)),
    ]);

    const weeklyOffDays = new Set<number>();
    for (const row of weeklyRows) {
      if (!row.isAvailable) {
        weeklyOffDays.add(row.dayOfWeek);
      }
    }

    const intervals: Array<{ startMs: number; endMs: number; reason: CalendarBusyReason }> = [];
    for (const row of blockedRows) {
      intervals.push({
        startMs: row.startsAt.getTime(),
        endMs: row.endsAt.getTime(),
        reason: row.source === 'GIG_ACCEPTED' ? 'CONFIRMED_GIG' : 'BLOCKED',
      });
    }
    for (const row of acceptedGigRows) {
      intervals.push({
        startMs: row.startsAt.getTime(),
        endMs: row.endsAt.getTime(),
        reason: 'CONFIRMED_GIG',
      });
    }
    for (const row of acceptedDirectRows) {
      intervals.push({
        startMs: row.startsAt.getTime(),
        endMs: row.endsAt.getTime(),
        reason: 'CONFIRMED_DIRECT',
      });
    }

    const [yearNum, monthNum] = resolvedMonth.split('-').map((v) => Number.parseInt(v, 10));
    const days: MusicianCalendarDayDto[] = [];

    for (let dayNum = 1; dayNum <= daysCount; dayNum++) {
      const dateStr = `${resolvedMonth}-${String(dayNum).padStart(2, '0')}`;
      const nextDateStr = addOneCalendarDay(dateStr);
      const dayStartUtc = localDateTimeToUtc(dateStr, '00:00', timezone);
      const dayEndUtc = localDateTimeToUtc(nextDateStr, '00:00', timezone);
      const dayStartMs = dayStartUtc.getTime();
      const dayEndMs = dayEndUtc.getTime();

      const jsDay = new Date(Date.UTC(yearNum ?? 1970, (monthNum ?? 1) - 1, dayNum)).getUTCDay();
      const dayOfWeek = jsDay === 0 ? 7 : jsDay;
      const reasonSet = new Set<CalendarBusyReason>();
      const busyWindows: CalendarBusyWindowDto[] = [];
      const seenWindowKeys = new Set<string>();
      const minuteRanges: Array<[number, number]> = [];

      if (weeklyOffDays.has(dayOfWeek)) {
        reasonSet.add('WEEKLY_OFF');
      }

      for (const interval of intervals) {
        if (interval.startMs < dayEndMs && interval.endMs > dayStartMs) {
          const clampedStartMs = Math.max(interval.startMs, dayStartMs);
          const clampedEndMs = Math.min(interval.endMs, dayEndMs);
          if (clampedEndMs <= clampedStartMs) {
            continue;
          }

          reasonSet.add(interval.reason);
          const startTime =
            clampedStartMs === dayStartMs
              ? '00:00'
              : formatLocalTimeInTimezone(new Date(clampedStartMs), timezone);
          const endTime =
            clampedEndMs === dayEndMs
              ? '24:00'
              : formatLocalTimeInTimezone(new Date(clampedEndMs), timezone);

          const windowKey = `${startTime}-${endTime}-${interval.reason}`;
          if (!seenWindowKeys.has(windowKey)) {
            seenWindowKeys.add(windowKey);
            busyWindows.push({ startTime, endTime, reason: interval.reason });
          }
          minuteRanges.push([clampedStartMs, clampedEndMs]);
        }
      }

      busyWindows.sort((a, b) => a.startTime.localeCompare(b.startTime));

      // Merge overlapping intervals to compute total busy minutes accurately.
      let totalBusyMinutes = 0;
      if (minuteRanges.length > 0) {
        minuteRanges.sort((a, b) => a[0] - b[0]);
        let [curStart, curEnd] = minuteRanges[0]!;
        for (let i = 1; i < minuteRanges.length; i++) {
          const [nextStart, nextEnd] = minuteRanges[i]!;
          if (nextStart <= curEnd) {
            curEnd = Math.max(curEnd, nextEnd);
          } else {
            totalBusyMinutes += (curEnd - curStart) / 60_000;
            curStart = nextStart;
            curEnd = nextEnd;
          }
        }
        totalBusyMinutes += (curEnd - curStart) / 60_000;
      }

      const reasons = [...reasonSet];
      let status: CalendarDayStatus = 'AVAILABLE';
      if (reasons.length > 0) {
        status = reasonSet.has('WEEKLY_OFF') || totalBusyMinutes >= 720 ? 'BUSY' : 'PARTIAL';
      }

      days.push({
        date: dateStr,
        status,
        reasons,
        busyWindows,
      });
    }

    return {
      userId,
      month: resolvedMonth,
      timezone,
      days,
    };
  }

  public async listMusicians(
    query: ListMusiciansQuery,
  ): Promise<PaginatedResult<MusicianDirectoryCardDto>> {
    const conditions: SQL[] = [eq(users.isActive, true)];

    if (query.stateId !== undefined) {
      conditions.push(eq(municipalities.stateId, query.stateId));
    }
    if (query.municipalityId !== undefined) {
      conditions.push(eq(musicianProfiles.municipalityId, query.municipalityId));
    }

    const normalizedLevel =
      query.proficiencyLevel ??
      (query.experienceLevel ? normalizeProficiencyLevel(query.experienceLevel) : undefined);

    if (query.instrumentId !== undefined && normalizedLevel !== undefined) {
      const instrumentId = query.instrumentId;
      conditions.push(
        exists(
          this.db
            .select({ one: sql`1` })
            .from(profileInstruments)
            .where(
              and(
                eq(profileInstruments.profileId, musicianProfiles.id),
                eq(profileInstruments.instrumentId, instrumentId),
                eq(profileInstruments.proficiencyLevel, normalizedLevel),
              ),
            ),
        ),
      );
    } else if (query.instrumentId !== undefined) {
      const instrumentId = query.instrumentId;
      conditions.push(
        exists(
          this.db
            .select({ one: sql`1` })
            .from(profileInstruments)
            .where(
              and(
                eq(profileInstruments.profileId, musicianProfiles.id),
                eq(profileInstruments.instrumentId, instrumentId),
              ),
            ),
        ),
      );
    } else if (normalizedLevel !== undefined) {
      conditions.push(
        exists(
          this.db
            .select({ one: sql`1` })
            .from(profileInstruments)
            .where(
              and(
                eq(profileInstruments.profileId, musicianProfiles.id),
                eq(profileInstruments.proficiencyLevel, normalizedLevel),
              ),
            ),
        ),
      );
    }

    if (query.genreId !== undefined) {
      const genreId = query.genreId;
      conditions.push(
        exists(
          this.db
            .select({ one: sql`1` })
            .from(profileGenres)
            .where(
              and(
                eq(profileGenres.profileId, musicianProfiles.id),
                eq(profileGenres.genreId, genreId),
              ),
            ),
        ),
      );
    }

    if (query.q) {
      const normalized = normalizeSearchTerm(query.q);
      if (normalized.length > 0) {
        const pattern = `%${normalized}%`;
        const searchCond = or(
          sql`translate(lower(${musicianProfiles.displayName}), ${ACCENTED_CHARS}, ${UNACCENTED_CHARS}) LIKE ${pattern}`,
          sql`translate(lower(coalesce(${musicianProfiles.bio}, '')), ${ACCENTED_CHARS}, ${UNACCENTED_CHARS}) LIKE ${pattern}`,
          sql`translate(lower(coalesce(${municipalities.name}, '')), ${ACCENTED_CHARS}, ${UNACCENTED_CHARS}) LIKE ${pattern}`,
          sql`translate(lower(coalesce(${municipalities.searchAliases}, '')), ${ACCENTED_CHARS}, ${UNACCENTED_CHARS}) LIKE ${pattern}`,
          sql`translate(lower(coalesce(${states.name}, '')), ${ACCENTED_CHARS}, ${UNACCENTED_CHARS}) LIKE ${pattern}`,
          exists(
            this.db
              .select({ one: sql`1` })
              .from(profileInstruments)
              .innerJoin(instruments, eq(profileInstruments.instrumentId, instruments.id))
              .where(
                and(
                  eq(profileInstruments.profileId, musicianProfiles.id),
                  sql`translate(lower(${instruments.name}), ${ACCENTED_CHARS}, ${UNACCENTED_CHARS}) LIKE ${pattern}`,
                ),
              ),
          ),
          exists(
            this.db
              .select({ one: sql`1` })
              .from(profileGenres)
              .innerJoin(genres, eq(profileGenres.genreId, genres.id))
              .where(
                and(
                  eq(profileGenres.profileId, musicianProfiles.id),
                  sql`translate(lower(${genres.name}), ${ACCENTED_CHARS}, ${UNACCENTED_CHARS}) LIKE ${pattern}`,
                ),
              ),
          ),
        );
        if (searchCond) {
          conditions.push(searchCond);
        }
      }
    }

    const reviewStatsSq = this.db
      .select({
        revieweeId: reviews.revieweeId,
        avgRating: sql<number>`avg(${reviews.rating})::float8`.as('avg_rating'),
        reviewsCount: sql<number>`count(*)::int`.as('reviews_count'),
      })
      .from(reviews)
      .groupBy(reviews.revieweeId)
      .as('review_stats');

    if (query.minRating !== undefined) {
      conditions.push(sql`coalesce(${reviewStatsSq.reviewsCount}, 0) > 0`);
      conditions.push(sql`${reviewStatsSq.avgRating} >= ${query.minRating}`);
    }

    const whereClause = and(...conditions);

    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(musicianProfiles)
      .innerJoin(users, eq(musicianProfiles.userId, users.id))
      .leftJoin(municipalities, eq(musicianProfiles.municipalityId, municipalities.id))
      .leftJoin(states, eq(municipalities.stateId, states.id))
      .leftJoin(reviewStatsSq, eq(reviewStatsSq.revieweeId, musicianProfiles.userId))
      .where(whereClause);

    const total = countRow?.total ?? 0;
    const offset = (query.page - 1) * query.pageSize;

    const orderByClause =
      query.sort === 'rating'
        ? [
            sql`coalesce(${reviewStatsSq.avgRating}, 0) DESC`,
            sql`coalesce(${reviewStatsSq.reviewsCount}, 0) DESC`,
            desc(musicianProfiles.isVerified),
            asc(musicianProfiles.displayName),
          ]
        : [
            desc(musicianProfiles.isVerified),
            desc(musicianProfiles.updatedAt),
            asc(musicianProfiles.displayName),
          ];

    const rows = await this.db
      .select({ profileId: musicianProfiles.id })
      .from(musicianProfiles)
      .innerJoin(users, eq(musicianProfiles.userId, users.id))
      .leftJoin(municipalities, eq(musicianProfiles.municipalityId, municipalities.id))
      .leftJoin(states, eq(municipalities.stateId, states.id))
      .leftJoin(reviewStatsSq, eq(reviewStatsSq.revieweeId, musicianProfiles.userId))
      .where(whereClause)
      .orderBy(...orderByClause)
      .limit(query.pageSize)
      .offset(offset);

    const profileMap = await hydratePublicProfilesMap(
      this.db,
      rows.map((r) => r.profileId),
    );

    const data: MusicianDirectoryCardDto[] = [];
    for (const row of rows) {
      const profile = profileMap.get(row.profileId);
      if (!profile) {
        continue;
      }
      data.push({
        id: profile.id,
        userId: profile.userId,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
        bio: profile.bio,
        yearsExperience: profile.yearsExperience,
        ownsInstrument: profile.ownsInstrument,
        ownsTransportation: profile.ownsTransportation,
        isVerified: profile.isVerified,
        location: profile.location,
        instruments: profile.instruments,
        genres: profile.genres,
        linksCount: profile.portfolioLinks.length,
        averageRating: profile.averageRating,
        reviewsCount: profile.reviewsCount,
      });
    }

    return {
      data,
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
      },
    };
  }

  public async updateAvatarUrlByUserId(userId: string, avatarUrl: string): Promise<string> {
    const [updated] = await this.db
      .update(musicianProfiles)
      .set({
        avatarUrl,
        updatedAt: new Date(),
      })
      .where(eq(musicianProfiles.userId, userId))
      .returning({ avatarUrl: musicianProfiles.avatarUrl });

    if (!updated || !updated.avatarUrl) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'No encontramos tu perfil de músico.',
      });
    }

    return updated.avatarUrl;
  }

  public async updateBannerUrlByUserId(
    userId: string,
    bannerUrl: string | null,
  ): Promise<string | null> {
    const [updated] = await this.db
      .update(musicianProfiles)
      .set({
        bannerUrl,
        updatedAt: new Date(),
      })
      .where(eq(musicianProfiles.userId, userId))
      .returning({ bannerUrl: musicianProfiles.bannerUrl });

    if (!updated) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'No encontramos tu perfil de músico.',
      });
    }

    return updated.bannerUrl;
  }

  public async patchMyProfileByUserId(
    userId: string,
    input: PatchMyProfileRequest,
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

      if (input.municipalityId !== undefined) {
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
      }

      if (input.instruments !== undefined && input.instruments.length > 0) {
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

      if (input.genreIds !== undefined && input.genreIds.length > 0) {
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

      await tx
        .update(musicianProfiles)
        .set({
          displayName: input.displayName ?? profile.displayName,
          municipalityId:
            input.municipalityId !== undefined ? input.municipalityId : profile.municipalityId,
          bio: input.bio !== undefined ? input.bio : profile.bio,
          yearsExperience: input.yearsExperience ?? profile.yearsExperience,
          whatsappPhone:
            input.whatsappPhone !== undefined ? input.whatsappPhone : profile.whatsappPhone,
          ownsInstrument: input.ownsInstrument ?? profile.ownsInstrument,
          ownsTransportation: input.ownsTransportation ?? profile.ownsTransportation,
          updatedAt: new Date(),
        })
        .where(eq(musicianProfiles.id, profile.id));

      if (input.instruments !== undefined) {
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
      }

      if (input.genreIds !== undefined) {
        await tx.delete(profileGenres).where(eq(profileGenres.profileId, profile.id));
        if (input.genreIds.length > 0) {
          await tx.insert(profileGenres).values(
            input.genreIds.map((genreId) => ({
              profileId: profile.id,
              genreId,
            })),
          );
        }
      }

      if (input.portfolioLinks !== undefined) {
        await tx
          .delete(profilePortfolioLinks)
          .where(eq(profilePortfolioLinks.profileId, profile.id));
        if (input.portfolioLinks.length > 0) {
          await tx.insert(profilePortfolioLinks).values(
            input.portfolioLinks.map((link, index) => ({
              profileId: profile.id,
              platform: link.platform,
              label: resolvePortfolioLinkLabel(link),
              url: link.url,
              sortOrder: index,
            })),
          );
        }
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
            label: resolvePortfolioLinkLabel(link),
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
        .for('update')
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
      const now = new Date();
      if (endsAt.getTime() <= now.getTime()) {
        throw new AppError({
          code: ERROR_CODES.VALIDATION_ERROR,
          statusCode: 400,
          message: 'No puedes bloquear fechas u horarios que ya pasaron.',
          details: [{ field: 'endsAt', message: 'El bloqueo debe finalizar en el futuro' }],
        });
      }

      const [profile] = await tx
        .select({
          id: musicianProfiles.id,
          municipalityId: musicianProfiles.municipalityId,
        })
        .from(musicianProfiles)
        .where(eq(musicianProfiles.userId, userId))
        .for('update')
        .limit(1);

      if (!profile) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'No encontramos tu perfil de músico.',
        });
      }

      let timezone = 'America/Mexico_City';
      if (profile.municipalityId !== null) {
        const [tzRow] = await tx
          .select({ ianaTimezone: states.ianaTimezone })
          .from(municipalities)
          .innerJoin(states, eq(municipalities.stateId, states.id))
          .where(eq(municipalities.id, profile.municipalityId))
          .limit(1);
        if (tzRow?.ianaTimezone) {
          timezone = tzRow.ianaTimezone;
        }
      }

      const startLocalDate = formatGigLocalWindow(startsAt, endsAt, timezone).eventDate;
      const todayLocalDate = formatGigLocalWindow(now, now, timezone).eventDate;
      if (startLocalDate < todayLocalDate) {
        throw new AppError({
          code: ERROR_CODES.VALIDATION_ERROR,
          statusCode: 400,
          message: 'No puedes bloquear fechas anteriores a hoy.',
          details: [
            { field: 'startsAt', message: 'Selecciona la fecha de hoy o una fecha futura' },
          ],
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

      const overlappingDirect = await tx
        .select({ id: directRequests.id })
        .from(directRequests)
        .where(
          and(
            eq(directRequests.musicianId, userId),
            eq(directRequests.status, 'ACCEPTED'),
            lt(directRequests.startsAt, endsAt),
            gt(directRequests.endsAt, startsAt),
          ),
        )
        .limit(1);

      if (overlappingDirect.length > 0) {
        throw new AppError({
          code: ERROR_CODES.SCHEDULE_CONFLICT,
          statusCode: 409,
          message: 'Ya tienes una solicitud directa confirmada en ese horario.',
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
