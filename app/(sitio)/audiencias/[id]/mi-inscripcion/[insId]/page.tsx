import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { SeccionHeader } from "@/components/ui/SeccionHeader";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { audienciaPermiteInscripcion } from "@/lib/audiencias";
import { actualizarInscripcion } from "@/app/admin/audiencias/actions";
import FotoDniInput from "../../FotoDniInput";
import ParticipacionInput from "../../ParticipacionInput";

export const metadata = { title: "Mi inscripción · ENCOSEP", robots: { index: false } };

const INPUT = "px-3 py-2 rounded-lg border border-line-strong text-sm bg-paper";

export default async function MiInscripcion({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; insId: string }>;
  searchParams: Promise<{ guardado?: string }>;
}) {
  const { id, insId } = await params;
  const sp = await searchParams;
  const ins = await prisma.inscripcionAudiencia.findUnique({
    where: { id: insId },
    include: { audiencia: true },
  });
  if (!ins || ins.audienciaId !== id) notFound();
  const a = ins.audiencia;
  const abierta =
    audienciaPermiteInscripcion(a.estado) &&
    !(a.inscripcionCierra && a.inscripcionCierra.getTime() < Date.now());

  return (
    <>
      <SeccionHeader
        kicker="Mi inscripción"
        titulo={a.titulo}
        descripcion={`DNI ${ins.dni}`}
      />
      <main className="max-w-2xl mx-auto px-6 py-10 flex flex-col gap-5">
        {sp.guardado === "1" && (
          <div className="rounded-xl border border-svc-green bg-svc-green/10 p-4 text-sm text-navy">
            Guardamos tu borrador. Tu inscripción <strong>todavía no está confirmada</strong>:
            volvé cuando tengas tu DNI, entrando con tu DNI y correo desde la página de la audiencia
            (o desde este mismo enlace), y completala antes del cierre.
          </div>
        )}
        {!abierta ? (
          <div className="rounded-xl border border-dashed border-line-strong bg-paper-2 p-6 text-sm text-muted">
            La inscripción ya cerró, no se puede modificar.
          </div>
        ) : (
          <form
            action={actualizarInscripcion}
            className="rounded-2xl border-2 border-svc-red/40 bg-svc-red/5 p-5 grid sm:grid-cols-2 gap-3"
          >
            <input type="hidden" name="inscripcionId" value={ins.id} />
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="text-[11px] uppercase tracking-wider text-muted font-semibold">Nombre completo *</span>
              <input name="nombre" defaultValue={ins.nombre} className={INPUT} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-wider text-muted font-semibold">Teléfono *</span>
              <input name="telefono" type="tel" defaultValue={ins.telefono ?? ""} className={INPUT} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-wider text-muted font-semibold">Correo electrónico *</span>
              <input name="email" type="email" required defaultValue={ins.email} className={INPUT} />
            </label>
            <ParticipacionInput defaultValue={ins.participacion} />
            <label className="flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-wider text-muted font-semibold">
                Foto del DNI (frente) * {ins.fotoDniUrl ? "— ya cargada" : "— falta"}
              </span>
              <FotoDniInput name="fotoDni" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-wider text-muted font-semibold">
                Foto del DNI (dorso) * {ins.fotoDniDorsoUrl ? "— ya cargada" : "— falta"}
              </span>
              <FotoDniInput name="fotoDniDorso" />
            </label>
            <div className="sm:col-span-2 flex flex-col sm:flex-row gap-2">
              <SubmitButton name="accion" value="confirmar" className="flex-1 px-5 py-3 rounded-xl bg-svc-red text-white font-bold uppercase tracking-wider text-sm" pendingText="Enviando…">
                Confirmar inscripción
              </SubmitButton>
              <SubmitButton name="accion" value="borrador" className="flex-1 px-5 py-3 rounded-xl border-2 border-navy text-navy font-bold uppercase tracking-wider text-sm" pendingText="Guardando…">
                Guardar borrador
              </SubmitButton>
            </div>
          </form>
        )}
        <Link href={`/audiencias/${a.id}`} className="text-sm underline text-navy">
          ← Volver a la audiencia
        </Link>
      </main>
    </>
  );
}
