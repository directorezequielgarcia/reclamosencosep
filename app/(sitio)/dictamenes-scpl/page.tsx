import { SeccionHeader } from "@/components/ui/SeccionHeader";
import { EnlaceRastreado } from "@/components/ui/DescargaTracker";

// Página "no listada": no está enlazada en el menú ni en el home, y se pide a
// los buscadores que no la indexen. Solo accede quien tiene el link.
export const metadata = {
  title: "Dictámenes Readecuación Tarifaria SCPL · ENCOSEP",
  robots: { index: false, follow: false, nocache: true },
};

const DICTAMENES = [
  {
    numero: "Dictamen 19/2026",
    servicio: "Energía eléctrica",
    detalle: "Dictamen favorable · Readecuación tarifaria SCPL (noviembre 2026)",
    href: "/dictamenes-scpl/dictamen-19-2026-energia-scpl.pdf",
  },
  {
    numero: "Dictamen 20/2026",
    servicio: "Saneamiento",
    detalle: "Dictamen favorable · Readecuación tarifaria SCPL (noviembre 2026)",
    href: "/dictamenes-scpl/dictamen-20-2026-saneamiento-scpl.pdf",
  },
];

export default function DictamenesScplPage() {
  return (
    <>
      <SeccionHeader
        kicker="Readecuación tarifaria"
        titulo="Dictámenes SCPL"
        descripcion="Dictámenes del ENCOSEP sobre la readecuación tarifaria de la Sociedad Cooperativa Popular Limitada (SCPL)."
      />
      <main className="max-w-3xl mx-auto px-6 py-10">
        <ul className="flex flex-col gap-3">
          {DICTAMENES.map((d) => (
            <li key={d.href}>
              <EnlaceRastreado
                href={d.href}
                className="block rounded-2xl border border-line bg-paper p-5 hover:shadow transition"
              >
                <div className="text-[11px] uppercase tracking-wider font-bold text-svc-orange">
                  {d.servicio}
                </div>
                <h3 className="text-lg font-extrabold text-navy mt-1">{d.numero}</h3>
                <p className="text-sm text-muted mt-1">{d.detalle}</p>
                <span className="inline-block mt-2 text-xs text-navy-2 font-bold underline underline-offset-4">
                  Abrir PDF
                </span>
              </EnlaceRastreado>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
