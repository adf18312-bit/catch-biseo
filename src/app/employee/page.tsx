"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BranchTabs } from "@/components/branch-tabs";
import { MonthCalendar } from "@/components/month-calendar";
import { localDateKey, startOfMonth } from "@/lib/calendar";
import {
  DEFAULT_BRANCH,
  type BranchValue,
  branchLabel,
  isBranchValue,
} from "@/lib/branch";
import { formatSlotLabelKo, seoulDateKeyFromInstant } from "@/lib/seoul-time";

const EMPLOYEE_BRANCH_STORAGE = "catch-bonbujang-employee-branch";

type SlotRow = {
  id: string;
  branch: string;
  isVirtual?: boolean;
  startAt: string;
  endAt: string;
  capacity: number;
  booked: number;
  remaining: number;
};

type BookingForm = {
  department: string;
  attendeeCount: string;
  purpose: string;
};

type ReservationRow = {
  id: string;
  branch: string;
  department: string;
  attendeeCount: number;
  purpose: string;
  createdAt: string;
  queuePosition: number;
  slotBookedCount: number;
  slot: { id: string; branch: string; startAt: string; endAt: string; capacity: number };
};

function emptyBookingForm(): BookingForm {
  return { department: "", attendeeCount: "", purpose: "" };
}

/** 누락·오류 항목 라벨만 순서대로 모은다. */
function missingBookingLabels(f: BookingForm): string[] {
  const labels: string[] = [];
  if (!f.department.trim()) labels.push("부서");
  const n = parseInt(f.attendeeCount, 10);
  if (!Number.isFinite(n) || n < 1) labels.push("인원");
  if (!f.purpose.trim()) labels.push("목적");
  return labels;
}

function bookingValidationHint(f: BookingForm): string | null {
  const missing = missingBookingLabels(f);
  if (missing.length === 0) return null;
  return `누락된 항목을 입력해 주세요: ${missing.join(", ")}.`;
}

