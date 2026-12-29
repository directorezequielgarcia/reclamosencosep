import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { esDireccion } from "@/lib/admin";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Visitas a Dictámenes SCPL · Panel ENCOSEP" };
export const dynamic = "force-dynamic";

const TZ = "America/Argentina/Buenos_Aires";
const fmt = new Intl.DateTimeFormat("es-AR", {
  timeZone: TZ,
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function dispositivo(ua: string | null) {
  if (!ua) return "—";
  const so = /Android/i.test(ua)
    ? "Android"
    : /iPhone|iPad|iOS/i.test(ua)
      ? "iPhone/iPad"
      : /Windows/i.test(ua)
        ? "Windows"
        : /Mac OS/i.test(ua)
          ? "Mac"
          : /Linux/i.test(ua)
            ? "Linux"
            : "Otro";
  const nav = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "";
  const bot = /bot|crawl|spider|preview|whatsapp|facebookexternalhit/i.test(ua) ? " · bot/vista previa" : "";
  return `${so}${nav ? " · " + nav : ""}${bot}`;
}

export default async function DictamenesVisitasPage() {
  const session = await auth();
  if (!session || !esDireccion(session.user.rol)) redirect("/admin");

  const crudas = await prisma.visita.findMany({
    where: {
      OR: [
        { path: { startsWith: "/dictamenes-scpl" } },
        { path: { startsWith: "acceso:/dictamenes-scpl" } },
        { path: { startsWith: "descarga:" } },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  // El contador general anota cada apertura sin saber quién es; si el mismo equipo
  // entró con usuario en esos segundos, esa fila anónima es la misma visita: se descarta.
  const conUsuario = crudas.filter((v) => v.path.includes("#u=") && v.path.startsWith("acceso:"));
  const depuradas = crudas.filter(
    (v) =>
      v.path.includes("#u=") ||
      v.path.startsWith("descarga:") ||
      !conUsuario.some((c) => c.ipHash === v.ipHash && Math.abs(c.createdAt.getTime() - v.createdAt.getTime()) <= 10_000),
  );
  const visitas = depuradas.map((v) => {
    const [base, u] = v.path.split("#u=");
    const tipo = base.startsWith("descarga:") ? "descarga" : base.startsWith("acceso:") ? "acceso" : "puerta";
    return { ...v, tipo, base, usuarioId: u ?? null };
  });
  const ids = [...new Set(visitas.map((v) => v.usuarioId).filter((x): x is string => !!x))];
  const usuarios = await prisma.usuario.findMany({
    where: { id: { in: ids } },
    select: { id: true, nombre: true, apellido: true, dni: true },
  });
  const quien = new Map(usuarios.map((u) => [u.id, `${u.apellido}, ${u.nombre} (DNI ${u.dni})`]));

  const puertas = visitas.filter((v) => v.tipo === "puerta");
  const accesos = visitas.filter((v) => v.tipo === "acceso");
  const descargas = visitas.filter((v) => v.tipo === "descarga");
  const identificados = new Set(visitas.map((v) => v.usuarioId).filter(Boolean));
  const codigo = (h: string) => h.slice(0, 6);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-extrabold text-navy">Visitas a Dictámenes SCPL</h1>
        <p className="text-sm text-muted mt-1">
          Quién llegó al link <span className="font-mono">/dictamenes-scpl</span>, quién ingresó con usuario y clave y qué dictamen leyó. Horarios de Comodoro
          Rivadavia. El visitante se identifica con un código (hash de IP, no se guarda la IP). Últimos 500 registros.
        </p>
      </header>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi label="Llegaron al link sin ingresar" valor={puertas.length} />
        <Kpi label="Ingresaron con usuario" valor={accesos.length} />
        <Kpi label="Dictámenes leídos" valor={descargas.length} />
        <Kpi label="Usuarios distintos" valor={identificados.size} />
      </div>

      <section className="rounded-2xl border border-line bg-paper overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-muted border-b border-line">
              <th className="p-3">Fecha y hora</th>
              <th className="p-3">Qué hizo</th>
              <th className="p-3">Usuario</th>
              <th className="p-3">Código de equipo</th>
              <th className="p-3">Dispositivo</th>
            </tr>
          </thead>
          <tbody>
            {visitas.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-muted">
                  Todavía no hay visitas registradas.
                </td>
              </tr>
            )}
            {visitas.map((v) => (
              <tr key={v.id} className="border-b border-line last:border-0">
                <td className="p-3 whitespace-nowrap">{fmt.format(v.createdAt)}</td>
                <td className="p-3">
                  {v.tipo === "descarga"
                    ? `${v.base.endsWith(".pdf") ? "Descargó PDF" : "Leyó"}: ${v.base.replace("descarga:", "").replace(/\.pdf$/, "")}`
                    : v.tipo === "acceso"
                      ? "Ingresó y vio los dictámenes"
                      : "Abrió el link (pantalla de acceso)"}
                </td>
                <td className="p-3 text-xs">{v.usuarioId ? (quien.get(v.usuarioId) ?? "—") : "No identificado"}</td>
                <td className="p-3 font-mono text-xs">{codigo(v.ipHash)}</td>
                <td className="p-3 text-xs">{dispositivo(v.userAgent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function Kpi({ label, valor }: { label: string; valor: number }) {
  return (
    <div className="rounded-2xl border border-line bg-paper p-4">
      <div className="text-3xl font-extrabold text-navy">{valor}</div>
      <div className="text-xs text-muted mt-1">{label}</div>
    </div>
  );
}
