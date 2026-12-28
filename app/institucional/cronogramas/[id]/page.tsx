import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { puedeGestionarCronogramasResiduos } from "@/lib/admin";
import {
  actualizarCronograma,
  agregarDia,
  agregarDocumento,
  alternarPublicado,
  borrarCronograma,
  borrarDia,
  borrarDocumento,
} from "../actions";
import { SubmitButton } from "@/components/ui/SubmitButton";

export const metadata = { title: "Cronograma · ENCOSEP" };
export const dynamic = "force-dynamic";

const input = "px-3 py-2 rounded-lg border border-line-strong text-sm bg-paper w-full";
const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
const fechaLarga = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", weekday: "long", day: "2-digit", month: "long" });

export default async function CronogramaEditarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session) redirect(`/ingresar?callbackUrl=/institucional/cronogramas/${id}`);
  if (!puedeGestionarCronogramasResiduos(session.user.rol)) redirect("/institucional");

  const c = await prisma.cronogramaResiduos.findUnique({
    where: { id },
    include: { dias: { orderBy: { fecha: "asc" } }, documentos: { orderBy: { createdAt: "asc" } } },
  });
  if (!c) notFound();

  return (
    <main className="max-w-3xl mx-auto px-5 py-8 flex flex-col gap-6">
      <Link href="/institucional/cronogramas" className="text-sm text-navy underline underline-offset-4">
        ← Cronogramas
      </Link>

      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-navy">{c.titulo}</h1>
          <p className={`text-sm mt-1 font-bold ${c.publicado ? "text-svc-green" : "text-muted"}`}>
            {c.publicado ? "Publicado en la página de Residuos" : "Borrador: todavía no lo ve el público"}
          </p>
        </div>
        <form action={alternarPublicado}>
          <input type="hidden" name="id" value={c.id} />
          <SubmitButton className="px-4 py-2 rounded-lg bg-navy text-white text-sm font-bold whitespace-nowrap">
            {c.publicado ? "Despublicar" : "Publicar"}
          </SubmitButton>
        </form>
      </header>

      <section className="rounded-2xl border border-line bg-paper p-5">
        <h2 className="text-base font-extrabold text-navy mb-3">Datos y descripción</h2>
        <form action={actualizarCronograma} className="grid sm:grid-cols-2 gap-3">
          <input type="hidden" name="id" value={c.id} />
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy">
            Tipo
            <select name="tipo" defaultValue={c.tipo} className={input}>
              <option value="BARRIO_LIMPIO">Barrio Limpio</option>
              <option value="BATEAS">Bateas diferenciales</option>
              <option value="OTRO">Otro</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy">
            Título
            <input name="titulo" defaultValue={c.titulo} required className={input} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy">
            Vigente desde
            <input name="desde" type="date" defaultValue={iso(c.desde)} className={input} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy">
            Vigente hasta (después de esta fecha deja de mostrarse)
            <input name="hasta" type="date" defaultValue={iso(c.hasta)} className={input} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy sm:col-span-2">
            Descripción
            <textarea name="descripcion" rows={4} defaultValue={c.descripcion ?? ""} className={input} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy sm:col-span-2">
            Recordatorio destacado
            <input name="aviso" defaultValue={c.aviso ?? ""} className={input} />
          </label>
          <div className="sm:col-span-2">
            <SubmitButton className="px-5 py-2.5 rounded-lg bg-navy text-white text-sm font-bold">Guardar cambios</SubmitButton>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-line bg-paper p-5 flex flex-col gap-4">
        <h2 className="text-base font-extrabold text-navy">Calendario (día por día)</h2>
        {c.dias.length === 0 && <p className="text-sm text-muted">Todavía no cargaste ningún día.</p>}
        <ul className="flex flex-col divide-y divide-line">
          {c.dias.map((d) => (
            <li key={d.id} className="py-2 flex items-start justify-between gap-3 text-sm">
              <div>
                <div className="font-bold text-navy capitalize">{fechaLarga.format(d.fecha)}</div>
                <div className="text-navy">{d.feriado ? "Feriado, sin recolección" : d.barrios.split("\n").join(" · ")}</div>
                {d.nota && <div className="text-xs text-muted">{d.nota}</div>}
              </div>
              <form action={borrarDia}>
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="diaId" value={d.id} />
                <button className="text-xs text-svc-red underline underline-offset-4">Quitar</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={agregarDia} className="grid sm:grid-cols-2 gap-3 border-t border-line pt-4">
          <input type="hidden" name="id" value={c.id} />
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy">
            Fecha
            <input name="fecha" type="date" required className={input} />
          </label>
          <label className="flex items-center gap-2 text-sm text-navy sm:mt-6">
            <input name="feriado" type="checkbox" /> Es feriado (sin recolección)
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy sm:col-span-2">
            Barrios (uno por línea o separados por coma)
            <textarea name="barrios" rows={4} className={input} placeholder={"Roca\nSan Martín\nStandard Sur"} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy sm:col-span-2">
            Nota del día (opcional)
            <input name="nota" className={input} />
          </label>
          <div className="sm:col-span-2">
            <SubmitButton className="px-5 py-2.5 rounded-lg bg-navy-2 text-white text-sm font-bold">Agregar día</SubmitButton>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-line bg-paper p-5 flex flex-col gap-4">
        <h2 className="text-base font-extrabold text-navy">Documentos (PDF, Word, Excel o imagen, hasta 4 MB)</h2>
        {c.documentos.length === 0 && <p className="text-sm text-muted">Sin documentos adjuntos.</p>}
        <ul className="flex flex-col divide-y divide-line">
          {c.documentos.map((d) => (
            <li key={d.id} className="py-2 flex items-center justify-between gap-3 text-sm">
              <a href={d.url} target="_blank" rel="noopener noreferrer" className="text-navy font-bold underline underline-offset-4">
                {d.titulo}
              </a>
              <form action={borrarDocumento}>
                <input type="hidden" name="id" value={c.id} />
                <input type="hidden" name="docId" value={d.id} />
                <button className="text-xs text-svc-red underline underline-offset-4">Quitar</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={agregarDocumento} className="grid sm:grid-cols-2 gap-3 border-t border-line pt-4" encType="multipart/form-data">
          <input type="hidden" name="id" value={c.id} />
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy">
            Título del documento
            <input name="titulo" className={input} placeholder="ej: Cronograma completo (PDF)" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy">
            Archivo
            <input name="archivo" type="file" required accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png" className={input} />
          </label>
          <div className="sm:col-span-2">
            <SubmitButton className="px-5 py-2.5 rounded-lg bg-navy-2 text-white text-sm font-bold">Subir documento</SubmitButton>
          </div>
        </form>
      </section>

      <form action={borrarCronograma} className="text-right">
        <input type="hidden" name="id" value={c.id} />
        <button className="text-xs text-svc-red underline underline-offset-4">Eliminar este cronograma</button>
      </form>
    </main>
  );
}
