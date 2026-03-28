import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";

function reservationJson(r: {
  id: string;
  department: string;
  attendeeCount: number;
  purpose: string;
  createdAt: Date;
  slot: { id: string; startAt: Date; endAt: Date };
}) {
  return {
    id: r.id,
    department: r.department,
    attendeeCount: r.attendeeCount,
    purpose: r.purpose,
    createdAt: r.createdAt.toISOString(),
    slot: {
      id: r.slot.id,
      startAt: r.slot.startAt.toISOString(),
      endAt: r.slot.endAt.toISOString(),
    },
  };
}

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  if (session.role === "EMPLOYEE") {
    const list = await prisma.reservation.findMany({
      where: { userId: session.userId },
      orderBy: { createdAt: "desc" },
      include: {
        slot: true,
      },
    });
    return NextResponse.json({
      reservations: list.map((r) => reservationJson(r)),
    });
  }

  if (session.role === "SECRETARY") {
    const list = await prisma.reservation.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        slot: true,
        user: { select: { id: true, email: true, name: true } },
      },
    });
    return NextResponse.json({
      reservations: list.map((r) => ({
        ...reservationJson(r),
        user: r.user,
      })),
    });
  }

  return NextResponse.json({ error: "권한이 없습니다." }, { status: 403 });
}

const createSchema = z.object({
  slotId: z.string().min(1),
  department: z.string().trim().min(1, "부서를 입력해 주세요.").max(100),
  attendeeCount: z.coerce.number().int().min(1, "인원은 1명 이상이어야 합니다.").max(999),
  purpose: z.string().trim().min(1, "목적을 입력해 주세요.").max(500),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "EMPLOYEE") {
    return NextResponse.json({ error: "직원만 예약할 수 있습니다." }, { status: 403 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }

  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    const fe = parsed.error.flatten();
    const first =
      fe.fieldErrors.department?.[0] ||
      fe.fieldErrors.attendeeCount?.[0] ||
      fe.fieldErrors.purpose?.[0] ||
      fe.formErrors[0];
    return NextResponse.json(
      { error: first || "입력값을 확인해 주세요.", fields: fe.fieldErrors },
      { status: 400 },
    );
  }

  const now = new Date();

  try {
    const reservation = await prisma.$transaction(async (tx) => {
      const slot = await tx.slot.findUnique({
        where: { id: parsed.data.slotId },
        include: { _count: { select: { reservations: true } } },
      });

      if (!slot || slot.endAt <= now) {
        throw new Error("SLOT_INVALID");
      }

      const dup = await tx.reservation.findFirst({
        where: { slotId: slot.id, userId: session.userId },
      });
      if (dup) {
        throw new Error("DUP");
      }

      if (slot._count.reservations >= slot.capacity) {
        throw new Error("FULL");
      }

      return tx.reservation.create({
        data: {
          slotId: slot.id,
          userId: session.userId,
          department: parsed.data.department,
          attendeeCount: parsed.data.attendeeCount,
          purpose: parsed.data.purpose,
        },
        include: { slot: true },
      });
    });

    return NextResponse.json({
      reservation: {
        id: reservation.id,
        slot: {
          id: reservation.slot.id,
          startAt: reservation.slot.startAt.toISOString(),
          endAt: reservation.slot.endAt.toISOString(),
        },
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (msg === "SLOT_INVALID") {
      return NextResponse.json({ error: "예약할 수 없는 일정입니다." }, { status: 400 });
    }
    if (msg === "DUP") {
      return NextResponse.json({ error: "이미 해당 일정에 예약되어 있습니다." }, { status: 409 });
    }
    if (msg === "FULL") {
      return NextResponse.json({ error: "마감된 일정입니다." }, { status: 409 });
    }
    throw e;
  }
}
