import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { puedeGestionarCronogramasResiduos } from "@/lib/admin";
import { crearCronograma } from "./actions";
import { SubmitButton } from "@/components/ui/SubmitButton";

export const metadata = { title: "Cronogramas de residuos · ENCOSEP" };
export const dynamic = "force-dynamic";

export const TIPO_LABEL: Record<string, string> = {
  BARRIO_LIMPIO: "Barrio Limpio",
  BATEAS: "Bateas diferenciales",
  OTRO: "Otro",
};

const input = "px-3 py-2 rounded-lg border border-line-strong text-sm bg-paper w-full";

export default async function CronogramasPage() {
  const session = await auth();
  if (!session) redirect("/ingresar?callbackUrl=/institucional/cronogramas");
  if (!puedeGestionarCronogramasResiduos(session.user.rol)) redirect("/institucional");

  const lista = await prisma.cronogramaResiduos.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { dias: true, documentos: true } } },
  });

  return (
    <main className="max-w-3xl mx-auto px-5 py-8 flex flex-col gap-6">
      <Link href="/institucional" className="text-sm text-navy underline underline-offset-4">
        ← Panel institucional
      </Link>
      <header>
        <h1 className="text-2xl font-extrabold text-navy">Cronogramas de residuos</h1>
        <p className="text-sm text-muted mt-1">
          Cargá el calendario de Barrio Limpio, Bateas diferenciales u otras campañas, con descripción y documentos.
          Se muestran en la página de Gestión de Residuos del ENCOSEP cuando los publicás.
        </p>
      </header>

      <section className="rounded-2xl border border-line bg-paper p-5">
        <h2 className="text-base font-extrabold text-navy mb-3">Nuevo cronograma</h2>
        <form action={crearCronograma} className="grid sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy">
            Tipo
            <select name="tipo" className={input} defaultValue="BARRIO_LIMPIO">
              <option value="BARRIO_LIMPIO">Barrio Limpio</option>
              <option value="BATEAS">Bateas diferenciales</option>
              <option value="OTRO">Otro</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy">
            Título
            <input name="titulo" required placeholder="ej: Barrio Limpio · enero 2027" className={input} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy">
            Vigente desde
            <input name="desde" type="date" className={input} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy">
            Vigente hasta
            <input name="hasta" type="date" className={input} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy sm:col-span-2">
            Descripción (qué es, cómo funciona)
            <textarea name="descripcion" rows={3} className={input} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-navy sm:col-span-2">
            Recordatorio destacado
            <input name="aviso" placeholder="ej: Los residuos van debajo del cesto. Hasta 1 m³ por casa." className={input} />
          </label>
          <div className="sm:col-span-2">
            <SubmitButton className="px-5 py-2.5 rounded-lg bg-navy text-white text-sm font-bold">Crear y seguir cargando</SubmitButton>
          </div>
        </form>
      </section>

      <section className="flex flex-col gap-3">
        {lista.length === 0 && <p className="text-sm text-muted">Todavía no hay cronogramas cargados.</p>}
        {lista.map((c) => (
          <Link
            key={c.id}
            href={`/institucional/cronogramas/${c.id}`}
            className="block rounded-2xl border border-line bg-paper p-4 hover:shadow transition"
          >
            <div className="flex items-center gap-2 text-[11px]">
              <span className="uppercase tracking-wider font-bold text-svc-green">{TIPO_LABEL[c.tipo] ?? c.tipo}</span>
              <span className={c.publicado ? "text-svc-green font-bold" : "text-muted"}>
                {c.publicado ? "· Publicado" : "· Borrador"}
              </span>
            </div>
            <div className="text-base font-extrabold text-navy mt-0.5">{c.titulo}</div>
            <div className="text-xs text-muted mt-0.5">
              {c._count.dias} días cargados · {c._count.documentos} documentos
            </div>
          </Link>
        ))}
      </section>
    </main>
  );
}
