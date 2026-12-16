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

describe('Catalogs, Profiles & Privacy integration (PostgreSQL)', () => {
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

  it('serves Chiapas-first catalogs and protects private WhatsApp phone on public profile endpoints', async () => {
    const bootstrapRes = await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' });
    expect(bootstrapRes.statusCode).toBe(200);
    const bootstrap = bootstrapRes.json();
    expect(bootstrap.states[0].code).toBe('CHP');
    expect(bootstrap.instruments).toHaveLength(20);
    expect(bootstrap.genres).toHaveLength(15);

    const tuxtla = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'tuxtla-gutierrez',
    );
    const marimba = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'marimba');
    const bajo = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'bajo-electrico');
    const marimbaGenre = bootstrap.genres.find(
      (g: { slug: string }) => g.slug === 'marimba-tradicional',
    );

    const reg = await registerTestUser(app, {
      email: 'marimba.tuxtla@hueso.mx',
      displayName: 'Mateo Díaz',
      whatsappPhone: '9615550199',
    });

    const updateRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/me',
      headers: { authorization: `Bearer ${reg.accessToken}` },
      payload: {
        displayName: 'Mateo Díaz Marimba',
        municipalityId: tuxtla.id,
        bio: 'Marimba tradicional y versátil en Tuxtla y San Cristóbal.',
        yearsExperience: 10,
        whatsappPhone: '9615550199',
        ownsInstrument: true,
        ownsTransportation: true,
        instruments: [
          { instrumentId: marimba.id, proficiencyLevel: 'PRO', isPrimary: true },
          { instrumentId: bajo.id, proficiencyLevel: 'INTERMEDIATE', isPrimary: false },
        ],
        genreIds: [marimbaGenre.id],
        portfolioLinks: [
          {
            platform: 'YOUTUBE',
            label: 'Fiesta patronal Chiapa de Corzo',
            url: 'https://youtube.com/watch?v=chiapa2026',
          },
        ],
      },
    });
    expect(updateRes.statusCode).toBe(200);
    const myProfile = updateRes.json();
    expect(myProfile.whatsappPhone).toBe('529615550199');
    expect(myProfile.planTier).toBe('FREE');
    expect(myProfile.isProfileComplete).toBe(true);
    expect(myProfile.location.municipality.name).toBe('Tuxtla Gutiérrez');

    // Public profile MUST NEVER expose whatsappPhone, email, or planTier
    const publicRes = await app.inject({
      method: 'GET',
      url: `/api/v1/profiles/${reg.user.profileId}`,
    });
    expect(publicRes.statusCode).toBe(200);
    const publicProfile = publicRes.json();
    expect(publicProfile.displayName).toBe('Mateo Díaz Marimba');
    expect(publicProfile.whatsappPhone).toBeUndefined();
    expect(publicProfile.email).toBeUndefined();
    expect(publicProfile.planTier).toBeUndefined();
    expect(JSON.stringify(publicProfile)).not.toContain('9615550199');
    expect(JSON.stringify(publicProfile)).not.toContain('marimba.tuxtla@hueso.mx');

    // Weekly availability & manual blocked dates CRUD
    const weeklyRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/me/availability/weekly',
      headers: { authorization: `Bearer ${reg.accessToken}` },
      payload: {
        slots: [
          { dayOfWeek: 5, startTime: '18:00', endTime: '23:30', isAvailable: true },
          { dayOfWeek: 6, startTime: '14:00', endTime: '23:59', isAvailable: true },
        ],
      },
    });
    expect(weeklyRes.statusCode).toBe(200);
    expect(weeklyRes.json().slots).toHaveLength(2);
    expect(weeklyRes.json().slots[0].startTime).toBe('18:00');

    const block1 = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/availability/blocked',
      headers: { authorization: `Bearer ${reg.accessToken}` },
      payload: {
        startsAt: '2027-02-10T16:00:00-06:00',
        endsAt: '2027-02-10T20:00:00-06:00',
        reason: 'Ensayo privado',
      },
    });
    expect(block1.statusCode).toBe(201);

    // Adjacent back-to-back manual block (20:00-23:00) must succeed
    const blockAdjacent = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/availability/blocked',
      headers: { authorization: `Bearer ${reg.accessToken}` },
      payload: {
        startsAt: '2027-02-10T20:00:00-06:00',
        endsAt: '2027-02-10T23:00:00-06:00',
        reason: 'Evento nocturno',
      },
    });
    expect(blockAdjacent.statusCode).toBe(201);

    // Overlapping manual block must return 409 SCHEDULE_CONFLICT
    const blockConflict = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/availability/blocked',
      headers: { authorization: `Bearer ${reg.accessToken}` },
      payload: {
        startsAt: '2027-02-10T19:00:00-06:00',
        endsAt: '2027-02-10T21:00:00-06:00',
      },
    });
    expect(blockConflict.statusCode).toBe(409);
    expect(blockConflict.json().error.code).toBe(ERROR_CODES.SCHEDULE_CONFLICT);

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/profiles/me/availability/blocked/${block1.json().id}`,
      headers: { authorization: `Bearer ${reg.accessToken}` },
    });
    expect(delRes.statusCode).toBe(204);
  });

  it('serves 32 states, 124 Chiapas bootstrap municipalities, and accent-insensitive + alias location search', async () => {
    const bootstrapRes = await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' });
    expect(bootstrapRes.statusCode).toBe(200);
    const bootstrap = bootstrapRes.json();
    expect(bootstrap.states).toHaveLength(32);
    expect(bootstrap.municipalities).toHaveLength(124);

    const coitaRes = await app.inject({
      method: 'GET',
      url: '/api/v1/catalogs/locations?search=coita',
    });
    expect(coitaRes.statusCode).toBe(200);
    expect(coitaRes.json().municipalities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'Ocozocoautla de Espinosa',
          slug: 'ocozocoautla-de-espinosa',
        }),
      ]),
    );

    const sanCrisRes = await app.inject({
      method: 'GET',
      url: '/api/v1/catalogs/locations?search=san%20cris',
    });
    expect(sanCrisRes.statusCode).toBe(200);
    expect(sanCrisRes.json().municipalities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'San Cristóbal de las Casas',
          slug: 'san-cristobal-de-las-casas',
        }),
      ]),
    );

    const tuxtlaRes = await app.inject({
      method: 'GET',
      url: '/api/v1/catalogs/locations?search=Tuxtla%20Gutierrez',
    });
    expect(tuxtlaRes.statusCode).toBe(200);
    expect(tuxtlaRes.json().municipalities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'Tuxtla Gutiérrez',
          slug: 'tuxtla-gutierrez',
        }),
      ]),
    );

    const cdmxRes = await app.inject({
      method: 'GET',
      url: '/api/v1/catalogs/locations?search=CDMX',
    });
    expect(cdmxRes.statusCode).toBe(200);
    expect(cdmxRes.json().municipalities.length).toBeGreaterThanOrEqual(10);
  });
});
