import type {
  EmailSender,
  PasswordResetEmailParams,
} from '../../domain/ports/email-sender.port.js';

export class ConsoleEmailSender implements EmailSender {
  public async sendPasswordResetEmail(params: PasswordResetEmailParams): Promise<void> {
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
