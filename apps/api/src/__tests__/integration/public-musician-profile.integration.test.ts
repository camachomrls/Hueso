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

describe('Public read-only /musician/[id] endpoints & strict privacy (PostgreSQL)', () => {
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

  it('serves profile, calendar, and reviews without JWT, hides private fields, protects POST /direct-requests, and returns clean 404s', async () => {
    const bootstrap = (
      await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' })
    ).json();
    const tuxtla = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'tuxtla-gutierrez',
    );
    const marimba = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'marimba');
    const cumbia = bootstrap.genres.find((g: { slug: string }) => g.slug === 'cumbia');

    const musician = await registerTestUser(app, {
      email: 'musico.privado@hueso.mx',
      displayName: 'Elena Marimba',
      whatsappPhone: '9614449988',
      municipalityId: tuxtla.id,
    });
    const organizer = await registerTestUser(app, {
      email: 'organizador.privado@hueso.mx',
      displayName: 'Agrupación Los Altos',
      whatsappPhone: '9613337766',
      municipalityId: tuxtla.id,
    });

    // Update musician profile with bio, instrument, genre, and portfolio link
    const putProfileRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/me',
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: {
        displayName: 'Elena Marimba',
        municipalityId: tuxtla.id,
        bio: 'Marimbista profesional para eventos y suplencias en Chiapas.',
        yearsExperience: 8,
        whatsappPhone: '9614449988',
        ownsInstrument: true,
        ownsTransportation: true,
        instruments: [{ instrumentId: marimba.id, proficiencyLevel: 'PRO', isPrimary: true }],
        genreIds: [cumbia.id],
        portfolioLinks: [{ platform: 'INSTAGRAM', url: 'https://instagram.com/elenamarimba' }],
      },
    });
    expect(putProfileRes.statusCode).toBe(200);

    // Add a manual blocked date with a private reason that MUST NOT leak publicly
    const privateReason = 'Boda privada familia Pérez';
    const blockRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/availability/blocked',
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: {
        startsAt: '2026-12-20T18:00:00-06:00',
        endsAt: '2026-12-20T23:00:00-06:00',
        reason: privateReason,
      },
    });
    expect(blockRes.statusCode).toBe(201);

    // Create a gig, accept the musician, then mark it completed in DB so a verified review is eligible
    const privateGigTitle = 'Cena secreta directiva';
    const gigRes = await app.inject({
      method: 'POST',
      url: '/api/v1/gigs',
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: {
        title: privateGigTitle,
        municipalityId: tuxtla.id,
        eventDate: '2027-01-15',
        startTime: '19:00',
        endTime: '22:00',
        estimatedPayMxn: 2200,
        dressCode: 'FORMAL',
        slotsNeeded: 1,
        instrumentIds: [marimba.id],
        genreIds: [cumbia.id],
      },
    });
    expect(gigRes.statusCode).toBe(201);
    const pastGig = gigRes.json();

    const application = (
      await app.inject({
        method: 'POST',
        url: `/api/v1/gigs/${pastGig.id}/applications`,
        headers: { authorization: `Bearer ${musician.accessToken}` },
        payload: {},
      })
    ).json();

    const acceptRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/applications/${application.id}/decision`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { decision: 'ACCEPT' },
    });
    expect(acceptRes.statusCode).toBe(200);

    await dbHandle.db.execute(
      sql`UPDATE gigs SET starts_at = '2025-11-10T19:00:00-06:00', ends_at = '2025-11-10T22:00:00-06:00' WHERE id = ${pastGig.id}`,
    );

    const reviewRes = await app.inject({
      method: 'POST',
      url: '/api/v1/reviews',
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: {
        sourceType: 'GIG',
        gigId: pastGig.id,
        revieweeId: musician.user.userId,
        rating: 5,
        tags: ['PUNTUAL', 'BUEN_NIVEL'],
        comment: 'Excelente ejecución y puntualidad.',
      },
    });
    expect(reviewRes.statusCode).toBe(201);

    // 1. Unauthenticated GET /api/v1/musicians/:userId
    const profileRes = await app.inject({
      method: 'GET',
      url: `/api/v1/musicians/${musician.user.userId}`,
    });
    expect(profileRes.statusCode).toBe(200);
    const profileBody = profileRes.json();
    expect(profileBody.displayName).toBe('Elena Marimba');
    expect(profileBody.bio).toBe('Marimbista profesional para eventos y suplencias en Chiapas.');
    expect(profileBody.instruments).toHaveLength(1);
    expect(profileBody.genres).toHaveLength(1);
    expect(profileBody.location.municipality.name).toBe('Tuxtla Gutiérrez');
    expect(profileBody.averageRating).toBe(5);
    expect(profileBody.reviewsCount).toBe(1);
    expect(profileBody.bannerUrl).toBeNull();
    const profileRaw = JSON.stringify(profileBody);
    for (const secret of [
      'musico.privado@hueso.mx',
      'organizador.privado@hueso.mx',
      '9614449988',
      '9613337766',
      '"email"',
      '"whatsappPhone"',
      '"planTier"',
      '"passwordHash"',
    ]) {
      expect(profileRaw).not.toContain(secret);
    }

    // 2. Unauthenticated GET /api/v1/musicians/:userId/calendar
    const calendarRes = await app.inject({
      method: 'GET',
      url: `/api/v1/musicians/${musician.user.userId}/calendar?month=2026-12`,
    });
    expect(calendarRes.statusCode).toBe(200);
    const calendarBody = calendarRes.json();
    const dec20 = calendarBody.days.find((d: { date: string }) => d.date === '2026-12-20');
    expect(dec20.status).not.toBe('AVAILABLE');
    expect(dec20.busyWindows[0]?.reason).toBe('BLOCKED');
    const calendarRaw = JSON.stringify(calendarBody);
    for (const secret of [
      privateReason,
      privateGigTitle,
      'musico.privado@hueso.mx',
      'organizador.privado@hueso.mx',
      '9614449988',
      '9613337766',
    ]) {
      expect(calendarRaw).not.toContain(secret);
    }

    // 3. Unauthenticated GET /api/v1/musicians/:userId/reviews
    const reviewsRes = await app.inject({
      method: 'GET',
      url: `/api/v1/musicians/${musician.user.userId}/reviews`,
    });
    expect(reviewsRes.statusCode).toBe(200);
    const reviewsBody = reviewsRes.json();
    expect(reviewsBody.reviews).toHaveLength(1);
    expect(reviewsBody.reviews[0].reviewer.displayName).toBe('Agrupación Los Altos');
    const reviewsRaw = JSON.stringify(reviewsBody);
    for (const secret of [
      'musico.privado@hueso.mx',
      'organizador.privado@hueso.mx',
      '9614449988',
      '9613337766',
      privateGigTitle,
      '"email"',
      '"whatsappPhone"',
    ]) {
      expect(reviewsRaw).not.toContain(secret);
    }

    // 4. Write endpoint POST /api/v1/direct-requests MUST remain 401 without JWT
    const unauthDirectRes = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      payload: {
        musicianId: musician.user.userId,
        title: 'Intento sin sesión',
        municipalityId: tuxtla.id,
        instrumentId: marimba.id,
        eventDate: '2027-02-15',
        startTime: '20:00',
        endTime: '23:00',
        offeredPayMxn: 2000,
        dressCode: 'FORMAL',
      },
    });
    expect(unauthDirectRes.statusCode).toBe(401);
    expect(unauthDirectRes.json().error.code).toBe(ERROR_CODES.UNAUTHORIZED);

    // 5. Non-existent UUID on all 3 public GET routes returns clean 404 without stack trace
    const missingUserId = '00000000-0000-4000-8000-000000000099';
    for (const url of [
      `/api/v1/musicians/${missingUserId}`,
      `/api/v1/musicians/${missingUserId}/calendar?month=2026-12`,
      `/api/v1/musicians/${missingUserId}/reviews`,
    ]) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(404);
      const body = res.json();
      expect(body.error?.code).toBeDefined();
      expect(body.error?.message).toBeTruthy();
      expect(body.stack).toBeUndefined();
      expect(JSON.stringify(body)).not.toContain('node_modules');
    }
  });
});
