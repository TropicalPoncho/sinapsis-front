import type { NextConfig } from "next";

// HSTS lo pone Vercel.
// ponytail: CSP sin script-src (Next necesita nonces por request y eso vuelve dinámicas las páginas estáticas). Techo: no frena un
// script inyectado. Salida: nonce en un proxy.ts si aparece contenido de terceros sin escapar.
const seguridad = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // La última que matchea gana: el link de invitación lleva el token en la ruta y no viaja como referrer ni al propio sitio.
  headers: async () => [
    { source: "/:path*", headers: seguridad },
    { source: "/invitacion/:token*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
  ],
  // /panel pasó a llamarse /atelier (D-69); la query se conserva sola.
  redirects: async () => [{ source: "/panel", destination: "/atelier", permanent: true }],
};

export default nextConfig;
