"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { puedeGestionarCronogramasResiduos } from "@/lib/admin";
import { guardarArchivoCronograma } from "@/lib/uploads";

async function requireSession() {
  const session = await auth();
  if (!session || !puedeGestionarCronogramasResiduos(session.user.rol)) throw new Error("Sin permiso");
  return session;
}

function revalidar(id?: string) {
  revalidatePath("/institucional/cronogramas");
  if (id) revalidatePath(`/institucional/cronogramas/${id}`);
  revalidatePath("/areas-fiscalizadas/residuos");
}

// Las fechas se guardan al mediodía UTC para que no cambien de día por el huso.
function fechaDia(v: FormDataEntryValue | null) {
  const s = String(v ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00.000Z`) : null;
}

const DatosSchema = z.object({
  tipo: z.enum(["BARRIO_LIMPIO", "BATEAS", "OTRO"]),
  titulo: z.string().trim().min(3).max(160),
  descripcion: z.string().trim().max(4000).optional(),
  aviso: z.string().trim().max(500).optional(),
});

function leerDatos(fd: FormData) {
  return DatosSchema.safeParse({
    tipo: fd.get("tipo"),
    titulo: fd.get("titulo"),
    descripcion: String(fd.get("descripcion") ?? "") || undefined,
    aviso: String(fd.get("aviso") ?? "") || undefined,
  });
}

export async function crearCronograma(fd: FormData) {
  const session = await requireSession();
  const d = leerDatos(fd);
  if (!d.success) throw new Error("Revisá el tipo y el título (mínimo 3 letras)");
  const c = await prisma.cronogramaResiduos.create({
    data: {
      ...d.data,
      desde: fechaDia(fd.get("desde")),
      hasta: fechaDia(fd.get("hasta")),
      autorId: session.user.id,
    },
  });
  revalidar();
  redirect(`/institucional/cronogramas/${c.id}`);
}

export async function actualizarCronograma(fd: FormData) {
  await requireSession();
  const id = String(fd.get("id"));
  const d = leerDatos(fd);
  if (!d.success) throw new Error("Revisá el tipo y el título (mínimo 3 letras)");
  await prisma.cronogramaResiduos.update({
    where: { id },
    data: {
      ...d.data,
      descripcion: d.data.descripcion ?? null,
      aviso: d.data.aviso ?? null,
      desde: fechaDia(fd.get("desde")),
      hasta: fechaDia(fd.get("hasta")),
    },
  });
  revalidar(id);
}

export async function alternarPublicado(fd: FormData) {
  await requireSession();
  const id = String(fd.get("id"));
  const c = await prisma.cronogramaResiduos.findUnique({ where: { id } });
  if (!c) return;
  await prisma.cronogramaResiduos.update({ where: { id }, data: { publicado: !c.publicado } });
  revalidar(id);
}

export async function borrarCronograma(fd: FormData) {
  await requireSession();
  await prisma.cronogramaResiduos.delete({ where: { id: String(fd.get("id")) } });
  revalidar();
  redirect("/institucional/cronogramas");
}

export async function agregarDia(fd: FormData) {
  await requireSession();
  const id = String(fd.get("id"));
  const fecha = fechaDia(fd.get("fecha"));
  if (!fecha) throw new Error("Falta la fecha");
  const feriado = fd.get("feriado") === "on";
  const barrios = String(fd.get("barrios") ?? "")
    .split(/\r?\n|,/)
    .map((b) => b.trim())
    .filter(Boolean)
    .join("\n");
  if (!feriado && !barrios) throw new Error("Cargá al menos un barrio o marcá feriado");
  await prisma.cronogramaResiduosDia.create({
    data: { cronogramaId: id, fecha, barrios, feriado, nota: String(fd.get("nota") ?? "").trim() || null },
  });
  revalidar(id);
}

export async function borrarDia(fd: FormData) {
  await requireSession();
  const id = String(fd.get("id"));
  await prisma.cronogramaResiduosDia.delete({ where: { id: String(fd.get("diaId")) } });
  revalidar(id);
}

export async function agregarDocumento(fd: FormData) {
  await requireSession();
  const id = String(fd.get("id"));
  const file = fd.get("archivo");
  if (!(file instanceof File) || file.size === 0) throw new Error("Elegí un archivo");
  const g = await guardarArchivoCronograma(id, file);
  await prisma.cronogramaResiduosDoc.create({
    data: {
      cronogramaId: id,
      titulo: String(fd.get("titulo") ?? "").trim() || file.name,
      url: g.url,
      mimeType: g.mimeType,
      bytes: g.bytes,
    },
  });
  revalidar(id);
}

export async function borrarDocumento(fd: FormData) {
  await requireSession();
  const id = String(fd.get("id"));
  await prisma.cronogramaResiduosDoc.delete({ where: { id: String(fd.get("docId")) } });
  revalidar(id);
}
