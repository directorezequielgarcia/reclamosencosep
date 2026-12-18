// ─────────────────────────────────────────────────────────────────────────
// Cuadros tarifarios SCPL (Comodoro Rivadavia) + motor de cálculo de factura.
//
// Fuente: Exp. 014/2026 "Readecuación Tarifaria SCPL EE - AP - Agua y Cloacas",
// Dictamen N° 01/2026 EnCoSeP (01-06-2026), Boletín Oficial Municipal N° 058
// (04-06-2026). Anexos I a VI, aplicación a partir del 01 de febrero de 2026.
//
// Las funciones de este módulo son PURAS (sin DB, sin red): sirven tanto al
// componente cliente de la calculadora pública como a scripts del Ente.
// Si en el futuro los cuadros se cargan desde la base, basta con producir
// objetos `CuadroTarifario` con la misma forma y pasarlos a `calcularFactura`.
// ─────────────────────────────────────────────────────────────────────────

export type TipoUsuario =
  | "RESIDENCIAL"
  | "COMERCIAL"
  | "OBRADOR"
  | "ENTIDAD_SIN_FINES"
  | "ENTES_OFICIALES"
  | "PEQUENA_INDUSTRIA"
  | "ELECTROINTENSIVO"
  | "GRAN_USUARIO"
  | "INDUSTRIAL"; // categoría usada solo para agua estimada (alias)

export const TIPO_LABEL: Record<TipoUsuario, string> = {
  RESIDENCIAL: "Residencial",
  COMERCIAL: "Comercial",
  OBRADOR: "Obrador",
  ENTIDAD_SIN_FINES: "Entidad sin fines de lucro",
  ENTES_OFICIALES: "Entes oficiales",
  PEQUENA_INDUSTRIA: "Pequeña industria",
  ELECTROINTENSIVO: "Electrointensivo",
  GRAN_USUARIO: "Gran usuario",
  INDUSTRIAL: "Industrial",
};

/** Un tramo de la escala de energía: válido hasta `hasta` kWh (inclusive). */
export type TramoEnergia = {
  hasta: number; // límite superior del tramo en kWh (Infinity = último)
  cargoFijo: number; // $/mes
  cgoVariable: number; // $/kWh
  energia: number; // $/kWh (compra de energía)
};

/** Un tramo de la escala de agua estimada: válido hasta `hasta` m³. */
export type TramoAgua = {
  hasta: number; // límite superior del tramo en m³ (Infinity = último)
  cargoFijo: number; // $/mes
  cgoVariable: number; // $/m³
};

/** Bloque marginal de agua medida: los m³ dentro del bloque pagan `precio`. */
export type TramoMedida = {
  hasta: number; // límite superior del bloque en m³ (Infinity = último)
  precio: number; // $/m³ aplicado a los m³ de este bloque
};

/** Agua medida de una categoría: cargo fijo + bloques progresivos por m³. */
export type AguaMedidaCat = {
  cargoFijo: number; // $/mes
  tramos: TramoMedida[]; // bloques marginales desde 0
};

/** Rubros para la composición de la factura (gráfico de torta). */
export type ComposicionCat =
  | "ENERGIA"
  | "ALUMBRADO"
  | "AGUA"
  | "CLOACAS"
  | "IMPUESTOS"
  | "SEPELIO"
  | "BOMBEROS"
  | "OTROS";

/** Concepto fijo / referencial que se suma al final (tasas, fondos, etc.). */
export type ConceptoExtra = {
  id: string;
  label: string;
  monto: number; // $ fijos mensuales
  opcional: boolean; // si true, el vecino decide si lo incluye (default según `pordefecto`)
  pordefecto: boolean; // valor inicial del check cuando es opcional
  gravadoIva: boolean; // si entra en la base de IVA
  compo: ComposicionCat; // a qué rubro de la torta pertenece
  nota?: string;
};

/** Cargo de energía sobre el que aplica una bonificación. */
export type BaseBonificacion = "CF" | "CV" | "ENERGIA";

/**
 * Régimen especial del usuario residencial (Anexo I): bonificaciones de
 * jubilados / electrodependientes / tarifa social, y el caso "sin acceso a
 * red de gas" (que no bonifica la tarifa pero amplía el tope del subsidio
 * nacional). Todos son excluyentes entre sí en la calculadora.
 */
export type BeneficioResidencial = {
  id: string; // "jub80" | "electro" | "social" | "singas" | ...
  label: string;
  pct: number; // fracción de descuento sobre las bases (0.8, 0.5, 1, 0)
  bases: BaseBonificacion[]; // a qué cargos aplica el descuento
  topeKwh: number; // el descuento aplica hasta estos kWh (HASTA_MAX = todo el consumo)
  // Si se define, reemplaza el tope del subsidio nacional para este régimen
  // (ej. "sin gas" subsidia hasta 700 kWh todo el año).
  subsidioTopeKwh?: number;
  nota?: string;
};

/** Gran usuario (Anexo III): cargo fijo por kW de capacidad + consumo. */
export type GranUsuarioTarifa = {
  cargoFijoPorKw: number; // $/kW de capacidad de suministro contratada
  cgoVariable: number; // $/kW.h
  energia: number; // $/kW.h
};

/** Subsidio nacional para usuarios NO residenciales (Anexo III). */
export type SubsidioNoResidencial = {
  precioPorKwh: number; // $/kW.h sobre todo el consumo (general)
  bienPublicoPorKwh: number; // $/kW.h para entidades de bien público
};

export type CuadroEstado = "VIGENTE" | "ANTERIOR" | "PEDIDO" | "BORRADOR";

export const ESTADO_TXT: Record<string, string> = {
  VIGENTE: "Vigente",
  PEDIDO: "Aumento pedido",
  ANTERIOR: "Anterior",
  BORRADOR: "Borrador",
};

/** Número centinela: un tramo con `hasta >= HASTA_MAX` no tiene límite
 *  superior. Se usa para poder serializar a JSON (Infinity no es válido). */
export const HASTA_MAX = 9_999_999;

export function esSinLimite(hasta: number): boolean {
  return hasta >= HASTA_MAX;
}

export type CuadroTarifario = {
  id: string;
  nombre: string;
  expediente: string;
  vigenteDesde: string; // ISO "2026-02-01"
  estado?: CuadroEstado;
  pdfUrl?: string;
  fuente: string;

  // Energía eléctrica (Anexo I — residencial). Otros tipos se podrán sumar.
  energia: Partial<Record<TipoUsuario, TramoEnergia[]>>;

  // Subsidio nacional a la energía (Anexo I) — usuarios residenciales.
  subsidioEnergia: {
    precioPorKwh: number; // $/kWh que se descuenta
    topeAlto: number; // kWh tope en meses "altos"
    topeBajo: number; // kWh tope en meses "bajos"
    mesesAlto: number[]; // 1-12
    mesesBajo: number[]; // 1-12
  };

  // Subsidio nacional para usuarios NO residenciales (Anexo III).
  subsidioNoResidencial?: SubsidioNoResidencial;

  // Bonificaciones del régimen residencial (Anexo I): jubilados,
  // electrodependientes, tarifa social y "sin acceso a gas".
  beneficiosResidencial?: BeneficioResidencial[];

  // Gran usuario (Anexo III): cargo fijo por kW de capacidad + consumo.
  granUsuario?: GranUsuarioTarifa;

  // Alumbrado público (Anexo III) — valor fijo mensual por tipo de usuario.
  alumbradoPublico: Partial<Record<TipoUsuario, number>>;

  // Agua estimada (Anexo VI) — la que se factura por m² de superficie cubierta.
  aguaEstimada: Partial<Record<TipoUsuario, TramoAgua[]>>;

  // Agua medida (Anexo IV) — la que se factura por los m³ leídos del medidor.
  aguaMedida?: Partial<Record<TipoUsuario, AguaMedidaCat>>;

  // Para categorías sin tabla propia de agua, qué categoría usar como alias
  // (ej. Obrador → Comercial en estimada; Pequeña industria → Industrial).
  aguaAlias?: Partial<Record<TipoUsuario, TipoUsuario>>;

  // Fórmula de consumo estimado: base + (m3Por10m2) por cada 10 m² cubiertos.
  aguaFormula: { baseM3: number; m3Por10m2: number };

  // Servicio de cloacas — % sobre el costo del agua. Anexo VI (agua
  // ESTIMADA) usa 50% parejo para todas las categorías, pero el Anexo V
  // (agua MEDIDA) varía por categoría (ej. Industriales 60%). Si no hay
  // entrada en `cloacasPorcMedida` para la categoría, se usa `cloacasPorc`.
  cloacasPorc: Partial<Record<TipoUsuario, number>>;
  cloacasPorcMedida?: Partial<Record<TipoUsuario, number>>;

  // Impuestos
  iva: number; // ej 0.21

  // Tasas e impuestos + fondos/contribuciones (referenciales/opcionales).
  conceptosExtra: ConceptoExtra[];
};

// ─────────────────────────────────────────────────────────────────────────
// CUADRO VIGENTE — Readecuación feb-2026 (Exp. 014/2026)
// ─────────────────────────────────────────────────────────────────────────

const ENERGIA_RESIDENCIAL_FEB26: TramoEnergia[] = [
  { hasta: 150, cargoFijo: 12727.63, cgoVariable: 114.7647, energia: 146.2829 },
  { hasta: 250, cargoFijo: 24348.5, cgoVariable: 114.7647, energia: 146.2829 },
  { hasta: 400, cargoFijo: 33202.51, cgoVariable: 114.7647, energia: 146.2829 },
  { hasta: 700, cargoFijo: 44270.01, cgoVariable: 114.7647, energia: 146.2829 },
  { hasta: 1400, cargoFijo: 55337.51, cgoVariable: 114.7647, energia: 146.2829 },
  { hasta: 2500, cargoFijo: 66405.01, cgoVariable: 114.7647, energia: 146.2829 },
  { hasta: 4000, cargoFijo: 77472.51, cgoVariable: 172.147, energia: 146.2829 },
  { hasta: Infinity, cargoFijo: 88540.01, cgoVariable: 229.5293, energia: 146.2829 },
];

