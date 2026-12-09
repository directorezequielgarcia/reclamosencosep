"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { guardarFotoDniAudiencia } from "@/lib/uploads";
import { puedeGestionarAudienciasMedios } from "@/lib/admin";
import type { EstadoAudiencia, ModalidadAudiencia } from "@prisma/client";

const Schema = z.object({
  titulo: z.string().min(3).max(200),
  descripcion: z.string().min(5).max(5000),
  fecha: z.string().min(1),
  lugar: z.string().max(200).optional(),
  enlaceVirtual: z.string().url().optional().or(z.literal("")),
  modalidad: z.enum(["PRESENCIAL", "VIRTUAL", "HIBRIDA"]),
  capacidad: z.coerce.number().int().positive().optional(),
  expedienteNumero: z.string().max(60).optional().or(z.literal("")),
  expedienteTitulo: z.string().max(200).optional().or(z.literal("")),
  inscripcionCierra: z.string().optional().or(z.literal("")),
});

export async function crearAudiencia(formData: FormData) {
  const session = await auth();
  if (!session || !puedeGestionarAudienciasMedios(session.user.rol)) {
    throw new Error("Sin permiso");
  }

  const parsed = Schema.safeParse({
    titulo: formData.get("titulo"),
    descripcion: formData.get("descripcion"),
    fecha: formData.get("fecha"),
    lugar: formData.get("lugar") || undefined,
    enlaceVirtual: formData.get("enlaceVirtual") || undefined,
    modalidad: formData.get("modalidad"),
    capacidad: formData.get("capacidad") || undefined,
    expedienteNumero: formData.get("expedienteNumero") || undefined,
    expedienteTitulo: formData.get("expedienteTitulo") || undefined,
    inscripcionCierra: formData.get("inscripcionCierra") || undefined,
  });
  if (!parsed.success) throw new Error("Datos inválidos");
  const d = parsed.data;

  const a = await prisma.audienciaPublica.create({
    data: {
      titulo: d.titulo,
      descripcion: d.descripcion,
      fecha: new Date(d.fecha),
      lugar: d.lugar ?? null,
      enlaceVirtual: d.enlaceVirtual || null,
      modalidad: d.modalidad as ModalidadAudiencia,
      capacidad: d.capacidad ?? null,
      estado: "ABIERTA_INSCRIPCION",
      autorId: session.user.id,
      expedienteNumero: d.expedienteNumero?.length ? d.expedienteNumero : null,
      expedienteTitulo: d.expedienteTitulo?.length ? d.expedienteTitulo : null,
      inscripcionCierra: d.inscripcionCierra?.length
        ? new Date(d.inscripcionCierra)
        : null,
    },
  });
  revalidatePath("/admin/audiencias");
  revalidatePath("/audiencias");
  redirect(`/admin/audiencias/${a.id}`);
}

export async function cambiarEstadoAudiencia(formData: FormData) {
  const session = await auth();
  if (!session || !puedeGestionarAudienciasMedios(session.user.rol)) {
    throw new Error("Sin permiso");
  }
  const id = String(formData.get("id") ?? "");
  const estado = String(formData.get("estado") ?? "");
  if (!id || !estado) throw new Error("Datos inválidos");

  await prisma.audienciaPublica.update({
    where: { id },
    data: {
      estado: estado as EstadoAudiencia,
      // Si se marca como REALIZADA y no estaba con fecha de realización,
      // la registramos en este momento.
      ...(estado === "REALIZADA"
        ? { realizadaEn: new Date() }
        : {}),
    },
  });
  revalidatePath(`/admin/audiencias/${id}`);
  revalidatePath("/admin/audiencias");
  revalidatePath("/audiencias");
}

const MaterialSchema = z.object({
  audienciaId: z.string().min(1),
  videoUrl: z.string().url().optional().or(z.literal("")),
  transcripcionTaquigraficaUrl: z
    .string()
    .url()
    .optional()
    .or(z.literal("")),
  transcripcionTaquigraficaTexto: z.string().max(200000).optional().or(z.literal("")),
  dictamenTexto: z.string().max(60000).optional().or(z.literal("")),
  dictamenUrl: z.string().url().optional().or(z.literal("")),
  actaTexto: z.string().max(60000).optional().or(z.literal("")),
  actaUrl: z.string().url().optional().or(z.literal("")),
});

