import { ERROR_CODES } from '@hueso/shared';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PasswordResetEmailParams } from '../../domain/ports/email-sender.port.js';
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
  const sentEmails: PasswordResetEmailParams[] = [];

  beforeAll(async () => {
    dbHandle = await setupTestDatabase();
    app = await createIntegrationApp(dbHandle, {
      emailSender: {
        async sendPasswordResetEmail(params) {
          sentEmails.push(params);
        },
      },
    });
  });

  beforeEach(async () => {
    sentEmails.length = 0;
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
    expect(spec.paths['/api/v1/auth/forgot-password']).toBeDefined();
    expect(spec.paths['/api/v1/auth/reset-password']).toBeDefined();
    expect(spec.paths['/api/v1/catalogs/bootstrap']).toBeDefined();
    expect(spec.paths['/api/v1/profiles/me']).toBeDefined();
    expect(spec.paths['/api/v1/gigs']).toBeDefined();
    expect(spec.paths['/api/v1/applications/{applicationId}/revoke']).toBeDefined();
  });

  it('recovers forgotten passwords, revokes prior refresh tokens, and blocks token reuse', async () => {
    const reg = await registerTestUser(app, {
      email: 'olvido.clave@hueso.mx',
      password: 'PasswordOriginal123',
      displayName: 'Mateo Percusión',
    });

    // Unknown email still returns generic 200 without sending email
    const unknownRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/forgot-password',
      payload: { email: 'no.existe@hueso.mx' },
    });
    expect(unknownRes.statusCode).toBe(200);
    expect(unknownRes.json().message).toBeTruthy();
    expect(sentEmails).toHaveLength(0);

    // Known email dispatches reset token
    const forgotRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/forgot-password',
      payload: { email: 'OLVIDO.CLAVE@HUESO.MX' },
    });
    expect(forgotRes.statusCode).toBe(200);
    expect(sentEmails).toHaveLength(1);
    const resetEmail = sentEmails[0]!;
    expect(resetEmail.toEmail).toBe('olvido.clave@hueso.mx');
    expect(resetEmail.resetUrl).toContain(encodeURIComponent(resetEmail.token));

    // Reset password using captured token
    const resetRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/reset-password',
      payload: {
        token: resetEmail.token,
        newPassword: 'NuevaClaveSegura456',
      },
    });
    expect(resetRes.statusCode).toBe(200);

    // Reusing the same reset token must fail with 400 INVALID_OR_EXPIRED_RESET_TOKEN
    const reuseResetRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/reset-password',
      payload: {
        token: resetEmail.token,
        newPassword: 'OtraClave789',
      },
    });
    expect(reuseResetRes.statusCode).toBe(400);
    expect(reuseResetRes.json().error.code).toBe(ERROR_CODES.INVALID_OR_EXPIRED_RESET_TOKEN);

    // Prior refresh token from registration must now be revoked
    const oldRefreshRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: reg.refreshToken },
    });
    expect(oldRefreshRes.statusCode).toBe(401);

    // Old password rejected, new password succeeds
    const oldLoginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'olvido.clave@hueso.mx', password: 'PasswordOriginal123' },
    });
    expect(oldLoginRes.statusCode).toBe(401);

    const newLoginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'olvido.clave@hueso.mx', password: 'NuevaClaveSegura456' },
    });
    expect(newLoginRes.statusCode).toBe(200);
  });

  it('enforces a 60-second cooldown per user on forgot-password without revealing account status', async () => {
    await registerTestUser(app, {
      email: 'cooldown@hueso.mx',
      password: 'PasswordInicial123',
      displayName: 'Cooldown Test',
    });

    const firstRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/forgot-password',
      payload: { email: 'cooldown@hueso.mx' },
    });
    expect(firstRes.statusCode).toBe(200);
    expect(sentEmails).toHaveLength(1);
    const firstToken = sentEmails[0]!.token;

    // Second immediate request returns the exact same generic 200 without sending a second email
    const secondRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/forgot-password',
      payload: { email: 'cooldown@hueso.mx' },
    });
    expect(secondRes.statusCode).toBe(200);
    expect(secondRes.json()).toEqual(firstRes.json());
    expect(sentEmails).toHaveLength(1);

    // The first token remains valid
    const resetRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/reset-password',
      payload: { token: firstToken, newPassword: 'NuevaPasswordCooldown123' },
    });
    expect(resetRes.statusCode).toBe(200);
  });
});
