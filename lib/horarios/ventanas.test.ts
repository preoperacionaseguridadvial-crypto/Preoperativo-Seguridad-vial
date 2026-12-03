import { describe, expect, it } from "vitest";
import { Sede } from "@/generated/prisma/enums";
import { estaEnVentana, inicioUltimaVentana, ventanaActual } from "@/lib/horarios/ventanas";

// Bogotá es UTC-5: las 05:45 locales son las 10:45 UTC.
describe("ventanaActual", () => {
  it("a las 05:45 de Bogotá abre el turno 1, que cierra a las 06:30", () => {
    const ventana = ventanaActual(new Date("2026-10-20T10:45:00Z"));
    expect(ventana).toEqual({
      turno: 1,
      inicio: new Date("2026-10-20T10:45:00Z"),
      fin: new Date("2026-10-20T11:30:00Z"),
    });
  });

  it("a las 06:29:59 de Bogotá sigue en el turno 1", () => {
    expect(ventanaActual(new Date("2026-10-20T11:29:59Z"))?.turno).toBe(1);
  });

  it("a las 06:30 en punto la ventana ya cerró", () => {
    expect(ventanaActual(new Date("2026-10-20T11:30:00Z"))).toBeNull();
  });

  it("a las 05:44 de Bogotá todavía no abrió", () => {
    expect(ventanaActual(new Date("2026-10-20T10:44:59Z"))).toBeNull();
  });

  it("a las 17:45 de Bogotá abre el turno 2, que cierra a las 18:30", () => {
    const ventana = ventanaActual(new Date("2026-10-20T22:45:00Z"));
    expect(ventana).toEqual({
      turno: 2,
      inicio: new Date("2026-10-20T22:45:00Z"),
      fin: new Date("2026-10-20T23:30:00Z"),
    });
  });

  it("a las 18:30 de Bogotá el turno 2 ya cerró", () => {
    expect(ventanaActual(new Date("2026-10-20T23:30:00Z"))).toBeNull();
  });

  it("al mediodía no hay ventana", () => {
    expect(ventanaActual(new Date("2026-10-20T17:00:00Z"))).toBeNull();
  });
});

describe("estaEnVentana", () => {
  it("es true dentro de una ventana y false fuera", () => {
    expect(estaEnVentana(new Date("2026-10-20T11:00:00Z"))).toBe(true);
    expect(estaEnVentana(new Date("2026-10-20T12:00:00Z"))).toBe(false);
  });
});

describe("inicioUltimaVentana", () => {
  it("dentro del turno 1 es el inicio de ese turno", () => {
    expect(inicioUltimaVentana(new Date("2026-10-20T11:00:00Z"))).toEqual(new Date("2026-10-20T10:45:00Z"));
  });

  it("entre los dos turnos es el inicio del turno 1 de hoy", () => {
    expect(inicioUltimaVentana(new Date("2026-10-20T17:00:00Z"))).toEqual(new Date("2026-10-20T10:45:00Z"));
  });

  it("dentro del turno 2 y después de él es el inicio del turno 2 de hoy", () => {
    expect(inicioUltimaVentana(new Date("2026-10-20T23:00:00Z"))).toEqual(new Date("2026-10-20T22:45:00Z"));
    expect(inicioUltimaVentana(new Date("2026-10-21T02:00:00Z"))).toEqual(new Date("2026-10-20T22:45:00Z"));
  });

  it("antes de las 05:45 es el turno 2 de ayer", () => {
    expect(inicioUltimaVentana(new Date("2026-10-20T10:44:59Z"))).toEqual(new Date("2026-10-19T22:45:00Z"));
  });

  it("en el instante exacto de apertura ya cuenta esa ventana", () => {
    expect(inicioUltimaVentana(new Date("2026-10-20T10:45:00Z"))).toEqual(new Date("2026-10-20T10:45:00Z"));
    expect(inicioUltimaVentana(new Date("2026-10-20T22:45:00Z"))).toEqual(new Date("2026-10-20T22:45:00Z"));
  });
});

// Oleariari: la tarde es una sola ventana ampliada, 16:45–18:30 Bogotá (21:45–23:30 UTC).
describe("ventanas por sede", () => {
  it("OLEARIARI: abre a las 16:45 en el turno 2 hasta las 18:30", () => {
    const ventana = ventanaActual(new Date("2026-10-20T21:45:00Z"), Sede.OLEARIARI);
    expect(ventana?.turno).toBe(2);
    expect(ventana?.inicio).toEqual(new Date("2026-10-20T21:45:00Z"));
    expect(ventana?.fin).toEqual(new Date("2026-10-20T23:30:00Z"));
  });

  it("OLEARIARI: sigue abierta un segundo antes del cierre y cierra a las 18:30 exactas", () => {
    expect(ventanaActual(new Date("2026-10-20T23:29:59Z"), Sede.OLEARIARI)?.turno).toBe(2);
    expect(ventanaActual(new Date("2026-10-20T23:30:00Z"), Sede.OLEARIARI)).toBeNull();
  });

  it("OLEARIARI: antes de las 16:45 está cerrada", () => {
    expect(ventanaActual(new Date("2026-10-20T21:44:59Z"), Sede.OLEARIARI)).toBeNull();
  });

  it("OLEARIARI: la mañana no cambia", () => {
    const ventana = ventanaActual(new Date("2026-10-20T10:45:00Z"), Sede.OLEARIARI);
    expect(ventana?.turno).toBe(1);
    expect(ventana?.fin).toEqual(new Date("2026-10-20T11:30:00Z"));
    expect(ventanaActual(new Date("2026-10-20T11:30:00Z"), Sede.OLEARIARI)).toBeNull();
  });

  it.each([Sede.BOGOTA, null, undefined])("%s: a las 16:45 sigue cerrada y a las 17:45 abierta", (sede) => {
    expect(ventanaActual(new Date("2026-10-20T21:45:00Z"), sede)).toBeNull();
    expect(ventanaActual(new Date("2026-10-20T22:45:00Z"), sede)?.turno).toBe(2);
    expect(estaEnVentana(new Date("2026-10-20T21:45:00Z"), sede)).toBe(false);
  });

  it("estaEnVentana respeta la sede", () => {
    expect(estaEnVentana(new Date("2026-10-20T22:00:00Z"), Sede.OLEARIARI)).toBe(true);
  });

  it("inicioUltimaVentana OLEARIARI: a las 17:00 es el inicio de las 16:45", () => {
    expect(inicioUltimaVentana(new Date("2026-10-20T22:00:00Z"), Sede.OLEARIARI)).toEqual(
      new Date("2026-10-20T21:45:00Z"),
    );
  });

  it("inicioUltimaVentana OLEARIARI: antes de las 5:45 es el inicio de las 16:45 de ayer", () => {
    expect(inicioUltimaVentana(new Date("2026-10-20T10:44:59Z"), Sede.OLEARIARI)).toEqual(
      new Date("2026-10-19T21:45:00Z"),
    );
  });

  it("inicioUltimaVentana sin sede o BOGOTA mantiene las 17:45", () => {
    expect(inicioUltimaVentana(new Date("2026-10-20T22:00:00Z"), Sede.BOGOTA)).toEqual(
      new Date("2026-10-20T10:45:00Z"),
    );
    expect(inicioUltimaVentana(new Date("2026-10-20T23:00:00Z"), null)).toEqual(new Date("2026-10-20T22:45:00Z"));
  });
});
