import { readFile } from "node:fs/promises";
import path from "node:path";
import { auth } from "@/lib/auth";
import { DICTAMENES_SLUGS } from "@/lib/dictamenes-scpl";

// Sirve cada página del dictamen como imagen, solo a usuarios con sesión.
export async function GET(req: Request, { params }: { params: Promise<{ archivo: string; pagina: string }> }) {
  const { archivo, pagina } = await params;
  const session = await auth();
  if (!session) return new Response("Ingresá con tu usuario y clave.", { status: 401 });

  const dic = DICTAMENES_SLUGS[archivo];
  const n = Number(pagina.replace(/\.jpg$/, ""));
  if (!dic || !Number.isInteger(n) || n < 1 || n > dic.paginas) return new Response("No encontrado", { status: 404 });

  // Evita que otro sitio incruste las imágenes.
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response("No permitido", { status: 403 });

  const buf = await readFile(path.join(process.cwd(), "private", "dictamenes-scpl", archivo, `${n}.jpg`));
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline",
      "X-Robots-Tag": "noindex",
    },
  });
}