function BookingFields({
  value,
  onChange,
  hint,
}: {
  value: BookingForm;
  onChange: (next: BookingForm) => void;
  hint?: string | null;
}) {
  const baseInput =
    "mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-900";
  const labelCls = "block text-xs font-medium text-slate-600";

  return (
    <div className="mt-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <label className={labelCls}>
          부서
          <input
            value={value.department}
            onChange={(e) => onChange({ ...value, department: e.target.value })}
            className={baseInput}
            placeholder="예: 기획본부"
            maxLength={100}
            autoComplete="organization"
          />
        </label>
        <label className={labelCls}>
          인원
          <input
            type="number"
            min={1}
            max={999}
            value={value.attendeeCount}
            onChange={(e) => onChange({ ...value, attendeeCount: e.target.value })}
            className={baseInput}
            placeholder="명"
          />
        </label>
        <label className={labelCls}>
          목적
          <input
            value={value.purpose}
            onChange={(e) => onChange({ ...value, purpose: e.target.value })}
            className={baseInput}
            placeholder="미팅 목적"
            maxLength={500}
          />
        </label>
      </div>
      {hint ? (
        <p className="mt-2 text-xs font-medium leading-snug text-red-600" role="alert">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export default function EmployeeHomePage() {
  const [slots, setSlots] = useState<SlotRow[]>([]);
  const [reservations, setReservations] = useState<ReservationRow[]>([]);
  const [formBySlot, setFormBySlot] = useState<Record<string, BookingForm>>({});
  const [bookingFieldHintBySlot, setBookingFieldHintBySlot] = useState<Record<string, string>>({});
  const [selectedBranch, setSelectedBranch] = useState<BranchValue>(DEFAULT_BRANCH);
  const [branchReady, setBranchReady] = useState(false);
  const [fetching, setFetching] = useState(false);
  const loading = !branchReady || fetching;
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [bookingId, setBookingId] = useState<string | null>(null);

  const [openBooking, setOpenBooking] = useState<BookingForm>(() => emptyBookingForm());
  const [openBookingHint, setOpenBookingHint] = useState<string | null>(null);
  const [openBookingLoading, setOpenBookingLoading] = useState(false);

  const [cursorMonth, setCursorMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  });

  const slotsByDay = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of slots) {
      const key = seoulDateKeyFromInstant(s.startAt);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [slots]);

  const visibleSlots = useMemo(() => {
    const key = localDateKey(selectedDate);
    return slots
      .filter((s) => seoulDateKeyFromInstant(s.startAt) === key)
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  }, [slots, selectedDate]);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(EMPLOYEE_BRANCH_STORAGE);
      if (raw && isBranchValue(raw)) {
        setSelectedBranch(raw);
      }
    } catch {
      /* ignore */
    }
    setBranchReady(true);
  }, []);

  useEffect(() => {
    if (!branchReady) return;
    try {
      sessionStorage.setItem(EMPLOYEE_BRANCH_STORAGE, selectedBranch);
    } catch {
      /* ignore */
    }
  }, [branchReady, selectedBranch]);

  const load = useCallback(async () => {
    if (!branchReady) return;
    setFetching(true);
    setError(null);
    try {
      const [sRes, rRes] = await Promise.all([
        fetch(`/api/slots?branch=${encodeURIComponent(selectedBranch)}`),
        fetch("/api/reservations"),
      ]);
      if (!sRes.ok || !rRes.ok) {
        setError("목록을 불러오지 못했습니다.");
        return;
      }
      const sJson = (await sRes.json()) as { slots: SlotRow[] };
      const rJson = (await rRes.json()) as { reservations: ReservationRow[] };
      setSlots(sJson.slots);
      setReservations(rJson.reservations);
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setFetching(false);
    }
  }, [branchReady, selectedBranch]);

  useEffect(() => {
    void load();
  }, [load]);

  const branchReservations = useMemo(
    () => reservations.filter((r) => r.branch === selectedBranch),
    [reservations, selectedBranch],
  );

  const mySlotIds = new Set(branchReservations.map((r) => r.slot.id));

  function getForm(slotId: string): BookingForm {
    return formBySlot[slotId] ?? emptyBookingForm();
  }

  function setForm(slotId: string, next: BookingForm) {
    setFormBySlot((prev) => ({ ...prev, [slotId]: next }));
    setBookingFieldHintBySlot((prev) => {
      if (!(slotId in prev)) return prev;
      const next = { ...prev };
      delete next[slotId];
      return next;
    });
  }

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

  async function bookOpenSlot() {
    const hint = bookingValidationHint(openBooking);
    if (hint) {
      setOpenBookingHint(hint);
      return;
    }
    setOpenBookingLoading(true);
    setOpenBookingHint(null);
    setError(null);
    setSuccessMessage(null);
    const attendeeCount = parseInt(openBooking.attendeeCount, 10);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branch: selectedBranch,
          date: localDateKey(selectedDate),
          department: openBooking.department.trim(),
          attendeeCount,
          purpose: openBooking.purpose.trim(),
        }),
      });
      let data: {
        error?: string;
        reservation?: {
          queuePosition: number;
          slotBookedCount: number;
          slot: { capacity: number; branch?: string };
        };
      };
      try {
        data = (await res.json()) as typeof data;
      } catch {
        setError("서버 응답을 처리하지 못했습니다.");
        return;
      }
      if (!res.ok) {
        setError(data.error || "예약에 실패했습니다.");
        return;
      }
      const q = data.reservation;
      if (q) {
        setSuccessMessage(
          `예약이 완료되었습니다. 내 순번은 ${q.queuePosition}번째입니다. (같은 일정 ${q.slotBookedCount}명 · 정원 ${q.slot.capacity}명)`,
        );
      } else {
        setSuccessMessage("예약이 완료되었습니다.");
      }
      setOpenBooking(emptyBookingForm());
      await load();
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setOpenBookingLoading(false);
    }
  }

  async function book(slotId: string) {
    const f = getForm(slotId);
    const hint = bookingValidationHint(f);
    if (hint) {
      setBookingFieldHintBySlot((prev) => ({ ...prev, [slotId]: hint }));
      return;
    }

    setBookingId(slotId);
    setError(null);
    setSuccessMessage(null);
    setBookingFieldHintBySlot((prev) => {
      if (!(slotId in prev)) return prev;
      const next = { ...prev };
      delete next[slotId];
      return next;
    });
    const attendeeCount = parseInt(f.attendeeCount, 10);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branch: selectedBranch,
          slotId,
          department: f.department.trim(),
          attendeeCount,
          purpose: f.purpose.trim(),
        }),
      });
      let data: {
        error?: string;
        reservation?: {
          queuePosition: number;
          slotBookedCount: number;
          slot: { capacity: number; branch?: string };
        };
      };
      try {
        data = (await res.json()) as typeof data;
      } catch {
        setError("서버 응답을 처리하지 못했습니다.");
        return;
      }
      if (!res.ok) {
        setError(data.error || "예약에 실패했습니다.");
        return;
      }
      const q = data.reservation;
      if (q) {
        setSuccessMessage(
          `예약이 완료되었습니다. 내 순번은 ${q.queuePosition}번째입니다. (같은 일정 ${q.slotBookedCount}명 · 정원 ${q.slot.capacity}명)`,
        );
      } else {
        setSuccessMessage("예약이 완료되었습니다.");
      }
      setForm(slotId, emptyBookingForm());
      await load();
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setBookingId(null);
    }
  }

  async function cancelReservation(id: string) {
    if (!confirm("예약을 취소할까요?")) return;
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`/api/reservations/${id}`, { method: "DELETE" });
      if (!res.ok) {
        setError("취소에 실패했습니다.");
        return;
      }
      await load();
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    }
  }

  function renderSlotRow(slot: SlotRow) {
    if (slot.isVirtual) {
      return (
        <li
          key={slot.id}
          className="rounded-xl border border-dashed border-emerald-200 bg-emerald-50/50 p-4 shadow-sm"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">자동 열림</p>
          <p className="mt-1 font-medium text-slate-900">{formatSlotLabelKo(slot.startAt, slot.endAt)}</p>
          <p className="mt-2 text-xs leading-relaxed text-emerald-900/90">
            비서 일정 없이도 예약 가능한 날입니다. 위 「이 날짜로 예약」에 부서·인원·목적을 입력해 신청하면 됩니다.
          </p>
        </li>
      );
    }

    const mine = mySlotIds.has(slot.id);
    const full = slot.remaining <= 0;
    return (
      <li
        key={slot.id}
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-medium text-slate-900">{formatSlotLabelKo(slot.startAt, slot.endAt)}</p>
            <p className="mt-1 text-xs text-slate-500">
              남은 인원 {slot.remaining} / 정원 {slot.capacity}
            </p>
          </div>
          {mine ? (
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
              내 예약
            </span>
          ) : full ? (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              마감
            </span>
          ) : (
            <button
              type="button"
              disabled={bookingId === slot.id}
              onClick={() => void book(slot.id)}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {bookingId === slot.id ? "예약 중…" : "예약하기"}
            </button>
          )}
        </div>
        {!mine && !full ? (
          <BookingFields
            value={getForm(slot.id)}
            onChange={(next) => setForm(slot.id, next)}
            hint={bookingFieldHintBySlot[slot.id] ?? null}
          />
        ) : null}
      </li>
    );
  }

  return (
    <div className="flex flex-col gap-10">
      <div>
        <h2 className="text-sm font-semibold text-slate-800">본부 선택</h2>
        <p className="mt-1 text-xs text-slate-500">
          탭을 바꾸면 해당 본부 일정만 예약·조회합니다. 선택은 이 브라우저에 저장됩니다.
        </p>
        <BranchTabs
          className="mt-3"
          value={selectedBranch}
          onChange={(b) => {
            setSuccessMessage(null);
            setSelectedBranch(b);
          }}
        />
      </div>

      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <MonthCalendar
          cursorMonth={cursorMonth}
          onPrevMonth={goPrevMonth}
          onNextMonth={goNextMonth}
          onToday={goThisMonth}
          selectedDate={selectedDate}
          onSelectDate={selectDay}
          getDayBadgeCount={(key) => {
            // API에 합쳐진 실제·자동 열림 슬롯 수(같은 날짜 기준). 평일은 보통 1 → 달력에는 점(·)만 표시
            return slotsByDay.get(key) ?? 0;
          }}
          loading={loading}
        />

        <section className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-slate-900">예약</h2>

          <p className="mt-2 text-sm font-medium text-slate-800">
            {selectedDate.toLocaleDateString("ko-KR", {
              year: "numeric",
              month: "long",
              day: "numeric",
              weekday: "long",
            })}
          </p>

          {loading ? (
            <p className="mt-4 text-sm text-slate-500">불러오는 중…</p>
          ) : (
            <>
              {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}
              {successMessage ? (
                <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                  {successMessage}
                </p>
              ) : null}

              <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/60 p-4 shadow-sm">
                <h3 className="text-sm font-semibold text-slate-900">이 날짜로 예약</h3>
                <BookingFields
                  value={openBooking}
                  onChange={setOpenBooking}
                  hint={openBookingHint}
                />
                <button
                  type="button"
                  disabled={openBookingLoading}
                  onClick={() => void bookOpenSlot()}
                  className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {openBookingLoading ? "예약 중…" : "예약하기"}
                </button>
              </div>

              {visibleSlots.length > 0 ? (
                <>
                  <h3 className="mt-8 text-sm font-semibold text-slate-800">이 날짜의 일정</h3>
                  <ul className="mt-3 flex flex-col gap-3">
                    {visibleSlots.map((slot) => renderSlotRow(slot))}
                  </ul>
                </>
              ) : null}
            </>
          )}
        </section>
      </div>

      <section>
        <h2 className="text-lg font-semibold text-slate-900">내 예약</h2>
        <p className="mt-1 text-xs text-slate-500">
          현재 탭({branchLabel(selectedBranch)})에 해당하는 예약만 표시합니다. 다른 본부 예약은 해당 본부 탭에서 확인하세요.
        </p>
        {branchReservations.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">이 본부에 아직 예약이 없습니다.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {branchReservations.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm"
              >
                <div>
                  <p className="font-medium text-slate-800">{formatSlotLabelKo(r.slot.startAt, r.slot.endAt)}</p>
                  <p className="mt-1 text-xs font-medium text-blue-800">
                    내 순번 {r.queuePosition}번째
                    <span className="font-normal text-slate-600">
                      {" "}
                      (같은 일정 {r.slotBookedCount}명 예약 · 정원 {r.slot.capacity}명)
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    부서 {r.department} · 인원 {r.attendeeCount}명 · 목적 {r.purpose}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void cancelReservation(r.id)}
                  className="text-xs font-medium text-red-600 hover:underline"
                >
                  취소
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
