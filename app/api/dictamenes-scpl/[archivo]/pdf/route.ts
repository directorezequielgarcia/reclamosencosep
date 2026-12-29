import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DICTAMENES_SLUGS, puedeDescargarDictamen } from "@/lib/dictamenes-scpl";
import { ipDeRequest, registrarVisita } from "@/lib/visitas";

// PDF con la marca de agua del usuario, solo para las cuentas habilitadas.
export async function GET(req: Request, { params }: { params: Promise<{ archivo: string }> }) {
  const { archivo } = await params;
  const session = await auth();
  if (!session) return new Response("Ingresá con tu usuario y clave.", { status: 401 });
  if (!puedeDescargarDictamen(session.user.id)) return new Response("No permitido", { status: 403 });

  const dic = DICTAMENES_SLUGS[archivo];
  if (!dic) return new Response("No encontrado", { status: 404 });

  const u = await prisma.usuario.findUnique({
    where: { id: session.user.id },
    select: { nombre: true, apellido: true, dni: true },
  });
  if (!u) return new Response("No permitido", { status: 403 });
  const marca = `${u.apellido}, ${u.nombre} · DNI ${u.dni}`;

  // Se arma con las imágenes de cada página para que la marca no quede sobre texto separable.
  const pdf = await PDFDocument.create();
  const fuente = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ancho = 595.28; // A4
  for (let n = 1; n <= dic.paginas; n++) {
    const jpg = await pdf.embedJpg(await readFile(path.join(process.cwd(), "private", "dictamenes-scpl", archivo, `${n}.jpg`)));
    const alto = (jpg.height * ancho) / jpg.width;
    const pagina = pdf.addPage([ancho, alto]);
    pagina.drawImage(jpg, { x: 0, y: 0, width: ancho, height: alto });

    const size = 24;
    const largo = fuente.widthOfTextAtSize(marca, size);
    const ang = (28 * Math.PI) / 180;
    for (const k of [0.14, 0.38, 0.62, 0.86]) {
      pagina.drawText(marca, {
        x: ancho / 2 - (largo / 2) * Math.cos(ang),
        y: alto * k - (largo / 2) * Math.sin(ang),
        size,
        font: fuente,
        color: rgb(0.11, 0.21, 0.31),
        opacity: 0.15,
        rotate: degrees(28),
      });
    }
  }
  pdf.setTitle(`${dic.numero} · ${dic.servicio}`);
  pdf.setSubject(`Copia entregada a ${marca}`);
  const bytes = await pdf.save();

  try {
    await registrarVisita(`descarga:${archivo}.pdf#u=${session.user.id}`, ipDeRequest(req), req.headers.get("user-agent"));
  } catch {
    // El registro nunca debe romper la descarga.
  }

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${archivo}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
