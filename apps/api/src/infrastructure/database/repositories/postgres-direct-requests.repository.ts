import {
  ERROR_CODES,
  type CreateDirectRequest,
  type DirectRequestDto,
  type ListDirectRequestsQuery,
} from '@hueso/shared';
import { and, desc, eq, gt, inArray, lt, ne, sql, type SQL } from 'drizzle-orm';
import { AppError } from '../../../domain/errors/app-error.js';
import type { DirectRequestsRepository } from '../../../domain/ports/direct-requests.repository.port.js';
import type { PaginatedResult } from '../../../domain/ports/gigs.repository.port.js';
import { buildGigTimeWindow } from '../../../domain/services/timezone.js';
import { buildDirectRequestWhatsappHandoff } from '../../../domain/services/whatsapp-handoff.js';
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
  reviews,
  states,
  users,
} from '../schema/index.js';
import {
  mapGenreRow,
  mapInstrumentRow,
  mapMunicipalityRow,
  mapStateRow,
  type DbExecutor,
} from './repository-helpers.js';

export class PostgresDirectRequestsRepository implements DirectRequestsRepository {
  constructor(private readonly db: AppDatabase) {}

  public async createDirectRequest(params: {
    requesterId: string;
    input: CreateDirectRequest;
  }): Promise<DirectRequestDto> {
    const { requesterId, input } = params;

    if (requesterId === input.musicianId) {
      throw new AppError({
        code: ERROR_CODES.CANNOT_REQUEST_SELF,
        statusCode: 400,
        message: 'No puedes enviarte una solicitud directa a ti mismo.',
      });
    }

    const createdId = await this.db.transaction(async (tx) => {
      const [requesterProfile] = await tx
        .select()
        .from(musicianProfiles)
        .where(eq(musicianProfiles.userId, requesterId))
        .limit(1);

      if (!requesterProfile) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'No encontramos tu perfil de usuario.',
        });
      }

      if (!requesterProfile.whatsappPhone) {
        throw new AppError({
          code: ERROR_CODES.WHATSAPP_PHONE_REQUIRED,
          statusCode: 422,
          message: 'Agrega tu número de WhatsApp en tu perfil antes de enviar una solicitud.',
        });
      }

      const [targetMusician] = await tx
        .select({
          profileId: musicianProfiles.id,
          userId: musicianProfiles.userId,
        })
        .from(musicianProfiles)
        .innerJoin(users, eq(musicianProfiles.userId, users.id))
        .where(and(eq(musicianProfiles.userId, input.musicianId), eq(users.isActive, true)))
        .limit(1);

      if (!targetMusician) {
        throw new AppError({
          code: ERROR_CODES.MUSICIAN_NOT_FOUND,
          statusCode: 404,
          message: 'El músico seleccionado no existe o ya no está activo.',
        });
      }

      const [muniRow] = await tx
        .select({
          municipality: municipalities,
          state: states,
        })
        .from(municipalities)
        .innerJoin(states, eq(municipalities.stateId, states.id))
        .where(eq(municipalities.id, input.municipalityId))
        .limit(1);

      if (!muniRow) {
        throw new AppError({
          code: ERROR_CODES.VALIDATION_ERROR,
          statusCode: 400,
          message: 'El municipio seleccionado no existe.',
          details: [{ field: 'municipalityId', message: 'Municipio inválido' }],
        });
      }

      const [instRow] = await tx
        .select({ id: instruments.id })
        .from(instruments)
        .where(eq(instruments.id, input.instrumentId))
        .limit(1);

      if (!instRow) {
        throw new AppError({
          code: ERROR_CODES.VALIDATION_ERROR,
          statusCode: 400,
          message: 'El instrumento seleccionado no existe.',
          details: [{ field: 'instrumentId', message: 'Instrumento inválido' }],
        });
      }

      if (input.genreId !== undefined && input.genreId !== null) {
        const [genreRow] = await tx
          .select({ id: genres.id })
          .from(genres)
          .where(eq(genres.id, input.genreId))
          .limit(1);

        if (!genreRow) {
          throw new AppError({
            code: ERROR_CODES.VALIDATION_ERROR,
            statusCode: 400,
            message: 'El género musical seleccionado no existe.',
            details: [{ field: 'genreId', message: 'Género inválido' }],
          });
        }
      }

      const { startsAt, endsAt } = buildGigTimeWindow(
        input.eventDate,
        input.startTime,
        input.endTime,
        muniRow.state.ianaTimezone,
      );

