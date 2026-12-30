import {
  ERROR_CODES,
  type ApplicationDecision,
  type ApplicationStatus,
  type CreateApplicationRequest,
  type ListApplicationsQuery,
  type MyApplicationDto,
  type OrganizerApplicationDto,
} from '@hueso/shared';
import { and, asc, desc, eq, gt, inArray, lt, sql, type SQL } from 'drizzle-orm';
import { AppError } from '../../../domain/errors/app-error.js';
import type { ApplicationsRepository } from '../../../domain/ports/applications.repository.port.js';
import type { PaginatedResult } from '../../../domain/ports/gigs.repository.port.js';
import { formatGigLocalWindow } from '../../../domain/services/timezone.js';
import { buildWhatsappHandoff } from '../../../domain/services/whatsapp-handoff.js';
import type { AppDatabase } from '../client.js';
import {
  directRequests,
  gigApplications,
  gigInstruments,
  gigs,
  instruments,
  municipalities,
  musicianProfiles,
  profileBlockedDates,
  profileInstruments,
  reviews,
  states,
} from '../schema/index.js';
import { expireElapsedOpenGigs } from './gig-hydration.js';
import {
  hydratePublicProfilesMap,
  isPgUniqueViolation,
  mapInstrumentRow,
  mapMunicipalityRow,
  mapStateRow,
  type DbExecutor,
} from './repository-helpers.js';

export class PostgresApplicationsRepository implements ApplicationsRepository {
  constructor(private readonly db: AppDatabase) {}

