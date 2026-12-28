import Link from "next/link";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { SeccionHeader } from "@/components/ui/SeccionHeader";
import { ipDeRequest, registrarVisita } from "@/lib/visitas";

// Página "no listada": no está enlazada en el menú ni en el home, y se pide a
// los buscadores que no la indexen. El contenido exige usuario y clave.
export const metadata = {
  title: "Dictámenes y expedientes · ENCOSEP",
  robots: { index: false, follow: false, nocache: true },
};
export const dynamic = "force-dynamic";

const DICTAMENES = [
  {
    numero: "Dictamen 19/2026",
    servicio: "Energía eléctrica",
    detalle: "Dictamen favorable · Readecuación tarifaria SCPL (noviembre 2026)",
    archivo: "dictamen-19-2026-energia-scpl.pdf",
  },
  {
    numero: "Dictamen 20/2026",
    servicio: "Saneamiento",
    detalle: "Dictamen favorable · Readecuación tarifaria SCPL (noviembre 2026)",
    archivo: "dictamen-20-2026-saneamiento-scpl.pdf",
  },
];

const DESTINO = "/dictamenes-scpl";

export default async function DictamenesScplPage() {
  const session = await auth();

  if (session) {
    // Estadística interna (solo se ve en el panel admin, no se informa acá).
    try {
      const h = await headers();
      const req = new Request("http://x", { headers: h });
      await registrarVisita(`acceso:${DESTINO}#u=${session.user.id}`, ipDeRequest(req), h.get("user-agent"));
    } catch {
      // El registro nunca debe romper la página.
    }
  }

  return (
    <>
      <SeccionHeader
        kicker="Acceso a la información pública"
        titulo="Dictámenes y expedientes"
        descripcion="Dictámenes del ENCOSEP sobre la readecuación tarifaria de la Sociedad Cooperativa Popular Limitada (SCPL)."
      />
      <main className="max-w-3xl mx-auto px-6 py-10">
        {!session ? (
          <div className="rounded-2xl border border-line bg-paper p-6 flex flex-col gap-4">
            <p className="text-navy leading-relaxed">
              Usted está solicitando el acceso a la información pública. Acceda con su usuario y clave, y luego podrá
              obtener el contenido.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href={`/ingresar?callbackUrl=${encodeURIComponent(DESTINO)}`}
                className="px-5 py-2.5 rounded-lg bg-navy text-white text-sm font-bold"
              >
                Ingresar
              </Link>
              <Link
                href={`/crear-cuenta?callbackUrl=${encodeURIComponent(DESTINO)}`}
                className="px-5 py-2.5 rounded-lg border border-navy text-navy text-sm font-bold"
              >
                Crear usuario y clave
              </Link>
            </div>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {DICTAMENES.map((d) => (
              <li key={d.archivo}>
                <a
                  href={`/api/dictamenes-scpl/${d.archivo}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-2xl border border-line bg-paper p-5 hover:shadow transition"
                >
                  <div className="text-[11px] uppercase tracking-wider font-bold text-svc-orange">{d.servicio}</div>
                  <h3 className="text-lg font-extrabold text-navy mt-1">{d.numero}</h3>
                  <p className="text-sm text-muted mt-1">{d.detalle}</p>
                  <span className="inline-block mt-2 text-xs text-navy-2 font-bold underline underline-offset-4">
                    Abrir PDF
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