      if (startsAt.getTime() <= Date.now()) {
        throw new AppError({
          code: ERROR_CODES.EVENT_IN_PAST,
          statusCode: 400,
          message: 'La fecha y hora del evento deben estar en el futuro.',
          details: [{ field: 'eventDate', message: 'Selecciona una fecha futura' }],
        });
      }

      const hasConflict = await this.hasMusicianConflict(tx, {
        musicianUserId: targetMusician.userId,
        musicianProfileId: targetMusician.profileId,
        startsAt,
        endsAt,
      });

      if (hasConflict) {
        throw new AppError({
          code: ERROR_CODES.MUSICIAN_SCHEDULE_CONFLICT,
          statusCode: 409,
          message: 'El músico ya tiene un compromiso confirmado o bloqueo en ese horario.',
        });
      }

      const [created] = await tx
        .insert(directRequests)
        .values({
          requesterId,
          musicianId: targetMusician.userId,
          municipalityId: input.municipalityId,
          zoneDetail: input.zoneDetail ?? null,
          instrumentId: input.instrumentId,
          genreId: input.genreId ?? null,
          title: input.title,
          eventDate: input.eventDate,
          startTime: input.startTime,
          endTime: input.endTime,
          startsAt,
          endsAt,
          offeredPayMxn: input.offeredPayMxn,
          dressCode: input.dressCode,
          dressCodeNotes: input.dressCodeNotes ?? null,
          notes: input.notes ?? null,
          status: 'PENDING',
        })
        .returning({ id: directRequests.id });

      if (!created) {
        throw new AppError({
          code: ERROR_CODES.INTERNAL_SERVER_ERROR,
          statusCode: 500,
          message: 'No se pudo enviar la solicitud directa.',
        });
      }

