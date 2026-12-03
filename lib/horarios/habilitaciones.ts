import "server-only";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { TipoHabilitacion, type Sede } from "@/generated/prisma/client";
import { ventanaActual, type Ventana } from "@/lib/horarios/ventanas";
import { enVentanaAprobacion } from "@/lib/horarios/plazo-aprobacion";

// Control de horario del recorredor en el servidor (regla de producto
// 2026-10-20): iniciar exige ventana abierta; continuar y enviar exigen haber
// iniciado en la ventana que sigue abierta. Una habilitación RECORREDOR vigente
// de SST salta ambas reglas.

export const MENSAJE_INICIO_FUERA_DE_HORARIO =
  "Fuera del horario de inspección (5:45 a 6:30 a. m. y 5:45 a 6:30 p. m.). Comuníquese con la Administradora SST para que lo habilite.";

const MENSAJE_INICIO_FUERA_DE_HORARIO_OLEARIARI =
  "Fuera del horario de inspección (5:45 a 6:30 a. m. y 4:45 a 6:30 p. m.). Comuníquese con la Administradora SST para que lo habilite.";

/** Mensaje de inicio fuera de horario con las horas reales de la sede (sin sede o Bogotá, el de siempre). */
export function mensajeInicioFueraDeHorario(sede?: Sede | null): string {
  return sede === "OLEARIARI" ? MENSAJE_INICIO_FUERA_DE_HORARIO_OLEARIARI : MENSAJE_INICIO_FUERA_DE_HORARIO;
}

export const MENSAJE_APROBACION_FUERA_DE_PLAZO =
  "Solo puede aprobar o rechazar entre las 5:45 y las 8:00 a. m. o entre las 5:45 y las 8:00 p. m. Comuníquese con la Administradora de SST para habilitar la aprobación.";

export const MENSAJE_CONTINUAR_FUERA_DE_HORARIO =
  "Superó el horario para realizar la inspección. Comuníquese con la Administradora SST para que la habilite y pueda enviarla fuera de horario.";

/** Una inspección sigue en horario si empezó en la ventana abierta ahora. */
export function iniciadaEnLaVentana(ventana: Ventana | null, startedAt: Date): boolean {
  return ventana !== null && startedAt >= ventana.inicio;
}

/** Habilitación vigente (`desde` incluido, `hasta` excluido) del usuario. */
export function habilitacionVigente(usuarioId: string, tipo: TipoHabilitacion, ahora: Date) {
  return prisma.habilitacionHorario.findFirst({
    where: { usuarioId, tipo, desde: { lte: ahora }, hasta: { gt: ahora } },
    orderBy: { hasta: "desc" },
  });
}

/** Fin de la habilitación APROBACION vigente del aprobador, o `null` si no tiene (una consulta por pantalla). */
export async function habilitacionAprobacionHasta(aprobadorId: string, ahora: Date): Promise<Date | null> {
  const habilitacion = await habilitacionVigente(aprobadorId, TipoHabilitacion.APROBACION, ahora);
  return habilitacion?.hasta ?? null;
}

/** Motivo del bloqueo por horario; decide qué mensaje muestra la pantalla de bloqueo. */
export type MotivoBloqueoHorario = "INICIO" | "CONTINUAR" | "APROBACION";

/**
 * Error de negocio por horario. Lleva el mismo mensaje de siempre y un
 * `motivo` tipado para que las pantallas distingan este caso de cualquier otro
 * fallo sin comparar textos.
 */
export class HorarioBloqueadoError extends Error {
  constructor(
    readonly motivo: MotivoBloqueoHorario,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "HorarioBloqueadoError";
  }
}

async function bloquear(params: {
  userId: string;
  entityType: "User" | "Inspection";
  entityId: string;
  accion: string;
  motivo: "INICIO" | "CONTINUAR";
  mensaje: string;
}): Promise<never> {
  const { userId, entityType, entityId, accion, motivo, mensaje } = params;
  await logAudit({
    userId,
    action: "INSPECCION_FUERA_DE_HORARIO_BLOQUEADA",
    entityType,
    entityId,
    metadata: { accion },
  });
  throw new HorarioBloqueadoError(motivo, mensaje);
}

// Predicados sin efectos (no lanzan ni auditan): la regla vive aquí una sola
// vez y la usan tanto los `exigir*` como las pantallas que muestran el bloqueo.

/** Sede actual del trabajador (define su ventana de la tarde); `null` si no tiene o no existe. */
async function sedeDelTrabajador(trabajadorId: string): Promise<Sede | null> {
  const usuario = await prisma.user.findUnique({ where: { id: trabajadorId }, select: { sede: true } });
  return usuario?.sede ?? null;
}

/**
 * Decide si puede iniciar (o descartar) ahora: ventana abierta (según la sede
 * del trabajador) o habilitación RECORREDOR vigente. `sede` solo se pasa si el
 * llamador ya la conoce; si no, se consulta.
 */
