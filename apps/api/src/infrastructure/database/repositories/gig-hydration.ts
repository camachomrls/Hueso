import type { GenreDto, GigSummaryDto, InstrumentDto, ReputationStatsDto } from '@hueso/shared';
import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm';
import { formatGigLocalWindow } from '../../../domain/services/timezone.js';
import {
  genres,
  gigApplications,
  gigGenres,
  gigInstruments,
  gigs,
  instruments,
  type municipalities,
  type musicianProfiles,
  type states,
} from '../schema/index.js';
import {
  loadUserReputationMap,
  mapGenreRow,
  mapInstrumentRow,
  mapMunicipalityRow,
  mapStateRow,
  type DbExecutor,
} from './repository-helpers.js';

export interface HydratedGigExtras {
  instrumentsByGig: Map<string, Array<{ instrument: InstrumentDto; isPrimary: boolean }>>;
  genresByGig: Map<string, GenreDto[]>;
  acceptedCountByGig: Map<string, number>;
  pendingCountByGig: Map<string, number>;
  applicantsCountByGig: Map<string, number>;
  appliedGigIds: Set<string>;
  reputationByUserId: Map<string, ReputationStatsDto>;
}

export async function expireElapsedOpenGigs(db: DbExecutor, now = new Date()): Promise<void> {
  await db
    .update(gigs)
    .set({ status: 'EXPIRED', updatedAt: now })
    .where(and(eq(gigs.status, 'OPEN'), lte(gigs.startsAt, now)));
}

export async function loadGigHydrationExtras(
  db: DbExecutor,
  gigIds: string[],
  viewerUserId?: string,
  organizerUserIds: string[] = [],
): Promise<HydratedGigExtras> {
  const instrumentsByGig = new Map<
    string,
    Array<{ instrument: InstrumentDto; isPrimary: boolean }>
  >();
  const genresByGig = new Map<string, GenreDto[]>();
  const acceptedCountByGig = new Map<string, number>();
  const pendingCountByGig = new Map<string, number>();
  const applicantsCountByGig = new Map<string, number>();
  const appliedGigIds = new Set<string>();
  const reputationByUserId = new Map<string, ReputationStatsDto>();

  if (gigIds.length === 0) {
    return {
      instrumentsByGig,
      genresByGig,
      acceptedCountByGig,
      pendingCountByGig,
      applicantsCountByGig,
      appliedGigIds,
      reputationByUserId,
    };
  }

  const [instRows, genreRows, appCountRows, viewerAppRows, fetchedReputation] = await Promise.all([
    db
      .select({
        gigId: gigInstruments.gigId,
        isPrimary: gigInstruments.isPrimary,
        instrument: instruments,
      })
      .from(gigInstruments)
      .innerJoin(instruments, eq(gigInstruments.instrumentId, instruments.id))
      .where(inArray(gigInstruments.gigId, gigIds))
      .orderBy(asc(instruments.sortOrder), asc(instruments.name)),
    db
      .select({
        gigId: gigGenres.gigId,
        genre: genres,
      })
      .from(gigGenres)
      .innerJoin(genres, eq(gigGenres.genreId, genres.id))
      .where(inArray(gigGenres.gigId, gigIds))
      .orderBy(asc(genres.sortOrder), asc(genres.name)),
    db
      .select({
        gigId: gigApplications.gigId,
        status: gigApplications.status,
        total: sql<number>`count(*)::int`,
      })
      .from(gigApplications)
      .where(inArray(gigApplications.gigId, gigIds))
      .groupBy(gigApplications.gigId, gigApplications.status),
    viewerUserId
      ? db
          .select({ gigId: gigApplications.gigId })
          .from(gigApplications)
          .where(
            and(
              inArray(gigApplications.gigId, gigIds),
              eq(gigApplications.applicantUserId, viewerUserId),
            ),
          )
      : Promise.resolve([]),
    loadUserReputationMap(db, organizerUserIds),
  ]);

  for (const row of instRows) {
    const list = instrumentsByGig.get(row.gigId) ?? [];
    list.push({
      instrument: mapInstrumentRow(row.instrument),
      isPrimary: row.isPrimary,
    });
    instrumentsByGig.set(row.gigId, list);
  }

  for (const row of genreRows) {
    const list = genresByGig.get(row.gigId) ?? [];
    list.push(mapGenreRow(row.genre));
    genresByGig.set(row.gigId, list);
  }

  for (const row of appCountRows) {
    if (row.status === 'ACCEPTED') {
      acceptedCountByGig.set(row.gigId, row.total);
    } else if (row.status === 'PENDING') {
      pendingCountByGig.set(row.gigId, row.total);
    }
    if (row.status !== 'WITHDRAWN') {
      applicantsCountByGig.set(row.gigId, (applicantsCountByGig.get(row.gigId) ?? 0) + row.total);
    }
  }

  for (const row of viewerAppRows) {
    appliedGigIds.add(row.gigId);
  }

  return {
    instrumentsByGig,
    genresByGig,
    acceptedCountByGig,
    pendingCountByGig,
    applicantsCountByGig,
    appliedGigIds,
    reputationByUserId: fetchedReputation,
  };
}

export interface RawGigRow {
  gig: typeof gigs.$inferSelect;
  municipality: typeof municipalities.$inferSelect;
  state: typeof states.$inferSelect;
  organizerProfile: typeof musicianProfiles.$inferSelect;
}

export function mapGigSummary(
  row: RawGigRow,
  extras: HydratedGigExtras,
  includeHasApplied: boolean,
): GigSummaryDto {
  const localWindow = formatGigLocalWindow(
    row.gig.startsAt,
    row.gig.endsAt,
    row.state.ianaTimezone,
  );

  return {
    id: row.gig.id,
    title: row.gig.title,
    municipality: mapMunicipalityRow(row.municipality),
    state: mapStateRow(row.state),
    zoneDetail: row.gig.zoneDetail,
    startsAt: row.gig.startsAt.toISOString(),
    endsAt: row.gig.endsAt.toISOString(),
    eventDate: localWindow.eventDate,
    startTime: localWindow.startTime,
    endTime: localWindow.endTime,
    endsNextDay: localWindow.endsNextDay,
    estimatedPayMxn: row.gig.estimatedPayMxn,
    dressCode: row.gig.dressCode,
    slotsNeeded: row.gig.slotsNeeded,
    acceptedCount: extras.acceptedCountByGig.get(row.gig.id) ?? 0,
    applicantsCount: extras.applicantsCountByGig.get(row.gig.id) ?? 0,
    isUrgent: row.gig.isUrgent,
    priorityTier: row.gig.priorityTier,
    boostExpiresAt: row.gig.boostExpiresAt ? row.gig.boostExpiresAt.toISOString() : null,
    status: row.gig.status,
    instruments: extras.instrumentsByGig.get(row.gig.id) ?? [],
    genres: extras.genresByGig.get(row.gig.id) ?? [],
    organizer: {
      userId: row.organizerProfile.userId,
      profileId: row.organizerProfile.id,
      displayName: row.organizerProfile.displayName,
      avatarUrl: row.organizerProfile.avatarUrl,
      isVerified: row.organizerProfile.isVerified,
      averageRating:
        extras.reputationByUserId.get(row.organizerProfile.userId)?.averageRating ?? null,
      reviewsCount: extras.reputationByUserId.get(row.organizerProfile.userId)?.reviewsCount ?? 0,
    },
    ...(includeHasApplied ? { hasApplied: extras.appliedGigIds.has(row.gig.id) } : {}),
    createdAt: row.gig.createdAt.toISOString(),
  };
}
