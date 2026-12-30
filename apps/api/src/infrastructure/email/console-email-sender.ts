import type {
  EmailSender,
  PasswordResetEmailParams,
} from '../../domain/ports/email-sender.port.js';
import type { EmailLogger } from './resend-email-sender.js';

export interface ConsoleEmailSenderOptions {
  logger?: EmailLogger;
}

export class ConsoleEmailSender implements EmailSender {
  private readonly logger?: EmailLogger;

  constructor(options: ConsoleEmailSenderOptions = {}) {
    this.logger = options.logger;
  }

  public async sendPasswordResetEmail(params: PasswordResetEmailParams): Promise<void> {
    const warningMsg =
      'RESEND_API_KEY no está configurada; mostrando enlace de recuperación en consola (modo desarrollo).';

    if (this.logger) {
      this.logger.warn({ provider: 'console-fallback' }, warningMsg);
    } else {
      console.warn(`[Hueso Email Fallback] ${warningMsg}`);
    }

    console.info(
      [
        '------------------------------------------------------------',
        '[Hueso Email Fallback - Local/Dev Password Reset]',
        `Para: ${params.displayName} <${params.toEmail}>`,
        `Expira en: ${params.expiresInMinutes} minutos`,
        `Enlace: ${params.resetUrl}`,
        `Token: ${params.token}`,
        '------------------------------------------------------------',
      ].join('\n'),
    );
  }
}
