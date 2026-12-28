/** Devuelve `url` solo si es una ruta interna (evita open redirect); si no, `porDefecto`. */
export function destinoSeguro(url: string | null | undefined, porDefecto = "/inicio") {
  if (!url || !url.startsWith("/") || url.startsWith("//") || url.includes("\\")) return porDefecto;
  return url;
}
