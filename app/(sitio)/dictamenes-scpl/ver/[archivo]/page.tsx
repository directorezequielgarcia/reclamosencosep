import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DICTAMENES_SLUGS, puedeDescargarDictamen } from "@/lib/dictamenes-scpl";
import { ipDeRequest, registrarVisita } from "@/lib/visitas";

export const metadata = { title: "Dictamen · ENCOSEP", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function VerDictamenPage({ params }: { params: Promise<{ archivo: string }> }) {
  const { archivo } = await params;
  const session = await auth();
  if (!session) redirect(`/ingresar?callbackUrl=${encodeURIComponent(`/dictamenes-scpl/ver/${archivo}`)}`);
  const dic = DICTAMENES_SLUGS[archivo];
  if (!dic) notFound();

  try {
    const h = await headers();
    await registrarVisita(
      `descarga:${archivo}#u=${session.user.id}`,
      ipDeRequest(new Request("http://x", { headers: h })),
      h.get("user-agent"),
    );
  } catch {
    // El registro nunca debe romper la lectura.
  }

  const u = await prisma.usuario.findUnique({
    where: { id: session.user.id },
    select: { nombre: true, apellido: true, dni: true },
  });
  const marca = u ? `${u.apellido}, ${u.nombre} · DNI ${u.dni}` : `DNI ${session.user.dni}`;

  return (
    <main className="visor-protegido max-w-3xl mx-auto px-3 py-6">
      <style>{`
        .visor-protegido, .visor-protegido * { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
        .visor-protegido img { pointer-events: none; -webkit-user-drag: none; }
        @media print { body { display: none !important; } }
      `}</style>
      <div className="flex items-center justify-between mb-4 gap-3">
        <Link href="/dictamenes-scpl" className="text-sm text-navy underline underline-offset-4">
          ← Volver
        </Link>
        <div className="text-right">
          <div className="text-sm font-extrabold text-navy">{dic.numero}</div>
          <div className="text-xs text-muted">{dic.servicio}</div>
        </div>
      </div>
      {puedeDescargarDictamen(session.user.id) && (
        <a
          href={`/api/dictamenes-scpl/${archivo}/pdf`}
          download
          className="mb-4 inline-block px-5 py-2.5 rounded-lg bg-navy text-white text-sm font-bold"
        >
          Descargar PDF
        </a>
      )}
      <div className="flex flex-col gap-4">
        {Array.from({ length: dic.paginas }, (_, i) => i + 1).map((n) => (
          <div key={n} className="relative border border-line bg-white shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/dictamenes-scpl/${archivo}/${n}`}
              alt={`${dic.numero}, página ${n} de ${dic.paginas}`}
              draggable={false}
              loading={n > 2 ? "lazy" : "eager"}
              className="w-full h-auto block"
            />
            <div
              aria-hidden
              className="absolute inset-0 pointer-events-none overflow-hidden flex flex-col justify-around items-center"
              style={{ opacity: 0.13 }}
            >
              {[0, 1, 2, 3].map((k) => (
                <span key={k} className="text-navy font-extrabold whitespace-nowrap text-lg sm:text-2xl" style={{ transform: "rotate(-28deg)" }}>
                  {marca}
                </span>
              ))}
            </div>
            <div className="text-[10px] text-muted text-right px-2 py-1">
              Página {n} de {dic.paginas}
            </div>
          </div>
        ))}
      </div>
      <script
        dangerouslySetInnerHTML={{
          __html: `document.addEventListener('contextmenu',function(e){e.preventDefault()});document.addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&['s','p','u'].indexOf(e.key.toLowerCase())>-1)e.preventDefault()});`,
        }}
      />
    </main>
  );
}