// Comerciales (Anexo II) — escalas 0-150, 151-400, 401-700, 701-1400,
// 1401-2500, 2501-4000, 4001+.
const ENERGIA_COMERCIAL_FEB26: TramoEnergia[] = [
  { hasta: 150, cargoFijo: 22135.0, cgoVariable: 154.9323, energia: 146.2829 },
  { hasta: 400, cargoFijo: 33202.51, cgoVariable: 154.9323, energia: 146.2829 },
  { hasta: 700, cargoFijo: 53124.01, cgoVariable: 154.9323, energia: 146.2829 },
  { hasta: 1400, cargoFijo: 66405.01, cgoVariable: 154.9323, energia: 146.2829 },
  { hasta: 2500, cargoFijo: 79686.01, cgoVariable: 154.9323, energia: 146.2829 },
  { hasta: 4000, cargoFijo: 100714.27, cgoVariable: 258.2205, energia: 146.2829 },
  { hasta: Infinity, cargoFijo: 123956.02, cgoVariable: 258.2205, energia: 146.2829 },
];

// Obradores (Anexo II)
const ENERGIA_OBRADOR_FEB26: TramoEnergia[] = [
  { hasta: 150, cargoFijo: 23241.75, cgoVariable: 177.8852, energia: 146.2829 },
  { hasta: 400, cargoFijo: 38736.26, cgoVariable: 177.8852, energia: 146.2829 },
  { hasta: 700, cargoFijo: 57551.01, cgoVariable: 177.8852, energia: 146.2829 },
  { hasta: 1400, cargoFijo: 71938.76, cgoVariable: 177.8852, energia: 146.2829 },
  { hasta: 2500, cargoFijo: 86326.51, cgoVariable: 177.8852, energia: 146.2829 },
  { hasta: 4000, cargoFijo: 108461.52, cgoVariable: 309.8646, energia: 146.2829 },
  { hasta: Infinity, cargoFijo: 132810.02, cgoVariable: 309.8646, energia: 146.2829 },
];

// Entidades sin fines de lucro (Anexo II) — escalas estilo residencial (8).
const ENERGIA_ENTIDAD_FEB26: TramoEnergia[] = [
  { hasta: 150, cargoFijo: 12567.58, cgoVariable: 114.7647, energia: 146.2829 },
  { hasta: 250, cargoFijo: 24042.33, cgoVariable: 114.7647, energia: 146.2829 },
  { hasta: 400, cargoFijo: 32785.0, cgoVariable: 114.7647, energia: 146.2829 },
  { hasta: 700, cargoFijo: 43713.33, cgoVariable: 114.7647, energia: 146.2829 },
  { hasta: 1400, cargoFijo: 54641.67, cgoVariable: 114.7647, energia: 146.2829 },
  { hasta: 2500, cargoFijo: 65570.0, cgoVariable: 114.7647, energia: 146.2829 },
  { hasta: 4000, cargoFijo: 76498.33, cgoVariable: 172.147, energia: 146.2829 },
  { hasta: Infinity, cargoFijo: 87426.66, cgoVariable: 229.5293, energia: 146.2829 },
];

// Entes oficiales (Anexo II)
const ENERGIA_OFICIALES_FEB26: TramoEnergia[] = [
  { hasta: 150, cargoFijo: 22135.0, cgoVariable: 172.147, energia: 146.2829 },
  { hasta: 400, cargoFijo: 35969.38, cgoVariable: 172.147, energia: 146.2829 },
  { hasta: 700, cargoFijo: 55337.51, cgoVariable: 172.147, energia: 146.2829 },
  { hasta: 1400, cargoFijo: 69171.89, cgoVariable: 172.147, energia: 146.2829 },
  { hasta: 2500, cargoFijo: 83006.26, cgoVariable: 229.5293, energia: 146.2829 },
  { hasta: 4000, cargoFijo: 96840.64, cgoVariable: 286.9117, energia: 146.2829 },
  { hasta: Infinity, cargoFijo: 132810.02, cgoVariable: 286.9117, energia: 146.2829 },
];

// Pequeñas industrias (Anexo III) — escalas 0-400, 401-700, 701-1400,
// 1401-2500, 2501-4000, 4001+.
const ENERGIA_PEQ_INDUSTRIA_FEB26: TramoEnergia[] = [
  { hasta: 400, cargoFijo: 38182.88, cgoVariable: 149.1941, energia: 146.2829 },
  { hasta: 700, cargoFijo: 50910.51, cgoVariable: 149.1941, energia: 146.2829 },
  { hasta: 1400, cargoFijo: 63638.14, cgoVariable: 149.1941, energia: 146.2829 },
  { hasta: 2500, cargoFijo: 76365.76, cgoVariable: 149.1941, energia: 146.2829 },
  { hasta: 4000, cargoFijo: 92967.02, cgoVariable: 275.4352, energia: 146.2829 },
  { hasta: Infinity, cargoFijo: 119529.02, cgoVariable: 275.4352, energia: 146.2829 },
];

// Electrointensivos (Anexo I) — escala propia, vigente desde la emisión de
// junio a noviembre. Mismas 8 escalas que residencial.
const ENERGIA_ELECTROINTENSIVO_FEB26: TramoEnergia[] = [
  { hasta: 150, cargoFijo: 12727.63, cgoVariable: 80.3353, energia: 146.2829 },
  { hasta: 250, cargoFijo: 24348.5, cgoVariable: 68.8588, energia: 146.2829 },
  { hasta: 400, cargoFijo: 33202.51, cgoVariable: 57.3823, energia: 146.2829 },
  { hasta: 700, cargoFijo: 38736.26, cgoVariable: 45.9059, energia: 146.2829 },
  { hasta: 1400, cargoFijo: 44270.01, cgoVariable: 45.9059, energia: 146.2829 },
  { hasta: 2500, cargoFijo: 49803.76, cgoVariable: 45.9059, energia: 146.2829 },
  { hasta: 4000, cargoFijo: 60871.26, cgoVariable: 45.9059, energia: 146.2829 },
  { hasta: Infinity, cargoFijo: 66405.01, cgoVariable: 80.3353, energia: 146.2829 },
];

// Bonificaciones del régimen residencial (Anexo I). Jubilados y tarifa social
// aplican sobre Cargo Fijo y Cargo Variable hasta 300 kWh; electrodependientes
// 100% sobre todo (CF, CV y Energía); "sin acceso a gas" no bonifica la tarifa
// pero el subsidio nacional aplica hasta 700 kWh todo el año.
const BENEFICIOS_RESIDENCIAL_FEB26: BeneficioResidencial[] = [
  {
    id: "jub80",
    label: "Jubilado · Categoría 02 (80%)",
    pct: 0.8,
    bases: ["CF", "CV"],
    topeKwh: 300,
    nota: "Bonificación 80% sobre cargo fijo y variable hasta 300 kWh.",
  },
  {
    id: "jub70",
    label: "Jubilado · Categoría 16 (70%)",
    pct: 0.7,
    bases: ["CF", "CV"],
    topeKwh: 300,
    nota: "Bonificación 70% sobre cargo fijo y variable hasta 300 kWh.",
  },
  {
    id: "jub60",
    label: "Jubilado · Categoría 18 (60%)",
    pct: 0.6,
    bases: ["CF", "CV"],
    topeKwh: 300,
    nota: "Bonificación 60% sobre cargo fijo y variable hasta 300 kWh.",
  },
  {
    id: "jub40",
    label: "Jubilado · Categoría 19 (40%)",
    pct: 0.4,
    bases: ["CF", "CV"],
    topeKwh: 300,
    nota: "Bonificación 40% sobre cargo fijo y variable hasta 300 kWh.",
  },
  {
    id: "electro",
    label: "Electrodependiente (100%)",
    pct: 1,
    bases: ["CF", "CV", "ENERGIA"],
    topeKwh: HASTA_MAX,
    nota: "Bonificación 100% sobre cargo fijo, variable y energía.",
  },
  {
    id: "social",
    label: "Tarifa social conectados (50%)",
    pct: 0.5,
    bases: ["CF", "CV"],
    topeKwh: 300,
    nota: "Bonificación 50% sobre cargo fijo y variable hasta 300 kWh.",
  },
  {
    id: "singas",
    label: "Sin acceso a gas (subsidio nacional ampliado)",
    pct: 0,
    bases: [],
    topeKwh: 0,
    subsidioTopeKwh: 700,
    nota: "Hogar sin gas de red: el subsidio nacional aplica hasta 700 kWh todos los meses.",
  },
];

const AGUA_ESTIMADA_FEB26: Partial<Record<TipoUsuario, TramoAgua[]>> = {
  RESIDENCIAL: [
    { hasta: 35, cargoFijo: 29961.41, cgoVariable: 1348.26 },
    { hasta: Infinity, cargoFijo: 32957.55, cgoVariable: 1747.75 },
  ],
  COMERCIAL: [
    { hasta: 35, cargoFijo: 39948.55, cgoVariable: 1398.2 },
    { hasta: Infinity, cargoFijo: 43943.4, cgoVariable: 1747.75 },
  ],
  INDUSTRIAL: [
    { hasta: 35, cargoFijo: 49935.69, cgoVariable: 1498.07 },
    { hasta: Infinity, cargoFijo: 59922.82, cgoVariable: 1847.62 },
  ],
  ENTES_OFICIALES: [
    { hasta: 35, cargoFijo: 49935.69, cgoVariable: 1498.07 },
    { hasta: Infinity, cargoFijo: 59922.82, cgoVariable: 1847.62 },
  ],
};

// Agua medida (Anexo IV) — cargo fijo + bloques progresivos por m³.
const AGUA_MEDIDA_FEB26: Partial<Record<TipoUsuario, AguaMedidaCat>> = {
  RESIDENCIAL: {
    cargoFijo: 29961.4119,
    tramos: [
      { hasta: 30, precio: 998.7137 },
      { hasta: 75, precio: 1248.3922 },
      { hasta: Infinity, precio: 1997.4275 },
    ],
  },
  COMERCIAL: {
    cargoFijo: 71907.3886,
    tramos: [{ hasta: Infinity, precio: 2396.913 }],
  },
  OBRADOR: {
    cargoFijo: 77899.671,
    tramos: [{ hasta: Infinity, precio: 2596.6557 }],
  },
  ENTIDAD_SIN_FINES: {
    cargoFijo: 59922.8238,
    tramos: [{ hasta: Infinity, precio: 1997.4275 }],
  },
  ENTES_OFICIALES: {
    cargoFijo: 83891.9534,
    tramos: [{ hasta: Infinity, precio: 2796.3984 }],
  },
  INDUSTRIAL: {
    cargoFijo: 103866.228,
    tramos: [{ hasta: Infinity, precio: 3495.4981 }],
  },
};

