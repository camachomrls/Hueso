import { ERROR_CODES } from '@hueso/shared';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseHandle } from '../../infrastructure/database/client.js';
import {
  createIntegrationApp,
  registerTestUser,
  resetTestData,
  setupTestDatabase,
} from './test-helpers.js';

describe('Schedule Conflicts, Overnight Canonicalization & Back-to-Back Gigs (PostgreSQL)', () => {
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

  it('canonicalizes overnight gigs to UTC, rejects overlapping gigs, and allows back-to-back gigs', async () => {
    const bootstrap = (
      await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' })
    ).json();
    const tuxtla = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'tuxtla-gutierrez',
    );
    const bateria = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'bateria');
    const cumbia = bootstrap.genres.find((g: { slug: string }) => g.slug === 'cumbia');

    const organizer = await registerTestUser(app, {
      email: 'org.horarios@hueso.mx',
      displayName: 'Orquesta Chiapas',
      whatsappPhone: '9617770001',
      municipalityId: tuxtla.id,
    });
    const drummer = await registerTestUser(app, {
      email: 'baterista@hueso.mx',
      displayName: 'Raúl Batería',
      whatsappPhone: '9618880002',
      municipalityId: tuxtla.id,
    });

    // 1) Primary gig: 16:00 - 20:00
    const gig1 = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/gigs',
        headers: { authorization: `Bearer ${organizer.accessToken}` },
        payload: {
          title: 'Evento tarde 16:00 a 20:00',
          municipalityId: tuxtla.id,
          eventDate: '2027-04-10',
          startTime: '16:00',
          endTime: '20:00',
          estimatedPayMxn: 2000,
          dressCode: 'CASUAL',
          instrumentIds: [bateria.id],
          genreIds: [cumbia.id],
        },
      })
    ).json();
    expect(gig1.endsNextDay).toBe(false);

    // 2) Back-to-back overnight gig: 20:00 - 00:00 (rolls to next calendar day!)
    const gigBackToBack = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/gigs',
        headers: { authorization: `Bearer ${organizer.accessToken}` },
        payload: {
          title: 'Baile nocturno 20:00 a 00:00',
          municipalityId: tuxtla.id,
          eventDate: '2027-04-10',
          startTime: '20:00',
          endTime: '00:00',
          estimatedPayMxn: 2600,
          dressCode: 'ALL_BLACK',
          instrumentIds: [bateria.id],
          genreIds: [cumbia.id],
        },
      })
    ).json();
    expect(gigBackToBack.endsNextDay).toBe(true);
    expect(gigBackToBack.eventDate).toBe('2027-04-10');
    expect(gigBackToBack.startTime).toBe('20:00');
    expect(gigBackToBack.endTime).toBe('00:00');
    expect(gigBackToBack.startsAt).toBe(gig1.endsAt);

    // 3) Overlapping gig: 19:00 - 22:00
    const gigOverlap = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/gigs',
        headers: { authorization: `Bearer ${organizer.accessToken}` },
        payload: {
          title: 'Evento empalmado 19:00 a 22:00',
          municipalityId: tuxtla.id,
          eventDate: '2027-04-10',
          startTime: '19:00',
          endTime: '22:00',
          estimatedPayMxn: 2200,
          dressCode: 'FORMAL',
          instrumentIds: [bateria.id],
          genreIds: [cumbia.id],
        },
      })
    ).json();

    // Apply to both gig1 and gigOverlap while both are open
    const app1 = (
      await app.inject({
        method: 'POST',
        url: `/api/v1/gigs/${gig1.id}/applications`,
        headers: { authorization: `Bearer ${drummer.accessToken}` },
        payload: {},
      })
    ).json();
    const appOverlap = (
      await app.inject({
        method: 'POST',
        url: `/api/v1/gigs/${gigOverlap.id}/applications`,
        headers: { authorization: `Bearer ${drummer.accessToken}` },
        payload: {},
      })
    ).json();

    // Accept gig1 (16:00 - 20:00)
    const accept1 = await app.inject({
      method: 'PATCH',
      url: `/api/v1/applications/${app1.id}/decision`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { decision: 'ACCEPT' },
    });
    expect(accept1.statusCode).toBe(200);

    // Accepting already-submitted overlapping application must fail with 409 SCHEDULE_CONFLICT
    const acceptOverlap = await app.inject({
      method: 'PATCH',
      url: `/api/v1/applications/${appOverlap.id}/decision`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { decision: 'ACCEPT' },
    });
    expect(acceptOverlap.statusCode).toBe(409);
    expect(acceptOverlap.json().error.code).toBe(ERROR_CODES.SCHEDULE_CONFLICT);

    // Back-to-back gig (20:00 - 00:00) MUST succeed on both apply and accept!
    const applyBackToBack = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${gigBackToBack.id}/applications`,
      headers: { authorization: `Bearer ${drummer.accessToken}` },
      payload: { note: 'Salgo a las 20:00 de mi otro evento y llego puntual.' },
    });
    expect(applyBackToBack.statusCode).toBe(201);

    const acceptBackToBack = await app.inject({
      method: 'PATCH',
      url: `/api/v1/applications/${applyBackToBack.json().id}/decision`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { decision: 'ACCEPT' },
    });
    expect(acceptBackToBack.statusCode).toBe(200);
    expect(acceptBackToBack.json().status).toBe('ACCEPTED');
  });
});
