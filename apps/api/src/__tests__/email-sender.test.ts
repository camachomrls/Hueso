import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../domain/errors/app-error.js';
import { loadEnv } from '../infrastructure/config/env.js';
import { ConsoleEmailSender } from '../infrastructure/email/console-email-sender.js';
import {
  ResendEmailSender,
  type EmailLogger,
} from '../infrastructure/email/resend-email-sender.js';

function createMockLogger(): EmailLogger & {
  info: ReturnType<typeof vi.fn>;
  warn: ReturnType<typeof vi.fn>;
  error: ReturnType<typeof vi.fn>;
} {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
}

const SAMPLE_RESET_PARAMS = {
  toEmail: 'musico.chiapas@hueso.mx',
  displayName: 'Daniel <Camacho>',
  resetUrl: 'https://hueso-mx.netlify.app/reset-password?token=tok_secret_12345',
  token: 'tok_secret_12345',
  expiresInMinutes: 30,
};

describe('Password reset email senders & env config', () => {
  it('sends branded HTML and plain-text email via Resend without leaking secrets in logs', async () => {
    const logger = createMockLogger();
    const sendMock = vi.fn().mockResolvedValue({ data: { id: 're_msg_001' }, error: null });

    const sender = new ResendEmailSender({
      apiKey: 're_test_super_secret_key',
      from: 'Hueso <onboarding@resend.dev>',
      logger,
      resendClient: { emails: { send: sendMock } },
    });

    await sender.sendPasswordResetEmail(SAMPLE_RESET_PARAMS);

    expect(sendMock).toHaveBeenCalledTimes(1);
    const payload = sendMock.mock.calls[0]?.[0];
    expect(payload.from).toBe('Hueso <onboarding@resend.dev>');
    expect(payload.to).toEqual(['musico.chiapas@hueso.mx']);
    expect(payload.subject).toBe('Restablece tu contraseña en Hueso');
    expect(payload.html).toContain('Daniel &lt;Camacho&gt;');
    expect(payload.html).toContain('Restablecer contraseña');
    expect(payload.html).toContain(SAMPLE_RESET_PARAMS.resetUrl);
    expect(payload.html).toContain(SAMPLE_RESET_PARAMS.token);
    expect(payload.html).toContain('30 minutos');
    expect(payload.html).toContain('Si no solicitaste este cambio, puedes ignorar este correo.');
    expect(payload.text).toContain(SAMPLE_RESET_PARAMS.resetUrl);
    expect(payload.text).toContain(SAMPLE_RESET_PARAMS.token);
    expect(payload.text).toContain('30 minutos');
    expect(payload.text).toContain('Si no solicitaste este cambio, puedes ignorar este correo.');

    expect(logger.info).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(logger.info.mock.calls);
    expect(logged).toContain('re_msg_001');
    expect(logged).not.toContain('re_test_super_secret_key');
    expect(logged).not.toContain('tok_secret_12345');
  });

  it('throws 502 AppError and logs safely when Resend returns an API error', async () => {
    const logger = createMockLogger();
    const sendMock = vi.fn().mockResolvedValue({
      data: null,
      error: {
        name: 'validation_error',
        message: 'Domain not verified',
        statusCode: 403,
      },
    });

    const sender = new ResendEmailSender({
      apiKey: 're_test_super_secret_key',
      from: 'Hueso <onboarding@resend.dev>',
      logger,
      resendClient: { emails: { send: sendMock } },
    });

    await expect(sender.sendPasswordResetEmail(SAMPLE_RESET_PARAMS)).rejects.toSatisfy(
      (err: unknown) => err instanceof AppError && err.statusCode === 502,
    );

    expect(logger.error).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(logger.error.mock.calls);
    expect(logged).toContain('Domain not verified');
    expect(logged).not.toContain('re_test_super_secret_key');
    expect(logged).not.toContain('tok_secret_12345');
  });

  it('throws 502 AppError and logs safely when Resend call rejects on network error', async () => {
    const logger = createMockLogger();
    const sendMock = vi.fn().mockRejectedValue(new Error('ETIMEDOUT api.resend.com'));

    const sender = new ResendEmailSender({
      apiKey: 're_test_super_secret_key',
      from: 'Hueso <onboarding@resend.dev>',
      logger,
      resendClient: { emails: { send: sendMock } },
    });

    await expect(sender.sendPasswordResetEmail(SAMPLE_RESET_PARAMS)).rejects.toSatisfy(
      (err: unknown) => err instanceof AppError && err.statusCode === 502,
    );

    expect(logger.error).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(logger.error.mock.calls);
    expect(logged).toContain('ETIMEDOUT');
    expect(logged).not.toContain('re_test_super_secret_key');
    expect(logged).not.toContain('tok_secret_12345');
  });

  it('warns and prints resetUrl in ConsoleEmailSender fallback mode', async () => {
    const logger = createMockLogger();
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    try {
      const sender = new ConsoleEmailSender({ logger });
      await sender.sendPasswordResetEmail(SAMPLE_RESET_PARAMS);

      expect(logger.warn).toHaveBeenCalledTimes(1);
      expect(String(logger.warn.mock.calls[0]?.[1])).toContain('RESEND_API_KEY');
      expect(infoSpy).toHaveBeenCalledTimes(1);
      expect(String(infoSpy.mock.calls[0]?.[0])).toContain(SAMPLE_RESET_PARAMS.resetUrl);
    } finally {
      infoSpy.mockRestore();
    }
  });

  it('validates RESEND_API_KEY, EMAIL_FROM, and WEB_APP_URL defaults and normalization', () => {
    const devEnv = loadEnv({
      NODE_ENV: 'development',
      RESEND_API_KEY: '   ',
      EMAIL_FROM: '   ',
      WEB_APP_URL: 'http://localhost:8081///',
    });
    expect(devEnv.RESEND_API_KEY).toBeUndefined();
    expect(devEnv.EMAIL_FROM).toBe('Hueso <onboarding@resend.dev>');
    expect(devEnv.WEB_APP_URL).toBe('http://localhost:8081');

    const prodEnv = loadEnv({
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'a-very-strong-production-secret-over-32-chars',
    });
    expect(prodEnv.RESEND_API_KEY).toBeUndefined();
    expect(prodEnv.EMAIL_FROM).toBe('Hueso <onboarding@resend.dev>');
    expect(prodEnv.WEB_APP_URL).toBe('https://hueso-mx.netlify.app');

    const prodCustom = loadEnv({
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'a-very-strong-production-secret-over-32-chars',
      WEB_APP_URL: 'https://hueso-mx.netlify.app//',
      RESEND_API_KEY: '  re_live_example  ',
    });
    expect(prodCustom.WEB_APP_URL).toBe('https://hueso-mx.netlify.app');
    expect(prodCustom.RESEND_API_KEY).toBe('re_live_example');
  });
});