export const CUADRO_FEB_2026: CuadroTarifario = {
  id: "feb-2026",
  nombre: "Readecuación tarifaria — febrero 2026",
  expediente: "Exp. 014/2026",
  vigenteDesde: "2026-02-01",
  // Superado por CUADRO_JUN_2026 (Dictamen N° 02/2026, aprobado 13/07/2026).
  estado: "ANTERIOR",
  pdfUrl: "/tarifas/cuadro-tarifario-feb-2026.pdf",
  fuente:
    "Dictamen N° 01/2026 EnCoSeP — Boletín Oficial Municipal N° 058 (04/06/2026). Anexos I a VI.",
  energia: {
    RESIDENCIAL: ENERGIA_RESIDENCIAL_FEB26,
    COMERCIAL: ENERGIA_COMERCIAL_FEB26,
    OBRADOR: ENERGIA_OBRADOR_FEB26,
    ENTIDAD_SIN_FINES: ENERGIA_ENTIDAD_FEB26,
    ENTES_OFICIALES: ENERGIA_OFICIALES_FEB26,
    PEQUENA_INDUSTRIA: ENERGIA_PEQ_INDUSTRIA_FEB26,
    ELECTROINTENSIVO: ENERGIA_ELECTROINTENSIVO_FEB26,
  },
  subsidioEnergia: {
    precioPorKwh: 92.121,
    topeAlto: 300,
    topeBajo: 150,
    mesesAlto: [1, 2, 5, 6, 8, 12],
    mesesBajo: [3, 4, 9, 10, 11],
  },
  subsidioNoResidencial: {
    precioPorKwh: 19.0964,
    bienPublicoPorKwh: 92.121,
  },
  beneficiosResidencial: BENEFICIOS_RESIDENCIAL_FEB26,
  granUsuario: {
    cargoFijoPorKw: 37629.51,
    cgoVariable: 154.9323,
    energia: 146.2315,
  },
  alumbradoPublico: {
    RESIDENCIAL: 8616.37,
    COMERCIAL: 25849.12,
    OBRADOR: 25849.12,
    ENTIDAD_SIN_FINES: 8616.37,
    ENTES_OFICIALES: 103396.47,
    PEQUENA_INDUSTRIA: 77547.36,
    GRAN_USUARIO: 129245.59,
  },
  aguaEstimada: AGUA_ESTIMADA_FEB26,
  aguaMedida: AGUA_MEDIDA_FEB26,
  aguaAlias: {
    OBRADOR: "COMERCIAL",
    ENTIDAD_SIN_FINES: "COMERCIAL",
    PEQUENA_INDUSTRIA: "INDUSTRIAL",
    ELECTROINTENSIVO: "INDUSTRIAL",
    GRAN_USUARIO: "INDUSTRIAL",
  },
  aguaFormula: { baseM3: 5, m3Por10m2: 2 },
  cloacasPorc: {
    RESIDENCIAL: 0.5,
    COMERCIAL: 0.5,
    OBRADOR: 0.5,
    ENTIDAD_SIN_FINES: 0.5,
    ENTES_OFICIALES: 0.5,
    PEQUENA_INDUSTRIA: 0.5,
    ELECTROINTENSIVO: 0.5,
    GRAN_USUARIO: 0.5,
    INDUSTRIAL: 0.5,
  },
  // Anexo V (agua MEDIDA): Industriales pagan 60% en vez del 50% general.
  // Se aplica también a las categorías que se facturan como "Industrial"
  // en agua vía `aguaAlias` (Pequeña Industria, Electrointensivo, Gran
  // Usuario), para ser consistentes con que su agua ya se cobra como tal.
  cloacasPorcMedida: {
    INDUSTRIAL: 0.6,
    PEQUENA_INDUSTRIA: 0.6,
    ELECTROINTENSIVO: 0.6,
    GRAN_USUARIO: 0.6,
  },
  iva: 0.21,
  conceptosExtra: [
    {
      id: "ley-i26",
      label: "Ley Provincial I-26",
      monto: 5460.84,
      opcional: false,
      pordefecto: true,
      gravadoIva: false,
      compo: "IMPUESTOS",
      nota: "Tasa provincial. Valor de referencia.",
    },
    {
      id: "enre",
      label: "Tasa ENRE S.P. Chubut",
      monto: 1396.45,
      opcional: false,
      pordefecto: true,
      gravadoIva: false,
      compo: "IMPUESTOS",
      nota: "Tasa de fiscalización provincial. Valor de referencia.",
    },
    {
      id: "bomberos",
      label: "Fondo Ayuda Bomberos Voluntarios",
      monto: 4658.0,
      opcional: true,
      pordefecto: true,
      gravadoIva: false,
      compo: "BOMBEROS",
    },
    {
      id: "sepelios",
      label: "Servicio Solidario de Sepelios",
      monto: 14957.0,
      opcional: true,
      pordefecto: false,
      gravadoIva: false,
      compo: "SEPELIO",
      nota: "Adhesión opcional.",
    },
    {
      id: "sepelios-adic",
      label: "Adicional Servicio de Sepelios",
      monto: 14958.0,
      opcional: true,
      pordefecto: false,
      gravadoIva: false,
      compo: "SEPELIO",
      nota: "Adhesión opcional.",
    },
  ],
};

// ─────────────────────────────────────────────────────────────────────────
// CUADRO ANTERIOR — agosto 2025 (vigente hasta la readecuación feb-2026)
// Fuente: Boletín Oficial Municipal N° 143. Validado contra factura real.
// ─────────────────────────────────────────────────────────────────────────

const E_ANT = 135.6525; // precio de energía ($/kWh) del período