/** Actualiza el material post-audiencia: acta, transcripción, video, dictamen. */
export async function actualizarMaterialAudiencia(formData: FormData) {
  const session = await auth();
  if (!session || !puedeGestionarAudienciasMedios(session.user.rol)) {
    throw new Error("Sin permiso");
  }

  const parsed = MaterialSchema.safeParse({
    audienciaId: formData.get("audienciaId"),
    videoUrl: formData.get("videoUrl") || "",
    transcripcionTaquigraficaUrl:
      formData.get("transcripcionTaquigraficaUrl") || "",
    transcripcionTaquigraficaTexto:
      formData.get("transcripcionTaquigraficaTexto") || "",
    dictamenTexto: formData.get("dictamenTexto") || "",
    dictamenUrl: formData.get("dictamenUrl") || "",
    actaTexto: formData.get("actaTexto") || "",
    actaUrl: formData.get("actaUrl") || "",
  });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Datos inválidos");
  }
  const d = parsed.data;

  await prisma.audienciaPublica.update({
    where: { id: d.audienciaId },
    data: {
      videoUrl: d.videoUrl?.length ? d.videoUrl : null,
      transcripcionTaquigraficaUrl: d.transcripcionTaquigraficaUrl?.length
        ? d.transcripcionTaquigraficaUrl
        : null,
      transcripcionTaquigraficaTexto: d.transcripcionTaquigraficaTexto?.length
        ? d.transcripcionTaquigraficaTexto
        : null,
      dictamenTexto: d.dictamenTexto?.length ? d.dictamenTexto : null,
      dictamenUrl: d.dictamenUrl?.length ? d.dictamenUrl : null,
      actaTexto: d.actaTexto?.length ? d.actaTexto : null,
      actaUrl: d.actaUrl?.length ? d.actaUrl : null,
    },
  });

  revalidatePath(`/admin/audiencias/${d.audienciaId}`);
  revalidatePath(`/audiencias/${d.audienciaId}`);
}

const DatosCompletos = z.object({
  nombre: z.string().trim().min(5, "Ingresá nombre y apellido").max(120),
  telefono: z.string().trim().min(6).max(30),
});
const DatosBase = z.object({
  audienciaId: z.string().min(1),
  dni: z.string().min(6).max(15),
  email: z.string().trim().toLowerCase().email(),
  nombre: z.string().trim().max(120).optional(),
  telefono: z.string().trim().max(30).optional(),
  comentario: z.string().max(2000).optional(),
});

/** Lee la modalidad de participación elegida; null si no eligió o el valor no es válido. */
function leerParticipacion(formData: FormData): "PRESENCIAL" | "VIRTUAL" | null {
  const p = String(formData.get("participacion") ?? "");
  return p === "PRESENCIAL" || p === "VIRTUAL" ? p : null;
}

function leerDatos(formData: FormData) {
  return DatosBase.safeParse({
    audienciaId: formData.get("audienciaId"),
    dni: String(formData.get("dni") ?? "").replace(/\D/g, ""),
    email: formData.get("email"),
    nombre: formData.get("nombre") || undefined,
    telefono: formData.get("telefono") || undefined,
    comentario: formData.get("comentario") || undefined,
  });
}

async function audienciaAbierta(id: string) {
  const aud = await prisma.audienciaPublica.findUnique({ where: { id } });
  if (!aud) throw new Error("Audiencia inexistente");
  if (aud.estado !== "ABIERTA_INSCRIPCION" && aud.estado !== "PROGRAMADA") {
    throw new Error("La inscripción está cerrada para esta audiencia");
  }
  if (aud.inscripcionCierra && aud.inscripcionCierra.getTime() < Date.now()) {
    throw new Error("La inscripción está cerrada para esta audiencia");
  }
  return aud;
}

/**
 * Acción pública: inscribirse a una audiencia.
 * accion=borrador guarda sin exigir nombre, teléfono ni foto del DNI (solo DNI
 * y correo); accion=confirmar exige todo y deja la inscripción completa.
 */
