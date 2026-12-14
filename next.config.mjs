/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  eslint: {
    // El lint se corre aparte con `npm run lint`; no bloquea el build de producción.
    ignoreDuringBuilds: true,
  },
  experimental: {
    // Driver de la base central y Chrome para los PDF: módulos de Node, sin empaquetar.
    serverComponentsExternalPackages: ['mysql2', 'puppeteer'],
    serverActions: {
      // Importación de nóminas en Excel y hasta 3 PDF firmados de 3 MB por pauta
      // (MAX_DOCUMENTOS_PAUTA × MAX_MB_DOCUMENTO, más margen para el multipart).
      bodySizeLimit: '10mb',
    },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