export const CUADRO_ANTERIOR_AGO_2025: CuadroTarifario = {
  id: "ago-2025",
  nombre: "Cuadro anterior — agosto 2025",
  expediente: "Boletín Oficial N° 143",
  vigenteDesde: "2025-08-01",
  estado: "ANTERIOR",
  pdfUrl: "/tarifas/cuadro-tarifario-anterior-ago-2025.pdf",
  fuente:
    "Boletín Oficial Municipal N° 143 — cuadro vigente hasta la readecuación de feb-2026.",
  energia: {
    RESIDENCIAL: [
      { hasta: 150, cargoFijo: 11021.12, cgoVariable: 99.3771, energia: E_ANT },
      { hasta: 250, cargoFijo: 21083.88, cgoVariable: 99.3771, energia: E_ANT },
      { hasta: 400, cargoFijo: 28750.74, cgoVariable: 99.3771, energia: E_ANT },
      { hasta: 700, cargoFijo: 38334.32, cgoVariable: 99.3771, energia: E_ANT },
      { hasta: 1400, cargoFijo: 47917.9, cgoVariable: 99.3771, energia: E_ANT },
      { hasta: 2500, cargoFijo: 57501.49, cgoVariable: 99.3771, energia: E_ANT },
      { hasta: 4000, cargoFijo: 67085.07, cgoVariable: 149.0657, energia: E_ANT },
      { hasta: Infinity, cargoFijo: 75668.65, cgoVariable: 198.7542, energia: E_ANT },
    ],
    COMERCIAL: [
      { hasta: 150, cargoFijo: 19167.16, cgoVariable: 134.1591, energia: E_ANT },
      { hasta: 400, cargoFijo: 28750.74, cgoVariable: 134.1591, energia: E_ANT },
      { hasta: 700, cargoFijo: 46001.19, cgoVariable: 134.1591, energia: E_ANT },
      { hasta: 1400, cargoFijo: 57501.49, cgoVariable: 134.1591, energia: E_ANT },
      { hasta: 2500, cargoFijo: 69001.78, cgoVariable: 134.1591, energia: E_ANT },
      { hasta: 4000, cargoFijo: 87210.59, cgoVariable: 223.5985, energia: E_ANT },
      { hasta: Infinity, cargoFijo: 107336.11, cgoVariable: 223.5985, energia: E_ANT },
    ],
    OBRADOR: [
      { hasta: 150, cargoFijo: 20125.52, cgoVariable: 154.0345, energia: E_ANT },
      { hasta: 400, cargoFijo: 33542.53, cgoVariable: 154.0345, energia: E_ANT },
      { hasta: 700, cargoFijo: 49834.62, cgoVariable: 154.0345, energia: E_ANT },
      { hasta: 1400, cargoFijo: 62293.28, cgoVariable: 154.0345, energia: E_ANT },
      { hasta: 2500, cargoFijo: 74751.93, cgoVariable: 154.0345, energia: E_ANT },
      { hasta: 4000, cargoFijo: 93919.09, cgoVariable: 268.3182, energia: E_ANT },
      { hasta: Infinity, cargoFijo: 115002.97, cgoVariable: 268.3182, energia: E_ANT },
    ],
    ENTIDAD_SIN_FINES: [
      { hasta: 150, cargoFijo: 10882.53, cgoVariable: 99.3771, energia: E_ANT },
      { hasta: 250, cargoFijo: 20818.76, cgoVariable: 99.3771, energia: E_ANT },
      { hasta: 400, cargoFijo: 28389.21, cgoVariable: 99.3771, energia: E_ANT },
      { hasta: 700, cargoFijo: 37852.29, cgoVariable: 99.3771, energia: E_ANT },
      { hasta: 1400, cargoFijo: 47315.36, cgoVariable: 99.3771, energia: E_ANT },
      { hasta: 2500, cargoFijo: 56778.43, cgoVariable: 99.3771, energia: E_ANT },
      { hasta: 4000, cargoFijo: 66241.5, cgoVariable: 149.0657, energia: E_ANT },
      { hasta: Infinity, cargoFijo: 75704.57, cgoVariable: 198.7542, energia: E_ANT },
    ],
    ENTES_OFICIALES: [
      { hasta: 150, cargoFijo: 19167.16, cgoVariable: 149.0657, energia: E_ANT },
      { hasta: 400, cargoFijo: 33146.64, cgoVariable: 149.0657, energia: E_ANT },
      { hasta: 700, cargoFijo: 47917.9, cgoVariable: 149.0657, energia: E_ANT },
      { hasta: 1400, cargoFijo: 59897.38, cgoVariable: 149.0657, energia: E_ANT },
      { hasta: 2500, cargoFijo: 71876.86, cgoVariable: 198.7542, energia: E_ANT },
      { hasta: 4000, cargoFijo: 83856.33, cgoVariable: 248.4428, energia: E_ANT },
      { hasta: Infinity, cargoFijo: 115002.97, cgoVariable: 248.4428, energia: E_ANT },
    ],
    PEQUENA_INDUSTRIA: [
      { hasta: 400, cargoFijo: 33063.35, cgoVariable: 129.1903, energia: E_ANT },
      { hasta: 700, cargoFijo: 44084.47, cgoVariable: 129.1903, energia: E_ANT },
      { hasta: 1400, cargoFijo: 55105.59, cgoVariable: 129.1903, energia: E_ANT },
      { hasta: 2500, cargoFijo: 66126.71, cgoVariable: 129.1903, energia: E_ANT },
      { hasta: 4000, cargoFijo: 80502.08, cgoVariable: 238.5051, energia: E_ANT },
      { hasta: Infinity, cargoFijo: 103502.67, cgoVariable: 238.5051, energia: E_ANT },
    ],
  },
  subsidioEnergia: {
    precioPorKwh: 90.4654,
    topeAlto: 300,
    topeBajo: 150,
    mesesAlto: [1, 2, 5, 6, 8, 12],
    mesesBajo: [3, 4, 9, 10, 11],
  },
  // Las bonificaciones son porcentajes de política (no cambian con el cuadro);
  // se aplican sobre los cargos residenciales propios de este período.
  beneficiosResidencial: BENEFICIOS_RESIDENCIAL_FEB26,
  alumbradoPublico: {
    RESIDENCIAL: 7119.2,
    COMERCIAL: 21417.6,
    OBRADOR: 21417.6,
    ENTIDAD_SIN_FINES: 7119.2,
    ENTES_OFICIALES: 85670.39,
    PEQUENA_INDUSTRIA: 64252.8,
  },
  aguaEstimada: {
    RESIDENCIAL: [
      { hasta: 35, cargoFijo: 26958.79, cgoVariable: 1213.15 },
      { hasta: Infinity, cargoFijo: 29654.67, cgoVariable: 1572.6 },
    ],
    COMERCIAL: [
      { hasta: 35, cargoFijo: 35945.05, cgoVariable: 1258.08 },
      { hasta: Infinity, cargoFijo: 39539.55, cgoVariable: 1572.6 },
    ],
    INDUSTRIAL: [
      { hasta: 35, cargoFijo: 44931.31, cgoVariable: 1347.94 },
      { hasta: Infinity, cargoFijo: 53917.57, cgoVariable: 1662.46 },
    ],
    ENTES_OFICIALES: [
      { hasta: 35, cargoFijo: 44931.31, cgoVariable: 1347.94 },
      { hasta: Infinity, cargoFijo: 53917.57, cgoVariable: 1662.46 },
    ],
  },
  aguaMedida: {
    RESIDENCIAL: {
      cargoFijo: 26958.7872,
      tramos: [
        { hasta: 30, precio: 898.6262 },
        { hasta: 75, precio: 1123.2828 },
        { hasta: Infinity, precio: 1797.2525 },
      ],
    },
    COMERCIAL: {
      cargoFijo: 64701.0894,
      tramos: [{ hasta: Infinity, precio: 2156.703 }],
    },
    OBRADOR: {
      cargoFijo: 70092.8468,
      tramos: [{ hasta: Infinity, precio: 2336.4282 }],
    },
    ENTIDAD_SIN_FINES: {
      cargoFijo: 53917.5745,
      tramos: [{ hasta: Infinity, precio: 1797.2525 }],
    },
    ENTES_OFICIALES: {
      cargoFijo: 75484.6043,
      tramos: [{ hasta: Infinity, precio: 2516.1535 }],
    },
    INDUSTRIAL: {
      cargoFijo: 93457.1291,
      tramos: [{ hasta: Infinity, precio: 3145.1918 }],
    },
  },
  aguaAlias: {
    OBRADOR: "COMERCIAL",
    ENTIDAD_SIN_FINES: "COMERCIAL",
    PEQUENA_INDUSTRIA: "INDUSTRIAL",
  },
  aguaFormula: { baseM3: 5, m3Por10m2: 2 },
  cloacasPorc: {
    RESIDENCIAL: 0.5,
    COMERCIAL: 0.5,
    OBRADOR: 0.5,
    ENTIDAD_SIN_FINES: 0.5,
    ENTES_OFICIALES: 0.5,
    PEQUENA_INDUSTRIA: 0.5,
    INDUSTRIAL: 0.5,
  },
  iva: 0.21,
  // Tasas y fondos: se reutilizan los del cuadro vigente como referencia
  // (el expediente no fija estos valores; son aproximados para el total).
  conceptosExtra: CUADRO_FEB_2026.conceptosExtra,
};

// ─────────────────────────────────────────────────────────────────────────
// CUADRO VIGENTE — junio 2026 (Dictamen N° 02/2026 EnCoSeP, aprobado)
// Fuente: Dictamen N° 02/2026 EnCoSeP (13/07/2026), dictamen favorable art. 45
// Ord. 6050-5/23, Exp. 016/2026 (solicitud SCPL) — Boletín Oficial Municipal
// N° 076 (16/07/2026), aplicación período de consumo jun-26.
// Respecto del vigente feb-2026: sube la energía (146,2829 → 162,5569, pass
// -through del precio mayorista) y sube el alumbrado público; el cargo fijo,
// el cargo variable y el subsidio nacional a la energía (92,1210 $/kWh) NO
// cambian — lo pedido en la Nota N° 1746/26 planteaba bajar el subsidio a
// 84,5786, pero el cuadro finalmente aprobado y publicado lo mantiene.
// ─────────────────────────────────────────────────────────────────────────

const ENERGIA_JUN26: CuadroTarifario["energia"] = {};
for (const [k, tramos] of Object.entries(CUADRO_FEB_2026.energia)) {
  if (tramos)
    ENERGIA_JUN26[k as TipoUsuario] = tramos.map((t) => ({
      ...t,
      energia: 162.5569,
    }));
}

export const CUADRO_JUN_2026: CuadroTarifario = {
  ...CUADRO_FEB_2026,
  id: "jun-2026",
  nombre: "Readecuación tarifaria — junio 2026",
  expediente: "Exp. 016/2026",
  vigenteDesde: "2026-06-01",
  estado: "VIGENTE",
  pdfUrl: "/tarifas/cuadro-tarifario-jun-2026.pdf",
  fuente:
    "Dictamen N° 02/2026 EnCoSeP (13/07/2026) — Boletín Oficial Municipal N° 076 (16/07/2026), págs. 25-26. Solo energía y alumbrado público; agua y cloacas sin cambios respecto de feb-2026.",
  energia: ENERGIA_JUN26,
  // Gran usuario: la energía también sube a 162,5569 (el cargo fijo por kW y
  // el cargo variable no cambian respecto de feb-2026).
  granUsuario: {
    cargoFijoPorKw: 37629.51,
    cgoVariable: 154.9323,
    energia: 162.5569,
  },
  alumbradoPublico: {
    RESIDENCIAL: 8981.13,
    COMERCIAL: 26943.39,
    OBRADOR: 26943.39,
    ENTIDAD_SIN_FINES: 8981.13,
    ENTES_OFICIALES: 107773.56,
    PEQUENA_INDUSTRIA: 80830.17,
    GRAN_USUARIO: 134716.95,
  },
};

// ─────────────────────────────────────────────────────────────────────────
// READECUACIÓN oct/nov 2026 — Exp. 042/2026 (energía y alumbrado) y 043/2026
// (agua y cloacas). Pedido SCPL 12/11/2026, con dictamen FAVORABLE del
// EnCoSeP (Dictámenes 19/2026 y 20/2026, 16/12/2026). Todavía no rige: falta
// la aprobación de la Autoridad de Aplicación, por eso estado "PEDIDO" (la
// calculadora lo muestra como comparación contra el vigente jun-2026).
// Octubre: solo energía y alumbrado (+17,69%). Noviembre: energía y alumbrado
// (+20,00%) y agua/cloacas (+21,50%). Cargos transcriptos de los cuadros
// firmados por la SCPL (fs. 6-11 del Exp. 042 y fs. 3-5 del Exp. 043).
// ─────────────────────────────────────────────────────────────────────────

