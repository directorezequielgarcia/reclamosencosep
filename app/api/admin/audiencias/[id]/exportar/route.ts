/**
 * GET /api/admin/audiencias/[id]/exportar?tipo=excel|documentos
 * - excel: planilla con todos los inscriptos de la audiencia.
 * - documentos: ZIP con las fotos del DNI, nombradas con el nombre y DNI de cada inscripto.
 */
import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { puedeGestionarAudienciasMedios } from "@/lib/admin";

export const runtime = "nodejs";
export const maxDuration = 60;

function limpiar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

async function leerArchivo(url: string): Promise<Buffer | null> {
  try {
    if (url.startsWith("/")) {
      const raiz = path.join(process.cwd(), "public");
      const ruta = path.join(raiz, url.split("?")[0]);
      if (!ruta.startsWith(raiz)) return null;
      return await fs.readFile(ruta);
    }
    const r = await fetch(url);
    if (!r.ok) return null;
    return Buffer.from(await r.arrayBuffer());
  } catch {
    return null;
  }
}

function extDe(url: string): string {
  const m = url.split("?")[0].match(/\.(jpe?g|png|webp)$/i);
  return m ? m[0].toLowerCase() : ".jpg";
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session || !puedeGestionarAudienciasMedios(session.user.rol)) {
    return new NextResponse("No autorizado", { status: 403 });
  }
  const { id } = await params;
  const tipo = new URL(req.url).searchParams.get("tipo");
  const a = await prisma.audienciaPublica.findUnique({
    where: { id },
    include: { inscripciones: { orderBy: [{ nombre: "asc" }] } },
  });
  if (!a) return new NextResponse("Audiencia inexistente", { status: 404 });
  const base = limpiar(a.titulo).slice(0, 40) || "audiencia";

  if (tipo === "documentos") {
    const zip = new JSZip();
    let cantidad = 0;
    for (const i of a.inscripciones) {
      const nombre = limpiar(`${i.nombre} ${i.apellido}`) || "SinNombre";
      const fotos: [string | null, string][] = [
        [i.fotoDniUrl, "frente"],
        [i.fotoDniDorsoUrl, "dorso"],
      ];
      for (const [url, lado] of fotos) {
        if (!url) continue;
        const buf = await leerArchivo(url);
        if (!buf) continue;
        zip.file(`${nombre}_DNI${i.dni}_${lado}${extDe(url)}`, buf);
        cantidad++;
      }
    }
    if (cantidad === 0) {
      return new NextResponse("No hay documentos cargados para descargar", { status: 404 });
    }
    const out = await zip.generateAsync({ type: "nodebuffer", compression: "STORE" });
    return new NextResponse(new Uint8Array(out), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="documentos_${base}.zip"`,
      },
    });
  }

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Inscriptos");
  ws.columns = [
    { header: "N°", key: "n", width: 6 },
    { header: "Nombre completo", key: "nombre", width: 34 },
    { header: "DNI", key: "dni", width: 14 },
    { header: "Teléfono", key: "tel", width: 18 },
    { header: "Correo electrónico", key: "email", width: 34 },
    { header: "Participación", key: "part", width: 14 },
    { header: "Estado", key: "estado", width: 14 },
    { header: "DNI frente", key: "frente", width: 12 },
    { header: "DNI dorso", key: "dorso", width: 12 },
    { header: "Fecha de inscripción", key: "fecha", width: 20 },
  ];
  a.inscripciones.forEach((i, idx) => {
    ws.addRow({
      n: idx + 1,
      nombre: `${i.nombre} ${i.apellido}`.trim(),
      dni: i.dni,
      tel: i.telefono ?? "",
      email: i.email,
      part: i.participacion === "VIRTUAL" ? "Virtual" : i.participacion === "PRESENCIAL" ? "Presencial" : "",
      estado: i.borrador ? "Borrador" : "Confirmada",
      frente: i.fotoDniUrl ? "Sí" : "No",
      dorso: i.fotoDniDorsoUrl ? "Sí" : "No",
      fecha: i.createdAt.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" }),
    });
  });
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="inscriptos_${base}.xlsx"`,
    },
  });
}
