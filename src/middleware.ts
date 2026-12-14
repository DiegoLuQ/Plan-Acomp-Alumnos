import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE_SESION, verificarSesion } from '@/lib/auth';

/**
 * ⚠️ Este middleware corre en Edge Runtime: NO puede usar Prisma ni bcrypt.
 * Su único rol es verificar la firma y vigencia del JWT y redirigir.
 *
 * La autorización real sobre los datos (aislamiento por colegio y permisos por
 * rol) vive en la capa de datos y en cada Server Action. Ver src/lib/session.ts
 * y src/lib/permisos.ts.
 */

const RUTAS_PUBLICAS = ['/login', '/recuperar', '/restablecer'];

/** Única ruta accesible mientras la cuenta arrastre una contraseña provisoria. */
const RUTA_CAMBIO_PASSWORD = '/cambiar-password';

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const esPublica = RUTAS_PUBLICAS.some((r) => pathname === r || pathname.startsWith(`${r}/`));
  if (esPublica) return NextResponse.next();

  const token = req.cookies.get(COOKIE_SESION)?.value;
  if (!token) {
    const url = new URL('/login', req.url);
    return NextResponse.redirect(url);
  }

  const payload = await verificarSesion(token);
  if (!payload) {
    const url = new URL('/login', req.url);
    const res = NextResponse.redirect(url);
    res.cookies.delete(COOKIE_SESION);
    return res;
  }

  const esCambioPassword =
    pathname === RUTA_CAMBIO_PASSWORD || pathname.startsWith(`${RUTA_CAMBIO_PASSWORD}/`);

  // Una contraseña provisoria no da acceso a nada más que a cambiarla.
  if (payload.debeCambiarPassword && !esCambioPassword) {
    return NextResponse.redirect(new URL(RUTA_CAMBIO_PASSWORD, req.url));
  }

  // El rol APODERADO ya no tiene acceso a la plataforma (se retiró el portal de
  // familias). Un token antiguo con ese rol se descarta.
  if (payload.rol === 'APODERADO') {
    const res = NextResponse.redirect(new URL('/login', req.url));
    res.cookies.delete(COOKIE_SESION);
    return res;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Todas las rutas excepto:
     *  - api        (cada endpoint valida por su cuenta)
     *  - _next/*    (estáticos y optimización de imágenes)
     *  - archivos con extensión (favicon, logos, etc.)
     */
    '/((?!api|_next/static|_next/image|.*\\..*).*)',
  ],
};