export async function inscribirseAudiencia(formData: FormData) {
  const parsed = leerDatos(formData);
  if (!parsed.success) throw new Error("Datos inválidos: revisá DNI y correo");
  const d = parsed.data;
  const borrador = formData.get("accion") === "borrador";
  await audienciaAbierta(d.audienciaId);

  const foto = formData.get("fotoDni");
  const hayFoto = foto instanceof File && foto.size > 0;
  const dorso = formData.get("fotoDniDorso");
  const hayDorso = dorso instanceof File && dorso.size > 0;
  if (!borrador) {
    const c = DatosCompletos.safeParse({ nombre: d.nombre, telefono: d.telefono });
    if (!c.success) throw new Error("Completá nombre completo y teléfono");
    if (!leerParticipacion(formData)) {
      throw new Error("Elegí cómo vas a participar: Presencial o Virtual");
    }
    if (!hayFoto || !hayDorso) {
      throw new Error("Adjuntá las fotos del DNI (frente y dorso) o guardá un borrador");
    }
  }

  const yaExiste = await prisma.inscripcionAudiencia.findUnique({
    where: { audienciaId_dni: { audienciaId: d.audienciaId, dni: d.dni } },
    select: { id: true },
  });
  if (yaExiste) {
    throw new Error(
      "Ya hay una inscripción con ese DNI. Usá «Retomar mi inscripción» para completarla.",
    );
  }

  const subida = hayFoto ? await guardarFotoDniAudiencia(d.audienciaId, foto) : null;
  const subidaDorso = hayDorso ? await guardarFotoDniAudiencia(d.audienciaId, dorso) : null;

  const ins = await prisma.inscripcionAudiencia.create({
    data: {
      audienciaId: d.audienciaId,
      nombre: d.nombre ?? "",
      apellido: "",
      dni: d.dni,
      fotoDniUrl: subida?.url ?? null,
      fotoDniDorsoUrl: subidaDorso?.url ?? null,
      email: d.email,
      telefono: d.telefono || null,
      comentario: d.comentario ?? null,
      participacion: leerParticipacion(formData),
      borrador,
    },
  });

  revalidatePath(`/admin/audiencias/${d.audienciaId}`);
  if (borrador) {
    redirect(`/audiencias/${d.audienciaId}/mi-inscripcion/${ins.id}?guardado=1`);
  }
  redirect(`/audiencias/${d.audienciaId}?inscripto=1`);
}

/** Acción pública: volver a abrir una inscripción propia con DNI + correo. */
export async function retomarInscripcion(formData: FormData) {
  const audienciaId = String(formData.get("audienciaId") ?? "");
  const dni = String(formData.get("dni") ?? "").replace(/\D/g, "");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const ins = audienciaId && dni
    ? await prisma.inscripcionAudiencia.findUnique({
        where: { audienciaId_dni: { audienciaId, dni } },
      })
    : null;
  if (!ins || ins.email.trim().toLowerCase() !== email) {
    redirect(`/audiencias/${audienciaId}?retomar=error#retomar`);
  }
  redirect(`/audiencias/${audienciaId}/mi-inscripcion/${ins.id}`);
}

/** Acción pública: editar/completar una inscripción propia. */
export async function actualizarInscripcion(formData: FormData) {
  const id = String(formData.get("inscripcionId") ?? "");
  const ins = await prisma.inscripcionAudiencia.findUnique({ where: { id } });
  if (!ins) throw new Error("Inscripción inexistente");
  await audienciaAbierta(ins.audienciaId);

  const borrador = formData.get("accion") === "borrador";
  const nombre = String(formData.get("nombre") ?? "").trim();
  const telefono = String(formData.get("telefono") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const comentario = String(formData.get("comentario") ?? "").trim();
  if (!z.string().email().safeParse(email).success) throw new Error("Correo inválido");

  const foto = formData.get("fotoDni");
  const hayFoto = foto instanceof File && foto.size > 0;
  const dorso = formData.get("fotoDniDorso");
  const hayDorso = dorso instanceof File && dorso.size > 0;
  if (!borrador) {
    const c = DatosCompletos.safeParse({ nombre, telefono });
    if (!c.success) throw new Error("Completá nombre completo y teléfono");
    if (!leerParticipacion(formData)) {
      throw new Error("Elegí cómo vas a participar: Presencial o Virtual");
    }
    if ((!hayFoto && !ins.fotoDniUrl) || (!hayDorso && !ins.fotoDniDorsoUrl)) {
      throw new Error("Adjuntá las fotos del DNI (frente y dorso) o guardá un borrador");
    }
  }
  const subida = hayFoto ? await guardarFotoDniAudiencia(ins.audienciaId, foto) : null;
  const subidaDorso = hayDorso ? await guardarFotoDniAudiencia(ins.audienciaId, dorso) : null;

  await prisma.inscripcionAudiencia.update({
    where: { id },
    data: {
      nombre,
      apellido: "",
      telefono: telefono || null,
      email,
      comentario: comentario || null,
      participacion: leerParticipacion(formData) ?? ins.participacion,
      ...(subida ? { fotoDniUrl: subida.url } : {}),
      ...(subidaDorso ? { fotoDniDorsoUrl: subidaDorso.url } : {}),
      borrador,
    },
  });

  revalidatePath(`/admin/audiencias/${ins.audienciaId}`);
  if (borrador) {
    redirect(`/audiencias/${ins.audienciaId}/mi-inscripcion/${id}?guardado=1`);
  }
  redirect(`/audiencias/${ins.audienciaId}?inscripto=1`);
}
