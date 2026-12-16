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

describe('Gigs, Applications, Privacy Gate & Dropout Revoke integration (PostgreSQL)', () => {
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

  it('executes full marketplace lifecycle: publish -> apply -> accept -> WhatsApp handoff -> revoke & reopen', async () => {
    const bootstrapRes = await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' });
    const bootstrap = bootstrapRes.json();
    const tuxtla = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'tuxtla-gutierrez',
    );
    const sancris = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'san-cristobal-de-las-casas',
    );
    const trompeta = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'trompeta');
    const marimba = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'marimba');
    const mariachi = bootstrap.genres.find((g: { slug: string }) => g.slug === 'mariachi');
    const versatil = bootstrap.genres.find((g: { slug: string }) => g.slug === 'versatil');

    const organizerNoPhone = await registerTestUser(app, {
      email: 'org.sin.tel@hueso.mx',
      displayName: 'Organizador Sin Teléfono',
    });

    // Cannot publish without WhatsApp phone
    const noPhoneGigRes = await app.inject({
      method: 'POST',
      url: '/api/v1/gigs',
      headers: { authorization: `Bearer ${organizerNoPhone.accessToken}` },
      payload: {
        title: 'Suplencia de trompeta',
        municipalityId: tuxtla.id,
        eventDate: '2027-03-15',
        startTime: '20:00',
        endTime: '23:00',
        estimatedPayMxn: 2000,
        dressCode: 'REGIONAL',
        instrumentIds: [trompeta.id],
        genreIds: [mariachi.id],
      },
    });
    expect(noPhoneGigRes.statusCode).toBe(422);
    expect(noPhoneGigRes.json().error.code).toBe(ERROR_CODES.WHATSAPP_PHONE_REQUIRED);

    const organizer = await registerTestUser(app, {
      email: 'org@hueso.mx',
      displayName: 'Grupo Real Chiapas',
      whatsappPhone: '9611110001',
      municipalityId: tuxtla.id,
    });
    const musicianA = await registerTestUser(app, {
      email: 'musico.a@hueso.mx',
      displayName: 'Luis Trompeta',
      whatsappPhone: '9612220002',
      municipalityId: tuxtla.id,
    });
    const musicianB = await registerTestUser(app, {
      email: 'musico.b@hueso.mx',
      displayName: 'Sofía Metales',
      whatsappPhone: '9613330003',
      municipalityId: tuxtla.id,
    });
    const musicianC = await registerTestUser(app, {
      email: 'musico.c@hueso.mx',
      displayName: 'Jorge Suplente',
      whatsappPhone: '9614440004',
      municipalityId: tuxtla.id,
    });

    // Musician A updates profile with Trompeta for instrumentMatch verification
    await app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/me',
      headers: { authorization: `Bearer ${musicianA.accessToken}` },
      payload: {
        displayName: 'Luis Trompeta',
        municipalityId: tuxtla.id,
        yearsExperience: 6,
        ownsInstrument: true,
        ownsTransportation: true,
        instruments: [{ instrumentId: trompeta.id, proficiencyLevel: 'PRO', isPrimary: true }],
        genreIds: [mariachi.id],
        portfolioLinks: [],
      },
    });

    // Publish two gigs: one normal in SanCris, one urgent in Tuxtla
    await app.inject({
      method: 'POST',
      url: '/api/v1/gigs',
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: {
        title: 'Toquín versátil fin de semana',
        municipalityId: sancris.id,
        eventDate: '2027-03-14',
        startTime: '19:00',
        endTime: '23:00',
        estimatedPayMxn: 1800,
        dressCode: 'FORMAL',
        isUrgent: false,
        instrumentIds: [marimba.id],
        genreIds: [versatil.id],
      },
    });

    const urgentGigRes = await app.inject({
      method: 'POST',
      url: '/api/v1/gigs',
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: {
        title: 'Suplencia urgente trompeta primera',
        municipalityId: tuxtla.id,
        zoneDetail: 'Salón Terán',
        eventDate: '2027-03-15',
        startTime: '20:00',
        endTime: '23:30',
        estimatedPayMxn: 2800,
        dressCode: 'REGIONAL',
        isUrgent: true,
        notes: 'Traer atril y traje negro de respaldo.',
        instrumentIds: [trompeta.id],
        primaryInstrumentId: trompeta.id,
        genreIds: [mariachi.id],
      },
    });
    expect(urgentGigRes.statusCode).toBe(201);
    const gig = urgentGigRes.json();

    // Feed prioritization puts urgent gig first and supports filtering
    const feedRes = await app.inject({
      method: 'GET',
      url: `/api/v1/gigs?instrumentId=${trompeta.id}&urgentOnly=true`,
    });
    expect(feedRes.statusCode).toBe(200);
    expect(feedRes.json().data).toHaveLength(1);
    expect(feedRes.json().data[0].id).toBe(gig.id);
    // Privacy gate: organizer phone never leaks in public feed or gig detail
    expect(JSON.stringify(feedRes.json())).not.toContain('9611110001');

    // Organizer cannot apply to own gig
    const selfApplyRes = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${gig.id}/applications`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { note: 'Yo mismo' },
    });
    expect(selfApplyRes.statusCode).toBe(400);
    expect(selfApplyRes.json().error.code).toBe(ERROR_CODES.CANNOT_APPLY_TO_OWN_GIG);

    // Musician A & B apply
    const applyARes = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${gig.id}/applications`,
      headers: { authorization: `Bearer ${musicianA.accessToken}` },
      payload: { matchedInstrumentId: trompeta.id, note: 'Disponible con transporte.' },
    });
    expect(applyARes.statusCode).toBe(201);
    const appA = applyARes.json();
    expect(appA.status).toBe('PENDING');
    expect(appA.whatsappHandoff).toBeNull();
    expect(JSON.stringify(appA)).not.toContain('9611110001');

    const applyBRes = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${gig.id}/applications`,
      headers: { authorization: `Bearer ${musicianB.accessToken}` },
      payload: { note: 'Toco trompeta.' },
    });
    expect(applyBRes.statusCode).toBe(201);
    expect(applyBRes.json().status).toBe('PENDING');

    // Organizer inspects pending applicants: phone & handoff MUST remain locked
    const pendingListRes = await app.inject({
      method: 'GET',
      url: `/api/v1/gigs/${gig.id}/applications`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
    });
    expect(pendingListRes.statusCode).toBe(200);
    const pendingApps = pendingListRes.json().data;
    expect(pendingApps).toHaveLength(2);
    expect(pendingApps[0].instrumentMatch).toBe(true);
    expect(pendingApps[0].whatsappHandoff).toBeNull();
    expect(pendingApps[1].whatsappHandoff).toBeNull();
    expect(JSON.stringify(pendingApps)).not.toContain('9612220002');
    expect(JSON.stringify(pendingApps)).not.toContain('9613330003');

    // Organizer ACCEPTS Musician A -> gig auto-fills, B auto-rejects, block created, bilateral WhatsApp unlocks
    const acceptARes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/applications/${appA.id}/decision`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { decision: 'ACCEPT' },
    });
    expect(acceptARes.statusCode).toBe(200);
    const acceptedAppA = acceptARes.json();
    expect(acceptedAppA.status).toBe('ACCEPTED');
    expect(acceptedAppA.whatsappHandoff).not.toBeNull();
    expect(acceptedAppA.whatsappHandoff.phoneDigits).toBe('529612220002');
    expect(acceptedAppA.whatsappHandoff.url).toContain('https://wa.me/529612220002?text=');

    // Musician A sees bilateral handoff pointing to organizer
    const myAppsARes = await app.inject({
      method: 'GET',
      url: '/api/v1/applications/mine',
      headers: { authorization: `Bearer ${musicianA.accessToken}` },
    });
    expect(myAppsARes.statusCode).toBe(200);
    expect(myAppsARes.json().data[0].whatsappHandoff.phoneDigits).toBe('529611110001');

    // Musician B was auto-rejected with NO handoff
    const myAppsBRes = await app.inject({
      method: 'GET',
      url: '/api/v1/applications/mine',
      headers: { authorization: `Bearer ${musicianB.accessToken}` },
    });
    expect(myAppsBRes.json().data[0].status).toBe('REJECTED');
    expect(myAppsBRes.json().data[0].whatsappHandoff).toBeNull();
    expect(JSON.stringify(myAppsBRes.json())).not.toContain('9611110001');

    // Gig is now FILLED
    const filledGigRes = await app.inject({ method: 'GET', url: `/api/v1/gigs/${gig.id}` });
    expect(filledGigRes.json().status).toBe('FILLED');

    // Musician A has GIG_ACCEPTED block and cannot delete it manually
    const blockedARes = await app.inject({
      method: 'GET',
      url: '/api/v1/profiles/me/availability/blocked',
      headers: { authorization: `Bearer ${musicianA.accessToken}` },
    });
    expect(blockedARes.json().data).toHaveLength(1);
    const autoBlockId = blockedARes.json().data[0].id;
    expect(blockedARes.json().data[0].source).toBe('GIG_ACCEPTED');

    const deleteAutoBlockRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/profiles/me/availability/blocked/${autoBlockId}`,
      headers: { authorization: `Bearer ${musicianA.accessToken}` },
    });
    expect(deleteAutoBlockRes.statusCode).toBe(409);
    expect(deleteAutoBlockRes.json().error.code).toBe(ERROR_CODES.CANNOT_DELETE_AUTOMATIC_BLOCK);

    // Dropout scenario: Musician A drops out -> Organizer revokes A's accepted application
    const revokeRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/applications/${appA.id}/revoke`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { reopenGig: true },
    });
    expect(revokeRes.statusCode).toBe(200);
    expect(revokeRes.json().status).toBe('REVOKED');
    expect(revokeRes.json().whatsappHandoff).toBeNull();

    // Musician A's automatic calendar block is removed
    const blockedAAfterRevoke = await app.inject({
      method: 'GET',
      url: '/api/v1/profiles/me/availability/blocked',
      headers: { authorization: `Bearer ${musicianA.accessToken}` },
    });
    expect(blockedAAfterRevoke.json().data).toHaveLength(0);

    // Gig automatically reopened FILLED -> OPEN
    const reopenedGigRes = await app.inject({ method: 'GET', url: `/api/v1/gigs/${gig.id}` });
    expect(reopenedGigRes.json().status).toBe('OPEN');

    // Musician C can now apply and be accepted cleanly
    const applyCRes = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${gig.id}/applications`,
      headers: { authorization: `Bearer ${musicianC.accessToken}` },
      payload: { note: 'Listo para cubrir la suplencia.' },
    });
    expect(applyCRes.statusCode).toBe(201);

    const acceptCRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/applications/${applyCRes.json().id}/decision`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { decision: 'ACCEPT' },
    });
    expect(acceptCRes.statusCode).toBe(200);
    expect(acceptCRes.json().status).toBe('ACCEPTED');
    expect(acceptCRes.json().whatsappHandoff.phoneDigits).toBe('529614440004');
  });

  it('edits OPEN gigs cleanly, enforces accepted-applicant locks, and rejects non-owner/non-open edits', async () => {
    const bootstrapRes = await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' });
    const bootstrap = bootstrapRes.json();
    const tuxtla = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'tuxtla-gutierrez',
    );
    const sancris = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'san-cristobal-de-las-casas',
    );
    const trompeta = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'trompeta');
    const saxofon = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'saxofon');
    const versatil = bootstrap.genres.find((g: { slug: string }) => g.slug === 'versatil');

    const organizer = await registerTestUser(app, {
      email: 'org.edit@hueso.mx',
      displayName: 'Orquesta Chiapas',
      whatsappPhone: '9611002000',
    });
    const musicianA = await registerTestUser(app, {
      email: 'mus.a.edit@hueso.mx',
      displayName: 'Andrea Sax',
      whatsappPhone: '9611002001',
    });
    const musicianB = await registerTestUser(app, {
      email: 'mus.b.edit@hueso.mx',
      displayName: 'Beto Trompeta',
      whatsappPhone: '9611002002',
    });
    const musicianC = await registerTestUser(app, {
      email: 'mus.c.edit@hueso.mx',
      displayName: 'Carlos Metales',
      whatsappPhone: '9611002003',
    });

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/gigs',
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: {
        title: 'Refuerzo de metales',
        municipalityId: tuxtla.id,
        eventDate: '2027-04-10',
        startTime: '19:00',
        endTime: '23:00',
        estimatedPayMxn: 1500,
        dressCode: 'FORMAL',
        slotsNeeded: 4,
        isUrgent: false,
        instrumentIds: [trompeta.id],
        genreIds: [versatil.id],
      },
    });
    expect(createRes.statusCode).toBe(201);
    const createdGig = createRes.json();

    // Non-owner cannot edit
    const nonOwnerEdit = await app.inject({
      method: 'PATCH',
      url: `/api/v1/gigs/${createdGig.id}`,
      headers: { authorization: `Bearer ${musicianA.accessToken}` },
      payload: { title: 'Intento ajeno' },
    });
    expect(nonOwnerEdit.statusCode).toBe(403);
    expect(nonOwnerEdit.json().error.code).toBe(ERROR_CODES.FORBIDDEN);

    // Owner edits OPEN gig with schedule/location re-canonicalization (overnight window)
    const ownerEdit = await app.inject({
      method: 'PATCH',
      url: `/api/v1/gigs/${createdGig.id}`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: {
        title: 'Refuerzo de sax y trompeta (nocturno)',
        municipalityId: sancris.id,
        eventDate: '2027-04-11',
        startTime: '21:00',
        endTime: '02:00',
        estimatedPayMxn: 2400,
        isUrgent: true,
        instrumentIds: [saxofon.id, trompeta.id],
        primaryInstrumentId: saxofon.id,
        notes: 'Cena incluida.',
      },
    });
    expect(ownerEdit.statusCode).toBe(200);
    const edited = ownerEdit.json();
    expect(edited.title).toBe('Refuerzo de sax y trompeta (nocturno)');
    expect(edited.municipality.id).toBe(sancris.id);
    expect(edited.eventDate).toBe('2027-04-11');
    expect(edited.startTime).toBe('21:00');
    expect(edited.endTime).toBe('02:00');
    expect(edited.endsNextDay).toBe(true);
    expect(edited.estimatedPayMxn).toBe(2400);
    expect(edited.instruments).toHaveLength(2);

    // Accept Musician A & Musician B (2 of 4 slots filled, gig remains OPEN); Musician C stays PENDING
    const appARes = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${createdGig.id}/applications`,
      headers: { authorization: `Bearer ${musicianA.accessToken}` },
      payload: {},
    });
    const appBRes = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${createdGig.id}/applications`,
      headers: { authorization: `Bearer ${musicianB.accessToken}` },
      payload: {},
    });
    const appCRes = await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${createdGig.id}/applications`,
      headers: { authorization: `Bearer ${musicianC.accessToken}` },
      payload: {},
    });

    await app.inject({
      method: 'PATCH',
      url: `/api/v1/applications/${appARes.json().id}/decision`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { decision: 'ACCEPT' },
    });
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/applications/${appBRes.json().id}/decision`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { decision: 'ACCEPT' },
    });

    // Cannot reschedule/change location once musicians are accepted
    const rescheduleAttempt = await app.inject({
      method: 'PATCH',
      url: `/api/v1/gigs/${createdGig.id}`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { startTime: '22:00' },
    });
    expect(rescheduleAttempt.statusCode).toBe(409);
    expect(rescheduleAttempt.json().error.code).toBe(
      ERROR_CODES.CANNOT_RESCHEDULE_WITH_ACCEPTED_APPLICANTS,
    );

    // Cannot reduce slotsNeeded below acceptedCount (2)
    const shrinkBelowAttempt = await app.inject({
      method: 'PATCH',
      url: `/api/v1/gigs/${createdGig.id}`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { slotsNeeded: 1 },
    });
    expect(shrinkBelowAttempt.statusCode).toBe(409);
    expect(shrinkBelowAttempt.json().error.code).toBe(ERROR_CODES.SLOTS_BELOW_ACCEPTED_COUNT);

    // Reducing slotsNeeded to match acceptedCount (2) updates metadata and transitions OPEN -> FILLED
    const tightenToFilledRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/gigs/${createdGig.id}`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { slotsNeeded: 2, estimatedPayMxn: 2600 },
    });
    expect(tightenToFilledRes.statusCode).toBe(200);
    expect(tightenToFilledRes.json().status).toBe('FILLED');
    expect(tightenToFilledRes.json().estimatedPayMxn).toBe(2600);

    // Pending Musician C was auto-rejected when gig became FILLED
    const appsAfterFill = await app.inject({
      method: 'GET',
      url: `/api/v1/gigs/${createdGig.id}/applications`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
    });
    const appC = appsAfterFill.json().data.find((a: { id: string }) => a.id === appCRes.json().id);
    expect(appC.status).toBe('REJECTED');

    // Editing a FILLED gig must fail with 409 GIG_NOT_OPEN
    const editFilledAttempt = await app.inject({
      method: 'PATCH',
      url: `/api/v1/gigs/${createdGig.id}`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { title: 'Editando hueso cerrado' },
    });
    expect(editFilledAttempt.statusCode).toBe(409);
    expect(editFilledAttempt.json().error.code).toBe(ERROR_CODES.GIG_NOT_OPEN);
  });
});
