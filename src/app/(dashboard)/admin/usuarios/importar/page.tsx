import Link from 'next/link';
import { ArrowLeft, Download } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Button, Card, CardContent } from '@/components/ui';
import { exigirSesion, exigirEnPagina } from '@/lib/session';
import { ETIQUETA_ROL, rolesAsignablesPor } from '@/lib/permisos';
import { AsistenteImportacionUsuarios } from './asistente';

export const metadata = { title: 'Importar usuarios · Administración' };

export default async function ImportarUsuariosPage() {
  const sesion = await exigirSesion();
  exigirEnPagina(sesion, 'usuario.gestionar');

  const roles = rolesAsignablesPor(sesion.rol).map((r) => ETIQUETA_ROL[r]);

  return (
    <Contenedor className="max-w-5xl">
      <Link
        href="/admin/usuarios"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a usuarios
      </Link>

      <EncabezadoPagina
        titulo="Importar usuarios"
        descripcion="Carga masiva de cuentas desde Excel."
        acciones={
          <a href="/admin/usuarios/importar/plantilla">
            <Button variante="contorno">
              <Download className="w-4 h-4" />
              Descargar plantilla
            </Button>
          </a>
        }
      />

      <Card className="mb-5">
        <CardContent className="text-sm text-slate-600 space-y-2">
          <p className="font-medium text-slate-900">Formato esperado</p>
          <p>
            La primera fila debe contener los encabezados. Se reconocen archivos{' '}
            <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">.xlsx</code>,{' '}
            <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">.xls</code> y{' '}
            <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">.csv</code>.
          </p>
          <div className="overflow-x-auto mt-3">
            <table className="text-xs border border-slate-200 rounded">
              <thead className="bg-slate-50">
                <tr>
                  {['Nombre completo', 'RUT', 'Correo', 'Rol', 'Contraseña inicial'].map((h) => (
                    <th key={h} className="px-3 py-2 border-r border-slate-200 font-medium text-left">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="text-slate-500">
                  <td className="px-3 py-2 border-r border-t border-slate-200">María José González Rojas</td>
                  <td className="px-3 py-2 border-r border-t border-slate-200">12.345.678-5</td>
                  <td className="px-3 py-2 border-r border-t border-slate-200">mgonzalez@colegio.cl</td>
                  <td className="px-3 py-2 border-r border-t border-slate-200">Docente</td>
                  <td className="px-3 py-2 border-t border-slate-200">Cambiar2026</td>
                </tr>
              </tbody>
            </table>
          </div>
          <ul className="list-disc list-inside space-y-1 pt-2 text-slate-600">
            <li>
              <strong>Obligatorias:</strong> Nombre completo, RUT, Correo y Rol.
            </li>
            <li>Roles admitidos: {roles.join(', ')}.</li>
            <li>
              La <strong>contraseña inicial</strong> es obligatoria para personas nuevas (mínimo 8
              caracteres, con letras y números) y deberá cambiarse en el primer ingreso. Déjela
              vacía si la persona ya tiene cuenta en otro establecimiento: se vincula y conserva
              la suya.
            </li>
            <li>
              Se aplican las mismas reglas del formulario: no se duplican cuentas y solo los
              roles de administración y Directivo pueden pertenecer a varios colegios.
            </li>
            <li>
              Después de importar, elimine el archivo: contiene contraseñas en texto plano.
            </li>
          </ul>
        </CardContent>
      </Card>

      <AsistenteImportacionUsuarios />
    </Contenedor>
  );
}
