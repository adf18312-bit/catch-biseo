"use client";

import { useMemo } from "react";
import {
  WEEKDAYS,
  buildCalendarCells,
  formatMonthTitle,
  localDateKey,
  sameCalendarDay,
} from "@/lib/calendar";

export type MonthCalendarProps = {
  cursorMonth: Date;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onToday: () => void;
  selectedDate: Date | null;
  onSelectDate: (date: Date) => void;
  getDayBadgeCount: (dateKey: string) => number;
  loading?: boolean;
};

export function MonthCalendar({
  cursorMonth,
  onPrevMonth,
  onNextMonth,
  onToday,
  selectedDate,
  onSelectDate,
  getDayBadgeCount,
  loading = false,
}: MonthCalendarProps) {
  const y = cursorMonth.getFullYear();
  const m = cursorMonth.getMonth();
  const cells = useMemo(() => buildCalendarCells(y, m), [y, m]);
  const today = new Date();

  return (
    <section className="w-full max-w-md shrink-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onPrevMonth}
          className="rounded-lg border border-slate-200 px-2 py-1 text-sm text-slate-700 hover:bg-slate-50"
          aria-label="이전 달"
        >
          ‹
        </button>
        <div className="flex flex-1 items-center justify-center gap-2">
          <span className="text-sm font-semibold text-slate-900">{formatMonthTitle(y, m)}</span>
          <button
            type="button"
            onClick={onToday}
            className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
          >
            오늘
          </button>
        </div>
        <button
          type="button"
          onClick={onNextMonth}
          className="rounded-lg border border-slate-200 px-2 py-1 text-sm text-slate-700 hover:bg-slate-50"
          aria-label="다음 달"
        >
          ›
        </button>
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center text-xs font-medium text-slate-500">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1">
            {w}
          </div>
        ))}
      </div>

      {loading ? (
        <p className="py-8 text-center text-sm text-slate-500">불러오는 중…</p>
      ) : (
        <div className="mt-1 grid grid-cols-7 gap-0.5">
          {cells.map(({ date, inMonth }) => {
            const key = localDateKey(date);
            const count = getDayBadgeCount(key);
            const isToday = sameCalendarDay(date, today);
            const isSelected = selectedDate ? sameCalendarDay(date, selectedDate) : false;
            return (
              <button
                key={`${key}-${inMonth}-${date.getTime()}`}
                type="button"
                onClick={() => onSelectDate(date)}
                className={[
                  "flex min-h-[3.25rem] flex-col items-center justify-start rounded-lg border py-1 text-sm transition",
                  !inMonth ? "border-transparent text-slate-300" : "border-transparent text-slate-800",
                  isToday && inMonth ? "ring-1 ring-blue-400 ring-inset" : "",
                  isSelected ? "bg-blue-600 text-white ring-0" : inMonth ? "hover:bg-slate-100" : "",
                ].join(" ")}
              >
                <span className="font-medium">{date.getDate()}</span>
                {inMonth && count > 0 ? (
                  <span
                    className={[
                      "mt-0.5 inline-flex min-h-[14px] min-w-[14px] items-center justify-center rounded-full text-[10px] font-semibold leading-none",
                      isSelected ? "bg-white/25 text-white" : "bg-blue-100 text-blue-800",
                      count > 1 ? "px-1.5 py-0" : "p-0",
                    ].join(" ")}
                    title={count > 1 ? `일정 ${count}건` : "예약 가능한 날"}
                  >
                    {count > 1 ? (
                      count
                    ) : (
                      <span
                        className={[
                          "block h-1.5 w-1.5 shrink-0 rounded-full",
                          isSelected ? "bg-white" : "bg-blue-600",
                        ].join(" ")}
                        aria-hidden
                      />
                    )}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