const ENERGIA_OCT26: CuadroTarifario["energia"] = {
  RESIDENCIAL: [
    { hasta: 150, cargoFijo: 14979.69, cgoVariable: 135.0714, energia: 168.9611 },
    { hasta: 250, cargoFijo: 28656.79, cgoVariable: 135.0714, energia: 168.9611 },
    { hasta: 400, cargoFijo: 39077.44, cgoVariable: 135.0714, energia: 168.9611 },
    { hasta: 700, cargoFijo: 52103.26, cgoVariable: 135.0714, energia: 168.9611 },
    { hasta: 1400, cargoFijo: 65129.07, cgoVariable: 135.0714, energia: 168.9611 },
    { hasta: 2500, cargoFijo: 78154.89, cgoVariable: 135.0714, energia: 168.9611 },
    { hasta: 4000, cargoFijo: 91180.7, cgoVariable: 202.6071, energia: 168.9611 },
    { hasta: Infinity, cargoFijo: 104206.52, cgoVariable: 270.1429, energia: 168.9611 },
  ],
  ELECTROINTENSIVO: [
    { hasta: 150, cargoFijo: 14979.69, cgoVariable: 94.55, energia: 168.9611 },
    { hasta: 250, cargoFijo: 28656.79, cgoVariable: 81.0429, energia: 168.9611 },
    { hasta: 400, cargoFijo: 39077.44, cgoVariable: 67.5357, energia: 168.9611 },
    { hasta: 700, cargoFijo: 45590.35, cgoVariable: 54.0286, energia: 168.9611 },
    { hasta: 1400, cargoFijo: 52103.26, cgoVariable: 54.0286, energia: 168.9611 },
    { hasta: 2500, cargoFijo: 58616.17, cgoVariable: 54.0286, energia: 168.9611 },
    { hasta: 4000, cargoFijo: 71641.98, cgoVariable: 54.0286, energia: 168.9611 },
    { hasta: Infinity, cargoFijo: 78154.89, cgoVariable: 94.55, energia: 168.9611 },
  ],
  COMERCIAL: [
    { hasta: 150, cargoFijo: 26051.63, cgoVariable: 182.3464, energia: 197.0437 },
    { hasta: 400, cargoFijo: 39077.44, cgoVariable: 182.3464, energia: 197.0437 },
    { hasta: 700, cargoFijo: 62523.91, cgoVariable: 182.3464, energia: 197.0437 },
    { hasta: 1400, cargoFijo: 78154.89, cgoVariable: 182.3464, energia: 197.0437 },
    { hasta: 2500, cargoFijo: 93785.87, cgoVariable: 182.3464, energia: 197.0437 },
    { hasta: 4000, cargoFijo: 118534.91, cgoVariable: 303.9107, energia: 197.0437 },
    { hasta: Infinity, cargoFijo: 145889.12, cgoVariable: 303.9107, energia: 197.0437 },
  ],
  OBRADOR: [
    { hasta: 150, cargoFijo: 27354.21, cgoVariable: 209.3607, energia: 197.0437 },
    { hasta: 400, cargoFijo: 45590.35, cgoVariable: 209.3607, energia: 197.0437 },
    { hasta: 700, cargoFijo: 67734.24, cgoVariable: 209.3607, energia: 197.0437 },
    { hasta: 1400, cargoFijo: 84667.8, cgoVariable: 209.3607, energia: 197.0437 },
    { hasta: 2500, cargoFijo: 101601.35, cgoVariable: 209.3607, energia: 197.0437 },
    { hasta: 4000, cargoFijo: 127652.98, cgoVariable: 364.6929, energia: 197.0437 },
    { hasta: Infinity, cargoFijo: 156309.78, cgoVariable: 364.6929, energia: 197.0437 },
  ],
  ENTIDAD_SIN_FINES: [
    { hasta: 150, cargoFijo: 14791.32, cgoVariable: 135.0714, energia: 197.0437 },
    { hasta: 250, cargoFijo: 28296.45, cgoVariable: 135.0714, energia: 197.0437 },
    { hasta: 400, cargoFijo: 38586.06, cgoVariable: 135.0714, energia: 197.0437 },
    { hasta: 700, cargoFijo: 51448.08, cgoVariable: 135.0714, energia: 197.0437 },
    { hasta: 1400, cargoFijo: 64310.1, cgoVariable: 135.0714, energia: 197.0437 },
    { hasta: 2500, cargoFijo: 77172.13, cgoVariable: 135.0714, energia: 197.0437 },
    { hasta: 4000, cargoFijo: 90034.15, cgoVariable: 202.6071, energia: 197.0437 },
    { hasta: Infinity, cargoFijo: 102896.17, cgoVariable: 270.1429, energia: 197.0437 },
  ],
  ENTES_OFICIALES: [
    { hasta: 150, cargoFijo: 26051.63, cgoVariable: 202.6071, energia: 197.0437 },
    { hasta: 400, cargoFijo: 42333.9, cgoVariable: 202.6071, energia: 197.0437 },
    { hasta: 700, cargoFijo: 65129.07, cgoVariable: 202.6071, energia: 197.0437 },
    { hasta: 1400, cargoFijo: 81411.34, cgoVariable: 202.6071, energia: 197.0437 },
    { hasta: 2500, cargoFijo: 97693.61, cgoVariable: 270.1429, energia: 197.0437 },
    { hasta: 4000, cargoFijo: 113975.88, cgoVariable: 337.6786, energia: 197.0437 },
    { hasta: Infinity, cargoFijo: 156309.78, cgoVariable: 337.6786, energia: 197.0437 },
  ],
  PEQUENA_INDUSTRIA: [
    { hasta: 400, cargoFijo: 44939.06, cgoVariable: 175.5929, energia: 197.0437 },
    { hasta: 700, cargoFijo: 59918.75, cgoVariable: 175.5929, energia: 197.0437 },
    { hasta: 1400, cargoFijo: 74898.43, cgoVariable: 175.5929, energia: 197.0437 },
    { hasta: 2500, cargoFijo: 89878.12, cgoVariable: 175.5929, energia: 197.0437 },
    { hasta: 4000, cargoFijo: 109416.84, cgoVariable: 324.1714, energia: 197.0437 },
    { hasta: Infinity, cargoFijo: 140678.8, cgoVariable: 324.1714, energia: 197.0437 },
  ],
};

const ENERGIA_NOV26: CuadroTarifario["energia"] = {
  RESIDENCIAL: [
    { hasta: 150, cargoFijo: 15273.62, cgoVariable: 137.7218, energia: 171.3527 },
    { hasta: 250, cargoFijo: 29219.1, cgoVariable: 137.7218, energia: 171.3527 },
    { hasta: 400, cargoFijo: 39844.22, cgoVariable: 137.7218, energia: 171.3527 },
    { hasta: 700, cargoFijo: 53125.63, cgoVariable: 137.7218, energia: 171.3527 },
    { hasta: 1400, cargoFijo: 66407.04, cgoVariable: 137.7218, energia: 171.3527 },
    { hasta: 2500, cargoFijo: 79688.45, cgoVariable: 137.7218, energia: 171.3527 },
    { hasta: 4000, cargoFijo: 92969.86, cgoVariable: 206.5827, energia: 171.3527 },
    { hasta: Infinity, cargoFijo: 106251.27, cgoVariable: 275.4436, energia: 171.3527 },
  ],
  ELECTROINTENSIVO: [
    { hasta: 150, cargoFijo: 15273.62, cgoVariable: 96.4053, energia: 171.3527 },
    { hasta: 250, cargoFijo: 29219.1, cgoVariable: 82.6331, energia: 171.3527 },
    { hasta: 400, cargoFijo: 39844.22, cgoVariable: 68.8609, energia: 171.3527 },
    { hasta: 700, cargoFijo: 46484.93, cgoVariable: 55.0887, energia: 171.3527 },
    { hasta: 1400, cargoFijo: 53125.63, cgoVariable: 55.0887, energia: 171.3527 },
    { hasta: 2500, cargoFijo: 59766.34, cgoVariable: 55.0887, energia: 171.3527 },
    { hasta: 4000, cargoFijo: 73047.75, cgoVariable: 55.0887, energia: 171.3527 },
    { hasta: Infinity, cargoFijo: 79688.45, cgoVariable: 96.4053, energia: 171.3527 },
  ],
  COMERCIAL: [
    { hasta: 150, cargoFijo: 26562.82, cgoVariable: 185.9245, energia: 207.4702 },
    { hasta: 400, cargoFijo: 39844.22, cgoVariable: 185.9245, energia: 207.4702 },
    { hasta: 700, cargoFijo: 63750.76, cgoVariable: 185.9245, energia: 207.4702 },
    { hasta: 1400, cargoFijo: 79688.45, cgoVariable: 185.9245, energia: 207.4702 },
    { hasta: 2500, cargoFijo: 95626.14, cgoVariable: 185.9245, energia: 207.4702 },
    { hasta: 4000, cargoFijo: 120860.81, cgoVariable: 309.8741, energia: 207.4702 },
    { hasta: Infinity, cargoFijo: 148751.77, cgoVariable: 309.8741, energia: 207.4702 },
  ],
  OBRADOR: [
    { hasta: 150, cargoFijo: 27890.96, cgoVariable: 213.4688, energia: 207.4702 },
    { hasta: 400, cargoFijo: 46484.93, cgoVariable: 213.4688, energia: 207.4702 },
    { hasta: 700, cargoFijo: 69063.32, cgoVariable: 213.4688, energia: 207.4702 },
    { hasta: 1400, cargoFijo: 86329.15, cgoVariable: 213.4688, energia: 207.4702 },
    { hasta: 2500, cargoFijo: 103594.98, cgoVariable: 213.4688, energia: 207.4702 },
    { hasta: 4000, cargoFijo: 130157.8, cgoVariable: 371.8489, energia: 207.4702 },
    { hasta: Infinity, cargoFijo: 159376.9, cgoVariable: 371.8489, energia: 207.4702 },
  ],
  ENTIDAD_SIN_FINES: [
    { hasta: 150, cargoFijo: 15081.56, cgoVariable: 137.7218, energia: 207.4702 },
    { hasta: 250, cargoFijo: 28851.68, cgoVariable: 137.7218, energia: 207.4702 },
    { hasta: 400, cargoFijo: 39343.2, cgoVariable: 137.7218, energia: 207.4702 },
    { hasta: 700, cargoFijo: 52457.6, cgoVariable: 137.7218, energia: 207.4702 },
    { hasta: 1400, cargoFijo: 65572, cgoVariable: 137.7218, energia: 207.4702 },
    { hasta: 2500, cargoFijo: 78686.4, cgoVariable: 137.7218, energia: 207.4702 },
    { hasta: 4000, cargoFijo: 91800.8, cgoVariable: 206.5827, energia: 207.4702 },
    { hasta: Infinity, cargoFijo: 104915.2, cgoVariable: 275.4436, energia: 207.4702 },
  ],
  ENTES_OFICIALES: [
    { hasta: 150, cargoFijo: 26562.82, cgoVariable: 206.5827, energia: 207.4702 },
    { hasta: 400, cargoFijo: 43164.58, cgoVariable: 206.5827, energia: 207.4702 },
    { hasta: 700, cargoFijo: 66407.04, cgoVariable: 206.5827, energia: 207.4702 },
    { hasta: 1400, cargoFijo: 83008.8, cgoVariable: 206.5827, energia: 207.4702 },
    { hasta: 2500, cargoFijo: 99610.56, cgoVariable: 275.4436, energia: 207.4702 },
    { hasta: 4000, cargoFijo: 116212.32, cgoVariable: 344.3045, energia: 207.4702 },
    { hasta: Infinity, cargoFijo: 159376.9, cgoVariable: 344.3045, energia: 207.4702 },
  ],
  PEQUENA_INDUSTRIA: [
    { hasta: 400, cargoFijo: 45820.86, cgoVariable: 179.0384, energia: 207.4702 },
    { hasta: 700, cargoFijo: 61094.48, cgoVariable: 179.0384, energia: 207.4702 },
    { hasta: 1400, cargoFijo: 76368.1, cgoVariable: 179.0384, energia: 207.4702 },
    { hasta: 2500, cargoFijo: 91641.72, cgoVariable: 179.0384, energia: 207.4702 },
    { hasta: 4000, cargoFijo: 111563.83, cgoVariable: 330.5324, energia: 207.4702 },
    { hasta: Infinity, cargoFijo: 143439.21, cgoVariable: 330.5324, energia: 207.4702 },
  ],
};

