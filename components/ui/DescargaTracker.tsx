"use client";

import type { ReactNode } from "react";

/** Enlace a un archivo que además registra la apertura como visita
 *  (path "descarga:<archivo>") para el contador interno del panel admin. */
export function EnlaceRastreado({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  function registrar() {
    const body = JSON.stringify({ path: `descarga:${href}` });
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
    } else {
      fetch("/api/track", { method: "POST", body, keepalive: true }).catch(() => {});
    }
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} onClick={registrar}>
      {children}
    </a>
  );
}
