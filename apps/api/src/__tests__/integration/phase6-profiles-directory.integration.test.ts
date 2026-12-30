import { ERROR_CODES } from '@hueso/shared';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MAX_AVATAR_BYTES, MAX_BANNER_BYTES } from '../../domain/ports/media-storage.port.js';
import type { DatabaseHandle } from '../../infrastructure/database/client.js';
import {
  createIntegrationApp,
  registerTestUser,
  resetTestData,
  setupTestDatabase,
} from './test-helpers.js';

// Minimal valid 1x1 PNG bytes
const VALID_PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082',
  'hex',
);

const VALID_JPEG_BYTES = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex');

function buildMultipartPayload(params: {
  fieldName?: string;
  filename: string;
  contentType: string;
  content: Buffer;
}): { payload: Buffer; headers: Record<string, string> } {
  const boundary = '----HuesoTestBoundary7MA4YWxkTrZu0gW';
  const fieldName = params.fieldName ?? 'avatar';
  const preamble = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="${fieldName}"; filename="${params.filename}"\r\n` +
      `Content-Type: ${params.contentType}\r\n\r\n`,
    'utf8',
  );
  const epilogue = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');

  return {
    payload: Buffer.concat([preamble, params.content, epilogue]),
    headers: {
      'content-type': `multipart/form-data; boundary=${boundary}`,
    },
  };
}

describe('Phase 6: Enriched Profiles, Avatar Upload, Directory & Handoff (PostgreSQL)', () => {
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

  it('saves 600-char bio, per-instrument experience levels, and up to 6 HTTPS portfolio links with FACEBOOK/WEBSITE', async () => {
    const bootstrap = (
      await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' })
    ).json();
    const tuxtla = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'tuxtla-gutierrez',
    );
    const trompeta = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'trompeta');
    const bajo = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'bajo-electrico');
    const versatil = bootstrap.genres.find((g: { slug: string }) => g.slug === 'versatil');

    const musician = await registerTestUser(app, {
      email: 'daniel.p6@hueso.mx',
      displayName: 'Daniel Camacho',
      whatsappPhone: '9615001122',
      municipalityId: tuxtla.id,
    });

    const bio600 = 'M'.repeat(600);
    const putRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/me',
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: {
        displayName: 'Daniel Camacho',
        municipalityId: tuxtla.id,
        bio: bio600,
        yearsExperience: 9,
        whatsappPhone: '9615001122',
        ownsInstrument: true,
        ownsTransportation: true,
        instruments: [
          { instrumentId: trompeta.id, proficiencyLevel: 'PRO', isPrimary: true },
          { instrumentId: bajo.id, proficiencyLevel: 'BASIC', isPrimary: false },
        ],
        genreIds: [versatil.id],
        portfolioLinks: [
          { platform: 'FACEBOOK', url: 'https://facebook.com/danielcamachomx' },
          {
            platform: 'WEBSITE',
            label: 'Sitio oficial',
            url: 'https://danielcamacho.mx',
          },
          { platform: 'INSTAGRAM', url: 'https://instagram.com/danielcamacho' },
        ],
      },
    });
    expect(putRes.statusCode).toBe(200);
    const saved = putRes.json();
    expect(saved.bio).toBe(bio600);
    expect(saved.instruments).toHaveLength(2);
    expect(
      saved.instruments.find((i: { instrument: { id: number } }) => i.instrument.id === trompeta.id)
        .proficiencyLevel,
    ).toBe('PRO');
    expect(
      saved.instruments.find((i: { instrument: { id: number } }) => i.instrument.id === bajo.id)
        .proficiencyLevel,
    ).toBe('BASIC');
    expect(saved.portfolioLinks).toHaveLength(3);
    expect(saved.portfolioLinks[0].label).toBe('Facebook');
    expect(saved.portfolioLinks[1].label).toBe('Sitio oficial');

    // PATCH partial update preserves bio & links while changing displayName
    const patchRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/profiles/me',
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: {
        displayName: 'Daniel C. Metales',
      },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().displayName).toBe('Daniel C. Metales');
    expect(patchRes.json().bio).toBe(bio600);
    expect(patchRes.json().portfolioLinks).toHaveLength(3);

    // Reject bio > 600 chars
    const longBioRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/profiles/me',
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: { bio: 'X'.repeat(601) },
    });
    expect(longBioRes.statusCode).toBe(400);
    expect(longBioRes.json().error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

    // Reject > 6 portfolio links
    const tooManyLinksRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/profiles/me',
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: {
        portfolioLinks: Array.from({ length: 7 }, (_, i) => ({
          platform: 'INSTAGRAM',
          url: `https://instagram.com/link${i}`,
        })),
      },
    });
    expect(tooManyLinksRes.statusCode).toBe(400);

    // Reject insecure or invalid URL
    const badUrlRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/profiles/me',
      headers: { authorization: `Bearer ${musician.accessToken}` },
      payload: {
        portfolioLinks: [{ platform: 'WEBSITE', url: 'http://inseguro.mx' }],
      },
    });
    expect(badUrlRes.statusCode).toBe(400);
  });

  it('handles POST /api/v1/profiles/me/avatar upload validation (PNG/JPEG ok, bad MIME & >3MB rejected)', async () => {
    const user = await registerTestUser(app, {
      email: 'avatar.p6@hueso.mx',
      displayName: 'Sofía Foto',
      whatsappPhone: '9615002233',
    });

    // Unauthenticated rejected
    const unauthPng = buildMultipartPayload({
      filename: 'foto.png',
      contentType: 'image/png',
      content: VALID_PNG_BYTES,
    });
    const unauthRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/avatar',
      headers: unauthPng.headers,
      payload: unauthPng.payload,
    });
    expect(unauthRes.statusCode).toBe(401);

    // Valid PNG upload
    const pngRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/avatar',
      headers: {
        authorization: `Bearer ${user.accessToken}`,
        ...unauthPng.headers,
      },
      payload: unauthPng.payload,
    });
    expect(pngRes.statusCode).toBe(200);
    const pngUrl = pngRes.json().avatarUrl as string;
    expect(pngUrl).toContain('/uploads/avatars/');
    expect(pngUrl).toMatch(/\.png$/);

    // Valid JPEG upload replaces avatarUrl
    const jpegPayload = buildMultipartPayload({
      filename: 'foto.jpg',
      contentType: 'image/jpeg',
      content: VALID_JPEG_BYTES,
    });
    const jpegRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/avatar',
      headers: {
        authorization: `Bearer ${user.accessToken}`,
        ...jpegPayload.headers,
      },
      payload: jpegPayload.payload,
    });
    expect(jpegRes.statusCode).toBe(200);
    const jpegUrl = jpegRes.json().avatarUrl as string;
    expect(jpegUrl).toMatch(/\.jpg$/);

    // Persisted on /profiles/me and /musicians/:userId
    const myProfileRes = await app.inject({
      method: 'GET',
      url: '/api/v1/profiles/me',
      headers: { authorization: `Bearer ${user.accessToken}` },
    });
    expect(myProfileRes.json().avatarUrl).toBe(jpegUrl);

    const publicRes = await app.inject({
      method: 'GET',
      url: `/api/v1/musicians/${user.user.userId}`,
    });
    expect(publicRes.statusCode).toBe(200);
    expect(publicRes.json().avatarUrl).toBe(jpegUrl);

    // Spoofed JPEG (plain text labeled image/jpeg with .jpg extension) rejected by magic bytes
    const spoofedAvatarPayload = buildMultipartPayload({
      fieldName: 'avatar',
      filename: 'fake.jpg',
      contentType: 'image/jpeg',
      content: Buffer.from('not a real jpeg image', 'utf8'),
    });
    const spoofedAvatarRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/avatar',
      headers: {
        authorization: `Bearer ${user.accessToken}`,
        ...spoofedAvatarPayload.headers,
      },
      payload: spoofedAvatarPayload.payload,
    });
    expect(spoofedAvatarRes.statusCode).toBe(400);
    expect(spoofedAvatarRes.json().error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

    // Invalid MIME rejected with 400
    const badMimePayload = buildMultipartPayload({
      filename: 'nota.txt',
      contentType: 'text/plain',
      content: Buffer.from('not an image', 'utf8'),
    });
    const badMimeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/avatar',
      headers: {
        authorization: `Bearer ${user.accessToken}`,
        ...badMimePayload.headers,
      },
      payload: badMimePayload.payload,
    });
    expect(badMimeRes.statusCode).toBe(400);
    expect(badMimeRes.json().error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

    // Oversized (> 3MB) payload rejected with 400
    const oversizedPayload = buildMultipartPayload({
      filename: 'huge.png',
      contentType: 'image/png',
      content: Buffer.alloc(MAX_AVATAR_BYTES + 1024, 0xab),
    });
    const oversizedRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/avatar',
      headers: {
        authorization: `Bearer ${user.accessToken}`,
        ...oversizedPayload.headers,
      },
      payload: oversizedPayload.payload,
    });
    expect(oversizedRes.statusCode).toBe(400);
    expect(oversizedRes.json().error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
  });

  it('handles POST/DELETE /api/v1/profiles/me/banner validation, public exposure, and privacy', async () => {
    const user = await registerTestUser(app, {
      email: 'banner.p6@hueso.mx',
      displayName: 'Carlos Portada',
      whatsappPhone: '9615003344',
    });

    // Unauthenticated POST & DELETE rejected
    const unauthPng = buildMultipartPayload({
      fieldName: 'banner',
      filename: 'portada.png',
      contentType: 'image/png',
      content: VALID_PNG_BYTES,
    });
    const unauthPostRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/banner',
      headers: unauthPng.headers,
      payload: unauthPng.payload,
    });
    expect(unauthPostRes.statusCode).toBe(401);

    const unauthDelRes = await app.inject({
      method: 'DELETE',
      url: '/api/v1/profiles/me/banner',
    });
    expect(unauthDelRes.statusCode).toBe(401);

    // Valid PNG upload
    const pngRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/banner',
      headers: {
        authorization: `Bearer ${user.accessToken}`,
        ...unauthPng.headers,
      },
      payload: unauthPng.payload,
    });
    expect(pngRes.statusCode).toBe(200);
    const pngUrl = pngRes.json().bannerUrl as string;
    expect(pngUrl).toContain('/uploads/banners/');
    expect(pngUrl).toMatch(/\.png$/);

    // Valid JPEG upload replaces bannerUrl
    const jpegPayload = buildMultipartPayload({
      fieldName: 'banner',
      filename: 'portada.jpg',
      contentType: 'image/jpeg',
      content: VALID_JPEG_BYTES,
    });
    const jpegRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/banner',
      headers: {
        authorization: `Bearer ${user.accessToken}`,
        ...jpegPayload.headers,
      },
      payload: jpegPayload.payload,
    });
    expect(jpegRes.statusCode).toBe(200);
    const jpegUrl = jpegRes.json().bannerUrl as string;
    expect(jpegUrl).toContain('/uploads/banners/');
    expect(jpegUrl).toMatch(/\.jpg$/);

    // Image between 3MB and 5MB succeeds for banner (proves plugin limit is 5MB)
    const midSizedPayload = buildMultipartPayload({
      fieldName: 'banner',
      filename: 'escenario.jpg',
      contentType: 'image/jpeg',
      content: Buffer.concat([VALID_JPEG_BYTES, Buffer.alloc(MAX_AVATAR_BYTES + 256 * 1024, 0x00)]),
    });
    const midSizedRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/banner',
      headers: {
        authorization: `Bearer ${user.accessToken}`,
        ...midSizedPayload.headers,
      },
      payload: midSizedPayload.payload,
    });
    expect(midSizedRes.statusCode).toBe(200);
    const savedBannerUrl = midSizedRes.json().bannerUrl as string;
    expect(savedBannerUrl).toContain('/uploads/banners/');
    expect(savedBannerUrl).toMatch(/\.jpg$/);

    // Persisted on /profiles/me and /musicians/:userId with zero private leaks
    const myProfileRes = await app.inject({
      method: 'GET',
      url: '/api/v1/profiles/me',
      headers: { authorization: `Bearer ${user.accessToken}` },
    });
    expect(myProfileRes.statusCode).toBe(200);
    expect(myProfileRes.json().bannerUrl).toBe(savedBannerUrl);

    const publicRes = await app.inject({
      method: 'GET',
      url: `/api/v1/musicians/${user.user.userId}`,
    });
    expect(publicRes.statusCode).toBe(200);
    const publicJson = publicRes.json();
    expect(publicJson.bannerUrl).toBe(savedBannerUrl);
    expect(publicJson.whatsappPhone).toBeUndefined();
    expect(publicJson.email).toBeUndefined();
    expect(publicJson.planTier).toBeUndefined();
    expect(JSON.stringify(publicJson)).not.toContain('9615003344');
    expect(JSON.stringify(publicJson)).not.toContain('banner.p6@hueso.mx');

    // Spoofed JPEG (plain text labeled image/jpeg with .jpg extension) rejected by magic bytes
    const spoofedPayload = buildMultipartPayload({
      fieldName: 'banner',
      filename: 'fake.jpg',
      contentType: 'image/jpeg',
      content: Buffer.from('not a real jpeg image', 'utf8'),
    });
    const spoofedRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/banner',
      headers: {
        authorization: `Bearer ${user.accessToken}`,
        ...spoofedPayload.headers,
      },
      payload: spoofedPayload.payload,
    });
    expect(spoofedRes.statusCode).toBe(400);
    expect(spoofedRes.json().error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

    // Invalid MIME rejected with 400
    const badMimePayload = buildMultipartPayload({
      fieldName: 'banner',
      filename: 'nota.txt',
      contentType: 'text/plain',
      content: Buffer.from('not an image', 'utf8'),
    });
    const badMimeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/banner',
      headers: {
        authorization: `Bearer ${user.accessToken}`,
        ...badMimePayload.headers,
      },
      payload: badMimePayload.payload,
    });
    expect(badMimeRes.statusCode).toBe(400);
    expect(badMimeRes.json().error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

    // Oversized (> 5MB) payload rejected with 400
    const oversizedPayload = buildMultipartPayload({
      fieldName: 'banner',
      filename: 'gigante.png',
      contentType: 'image/png',
      content: Buffer.alloc(MAX_BANNER_BYTES + 1024, 0xab),
    });
    const oversizedRes = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/me/banner',
      headers: {
        authorization: `Bearer ${user.accessToken}`,
        ...oversizedPayload.headers,
      },
      payload: oversizedPayload.payload,
    });
    expect(oversizedRes.statusCode).toBe(400);
    expect(oversizedRes.json().error.code).toBe(ERROR_CODES.VALIDATION_ERROR);

    // DELETE clears banner_url to null across /profiles/me and /musicians/:userId
    const delRes = await app.inject({
      method: 'DELETE',
      url: '/api/v1/profiles/me/banner',
      headers: { authorization: `Bearer ${user.accessToken}` },
    });
    expect(delRes.statusCode).toBe(204);

    const myAfterDel = await app.inject({
      method: 'GET',
      url: '/api/v1/profiles/me',
      headers: { authorization: `Bearer ${user.accessToken}` },
    });
    expect(myAfterDel.statusCode).toBe(200);
    expect(myAfterDel.json().bannerUrl).toBeNull();

    const publicAfterDel = await app.inject({
      method: 'GET',
      url: `/api/v1/musicians/${user.user.userId}`,
    });
    expect(publicAfterDel.statusCode).toBe(200);
    const publicAfterDelJson = publicAfterDel.json();
    expect(publicAfterDelJson.bannerUrl).toBeNull();
    expect(publicAfterDelJson.whatsappPhone).toBeUndefined();
    expect(publicAfterDelJson.email).toBeUndefined();
    expect(JSON.stringify(publicAfterDelJson)).not.toContain('9615003344');
    expect(JSON.stringify(publicAfterDelJson)).not.toContain('banner.p6@hueso.mx');

    // OpenAPI spec exposes POST and DELETE /api/v1/profiles/me/banner
    const specRes = await app.inject({ method: 'GET', url: '/docs/json' });
    expect(specRes.statusCode).toBe(200);
    const bannerPath = specRes.json().paths['/api/v1/profiles/me/banner'];
    expect(bannerPath?.post).toBeDefined();
    expect(bannerPath?.delete).toBeDefined();
  });

  it('filters public musician directory and NEVER leaks email or whatsappPhone', async () => {
    const bootstrap = (
      await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' })
    ).json();
    const coita = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'ocozocoautla-de-espinosa',
    );
    const tuxtla = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'tuxtla-gutierrez',
    );
    const trompeta = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'trompeta');
    const marimba = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'marimba');
    const cumbia = bootstrap.genres.find((g: { slug: string }) => g.slug === 'cumbia');
    const mariachi = bootstrap.genres.find((g: { slug: string }) => g.slug === 'mariachi');

    const m1 = await registerTestUser(app, {
      email: 'privado.uno@hueso.mx',
      displayName: 'Mateo Trompeta',
      whatsappPhone: '9617771111',
      municipalityId: coita.id,
    });
    const m2 = await registerTestUser(app, {
      email: 'privado.dos@hueso.mx',
      displayName: 'Valeria Marimba',
      whatsappPhone: '9618882222',
      municipalityId: tuxtla.id,
    });
    const m3 = await registerTestUser(app, {
      email: 'privado.tres@hueso.mx',
      displayName: 'Andrés Principiante',
      whatsappPhone: '9619993333',
      municipalityId: tuxtla.id,
    });

    await app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/me',
      headers: { authorization: `Bearer ${m1.accessToken}` },
      payload: {
        displayName: 'Mateo Trompeta',
        municipalityId: coita.id,
        bio: 'Especialista en bodas y mariachi en Coita.',
        yearsExperience: 12,
        ownsInstrument: true,
        ownsTransportation: true,
        instruments: [{ instrumentId: trompeta.id, proficiencyLevel: 'PRO', isPrimary: true }],
        genreIds: [mariachi.id],
        portfolioLinks: [{ platform: 'YOUTUBE', url: 'https://youtube.com/watch?v=mateo' }],
      },
    });
    await app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/me',
      headers: { authorization: `Bearer ${m2.accessToken}` },
      payload: {
        displayName: 'Valeria Marimba',
        municipalityId: tuxtla.id,
        bio: 'Marimba orquesta para cumbia y eventos.',
        yearsExperience: 7,
        ownsInstrument: true,
        ownsTransportation: false,
        instruments: [{ instrumentId: marimba.id, proficiencyLevel: 'ADVANCED', isPrimary: true }],
        genreIds: [cumbia.id],
        portfolioLinks: [],
      },
    });
    await app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/me',
      headers: { authorization: `Bearer ${m3.accessToken}` },
      payload: {
        displayName: 'Andrés Principiante',
        municipalityId: tuxtla.id,
        bio: 'Aprendiendo trompeta versátil.',
        yearsExperience: 1,
        ownsInstrument: true,
        ownsTransportation: false,
        instruments: [{ instrumentId: trompeta.id, proficiencyLevel: 'BASIC', isPrimary: true }],
        genreIds: [cumbia.id],
        portfolioLinks: [],
      },
    });

    // All musicians directory + STRICT privacy check
    const allRes = await app.inject({ method: 'GET', url: '/api/v1/musicians' });
    expect(allRes.statusCode).toBe(200);
    expect(allRes.json().data).toHaveLength(3);
    const allRaw = JSON.stringify(allRes.json());
    for (const secret of [
      'privado.uno@hueso.mx',
      'privado.dos@hueso.mx',
      'privado.tres@hueso.mx',
      '9617771111',
      '9618882222',
      '9619993333',
      '"whatsappPhone"',
      '"email"',
      '"planTier"',
    ]) {
      expect(allRaw).not.toContain(secret);
    }

    // Filter by instrument + experienceLevel alias PROFESSIONAL
    const proTrumpetRes = await app.inject({
      method: 'GET',
      url: `/api/v1/musicians?instrumentId=${trompeta.id}&experienceLevel=PROFESSIONAL`,
    });
    expect(proTrumpetRes.statusCode).toBe(200);
    expect(proTrumpetRes.json().data).toHaveLength(1);
    expect(proTrumpetRes.json().data[0].userId).toBe(m1.user.userId);
    expect(proTrumpetRes.json().data[0].linksCount).toBe(1);

    // Filter by municipality alias query "coita"
    const coitaSearchRes = await app.inject({
      method: 'GET',
      url: '/api/v1/musicians?q=coita',
    });
    expect(coitaSearchRes.statusCode).toBe(200);
    expect(coitaSearchRes.json().data).toHaveLength(1);
    expect(coitaSearchRes.json().data[0].userId).toBe(m1.user.userId);

    // Filter by genre + municipalityId
    const cumbiaTuxtlaRes = await app.inject({
      method: 'GET',
      url: `/api/v1/musicians?genreId=${cumbia.id}&municipalityId=${tuxtla.id}`,
    });
    expect(cumbiaTuxtlaRes.statusCode).toBe(200);
    expect(cumbiaTuxtlaRes.json().data).toHaveLength(2);

    // Public profile by userId + STRICT privacy check
    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/v1/musicians/${m1.user.userId}`,
    });
    expect(detailRes.statusCode).toBe(200);
    const detail = detailRes.json();
    expect(detail.displayName).toBe('Mateo Trompeta');
    expect(detail.portfolioLinks).toHaveLength(1);
    expect(detail.completedGigsCount).toBe(0);
    expect(detail.whatsappPhone).toBeUndefined();
    expect(detail.email).toBeUndefined();
    expect(JSON.stringify(detail)).not.toContain('9617771111');
    expect(JSON.stringify(detail)).not.toContain('privado.uno@hueso.mx');

    // Unknown userId returns 404
    const notFoundRes = await app.inject({
      method: 'GET',
      url: '/api/v1/musicians/00000000-0000-4000-8000-000000000099',
    });
    expect(notFoundRes.statusCode).toBe(404);
  });

  it('returns whatsappHandoffUrl in /applications/mine ONLY for ACCEPTED applications', async () => {
    const bootstrap = (
      await app.inject({ method: 'GET', url: '/api/v1/catalogs/bootstrap' })
    ).json();
    const tuxtla = bootstrap.municipalities.find(
      (m: { slug: string }) => m.slug === 'tuxtla-gutierrez',
    );
    const trompeta = bootstrap.instruments.find((i: { slug: string }) => i.slug === 'trompeta');
    const versatil = bootstrap.genres.find((g: { slug: string }) => g.slug === 'versatil');

    const organizer = await registerTestUser(app, {
      email: 'org.handoff@hueso.mx',
      displayName: 'Org Handoff',
      whatsappPhone: '9614445566',
      municipalityId: tuxtla.id,
    });
    const acceptedMusician = await registerTestUser(app, {
      email: 'acep.handoff@hueso.mx',
      displayName: 'Músico Aceptado',
      whatsappPhone: '9611112222',
    });
    const pendingMusician = await registerTestUser(app, {
      email: 'pend.handoff@hueso.mx',
      displayName: 'Músico Pendiente',
      whatsappPhone: '9613334444',
    });
    const rejectedMusician = await registerTestUser(app, {
      email: 'rech.handoff@hueso.mx',
      displayName: 'Músico Rechazado',
      whatsappPhone: '9615556666',
    });

    const gig = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/gigs',
        headers: { authorization: `Bearer ${organizer.accessToken}` },
        payload: {
          title: 'Boda en salón campestre',
          municipalityId: tuxtla.id,
          eventDate: '2027-05-10',
          startTime: '20:00',
          endTime: '23:30',
          estimatedPayMxn: 2500,
          dressCode: 'FORMAL',
          slotsNeeded: 2,
          instrumentIds: [trompeta.id],
          genreIds: [versatil.id],
        },
      })
    ).json();

    const appAccepted = (
      await app.inject({
        method: 'POST',
        url: `/api/v1/gigs/${gig.id}/applications`,
        headers: { authorization: `Bearer ${acceptedMusician.accessToken}` },
        payload: {},
      })
    ).json();
    await app.inject({
      method: 'POST',
      url: `/api/v1/gigs/${gig.id}/applications`,
      headers: { authorization: `Bearer ${pendingMusician.accessToken}` },
      payload: {},
    });
    const appRejected = (
      await app.inject({
        method: 'POST',
        url: `/api/v1/gigs/${gig.id}/applications`,
        headers: { authorization: `Bearer ${rejectedMusician.accessToken}` },
        payload: {},
      })
    ).json();

    // Accept one, reject one, leave one pending
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/applications/${appAccepted.id}/decision`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { decision: 'ACCEPT' },
    });
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/applications/${appRejected.id}/decision`,
      headers: { authorization: `Bearer ${organizer.accessToken}` },
      payload: { decision: 'REJECT' },
    });

    const acceptedMine = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/applications/mine',
        headers: { authorization: `Bearer ${acceptedMusician.accessToken}` },
      })
    ).json();
    expect(acceptedMine.data[0].status).toBe('ACCEPTED');
    expect(acceptedMine.data[0].whatsappHandoffUrl).toContain('https://wa.me/529614445566?text=');

    const pendingMine = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/applications/mine',
        headers: { authorization: `Bearer ${pendingMusician.accessToken}` },
      })
    ).json();
    expect(pendingMine.data[0].status).toBe('PENDING');
    expect(pendingMine.data[0].whatsappHandoffUrl).toBeNull();
    expect(JSON.stringify(pendingMine)).not.toContain('9614445566');

    const rejectedMine = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/applications/mine',
        headers: { authorization: `Bearer ${rejectedMusician.accessToken}` },
      })
    ).json();
    expect(rejectedMine.data[0].status).toBe('REJECTED');
    expect(rejectedMine.data[0].whatsappHandoffUrl).toBeNull();
    expect(JSON.stringify(rejectedMine)).not.toContain('9614445566');

    // OpenAPI spec exposes new Phase 6 routes
    const specRes = await app.inject({ method: 'GET', url: '/docs/json' });
    expect(specRes.statusCode).toBe(200);
    const paths = specRes.json().paths;
    expect(paths['/api/v1/musicians']).toBeDefined();
    expect(paths['/api/v1/musicians/{userId}']).toBeDefined();
    expect(paths['/api/v1/profiles/me/avatar']).toBeDefined();
  });
});
