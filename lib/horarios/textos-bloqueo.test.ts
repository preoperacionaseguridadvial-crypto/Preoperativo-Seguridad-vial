import { describe, expect, it } from "vitest";
import { Sede } from "@/generated/prisma/enums";
import { TEXTOS_BLOQUEO, textosBloqueo } from "@/lib/horarios/textos-bloqueo";

describe("textosBloqueo", () => {
  it("sin sede o Bogotá devuelve exactamente TEXTOS_BLOQUEO", () => {
    expect(textosBloqueo("INICIO")).toBe(TEXTOS_BLOQUEO.INICIO);
    expect(textosBloqueo("INICIO", Sede.BOGOTA)).toBe(TEXTOS_BLOQUEO.INICIO);
    expect(TEXTOS_BLOQUEO.INICIO.mensaje).toBe(
      "Solo puede iniciar o descartar una inspección entre las 5:45 y las 6:30 a. m. o entre las 5:45 y las 6:30 p. m.",
    );
  });

  it("Oleariari muestra su horario de la tarde en INICIO", () => {
    expect(textosBloqueo("INICIO", Sede.OLEARIARI)).toEqual({
      titulo: "Fuera de horario",
      mensaje: "Solo puede iniciar o descartar una inspección entre las 5:45 y las 6:30 a. m. o entre las 4:45 y las 6:30 p. m.",
    });
  });

  it("los demás motivos no cambian por sede", () => {
    expect(textosBloqueo("APROBACION", Sede.OLEARIARI)).toBe(TEXTOS_BLOQUEO.APROBACION);
    expect(textosBloqueo("CONTINUAR", Sede.OLEARIARI)).toBe(TEXTOS_BLOQUEO.CONTINUAR);
  });
});
