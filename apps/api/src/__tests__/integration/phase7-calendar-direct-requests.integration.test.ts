import { ERROR_CODES } from '@hueso/shared';
import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseHandle } from '../../infrastructure/database/client.js';
import {
  createIntegrationApp,
  registerTestUser,
  resetTestData,
  setupTestDatabase,
} from './test-helpers.js';

function addDaysIso(daysFromNow: number): string {
  const dt = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function nextCalendarDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

describe('Phase 7: Availability Calendar, Direct 1-on-1 Requests & Cross-Feature Conflicts (PostgreSQL)', () => {
  let dbHandle: DatabaseHandle;
  let app: FastifyInstance;

  beforeAll(async () => {
    dbHandle = await setupTestDatabase();
    app = await createIntegrationApp(dbHandle);
  });

  beforeEach(async () => {
    await resetTestData(dbHandle.db);
  });

  afterAll(async () => {
    await app.close();
    await dbHandle.close();
  });

  it('exposes Phase 7 routes in OpenAPI /docs/json without Zod transform errors', async () => {
    const res = await app.inject({ method: 'GET', url: '/docs/json' });
    expect(res.statusCode).toBe(200);
    const spec = res.json();
    const paths = Object.keys(spec.paths ?? {});
    expect(paths).toContain('/api/v1/musicians/{userId}/calendar');
    expect(paths).toContain('/api/v1/direct-requests');
    expect(paths).toContain('/api/v1/direct-requests/received');
    expect(paths).toContain('/api/v1/direct-requests/sent');
    expect(paths).toContain('/api/v1/direct-requests/{requestId}/accept');
    expect(paths).toContain('/api/v1/direct-requests/{requestId}/reject');
    expect(paths).toContain('/api/v1/direct-requests/{requestId}/cancel');
  });

  it('builds a privacy-safe monthly calendar reflecting blocked dates, confirmed gigs, direct requests, and weekly off days', async () => {
    const bootstrap = (
      await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' })
    ).json();
    const tuxtla = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'tuxtla-gutierrez',
    );
    const marimba = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'marimba');
    const cumbia = bootstrap.genres.find((g: { slug: string }) => g.slug === 'cumbia');

    const musician = await registerTestUser(app, {
      email: 'cal-musician@hueso.mx',
      displayName: 'Mateo Marimba',
      whatsappPhone: '9614001122',
      municipalityId: tuxtla.id,
    });
    const organizer = await registerTestUser(app, {
      email: 'cal-organizer@hueso.mx',
      displayName: 'Salón Privado Secreto',
      whatsappPhone: '9614003344',
      municipalityId: tuxtla.id,
    });

    // Pick dates safely in the same future month (45..52 days ahead, capped inside that month).
    const baseDate = addDaysIso(45);
    const month = baseDate.slice(0, 7);
    const blockedDay = `${month}-10`;
    const gigDay = `${month}-14`;
    const directDay = `${month}-18`;
    const directNextDay = nextCalendarDay(directDay);

    // 1. Weekly off on Sundays (ISO dayOfWeek = 7).
    const weeklyRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/me/availability/weekly',
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: {
        slots: [
          { dayOfWeek: 7, startTime: '00:00', endTime: '23:59', isAvailable: false },
          { dayOfWeek: 6, startTime: '18:00', endTime: '23:59', isAvailable: true },
        ],
      },
    });
    expect(weeklyRes.statusCode).toBe(200);

    // 2. Manual full-day block with sensitive reason.
    const blockRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/availability/blocked',
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: {
        startsAt: `${blockedDay}T08:00:00-06:00`,
        endsAt: `${blockedDay}T22:00:00-06:00`,
        reason: 'Cita Médica Confidencial',
      },
    });
    expect(blockRes.statusCode).toBe(201);

    // 3. Confirmed open gig.
    const gigRes = await app.inject({
      method: 'POST',
      url: '/api/v1/gigs',
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: {
        title: 'Boda VIP Secretísima',
        municipalityId: tuxtla.id,
        eventDate: gigDay,
        startTime: '18:00',
        endTime: '22:00',
        estimatedPayMxn: 4500,
        dressCode: 'GALA',
        slotsNeeded: 1,
        instrumentIds: [marimba.id],
        primaryInstrumentId: marimba.id,
        genreIds: [cumbia.id],
      },
    });
    expect(gigRes.statusCode).toBe(201);
    const gigId = gigRes.json().id;

    const appRes = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${gigId}/applications`,
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: { matchedInstrumentId: marimba.id },
    });
    expect(appRes.statusCode).toBe(201);

    const acceptGigRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/applications/${appRes.json().id}/decision`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { decision: 'ACCEPT' },
    });
    expect(acceptGigRes.statusCode).toBe(200);

    // 4. Confirmed overnight direct request (22:00 -> 02:00).
    const directCreateRes = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: {
        musicianId: musician.user.userId,
        title: 'Fiesta Privada Top Secret',
        municipalityId: tuxtla.id,
        instrumentId: marimba.id,
        genreId: cumbia.id,
        eventDate: directDay,
        startTime: '22:00',
        endTime: '02:00',
        offeredPayMxn: 3200,
        dressCode: 'FORMAL',
      },
    });
    expect(directCreateRes.statusCode).toBe(201);
    const directId = directCreateRes.json().id;

    const acceptDirectRes = await app.inject({
      method: 'POST',
      url: `/api/v1/direct-requests/${directId}/accept`,
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: { responseNote: 'Listo, ahí estaré.' },
    });
    expect(acceptDirectRes.statusCode).toBe(200);

    // Fetch public calendar WITHOUT auth.
    const calRes = await app.inject({
      method: 'GET',
      url: `/api/v1/musicians/${musician.user.userId}/calendar?month=${month}`,
    });
    expect(calRes.statusCode).toBe(200);
    const rawBody = calRes.body;

    // Strict privacy: zero private details leaked.
    expect(rawBody).not.toContain('Cita Médica Confidencial');
    expect(rawBody).not.toContain('Boda VIP Secretísima');
    expect(rawBody).not.toContain('Fiesta Privada Top Secret');
    expect(rawBody).not.toContain('Salón Privado Secreto');
    expect(rawBody).not.toContain('9614001122');
    expect(rawBody).not.toContain('9614003344');
    expect(rawBody).not.toContain('4500');
    expect(rawBody).not.toContain('3200');
    expect(rawBody).not.toContain('cal-organizer@hueso.mx');

    const calendar = calRes.json();
    const byDate = new Map<
      string,
      {
        status: string;
        reasons: string[];
        busyWindows: Array<{ startTime: string; endTime: string; reason: string }>;
      }
    >(calendar.days.map((d: { date: string }) => [d.date, d]));

    expect(byDate.get(blockedDay)?.status).toBe('BUSY');
    expect(byDate.get(blockedDay)?.reasons).toContain('BLOCKED');

    expect(byDate.get(gigDay)?.reasons).toContain('CONFIRMED_GIG');
    expect(byDate.get(gigDay)?.busyWindows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          startTime: '18:00',
          endTime: '22:00',
          reason: 'CONFIRMED_GIG',
        }),
      ]),
    );

    // Overnight direct request appears clamped on BOTH days.
    expect(byDate.get(directDay)?.reasons).toContain('CONFIRMED_DIRECT');
    expect(byDate.get(directDay)?.busyWindows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          startTime: '22:00',
          endTime: '24:00',
          reason: 'CONFIRMED_DIRECT',
        }),
      ]),
    );
    expect(byDate.get(directNextDay)?.reasons).toContain('CONFIRMED_DIRECT');
    expect(byDate.get(directNextDay)?.busyWindows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          startTime: '00:00',
          endTime: '02:00',
          reason: 'CONFIRMED_DIRECT',
        }),
      ]),
    );

    // At least one Sunday has WEEKLY_OFF and status BUSY.
    const weeklyOffDay = calendar.days.find((d: { reasons: string[] }) =>
      d.reasons.includes('WEEKLY_OFF'),
    );
    expect(weeklyOffDay?.status).toBe('BUSY');

    // Cancelling the accepted direct request frees its calendar slot immediately.
    const cancelRes = await app.inject({
      method: 'POST',
      url: `/api/v1/direct-requests/${directId}/cancel`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
    });
    expect(cancelRes.statusCode).toBe(200);
    expect(cancelRes.json().status).toBe('CANCELLED');

    const calAfterCancel = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/musicians/${musician.user.userId}/calendar?month=${month}`,
      })
    ).json();
    const afterDirectDay = calAfterCancel.days.find((d: { date: string }) => d.date === directDay);
    expect(afterDirectDay.reasons).not.toContain('CONFIRMED_DIRECT');
  });

  it('enforces direct request validation, privacy gating, bilateral WhatsApp handoff, reject, and cancel lifecycle', async () => {
    const bootstrap = (
      await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' })
    ).json();
    const tuxtla = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'tuxtla-gutierrez',
    );
    const sax = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'saxofon');

    const noWaUser = await registerTestUser(app, {
      email: 'nowa-req@hueso.mx',
      displayName: 'Sin WhatsApp',
      municipalityId: tuxtla.id,
    });
    const requester = await registerTestUser(app, {
      email: 'req-p7@hueso.mx',
      displayName: 'Organizadora Laura',
      whatsappPhone: '9617001111',
      municipalityId: tuxtla.id,
    });
    const musician = await registerTestUser(app, {
      email: 'mus-p7@hueso.mx',
      displayName: 'Hugo Sax',
      whatsappPhone: '9617002222',
      municipalityId: tuxtla.id,
    });

    const futureDate = addDaysIso(20);
    const basePayload = {
      musicianId: musician.user.userId,
      title: 'Cena jazz en terraza',
      municipalityId: tuxtla.id,
      instrumentId: sax.id,
      eventDate: futureDate,
      startTime: '20:00',
      endTime: '00:00',
      offeredPayMxn: 2500,
      dressCode: 'FORMAL',
    };

    // Missing WhatsApp -> 422
    const noWaRes = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${noWaUser.accessToken}` },
      payload: basePayload,
    });
    expect(noWaRes.statusCode).toBe(422);
    expect(noWaRes.json().error.code).toBe(ERROR_CODES.WHATSAPP_PHONE_REQUIRED);

    // Self request -> 400
    const selfRes = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: basePayload,
    });
    expect(selfRes.statusCode).toBe(400);
    expect(selfRes.json().error.code).toBe(ERROR_CODES.CANNOT_REQUEST_SELF);

    // Past date -> 400
    const pastRes = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${requester.accessToken}` },
      payload: { ...basePayload, eventDate: '2020-01-10' },
    });
    expect(pastRes.statusCode).toBe(400);
    expect(pastRes.json().error.code).toBe(ERROR_CODES.EVENT_IN_PAST);

    // Unknown musician -> 404
    const unknownRes = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${requester.accessToken}` },
      payload: { ...basePayload, musicianId: '99999999-9999-4999-8999-999999999999' },
    });
    expect(unknownRes.statusCode).toBe(404);
    expect(unknownRes.json().error.code).toBe(ERROR_CODES.MUSICIAN_NOT_FOUND);

    // Create valid request
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${requester.accessToken}` },
      payload: basePayload,
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json();
    expect(created.status).toBe('PENDING');
    expect(created.whatsappHandoff).toBeNull();
    expect(created.whatsappHandoffUrl).toBeNull();
    expect(createRes.body).not.toContain('9617002222');

    // Received list while PENDING hides requester WhatsApp
    const receivedPending = await app.inject({
      method: 'GET',
      url: '/api/v1/direct-requests/received',
      headers: { authorization: `Bearer ${musician.accessToken}` },
    });
    expect(receivedPending.statusCode).toBe(200);
    expect(receivedPending.json().data[0].whatsappHandoffUrl).toBeNull();
    expect(receivedPending.body).not.toContain('9617001111');

    // Musician accepts -> bilateral WhatsApp handoff unlocked!
    const acceptRes = await app.inject({
      method: 'POST',
      url: `/api/v1/direct-requests/${created.id}/accept`,
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: { responseNote: 'Confirmado!' },
    });
    expect(acceptRes.statusCode).toBe(200);
    expect(acceptRes.json().status).toBe('ACCEPTED');
    expect(acceptRes.json().whatsappHandoffUrl).toContain('https://wa.me/529617001111');

    const sentAfterAccept = await app.inject({
      method: 'GET',
      url: '/api/v1/direct-requests/sent',
      headers: { authorization: `Bearer ${requester.accessToken}` },
    });
    expect(sentAfterAccept.statusCode).toBe(200);
    expect(sentAfterAccept.json().data[0].whatsappHandoffUrl).toContain(
      'https://wa.me/529617002222',
    );

    // Second request -> reject keeps WhatsApp private
    const secondRes = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${requester.accessToken}` },
      payload: { ...basePayload, eventDate: addDaysIso(25), title: 'Otra fecha' },
    });
    expect(secondRes.statusCode).toBe(201);

    const rejectRes = await app.inject({
      method: 'POST',
      url: `/api/v1/direct-requests/${secondRes.json().id}/reject`,
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: { responseNote: 'No puedo ese día.' },
    });
    expect(rejectRes.statusCode).toBe(200);
    expect(rejectRes.json().status).toBe('REJECTED');
    expect(rejectRes.json().whatsappHandoffUrl).toBeNull();
  });

  it('prevents cross-feature double-booking between open gigs and direct requests (including overnight)', async () => {
    const bootstrap = (
      await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' })
    ).json();
    const tuxtla = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'tuxtla-gutierrez',
    );
    const trompeta = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'trompeta');
    const banda =
      bootstrap.genres.find((g: { slug: string }) => g.slug === 'banda' || g.slug === 'cumbia') ??
      bootstrap.genres[0];

    const musician = await registerTestUser(app, {
      email: 'dbl-mus@hueso.mx',
      displayName: 'Roberto Trompeta',
      whatsappPhone: '9618001111',
      municipalityId: tuxtla.id,
    });
    const orgA = await registerTestUser(app, {
      email: 'dbl-orga@hueso.mx',
      displayName: 'Org A',
      whatsappPhone: '9618002222',
      municipalityId: tuxtla.id,
    });
    const orgB = await registerTestUser(app, {
      email: 'dbl-orgb@hueso.mx',
      displayName: 'Org B',
      whatsappPhone: '9618003333',
      municipalityId: tuxtla.id,
    });

    const day1 = addDaysIso(30);
    const day2 = nextCalendarDay(day1);

    // Scenario A: Accepted overnight direct request (day1 22:00 -> day2 02:00) blocks overlapping gig on day2 01:00 -> 04:00,
    // while back-to-back gig on day2 02:00 -> 05:00 succeeds.
    const directRes = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${orgA.accessToken}` },
      payload: {
        musicianId: musician.user.userId,
        title: 'Baile nocturno directo',
        municipalityId: tuxtla.id,
        instrumentId: trompeta.id,
        eventDate: day1,
        startTime: '22:00',
        endTime: '02:00',
        offeredPayMxn: 3000,
        dressCode: 'CASUAL',
      },
    });
    expect(directRes.statusCode).toBe(201);

    const acceptDirectFirst = await app.inject({
      method: 'POST',
      url: `/api/v1/direct-requests/${directRes.json().id}/accept`,
      headers: { authorization: `Bearer ${musician.accessToken}` },
    });
    expect(acceptDirectFirst.statusCode, acceptDirectFirst.body).toBe(200);

    const overlapGig = await app.inject({
      method: 'POST',
      url: '/api/v1/gigs',
      headers: { authorization: `Bearer ${orgB.accessToken}` },
      payload: {
        title: 'After empalmado',
        municipalityId: tuxtla.id,
        eventDate: day2,
        startTime: '01:00',
        endTime: '04:00',
        estimatedPayMxn: 2000,
        dressCode: 'CASUAL',
        instrumentIds: [trompeta.id],
        primaryInstrumentId: trompeta.id,
        genreIds: [banda.id],
      },
    });
    expect(overlapGig.statusCode).toBe(201);

    const overlapApply = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${overlapGig.json().id}/applications`,
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: {},
    });
    expect(overlapApply.statusCode).toBe(409);
    expect(overlapApply.json().error.code).toBe(ERROR_CODES.SCHEDULE_CONFLICT);

    const backToBackGig = await app.inject({
      method: 'POST',
      url: '/api/v1/gigs',
      headers: { authorization: `Bearer ${orgB.accessToken}` },
      payload: {
        title: 'After consecutivo sin empalme',
        municipalityId: tuxtla.id,
        eventDate: day2,
        startTime: '02:00',
        endTime: '05:00',
        estimatedPayMxn: 2000,
        dressCode: 'CASUAL',
        instrumentIds: [trompeta.id],
        primaryInstrumentId: trompeta.id,
        genreIds: [banda.id],
      },
    });
    expect(backToBackGig.statusCode).toBe(201);

    const b2bApply = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${backToBackGig.json().id}/applications`,
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: {},
    });
    expect(b2bApply.statusCode).toBe(201);

    // Scenario B: Pending direct request created BEFORE gig acceptance becomes 409 SCHEDULE_CONFLICT upon accept attempt.
    const day3 = addDaysIso(35);
    const pendingDirect = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${orgA.accessToken}` },
      payload: {
        musicianId: musician.user.userId,
        title: 'Solicitud pendiente previa',
        municipalityId: tuxtla.id,
        instrumentId: trompeta.id,
        eventDate: day3,
        startTime: '17:00',
        endTime: '21:00',
        offeredPayMxn: 2200,
        dressCode: 'FORMAL',
      },
    });
    expect(pendingDirect.statusCode).toBe(201);

    const openGigDay3 = await app.inject({
      method: 'POST',
      url: '/api/v1/gigs',
      headers: { authorization: `Bearer ${orgB.accessToken}` },
      payload: {
        title: 'Hueso en la misma tarde',
        municipalityId: tuxtla.id,
        eventDate: day3,
        startTime: '19:00',
        endTime: '23:00',
        estimatedPayMxn: 2800,
        dressCode: 'FORMAL',
        instrumentIds: [trompeta.id],
        primaryInstrumentId: trompeta.id,
        genreIds: [banda.id],
      },
    });
    expect(openGigDay3.statusCode).toBe(201);

    const applyDay3 = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${openGigDay3.json().id}/applications`,
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: {},
    });
    expect(applyDay3.statusCode).toBe(201);

    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: `/api/v1/applications/${applyDay3.json().id}/decision`,
          headers: { authorization: `Bearer ${orgB.accessToken}` },
          payload: { decision: 'ACCEPT' },
        })
      ).statusCode,
    ).toBe(200);

    // Creating another overlapping direct request fails immediately with MUSICIAN_SCHEDULE_CONFLICT.
    const blockedCreateDirect = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${orgA.accessToken}` },
      payload: {
        musicianId: musician.user.userId,
        title: 'Directo empalmado nuevo',
        municipalityId: tuxtla.id,
        instrumentId: trompeta.id,
        eventDate: day3,
        startTime: '20:00',
        endTime: '22:00',
        offeredPayMxn: 2100,
        dressCode: 'FORMAL',
      },
    });
    expect(blockedCreateDirect.statusCode).toBe(409);
    expect(blockedCreateDirect.json().error.code).toBe(ERROR_CODES.MUSICIAN_SCHEDULE_CONFLICT);

    // Accepting the earlier pending direct request fails with 409 SCHEDULE_CONFLICT.
    const conflictAcceptDirect = await app.inject({
      method: 'POST',
      url: `/api/v1/direct-requests/${pendingDirect.json().id}/accept`,
      headers: { authorization: `Bearer ${musician.accessToken}` },
    });
    expect(conflictAcceptDirect.statusCode).toBe(409);
    expect(conflictAcceptDirect.json().error.code).toBe(ERROR_CODES.SCHEDULE_CONFLICT);
  });

  it('prevents retroactive cancellation of an ACCEPTED direct request once started', async () => {
    const bootstrap = (
      await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' })
    ).json();
    const tuxtla = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'tuxtla-gutierrez',
    );
    const sax = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'saxofon');

    const requester = await registerTestUser(app, {
      email: 'retro-req@hueso.mx',
      displayName: 'Org Retro',
      whatsappPhone: '9617005566',
      municipalityId: tuxtla.id,
    });
    const musician = await registerTestUser(app, {
      email: 'retro-mus@hueso.mx',
      displayName: 'Músico Retro',
      whatsappPhone: '9617007788',
      municipalityId: tuxtla.id,
    });

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${requester.accessToken}` },
      payload: {
        musicianId: musician.user.userId,
        title: 'Evento ya iniciado',
        municipalityId: tuxtla.id,
        instrumentId: sax.id,
        eventDate: addDaysIso(10),
        startTime: '20:00',
        endTime: '23:00',
        offeredPayMxn: 2800,
        dressCode: 'FORMAL',
      },
    });
    expect(createRes.statusCode).toBe(201);
    const requestId = createRes.json().id as string;

    const acceptRes = await app.inject({
      method: 'POST',
      url: `/api/v1/direct-requests/${requestId}/accept`,
      headers: { authorization: `Bearer ${musician.accessToken}` },
    });
    expect(acceptRes.statusCode).toBe(200);

    // Move event start into the past to simulate an already-started event.
    await dbHandle.db.execute(
      sql`UPDATE direct_requests SET starts_at = now() - interval '1 hour', ends_at = now() + interval '2 hours' WHERE id = ${requestId}`,
    );

    const cancelRes = await app.inject({
      method: 'POST',
      url: `/api/v1/direct-requests/${requestId}/cancel`,
      headers: { authorization: `Bearer ${requester.accessToken}` },
    });
    expect(cancelRes.statusCode).toBe(409);
    expect(cancelRes.json().error.code).toBe(ERROR_CODES.INVALID_STATUS_TRANSITION);
    expect(cancelRes.json().error.message).toBe(
      'No puedes cancelar una solicitud aceptada una vez iniciado el evento.',
    );
  });

  it('rejects past manual blocks (400), allows multiple non-overlapping same-day events, and blocks D->D+1 midnight overlaps', async () => {
    const bootstrap = (
      await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' })
    ).json();
    const tuxtla = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'tuxtla-gutierrez',
    );
    const marimba = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'marimba');

    const musician = await registerTestUser(app, {
      email: 'blockb-mus@hueso.mx',
      displayName: 'Músico Bloque B',
      whatsappPhone: '9618111111',
      municipalityId: tuxtla.id,
    });
    const requester = await registerTestUser(app, {
      email: 'blockb-req@hueso.mx',
      displayName: 'Org Bloque B',
      whatsappPhone: '9618222222',
      municipalityId: tuxtla.id,
    });

    // 1. Past manual block (yesterday) -> 400 VALIDATION_ERROR
    const yesterday = addDaysIso(-2);
    const pastBlockRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/availability/blocked',
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: {
        startsAt: `${yesterday}T10:00:00-06:00`,
        endsAt: `${yesterday}T18:00:00-06:00`,
        reason: 'Bloqueo pasado',
      },
    });
    expect(pastBlockRes.statusCode).toBe(400);
    expect(pastBlockRes.json().error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

    // 2. Multiple non-overlapping direct requests on the same day D:
    //    14:00-18:00 AND 20:00-01:00 (+1 day) BOTH accepted!
    const dayD = addDaysIso(22);
    const dayDPlus1 = nextCalendarDay(dayD);

    const afternoonCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${requester.accessToken}` },
      payload: {
        musicianId: musician.user.userId,
        title: 'Comida marimba tarde',
        municipalityId: tuxtla.id,
        instrumentId: marimba.id,
        eventDate: dayD,
        startTime: '14:00',
        endTime: '18:00',
        offeredPayMxn: 2000,
        dressCode: 'CASUAL',
      },
    });
    expect(afternoonCreate.statusCode).toBe(201);

    const afternoonAccept = await app.inject({
      method: 'POST',
      url: `/api/v1/direct-requests/${afternoonCreate.json().id}/accept`,
      headers: { authorization: `Bearer ${musician.accessToken}` },
    });
    expect(afternoonAccept.statusCode).toBe(200);

    const nightCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${requester.accessToken}` },
      payload: {
        musicianId: musician.user.userId,
        title: 'Fiesta nocturna cruce medianoche',
        municipalityId: tuxtla.id,
        instrumentId: marimba.id,
        eventDate: dayD,
        startTime: '20:00',
        endTime: '01:00',
        offeredPayMxn: 3200,
        dressCode: 'FORMAL',
      },
    });
    expect(nightCreate.statusCode).toBe(201);

    const nightAccept = await app.inject({
      method: 'POST',
      url: `/api/v1/direct-requests/${nightCreate.json().id}/accept`,
      headers: { authorization: `Bearer ${musician.accessToken}` },
    });
    expect(nightAccept.statusCode).toBe(200);

    // 3. Cross-midnight conflict: D+1 00:30-02:00 MUST fail with 409 on both direct request AND manual block.
    const nextOverlapReq = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${requester.accessToken}` },
      payload: {
        musicianId: musician.user.userId,
        title: 'Madrugada empalmada',
        municipalityId: tuxtla.id,
        instrumentId: marimba.id,
        eventDate: dayDPlus1,
        startTime: '00:30',
        endTime: '02:00',
        offeredPayMxn: 1800,
        dressCode: 'CASUAL',
      },
    });
    expect(nextOverlapReq.statusCode).toBe(409);
    expect(nextOverlapReq.json().error.code).toBe(ERROR_CODES.MUSICIAN_SCHEDULE_CONFLICT);

    const nextOverlapBlock = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/availability/blocked',
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: {
        startsAt: `${dayDPlus1}T00:30:00-06:00`,
        endsAt: `${dayDPlus1}T02:00:00-06:00`,
        reason: 'Choca con evento previo',
      },
    });
    expect(nextOverlapBlock.statusCode).toBe(409);
    expect(nextOverlapBlock.json().error.code).toBe(ERROR_CODES.SCHEDULE_CONFLICT);

    // 4. Back-to-back on D+1 starting exactly at 01:00 -> ALLOWED (201).
    const nextCleanReq = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${requester.accessToken}` },
      payload: {
        musicianId: musician.user.userId,
        title: 'After consecutivo exacto 01:00',
        municipalityId: tuxtla.id,
        instrumentId: marimba.id,
        eventDate: dayDPlus1,
        startTime: '01:00',
        endTime: '03:00',
        offeredPayMxn: 1900,
        dressCode: 'CASUAL',
      },
    });
    expect(nextCleanReq.statusCode).toBe(201);
  });
});