const AGUA_ESTIMADA_NOV26: Partial<Record<TipoUsuario, TramoAgua[]>> = {
  RESIDENCIAL: [
    { hasta: 35, cargoFijo: 36402.53, cgoVariable: 1638.11 },
    { hasta: Infinity, cargoFijo: 40042.79, cgoVariable: 2123.48 },
  ],
  COMERCIAL: [
    { hasta: 35, cargoFijo: 48536.71, cgoVariable: 1698.78 },
    { hasta: Infinity, cargoFijo: 53390.38, cgoVariable: 2123.48 },
  ],
  INDUSTRIAL: [
    { hasta: 35, cargoFijo: 60670.89, cgoVariable: 1820.13 },
    { hasta: Infinity, cargoFijo: 72805.07, cgoVariable: 2244.82 },
  ],
  ENTES_OFICIALES: [
    { hasta: 35, cargoFijo: 60670.89, cgoVariable: 1820.13 },
    { hasta: Infinity, cargoFijo: 72805.07, cgoVariable: 2244.82 },
  ],
};

const AGUA_MEDIDA_NOV26: Partial<Record<TipoUsuario, AguaMedidaCat>> = {
  RESIDENCIAL: {
    cargoFijo: 36402.5343,
    tramos: [
      { hasta: 30, precio: 1213.4178 },
      { hasta: 75, precio: 1516.7723 },
      { hasta: Infinity, precio: 2426.8356 },
    ],
  },
  COMERCIAL: {
    cargoFijo: 87366.0822,
    tramos: [{ hasta: Infinity, precio: 2912.2027 }],
  },
  OBRADOR: {
    cargoFijo: 94646.5891,
    tramos: [{ hasta: Infinity, precio: 3154.8863 }],
  },
  ENTIDAD_SIN_FINES: {
    cargoFijo: 72805.0685,
    tramos: [{ hasta: Infinity, precio: 2426.8356 }],
  },
  ENTES_OFICIALES: {
    cargoFijo: 101927.0959,
    tramos: [{ hasta: Infinity, precio: 3397.5699 }],
  },
  INDUSTRIAL: {
    cargoFijo: 126195.4521,
    tramos: [{ hasta: Infinity, precio: 4246.9623 }],
  },
};

export const CUADRO_OCT_2026: CuadroTarifario = {
  ...CUADRO_JUN_2026,
  id: "oct-2026",
  nombre: "Readecuación tarifaria — octubre 2026",
  expediente: "Exp. 042/2026",
  vigenteDesde: "2026-10-01",
  estado: "PEDIDO",
  pdfUrl: "/tarifas/cuadro-tarifario-oct-2026.pdf",
  fuente:
    "Pedido de la SCPL (Notas 116922 y 116923, 12/11/2026) con dictamen favorable del EnCoSeP (Dictamen N° 19/2026, 16/12/2026). Pendiente de aprobación por la Autoridad de Aplicación y publicación en el Boletín Oficial.",
  energia: ENERGIA_OCT26,
  subsidioEnergia: {
    ...CUADRO_JUN_2026.subsidioEnergia,
    precioPorKwh: 112.9868,
  },
  subsidioNoResidencial: { precioPorKwh: 0, bienPublicoPorKwh: 112.9868 },
  granUsuario: {
    cargoFijoPorKw: 44287.77,
    cgoVariable: 182.3464,
    energia: 197.0437,
  },
  alumbradoPublico: {
    RESIDENCIAL: 10105.73,
    ENTIDAD_SIN_FINES: 10105.73,
    COMERCIAL: 30317.24,
    OBRADOR: 30317.24,
    ENTES_OFICIALES: 121269.03,
    PEQUENA_INDUSTRIA: 90951.78,
    GRAN_USUARIO: 151586.31,
  },
};

export const CUADRO_NOV_2026: CuadroTarifario = {
  ...CUADRO_JUN_2026,
  id: "nov-2026",
  nombre: "Readecuación tarifaria — noviembre 2026",
  expediente: "Exp. 042/2026 y 043/2026",
  vigenteDesde: "2026-11-01",
  estado: "PEDIDO",
  pdfUrl: "/tarifas/cuadro-tarifario-nov-2026.pdf",
  fuente:
    "Pedido de la SCPL (Notas 116922 y 116923, 12/11/2026) con dictamen favorable del EnCoSeP (Dictámenes N° 19/2026 y 20/2026, 16/12/2026). Pendiente de aprobación por la Autoridad de Aplicación y publicación en el Boletín Oficial.",
  energia: ENERGIA_NOV26,
  subsidioEnergia: {
    ...CUADRO_JUN_2026.subsidioEnergia,
    precioPorKwh: 113.4936,
  },
  subsidioNoResidencial: { precioPorKwh: 0, bienPublicoPorKwh: 113.4936 },
  granUsuario: {
    cargoFijoPorKw: 45156.79,
    cgoVariable: 185.9245,
    energia: 207.4702,
  },
  alumbradoPublico: {
    RESIDENCIAL: 10285.79,
    ENTIDAD_SIN_FINES: 10285.79,
    COMERCIAL: 30857.44,
    OBRADOR: 30857.44,
    ENTES_OFICIALES: 123429.83,
    PEQUENA_INDUSTRIA: 92572.38,
    GRAN_USUARIO: 154287.31,
  },
  aguaEstimada: AGUA_ESTIMADA_NOV26,
  aguaMedida: AGUA_MEDIDA_NOV26,
};


/** Todos los cuadros conocidos, del más nuevo al más viejo. */
export const CUADROS: CuadroTarifario[] = [
  CUADRO_NOV_2026,
  CUADRO_OCT_2026,
  CUADRO_JUN_2026,
  CUADRO_FEB_2026,
  CUADRO_ANTERIOR_AGO_2025,
];

export function cuadroVigente(fecha = new Date()): CuadroTarifario {
  const iso = fecha.toISOString().slice(0, 10);
  const vigentes = CUADROS.filter(
    (c) => c.estado !== "PEDIDO" && c.vigenteDesde <= iso,
  ).sort((a, b) =>
    a.vigenteDesde < b.vigenteDesde ? 1 : -1,
  );
  return vigentes[0] ?? CUADROS[0];
}

// ─────────────────────────────────────────────────────────────────────────
// Motor de cálculo
// ─────────────────────────────────────────────────────────────────────────

export type ModoAgua = "ESTIMADA" | "MEDIDA";

export type EntradaCalculo = {
  tipo: TipoUsuario;
  kwh: number; // consumo eléctrico del período
  modoAgua: ModoAgua; // estimada por m² o medida por m³
  m2: number; // superficie cubierta declarada (modo estimada)
  m3Medido: number; // m³ leídos del medidor (modo medida)
  tieneCloacas: boolean;
  conSubsidioEnergia: boolean;
  mes: number; // 1-12 (para el tope del subsidio)
  extras: Record<string, boolean>; // id de ConceptoExtra -> incluido
  // Régimen residencial especial (jubilado / electrodependiente / tarifa
  // social / sin gas). Vacío o "" = sin beneficio.
  beneficioId?: string;
  // Capacidad de suministro contratada en kW (sólo Gran usuario).
  potenciaKw?: number;
};

export type GrupoLinea = "ENERGIA" | "AGUA" | "CLOACAS" | "IMPUESTOS" | "OTROS";

export type LineaFactura = {
  concepto: string;
  monto: number;
  grupo: GrupoLinea;
  compo: ComposicionCat;
  detalle?: string;
};

export type ResultadoCalculo = {
  lineas: LineaFactura[];
  consumoAguaM3: number;
  tramoEnergia: TramoEnergia | null;
  tramoAgua: TramoAgua | null;
  subtotalServicios: number; // energía + alumbrado + agua + cloacas (regulado)
  iva: number;
  otrosConceptos: number;
  total: number;
  composicion: Record<ComposicionCat, number>;
};

export function tramoEnergiaPara(tramos: TramoEnergia[], kwh: number): TramoEnergia {
  return tramos.find((t) => kwh <= t.hasta) ?? tramos[tramos.length - 1];
}

function tramoAguaPara(tramos: TramoAgua[], m3: number): TramoAgua {
  return tramos.find((t) => m3 <= t.hasta) ?? tramos[tramos.length - 1];
}

/** Resuelve una tabla de agua por categoría: directo → alias → residencial. */
function resolverAgua<T>(
  tabla: Partial<Record<TipoUsuario, T>> | undefined,
  tipo: TipoUsuario,
  alias?: TipoUsuario,
): T | undefined {
  if (!tabla) return undefined;
  return tabla[tipo] ?? (alias ? tabla[alias] : undefined) ?? tabla.RESIDENCIAL;
}

/** Costo de agua medida: cargo fijo + bloques progresivos por m³. */
export function costoAguaMedida(cat: AguaMedidaCat, m3: number): number {
  let acc = 0;
  let prev = 0;
  for (const t of cat.tramos) {
    if (m3 <= prev) break;
    acc += (Math.min(m3, t.hasta) - prev) * t.precio;
    prev = t.hasta;
  }
  return cat.cargoFijo + acc;
}

/** Consumo estimado de agua en m³ a partir de la superficie cubierta. */
export function consumoAguaEstimado(
  cuadro: CuadroTarifario,
  m2: number,
): number {
  const { baseM3, m3Por10m2 } = cuadro.aguaFormula;
  // "Por cada 10 m² cubiertos" cuenta decenas COMPLETAS, no una proporción
  // continua — con una superficie residencial redonda (40, 60 m²) da lo
  // mismo, pero en facturas reales con m² no redondos (ej. 151.05) la
  // versión continua cruza de tramo de más y se aleja bastante del monto
  // real facturado; con el piso a la decena, cierra casi exacto.
  return baseM3 + m3Por10m2 * Math.floor(m2 / 10);
}

