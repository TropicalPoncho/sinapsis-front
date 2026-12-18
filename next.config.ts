import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // /panel pasó a llamarse /atelier (D-69); la query se conserva sola.
  redirects: async () => [{ source: "/panel", destination: "/atelier", permanent: true }],
};

export default nextConfig;
