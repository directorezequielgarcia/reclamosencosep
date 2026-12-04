"use client";

import { useState } from "react";

const MAX_LADO = 1600;

/** Input de foto del DNI: reduce la imagen en el navegador (el límite del servidor es 4 MB). */
export default function FotoDniInput({ name = "fotoDni" }: { name?: string }) {
  const [estado, setEstado] = useState<string>("");

  async function alElegir(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setEstado("El archivo debe ser una imagen.");
      input.value = "";
      return;
    }
    try {
      const bmp = await createImageBitmap(file);
      const escala = Math.min(1, MAX_LADO / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bmp.width * escala);
      canvas.height = Math.round(bmp.height * escala);
      canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      const blob: Blob | null = await new Promise((r) =>
        canvas.toBlob(r, "image/jpeg", 0.85),
      );
      if (!blob) throw new Error("sin blob");
      const nuevo = new File([blob], `${name}.jpg`, { type: "image/jpeg" });
      const dt = new DataTransfer();
      dt.items.add(nuevo);
      input.files = dt.files;
      setEstado(`Foto lista (${Math.round(nuevo.size / 1024)} KB)`);
    } catch {
      if (file.size > 4 * 1024 * 1024) {
        setEstado("La foto pesa más de 4 MB. Probá con otra.");
        input.value = "";
      } else {
        setEstado(`Foto lista (${Math.round(file.size / 1024)} KB)`);
      }
    }
  }

  return (
    <>
      <input
        name={name}
        type="file"
        accept="image/*"
        onChange={alElegir}
        className="px-3 py-2 rounded-lg border border-line-strong text-sm bg-paper file:mr-3 file:rounded-md file:border-0 file:bg-navy file:text-white file:px-3 file:py-1"
      />
      {estado && <span className="text-[11px] text-muted">{estado}</span>}
    </>
  );
}
