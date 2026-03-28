import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const now = new Date();
  const slots = await prisma.slot.findMany({
    where: { endAt: { gt: now } },
    orderBy: { startAt: "asc" },
    include: {
      _count: { select: { reservations: true } },
    },
  });

  const data = slots.map((s) => ({
    id: s.id,
    startAt: s.startAt.toISOString(),
    endAt: s.endAt.toISOString(),
    capacity: s.capacity,
    booked: s._count.reservations,
    remaining: Math.max(0, s.capacity - s._count.reservations),
  }));

  return NextResponse.json({ slots: data });
}

const createSchema = z.object({
  startAt: z.string().min(1),
  endAt: z.string().min(1),
  capacity: z.coerce.number().int().min(1).max(50).optional().default(1),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SECRETARY") {
    return NextResponse.json({ error: "권한이 없습니다." }, { status: 403 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }

  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const startAt = new Date(parsed.data.startAt);
  const endAt = new Date(parsed.data.endAt);
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
    return NextResponse.json({ error: "날짜 형식이 올바르지 않습니다." }, { status: 400 });
  }
  if (endAt <= startAt) {
    return NextResponse.json({ error: "종료 시각은 시작 시각보다 이후여야 합니다." }, { status: 400 });
  }

  const slot = await prisma.slot.create({
    data: {
      startAt,
      endAt,
      capacity: parsed.data.capacity,
    },
  });

  return NextResponse.json({
    slot: {
      id: slot.id,
      startAt: slot.startAt.toISOString(),
      endAt: slot.endAt.toISOString(),
      capacity: slot.capacity,
    },
  });
}