  public async applyToGig(params: {
    gigId: string;
    applicantUserId: string;
    input: CreateApplicationRequest;
  }): Promise<MyApplicationDto> {
    try {
      const createdId = await this.db.transaction(async (tx) => {
        const now = new Date();
        await expireElapsedOpenGigs(tx, now);

        const [gig] = await tx.select().from(gigs).where(eq(gigs.id, params.gigId)).limit(1);

        if (!gig) {
          throw new AppError({
            code: ERROR_CODES.NOT_FOUND,
            statusCode: 404,
            message: 'El hueso no existe.',
          });
        }

        if (gig.organizerUserId === params.applicantUserId) {
          throw new AppError({
            code: ERROR_CODES.CANNOT_APPLY_TO_OWN_GIG,
            statusCode: 400,
            message: 'No puedes postularte a un hueso que tú mismo publicaste.',
          });
        }

        if (gig.status !== 'OPEN' || gig.startsAt.getTime() <= now.getTime()) {
          throw new AppError({
            code: ERROR_CODES.GIG_NOT_OPEN,
            statusCode: 409,
            message: 'Este hueso ya no está disponible para postulaciones.',
          });
        }

        const [applicantProfile] = await tx
          .select()
          .from(musicianProfiles)
          .where(eq(musicianProfiles.userId, params.applicantUserId))
          .limit(1);

        if (!applicantProfile) {
          throw new AppError({
            code: ERROR_CODES.NOT_FOUND,
            statusCode: 404,
            message: 'No encontramos tu perfil de músico.',
          });
        }

        if (!applicantProfile.whatsappPhone) {
          throw new AppError({
            code: ERROR_CODES.WHATSAPP_PHONE_REQUIRED,
            statusCode: 422,
            message: 'Agrega tu número de WhatsApp en tu perfil antes de postularte.',
          });
        }

        const [existingApp] = await tx
          .select({ id: gigApplications.id })
          .from(gigApplications)
          .where(
            and(
              eq(gigApplications.gigId, gig.id),
              eq(gigApplications.applicantUserId, params.applicantUserId),
            ),
          )
          .limit(1);

        if (existingApp) {
          throw new AppError({
            code: ERROR_CODES.ALREADY_APPLIED,
            statusCode: 409,
            message: 'Ya te postulaste a este hueso.',
          });
        }

        const [conflict] = await tx
          .select({ id: profileBlockedDates.id })
          .from(profileBlockedDates)
          .where(
            and(
              eq(profileBlockedDates.profileId, applicantProfile.id),
              lt(profileBlockedDates.startsAt, gig.endsAt),
              gt(profileBlockedDates.endsAt, gig.startsAt),
            ),
          )
          .limit(1);

        if (conflict) {
          throw new AppError({
            code: ERROR_CODES.SCHEDULE_CONFLICT,
            statusCode: 409,
            message: 'Ya tienes un evento o bloqueo en ese horario.',
          });
        }

        const [directConflict] = await tx
          .select({ id: directRequests.id })
          .from(directRequests)
          .where(
            and(
              eq(directRequests.musicianId, params.applicantUserId),
              eq(directRequests.status, 'ACCEPTED'),
              lt(directRequests.startsAt, gig.endsAt),
              gt(directRequests.endsAt, gig.startsAt),
            ),
          )
          .limit(1);

        if (directConflict) {
          throw new AppError({
            code: ERROR_CODES.SCHEDULE_CONFLICT,
            statusCode: 409,
            message: 'Ya tienes una solicitud directa confirmada en ese horario.',
          });
        }

        let matchedInstrumentId = params.input.matchedInstrumentId ?? null;
        if (matchedInstrumentId !== null) {
          const [inst] = await tx
            .select({ id: instruments.id })
            .from(instruments)
            .where(eq(instruments.id, matchedInstrumentId))
            .limit(1);
          if (!inst) {
            throw new AppError({
              code: ERROR_CODES.VALIDATION_ERROR,
              statusCode: 400,
              message: 'El instrumento seleccionado no existe.',
              details: [{ field: 'matchedInstrumentId', message: 'Instrumento inválido' }],
            });
          }
        } else {
          const [gigInsts, myInsts] = await Promise.all([
            tx
              .select({
                instrumentId: gigInstruments.instrumentId,
                isPrimary: gigInstruments.isPrimary,
              })
              .from(gigInstruments)
              .where(eq(gigInstruments.gigId, gig.id)),
            tx
              .select({
                instrumentId: profileInstruments.instrumentId,
                isPrimary: profileInstruments.isPrimary,
              })
              .from(profileInstruments)
              .where(eq(profileInstruments.profileId, applicantProfile.id)),
          ]);

          const gigInstSet = new Set(gigInsts.map((i) => i.instrumentId));
          const matchedFromProfile =
            myInsts.find((i) => i.isPrimary && gigInstSet.has(i.instrumentId)) ??
            myInsts.find((i) => gigInstSet.has(i.instrumentId));

          if (matchedFromProfile) {
            matchedInstrumentId = matchedFromProfile.instrumentId;
          } else {
            const primaryGigInst = gigInsts.find((i) => i.isPrimary) ?? gigInsts[0];
            matchedInstrumentId = primaryGigInst?.instrumentId ?? null;
          }
        }

        const [created] = await tx
          .insert(gigApplications)
          .values({
            gigId: gig.id,
            applicantUserId: params.applicantUserId,
            matchedInstrumentId,
            note: params.input.note ?? null,
            status: 'PENDING',
          })
          .returning({ id: gigApplications.id });

        if (!created) {
          throw new AppError({
            code: ERROR_CODES.INTERNAL_SERVER_ERROR,
            statusCode: 500,
            message: 'No se pudo enviar tu postulación.',
          });
        }

        return created.id;
      });

      const hydrated = await this.fetchMyApplicationById(this.db, createdId);
      if (!hydrated) {
        throw new AppError({
          code: ERROR_CODES.INTERNAL_SERVER_ERROR,
          statusCode: 500,
          message: 'No se pudo cargar tu postulación.',
        });
      }
      return hydrated;
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw new AppError({
          code: ERROR_CODES.ALREADY_APPLIED,
          statusCode: 409,
          message: 'Ya te postulaste a este hueso.',
        });
      }
      throw err;
    }
  }

  public async listGigApplications(params: {
    gigId: string;
    organizerUserId: string;
    status?: ApplicationStatus;
  }): Promise<OrganizerApplicationDto[]> {
    const [gigRow] = await this.db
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
      .where(eq(gigs.id, params.gigId))
      .limit(1);

    if (!gigRow) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'El hueso no existe.',
      });
    }

    if (gigRow.gig.organizerUserId !== params.organizerUserId) {
      throw new AppError({
        code: ERROR_CODES.FORBIDDEN,
        statusCode: 403,
        message: 'Solo el organizador puede ver las postulaciones de este hueso.',
      });
    }

    const conditions: SQL[] = [eq(gigApplications.gigId, gigRow.gig.id)];
    if (params.status) {
      conditions.push(eq(gigApplications.status, params.status));
    }

    const [appRows, gigInstRows] = await Promise.all([
      this.db
        .select({
          app: gigApplications,
          applicantProfile: musicianProfiles,
          matchedInstrument: instruments,
        })
        .from(gigApplications)
        .innerJoin(musicianProfiles, eq(musicianProfiles.userId, gigApplications.applicantUserId))
        .leftJoin(instruments, eq(gigApplications.matchedInstrumentId, instruments.id))
        .where(and(...conditions))
        .orderBy(asc(gigApplications.createdAt)),
      this.db
        .select({ instrumentId: gigInstruments.instrumentId })
        .from(gigInstruments)
        .where(eq(gigInstruments.gigId, gigRow.gig.id)),
    ]);

    const [profileMap, reviewRows] = await Promise.all([
      hydratePublicProfilesMap(
        this.db,
        appRows.map((r) => r.applicantProfile.id),
      ),
      this.db
        .select({ revieweeId: reviews.revieweeId })
        .from(reviews)
        .where(
          and(
            eq(reviews.sourceType, 'GIG'),
            eq(reviews.gigId, gigRow.gig.id),
            eq(reviews.reviewerId, params.organizerUserId),
          ),
        ),
    ]);
    const reviewedApplicantIds = new Set(reviewRows.map((r) => r.revieweeId));
    const isGigCompleted =
      gigRow.gig.status !== 'CANCELLED' && gigRow.gig.endsAt.getTime() <= Date.now();
    const requiredInstrumentIds = new Set(gigInstRows.map((i) => i.instrumentId));
    const localWindow = formatGigLocalWindow(
      gigRow.gig.startsAt,
      gigRow.gig.endsAt,
      gigRow.state.ianaTimezone,
    );

    return appRows.map((row) => {
      const publicProfile = profileMap.get(row.applicantProfile.id);
      if (!publicProfile) {
        throw new AppError({
          code: ERROR_CODES.INTERNAL_SERVER_ERROR,
          statusCode: 500,
          message: 'Error al hidratar el perfil del postulante.',
        });
      }

      const instrumentMatch = publicProfile.instruments.some((pi) =>
        requiredInstrumentIds.has(pi.instrument.id),
      );
      const instrumentName = row.matchedInstrument?.name ?? 'músico';
      const handoff =
        row.app.status === 'ACCEPTED' && row.applicantProfile.whatsappPhone
          ? buildWhatsappHandoff({
              direction: 'ORGANIZER_TO_APPLICANT',
              organizerName: gigRow.organizerProfile.displayName,
              applicantName: row.applicantProfile.displayName,
              targetPhoneDigits: row.applicantProfile.whatsappPhone,
              gigTitle: gigRow.gig.title,
              instrumentName,
              eventDate: localWindow.eventDate,
              startTime: localWindow.startTime,
              municipalityName: gigRow.municipality.name,
            })
          : null;

      const hasReviewed = reviewedApplicantIds.has(row.app.applicantUserId);
      const canReview = row.app.status === 'ACCEPTED' && isGigCompleted && !hasReviewed;

      return {
        id: row.app.id,
        gigId: row.app.gigId,
        status: row.app.status,
        matchedInstrument: row.matchedInstrument ? mapInstrumentRow(row.matchedInstrument) : null,
        instrumentMatch,
        note: row.app.note,
        decidedAt: row.app.decidedAt ? row.app.decidedAt.toISOString() : null,
        createdAt: row.app.createdAt.toISOString(),
        applicantProfile: publicProfile,
        whatsappHandoff: handoff,
        canReview,
        hasReviewed,
      };
    });
  }

  public async listMyApplications(params: {
    applicantUserId: string;
    query: ListApplicationsQuery;
  }): Promise<PaginatedResult<MyApplicationDto>> {
    await expireElapsedOpenGigs(this.db);

    const conditions: SQL[] = [eq(gigApplications.applicantUserId, params.applicantUserId)];
    if (params.query.status) {
      conditions.push(eq(gigApplications.status, params.query.status));
    }
    const whereClause = and(...conditions);

    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(gigApplications)
      .where(whereClause);

    const total = countRow?.total ?? 0;
    const offset = (params.query.page - 1) * params.query.pageSize;

    const rows = await this.db
      .select({ id: gigApplications.id })
      .from(gigApplications)
      .where(whereClause)
      .orderBy(desc(gigApplications.createdAt))
      .limit(params.query.pageSize)
      .offset(offset);

    const items = await this.fetchMyApplicationsByIds(
      this.db,
      rows.map((r) => r.id),
    );
    const byId = new Map(items.map((item) => [item.id, item]));

    return {
      data: rows
        .map((r) => byId.get(r.id))
        .filter((item): item is MyApplicationDto => item !== undefined),
      pagination: {
        page: params.query.page,
        pageSize: params.query.pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / params.query.pageSize),
      },
    };
  }

  public async decideApplication(params: {
    applicationId: string;
    organizerUserId: string;
    decision: ApplicationDecision;
  }): Promise<OrganizerApplicationDto> {
    const gigId = await this.db.transaction(async (tx) => {
      const now = new Date();
      // Deterministic lock ordering: gigs -> gig_applications -> musician_profiles.
      const [appRef] = await tx
        .select({ gigId: gigApplications.gigId })
        .from(gigApplications)
        .where(eq(gigApplications.id, params.applicationId))
        .limit(1);

      if (!appRef) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'La postulación no existe.',
        });
      }

      const [gig] = await tx
        .select()
        .from(gigs)
        .where(eq(gigs.id, appRef.gigId))
        .for('update')
        .limit(1);

      if (!gig) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'El hueso asociado no existe.',
        });
      }

      const [app] = await tx
        .select()
        .from(gigApplications)
        .where(eq(gigApplications.id, params.applicationId))
        .for('update')
        .limit(1);

      if (!app) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'La postulación no existe.',
        });
      }

      if (gig.organizerUserId !== params.organizerUserId) {
        throw new AppError({
          code: ERROR_CODES.FORBIDDEN,
          statusCode: 403,
          message: 'Solo el organizador puede decidir sobre esta postulación.',
        });
      }

      if (app.status !== 'PENDING') {
        throw new AppError({
          code: ERROR_CODES.INVALID_STATUS_TRANSITION,
          statusCode: 409,
          message: 'Esta postulación ya fue atendida.',
        });
      }

      if (params.decision === 'REJECT') {
        await tx
          .update(gigApplications)
          .set({ status: 'REJECTED', decidedAt: now, updatedAt: now })
          .where(eq(gigApplications.id, app.id));
        return gig.id;
      }

      if (gig.status === 'OPEN' && gig.startsAt.getTime() <= now.getTime()) {
        await tx.update(gigs).set({ status: 'EXPIRED', updatedAt: now }).where(eq(gigs.id, gig.id));
        throw new AppError({
          code: ERROR_CODES.GIG_NOT_OPEN,
          statusCode: 409,
          message: 'Este hueso ya venció.',
        });
      }

      if (gig.status !== 'OPEN') {
        throw new AppError({
          code: ERROR_CODES.GIG_NOT_OPEN,
          statusCode: 409,
          message: 'Este hueso ya no está abierto para aceptar postulantes.',
        });
      }

      const [applicantProfile] = await tx
        .select()
        .from(musicianProfiles)
        .where(eq(musicianProfiles.userId, app.applicantUserId))
        .for('update')
        .limit(1);

      if (!applicantProfile) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'No encontramos el perfil del postulante.',
        });
      }

      const [conflict] = await tx
        .select({ id: profileBlockedDates.id })
        .from(profileBlockedDates)
        .where(
          and(
            eq(profileBlockedDates.profileId, applicantProfile.id),
            lt(profileBlockedDates.startsAt, gig.endsAt),
            gt(profileBlockedDates.endsAt, gig.startsAt),
          ),
        )
        .limit(1);

      if (conflict) {
        throw new AppError({
          code: ERROR_CODES.SCHEDULE_CONFLICT,
          statusCode: 409,
          message: 'El músico ya tiene otro evento o bloqueo confirmado en ese horario.',
        });
      }

      const [directConflict] = await tx
        .select({ id: directRequests.id })
        .from(directRequests)
        .where(
          and(
            eq(directRequests.musicianId, app.applicantUserId),
            eq(directRequests.status, 'ACCEPTED'),
            lt(directRequests.startsAt, gig.endsAt),
            gt(directRequests.endsAt, gig.startsAt),
          ),
        )
        .limit(1);

      if (directConflict) {
        throw new AppError({
          code: ERROR_CODES.SCHEDULE_CONFLICT,
          statusCode: 409,
          message: 'El músico ya tiene una solicitud directa confirmada en ese horario.',
        });
      }

      await tx
        .update(gigApplications)
        .set({ status: 'ACCEPTED', decidedAt: now, updatedAt: now })
        .where(eq(gigApplications.id, app.id));

      await tx.insert(profileBlockedDates).values({
        profileId: applicantProfile.id,
        startsAt: gig.startsAt,
        endsAt: gig.endsAt,
        source: 'GIG_ACCEPTED',
        gigId: gig.id,
        reason: gig.title,
      });

      const acceptedCount = await tx.$count(
        gigApplications,
        and(eq(gigApplications.gigId, gig.id), eq(gigApplications.status, 'ACCEPTED')),
      );

      if (acceptedCount >= gig.slotsNeeded) {
        await tx.update(gigs).set({ status: 'FILLED', updatedAt: now }).where(eq(gigs.id, gig.id));

        await tx
          .update(gigApplications)
          .set({ status: 'REJECTED', decidedAt: now, updatedAt: now })
          .where(and(eq(gigApplications.gigId, gig.id), eq(gigApplications.status, 'PENDING')));
      }

      return gig.id;
    });

    const apps = await this.listGigApplications({
      gigId,
      organizerUserId: params.organizerUserId,
    });
    const decided = apps.find((a) => a.id === params.applicationId);
    if (!decided) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'La postulación no existe.',
      });
    }
    return decided;
  }

  public async withdrawApplication(params: {
    applicationId: string;
    applicantUserId: string;
  }): Promise<MyApplicationDto> {
    await this.db.transaction(async (tx) => {
      // Deterministic lock ordering: gigs -> gig_applications.
      const [appRef] = await tx
        .select({ gigId: gigApplications.gigId })
        .from(gigApplications)
        .where(eq(gigApplications.id, params.applicationId))
        .limit(1);

      if (!appRef) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'La postulación no existe.',
        });
      }

      await tx
        .select({ id: gigs.id })
        .from(gigs)
        .where(eq(gigs.id, appRef.gigId))
        .for('update')
        .limit(1);

      const [app] = await tx
        .select()
        .from(gigApplications)
        .where(eq(gigApplications.id, params.applicationId))
        .for('update')
        .limit(1);

      if (!app) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'La postulación no existe.',
        });
      }

      if (app.applicantUserId !== params.applicantUserId) {
        throw new AppError({
          code: ERROR_CODES.FORBIDDEN,
          statusCode: 403,
          message: 'Solo puedes retirar tus propias postulaciones.',
        });
      }

      if (app.status !== 'PENDING') {
        throw new AppError({
          code: ERROR_CODES.INVALID_STATUS_TRANSITION,
          statusCode: 409,
          message: 'Solo puedes retirar una postulación mientras sigue pendiente.',
        });
      }

      await tx
        .update(gigApplications)
        .set({ status: 'WITHDRAWN', updatedAt: new Date() })
        .where(eq(gigApplications.id, app.id));
    });

    const updated = await this.fetchMyApplicationById(this.db, params.applicationId);
    if (!updated) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'La postulación no existe.',
      });
    }
    return updated;
  }

  public async revokeApplication(params: {
    applicationId: string;
    organizerUserId: string;
    reopenGig: boolean;
  }): Promise<OrganizerApplicationDto> {
    const gigId = await this.db.transaction(async (tx) => {
      const now = new Date();
      // Deterministic lock ordering: gigs -> gig_applications -> musician_profiles.
      const [appRef] = await tx
        .select({ gigId: gigApplications.gigId })
        .from(gigApplications)
        .where(eq(gigApplications.id, params.applicationId))
        .limit(1);

      if (!appRef) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'La postulación no existe.',
        });
      }

      const [gig] = await tx
        .select()
        .from(gigs)
        .where(eq(gigs.id, appRef.gigId))
        .for('update')
        .limit(1);

      if (!gig) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'El hueso asociado no existe.',
        });
      }

      const [app] = await tx
        .select()
        .from(gigApplications)
        .where(eq(gigApplications.id, params.applicationId))
        .for('update')
        .limit(1);

      if (!app) {
        throw new AppError({
          code: ERROR_CODES.NOT_FOUND,
          statusCode: 404,
          message: 'La postulación no existe.',
        });
      }

      if (gig.organizerUserId !== params.organizerUserId) {
        throw new AppError({
          code: ERROR_CODES.FORBIDDEN,
          statusCode: 403,
          message: 'Solo el organizador puede dar de baja a un músico confirmado.',
        });
      }

      if (app.status !== 'ACCEPTED') {
        throw new AppError({
          code: ERROR_CODES.INVALID_STATUS_TRANSITION,
          statusCode: 409,
          message: 'Solo se puede revocar una postulación previamente aceptada.',
        });
      }

      if (gig.status !== 'OPEN' && gig.status !== 'FILLED') {
        throw new AppError({
          code: ERROR_CODES.INVALID_STATUS_TRANSITION,
          statusCode: 409,
          message: 'No puedes modificar confirmaciones de un hueso cancelado o vencido.',
        });
      }

      const [applicantProfile] = await tx
        .select({ id: musicianProfiles.id })
        .from(musicianProfiles)
        .where(eq(musicianProfiles.userId, app.applicantUserId))
        .for('update')
        .limit(1);

      await tx
        .update(gigApplications)
        .set({ status: 'REVOKED', updatedAt: now })
        .where(eq(gigApplications.id, app.id));

      if (applicantProfile) {
        await tx
          .delete(profileBlockedDates)
          .where(
            and(
              eq(profileBlockedDates.profileId, applicantProfile.id),
              eq(profileBlockedDates.gigId, gig.id),
              eq(profileBlockedDates.source, 'GIG_ACCEPTED'),
            ),
          );
      }

      if (gig.status === 'FILLED' && gig.startsAt.getTime() > now.getTime() && params.reopenGig) {
        await tx.update(gigs).set({ status: 'OPEN', updatedAt: now }).where(eq(gigs.id, gig.id));
      }

      return gig.id;
    });

    const apps = await this.listGigApplications({
      gigId,
      organizerUserId: params.organizerUserId,
    });
    const revoked = apps.find((a) => a.id === params.applicationId);
    if (!revoked) {
      throw new AppError({
        code: ERROR_CODES.NOT_FOUND,
        statusCode: 404,
        message: 'La postulación no existe.',
      });
    }
    return revoked;
  }

  private async fetchMyApplicationById(
    db: DbExecutor,
    applicationId: string,
  ): Promise<MyApplicationDto | null> {
    const list = await this.fetchMyApplicationsByIds(db, [applicationId]);
    return list[0] ?? null;
  }

  private async fetchMyApplicationsByIds(
    db: DbExecutor,
    applicationIds: string[],
  ): Promise<MyApplicationDto[]> {
    if (applicationIds.length === 0) {
      return [];
    }

    const rows = await db
      .select({
        app: gigApplications,
        gig: gigs,
        municipality: municipalities,
        state: states,
        organizerProfile: musicianProfiles,
        matchedInstrument: instruments,
      })
      .from(gigApplications)
      .innerJoin(gigs, eq(gigApplications.gigId, gigs.id))
      .innerJoin(municipalities, eq(gigs.municipalityId, municipalities.id))
      .innerJoin(states, eq(municipalities.stateId, states.id))
      .innerJoin(musicianProfiles, eq(musicianProfiles.userId, gigs.organizerUserId))
      .leftJoin(instruments, eq(gigApplications.matchedInstrumentId, instruments.id))
      .where(inArray(gigApplications.id, applicationIds));

    const applicantUserIds = [...new Set(rows.map((r) => r.app.applicantUserId))];
    const gigIds = [...new Set(rows.map((r) => r.gig.id))];
    const [applicantProfiles, reviewRows] = await Promise.all([
      applicantUserIds.length > 0
        ? db
            .select({
              userId: musicianProfiles.userId,
              displayName: musicianProfiles.displayName,
            })
            .from(musicianProfiles)
            .where(inArray(musicianProfiles.userId, applicantUserIds))
        : Promise.resolve([]),
      gigIds.length > 0 && applicantUserIds.length > 0
        ? db
            .select({
              gigId: reviews.gigId,
              reviewerId: reviews.reviewerId,
              revieweeId: reviews.revieweeId,
            })
            .from(reviews)
            .where(
              and(
                eq(reviews.sourceType, 'GIG'),
                inArray(reviews.gigId, gigIds),
                inArray(reviews.reviewerId, applicantUserIds),
              ),
            )
        : Promise.resolve([]),
    ]);
    const applicantNameByUserId = new Map(applicantProfiles.map((p) => [p.userId, p.displayName]));
    const reviewedKeys = new Set(
      reviewRows.map((r) => `${r.gigId}:${r.reviewerId}:${r.revieweeId}`),
    );
    const nowMs = Date.now();

    return rows.map((row) => {
      const localWindow = formatGigLocalWindow(
        row.gig.startsAt,
        row.gig.endsAt,
        row.state.ianaTimezone,
      );
      const applicantName = applicantNameByUserId.get(row.app.applicantUserId) ?? 'Músico';
      const instrumentName = row.matchedInstrument?.name ?? 'músico';

      const handoff =
        row.app.status === 'ACCEPTED' && row.organizerProfile.whatsappPhone
          ? buildWhatsappHandoff({
              direction: 'APPLICANT_TO_ORGANIZER',
              organizerName: row.organizerProfile.displayName,
              applicantName,
              targetPhoneDigits: row.organizerProfile.whatsappPhone,
              gigTitle: row.gig.title,
              instrumentName,
              eventDate: localWindow.eventDate,
              startTime: localWindow.startTime,
              municipalityName: row.municipality.name,
            })
          : null;

      const hasReviewed = reviewedKeys.has(
        `${row.gig.id}:${row.app.applicantUserId}:${row.gig.organizerUserId}`,
      );
      const canReview =
        row.app.status === 'ACCEPTED' &&
        row.gig.status !== 'CANCELLED' &&
        row.gig.endsAt.getTime() <= nowMs &&
        !hasReviewed;

      return {
        id: row.app.id,
        gigId: row.app.gigId,
        status: row.app.status,
        matchedInstrument: row.matchedInstrument ? mapInstrumentRow(row.matchedInstrument) : null,
        note: row.app.note,
        decidedAt: row.app.decidedAt ? row.app.decidedAt.toISOString() : null,
        createdAt: row.app.createdAt.toISOString(),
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
        canReview,
        hasReviewed,
      };
    });
  }
}
