import {
  ERROR_CODES,
  REVIEW_TAGS,
  type CreateReviewRequest,
  type CreateReviewResponseDto,
  type ListMusicianReviewsQuery,
  type MusicianReviewsResponseDto,
  type MyReviewsResponseDto,
  type PendingReviewItemDto,
  type ReviewItemDto,
  type ReviewTag,
} from '@hueso/shared';
import { and, desc, eq, inArray, lte, ne, or } from 'drizzle-orm';
import { AppError } from '../../../domain/errors/app-error.js';
import type { ReviewsRepository } from '../../../domain/ports/reviews.repository.port.js';
import { formatGigLocalWindow } from '../../../domain/services/timezone.js';
import type { AppDatabase } from '../client.js';
import {
  directRequests,
  gigApplications,
  gigs,
  instruments,
  municipalities,
  musicianProfiles,
  reviews,
  states,
  users,
} from '../schema/index.js';
import {
  isPgUniqueViolation,
  loadUserReputationMap,
  type DbExecutor,
} from './repository-helpers.js';

const VALID_TAG_SET = new Set<string>(REVIEW_TAGS);

function normalizeTags(raw: string[]): ReviewTag[] {
  return raw.filter((tag): tag is ReviewTag => VALID_TAG_SET.has(tag));
}

function buildContextLabel(
  sourceType: 'GIG' | 'DIRECT_REQUEST',
  instrumentName: string | null,
): string {
  const base = sourceType === 'GIG' ? 'Hueso verificado' : 'Solicitud directa verificada';
  return instrumentName ? `${base} · ${instrumentName}` : base;
}

export class PostgresReviewsRepository implements ReviewsRepository {
  constructor(private readonly db: AppDatabase) {}

