import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { getContexto, exigirEnPagina } from '@/lib/session';
import { GestorCompromisos } from './gestor-compromisos';

export const metadata = { title: 'Plantilla Anexo 7 — Compromisos' };

export default async function AdminCompromisosPage() {
  const { sesion, db } = await getContexto();
  exigirEnPagina(sesion, 'colegio.configurar');

  // Buscar ítems específicos del colegio + globales base (colegioId == null)
  const items = await db.compromisoCatalogo.findMany({
    where: {
      OR: [{ colegioId: sesion.colegioId }, { colegioId: null }],
    },
    orderBy: [{ seccion: 'asc' }, { orden: 'asc' }],
  });

  return (
    <Contenedor>
      <EncabezadoPagina
        titulo="Plantilla Anexo 7 (Carta de Compromiso Familia - Colegio)"
        descripcion="Configure las opciones y categorías de compromisos del establecimiento y de la familia según el Decreto N° 67/2018."
      />

      <GestorCompromisos itemsIniciales={items} />
    </Contenedor>
  );
}
