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

describe('Auth & OpenAPI integration (PostgreSQL)', () => {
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

  it('registers, logs in, reads /me, and rejects duplicate emails or bad credentials', async () => {
    const reg = await registerTestUser(app, {
      email: 'carlos.marimba@hueso.mx',
      displayName: 'Carlos Marimba',
      whatsappPhone: '9611234567',
    });

    expect(reg.user.email).toBe('carlos.marimba@hueso.mx');
    expect(reg.user.whatsappPhone).toBe('529611234567');
    expect(reg.user.isProfileComplete).toBe(false);

    const dupRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: {
        email: 'CARLOS.MARIMBA@HUESO.MX',
        password: 'OtraClave123',
        displayName: 'Duplicado',
      },
    });
    expect(dupRes.statusCode).toBe(409);
    expect(dupRes.json().error.code).toBe(ERROR_CODES.EMAIL_ALREADY_REGISTERED);

    const badLoginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        email: 'carlos.marimba@hueso.mx',
        password: 'WrongPassword',
      },
    });
    expect(badLoginRes.statusCode).toBe(401);
    expect(badLoginRes.json().error.code).toBe(ERROR_CODES.INVALID_CREDENTIALS);

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        email: 'carlos.marimba@hueso.mx',
        password: 'ClaveSegura123',
      },
    });
    expect(loginRes.statusCode).toBe(200);
    const loginBody = loginRes.json();

    const meRes = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: {
        authorization: `Bearer ${loginBody.accessToken}`,
      },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().userId).toBe(reg.user.userId);
  });

  it('rotates refresh tokens and revokes the entire token family on reuse detection', async () => {
    const reg = await registerTestUser(app, {
      email: 'sax.chiapas@hueso.mx',
      displayName: 'Elena Saxofón',
    });

    const t1 = reg.refreshToken;

    // First rotation T1 -> T2 succeeds
    const refresh1 = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: t1 },
    });
    expect(refresh1.statusCode).toBe(200);
    const t2 = refresh1.json().refreshToken as string;
    expect(t2).not.toBe(t1);

    // Replaying old token T1 triggers reuse detection and revokes the whole family
    const replayRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: t1 },
    });
    expect(replayRes.statusCode).toBe(401);
    expect(replayRes.json().error.code).toBe(ERROR_CODES.REFRESH_TOKEN_REUSED);

    // Subsequent use of T2 must also fail because the family was revoked
    const t2AfterReuse = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: t2 },
    });
    expect(t2AfterReuse.statusCode).toBe(401);
    expect(t2AfterReuse.json().error.code).toBe(ERROR_CODES.REFRESH_TOKEN_REUSED);

    // Explicit logout revokes active token
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'sax.chiapas@hueso.mx', password: 'ClaveSegura123' },
    });
    const session = loginRes.json();

    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: { authorization: `Bearer ${session.accessToken}` },
      payload: { refreshToken: session.refreshToken },
    });
    expect(logoutRes.statusCode).toBe(204);

    const afterLogout = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: session.refreshToken },
    });
    expect(afterLogout.statusCode).toBe(401);
  });

  it('generates complete OpenAPI 3.1 schema for all /api/v1 routes', async () => {
    const specRes = await app.inject({ method: 'GET', url: '/docs/json' });
    expect(specRes.statusCode).toBe(200);
    const spec = specRes.json();
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.paths['/api/v1/auth/register']).toBeDefined();
    expect(spec.paths['/api/v1/catalogs/bootstrap']).toBeDefined();
    expect(spec.paths['/api/v1/profiles/me']).toBeDefined();
    expect(spec.paths['/api/v1/gigs']).toBeDefined();
    expect(spec.paths['/api/v1/applications/{applicationId}/revoke']).toBeDefined();
  });
});
