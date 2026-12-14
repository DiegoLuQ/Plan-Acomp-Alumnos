/**
 * Envío de correo. Si no hay RESEND_API_KEY configurada, imprime el mensaje en
 * consola en lugar de enviarlo — así el desarrollo funciona sin credenciales y
 * nunca se envía correo real por accidente desde un entorno local.
 */

interface Correo {
  para: string;
  asunto: string;
  html: string;
}

const API_KEY = process.env.RESEND_API_KEY;
const REMITENTE = process.env.EMAIL_FROM ?? 'no-responder@localhost';

export async function enviarCorreo({ para, asunto, html }: Correo): Promise<boolean> {
  if (!API_KEY) {
    console.log('\n📧 [correo simulado — sin RESEND_API_KEY]');
    console.log(`   Para:   ${para}`);
    console.log(`   Asunto: ${asunto}`);
    console.log(`   ${html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300)}\n`);
    return true;
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: REMITENTE, to: para, subject: asunto, html }),
    });
    if (!res.ok) {
      console.error('[correo] Falló el envío:', await res.text());
      return false;
    }
    return true;
  } catch (e) {
    console.error('[correo] Error de red:', e);
    return false;
  }
}


export function plantillaReset(opts: { nombre: string; url: string; nombreColegio: string }): string {
  return `
    <div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;color:#1e293b">
      <h2 style="color:#1e40af;margin-bottom:4px">${opts.nombreColegio}</h2>
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:16px 0" />
      <p>Hola ${opts.nombre}:</p>
      <p>Recibimos una solicitud para restablecer su contraseña. El enlace vence en 1 hora.</p>
      <p style="text-align:center;margin:24px 0">
        <a href="${opts.url}"
           style="background:#1e40af;color:#fff;padding:11px 24px;border-radius:6px;text-decoration:none;display:inline-block">
          Restablecer contraseña
        </a>
      </p>
      <p style="font-size:13px;color:#64748b">
        Si usted no solicitó este cambio, ignore este mensaje: su contraseña actual sigue vigente.
      </p>
    </div>
  `;
}
