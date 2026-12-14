import { redirect } from 'next/navigation';
import { GraduationCap } from 'lucide-react';

import { getSesion } from '@/lib/session';
import { FormLogin } from './form-login';

export const metadata = { title: 'Ingresar · Pautas de Acompañamiento' };

export default async function LoginPage() {
  const sesion = await getSesion();
  if (sesion) redirect('/');

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="text-center mb-7">
          <div className="mx-auto w-12 h-12 rounded-xl bg-blue-800 flex items-center justify-center mb-4">
            <GraduationCap className="w-6 h-6 text-white" strokeWidth={2} />
          </div>
          <h1 className="text-xl font-semibold text-slate-900">
            Pautas de Acompañamiento
          </h1>
          <p className="text-sm text-slate-500 mt-1">Decreto 67/2018</p>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-6">
          <FormLogin />
        </div>

      </div>
    </div>
  );
}
