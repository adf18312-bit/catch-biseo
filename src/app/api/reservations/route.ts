import { NextResponse } from "next/server";
import { Branch, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import {
  seoulDayBoundsFromDateKey,
  validateEmployeeBookingDateKey,
} from "@/lib/seoul-time";

function reservationJson(r: {
  id: string;
  department: string;
  attendeeCount: number;
  purpose: string;
  createdAt: Date;
  slot: { id: string; branch: Branch; startAt: Date; endAt: Date; capacity: number };
}) {
  return {
    id: r.id,
    department: r.department,
    attendeeCount: r.attendeeCount,
    purpose: r.purpose,
    createdAt: r.createdAt.toISOString(),
    branch: r.slot.branch,
    slot: {
      id: r.slot.id,
      branch: r.slot.branch,
      startAt: r.slot.startAt.toISOString(),
      endAt: r.slot.endAt.toISOString(),
      capacity: r.slot.capacity,
    },
  };
}

/** 같은 slotId 안에서 예약 생성 순(1부터). id로 동시각 타이브레이크 */
async function buildSlotQueueMaps(slotIds: string[]) {
  const unique = [...new Set(slotIds)];
  const positionByReservationId = new Map<string, number>();
  const bookedCountBySlotId = new Map<string, number>();
  if (unique.length === 0) {
    return { positionByReservationId, bookedCountBySlotId };
  }
  const rows = await prisma.reservation.findMany({
    where: { slotId: { in: unique } },
    select: { id: true, slotId: true, createdAt: true },
  });
  const bySlot = new Map<string, typeof rows>();
  for (const r of rows) {
    const arr = bySlot.get(r.slotId) ?? [];
    arr.push(r);
    bySlot.set(r.slotId, arr);
  }
  for (const [slotId, arr] of bySlot) {
    bookedCountBySlotId.set(slotId, arr.length);
    const sorted = [...arr].sort((a, b) => {
      const t = a.createdAt.getTime() - b.createdAt.getTime();
      if (t !== 0) return t;
      return a.id.localeCompare(b.id);
    });
    sorted.forEach((r, i) => positionByReservationId.set(r.id, i + 1));
  }
  return { positionByReservationId, bookedCountBySlotId };
}

async function queuePositionForReservation(slotId: string, reservationId: string) {
  const rows = await prisma.reservation.findMany({
    where: { slotId },
    select: { id: true, createdAt: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const idx = rows.findIndex((r) => r.id === reservationId);
  return idx >= 0 ? idx + 1 : 1;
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
    const { positionByReservationId, bookedCountBySlotId } = await buildSlotQueueMaps(
      list.map((r) => r.slotId),
    );
    return NextResponse.json({
      reservations: list.map((r) => {
        const base = reservationJson(r);
        return {
          ...base,
          queuePosition: positionByReservationId.get(r.id) ?? 1,
          slotBookedCount: bookedCountBySlotId.get(r.slotId) ?? 1,
        };
      }),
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

const createSchema = z
  .object({
    branch: z.nativeEnum(Branch),
    slotId: z.string().optional(),
    date: z.string().optional(),
    department: z.string().trim().min(1, "부서를 입력해 주세요.").max(100),
    attendeeCount: z.coerce.number().int().min(1, "인원은 1명 이상이어야 합니다.").max(999),
    purpose: z.string().trim().min(1, "목적을 입력해 주세요.").max(500),
  })
  .superRefine((val, ctx) => {
    const id = val.slotId?.trim() ?? "";
    const hasId = id.length > 0;
    const dk = val.date?.trim() ?? "";
    const hasDate = dk.length > 0;
    if (hasId === hasDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "기존 일정은 slotId만, 날짜로 예약할 때는 date(YYYY-MM-DD)만 보내 주세요.",
        path: ["slotId"],
      });
    }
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
      fe.fieldErrors.branch?.[0] ||
      fe.fieldErrors.slotId?.[0] ||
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
  const dept = parsed.data.department;
  const attendeeCount = parsed.data.attendeeCount;
  const purpose = parsed.data.purpose;
  const reqBranch = parsed.data.branch;

  async function findOrCreateOpenSlot(
    tx: Prisma.TransactionClient,
    startAt: Date,
    endAt: Date,
    branch: Branch,
  ) {
    const found = await tx.slot.findFirst({
      where: { startAt, endAt, branch },
      include: { _count: { select: { reservations: true } } },
    });
    if (found) return found;
    try {
      return await tx.slot.create({
        data: { branch, startAt, endAt, capacity: 1 },
        include: { _count: { select: { reservations: true } } },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        const again = await tx.slot.findFirst({
          where: { startAt, endAt, branch },
          include: { _count: { select: { reservations: true } } },
        });
        if (again) return again;
      }
      throw e;
    }
  }

  try {
    const reservation = await prisma.$transaction(async (tx) => {
      let slot: {
        id: string;
        startAt: Date;
        endAt: Date;
        capacity: number;
        _count: { reservations: number };
      };

      const id = parsed.data.slotId?.trim() ?? "";
      if (id.length > 0) {
        const found = await tx.slot.findUnique({
          where: { id },
          include: { _count: { select: { reservations: true } } },
        });
        if (!found || found.endAt <= now) {
          throw new Error("SLOT_INVALID");
        }
        if (found.branch !== reqBranch) {
          throw new Error("BRANCH_MISMATCH");
        }
        slot = found;
      } else {
        const dateKey = parsed.data.date!.trim();
        const bad = validateEmployeeBookingDateKey(dateKey, now);
        if (bad) {
          throw new Error(`OPEN_WINDOW:${bad}`);
        }
        const bounds = seoulDayBoundsFromDateKey(dateKey);
        if (!bounds) {
          throw new Error("OPEN_WINDOW:날짜 형식이 올바르지 않습니다.");
        }
        slot = await findOrCreateOpenSlot(tx, bounds.startAt, bounds.endAt, reqBranch);
        if (slot.endAt <= now) {
          throw new Error("SLOT_INVALID");
        }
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
          department: dept,
          attendeeCount,
          purpose,
        },
        include: { slot: true },
      });
    });

    const [queuePosition, slotBookedCount] = await Promise.all([
      queuePositionForReservation(reservation.slotId, reservation.id),
      prisma.reservation.count({ where: { slotId: reservation.slotId } }),
    ]);

    return NextResponse.json({
      reservation: {
        id: reservation.id,
        queuePosition,
        slotBookedCount,
        slot: {
          id: reservation.slot.id,
          branch: reservation.slot.branch,
          startAt: reservation.slot.startAt.toISOString(),
          endAt: reservation.slot.endAt.toISOString(),
          capacity: reservation.slot.capacity,
        },
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (msg.startsWith("OPEN_WINDOW:")) {
      return NextResponse.json({ error: msg.slice("OPEN_WINDOW:".length) }, { status: 400 });
    }
    if (msg === "SLOT_INVALID") {
      return NextResponse.json({ error: "예약할 수 없는 일정입니다." }, { status: 400 });
    }
    if (msg === "BRANCH_MISMATCH") {
      return NextResponse.json({ error: "선택한 본부와 일정의 본부가 일치하지 않습니다." }, { status: 400 });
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
