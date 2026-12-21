import {
  ERROR_CODES,
  type CreateGigRequest,
  type GigDetailDto,
  type GigSummaryDto,
  type ListGigsQuery,
  type ListMyGigsQuery,
  type MyGigSummaryDto,
  type UpdateGigRequest,
  type UpdateGigStatusRequest,
} from '@hueso/shared';
import {
  and,
  asc,
  desc,
  eq,
  exists,
  gt,
  gte,
  ilike,
  inArray,
  lt,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { AppError } from '../../../domain/errors/app-error.js';
import type {
  GigsRepository,
  PaginatedResult,
} from '../../../domain/ports/gigs.repository.port.js';
import {
  addOneCalendarDay,
  buildGigTimeWindow,
  formatGigLocalWindow,
  localDateTimeToUtc,
} from '../../../domain/services/timezone.js';
import { buildWhatsappHandoff } from '../../../domain/services/whatsapp-handoff.js';
import type { AppDatabase } from '../client.js';
import {
  genres,
  gigApplications,
  gigGenres,
  gigInstruments,
  gigs,
  instruments,
  municipalities,
  musicianProfiles,
  profileBlockedDates,
  reviews,
  states,
} from '../schema/index.js';
import { expireElapsedOpenGigs, loadGigHydrationExtras, mapGigSummary } from './gig-hydration.js';
import {
  mapInstrumentRow,
  mapMunicipalityRow,
  mapStateRow,
  type DbExecutor,
} from './repository-helpers.js';

export class PostgresGigsRepository implements GigsRepository {
  constructor(private readonly db: AppDatabase) {}

  public async createGig(organizerUserId: string, input: CreateGigRequest): Promise<GigDetailDto> {
    const createdGigId = await this.db.transaction(async (tx) => {
      const [organizerProfile] = await tx
        .select()
        .from(musicianProfiles)
        .where(eq(musicianProfiles.userId, organizerUserId))
        .limit(1);

      if (!organizerProfile) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'No encontramos tu perfil de músico.',
        });
      }

      if (!organizerProfile.whatsappPhone) {
        throw new AppError({
          code: ERROR_CODES.WHATSAPP_PHONE_REQUIRED,
          statusCode: 422,
          message: 'Agrega tu número de WhatsApp en tu perfil antes de publicar un hueso.',
        });
      }

      const [locationRow] = await tx
        .select({
          municipality: municipalities,
          state: states,
        })
        .from(municipalities)
        .innerJoin(states, eq(municipalities.stateId, states.id))
        .where(eq(municipalities.id, input.municipalityId))
        .limit(1);

      if (!locationRow) {
        throw new AppError({
          code: ERROR_CODES.VALIDATION_ERROR,
          statusCode: 400,
          message: 'El municipio seleccionado no existe.',
          details: [{ field: 'municipalityId', message: 'Municipio inválido' }],
        });
      }

      const [foundInstruments, foundGenres] = await Promise.all([
        tx
          .select({ id: instruments.id })
          .from(instruments)
          .where(inArray(instruments.id, input.instrumentIds)),
        tx.select({ id: genres.id }).from(genres).where(inArray(genres.id, input.genreIds)),
      ]);

      if (foundInstruments.length !== input.instrumentIds.length) {
        throw new AppError({
          code: ERROR_CODES.VALIDATION_ERROR,
          statusCode: 400,
          message: 'Uno o más instrumentos seleccionados no existen.',
          details: [{ field: 'instrumentIds', message: 'Instrumento inválido' }],
        });
      }

      if (foundGenres.length !== input.genreIds.length) {
        throw new AppError({
          code: ERROR_CODES.VALIDATION_ERROR,
          statusCode: 400,
          message: 'Uno o más géneros seleccionados no existen.',
          details: [{ field: 'genreIds', message: 'Género inválido' }],
        });
      }

      const { startsAt, endsAt } = buildGigTimeWindow(
        input.eventDate,
        input.startTime,
        input.endTime,
        locationRow.state.ianaTimezone,
      );

      if (startsAt.getTime() <= Date.now()) {
        throw new AppError({
          code: ERROR_CODES.VALIDATION_ERROR,
          statusCode: 400,
          message: 'La fecha y hora de inicio deben ser en el futuro.',
          details: [{ field: 'eventDate', message: 'El evento debe iniciar en el futuro' }],
        });
      }

      const [created] = await tx
        .insert(gigs)
        .values({
          organizerUserId,
          municipalityId: input.municipalityId,
          title: input.title,
          zoneDetail: input.zoneDetail ?? null,
          startsAt,
          endsAt,
          estimatedPayMxn: input.estimatedPayMxn,
          dressCode: input.dressCode,
          dressCodeNotes: input.dressCodeNotes ?? null,
          slotsNeeded: input.slotsNeeded,
          isUrgent: input.isUrgent,
          priorityTier: 'FREE',
          boostExpiresAt: null,
          status: 'OPEN',
          notes: input.notes ?? null,
        })
        .returning({ id: gigs.id });

      if (!created) {
        throw new AppError({
          code: ERROR_CODES.INTERNAL_SERVER_ERROR,
          statusCode: 500,
          message: 'No se pudo publicar el hueso.',
        });
      }

      const primaryInstrumentId = input.primaryInstrumentId ?? input.instrumentIds[0];

      await tx.insert(gigInstruments).values(
        input.instrumentIds.map((instrumentId) => ({
          gigId: created.id,
          instrumentId,
          isPrimary: instrumentId === primaryInstrumentId,
        })),
      );

      await tx.insert(gigGenres).values(
        input.genreIds.map((genreId) => ({
          gigId: created.id,
          genreId,
        })),
      );

      return created.id;
    });

    const detail = await this.findGigDetailById(createdGigId, organizerUserId);
    if (!detail) {
      throw new AppError({
        code: ERROR_CODES.INTERNAL_SERVER_ERROR,
        statusCode: 500,
        message: 'No se pudo cargar el hueso recién publicado.',
      });
    }
    return detail;
  }

  public async listOpenGigs(
    query: ListGigsQuery,
    viewerUserId?: string,
  ): Promise<PaginatedResult<GigSummaryDto>> {
    const now = new Date();
    await expireElapsedOpenGigs(this.db, now);

    const conditions: SQL[] = [eq(gigs.status, 'OPEN'), gt(gigs.startsAt, now)];

    if (query.municipalityId !== undefined) {
      conditions.push(eq(gigs.municipalityId, query.municipalityId));
    }
    if (query.stateId !== undefined) {
      conditions.push(eq(municipalities.stateId, query.stateId));
    }
    if (query.urgentOnly) {
      conditions.push(eq(gigs.isUrgent, true));
    }
    if (query.instrumentId !== undefined) {
      const instrumentId = query.instrumentId;
      conditions.push(
        exists(
          this.db
            .select({ one: sql`1` })
            .from(gigInstruments)
            .where(
              and(eq(gigInstruments.gigId, gigs.id), eq(gigInstruments.instrumentId, instrumentId)),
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
            .from(gigGenres)
            .where(and(eq(gigGenres.gigId, gigs.id), eq(gigGenres.genreId, genreId))),
        ),
      );
    }
    if (query.dateFrom) {
      const fromUtc = localDateTimeToUtc(query.dateFrom, '00:00', 'America/Mexico_City');
      conditions.push(gte(gigs.startsAt, fromUtc));
    }
    if (query.dateTo) {
      const nextDay = addOneCalendarDay(query.dateTo);
      const toExclusiveUtc = localDateTimeToUtc(nextDay, '00:00', 'America/Mexico_City');
      conditions.push(lt(gigs.startsAt, toExclusiveUtc));
    }
    if (query.search) {
      const pattern = `%${query.search}%`;
      const searchCond = or(
        ilike(gigs.title, pattern),
        ilike(gigs.zoneDetail, pattern),
        ilike(gigs.notes, pattern),
        ilike(municipalities.name, pattern),
      );
      if (searchCond) {
        conditions.push(searchCond);
      }
    }

    const whereClause = and(...conditions);

    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(gigs)
      .innerJoin(municipalities, eq(gigs.municipalityId, municipalities.id))
      .where(whereClause);

    const total = countRow?.total ?? 0;
    const offset = (query.page - 1) * query.pageSize;

    const rows = await this.db
      .select({
        gig: gigs,
        municipality: municipalities,
        state: states,
        organizerProfile: musicianProfiles,
      })
      .from(gigs)
      .innerJoin(municipalities, eq(gigs.municipalityId, municipalities.id))
      .innerJoin(states, eq(municipalities.stateId, states.id))
      .innerJoin(musicianProfiles, eq(musicianProfiles.userId, gigs.organizerUserId))
      .where(whereClause)
      .orderBy(
        desc(gigs.isUrgent),
        desc(gigs.priorityTier),
        asc(gigs.startsAt),
        desc(gigs.createdAt),
      )
      .limit(query.pageSize)
      .offset(offset);

    const extras = await loadGigHydrationExtras(
      this.db,
      rows.map((r) => r.gig.id),
      viewerUserId,
      rows.map((r) => r.organizerProfile.userId),
    );

    return {
      data: rows.map((row) => mapGigSummary(row, extras, Boolean(viewerUserId))),
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
      },
    };
  }

  public async listMyGigs(
    organizerUserId: string,
    query: ListMyGigsQuery,
  ): Promise<PaginatedResult<MyGigSummaryDto>> {
    await expireElapsedOpenGigs(this.db);

    const conditions: SQL[] = [eq(gigs.organizerUserId, organizerUserId)];
    if (query.status) {
      conditions.push(eq(gigs.status, query.status));
    }
    const whereClause = and(...conditions);

    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(gigs)
      .where(whereClause);

    const total = countRow?.total ?? 0;
    const offset = (query.page - 1) * query.pageSize;

    const rows = await this.db
      .select({
        gig: gigs,
        municipality: municipalities,
        state: states,
        organizerProfile: musicianProfiles,
      })
      .from(gigs)
      .innerJoin(municipalities, eq(gigs.municipalityId, municipalities.id))
      .innerJoin(states, eq(municipalities.stateId, states.id))
      .innerJoin(musicianProfiles, eq(musicianProfiles.userId, gigs.organizerUserId))
      .where(whereClause)
      .orderBy(desc(gigs.createdAt))
      .limit(query.pageSize)
      .offset(offset);

    const extras = await loadGigHydrationExtras(
      this.db,
      rows.map((r) => r.gig.id),
      undefined,
      rows.map((r) => r.organizerProfile.userId),
    );

    return {
      data: rows.map((row) => ({
        ...mapGigSummary(row, extras, false),
        pendingCount: extras.pendingCountByGig.get(row.gig.id) ?? 0,
      })),
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
      },
    };
  }

  public async findGigDetailById(
    gigId: string,
    viewerUserId?: string,
  ): Promise<GigDetailDto | null> {
    await expireElapsedOpenGigs(this.db);
    return this.fetchGigDetail(this.db, gigId, viewerUserId);
  }

  public async updateGig(params: {
    gigId: string;
    organizerUserId: string;
    input: UpdateGigRequest;
  }): Promise<GigDetailDto> {
    const { gigId, organizerUserId, input } = params;

    await this.db.transaction(async (tx) => {
      const now = new Date();
      const [gig] = await tx.select().from(gigs).where(eq(gigs.id, gigId)).for('update').limit(1);

      if (!gig) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'El hueso no existe.',
        });
      }

      if (gig.organizerUserId !== organizerUserId) {
        throw new AppError({
          code: ERROR_CODES.FORBIDDEN,
          statusCode: 403,
          message: 'Solo el organizador puede editar este hueso.',
        });
      }

      let currentStatus = gig.status;
      if (currentStatus === 'OPEN' && gig.startsAt.getTime() <= now.getTime()) {
        currentStatus = 'EXPIRED';
        await tx.update(gigs).set({ status: 'EXPIRED', updatedAt: now }).where(eq(gigs.id, gig.id));
      }

      if (currentStatus !== 'OPEN') {
        throw new AppError({
          code: ERROR_CODES.GIG_NOT_OPEN,
          statusCode: 409,
          message: 'Solo puedes editar un hueso mientras esté abierto.',
        });
      }

      const [currentLocation] = await tx
        .select({
          municipality: municipalities,
          state: states,
        })
        .from(municipalities)
        .innerJoin(states, eq(municipalities.stateId, states.id))
        .where(eq(municipalities.id, gig.municipalityId))
        .limit(1);

      if (!currentLocation) {
        throw new AppError({
          code: ERROR_CODES.INTERNAL_SERVER_ERROR,
          statusCode: 500,
          message: 'No pudimos resolver la ubicación actual del hueso.',
        });
      }

      const currentLocalWindow = formatGigLocalWindow(
        gig.startsAt,
        gig.endsAt,
        currentLocation.state.ianaTimezone,
      );

      const acceptedCount = await tx.$count(
        gigApplications,
        and(eq(gigApplications.gigId, gig.id), eq(gigApplications.status, 'ACCEPTED')),
      );

      const nextMunicipalityId = input.municipalityId ?? gig.municipalityId;
      const nextEventDate = input.eventDate ?? currentLocalWindow.eventDate;
      const nextStartTime = input.startTime ?? currentLocalWindow.startTime;
      const nextEndTime = input.endTime ?? currentLocalWindow.endTime;

      const scheduleOrLocationChanged =
        nextMunicipalityId !== gig.municipalityId ||
        nextEventDate !== currentLocalWindow.eventDate ||
        nextStartTime !== currentLocalWindow.startTime ||
        nextEndTime !== currentLocalWindow.endTime;

      if (acceptedCount > 0) {
        if (scheduleOrLocationChanged) {
          throw new AppError({
            code: ERROR_CODES.CANNOT_RESCHEDULE_WITH_ACCEPTED_APPLICANTS,
            statusCode: 409,
            message:
              'No puedes cambiar la fecha, horario o municipio porque ya hay músicos confirmados.',
          });
        }
        if (input.slotsNeeded !== undefined && input.slotsNeeded < acceptedCount) {
          throw new AppError({
            code: ERROR_CODES.SLOTS_BELOW_ACCEPTED_COUNT,
            statusCode: 409,
            message: `Las vacantes no pueden ser menores a ${acceptedCount} porque ya hay músicos confirmados.`,
          });
        }
      }

      let nextStartsAt = gig.startsAt;
      let nextEndsAt = gig.endsAt;

      if (scheduleOrLocationChanged) {
        const [targetLocation] = await tx
          .select({
            municipality: municipalities,
            state: states,
          })
          .from(municipalities)
          .innerJoin(states, eq(municipalities.stateId, states.id))
          .where(eq(municipalities.id, nextMunicipalityId))
          .limit(1);

        if (!targetLocation) {
          throw new AppError({
            code: ERROR_CODES.VALIDATION_ERROR,
            statusCode: 400,
            message: 'El municipio seleccionado no existe.',
            details: [{ field: 'municipalityId', message: 'Municipio inválido' }],
          });
        }

        const window = buildGigTimeWindow(
          nextEventDate,
          nextStartTime,
          nextEndTime,
          targetLocation.state.ianaTimezone,
        );
        if (window.startsAt.getTime() <= now.getTime()) {
          throw new AppError({
            code: ERROR_CODES.VALIDATION_ERROR,
            statusCode: 400,
            message: 'La fecha y hora de inicio deben ser en el futuro.',
            details: [{ field: 'eventDate', message: 'El evento debe iniciar en el futuro' }],
          });
        }
        nextStartsAt = window.startsAt;
        nextEndsAt = window.endsAt;
      }

      if (input.instrumentIds !== undefined || input.primaryInstrumentId !== undefined) {
        const currentInstRows = await tx
          .select({
            instrumentId: gigInstruments.instrumentId,
            isPrimary: gigInstruments.isPrimary,
          })
          .from(gigInstruments)
          .where(eq(gigInstruments.gigId, gig.id));

        const effectiveInstrumentIds =
          input.instrumentIds ?? currentInstRows.map((row) => row.instrumentId);

        if (input.instrumentIds !== undefined) {
          const foundInstruments = await tx
            .select({ id: instruments.id })
            .from(instruments)
            .where(inArray(instruments.id, input.instrumentIds));
          if (foundInstruments.length !== input.instrumentIds.length) {
            throw new AppError({
              code: ERROR_CODES.VALIDATION_ERROR,
              statusCode: 400,
              message: 'Uno o más instrumentos seleccionados no existen.',
              details: [{ field: 'instrumentIds', message: 'Instrumento inválido' }],
            });
          }
        }

        let resolvedPrimaryId: number | undefined;
        if (input.primaryInstrumentId !== undefined) {
          if (input.primaryInstrumentId === null) {
            resolvedPrimaryId = effectiveInstrumentIds[0];
          } else {
            if (!effectiveInstrumentIds.includes(input.primaryInstrumentId)) {
              throw new AppError({
                code: ERROR_CODES.VALIDATION_ERROR,
                statusCode: 400,
                message:
                  'El instrumento principal debe estar en la lista de instrumentos requeridos.',
                details: [
                  { field: 'primaryInstrumentId', message: 'Instrumento principal inválido' },
                ],
              });
            }
            resolvedPrimaryId = input.primaryInstrumentId;
          }
        } else {
          const previousPrimary = currentInstRows.find((r) => r.isPrimary)?.instrumentId;
          resolvedPrimaryId =
            previousPrimary && effectiveInstrumentIds.includes(previousPrimary)
              ? previousPrimary
              : effectiveInstrumentIds[0];
        }

        await tx.delete(gigInstruments).where(eq(gigInstruments.gigId, gig.id));
        if (effectiveInstrumentIds.length > 0) {
          await tx.insert(gigInstruments).values(
            effectiveInstrumentIds.map((instrumentId) => ({
              gigId: gig.id,
              instrumentId,
              isPrimary: instrumentId === resolvedPrimaryId,
            })),
          );
        }
      }

      if (input.genreIds !== undefined) {
        const foundGenres = await tx
          .select({ id: genres.id })
          .from(genres)
          .where(inArray(genres.id, input.genreIds));
        if (foundGenres.length !== input.genreIds.length) {
          throw new AppError({
            code: ERROR_CODES.VALIDATION_ERROR,
            statusCode: 400,
            message: 'Uno o más géneros seleccionados no existen.',
            details: [{ field: 'genreIds', message: 'Género inválido' }],
          });
        }
        await tx.delete(gigGenres).where(eq(gigGenres.gigId, gig.id));
        await tx.insert(gigGenres).values(
          input.genreIds.map((genreId) => ({
            gigId: gig.id,
            genreId,
          })),
        );
      }

      const nextSlotsNeeded = input.slotsNeeded ?? gig.slotsNeeded;
      const nextStatus = acceptedCount > 0 && nextSlotsNeeded === acceptedCount ? 'FILLED' : 'OPEN';

      await tx
        .update(gigs)
        .set({
          title: input.title ?? gig.title,
          municipalityId: nextMunicipalityId,
          zoneDetail: input.zoneDetail !== undefined ? input.zoneDetail : gig.zoneDetail,
          startsAt: nextStartsAt,
          endsAt: nextEndsAt,
          estimatedPayMxn: input.estimatedPayMxn ?? gig.estimatedPayMxn,
          dressCode: input.dressCode ?? gig.dressCode,
          dressCodeNotes:
            input.dressCodeNotes !== undefined ? input.dressCodeNotes : gig.dressCodeNotes,
          slotsNeeded: nextSlotsNeeded,
          isUrgent: input.isUrgent ?? gig.isUrgent,
          notes: input.notes !== undefined ? input.notes : gig.notes,
          status: nextStatus,
          updatedAt: now,
        })
        .where(eq(gigs.id, gig.id));

      if (nextStatus === 'FILLED') {
        await tx
          .update(gigApplications)
          .set({ status: 'REJECTED', decidedAt: now, updatedAt: now })
          .where(and(eq(gigApplications.gigId, gig.id), eq(gigApplications.status, 'PENDING')));
      }
    });

    const updated = await this.findGigDetailById(gigId, organizerUserId);
    if (!updated) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'El hueso no existe.',
      });
    }
    return updated;
  }

  public async updateGigStatus(params: {
    gigId: string;
    organizerUserId: string;
    status: UpdateGigStatusRequest['status'];
  }): Promise<GigDetailDto> {
    await this.db.transaction(async (tx) => {
      const now = new Date();
      const [gig] = await tx
        .select()
        .from(gigs)
        .where(eq(gigs.id, params.gigId))
        .for('update')
        .limit(1);

      if (!gig) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'El hueso no existe.',
        });
      }

      if (gig.organizerUserId !== params.organizerUserId) {
        throw new AppError({
          code: ERROR_CODES.FORBIDDEN,
          statusCode: 403,
          message: 'Solo el organizador puede cambiar el estado de este hueso.',
        });
      }

      let currentStatus = gig.status;
      if (currentStatus === 'OPEN' && gig.startsAt.getTime() <= now.getTime()) {
        currentStatus = 'EXPIRED';
        await tx.update(gigs).set({ status: 'EXPIRED', updatedAt: now }).where(eq(gigs.id, gig.id));
      }

      if (currentStatus === 'CANCELLED' || currentStatus === 'EXPIRED') {
        throw new AppError({
          code: ERROR_CODES.INVALID_STATUS_TRANSITION,
          statusCode: 409,
          message: 'No puedes cambiar el estado de un hueso cancelado o vencido.',
        });
      }

      if (currentStatus === params.status) {
        return;
      }

      if (params.status === 'OPEN') {
        if (currentStatus !== 'FILLED' || gig.startsAt.getTime() <= now.getTime()) {
          throw new AppError({
            code: ERROR_CODES.INVALID_STATUS_TRANSITION,
            statusCode: 409,
            message: 'Solo puedes reabrir un hueso cubierto cuya fecha aún sea futura.',
          });
        }

        const acceptedCount = await tx.$count(
          gigApplications,
          and(eq(gigApplications.gigId, gig.id), eq(gigApplications.status, 'ACCEPTED')),
        );
        if (acceptedCount >= gig.slotsNeeded) {
          throw new AppError({
            code: ERROR_CODES.INVALID_STATUS_TRANSITION,
            statusCode: 409,
            message:
              'Todas las vacantes de este hueso siguen confirmadas. Da de baja a un músico primero.',
          });
        }
      }

      await tx
        .update(gigs)
        .set({ status: params.status, updatedAt: now })
        .where(eq(gigs.id, gig.id));

      if (params.status === 'CANCELLED') {
        await tx
          .update(gigApplications)
          .set({ status: 'REJECTED', decidedAt: now, updatedAt: now })
          .where(and(eq(gigApplications.gigId, gig.id), eq(gigApplications.status, 'PENDING')));

        await tx
          .delete(profileBlockedDates)
          .where(
            and(
              eq(profileBlockedDates.gigId, gig.id),
              eq(profileBlockedDates.source, 'GIG_ACCEPTED'),
            ),
          );
      }
    });

    const updated = await this.findGigDetailById(params.gigId, params.organizerUserId);
    if (!updated) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'El hueso no existe.',
      });
    }
    return updated;
  }

  private async fetchGigDetail(
    db: DbExecutor,
    gigId: string,
    viewerUserId?: string,
  ): Promise<GigDetailDto | null> {
    const [row] = await db
      .select({
        gig: gigs,
        municipality: municipalities,
        state: states,
        organizerProfile: musicianProfiles,
      })
      .from(gigs)
      .innerJoin(municipalities, eq(gigs.municipalityId, municipalities.id))
      .innerJoin(states, eq(municipalities.stateId, states.id))
      .innerJoin(musicianProfiles, eq(musicianProfiles.userId, gigs.organizerUserId))
      .where(eq(gigs.id, gigId))
      .limit(1);

    if (!row) {
      return null;
    }

    const extras = await loadGigHydrationExtras(db, [row.gig.id], viewerUserId, [
      row.organizerProfile.userId,
    ]);
    const summary = mapGigSummary(row, extras, Boolean(viewerUserId));

    let viewerContext: GigDetailDto['viewerContext'];
    if (viewerUserId) {
      const isOwner = row.gig.organizerUserId === viewerUserId;
      const [viewerApp] = await db
        .select({
          app: gigApplications,
          matchedInstrument: instruments,
          applicantProfile: musicianProfiles,
        })
        .from(gigApplications)
        .innerJoin(musicianProfiles, eq(musicianProfiles.userId, gigApplications.applicantUserId))
        .leftJoin(instruments, eq(gigApplications.matchedInstrumentId, instruments.id))
        .where(
          and(
            eq(gigApplications.gigId, row.gig.id),
            eq(gigApplications.applicantUserId, viewerUserId),
          ),
        )
        .limit(1);

      const localWindow = formatGigLocalWindow(
        row.gig.startsAt,
        row.gig.endsAt,
        row.state.ianaTimezone,
      );

      let myApplication: NonNullable<GigDetailDto['viewerContext']>['myApplication'] = null;
      let hasReviewedOrganizer = false;
      let canReviewOrganizer = false;
      if (viewerApp) {
        const [existingReview] = await db
          .select({ id: reviews.id })
          .from(reviews)
          .where(
            and(
              eq(reviews.sourceType, 'GIG'),
              eq(reviews.gigId, row.gig.id),
              eq(reviews.reviewerId, viewerUserId),
              eq(reviews.revieweeId, row.gig.organizerUserId),
            ),
          )
          .limit(1);

        hasReviewedOrganizer = Boolean(existingReview);
        canReviewOrganizer =
          viewerApp.app.status === 'ACCEPTED' &&
          row.gig.status !== 'CANCELLED' &&
          row.gig.endsAt.getTime() <= Date.now() &&
          !hasReviewedOrganizer;

        const primaryInstrumentName =
          viewerApp.matchedInstrument?.name ??
          summary.instruments.find((i) => i.isPrimary)?.instrument.name ??
          summary.instruments[0]?.instrument.name ??
          'músico';

        const handoff =
          viewerApp.app.status === 'ACCEPTED' && row.organizerProfile.whatsappPhone
            ? buildWhatsappHandoff({
                direction: 'APPLICANT_TO_ORGANIZER',
                organizerName: row.organizerProfile.displayName,
                applicantName: viewerApp.applicantProfile.displayName,
                targetPhoneDigits: row.organizerProfile.whatsappPhone,
                gigTitle: row.gig.title,
                instrumentName: primaryInstrumentName,
                eventDate: localWindow.eventDate,
                startTime: localWindow.startTime,
                municipalityName: row.municipality.name,
              })
            : null;

        myApplication = {
          id: viewerApp.app.id,
          gigId: viewerApp.app.gigId,
          status: viewerApp.app.status,
          matchedInstrument: viewerApp.matchedInstrument
            ? mapInstrumentRow(viewerApp.matchedInstrument)
            : null,
          note: viewerApp.app.note,
          decidedAt: viewerApp.app.decidedAt ? viewerApp.app.decidedAt.toISOString() : null,
          createdAt: viewerApp.app.createdAt.toISOString(),
          gig: {
            id: row.gig.id,
            title: row.gig.title,
            municipality: mapMunicipalityRow(row.municipality),
            state: mapStateRow(row.state),
            startsAt: row.gig.startsAt.toISOString(),
            endsAt: row.gig.endsAt.toISOString(),
            eventDate: localWindow.eventDate,
            startTime: localWindow.startTime,
            endTime: localWindow.endTime,
            estimatedPayMxn: row.gig.estimatedPayMxn,
            dressCode: row.gig.dressCode,
            isUrgent: row.gig.isUrgent,
            status: row.gig.status,
            organizerUserId: row.gig.organizerUserId,
            organizerDisplayName: row.organizerProfile.displayName,
          },
          whatsappHandoff: handoff,
          whatsappHandoffUrl: handoff ? handoff.url : null,
          canReview: canReviewOrganizer,
          hasReviewed: hasReviewedOrganizer,
        };
      }

      viewerContext = {
        isOwner,
        myApplication,
        canReviewOrganizer,
        hasReviewedOrganizer,
      };
    }

    return {
      ...summary,
      dressCodeNotes: row.gig.dressCodeNotes,
      notes: row.gig.notes,
      ...(viewerContext ? { viewerContext } : {}),
    };
  }
}
