import type { PasswordResetEmailParams } from '../../domain/ports/email-sender.port.js';

export interface PasswordResetEmailTemplate {
  subject: string;
  html: string;
  text: string;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildPasswordResetEmailTemplate(
  params: PasswordResetEmailParams,
): PasswordResetEmailTemplate {
  const safeName = escapeHtml(params.displayName.trim() || 'músico');
  const safeResetUrl = escapeHtml(params.resetUrl);
  const safeToken = escapeHtml(params.token);
  const subject = 'Restablece tu contraseña en Hueso';

  const html = `<!DOCTYPE html>
<html lang="es-MX">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#11100F;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#F5F2EB;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#11100F;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;background-color:#1C1A18;border:1px solid #2E2A26;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="height:4px;background-color:#E5A03C;font-size:0;line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:28px 28px 24px 28px;">
                <p style="margin:0 0 20px 0;font-size:24px;line-height:28px;font-weight:700;letter-spacing:-0.4px;color:#F5F2EB;">
                  Hueso<span style="color:#E5A03C;">.</span>
                </p>

                <h1 style="margin:0 0 12px 0;font-size:20px;line-height:26px;font-weight:700;color:#F5F2EB;">
                  Recupera tu acceso
                </h1>

                <p style="margin:0 0 14px 0;font-size:15px;line-height:23px;color:#D6D2C9;">
                  Hola <strong style="color:#F5F2EB;">${safeName}</strong>, recibimos una solicitud para restablecer la contraseña de tu cuenta en Hueso.
                </p>

                <p style="margin:0 0 24px 0;font-size:14px;line-height:22px;color:#A39E93;">
                  Da clic en el siguiente botón para elegir una nueva contraseña. Este enlace expira en <strong style="color:#F5C26B;">${params.expiresInMinutes} minutos</strong>.
                </p>

                <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px 0;">
                  <tr>
                    <td align="center" bgcolor="#E5A03C" style="border-radius:10px;background-color:#E5A03C;">
                      <a href="${safeResetUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;font-size:15px;line-height:20px;font-weight:700;color:#11100F;text-decoration:none;border-radius:10px;">
                        Restablecer contraseña
                      </a>
                    </td>
                  </tr>
                </table>

                <p style="margin:0 0 8px 0;font-size:12px;line-height:18px;color:#A39E93;">
                  Si el botón no funciona, copia y pega este enlace en tu navegador:
                </p>
                <p style="margin:0 0 20px 0;padding:10px 12px;background-color:#161412;border:1px solid #2E2A26;border-radius:8px;font-size:12px;line-height:18px;word-break:break-all;">
                  <a href="${safeResetUrl}" style="color:#F5C26B;text-decoration:underline;">${safeResetUrl}</a>
                </p>

                <p style="margin:0 0 8px 0;font-size:12px;line-height:18px;color:#A39E93;">
                  ¿Prefieres ingresarlo manualmente en la app? Usa este token:
                </p>
                <p style="margin:0 0 24px 0;padding:10px 12px;background-color:#262320;border:1px solid #433D37;border-radius:8px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12px;line-height:18px;color:#F5F2EB;word-break:break-all;">
                  ${safeToken}
                </p>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid #2E2A26;padding-top:16px;">
                  <tr>
                    <td style="padding-top:16px;font-size:12px;line-height:18px;color:#736E66;">
                      Si no solicitaste este cambio, puedes ignorar este correo. Tu contraseña actual seguirá funcionando sin cambios.
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
          <p style="margin:16px 0 0 0;font-size:11px;line-height:16px;color:#736E66;">
            Hueso · Red de músicos en vivo en México
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `Hola ${params.displayName.trim() || 'músico'},`,
    '',
    'Recibimos una solicitud para restablecer la contraseña de tu cuenta en Hueso.',
    `Abre este enlace (expira en ${params.expiresInMinutes} minutos):`,
    params.resetUrl,
    '',
    `Token manual (si prefieres pegarlo en la app): ${params.token}`,
    '',
    'Si no solicitaste este cambio, puedes ignorar este correo. Tu contraseña actual seguirá funcionando sin cambios.',
    '',
    'Hueso · Red de músicos en vivo en México',
  ].join('\n');

  return { subject, html, text };
}
