import { readFile } from "node:fs/promises";
import path from "node:path";
import { auth } from "@/lib/auth";
import { registrarVisita, ipDeRequest } from "@/lib/visitas";

// Archivos que se pueden servir (lista cerrada: nada de rutas arbitrarias).
const ARCHIVOS = new Set([
  "dictamen-19-2026-energia-scpl.pdf",
  "dictamen-20-2026-saneamiento-scpl.pdf",
]);

export async function GET(req: Request, { params }: { params: Promise<{ archivo: string }> }) {
  const { archivo } = await params;
  const session = await auth();
  if (!session) return new Response("Para acceder tenés que ingresar con tu usuario y clave.", { status: 401 });
  if (!ARCHIVOS.has(archivo)) return new Response("No encontrado", { status: 404 });

  try {
    await registrarVisita(
      `descarga:${archivo}#u=${session.user.id}`,
      ipDeRequest(req),
      req.headers.get("user-agent"),
    );
  } catch {
    // El registro nunca debe impedir la lectura.
  }

  const buf = await readFile(path.join(process.cwd(), "private", "dictamenes-scpl", archivo));
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${archivo}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
