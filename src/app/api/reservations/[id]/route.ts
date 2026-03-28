import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: Params) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const { id } = await context.params;

  if (session.role === "EMPLOYEE") {
    const r = await prisma.reservation.findFirst({
      where: { id, userId: session.userId },
    });
    if (!r) {
      return NextResponse.json({ error: "예약을 찾을 수 없습니다." }, { status: 404 });
    }
    await prisma.reservation.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  }

  if (session.role === "SECRETARY") {
    const r = await prisma.reservation.findUnique({ where: { id } });
    if (!r) {
      return NextResponse.json({ error: "예약을 찾을 수 없습니다." }, { status: 404 });
    }
    await prisma.reservation.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "권한이 없습니다." }, { status: 403 });
}
