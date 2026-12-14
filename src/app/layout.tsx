import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Pautas de Acompañamiento Pedagógico',
  description: 'Plataforma de acompañamiento pedagógico — Decreto 67/2018',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CL">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
