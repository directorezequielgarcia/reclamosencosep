"use client";

import { useState } from "react";

/** Elección de modalidad de participación (Presencial / Virtual) con aviso técnico para la virtual. */
export default function ParticipacionInput({
  defaultValue,
}: {
  defaultValue?: string | null;
}) {
  const [valor, setValor] = useState(defaultValue ?? "");
  const opciones = [
    { v: "PRESENCIAL", label: "🏛️ Presencial" },
    { v: "VIRTUAL", label: "💻 Virtual" },
  ];
  return (
    <div className="sm:col-span-2 flex flex-col gap-2">
      <span className="text-[11px] uppercase tracking-wider text-muted font-semibold">
        ¿Cómo vas a participar? *
      </span>
      <div className="grid grid-cols-2 gap-2">
        {opciones.map((o) => (
          <label
            key={o.v}
            className={`flex items-center justify-center gap-2 px-3 py-3 rounded-xl border-2 text-sm font-bold cursor-pointer ${
              valor === o.v
                ? "border-svc-red bg-svc-red/10 text-svc-red"
                : "border-line-strong bg-paper text-navy"
            }`}
          >
            <input
              type="radio"
              name="participacion"
              value={o.v}
              checked={valor === o.v}
              onChange={() => setValor(o.v)}
              className="sr-only"
            />
            {o.label}
          </label>
        ))}
      </div>
      {valor === "VIRTUAL" && (
        <p className="text-sm text-navy rounded-xl border border-svc-red/40 bg-paper p-3">
          📷 <strong>Recordá tener buena cámara, buena iluminación, micrófono y
          sonido adecuados.</strong>
        </p>
      )}
    </div>
  );
}
