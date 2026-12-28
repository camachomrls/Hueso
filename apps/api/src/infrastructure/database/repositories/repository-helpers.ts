import type {
  GenreDto,
  InstrumentDto,
  MunicipalityDto,
  MyProfileDto,
  ProfileInstrumentDto,
  ProfilePortfolioLinkDto,
  PublicProfileDto,
  ReputationStatsDto,
  StateDto,
  WeeklyAvailabilitySlotDto,
} from '@hueso/shared';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import type { AppDatabase } from '../client.js';
import {
  genres,
  instruments,
  municipalities,
  musicianProfiles,
  profileGenres,
  profileInstruments,
  profilePortfolioLinks,
  profileWeeklyAvailability,
  reviews,
  states,
} from '../schema/index.js';

export type DbExecutor = AppDatabase | Parameters<Parameters<AppDatabase['transaction']>[0]>[0];

export function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  if ('code' in err && err.code === '23505') {
    return true;
  }
  if ('cause' in err && err.cause && typeof err.cause === 'object' && 'code' in err.cause) {
    return err.cause.code === '23505';
  }
  return false;
}

export const ACCENTED_CHARS = 'áéíóúàèìòùäëïöüñÁÉÍÓÚÀÈÌÒÙÄËÏÖÜÑ';
export const UNACCENTED_CHARS = 'aeiouaeiouaeiounAEIOUAEIOUAEIOUN';

export function normalizeSearchTerm(term: string): string {
  return term
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function normalizeSqlTime(timeValue: string): string {
  return timeValue.slice(0, 5);
}

export function computeIsProfileComplete(params: {
  municipalityId: number | null;
  whatsappPhone: string | null;
  instrumentsCount: number;
}): boolean {
  return Boolean(params.municipalityId && params.whatsappPhone && params.instrumentsCount > 0);
}

export function mapStateRow(row: typeof states.$inferSelect): StateDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    ianaTimezone: row.ianaTimezone,
    isPriority: row.isPriority,
  };
}

export function mapMunicipalityRow(row: typeof municipalities.$inferSelect): MunicipalityDto {
  return {
    id: row.id,
    stateId: row.stateId,
    name: row.name,
    slug: row.slug,
    searchAliases: row.searchAliases ?? null,
    isPriority: row.isPriority,
  };
}

export function mapInstrumentRow(row: typeof instruments.$inferSelect): InstrumentDto {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    sortOrder: row.sortOrder,
  };
}

export function mapGenreRow(row: typeof genres.$inferSelect): GenreDto {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    sortOrder: row.sortOrder,
  };
}

export async function loadUserReputationMap(
  db: DbExecutor,
  userIds: string[],
): Promise<Map<string, ReputationStatsDto>> {
  const uniqueIds = [...new Set(userIds)];
  const map = new Map<string, ReputationStatsDto>();
  if (uniqueIds.length === 0) {
    return map;
  }

  const rows = await db
    .select({
      revieweeId: reviews.revieweeId,
      reviewsCount: sql<number>`count(*)::int`,
      averageRating: sql<number | null>`round(avg(${reviews.rating})::numeric, 1)::float8`,
    })
    .from(reviews)
    .where(inArray(reviews.revieweeId, uniqueIds))
    .groupBy(reviews.revieweeId);

  for (const userId of uniqueIds) {
    map.set(userId, { averageRating: null, reviewsCount: 0 });
  }
  for (const row of rows) {
    map.set(row.revieweeId, {
      averageRating: row.reviewsCount > 0 ? Number(row.averageRating) : null,
      reviewsCount: row.reviewsCount,
    });
  }
  return map;
}

