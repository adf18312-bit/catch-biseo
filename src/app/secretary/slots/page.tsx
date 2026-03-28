"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MonthCalendar } from "@/components/month-calendar";
import {
  EMPLOYEE_BOOKING_FIRST_HOUR,
  EMPLOYEE_BOOKING_LAST_START_HOUR,
  localDateKey,
  pad2,
  slotMatchesLocalHour,
  startOfMonth,
} from "@/lib/calendar";

type SlotRow = {
  id: string;
  startAt: string;
  endAt: string;
  capacity: number;
  booked: number;
  remaining: number;
};

function hourRangeLabel(startHour: number) {
  return `${pad2(startHour)}:00 – ${pad2(startHour + 1)}:00`;
}

function formatRange(startIso: string, endIso: string) {
  const s = new Date(startIso);
  const e = new Date(endIso);
  const opt: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  };
  return `${s.toLocaleString("ko-KR", opt)} — ${e.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}`;
}

const BOOKING_HOURS = Array.from(
  { length: EMPLOYEE_BOOKING_LAST_START_HOUR - EMPLOYEE_BOOKING_FIRST_HOUR + 1 },
  (_, i) => EMPLOYEE_BOOKING_FIRST_HOUR + i,
);

const SLOT_CAPACITY = 1;

export default function SecretarySlotsPage() {
  const [slots, setSlots] = useState<SlotRow[]>([]);
  const [cursorMonth, setCursorMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState<Date | null>(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const slotsByDay = useMemo(() => {
    const map = new Map<string, SlotRow[]>();
    for (const s of slots) {
      const key = localDateKey(new Date(s.startAt));
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
    }
    return map;
  }, [slots]);

  const selectedKey = selectedDate ? localDateKey(selectedDate) : null;
  const daySlots = selectedKey ? (slotsByDay.get(selectedKey) ?? []) : [];

  const { hourCells, otherDaySlots } = useMemo(() => {
    if (!selectedDate) {
      return { hourCells: [] as { hour: number; slot: SlotRow | null }[], otherDaySlots: [] as SlotRow[] };
    }
    const day = selectedDate;
    const hourCellsInner = BOOKING_HOURS.map((hour) => {
      const slot = daySlots.find((s) => slotMatchesLocalHour(s, day, hour)) ?? null;
      return { hour, slot };
    });
    const matched = new Set(
      hourCellsInner.map((c) => c.slot?.id).filter((id): id is string => Boolean(id)),
    );
    const other = daySlots.filter((s) => !matched.has(s.id));
    return { hourCells: hourCellsInner, otherDaySlots: other };
  }, [selectedDate, daySlots]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/slots");
      if (!res.ok) {
        setError("일정을 불러오지 못했습니다.");
        return;
      }
      const data = (await res.json()) as { slots: SlotRow[] };
      setSlots(data.slots);
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function selectDay(date: Date) {
    const normalized = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    setSelectedDate(normalized);
    setCursorMonth(new Date(date.getFullYear(), date.getMonth(), 1));
  }

  function goPrevMonth() {
    const cy = cursorMonth.getFullYear();
    const cm = cursorMonth.getMonth();
    setCursorMonth(new Date(cy, cm - 1, 1));
  }

  function goNextMonth() {
    const cy = cursorMonth.getFullYear();
    const cm = cursorMonth.getMonth();
    setCursorMonth(new Date(cy, cm + 1, 1));
  }

  function goThisMonth() {
    const n = new Date();
    setCursorMonth(startOfMonth(n));
    selectDay(n);
  }

  async function postOneHourSlotRequest(
    day: Date,
    hour: number,
  ): Promise<{ ok: boolean; message?: string }> {
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, 0, 0, 0);
    const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour + 1, 0, 0, 0);
    try {
      const res = await fetch("/api/slots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startAt: start.toISOString(),
          endAt: end.toISOString(),
          capacity: SLOT_CAPACITY,
        }),
      });
      const data = (await res.json()) as { error?: unknown };
      if (!res.ok) {
        return {
          ok: false,
          message: typeof data.error === "string" ? data.error : "추가에 실패했습니다.",
        };
      }
      return { ok: true };
    } catch {
      return { ok: false, message: "네트워크 오류가 발생했습니다." };
    }
  }

  async function addOneHourSlot(hour: number) {
    if (!selectedDate || saving) return;
    setSaving(true);
    setError(null);
    try {
      const r = await postOneHourSlotRequest(selectedDate, hour);
      if (!r.ok) {
        setError(r.message ?? "추가에 실패했습니다.");
        return;
      }
      await load();
    } finally {
      setSaving(false);
    }
  }

  /** 전체 선택: 9–18시 구간에서 비어 있는 1시간 칸을 모두 연다 */
  async function handleSelectAll() {
    if (!selectedDate || saving) return;
    const emptyHours = hourCells.filter((c) => !c.slot).map((c) => c.hour);
    if (emptyHours.length === 0) {
      setError("열 수 있는 빈 칸이 없습니다.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      for (const h of emptyHours) {
        const r = await postOneHourSlotRequest(selectedDate, h);
        if (!r.ok) {
          setError(r.message ?? "일부 시간 추가에 실패했습니다.");
          break;
        }
      }
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function deleteSlotRequest(id: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/slots/${id}`, { method: "DELETE" });
      return res.ok;
    } catch {
      return false;
    }
  }

  async function deleteSlotById(id: string) {
    setSaving(true);
    setError(null);
    try {
      const ok = await deleteSlotRequest(id);
      if (!ok) {
        setError("삭제에 실패했습니다.");
        return;
      }
      await load();
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setSaving(false);
    }
  }

  /** 전체 해제: 9–18시 1시간 단위로 열린 일정을 모두 삭제한다 */
  async function handleDeselectAll() {
    if (!selectedDate || saving) return;
    const opened = hourCells.map((c) => c.slot).filter((s): s is SlotRow => Boolean(s));
    if (opened.length === 0) {
      setError("해제할 1시간 일정이 없습니다.");
      return;
    }
    if (
      !confirm(
        `9:00–18:00 구간의 1시간 일정 ${opened.length}개를 모두 해제(삭제)할까요? 연결된 예약도 함께 삭제됩니다.`,
      )
    ) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      for (const s of opened) {
        const ok = await deleteSlotRequest(s.id);
        if (!ok) {
          setError("일부 일정 해제에 실패했습니다.");
          break;
        }
      }
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function onHourCellClick(slot: SlotRow | null, hour: number) {
    if (saving || !selectedDate) return;
    if (slot) {
      if (!confirm("이 시간대 일정을 삭제할까요? 연결된 예약도 함께 삭제됩니다.")) {
        return;
      }
      await deleteSlotById(slot.id);
      return;
    }
    await addOneHourSlot(hour);
  }

  async function removeOtherSlot(id: string) {
    if (!confirm("이 일정을 삭제할까요? 연결된 예약도 함께 삭제됩니다.")) return;
    await deleteSlotById(id);
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-xl font-bold text-slate-900">일정 관리</h1>
        <p className="mt-1 text-sm text-slate-600">
          달력에서 날짜를 고르면 <span className="font-medium">9:00–18:00</span> 구간을{" "}
          <span className="font-medium">1시간 단위 칸</span>으로 열고 닫을 수 있습니다. 우측 상단의{" "}
          <span className="font-medium">전체 선택</span>·<span className="font-medium">전체 해제</span>로 빈 칸을
          한꺼번에 열거나, 연 1시간 일정을 한꺼번에 닫을 수 있습니다.
        </p>
      </div>

      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <MonthCalendar
          cursorMonth={cursorMonth}
          onPrevMonth={goPrevMonth}
          onNextMonth={goNextMonth}
          onToday={goThisMonth}
          selectedDate={selectedDate}
          onSelectDate={selectDay}
          getDayBadgeCount={(key) => slotsByDay.get(key)?.length ?? 0}
          loading={loading}
        />

        <div className="min-w-0 flex-1 space-y-6">
          {selectedDate ? (
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-semibold text-slate-900">
                {selectedDate.toLocaleDateString("ko-KR", {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                  weekday: "long",
                })}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                빈 칸: 클릭하면 열립니다. 파란 칸: 클릭하면 삭제됩니다.
              </p>

              {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}

              <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
                <h3 className="text-sm font-semibold text-slate-800">
                  시간 (9:00 – 18:00, 1시간 단위)
                </h3>
                <div className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    disabled={saving || loading}
                    onClick={() => void handleSelectAll()}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-50"
                  >
                    전체 선택
                  </button>
                  <button
                    type="button"
                    disabled={saving || loading}
                    onClick={() => void handleDeselectAll()}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-50"
                  >
                    전체 해제
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {hourCells.map(({ hour, slot }) => {
                  const label = hourRangeLabel(hour);
                  if (!slot) {
                    return (
                      <button
                        key={hour}
                        type="button"
                        disabled={saving || loading}
                        onClick={() => void onHourCellClick(null, hour)}
                        className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-left text-sm text-slate-600 transition hover:border-blue-300 hover:bg-blue-50/50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <p className="font-medium tabular-nums text-slate-800">{label}</p>
                        <p className="mt-1 text-xs text-slate-500">눌러 열기</p>
                      </button>
                    );
                  }
                  return (
                    <button
                      key={hour}
                      type="button"
                      disabled={saving}
                      onClick={() => void onHourCellClick(slot, hour)}
                      className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-3 text-left text-sm transition hover:bg-blue-100 disabled:cursor-wait disabled:opacity-60"
                    >
                      <p className="font-medium tabular-nums text-blue-950">{label}</p>
                      <p className="mt-1 text-xs text-blue-900/80">
                        예약 {slot.booked}/{slot.capacity} · 눌러 삭제
                      </p>
                    </button>
                  );
                })}
              </div>

              {otherDaySlots.length > 0 ? (
                <div className="mt-6 border-t border-slate-100 pt-4">
                  <h3 className="text-sm font-semibold text-slate-800">기타 일정 (1시간 단위 아님)</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    위 칸에 들어가지 않는 구간은 여기서 삭제할 수 있습니다.
                  </p>
                  <ul className="mt-3 flex flex-col gap-2">
                    {otherDaySlots.map((s) => (
                      <li
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm"
                      >
                        <div>
                          <p className="font-medium text-slate-800">{formatRange(s.startAt, s.endAt)}</p>
                          <p className="text-xs text-slate-500">
                            예약 {s.booked}/{s.capacity}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void removeOtherSlot(s.id)}
                          className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
                        >
                          삭제
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : (
            <p className="text-sm text-slate-500">달력에서 날짜를 선택해 주세요.</p>
          )}
        </div>
      </div>
    </div>
  );
}
