import Image from "next/image";

type Dia = { dia: string; barrios: string[] | "Feriado" };

const BARRIO_LIMPIO: Dia[] = [
  { dia: "Lunes 28", barrios: ["Máximo Abasolo", "Ciudadela", "Padre Corti", "Gasoducto"] },
  { dia: "Martes 29", barrios: ["José Fuch", "13 de Diciembre", "9 de Julio", "San Martín Oeste", "Mosconi Este"] },
  { dia: "Miércoles 30", barrios: ["Quirno Costa", "San Martín", "Próspero Palazzo"] },
  { dia: "Jueves 31", barrios: ["Stella Maris", "Humberto Beghin", "Standard Norte", "Gobernador Fontana", "Standard Sur"] },
  { dia: "Viernes 01", barrios: "Feriado" },
  { dia: "Sábado 02", barrios: ["Roca", "Juan XXIII", "Caleta Córdova", "El Faro", "La Cantera", "Restinga Alí"] },
];

const BATEAS: Dia[] = [
  { dia: "Lunes 28", barrios: ["Roca", "San Martín", "René Favaloro", "Standard Sur"] },
  { dia: "Martes 29", barrios: ["Roque González", "Radio Estación", "Presidente Ortiz", "Padre Corti"] },
  { dia: "Miércoles 30", barrios: ["Moure", "Pietrobelli", "Güemes", "Astra"] },
  { dia: "Jueves 31", barrios: ["Abel Amaya", "Máximo Abasolo", "Centenario", "Gesta de Malvinas"] },
  { dia: "Viernes 01", barrios: "Feriado" },
  { dia: "Sábado 02", barrios: ["El Atardecer", "San Isidro Labrador", "Sarmiento", "Cerro de la Cruz"] },
];

function Tabla({ titulo, subtitulo, filas, imagen, alt }: {
  titulo: string;
  subtitulo: string;
  filas: Dia[];
  imagen: string;
  alt: string;
}) {
  return (
    <article className="rounded-2xl border border-line bg-paper p-5 flex flex-col gap-4">
      <header>
        <h3 className="text-lg font-extrabold text-navy">{titulo}</h3>
        <p className="text-xs text-muted mt-0.5">{subtitulo}</p>
      </header>
      <ul className="flex flex-col divide-y divide-line">
        {filas.map((f) => (
          <li key={f.dia} className="py-2 grid grid-cols-[110px_1fr] gap-3 text-sm">
            <span className="font-bold text-navy">{f.dia}</span>
            {f.barrios === "Feriado" ? (
              <span className="text-muted italic">Feriado, sin recolección</span>
            ) : (
              <span className="text-navy">{f.barrios.join(" · ")}</span>
            )}
          </li>
        ))}
      </ul>
      <details className="text-xs">
        <summary className="cursor-pointer font-bold text-navy-2 underline underline-offset-4">
          Ver el cronograma original (imagen)
        </summary>
        <Image src={imagen} alt={alt} width={600} height={720} className="mt-3 w-full max-w-md h-auto rounded-lg border border-line" />
      </details>
    </article>
  );
}

export function CronogramaResiduos() {
  return (
    <section aria-label="Cronograma de recolección especial" className="flex flex-col gap-4">
      <div>
        <div className="text-[11px] uppercase tracking-wider font-bold text-svc-green">
          Del lunes 28 de diciembre al sábado 2 de enero
        </div>
        <h2 className="text-2xl font-extrabold text-navy mt-1">Cronograma de Barrio Limpio y Bateas</h2>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Tabla
          titulo="Barrio Limpio"
          subtitulo="Recordá: los residuos van debajo del cesto de residuos domiciliarios. Hasta 1 m³ por casa."
          filas={BARRIO_LIMPIO}
          imagen="/residuos/barrio-limpio-28dic-02ene.png"
          alt="Cronograma Barrio Limpio del 28 de diciembre al 2 de enero"
        />
        <Tabla
          titulo="Bateas diferenciales"
          subtitulo="Período diciembre 2026 – enero 2027"
          filas={BATEAS}
          imagen="/residuos/bateas-diferenciales-dic2026-ene2027.png"
          alt="Cronograma de bateas diferenciales, diciembre 2026 y enero 2027"
        />
      </div>
    </section>
  );
}
