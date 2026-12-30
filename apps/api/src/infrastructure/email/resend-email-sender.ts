import { ERROR_CODES } from '@hueso/shared';
import { Resend } from 'resend';
import { AppError } from '../../domain/errors/app-error.js';
import type {
  EmailSender,
  PasswordResetEmailParams,
} from '../../domain/ports/email-sender.port.js';
import { buildPasswordResetEmailTemplate } from './password-reset-template.js';

export interface EmailLogger {
  info(obj: Record<string, unknown>, msg: string): void;
  warn(obj: Record<string, unknown>, msg: string): void;
  error(obj: Record<string, unknown>, msg: string): void;
}

export type ResendEmailsClient = Pick<Resend['emails'], 'send'>;

export interface ResendEmailSenderOptions {
  apiKey: string;
  from: string;
  logger?: EmailLogger;
  resendClient?: { emails: ResendEmailsClient };
}

function maskEmail(email: string): string {
  const [localPart, domain] = email.split('@');
  if (!localPart || !domain) {
    return '***';
  }
  const prefix = localPart.slice(0, 2);
  return `${prefix}***@${domain}`;
}

export class ResendEmailSender implements EmailSender {
  private readonly resend: { emails: ResendEmailsClient };
  private readonly from: string;
  private readonly logger?: EmailLogger;

  constructor(options: ResendEmailSenderOptions) {
    this.from = options.from;
    this.logger = options.logger;
    this.resend = options.resendClient ?? new Resend(options.apiKey);
  }

  public async sendPasswordResetEmail(params: PasswordResetEmailParams): Promise<void> {
    const { subject, html, text } = buildPasswordResetEmailTemplate(params);
    const recipient = maskEmail(params.toEmail);

    try {
      const { data, error } = await this.resend.emails.send({
        from: this.from,
        to: [params.toEmail],
        subject,
        html,
        text,
      });

      if (error) {
        this.logger?.error(
          {
            provider: 'resend',
            recipient,
            errorName: error.name,
            errorMessage: error.message,
            statusCode: error.statusCode ?? null,
          },
          'Resend rejected password reset email',
        );
        throw new AppError({
          code: ERROR_CODES.INTERNAL_SERVER_ERROR,
          statusCode: 502,
          message:
            'No pudimos enviar el correo de recuperación en este momento. Intenta de nuevo en unos minutos.',
        });
      }

      this.logger?.info(
        {
          provider: 'resend',
          recipient,
          emailId: data?.id ?? null,
        },
        'Password reset email sent via Resend',
      );
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }

      const errorMessage = err instanceof Error ? err.message : 'Unknown network error';
      this.logger?.error(
        {
          provider: 'resend',
          recipient,
          errorMessage,
        },
        'Unexpected error sending password reset email via Resend',
      );
      throw new AppError({
        code: ERROR_CODES.INTERNAL_SERVER_ERROR,
        statusCode: 502,
        message:
          'No pudimos enviar el correo de recuperación en este momento. Intenta de nuevo en unos minutos.',
      });
    }
  }
}