export function calcularFactura(
  cuadro: CuadroTarifario,
  e: EntradaCalculo,
): ResultadoCalculo {
  const lineas: LineaFactura[] = [];
  let baseIva = 0;

  // ── Energía ──────────────────────────────────────────────────────────
  let tramoEnergia: TramoEnergia | null = null;

  // Beneficio del régimen residencial seleccionado (sólo aplica a Residencial).
  const beneficio =
    e.tipo === "RESIDENCIAL" && e.beneficioId
      ? (cuadro.beneficiosResidencial?.find((b) => b.id === e.beneficioId) ??
        null)
      : null;

  if (e.tipo === "GRAN_USUARIO" && cuadro.granUsuario && e.kwh > 0) {
    // Gran usuario: cargo fijo por kW de capacidad contratada + consumo.
    const g = cuadro.granUsuario;
    const kw = Math.max(0, e.potenciaKw ?? 0);
    const cargoFijo = g.cargoFijoPorKw * kw;
    const cargoVariable = g.cgoVariable * e.kwh;
    const compra = g.energia * e.kwh;
    if (cargoFijo > 0) {
      lineas.push({
        grupo: "ENERGIA",
        compo: "ENERGIA",
        concepto: "Cargo fijo por capacidad",
        monto: cargoFijo,
        detalle: `${kw} kW × $${g.cargoFijoPorKw.toLocaleString("es-AR")}/kW`,
      });
    }
    lineas.push({
      grupo: "ENERGIA",
      compo: "ENERGIA",
      concepto: "Cargo variable de energía",
      monto: cargoVariable,
      detalle: `${e.kwh} kWh × $${g.cgoVariable.toLocaleString("es-AR")}`,
    });
    lineas.push({
      grupo: "ENERGIA",
      compo: "ENERGIA",
      concepto: "Compra de energía",
      monto: compra,
      detalle: `${e.kwh} kWh × $${g.energia.toLocaleString("es-AR")}`,
    });
    baseIva += cargoFijo + cargoVariable + compra;
  } else {
    const tramosEnergia =
      cuadro.energia[e.tipo] ?? cuadro.energia.RESIDENCIAL ?? [];
    if (tramosEnergia.length && e.kwh > 0) {
      const t = tramoEnergiaPara(tramosEnergia, e.kwh);
      tramoEnergia = t;
      const cargoFijo = t.cargoFijo;
      const cargoVariable = t.cgoVariable * e.kwh;
      const compra = t.energia * e.kwh;
      lineas.push({
        grupo: "ENERGIA",
        compo: "ENERGIA",
        concepto: "Cargo fijo de energía",
        monto: cargoFijo,
        detalle: `Escala hasta ${esSinLimite(t.hasta) ? "máx." : t.hasta + " kWh"}`,
      });
      lineas.push({
        grupo: "ENERGIA",
        compo: "ENERGIA",
        concepto: "Cargo variable de energía",
        monto: cargoVariable,
        detalle: `${e.kwh} kWh × $${t.cgoVariable.toLocaleString("es-AR")}`,
      });
      lineas.push({
        grupo: "ENERGIA",
        compo: "ENERGIA",
        concepto: "Compra de energía",
        monto: compra,
        detalle: `${e.kwh} kWh × $${t.energia.toLocaleString("es-AR")}`,
      });
      baseIva += cargoFijo + cargoVariable + compra;

      // Bonificación del régimen residencial (jubilado / electrodependiente /
      // tarifa social). El descuento aplica sobre los cargos elegidos, y la
      // parte variable sólo hasta el tope de kWh del beneficio.
      if (beneficio && beneficio.pct > 0 && beneficio.bases.length) {
        const kwhBon = Math.min(e.kwh, beneficio.topeKwh);
        let desc = 0;
        if (beneficio.bases.includes("CF")) desc += cargoFijo * beneficio.pct;
        if (beneficio.bases.includes("CV"))
          desc += t.cgoVariable * kwhBon * beneficio.pct;
        if (beneficio.bases.includes("ENERGIA"))
          desc += t.energia * kwhBon * beneficio.pct;
        if (desc > 0) {
          lineas.push({
            grupo: "ENERGIA",
            compo: "ENERGIA",
            concepto: `Bonificación · ${beneficio.label}`,
            monto: -desc,
            detalle: beneficio.nota,
          });
          baseIva += -desc;
        }
      }
    }
  }

  // ── Subsidio nacional a la energía (resta) ───────────────────────────
  // El electrodependiente ya tiene la energía bonificada al 100%, así que no
  // se le suma otro subsidio (evita un saldo negativo ficticio).
  const energiaYaCubierta =
    !!beneficio && beneficio.pct >= 1 && beneficio.bases.includes("ENERGIA");
  if (e.conSubsidioEnergia && e.kwh > 0 && !energiaYaCubierta) {
    if (e.tipo === "RESIDENCIAL") {
      const s = cuadro.subsidioEnergia;
      const topeBase = s.mesesAlto.includes(e.mes)
        ? s.topeAlto
        : s.mesesBajo.includes(e.mes)
          ? s.topeBajo
          : s.topeAlto;
      // "Sin acceso a gas" amplía el tope del subsidio (700 kWh todo el año).
      const tope = beneficio?.subsidioTopeKwh ?? topeBase;
      const kwhSub = Math.min(e.kwh, tope);
      const subsidio = -(kwhSub * s.precioPorKwh);
      lineas.push({
        grupo: "ENERGIA",
        compo: "ENERGIA",
        concepto: "Subsidio Estado Nacional",
        monto: subsidio,
        detalle: `${kwhSub} kWh × -$${s.precioPorKwh.toLocaleString("es-AR")}`,
      });
      baseIva += subsidio;
    } else if (cuadro.subsidioNoResidencial) {
      const sn = cuadro.subsidioNoResidencial;
      // Entidades de bien público tienen un descuento mayor.
      const precio =
        e.tipo === "ENTIDAD_SIN_FINES"
          ? sn.bienPublicoPorKwh
          : sn.precioPorKwh;
      const subsidio = -(e.kwh * precio);
      lineas.push({
        grupo: "ENERGIA",
        compo: "ENERGIA",
        concepto: "Subsidio Estado Nacional",
        monto: subsidio,
        detalle: `${e.kwh} kWh × -$${precio.toLocaleString("es-AR")}`,
      });
      baseIva += subsidio;
    }
  }

  // ── Alumbrado público (Anexo III) — fijo por tipo ────────────────────
  if (e.kwh > 0) {
    const alumbrado = cuadro.alumbradoPublico[e.tipo] ?? 0;
    if (alumbrado) {
      lineas.push({
        grupo: "ENERGIA",
        compo: "ALUMBRADO",
        concepto: "Alumbrado público",
        monto: alumbrado,
      });
      baseIva += alumbrado;
    }
  }

  // ── Agua (estimada por m² o medida por m³) ───────────────────────────
  const alias = cuadro.aguaAlias?.[e.tipo];
  let tramoAgua: TramoAgua | null = null;
  let costoAgua = 0;
  let consumoAguaM3 = 0;

  if (e.modoAgua === "MEDIDA") {
    consumoAguaM3 = e.m3Medido;
    const cat = resolverAgua(cuadro.aguaMedida, e.tipo, alias);
    if (cat && e.m3Medido > 0) {
      costoAgua = costoAguaMedida(cat, e.m3Medido);
      lineas.push({
        grupo: "AGUA",
        compo: "AGUA",
        concepto: "Servicio de agua (medida)",
        monto: costoAgua,
        detalle: `${e.m3Medido} m³ medidos · CF $${cat.cargoFijo.toLocaleString(
          "es-AR",
        )} + consumo por bloques`,
      });
      baseIva += costoAgua;
    }
  } else {
    consumoAguaM3 = consumoAguaEstimado(cuadro, e.m2);
    const tramosAgua = resolverAgua(cuadro.aguaEstimada, e.tipo, alias);
    if (tramosAgua && e.m2 > 0) {
      const t = tramoAguaPara(tramosAgua, consumoAguaM3);
      tramoAgua = t;
      costoAgua = t.cargoFijo + t.cgoVariable * consumoAguaM3;
      lineas.push({
        grupo: "AGUA",
        compo: "AGUA",
        concepto: "Servicio de agua (estimada)",
        monto: costoAgua,
        detalle: `${consumoAguaM3.toFixed(1)} m³ estimados · CF $${t.cargoFijo.toLocaleString(
          "es-AR",
        )} + ${consumoAguaM3.toFixed(1)} × $${t.cgoVariable.toLocaleString("es-AR")}`,
      });
      baseIva += costoAgua;
    }
  }

  // ── Cloacas ──────────────────────────────────────────────────────────
  if (e.tieneCloacas && costoAgua > 0) {
    const tablaCloacas =
      e.modoAgua === "MEDIDA" ? (cuadro.cloacasPorcMedida ?? cuadro.cloacasPorc) : cuadro.cloacasPorc;
    const porc = tablaCloacas[e.tipo] ?? cuadro.cloacasPorc[e.tipo] ?? 0.5;
    const cloacas = costoAgua * porc;
    lineas.push({
      grupo: "CLOACAS",
      compo: "CLOACAS",
      concepto: "Servicio de cloacas",
      monto: cloacas,
      detalle: `${(porc * 100).toFixed(0)}% del servicio de agua`,
    });
    baseIva += cloacas;
  }

  const subtotalServicios = lineas.reduce((a, l) => a + l.monto, 0);

  // ── IVA ──────────────────────────────────────────────────────────────
  const iva = baseIva * cuadro.iva;
  if (iva) {
    lineas.push({
      grupo: "IMPUESTOS",
      compo: "IMPUESTOS",
      concepto: `IVA (${(cuadro.iva * 100).toFixed(0)}%)`,
      monto: iva,
      detalle: "Sobre la base gravada de servicios",
    });
  }

  // ── Otros conceptos (tasas, fondos, contribuciones) ──────────────────
  let otrosConceptos = 0;
  for (const c of cuadro.conceptosExtra) {
    const incluido = c.opcional ? (e.extras[c.id] ?? c.pordefecto) : true;
    if (!incluido) continue;
    otrosConceptos += c.monto;
    lineas.push({
      grupo: "OTROS",
      compo: c.compo,
      concepto: c.label,
      monto: c.monto,
      detalle: c.nota,
    });
  }

  const total = subtotalServicios + iva + otrosConceptos;

  // Composición de la factura por rubro (para el gráfico de torta).
  const composicion: Record<ComposicionCat, number> = {
    ENERGIA: 0,
    ALUMBRADO: 0,
    AGUA: 0,
    CLOACAS: 0,
    IMPUESTOS: 0,
    SEPELIO: 0,
    BOMBEROS: 0,
    OTROS: 0,
  };
  for (const l of lineas) composicion[l.compo] += l.monto;

  return {
    lineas,
    consumoAguaM3,
    tramoEnergia,
    tramoAgua,
    subtotalServicios,
    iva,
    otrosConceptos,
    total,
    composicion,
  };
}

