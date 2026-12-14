import Link from 'next/link';
import { KeyRound } from 'lucide-react';

import { Alerta } from '@/components/ui';
import { exigirSesion } from '@/lib/session';
import { FormPassword } from './form-password';

export const metadata = {
  title: 'Cambiar contraseña',
  robots: { index: false, follow: false },
};

/**
 * Vive fuera del grupo (dashboard) a propósito: debe ser alcanzable por
 * cualquier rol —incluidos los apoderados— y sin la barra lateral, porque el
 * middleware manda aquí a quien arrastre una contraseña provisoria antes de
 * dejarlo entrar a ninguna otra pantalla.
 */
export default async function CambiarPasswordPage() {
  const sesion = await exigirSesion();
  const obligatorio = sesion.debeCambiarPassword;

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="text-center mb-7">
          <div className="mx-auto w-12 h-12 rounded-xl bg-blue-800 flex items-center justify-center mb-4">
            <KeyRound className="w-6 h-6 text-white" strokeWidth={2} />
          </div>
          <h1 className="text-xl font-semibold text-slate-900">Cambiar contraseña</h1>
          <p className="text-sm text-slate-500 mt-1.5">{sesion.email}</p>
        </div>

        {obligatorio && (
          <div className="mb-4">
            <Alerta tipo="advertencia">
              Su contraseña fue asignada por el establecimiento. Debe definir una propia antes
              de continuar.
            </Alerta>
          </div>
        )}

        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6">
          <FormPassword />
        </div>

        {!obligatorio && (
          <p className="text-center text-sm text-slate-500 mt-6">
            <Link
              href="/"
              className="text-blue-800 hover:underline font-medium"
            >
              Volver
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
