// Carga inicial: cronogramas Barrio Limpio y Bateas (28/12/2026 al 02/01/2027).
// Idempotente: si ya existe uno con el mismo título, no lo duplica.
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const d = (s) => new Date(`${s}T12:00:00.000Z`);
const FECHAS = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"];

const DATA = [
  {
    tipo: "BARRIO_LIMPIO",
    titulo: "Barrio Limpio · 28 de diciembre al 2 de enero",
    aviso: "Los residuos van debajo del cesto de residuos domiciliarios. Hasta 1 m³ por casa.",
    doc: { titulo: "Cronograma original (imagen)", url: "/residuos/barrio-limpio-28dic-02ene.png", mimeType: "image/png" },
    dias: [
      ["Máximo Abasolo", "Ciudadela", "Padre Corti", "Gasoducto"],
      ["José Fuch", "13 de Diciembre", "9 de Julio", "San Martín Oeste", "Mosconi Este"],
      ["Quirno Costa", "San Martín", "Próspero Palazzo"],
      ["Stella Maris", "Humberto Beghin", "Standard Norte", "Gobernador Fontana", "Standard Sur"],
      null,
      ["Roca", "Juan XXIII", "Caleta Córdova", "El Faro", "La Cantera", "Restinga Alí"],
    ],
  },
  {
    tipo: "BATEAS",
    titulo: "Bateas diferenciales · diciembre 2026 y enero 2027",
    aviso: null,
    doc: { titulo: "Cronograma original (imagen)", url: "/residuos/bateas-diferenciales-dic2026-ene2027.png", mimeType: "image/png" },
    dias: [
      ["Roca", "San Martín", "René Favaloro", "Standard Sur"],
      ["Roque González", "Radio Estación", "Presidente Ortiz", "Padre Corti"],
      ["Moure", "Pietrobelli", "Güemes", "Astra"],
      ["Abel Amaya", "Máximo Abasolo", "Centenario", "Gesta de Malvinas"],
      null,
      ["El Atardecer", "San Isidro Labrador", "Sarmiento", "Cerro de la Cruz"],
    ],
  },
];

const autor = await prisma.usuario.findFirst({ where: { rol: "SUPER_ADMIN" }, select: { id: true } });
for (const c of DATA) {
  if (await prisma.cronogramaResiduos.findFirst({ where: { titulo: c.titulo } })) { console.log("ya existe:", c.titulo); continue; }
  await prisma.cronogramaResiduos.create({
    data: {
      tipo: c.tipo, titulo: c.titulo, aviso: c.aviso, publicado: true,
      desde: d(FECHAS[0]), hasta: d(FECHAS[5]), autorId: autor?.id ?? "sistema",
      dias: { create: c.dias.map((b, i) => ({ fecha: d(FECHAS[i]), feriado: b === null, barrios: b ? b.join("\n") : "" })) },
      documentos: { create: [c.doc] },
    },
  });
  console.log("creado:", c.titulo);
}
await prisma.$disconnect();
