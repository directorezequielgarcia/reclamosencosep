import { prisma } from "@/lib/prisma";

const TIPO_LABEL: Record<string, string> = {
  BARRIO_LIMPIO: "Barrio Limpio",
  BATEAS: "Bateas diferenciales",
  OTRO: "Cronograma",
};

const fmtDia = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", weekday: "long", day: "2-digit", month: "long" });
const fmtCorta = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", day: "2-digit", month: "long", year: "numeric" });
const hoyAR = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()); // YYYY-MM-DD

/** Cronogramas de higiene urbana publicados (cargados por la UGEM o el Ente). */
export async function CronogramaResiduos() {
  const hoy = hoyAR();
  const hoyDate = new Date(`${hoy}T00:00:00.000Z`);
  const lista = await prisma.cronogramaResiduos.findMany({
    where: { publicado: true, OR: [{ hasta: null }, { hasta: { gte: hoyDate } }] },
    orderBy: [{ desde: "asc" }, { createdAt: "asc" }],
    include: { dias: { orderBy: { fecha: "asc" } }, documentos: { orderBy: { createdAt: "asc" } } },
  });
  if (lista.length === 0) return null;

  return (
    <section aria-label="Cronogramas de recolección especial" className="flex flex-col gap-4">
      <h2 className="text-2xl font-extrabold text-navy">Cronogramas de Barrio Limpio y Bateas</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {lista.map((c) => (
          <article key={c.id} className="rounded-2xl border border-line bg-paper p-5 flex flex-col gap-3">
            <header>
              <div className="text-[11px] uppercase tracking-wider font-bold text-svc-green">
                {TIPO_LABEL[c.tipo] ?? "Cronograma"}
                {c.desde && c.hasta && ` · ${fmtCorta.format(c.desde)} al ${fmtCorta.format(c.hasta)}`}
              </div>
              <h3 className="text-lg font-extrabold text-navy mt-0.5">{c.titulo}</h3>
            </header>
            {c.descripcion && <p className="text-sm text-navy leading-relaxed whitespace-pre-line">{c.descripcion}</p>}
            {c.aviso && (
              <p className="text-sm font-bold text-navy bg-svc-yellow/30 border border-svc-yellow rounded-lg px-3 py-2">
                {c.aviso}
              </p>
            )}
            {c.dias.length > 0 && (
              <ul className="flex flex-col divide-y divide-line">
                {c.dias.map((d) => {
                  const esHoy = d.fecha.toISOString().slice(0, 10) === hoy;
                  return (
                    <li key={d.id} className={`py-2 text-sm ${esHoy ? "bg-svc-green/10 -mx-2 px-2 rounded-lg" : ""}`}>
                      <div className="font-bold text-navy capitalize">
                        {fmtDia.format(d.fecha)}
                        {esHoy && <span className="ml-2 text-[10px] uppercase text-svc-green">hoy</span>}
                      </div>
                      <div className={d.feriado ? "text-muted italic" : "text-navy"}>
                        {d.feriado ? "Feriado, sin recolección" : d.barrios.split("\n").join(" · ")}
                      </div>
                      {d.nota && <div className="text-xs text-muted">{d.nota}</div>}
                    </li>
                  );
                })}
              </ul>
            )}
            {c.documentos.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {c.documentos.map((d) => (
                  <a
                    key={d.id}
                    href={d.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-navy-2 underline underline-offset-4"
                  >
                    {d.titulo}
                  </a>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
