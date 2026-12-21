import { ERROR_CODES } from '@hueso/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseHandle } from '../../infrastructure/database/client.js';
import { directRequests, gigs } from '../../infrastructure/database/schema/index.js';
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

describe('Phase 8: Verified Bilateral Stars & Reviews (PostgreSQL)', () => {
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

  it('exposes Phase 8 review routes cleanly in OpenAPI /docs/json', async () => {
    const res = await app.inject({ method: 'GET', url: '/docs/json' });
    expect(res.statusCode).toBe(200);
    const paths = Object.keys(res.json().paths ?? {});
    expect(paths).toContain('/api/v1/reviews');
    expect(paths).toContain('/api/v1/reviews/pending');
    expect(paths).toContain('/api/v1/reviews/mine');
    expect(paths).toContain('/api/v1/musicians/{userId}/reviews');
  });

  it('enforces strict anti-abuse rules (self, rating range, uncompleted, non-eligible, duplicate)', async () => {
    const bootstrap = (
      await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' })
    ).json();
    const tuxtla = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'tuxtla-gutierrez',
    );
    const trompeta = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'trompeta');
    const cumbia = bootstrap.genres.find((g: { slug: string }) => g.slug === 'cumbia');

    const organizer = await registerTestUser(app, {
      email: 'rev-org@hueso.mx',
      displayName: 'Org Reviews',
      whatsappPhone: '9619001111',
      municipalityId: tuxtla.id,
    });
    const acceptedMus = await registerTestUser(app, {
      email: 'rev-mus@hueso.mx',
      displayName: 'Musico Aceptado',
      whatsappPhone: '9619002222',
      municipalityId: tuxtla.id,
    });
    const rejectedMus = await registerTestUser(app, {
      email: 'rev-rej@hueso.mx',
      displayName: 'Musico Rechazado',
      whatsappPhone: '9619003333',
      municipalityId: tuxtla.id,
    });
    const stranger = await registerTestUser(app, {
      email: 'rev-str@hueso.mx',
      displayName: 'Extrano',
      whatsappPhone: '9619004444',
      municipalityId: tuxtla.id,
    });

    const gigRes = await app.inject({
      method: 'POST',
      url: '/api/v1/gigs',
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: {
        title: 'Hueso para validar reseñas',
        municipalityId: tuxtla.id,
        eventDate: addDaysIso(15),
        startTime: '19:00',
        endTime: '23:00',
        estimatedPayMxn: 2500,
        dressCode: 'FORMAL',
        slotsNeeded: 1,
        instrumentIds: [trompeta.id],
        primaryInstrumentId: trompeta.id,
        genreIds: [cumbia.id],
      },
    });
    const gigId = gigRes.json().id;

    const appAcc = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${gigId}/applications`,
      headers: { authorization: `Bearer ${acceptedMus.accessToken}` },
      payload: { matchedInstrumentId: trompeta.id },
    });
    const appRej = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${gigId}/applications`,
      headers: { authorization: `Bearer ${rejectedMus.accessToken}` },
      payload: { matchedInstrumentId: trompeta.id },
    });

    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: `/api/v1/applications/${appAcc.json().id}/decision`,
          headers: { authorization: `Bearer ${organizer.accessToken}` },
          payload: { decision: 'ACCEPT' },
        })
      ).statusCode,
    ).toBe(200);
    // Remaining pending application auto-rejected (slotsNeeded = 1).
    expect(appRej.statusCode).toBe(201);

    // Self-review -> 400 CANNOT_REVIEW_SELF
    const selfRes = await app.inject({
      method: 'POST',
      url: '/api/v1/reviews',
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: {
        sourceType: 'GIG',
        gigId,
        revieweeId: organizer.user.userId,
        rating: 5,
      },
    });
    expect(selfRes.statusCode).toBe(400);
    expect(selfRes.json().error.code).toBe(ERROR_CODES.CANNOT_REVIEW_SELF);

    // Rating out of 1..5 -> 400
    for (const badRating of [0, 6]) {
      const badRes = await app.inject({
        method: 'POST',
        url: '/api/v1/reviews',
        headers: { authorization: `Bearer ${organizer.accessToken}` },
        payload: {
          sourceType: 'GIG',
          gigId,
          revieweeId: acceptedMus.user.userId,
          rating: badRating,
        },
      });
      expect(badRes.statusCode).toBe(400);
    }

    // Future event (not completed) -> 400 EVENT_NOT_COMPLETED
    const futureRes = await app.inject({
      method: 'POST',
      url: '/api/v1/reviews',
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: {
        sourceType: 'GIG',
        gigId,
        revieweeId: acceptedMus.user.userId,
        rating: 5,
      },
    });
    expect(futureRes.statusCode).toBe(400);
    expect(futureRes.json().error.code).toBe(ERROR_CODES.EVENT_NOT_COMPLETED);

    // Rejected musician or stranger -> 403 REVIEW_NOT_ELIGIBLE
    for (const actor of [rejectedMus, stranger]) {
      const ineligibleRes = await app.inject({
        method: 'POST',
        url: '/api/v1/reviews',
        headers: { authorization: `Bearer ${actor.accessToken}` },
        payload: {
          sourceType: 'GIG',
          gigId,
          revieweeId: organizer.user.userId,
          rating: 5,
        },
      });
      expect(ineligibleRes.statusCode).toBe(403);
      expect(ineligibleRes.json().error.code).toBe(ERROR_CODES.REVIEW_NOT_ELIGIBLE);
    }

    // Organizer reviewing rejected musician -> 403 REVIEW_NOT_ELIGIBLE
    const orgRejRes = await app.inject({
      method: 'POST',
      url: '/api/v1/reviews',
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: {
        sourceType: 'GIG',
        gigId,
        revieweeId: rejectedMus.user.userId,
        rating: 1,
      },
    });
    expect(orgRejRes.statusCode).toBe(403);
    expect(orgRejRes.json().error.code).toBe(ERROR_CODES.REVIEW_NOT_ELIGIBLE);

    // Fast-forward gig into the past so it is completed
    const pastStart = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    const pastEnd = new Date(pastStart.getTime() + 4 * 60 * 60 * 1000);
    await dbHandle.db
      .update(gigs)
      .set({ startsAt: pastStart, endsAt: pastEnd })
      .where(eq(gigs.id, gigId));

    // First valid review -> 201
    const okRes = await app.inject({
      method: 'POST',
      url: '/api/v1/reviews',
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: {
        sourceType: 'GIG',
        gigId,
        revieweeId: acceptedMus.user.userId,
        rating: 5,
        tags: ['PUNTUAL', 'BUEN_NIVEL'],
        comment: 'Excelente suplente.',
      },
    });
    expect(okRes.statusCode).toBe(201);

    // Duplicate review -> 409 REVIEW_ALREADY_EXISTS
    const dupRes = await app.inject({
      method: 'POST',
      url: '/api/v1/reviews',
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: {
        sourceType: 'GIG',
        gigId,
        revieweeId: acceptedMus.user.userId,
        rating: 4,
      },
    });
    expect(dupRes.statusCode).toBe(409);
    expect(dupRes.json().error.code).toBe(ERROR_CODES.REVIEW_ALREADY_EXISTS);
  });

  it('supports bilateral reviews for gigs & direct requests, updates pending/flags, aggregates ratings, filters/sorts directory, and preserves privacy', async () => {
    const bootstrap = (
      await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' })
    ).json();
    const tuxtla = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'tuxtla-gutierrez',
    );
    const marimba = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'marimba');
    const cumbia = bootstrap.genres.find((g: { slug: string }) => g.slug === 'cumbia');

    const org = await registerTestUser(app, {
      email: 'bilat-org@hueso.mx',
      displayName: 'Org Bilateral',
      whatsappPhone: '9619110001',
      municipalityId: tuxtla.id,
    });
    const musA = await registerTestUser(app, {
      email: 'bilat-musa@hueso.mx',
      displayName: 'Musico Estrella',
      whatsappPhone: '9619110002',
      municipalityId: tuxtla.id,
    });
    const musB = await registerTestUser(app, {
      email: 'bilat-musb@hueso.mx',
      displayName: 'Musico Regular',
      whatsappPhone: '9619110003',
      municipalityId: tuxtla.id,
    });

    // 1. Open gig with musA
    const gigRes = await app.inject({
      method: 'POST',
      url: '/api/v1/gigs',
      headers: { authorization: `Bearer ${org.accessToken}` },
      payload: {
        title: 'Hueso Bilateral Publico',
        municipalityId: tuxtla.id,
        eventDate: addDaysIso(10),
        startTime: '18:00',
        endTime: '22:00',
        estimatedPayMxn: 3000,
        dressCode: 'FORMAL',
        slotsNeeded: 2,
        instrumentIds: [marimba.id],
        primaryInstrumentId: marimba.id,
        genreIds: [cumbia.id],
      },
    });
    const gigId = gigRes.json().id;

    const appA = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${gigId}/applications`,
      headers: { authorization: `Bearer ${musA.accessToken}` },
      payload: { matchedInstrumentId: marimba.id },
    });
    const appB = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${gigId}/applications`,
      headers: { authorization: `Bearer ${musB.accessToken}` },
      payload: { matchedInstrumentId: marimba.id },
    });
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/applications/${appA.json().id}/decision`,
      headers: { authorization: `Bearer ${org.accessToken}` },
      payload: { decision: 'ACCEPT' },
    });
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/applications/${appB.json().id}/decision`,
      headers: { authorization: `Bearer ${org.accessToken}` },
      payload: { decision: 'ACCEPT' },
    });

    // 2. Direct request with musA (with sensitive title/address/pay)
    const directRes = await app.inject({
      method: 'POST',
      url: '/api/v1/direct-requests',
      headers: { authorization: `Bearer ${org.accessToken}` },
      payload: {
        musicianId: musA.user.userId,
        title: 'Boda Secreta Mansión Privada',
        zoneDetail: 'Privada Los Pinos #99',
        municipalityId: tuxtla.id,
        instrumentId: marimba.id,
        genreId: cumbia.id,
        eventDate: addDaysIso(12),
        startTime: '20:00',
        endTime: '23:00',
        offeredPayMxn: 7777,
        dressCode: 'GALA',
      },
    });
    const directId = directRes.json().id;
    await app.inject({
      method: 'POST',
      url: `/api/v1/direct-requests/${directId}/accept`,
      headers: { authorization: `Bearer ${musA.accessToken}` },
    });

    // Fast-forward both engagements into the past
    const pastStart = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    const pastEnd = new Date(pastStart.getTime() + 3 * 60 * 60 * 1000);
    await dbHandle.db
      .update(gigs)
      .set({ startsAt: pastStart, endsAt: pastEnd })
      .where(eq(gigs.id, gigId));
    await dbHandle.db
      .update(directRequests)
      .set({ startsAt: pastStart, endsAt: pastEnd })
      .where(eq(directRequests.id, directId));

    // Pending reviews before submitting: org has 3 (musA gig, musB gig, musA direct)
    const orgPendingBefore = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/reviews/pending',
        headers: { authorization: `Bearer ${org.accessToken}` },
      })
    ).json().data;
    expect(orgPendingBefore).toHaveLength(3);

    // Flags before review
    const gigDetailBefore = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/gigs/${gigId}`,
        headers: { authorization: `Bearer ${musA.accessToken}` },
      })
    ).json();
    expect(gigDetailBefore.viewerContext.canReviewOrganizer).toBe(true);
    expect(gigDetailBefore.viewerContext.hasReviewedOrganizer).toBe(false);

    // Submit bilateral reviews
    // org -> musA (gig): 5
    await app.inject({
      method: 'POST',
      url: '/api/v1/reviews',
      headers: { authorization: `Bearer ${org.accessToken}` },
      payload: {
        sourceType: 'GIG',
        gigId,
        revieweeId: musA.user.userId,
        rating: 5,
        tags: ['PUNTUAL', 'BUEN_NIVEL'],
        comment: 'Impecable',
      },
    });
    // org -> musA (direct): 4
    await app.inject({
      method: 'POST',
      url: '/api/v1/reviews',
      headers: { authorization: `Bearer ${org.accessToken}` },
      payload: {
        sourceType: 'DIRECT_REQUEST',
        directRequestId: directId,
        revieweeId: musA.user.userId,
        rating: 4,
        tags: ['REPERTORIO_SOLIDO'],
      },
    });
    // org -> musB (gig): 3
    await app.inject({
      method: 'POST',
      url: '/api/v1/reviews',
      headers: { authorization: `Bearer ${org.accessToken}` },
      payload: {
        sourceType: 'GIG',
        gigId,
        revieweeId: musB.user.userId,
        rating: 3,
      },
    });
    // musA -> org (gig): 5
    await app.inject({
      method: 'POST',
      url: '/api/v1/reviews',
      headers: { authorization: `Bearer ${musA.accessToken}` },
      payload: {
        sourceType: 'GIG',
        gigId,
        revieweeId: org.user.userId,
        rating: 5,
        tags: ['PAGO_CUMPLIDO', 'BUENA_ORGANIZACION'],
      },
    });
    // musA -> org (direct): 5
    await app.inject({
      method: 'POST',
      url: '/api/v1/reviews',
      headers: { authorization: `Bearer ${musA.accessToken}` },
      payload: {
        sourceType: 'DIRECT_REQUEST',
        directRequestId: directId,
        revieweeId: org.user.userId,
        rating: 5,
      },
    });

    // Pending reviews cleared for org and musA
    const orgPendingAfter = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/reviews/pending',
        headers: { authorization: `Bearer ${org.accessToken}` },
      })
    ).json().data;
    expect(orgPendingAfter).toHaveLength(0);

    const musAPendingAfter = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/reviews/pending',
        headers: { authorization: `Bearer ${musA.accessToken}` },
      })
    ).json().data;
    expect(musAPendingAfter).toHaveLength(0);

    // Flags updated on gigs, applications, and direct requests
    const gigDetailAfter = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/gigs/${gigId}`,
        headers: { authorization: `Bearer ${musA.accessToken}` },
      })
    ).json();
    expect(gigDetailAfter.viewerContext.canReviewOrganizer).toBe(false);
    expect(gigDetailAfter.viewerContext.hasReviewedOrganizer).toBe(true);
    expect(gigDetailAfter.organizer.averageRating).toBe(5);
    expect(gigDetailAfter.organizer.reviewsCount).toBe(2);

    const gigAppsAfter = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/gigs/${gigId}/applications`,
        headers: { authorization: `Bearer ${org.accessToken}` },
      })
    ).json().data;
    const appAAfter = gigAppsAfter.find(
      (a: { applicantProfile: { userId: string } }) =>
        a.applicantProfile.userId === musA.user.userId,
    );
    expect(appAAfter.canReview).toBe(false);
    expect(appAAfter.hasReviewed).toBe(true);
    expect(appAAfter.applicantProfile.averageRating).toBe(4.5);
    expect(appAAfter.applicantProfile.reviewsCount).toBe(2);

    const myAppsAfter = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/applications/mine',
        headers: { authorization: `Bearer ${musA.accessToken}` },
      })
    ).json().data;
    expect(myAppsAfter[0].canReview).toBe(false);
    expect(myAppsAfter[0].hasReviewed).toBe(true);

    const directReceivedAfter = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/direct-requests/received',
        headers: { authorization: `Bearer ${musA.accessToken}` },
      })
    ).json().data;
    expect(directReceivedAfter[0].canReview).toBe(false);
    expect(directReceivedAfter[0].hasReviewed).toBe(true);

    const directSentAfter = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/direct-requests/sent',
        headers: { authorization: `Bearer ${org.accessToken}` },
      })
    ).json().data;
    expect(directSentAfter[0].canReview).toBe(false);
    expect(directSentAfter[0].hasReviewed).toBe(true);

    // Public reviews endpoint privacy check
    const pubReviewsRes = await app.inject({
      method: 'GET',
      url: `/api/v1/musicians/${musA.user.userId}/reviews`,
    });
    expect(pubReviewsRes.statusCode).toBe(200);
    const pubReviewsBody = pubReviewsRes.body;
    expect(pubReviewsBody).not.toContain('Boda Secreta Mansión Privada');
    expect(pubReviewsBody).not.toContain('Privada Los Pinos #99');
    expect(pubReviewsBody).not.toContain('7777');
    expect(pubReviewsBody).not.toContain('9619110001');
    expect(pubReviewsBody).not.toContain('9619110002');
    expect(pubReviewsBody).not.toContain('bilat-org@hueso.mx');

    const pubReviews = pubReviewsRes.json();
    expect(pubReviews.averageRating).toBe(4.5);
    expect(pubReviews.reviewsCount).toBe(2);
    expect(pubReviews.reviews).toHaveLength(2);
    expect(
      pubReviews.reviews.some((r: { contextLabel: string }) =>
        r.contextLabel.includes('Solicitud directa verificada'),
      ),
    ).toBe(true);

    // Directory sorting & minRating filtering
    const ratedList = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/musicians?sort=rating',
      })
    ).json().data;
    expect(ratedList[0].userId).toBe(org.user.userId);
    expect(ratedList[1].userId).toBe(musA.user.userId);
    expect(ratedList[2].userId).toBe(musB.user.userId);

    const min4List = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/musicians?minRating=4',
      })
    ).json().data;
    expect(min4List.map((m: { userId: string }) => m.userId)).toEqual(
      expect.arrayContaining([org.user.userId, musA.user.userId]),
    );
    expect(min4List.some((m: { userId: string }) => m.userId === musB.user.userId)).toBe(false);

    // /reviews/mine
    const myReviews = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/reviews/mine',
        headers: { authorization: `Bearer ${musA.accessToken}` },
      })
    ).json();
    expect(myReviews.averageRating).toBe(4.5);
    expect(myReviews.reviewsCount).toBe(2);
    expect(myReviews.received).toHaveLength(2);
    expect(myReviews.given).toHaveLength(2);
  });
});