export async function puedeIniciarInspeccion(trabajadorId: string, ahora: Date, sede?: Sede | null): Promise<boolean> {
  const sedeTrabajador = sede === undefined ? await sedeDelTrabajador(trabajadorId) : sede;
  if (ventanaActual(ahora, sedeTrabajador) !== null) return true;
  return (await habilitacionVigente(trabajadorId, TipoHabilitacion.RECORREDOR, ahora)) !== null;
}

// `sede` de la inspección es el snapshot de la sede del trabajador al iniciarla;
// opcional: una inspección sin sede (legacy) usa las ventanas de siempre.
async function evaluarContinuar(
  inspection: { workerId: string; startedAt: Date; sede?: Sede | null },
  ahora: Date,
): Promise<{ permitido: boolean; habilitacionId: string | null }> {
  if (iniciadaEnLaVentana(ventanaActual(ahora, inspection.sede), inspection.startedAt)) {
    return { permitido: true, habilitacionId: null };
  }
  const habilitacion = await habilitacionVigente(inspection.workerId, TipoHabilitacion.RECORREDOR, ahora);
  return { permitido: habilitacion !== null, habilitacionId: habilitacion?.id ?? null };
}

/** Decide si la inspección puede continuar: iniciada en la ventana abierta o habilitación RECORREDOR vigente. */
export async function puedeContinuarInspeccion(
  inspection: { workerId: string; startedAt: Date; sede?: Sede | null },
  ahora: Date,
): Promise<boolean> {
  return (await evaluarContinuar(inspection, ahora)).permitido;
}

/** Exige ventana abierta o habilitación vigente para iniciar una inspección. */
export async function exigirHorarioParaIniciar(trabajadorId: string, accion: string, ahora: Date) {
  const sede = await sedeDelTrabajador(trabajadorId);
  if (await puedeIniciarInspeccion(trabajadorId, ahora, sede)) return;
  await bloquear({
    userId: trabajadorId,
    entityType: "User",
    entityId: trabajadorId,
    accion,
    motivo: "INICIO",
    mensaje: mensajeInicioFueraDeHorario(sede),
  });
}

/**
 * Exige ventana abierta (cualquiera) o habilitación vigente para descartar una
 * inspección en proceso. A diferencia de continuar, no importa en qué ventana
 * se inició: descartarla no agrega datos a la inspección.
 */
export async function exigirHorarioParaCancelar(
  inspection: { id: string; workerId: string; sede?: Sede | null },
  accion: string,
  ahora: Date,
) {
  // Descartar es una acción del trabajador: rige la sede de la inspección (snapshot).
  const sede = inspection.sede ?? (await sedeDelTrabajador(inspection.workerId));
  if (await puedeIniciarInspeccion(inspection.workerId, ahora, sede)) return;
  await bloquear({
    userId: inspection.workerId,
    entityType: "Inspection",
    entityId: inspection.id,
    accion,
    motivo: "INICIO",
    mensaje: mensajeInicioFueraDeHorario(sede),
  });
}

/**
 * Exige que la inspección siga en horario (iniciada en la ventana abierta) o
 * que el trabajador tenga una habilitación vigente. Devuelve el id de la
 * habilitación solo cuando fue ella la que permitió la acción.
 */
export async function exigirHorarioParaContinuar(
  inspection: { id: string; workerId: string; startedAt: Date; sede?: Sede | null },
  accion: string,
  ahora: Date,
): Promise<{ habilitacionId: string | null }> {
  const { permitido, habilitacionId } = await evaluarContinuar(inspection, ahora);
  if (permitido) return { habilitacionId };
  return bloquear({
    userId: inspection.workerId,
    entityType: "Inspection",
    entityId: inspection.id,
    accion,
    motivo: "CONTINUAR",
    mensaje: MENSAJE_CONTINUAR_FUERA_DE_HORARIO,
  });
}

/**
 * Exige que haya una ventana de aprobación abierta (5:45 a 8:00 a. m. o p. m.;
 * cualquiera sirve mientras la inspección siga pendiente) o que el aprobador
 * tenga una habilitación APROBACION vigente (aplica a todas sus inspecciones
 * fuera de ventana). Devuelve el id de la habilitación solo cuando fue ella la
 * que permitió la decisión.
 */
export async function exigirPlazoParaDecidir(
  inspection: { id: string },
  etapa: string,
  aprobadorId: string,
  accion: "APROBAR" | "RECHAZAR",
  ahora: Date,
): Promise<{ habilitacionId: string | null }> {
  if (enVentanaAprobacion(ahora)) return { habilitacionId: null };
  const habilitacion = await habilitacionVigente(aprobadorId, TipoHabilitacion.APROBACION, ahora);
  if (habilitacion) return { habilitacionId: habilitacion.id };
  await logAudit({
    userId: aprobadorId,
    action: "APROBACION_FUERA_DE_PLAZO_BLOQUEADA",
    entityType: "Inspection",
    entityId: inspection.id,
    metadata: { accion, etapa },
  });
  throw new HorarioBloqueadoError("APROBACION", MENSAJE_APROBACION_FUERA_DE_PLAZO);
}