      return created.id;
    });

    const [hydrated] = await this.hydrateByIds(this.db, [createdId], 'SENT');
    if (!hydrated) {
      throw new AppError({
        code: ERROR_CODES.INTERNAL_SERVER_ERROR,
        statusCode: 500,
        message: 'No se pudo cargar la solicitud creada.',
      });
    }
    return hydrated;
  }

  public async listReceivedDirectRequests(params: {
    musicianId: string;
    query: ListDirectRequestsQuery;
  }): Promise<PaginatedResult<DirectRequestDto>> {
    const conditions: SQL[] = [eq(directRequests.musicianId, params.musicianId)];
    if (params.query.status) {
      conditions.push(eq(directRequests.status, params.query.status));
    }
    const whereClause = and(...conditions);

    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(directRequests)
      .where(whereClause);

    const total = countRow?.total ?? 0;
    const offset = (params.query.page - 1) * params.query.pageSize;

    const rows = await this.db
      .select({ id: directRequests.id })
      .from(directRequests)
      .where(whereClause)
      .orderBy(desc(directRequests.createdAt))
      .limit(params.query.pageSize)
      .offset(offset);

    const items = await this.hydrateByIds(
      this.db,
      rows.map((r) => r.id),
      'RECEIVED',
    );
    const byId = new Map(items.map((item) => [item.id, item]));

    return {
      data: rows
        .map((r) => byId.get(r.id))
        .filter((item): item is DirectRequestDto => item !== undefined),
      pagination: {
        page: params.query.page,
        pageSize: params.query.pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / params.query.pageSize),
      },
    };
  }

  public async listSentDirectRequests(params: {
    requesterId: string;
    query: ListDirectRequestsQuery;
  }): Promise<PaginatedResult<DirectRequestDto>> {
    const conditions: SQL[] = [eq(directRequests.requesterId, params.requesterId)];
    if (params.query.status) {
      conditions.push(eq(directRequests.status, params.query.status));
    }
    const whereClause = and(...conditions);

    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(directRequests)
      .where(whereClause);

    const total = countRow?.total ?? 0;
    const offset = (params.query.page - 1) * params.query.pageSize;

    const rows = await this.db
      .select({ id: directRequests.id })
      .from(directRequests)
      .where(whereClause)
      .orderBy(desc(directRequests.createdAt))
      .limit(params.query.pageSize)
      .offset(offset);

    const items = await this.hydrateByIds(
      this.db,
      rows.map((r) => r.id),
      'SENT',
    );
    const byId = new Map(items.map((item) => [item.id, item]));

    return {
      data: rows
        .map((r) => byId.get(r.id))
        .filter((item): item is DirectRequestDto => item !== undefined),
      pagination: {
        page: params.query.page,
        pageSize: params.query.pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / params.query.pageSize),
      },
    };
  }

  public async acceptDirectRequest(params: {
    requestId: string;
    musicianId: string;
    responseNote?: string;
  }): Promise<DirectRequestDto> {
    await this.db.transaction(async (tx) => {
      const now = new Date();

      // Lock musician profile FIRST to prevent concurrent double-booking across gigs & direct requests.
      const [musicianProfile] = await tx
        .select()
        .from(musicianProfiles)
        .where(eq(musicianProfiles.userId, params.musicianId))
        .for('update')
        .limit(1);

      if (!musicianProfile) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'No encontramos tu perfil de músico.',
        });
      }

      const [requestRow] = await tx
        .select()
        .from(directRequests)
        .where(eq(directRequests.id, params.requestId))
        .for('update')
        .limit(1);

      if (!requestRow) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'La solicitud directa no existe.',
        });
      }

      if (requestRow.musicianId !== params.musicianId) {
        throw new AppError({
          code: ERROR_CODES.FORBIDDEN,
          statusCode: 403,
          message: 'Solo el músico destinatario puede aceptar esta solicitud.',
        });
      }

      if (requestRow.status !== 'PENDING') {
        throw new AppError({
          code: ERROR_CODES.INVALID_STATUS_TRANSITION,
          statusCode: 409,
          message: 'Esta solicitud directa ya fue atendida.',
        });
      }

      if (!musicianProfile.whatsappPhone) {
        throw new AppError({
          code: ERROR_CODES.WHATSAPP_PHONE_REQUIRED,
          statusCode: 422,
          message: 'Agrega tu número de WhatsApp en tu perfil antes de aceptar una solicitud.',
        });
      }

      if (requestRow.startsAt.getTime() <= now.getTime()) {
        throw new AppError({
          code: ERROR_CODES.EVENT_IN_PAST,
          statusCode: 400,
          message: 'La fecha y hora de esta solicitud ya pasaron.',
        });
      }

      const hasConflict = await this.hasMusicianConflict(tx, {
        musicianUserId: params.musicianId,
        musicianProfileId: musicianProfile.id,
        startsAt: requestRow.startsAt,
        endsAt: requestRow.endsAt,
        excludeDirectRequestId: requestRow.id,
      });

      if (hasConflict) {
        throw new AppError({
          code: ERROR_CODES.SCHEDULE_CONFLICT,
          statusCode: 409,
          message: 'Ya tienes otro evento, bloqueo o solicitud confirmada en ese horario.',
        });
      }

      await tx
        .update(directRequests)
        .set({
          status: 'ACCEPTED',
          responseNote: params.responseNote ?? null,
          respondedAt: now,
          updatedAt: now,
        })
        .where(eq(directRequests.id, requestRow.id));
    });

    const [hydrated] = await this.hydrateByIds(this.db, [params.requestId], 'RECEIVED');
    if (!hydrated) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'La solicitud directa no existe.',
      });
    }
    return hydrated;
  }

  public async rejectDirectRequest(params: {
    requestId: string;
    musicianId: string;
    responseNote?: string;
  }): Promise<DirectRequestDto> {
    await this.db.transaction(async (tx) => {
      const now = new Date();
      const [requestRow] = await tx
        .select()
        .from(directRequests)
        .where(eq(directRequests.id, params.requestId))
        .for('update')
        .limit(1);

      if (!requestRow) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'La solicitud directa no existe.',
        });
      }

      if (requestRow.musicianId !== params.musicianId) {
        throw new AppError({
          code: ERROR_CODES.FORBIDDEN,
          statusCode: 403,
          message: 'Solo el músico destinatario puede rechazar esta solicitud.',
        });
      }

      if (requestRow.status !== 'PENDING') {
        throw new AppError({
          code: ERROR_CODES.INVALID_STATUS_TRANSITION,
          statusCode: 409,
          message: 'Esta solicitud directa ya fue atendida.',
        });
      }

      await tx
        .update(directRequests)
        .set({
          status: 'REJECTED',
          responseNote: params.responseNote ?? null,
          respondedAt: now,
          updatedAt: now,
        })
        .where(eq(directRequests.id, requestRow.id));
    });

    const [hydrated] = await this.hydrateByIds(this.db, [params.requestId], 'RECEIVED');
    if (!hydrated) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'La solicitud directa no existe.',
      });
    }
    return hydrated;
  }

  public async cancelDirectRequest(params: {
    requestId: string;
    requesterId: string;
  }): Promise<DirectRequestDto> {
    await this.db.transaction(async (tx) => {
      const now = new Date();
      const [requestRow] = await tx
        .select()
        .from(directRequests)
        .where(eq(directRequests.id, params.requestId))
        .for('update')
        .limit(1);

      if (!requestRow) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'La solicitud directa no existe.',
        });
      }

      if (requestRow.requesterId !== params.requesterId) {
        throw new AppError({
          code: ERROR_CODES.FORBIDDEN,
          statusCode: 403,
          message: 'Solo quien envió la solicitud puede cancelarla.',
        });
      }

      if (requestRow.status !== 'PENDING' && requestRow.status !== 'ACCEPTED') {
        throw new AppError({
          code: ERROR_CODES.INVALID_STATUS_TRANSITION,
          statusCode: 409,
          message: 'Esta solicitud ya no se puede cancelar.',
        });
      }

      if (requestRow.status === 'ACCEPTED' && requestRow.startsAt.getTime() <= now.getTime()) {
        throw new AppError({
          code: ERROR_CODES.INVALID_STATUS_TRANSITION,
          statusCode: 409,
          message: 'No puedes cancelar una solicitud aceptada una vez iniciado el evento.',
        });
      }

      await tx
        .update(directRequests)
        .set({
          status: 'CANCELLED',
          updatedAt: now,
        })
        .where(eq(directRequests.id, requestRow.id));
    });

    const [hydrated] = await this.hydrateByIds(this.db, [params.requestId], 'SENT');
    if (!hydrated) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'La solicitud directa no existe.',
      });
    }
    return hydrated;
  }

  private async hasMusicianConflict(
    tx: DbExecutor,
    params: {
      musicianUserId: string;
      musicianProfileId: string;
      startsAt: Date;
      endsAt: Date;
      excludeDirectRequestId?: string;
    },
  ): Promise<boolean> {
    const [blockedConflict] = await tx
      .select({ id: profileBlockedDates.id })
      .from(profileBlockedDates)
      .where(
        and(
          eq(profileBlockedDates.profileId, params.musicianProfileId),
          lt(profileBlockedDates.startsAt, params.endsAt),
          gt(profileBlockedDates.endsAt, params.startsAt),
        ),
      )
      .limit(1);

    if (blockedConflict) {
      return true;
    }

    const [gigConflict] = await tx
      .select({ id: gigApplications.id })
      .from(gigApplications)
      .innerJoin(gigs, eq(gigApplications.gigId, gigs.id))
      .where(
        and(
          eq(gigApplications.applicantUserId, params.musicianUserId),
          eq(gigApplications.status, 'ACCEPTED'),
          ne(gigs.status, 'CANCELLED'),
          lt(gigs.startsAt, params.endsAt),
          gt(gigs.endsAt, params.startsAt),
        ),
      )
      .limit(1);

    if (gigConflict) {
      return true;
    }

    const directConditions: SQL[] = [
      eq(directRequests.musicianId, params.musicianUserId),
      eq(directRequests.status, 'ACCEPTED'),
      lt(directRequests.startsAt, params.endsAt),
      gt(directRequests.endsAt, params.startsAt),
    ];
    if (params.excludeDirectRequestId) {
      directConditions.push(ne(directRequests.id, params.excludeDirectRequestId));
    }

    const [directConflict] = await tx
      .select({ id: directRequests.id })
      .from(directRequests)
      .where(and(...directConditions))
      .limit(1);

    return Boolean(directConflict);
  }

  private async hydrateByIds(
    db: DbExecutor,
    requestIds: string[],
    perspective: 'RECEIVED' | 'SENT',
  ): Promise<DirectRequestDto[]> {
    if (requestIds.length === 0) {
      return [];
    }

    const rows = await db
      .select({
        req: directRequests,
        municipality: municipalities,
        state: states,
        instrument: instruments,
        genre: genres,
      })
      .from(directRequests)
      .innerJoin(municipalities, eq(directRequests.municipalityId, municipalities.id))
      .innerJoin(states, eq(municipalities.stateId, states.id))
      .innerJoin(instruments, eq(directRequests.instrumentId, instruments.id))
      .leftJoin(genres, eq(directRequests.genreId, genres.id))
      .where(inArray(directRequests.id, requestIds));

    const userIds = [...new Set(rows.flatMap((r) => [r.req.requesterId, r.req.musicianId]))];
    const [profileRows, reviewRows] = await Promise.all([
      userIds.length > 0
        ? db
            .select({
              profile: musicianProfiles,
              municipality: municipalities,
              state: states,
            })
            .from(musicianProfiles)
            .leftJoin(municipalities, eq(musicianProfiles.municipalityId, municipalities.id))
            .leftJoin(states, eq(municipalities.stateId, states.id))
            .where(inArray(musicianProfiles.userId, userIds))
        : Promise.resolve([]),
      db
        .select({
          directRequestId: reviews.directRequestId,
          reviewerId: reviews.reviewerId,
          revieweeId: reviews.revieweeId,
        })
        .from(reviews)
        .where(
          and(
            eq(reviews.sourceType, 'DIRECT_REQUEST'),
            inArray(reviews.directRequestId, requestIds),
          ),
        ),
    ]);

    const profileByUserId = new Map(profileRows.map((p) => [p.profile.userId, p]));
    const reviewedKeys = new Set(
      reviewRows.map((r) => `${r.directRequestId}:${r.reviewerId}:${r.revieweeId}`),
    );
    const nowMs = Date.now();

    return rows.map((row) => {
      const requesterRow = profileByUserId.get(row.req.requesterId);
      const musicianRow = profileByUserId.get(row.req.musicianId);
      const counterpartyRow = perspective === 'RECEIVED' ? requesterRow : musicianRow;

      const requesterName = requesterRow?.profile.displayName ?? 'Organizador';
      const musicianName = musicianRow?.profile.displayName ?? 'Músico';
      const targetPhone =
        perspective === 'RECEIVED'
          ? (requesterRow?.profile.whatsappPhone ?? null)
          : (musicianRow?.profile.whatsappPhone ?? null);

      const handoff =
        row.req.status === 'ACCEPTED' && targetPhone
          ? buildDirectRequestWhatsappHandoff({
              direction:
                perspective === 'RECEIVED' ? 'MUSICIAN_TO_REQUESTER' : 'REQUESTER_TO_MUSICIAN',
              requesterName,
              musicianName,
              targetPhoneDigits: targetPhone,
              title: row.req.title,
              instrumentName: row.instrument.name,
              eventDate: row.req.eventDate,
              startTime: row.req.startTime,
              municipalityName: row.municipality.name,
            })
          : null;

      const counterpartyLocation =
        counterpartyRow?.municipality && counterpartyRow?.state
          ? {
              municipality: mapMunicipalityRow(counterpartyRow.municipality),
              state: mapStateRow(counterpartyRow.state),
            }
          : null;

      const viewerId = perspective === 'RECEIVED' ? row.req.musicianId : row.req.requesterId;
      const counterpartyId = perspective === 'RECEIVED' ? row.req.requesterId : row.req.musicianId;
      const hasReviewed = reviewedKeys.has(`${row.req.id}:${viewerId}:${counterpartyId}`);
      const canReview =
        row.req.status === 'ACCEPTED' && row.req.endsAt.getTime() <= nowMs && !hasReviewed;

      return {
        id: row.req.id,
        requesterId: row.req.requesterId,
        musicianId: row.req.musicianId,
        title: row.req.title,
        municipality: mapMunicipalityRow(row.municipality),
        state: mapStateRow(row.state),
        zoneDetail: row.req.zoneDetail,
        instrument: mapInstrumentRow(row.instrument),
        genre: row.genre ? mapGenreRow(row.genre) : null,
        eventDate: row.req.eventDate,
        startTime: row.req.startTime,
        endTime: row.req.endTime,
        endsNextDay: row.req.endTime < row.req.startTime,
        startsAt: row.req.startsAt.toISOString(),
        endsAt: row.req.endsAt.toISOString(),
        offeredPayMxn: row.req.offeredPayMxn,
        dressCode: row.req.dressCode,
        dressCodeNotes: row.req.dressCodeNotes,
        notes: row.req.notes,
        responseNote: row.req.responseNote,
        status: row.req.status,
        respondedAt: row.req.respondedAt ? row.req.respondedAt.toISOString() : null,
        createdAt: row.req.createdAt.toISOString(),
        updatedAt: row.req.updatedAt.toISOString(),
        counterparty: {
          userId: counterpartyId,
          displayName: counterpartyRow?.profile.displayName ?? 'Músico',
          avatarUrl: counterpartyRow?.profile.avatarUrl ?? null,
          isVerified: counterpartyRow?.profile.isVerified ?? false,
          location: counterpartyLocation,
        },
        whatsappHandoff: handoff,
        whatsappHandoffUrl: handoff ? handoff.url : null,
        canReview,
        hasReviewed,
      };
    });
  }
}
