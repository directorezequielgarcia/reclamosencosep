export const DICTAMENES_SLUGS: Record<string, { numero: string; servicio: string; detalle: string; paginas: number }> = {
  "dictamen-19-2026-energia-scpl": {
    numero: "Dictamen 19/2026",
    servicio: "Energía eléctrica",
    detalle: "Dictamen favorable · Readecuación tarifaria SCPL (noviembre 2026)",
    paginas: 20,
  },
  "dictamen-20-2026-saneamiento-scpl": {
    numero: "Dictamen 20/2026",
    servicio: "Saneamiento",
    detalle: "Dictamen favorable · Readecuación tarifaria SCPL (noviembre 2026)",
    paginas: 16,
  },
};

// Cuentas habilitadas a descargar el PDF (con su marca de agua). El resto solo lee en pantalla.
const USUARIOS_CON_DESCARGA = new Set([
  "cmy8rzo0k0000l2085gyo01q8", // Hugo Antonio Fernández (habilitado el 29/12/2026)
]);

export function puedeDescargarDictamen(usuarioId: string) {
  return USUARIOS_CON_DESCARGA.has(usuarioId);
}
