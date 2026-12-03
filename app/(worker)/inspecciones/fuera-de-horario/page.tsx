import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/config";
import { prisma } from "@/lib/prisma";
import { PantallaBloqueoHorario } from "@/app/_components/PantallaBloqueoHorario";

// Destino de `iniciarAction` / `cancelarAction` cuando la regla de horario las
// bloquea (ver app/(worker)/inspecciones/page.tsx). Solo informa; la regla la
// sigue aplicando el servidor en cada acción.
export default async function FueraDeHorarioPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }
  // Las horas que cita el texto dependen de la sede del trabajador.
  const usuario = await prisma.user.findUnique({ where: { id: session.user.id }, select: { sede: true } });
  return <PantallaBloqueoHorario motivo="INICIO" sede={usuario?.sede} href="/inspecciones" />;
}
