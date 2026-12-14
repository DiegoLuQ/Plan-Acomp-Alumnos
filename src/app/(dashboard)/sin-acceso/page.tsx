import Link from 'next/link';
import { ShieldOff } from 'lucide-react';

import { Contenedor } from '@/components/layout/encabezado-pagina';
import { Button, Card } from '@/components/ui';
import { exigirSesion } from '@/lib/session';
import { ETIQUETA_ROL, GRUPOS_PERMISOS } from '@/lib/permisos';

export const metadata = { title: 'Sin acceso' };

/**
 * Destino de `exigirEnPagina()` cuando el rol no tiene el permiso de una
 * pantalla. El permiso llega por la URL solo para nombrarlo: no se usa para
 * decidir nada.
 */
export default async function SinAccesoPage({
  searchParams,
}: {
  searchParams: { permiso?: string };
}) {
  const sesion = await exigirSesion();

  const etiqueta = GRUPOS_PERMISOS.flatMap((g) => g.permisos).find(
    (p) => p.permiso === searchParams.permiso,
  )?.etiqueta;

  return (
    <Contenedor className="max-w-xl">
      <Card className="p-8 text-center">
        <div className="mx-auto w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mb-4">
          <ShieldOff className="w-6 h-6 text-slate-500" />
        </div>
        <h1 className="text-lg font-semibold text-slate-900">No tiene acceso a esta sección</h1>
        <p className="text-sm text-slate-600 mt-2">
          Su rol ({ETIQUETA_ROL[sesion.rol]}) no tiene el permiso
          {etiqueta ? (
            <>
              {' '}
              <strong className="text-slate-800">{etiqueta}</strong>
            </>
          ) : (
            ' necesario'
          )}{' '}
          en este establecimiento. Si lo necesita, pídalo a la administración del colegio.
        </p>
        <div className="mt-6">
          <Link href="/">
            <Button variante="contorno">Volver al inicio</Button>
          </Link>
        </div>
      </Card>
    </Contenedor>
  );
}