export async function hydratePublicProfilesMap(
  db: DbExecutor,
  profileIds: string[],
): Promise<Map<string, PublicProfileDto>> {
  const uniqueIds = [...new Set(profileIds)];
  const map = new Map<string, PublicProfileDto>();
  if (uniqueIds.length === 0) {
    return map;
  }

  const profileRows = await db
    .select({
      profile: musicianProfiles,
      municipality: municipalities,
      state: states,
    })
    .from(musicianProfiles)
    .leftJoin(municipalities, eq(musicianProfiles.municipalityId, municipalities.id))
    .leftJoin(states, eq(municipalities.stateId, states.id))
    .where(inArray(musicianProfiles.id, uniqueIds));

  if (profileRows.length === 0) {
    return map;
  }

  const profileUserIds = profileRows.map((r) => r.profile.userId);
  const [instRows, genreRows, linkRows, reputationMap] = await Promise.all([
    db
      .select({
        profileId: profileInstruments.profileId,
        proficiencyLevel: profileInstruments.proficiencyLevel,
        isPrimary: profileInstruments.isPrimary,
        instrument: instruments,
      })
      .from(profileInstruments)
      .innerJoin(instruments, eq(profileInstruments.instrumentId, instruments.id))
      .where(inArray(profileInstruments.profileId, uniqueIds))
      .orderBy(asc(instruments.sortOrder), asc(instruments.name)),
    db
      .select({
        profileId: profileGenres.profileId,
        genre: genres,
      })
      .from(profileGenres)
      .innerJoin(genres, eq(profileGenres.genreId, genres.id))
      .where(inArray(profileGenres.profileId, uniqueIds))
      .orderBy(asc(genres.sortOrder), asc(genres.name)),
    db
      .select()
      .from(profilePortfolioLinks)
      .where(inArray(profilePortfolioLinks.profileId, uniqueIds))
      .orderBy(asc(profilePortfolioLinks.sortOrder)),
    loadUserReputationMap(db, profileUserIds),
  ]);

  const instByProfile = new Map<string, ProfileInstrumentDto[]>();
  for (const row of instRows) {
    const list = instByProfile.get(row.profileId) ?? [];
    list.push({
      instrument: mapInstrumentRow(row.instrument),
      proficiencyLevel: row.proficiencyLevel,
      isPrimary: row.isPrimary,
    });
    instByProfile.set(row.profileId, list);
  }

  const genresByProfile = new Map<string, GenreDto[]>();
  for (const row of genreRows) {
    const list = genresByProfile.get(row.profileId) ?? [];
    list.push(mapGenreRow(row.genre));
    genresByProfile.set(row.profileId, list);
  }

  const linksByProfile = new Map<string, ProfilePortfolioLinkDto[]>();
  for (const row of linkRows) {
    const list = linksByProfile.get(row.profileId) ?? [];
    list.push({
      id: row.id,
      platform: row.platform,
      label: row.label,
      url: row.url,
      sortOrder: row.sortOrder,
    });
    linksByProfile.set(row.profileId, list);
  }

  for (const row of profileRows) {
    const profileInstrumentsList = instByProfile.get(row.profile.id) ?? [];
    map.set(row.profile.id, {
      id: row.profile.id,
      userId: row.profile.userId,
      displayName: row.profile.displayName,
      avatarUrl: row.profile.avatarUrl,
      bannerUrl: row.profile.bannerUrl,
      location:
        row.municipality && row.state
          ? {
              municipality: mapMunicipalityRow(row.municipality),
              state: mapStateRow(row.state),
            }
          : null,
      bio: row.profile.bio,
      yearsExperience: row.profile.yearsExperience,
      ownsInstrument: row.profile.ownsInstrument,
      ownsTransportation: row.profile.ownsTransportation,
      isVerified: row.profile.isVerified,
      isProfileComplete: computeIsProfileComplete({
        municipalityId: row.profile.municipalityId,
        whatsappPhone: row.profile.whatsappPhone,
        instrumentsCount: profileInstrumentsList.length,
      }),
      instruments: profileInstrumentsList,
      genres: genresByProfile.get(row.profile.id) ?? [],
      portfolioLinks: linksByProfile.get(row.profile.id) ?? [],
      averageRating: reputationMap.get(row.profile.userId)?.averageRating ?? null,
      reviewsCount: reputationMap.get(row.profile.userId)?.reviewsCount ?? 0,
    });
  }

  return map;
}

export async function hydrateMyProfileByUserId(
  db: DbExecutor,
  userId: string,
): Promise<MyProfileDto | null> {
  const [profile] = await db
    .select()
    .from(musicianProfiles)
    .where(eq(musicianProfiles.userId, userId))
    .limit(1);

  if (!profile) {
    return null;
  }

  const [publicMap, weeklyRows] = await Promise.all([
    hydratePublicProfilesMap(db, [profile.id]),
    db
      .select()
      .from(profileWeeklyAvailability)
      .where(eq(profileWeeklyAvailability.profileId, profile.id))
      .orderBy(asc(profileWeeklyAvailability.dayOfWeek)),
  ]);

  const publicProfile = publicMap.get(profile.id);
  if (!publicProfile) {
    return null;
  }

  const weeklyAvailability: WeeklyAvailabilitySlotDto[] = weeklyRows.map((row) => ({
    dayOfWeek: row.dayOfWeek,
    startTime: normalizeSqlTime(row.startTime),
    endTime: normalizeSqlTime(row.endTime),
    isAvailable: row.isAvailable,
  }));

  return {
    ...publicProfile,
    whatsappPhone: profile.whatsappPhone,
    planTier: profile.planTier,
    weeklyAvailability,
  };
}
