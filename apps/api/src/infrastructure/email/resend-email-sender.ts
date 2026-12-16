import type {
  EmailSender,
  PasswordResetEmailParams,
} from '../../domain/ports/email-sender.port.js';

export interface ResendEmailSenderOptions {
  apiKey: string;
  from: string;
}

export class ResendEmailSender implements EmailSender {
  constructor(private readonly options: ResendEmailSenderOptions) {}

  public async sendPasswordResetEmail(params: PasswordResetEmailParams): Promise<void> {
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #181412; max-width: 520px; margin: 0 auto; padding: 24px;">
        <h2 style="margin: 0 0 12px; color: #11100F;">Recupera tu acceso a Hueso</h2>
        <p style="margin: 0 0 16px; line-height: 1.5;">
          Hola ${escapeHtml(params.displayName)}, recibimos una solicitud para restablecer tu contraseña.
        </p>
        <p style="margin: 0 0 20px;">
          <a href="${escapeHtml(params.resetUrl)}" style="display: inline-block; background: #E5A03C; color: #11100F; text-decoration: none; font-weight: 700; padding: 12px 20px; border-radius: 10px;">
            Restablecer contraseña
          </a>
        </p>
        <p style="margin: 0 0 12px; font-size: 13px; color: #635B52;">
          Este enlace expira en ${params.expiresInMinutes} minutos. Si el botón no abre, copia este token en la pantalla de recuperación:
        </p>
        <p style="margin: 0 0 16px; padding: 10px 12px; background: #F2EBE0; border-radius: 8px; font-family: monospace; font-size: 13px; word-break: break-all;">
          ${escapeHtml(params.token)}
        </p>
        <p style="margin: 0; font-size: 12px; color: #8B8175;">
          Si no pediste cambiar tu contraseña, puedes ignorar este correo.
        </p>
      </div>
    `;

    const text = [
      `Hola ${params.displayName},`,
      '',
      'Recibimos una solicitud para restablecer tu contraseña en Hueso.',
      `Abre este enlace (expira en ${params.expiresInMinutes} minutos):`,
      params.resetUrl,
      '',
      `Token manual: ${params.token}`,
      '',
      'Si no pediste este cambio, ignora este mensaje.',
    ].join('\n');

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.options.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.options.from,
        to: [params.toEmail],
        subject: 'Recupera tu contraseña en Hueso',
        html,
        text,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(`Resend API error (${response.status}): ${errorText}`);
    }
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