  public async createReview(params: {
    reviewerId: string;
    input: CreateReviewRequest;
  }): Promise<CreateReviewResponseDto> {
    const { reviewerId, input } = params;

    if (reviewerId === input.revieweeId) {
      throw new AppError({
        code: ERROR_CODES.CANNOT_REVIEW_SELF,
        statusCode: 400,
        message: 'No puedes calificarte a ti mismo.',
      });
    }

    try {
      const createdId = await this.db.transaction(async (tx) => {
        const now = new Date();

        if (input.sourceType === 'GIG') {
          const gigId = input.gigId;
          if (!gigId) {
            throw new AppError({
              code: ERROR_CODES.VALIDATION_ERROR,
              statusCode: 400,
              message: 'Falta el identificador del hueso.',
            });
          }

          const [gig] = await tx.select().from(gigs).where(eq(gigs.id, gigId)).limit(1);
          if (!gig || gig.status === 'CANCELLED') {
            throw new AppError({
              code: ERROR_CODES.REVIEW_NOT_ELIGIBLE,
              statusCode: 403,
              message: 'Este hueso no es elegible para calificación.',
            });
          }

          let eligible = false;
          if (gig.organizerUserId === reviewerId) {
            const [acceptedApp] = await tx
              .select({ id: gigApplications.id })
              .from(gigApplications)
              .where(
                and(
                  eq(gigApplications.gigId, gig.id),
                  eq(gigApplications.applicantUserId, input.revieweeId),
                  eq(gigApplications.status, 'ACCEPTED'),
                ),
              )
              .limit(1);
            eligible = Boolean(acceptedApp);
          } else if (gig.organizerUserId === input.revieweeId) {
            const [acceptedApp] = await tx
              .select({ id: gigApplications.id })
              .from(gigApplications)
              .where(
                and(
                  eq(gigApplications.gigId, gig.id),
                  eq(gigApplications.applicantUserId, reviewerId),
                  eq(gigApplications.status, 'ACCEPTED'),
                ),
              )
              .limit(1);
            eligible = Boolean(acceptedApp);
          }

          if (!eligible) {
            throw new AppError({
              code: ERROR_CODES.REVIEW_NOT_ELIGIBLE,
              statusCode: 403,
              message:
                'Solo pueden calificarse el organizador y los músicos confirmados en este hueso.',
            });
          }

          if (gig.endsAt.getTime() > now.getTime()) {
            throw new AppError({
              code: ERROR_CODES.EVENT_NOT_COMPLETED,
              statusCode: 400,
              message: 'Podrás enviar tu reseña una vez que haya concluido el evento.',
            });
          }

          const [existing] = await tx
            .select({ id: reviews.id })
            .from(reviews)
            .where(
              and(
                eq(reviews.sourceType, 'GIG'),
                eq(reviews.gigId, gig.id),
                eq(reviews.reviewerId, reviewerId),
                eq(reviews.revieweeId, input.revieweeId),
              ),
            )
            .limit(1);

          if (existing) {
            throw new AppError({
              code: ERROR_CODES.REVIEW_ALREADY_EXISTS,
              statusCode: 409,
              message: 'Ya enviaste una reseña para esta participación.',
            });
          }

          const [created] = await tx
            .insert(reviews)
            .values({
              sourceType: 'GIG',
              gigId: gig.id,
              directRequestId: null,
              reviewerId,
              revieweeId: input.revieweeId,
              rating: input.rating,
              tags: input.tags,
              comment: input.comment?.trim() ? input.comment.trim() : null,
            })
            .returning({ id: reviews.id });

          if (!created) {
            throw new AppError({
              code: ERROR_CODES.INTERNAL_SERVER_ERROR,
              statusCode: 500,
              message: 'No se pudo guardar la reseña.',
            });
          }
          return created.id;
        }

        // DIRECT_REQUEST
        const directRequestId = input.directRequestId;
        if (!directRequestId) {
          throw new AppError({
            code: ERROR_CODES.VALIDATION_ERROR,
            statusCode: 400,
            message: 'Falta el identificador de la solicitud directa.',
          });
        }

        const [directReq] = await tx
          .select()
          .from(directRequests)
          .where(eq(directRequests.id, directRequestId))
          .limit(1);

        if (!directReq || directReq.status !== 'ACCEPTED') {
          throw new AppError({
            code: ERROR_CODES.REVIEW_NOT_ELIGIBLE,
            statusCode: 403,
            message: 'Solo se pueden calificar solicitudes directas aceptadas.',
          });
        }

        const isPairMatch =
          (directReq.requesterId === reviewerId && directReq.musicianId === input.revieweeId) ||
          (directReq.musicianId === reviewerId && directReq.requesterId === input.revieweeId);

        if (!isPairMatch) {
          throw new AppError({
            code: ERROR_CODES.REVIEW_NOT_ELIGIBLE,
            statusCode: 403,
            message: 'No tienes permiso para calificar esta solicitud directa.',
          });
        }

        if (directReq.endsAt.getTime() > now.getTime()) {
          throw new AppError({
            code: ERROR_CODES.EVENT_NOT_COMPLETED,
            statusCode: 400,
            message: 'Podrás enviar tu reseña una vez que haya concluido el evento.',
          });
        }

        const [existing] = await tx
          .select({ id: reviews.id })
          .from(reviews)
          .where(
            and(
              eq(reviews.sourceType, 'DIRECT_REQUEST'),
              eq(reviews.directRequestId, directReq.id),
              eq(reviews.reviewerId, reviewerId),
              eq(reviews.revieweeId, input.revieweeId),
            ),
          )
          .limit(1);

        if (existing) {
          throw new AppError({
            code: ERROR_CODES.REVIEW_ALREADY_EXISTS,
            statusCode: 409,
            message: 'Ya enviaste una reseña para esta solicitud directa.',
          });
        }

        const [created] = await tx
          .insert(reviews)
          .values({
            sourceType: 'DIRECT_REQUEST',
            gigId: null,
            directRequestId: directReq.id,
            reviewerId,
            revieweeId: input.revieweeId,
            rating: input.rating,
            tags: input.tags,
            comment: input.comment?.trim() ? input.comment.trim() : null,
          })
          .returning({ id: reviews.id });

        if (!created) {
          throw new AppError({
            code: ERROR_CODES.INTERNAL_SERVER_ERROR,
            statusCode: 500,
            message: 'No se pudo guardar la reseña.',
          });
        }
        return created.id;
      });

      const [hydratedList, statsMap] = await Promise.all([
        this.hydrateReviewsByIds(this.db, [createdId]),
        loadUserReputationMap(this.db, [input.revieweeId]),
      ]);

      const review = hydratedList[0];
      if (!review) {
        throw new AppError({
          code: ERROR_CODES.INTERNAL_SERVER_ERROR,
          statusCode: 500,
          message: 'No se pudo cargar la reseña creada.',
        });
      }

      return {
        review,
        revieweeStats: statsMap.get(input.revieweeId) ?? {
          averageRating: input.rating,
          reviewsCount: 1,
        },
      };
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new AppError({
          code: ERROR_CODES.REVIEW_ALREADY_EXISTS,
          statusCode: 409,
          message: 'Ya enviaste una reseña para esta participación.',
        });
      }
      throw err;
    }
  }

  public async listMusicianReviews(
    userId: string,
    query: ListMusicianReviewsQuery,
  ): Promise<MusicianReviewsResponseDto | null> {
    const [existsRow] = await this.db
      .select({ userId: musicianProfiles.userId })
      .from(musicianProfiles)
      .innerJoin(users, eq(musicianProfiles.userId, users.id))
      .where(and(eq(musicianProfiles.userId, userId), eq(users.isActive, true)))
      .limit(1);

    if (!existsRow) {
      return null;
    }

    const [statsMap, idRows] = await Promise.all([
      loadUserReputationMap(this.db, [userId]),
      this.db
        .select({ id: reviews.id })
        .from(reviews)
        .where(eq(reviews.revieweeId, userId))
        .orderBy(desc(reviews.createdAt))
        .limit(query.limit)
        .offset(query.offset),
    ]);

    const items = await this.hydrateReviewsByIds(
      this.db,
      idRows.map((r) => r.id),
    );
    const byId = new Map(items.map((item) => [item.id, item]));
    const stats = statsMap.get(userId) ?? { averageRating: null, reviewsCount: 0 };

    return {
      averageRating: stats.averageRating,
      reviewsCount: stats.reviewsCount,
      reviews: idRows
        .map((r) => byId.get(r.id))
        .filter((item): item is ReviewItemDto => item !== undefined),
    };
  }

  public async listPendingReviews(userId: string): Promise<PendingReviewItemDto[]> {
    const now = new Date();

    const [existingRows, organizedApps, musicianApps, acceptedDirects] = await Promise.all([
      this.db
        .select({
          sourceType: reviews.sourceType,
          gigId: reviews.gigId,
          directRequestId: reviews.directRequestId,
          revieweeId: reviews.revieweeId,
        })
        .from(reviews)
        .where(eq(reviews.reviewerId, userId)),
      this.db
        .select({
          gigId: gigs.id,
          title: gigs.title,
          startsAt: gigs.startsAt,
          endsAt: gigs.endsAt,
          timezone: states.ianaTimezone,
          revieweeId: gigApplications.applicantUserId,
          instrumentName: instruments.name,
        })
        .from(gigs)
        .innerJoin(municipalities, eq(gigs.municipalityId, municipalities.id))
        .innerJoin(states, eq(municipalities.stateId, states.id))
        .innerJoin(
          gigApplications,
          and(eq(gigApplications.gigId, gigs.id), eq(gigApplications.status, 'ACCEPTED')),
        )
        .leftJoin(instruments, eq(gigApplications.matchedInstrumentId, instruments.id))
        .where(
          and(
            eq(gigs.organizerUserId, userId),
            ne(gigs.status, 'CANCELLED'),
            lte(gigs.endsAt, now),
          ),
        ),
      this.db
        .select({
          gigId: gigs.id,
          title: gigs.title,
          startsAt: gigs.startsAt,
          endsAt: gigs.endsAt,
          timezone: states.ianaTimezone,
          revieweeId: gigs.organizerUserId,
          instrumentName: instruments.name,
        })
        .from(gigApplications)
        .innerJoin(gigs, eq(gigApplications.gigId, gigs.id))
        .innerJoin(municipalities, eq(gigs.municipalityId, municipalities.id))
        .innerJoin(states, eq(municipalities.stateId, states.id))
        .leftJoin(instruments, eq(gigApplications.matchedInstrumentId, instruments.id))
        .where(
          and(
            eq(gigApplications.applicantUserId, userId),
            eq(gigApplications.status, 'ACCEPTED'),
            ne(gigs.status, 'CANCELLED'),
            lte(gigs.endsAt, now),
          ),
        ),
      this.db
        .select({
          directRequestId: directRequests.id,
          title: directRequests.title,
          eventDate: directRequests.eventDate,
          endsAt: directRequests.endsAt,
          requesterId: directRequests.requesterId,
          musicianId: directRequests.musicianId,
          instrumentName: instruments.name,
        })
        .from(directRequests)
        .innerJoin(instruments, eq(directRequests.instrumentId, instruments.id))
        .where(
          and(
            eq(directRequests.status, 'ACCEPTED'),
            lte(directRequests.endsAt, now),
            or(eq(directRequests.requesterId, userId), eq(directRequests.musicianId, userId)),
          ),
        ),
    ]);

    const reviewedGigKeys = new Set(
      existingRows
        .filter((r) => r.sourceType === 'GIG' && r.gigId)
        .map((r) => `${r.gigId}:${r.revieweeId}`),
    );
    const reviewedDirectKeys = new Set(
      existingRows
        .filter((r) => r.sourceType === 'DIRECT_REQUEST' && r.directRequestId)
        .map((r) => `${r.directRequestId}:${r.revieweeId}`),
    );

    const candidates: Array<{
      endsAtMs: number;
      sourceType: 'GIG' | 'DIRECT_REQUEST';
      gigId: string | null;
      directRequestId: string | null;
      revieweeId: string;
      title: string;
      instrumentName: string | null;
      eventDate: string;
    }> = [];

    for (const row of [...organizedApps, ...musicianApps]) {
      const key = `${row.gigId}:${row.revieweeId}`;
      if (reviewedGigKeys.has(key) || row.revieweeId === userId) {
        continue;
      }
      const localWindow = formatGigLocalWindow(row.startsAt, row.endsAt, row.timezone);
      candidates.push({
        endsAtMs: row.endsAt.getTime(),
        sourceType: 'GIG',
        gigId: row.gigId,
        directRequestId: null,
        revieweeId: row.revieweeId,
        title: row.title,
        instrumentName: row.instrumentName ?? null,
        eventDate: localWindow.eventDate,
      });
    }

    for (const row of acceptedDirects) {
      const revieweeId = row.requesterId === userId ? row.musicianId : row.requesterId;
      const key = `${row.directRequestId}:${revieweeId}`;
      if (reviewedDirectKeys.has(key) || revieweeId === userId) {
        continue;
      }
      candidates.push({
        endsAtMs: row.endsAt.getTime(),
        sourceType: 'DIRECT_REQUEST',
        gigId: null,
        directRequestId: row.directRequestId,
        revieweeId,
        title: row.title,
        instrumentName: row.instrumentName,
        eventDate: row.eventDate,
      });
    }

    candidates.sort((a, b) => b.endsAtMs - a.endsAtMs);

    const revieweeIds = [...new Set(candidates.map((c) => c.revieweeId))];
    const profiles =
      revieweeIds.length > 0
        ? await this.db
            .select({
              userId: musicianProfiles.userId,
              displayName: musicianProfiles.displayName,
              avatarUrl: musicianProfiles.avatarUrl,
            })
            .from(musicianProfiles)
            .where(inArray(musicianProfiles.userId, revieweeIds))
        : [];
    const profileMap = new Map(profiles.map((p) => [p.userId, p]));

    return candidates.map((c) => {
      const prof = profileMap.get(c.revieweeId);
      return {
        sourceType: c.sourceType,
        gigId: c.gigId,
        directRequestId: c.directRequestId,
        reviewee: {
          userId: c.revieweeId,
          displayName: prof?.displayName ?? 'Músico',
          avatarUrl: prof?.avatarUrl ?? null,
        },
        title: c.title,
        instrumentName: c.instrumentName,
        eventDate: c.eventDate,
      };
    });
  }

  public async getMyReviews(userId: string): Promise<MyReviewsResponseDto> {
    const [statsMap, receivedRows, givenRows] = await Promise.all([
      loadUserReputationMap(this.db, [userId]),
      this.db
        .select({ id: reviews.id })
        .from(reviews)
        .where(eq(reviews.revieweeId, userId))
        .orderBy(desc(reviews.createdAt))
        .limit(50),
      this.db
        .select({ id: reviews.id })
        .from(reviews)
        .where(eq(reviews.reviewerId, userId))
        .orderBy(desc(reviews.createdAt))
        .limit(50),
    ]);

    const allIds = [...receivedRows.map((r) => r.id), ...givenRows.map((r) => r.id)];
    const hydrated = await this.hydrateReviewsByIds(this.db, allIds);
    const byId = new Map(hydrated.map((item) => [item.id, item]));
    const stats = statsMap.get(userId) ?? { averageRating: null, reviewsCount: 0 };

    return {
      averageRating: stats.averageRating,
      reviewsCount: stats.reviewsCount,
      received: receivedRows
        .map((r) => byId.get(r.id))
        .filter((item): item is ReviewItemDto => item !== undefined),
      given: givenRows
        .map((r) => byId.get(r.id))
        .filter((item): item is ReviewItemDto => item !== undefined),
    };
  }

  private async hydrateReviewsByIds(db: DbExecutor, reviewIds: string[]): Promise<ReviewItemDto[]> {
    const uniqueIds = [...new Set(reviewIds)];
    if (uniqueIds.length === 0) {
      return [];
    }

    const rows = await db.select().from(reviews).where(inArray(reviews.id, uniqueIds));
    if (rows.length === 0) {
      return [];
    }

    const userIds = [...new Set(rows.flatMap((r) => [r.reviewerId, r.revieweeId]))];
    const gigIds = [
      ...new Set(rows.filter((r) => r.sourceType === 'GIG' && r.gigId).map((r) => r.gigId!)),
    ];
    const directIds = [
      ...new Set(
        rows
          .filter((r) => r.sourceType === 'DIRECT_REQUEST' && r.directRequestId)
          .map((r) => r.directRequestId!),
      ),
    ];

    const [profileRows, gigAppRows, directInstRows] = await Promise.all([
      db
        .select({
          userId: musicianProfiles.userId,
          displayName: musicianProfiles.displayName,
          avatarUrl: musicianProfiles.avatarUrl,
        })
        .from(musicianProfiles)
        .where(inArray(musicianProfiles.userId, userIds)),
      gigIds.length > 0
        ? db
            .select({
              gigId: gigApplications.gigId,
              applicantUserId: gigApplications.applicantUserId,
              instrumentName: instruments.name,
            })
            .from(gigApplications)
            .leftJoin(instruments, eq(gigApplications.matchedInstrumentId, instruments.id))
            .where(
              and(inArray(gigApplications.gigId, gigIds), eq(gigApplications.status, 'ACCEPTED')),
            )
        : Promise.resolve([]),
      directIds.length > 0
        ? db
            .select({
              directRequestId: directRequests.id,
              instrumentName: instruments.name,
            })
            .from(directRequests)
            .innerJoin(instruments, eq(directRequests.instrumentId, instruments.id))
            .where(inArray(directRequests.id, directIds))
        : Promise.resolve([]),
    ]);

    const profileMap = new Map(profileRows.map((p) => [p.userId, p]));
    const gigInstrumentByPair = new Map<string, string>();
    const gigAnyInstrument = new Map<string, string>();
    for (const g of gigAppRows) {
      if (g.instrumentName) {
        gigInstrumentByPair.set(`${g.gigId}:${g.applicantUserId}`, g.instrumentName);
        if (!gigAnyInstrument.has(g.gigId)) {
          gigAnyInstrument.set(g.gigId, g.instrumentName);
        }
      }
    }
    const directInstrumentById = new Map(
      directInstRows.map((d) => [d.directRequestId, d.instrumentName]),
    );

    return rows.map((row) => {
      const reviewerProf = profileMap.get(row.reviewerId);
      const revieweeProf = profileMap.get(row.revieweeId);

      let instrumentName: string | null = null;
      if (row.sourceType === 'GIG' && row.gigId) {
        instrumentName =
          gigInstrumentByPair.get(`${row.gigId}:${row.revieweeId}`) ??
          gigInstrumentByPair.get(`${row.gigId}:${row.reviewerId}`) ??
          gigAnyInstrument.get(row.gigId) ??
          null;
      } else if (row.sourceType === 'DIRECT_REQUEST' && row.directRequestId) {
        instrumentName = directInstrumentById.get(row.directRequestId) ?? null;
      }

      return {
        id: row.id,
        sourceType: row.sourceType,
        gigId: row.gigId,
        directRequestId: row.directRequestId,
        rating: row.rating,
        tags: normalizeTags(row.tags),
        comment: row.comment,
        contextLabel: buildContextLabel(row.sourceType, instrumentName),
        createdAt: row.createdAt.toISOString(),
        reviewer: {
          userId: row.reviewerId,
          displayName: reviewerProf?.displayName ?? 'Músico',
          avatarUrl: reviewerProf?.avatarUrl ?? null,
        },
        reviewee: {
          userId: row.revieweeId,
          displayName: revieweeProf?.displayName ?? 'Músico',
          avatarUrl: revieweeProf?.avatarUrl ?? null,
        },
      };
    });
  }
}
