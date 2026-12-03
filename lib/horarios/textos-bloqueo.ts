// Textos de la pantalla de bloqueo por horario. Puro y sin `server-only`: lo
// usan páginas del servidor y los `error.tsx` (componentes de cliente).

import type { Sede } from "@/generated/prisma/enums";

export type MotivoPantallaBloqueo = "INICIO" | "CONTINUAR" | "APROBACION" | "GENERICO";

export const INDICACION_HABILITACION =
  "Comuníquese con la Administradora SST para que le otorgue la habilitación.";

export const TEXTOS_BLOQUEO: Record<MotivoPantallaBloqueo, { titulo: string; mensaje: string }> = {
  INICIO: {
    titulo: "Fuera de horario",
    mensaje: "Solo puede iniciar o descartar una inspección entre las 5:45 y las 6:30 a. m. o entre las 5:45 y las 6:30 p. m.",
  },
  CONTINUAR: {
    titulo: "Terminó el horario de inspección",
    mensaje: "Esta inspección se inició en un horario que ya cerró, por lo que no es posible continuarla ni enviarla.",
  },
  APROBACION: {
    titulo: "Fuera del horario de aprobación",
    mensaje: "Solo puede aprobar o rechazar entre las 5:45 y las 8:00 a. m. o entre las 5:45 y las 8:00 p. m.",
  },
  GENERICO: {
    titulo: "No se pudo completar la acción",
    mensaje: "Si el horario de inspección terminó, la acción queda bloqueada hasta que SST la habilite.",
  },
};

/**
 * Textos de la pantalla de bloqueo para la sede del trabajador. Solo INICIO
 * depende de la sede (la ventana de la tarde de Oleariari es 4:45 a 6:30 p. m.);
 * sin sede o Bogotá devuelve exactamente `TEXTOS_BLOQUEO`.
 */
export function textosBloqueo(
  motivo: MotivoPantallaBloqueo,
  sede?: Sede | null,
): { titulo: string; mensaje: string } {
  if (motivo === "INICIO" && sede === "OLEARIARI") {
    return {
      titulo: TEXTOS_BLOQUEO.INICIO.titulo,
      mensaje: "Solo puede iniciar o descartar una inspección entre las 5:45 y las 6:30 a. m. o entre las 4:45 y las 6:30 p. m.",
    };
  }
  return TEXTOS_BLOQUEO[motivo];
}