/**
 * Igual que `calcularFactura`, pero permite que el servicio de AGUA (y
 * cloacas) se facture bajo una categoría de usuario distinta a la de
 * energía. Pasa en facturas reales de SCPL: el rubro eléctrico y el
 * sanitario pueden traer categorías distintas en la misma factura (ej.
 * "Pequeñas Indus" en energía, "Comercial General" en agua) — SCPL clasifica
 * cada servicio por separado, no toda la factura bajo una única categoría.
 * Si `tipoAgua` coincide con `e.tipo`, es idéntica a `calcularFactura`.
 */
export function calcularFacturaCategoriaMixta(
  cuadro: CuadroTarifario,
  e: EntradaCalculo,
  tipoAgua: TipoUsuario,
): ResultadoCalculo {
  const resEnergia = calcularFactura(cuadro, e);
  if (tipoAgua === e.tipo) return resEnergia;

  const resAgua = calcularFactura(cuadro, { ...e, tipo: tipoAgua });
  const esAguaOCloacas = (l: LineaFactura) => l.grupo === "AGUA" || l.grupo === "CLOACAS";

  const viejoAguaCloacas = resEnergia.lineas
    .filter(esAguaOCloacas)
    .reduce((a, l) => a + l.monto, 0);
  const nuevasLineasAgua = resAgua.lineas.filter(esAguaOCloacas);
  const nuevoAguaCloacas = nuevasLineasAgua.reduce((a, l) => a + l.monto, 0);

  const lineas = [
    ...resEnergia.lineas.filter((l) => !esAguaOCloacas(l)),
    ...nuevasLineasAgua,
  ];
  // Agua y cloacas están gravadas por IVA en ambas categorías (mismo cuadro),
  // así que el ajuste a la base gravada es directo: la diferencia entre lo
  // nuevo y lo viejo se traslada 1:1 al IVA.
  const deltaBase = nuevoAguaCloacas - viejoAguaCloacas;
  const subtotalServicios = resEnergia.subtotalServicios + deltaBase;
  const iva = resEnergia.iva + deltaBase * cuadro.iva;
  const total = subtotalServicios + iva + resEnergia.otrosConceptos;

  const composicion: Record<ComposicionCat, number> = {
    ...resEnergia.composicion,
    AGUA: resAgua.composicion.AGUA,
    CLOACAS: resAgua.composicion.CLOACAS,
  };

  return {
    lineas,
    consumoAguaM3: resAgua.consumoAguaM3,
    tramoEnergia: resEnergia.tramoEnergia,
    tramoAgua: resAgua.tramoAgua,
    subtotalServicios,
    iva,
    otrosConceptos: resEnergia.otrosConceptos,
    total,
    composicion,
  };
}

/** Estado inicial de los conceptos opcionales según su `pordefecto`. */
export function extrasIniciales(cuadro: CuadroTarifario): Record<string, boolean> {
  const r: Record<string, boolean> = {};
  for (const c of cuadro.conceptosExtra) {
    if (c.opcional) r[c.id] = c.pordefecto;
  }
  return r;
}

export function pesos(n: number): string {
  return n.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// ─────────────────────────────────────────────────────────────────────────
// Serialización a/desde la base de datos
// ─────────────────────────────────────────────────────────────────────────

/** Subconjunto de un cuadro que guarda la columna `datos` (Json) en la DB. */
export type DatosCuadro = Pick<
  CuadroTarifario,
  | "energia"
  | "subsidioEnergia"
  | "subsidioNoResidencial"
  | "beneficiosResidencial"
  | "granUsuario"
  | "alumbradoPublico"
  | "aguaEstimada"
  | "aguaMedida"
  | "aguaAlias"
  | "aguaFormula"
  | "cloacasPorc"
  | "cloacasPorcMedida"
  | "iva"
  | "conceptosExtra"
>;

function finito(hasta: number): number {
  return isFinite(hasta) ? hasta : HASTA_MAX;
}

/** Extrae `datos` reemplazando Infinity por HASTA_MAX (JSON-safe). */
export function datosDeCuadro(c: CuadroTarifario): DatosCuadro {
  const energia: DatosCuadro["energia"] = {};
  for (const [tipo, tramos] of Object.entries(c.energia)) {
    if (tramos)
      energia[tipo as TipoUsuario] = tramos.map((t) => ({
        ...t,
        hasta: finito(t.hasta),
      }));
  }
  const aguaEstimada = {} as DatosCuadro["aguaEstimada"];
  for (const [tipo, tramos] of Object.entries(c.aguaEstimada)) {
    aguaEstimada[tipo as TipoUsuario] = tramos.map((t) => ({
      ...t,
      hasta: finito(t.hasta),
    }));
  }
  const aguaMedida: DatosCuadro["aguaMedida"] = {};
  for (const [tipo, cat] of Object.entries(c.aguaMedida ?? {})) {
    if (cat)
      aguaMedida[tipo as TipoUsuario] = {
        cargoFijo: cat.cargoFijo,
        tramos: cat.tramos.map((t) => ({ ...t, hasta: finito(t.hasta) })),
      };
  }
  return {
    energia,
    subsidioEnergia: c.subsidioEnergia,
    subsidioNoResidencial: c.subsidioNoResidencial,
    beneficiosResidencial: c.beneficiosResidencial,
    granUsuario: c.granUsuario,
    alumbradoPublico: c.alumbradoPublico,
    aguaEstimada,
    aguaMedida,
    aguaAlias: c.aguaAlias,
    aguaFormula: c.aguaFormula,
    cloacasPorc: c.cloacasPorc,
    cloacasPorcMedida: c.cloacasPorcMedida,
    iva: c.iva,
    conceptosExtra: c.conceptosExtra,
  };
}

/** Devuelve una copia del cuadro JSON-segura (sin Infinity), apta para
 *  pasarse de un Server Component a un Client Component como prop. */
export function cuadroSerializable(c: CuadroTarifario): CuadroTarifario {
  return {
    id: c.id,
    nombre: c.nombre,
    expediente: c.expediente,
    vigenteDesde: c.vigenteDesde,
    estado: c.estado,
    pdfUrl: c.pdfUrl,
    fuente: c.fuente,
    ...datosDeCuadro(c),
  };
}

/** Aplica un porcentaje de aumento a todos los montos monetarios de `datos`
 *  (cargos fijos, variables, energía, alumbrado, conceptos extra). NO toca
 *  porcentajes (IVA, cloacas) ni la fórmula de consumo. Sirve para armar un
 *  cuadro "pedido" a partir del vigente. `pct` en %, ej 30 => +30%. */
export function aplicarAumento(datos: DatosCuadro, pct: number): DatosCuadro {
  const f = 1 + pct / 100;
  const energia: DatosCuadro["energia"] = {};
  for (const [tipo, tramos] of Object.entries(datos.energia)) {
    if (tramos)
      energia[tipo as TipoUsuario] = tramos.map((t) => ({
        hasta: t.hasta,
        cargoFijo: t.cargoFijo * f,
        cgoVariable: t.cgoVariable * f,
        energia: t.energia * f,
      }));
  }
  const aguaEstimada = {} as DatosCuadro["aguaEstimada"];
  for (const [tipo, tramos] of Object.entries(datos.aguaEstimada)) {
    aguaEstimada[tipo as TipoUsuario] = tramos.map((t) => ({
      hasta: t.hasta,
      cargoFijo: t.cargoFijo * f,
      cgoVariable: t.cgoVariable * f,
    }));
  }
  const aguaMedida: DatosCuadro["aguaMedida"] = {};
  for (const [tipo, cat] of Object.entries(datos.aguaMedida ?? {})) {
    if (cat)
      aguaMedida[tipo as TipoUsuario] = {
        cargoFijo: cat.cargoFijo * f,
        tramos: cat.tramos.map((t) => ({ hasta: t.hasta, precio: t.precio * f })),
      };
  }
  const alumbradoPublico: DatosCuadro["alumbradoPublico"] = {};
  for (const [k, v] of Object.entries(datos.alumbradoPublico)) {
    if (typeof v === "number") alumbradoPublico[k as TipoUsuario] = v * f;
  }
  return {
    energia,
    subsidioEnergia: {
      ...datos.subsidioEnergia,
      precioPorKwh: datos.subsidioEnergia.precioPorKwh * f,
    },
    subsidioNoResidencial: datos.subsidioNoResidencial
      ? {
          precioPorKwh: datos.subsidioNoResidencial.precioPorKwh * f,
          bienPublicoPorKwh: datos.subsidioNoResidencial.bienPublicoPorKwh * f,
        }
      : undefined,
    // Las bonificaciones son porcentajes (no se escalan con el aumento).
    beneficiosResidencial: datos.beneficiosResidencial,
    granUsuario: datos.granUsuario
      ? {
          cargoFijoPorKw: datos.granUsuario.cargoFijoPorKw * f,
          cgoVariable: datos.granUsuario.cgoVariable * f,
          energia: datos.granUsuario.energia * f,
        }
      : undefined,
    alumbradoPublico,
    aguaEstimada,
    aguaMedida,
    aguaAlias: datos.aguaAlias,
    aguaFormula: datos.aguaFormula,
    cloacasPorc: datos.cloacasPorc,
    cloacasPorcMedida: datos.cloacasPorcMedida,
    iva: datos.iva,
    conceptosExtra: datos.conceptosExtra.map((c) => ({
      ...c,
      monto: c.monto * f,
    })),
  };
}
