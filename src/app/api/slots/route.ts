import { NextResponse } from "next/server";
import { Branch, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { parseBranchQuery } from "@/lib/branch";
import {
  isSeoulWeekdayMonFri,
  nextSeoulDateKey,
  seoulDateKey,
  seoulDateKeyFromInstant,
  seoulDayBoundsFromDateKey,
  validateSecretaryDayDateKey,
} from "@/lib/seoul-time";

type SlotRowJson = {
  id: string;
  branch: Branch;
  isVirtual?: boolean;
  startAt: string;
  endAt: string;
  capacity: number;
  booked: number;
  remaining: number;
};

/** 비서가 안 열어도 직원이 날짜 예약으로 들어올 수 있는 평일(서울) — DB 슬롯이 없을 때만 */
function virtualOpenDaySlotsForEmployee(branch: Branch, now: Date, dbSlots: { startAt: Date }[]): SlotRowJson[] {
  const realKeys = new Set(dbSlots.map((s) => seoulDateKeyFromInstant(s.startAt)));
  const out: SlotRowJson[] = [];
  let k = seoulDateKey(now);
  for (let i = 0; i < 366; i++) {
    const bounds = seoulDayBoundsFromDateKey(k);
    if (!bounds) break;
    if (bounds.endAt > now && isSeoulWeekdayMonFri(bounds.startAt) && !realKeys.has(k)) {
      out.push({
        id: `__open__:${branch}:${k}`,
        branch,
        isVirtual: true,
        startAt: bounds.startAt.toISOString(),
        endAt: bounds.endAt.toISOString(),
        capacity: 1,
        booked: 0,
        remaining: 1,
      });
    }
    const nk = nextSeoulDateKey(k);
    if (!nk) break;
    k = nk;
  }
  return out;
}

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const branchParam = parseBranchQuery(searchParams.get("branch"));
  if (!branchParam) {
    return NextResponse.json({ error: "branch 쿼리가 필요합니다. (예: ?branch=SEOUL)" }, { status: 400 });
  }

  const now = new Date();
  const slots = await prisma.slot.findMany({
    where: { endAt: { gt: now }, branch: branchParam },
    orderBy: { startAt: "asc" },
    include: {
      _count: { select: { reservations: true } },
    },
  });

  const data: SlotRowJson[] = slots.map((s) => ({
    id: s.id,
    branch: s.branch,
    startAt: s.startAt.toISOString(),
    endAt: s.endAt.toISOString(),
    capacity: s.capacity,
    booked: s._count.reservations,
    remaining: Math.max(0, s.capacity - s._count.reservations),
  }));

  if (session.role === "EMPLOYEE") {
    const extra = virtualOpenDaySlotsForEmployee(branchParam, now, slots);
    const merged = [...data, ...extra].sort((a, b) => a.startAt.localeCompare(b.startAt));
    return NextResponse.json({ slots: merged });
  }

  return NextResponse.json({ slots: data });
}

const createSchema = z.object({
  date: z.string().trim().min(1),
  branch: z.nativeEnum(Branch),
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

  const dateKey = parsed.data.date.trim();
  const now = new Date();
  const bad = validateSecretaryDayDateKey(dateKey, now);
  if (bad) {
    return NextResponse.json({ error: bad }, { status: 400 });
  }

  const bounds = seoulDayBoundsFromDateKey(dateKey);
  if (!bounds) {
    return NextResponse.json({ error: "날짜 형식이 올바르지 않습니다." }, { status: 400 });
  }

  try {
    const slot = await prisma.slot.create({
      data: {
        branch: parsed.data.branch,
        startAt: bounds.startAt,
        endAt: bounds.endAt,
        capacity: parsed.data.capacity,
      },
    });

    return NextResponse.json({
      slot: {
        id: slot.id,
        branch: slot.branch,
        startAt: slot.startAt.toISOString(),
        endAt: slot.endAt.toISOString(),
        capacity: slot.capacity,
      },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json({ error: "이 본부·날짜에 이미 등록된 일정이 있습니다." }, { status: 409 });
    }
    throw e;
  }
}
