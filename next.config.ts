import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PDFs de dictámenes que se leen con fs desde una ruta protegida.
  outputFileTracingIncludes: {
    "/api/dictamenes-scpl/[archivo]/[pagina]": ["./private/dictamenes-scpl/*/*.jpg"],
    "/api/dictamenes-scpl/[archivo]/pdf": ["./private/dictamenes-scpl/*/*.jpg"],
  },
  experimental: {
    serverActions: {
      // Vercel Hobby limita payloads de funciones a ~4.5 MB.
      // Subimos el techo de Next.js (default 1 MB) a 4 MB para admitir PDFs de certificación.
      bodySizeLimit: "4mb",
    },
  },
};

export default nextConfig;
