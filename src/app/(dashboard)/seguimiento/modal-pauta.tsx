'use client';

import { useRouter } from 'next/navigation';
import { Modal } from '@/components/ui';

/**
 * Envoltorio cliente del modal "Ver pauta". El contenido se renderiza en el
 * servidor (page.tsx) y llega como `children`; aquí solo vive el cierre, que
 * vuelve a la misma vista sin el parámetro `ver`.
 */
export function ModalPauta({
  titulo,
  hrefCerrar,
  acciones,
  children,
}: {
  titulo: React.ReactNode;
  hrefCerrar: string;
  acciones?: React.ReactNode;
  children: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <Modal
      abierto
      onCerrar={() => router.push(hrefCerrar, { scroll: false })}
      titulo={titulo}
      acciones={acciones}
      className="max-w-3xl"
    >
      {children}
    </Modal>
  );
}
