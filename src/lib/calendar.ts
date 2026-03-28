export const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"] as const;

export function pad2(n: number) {
  return String(n).padStart(2, "0");
}

export function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function sameCalendarDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function buildCalendarCells(year: number, month: number): { date: Date; inMonth: boolean }[] {
  const first = new Date(year, month, 1);
  const pad = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: { date: Date; inMonth: boolean }[] = [];

  const prevLast = new Date(year, month, 0).getDate();
  for (let i = pad; i > 0; i--) {
    const day = prevLast - i + 1;
    cells.push({ date: new Date(year, month - 1, day), inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: new Date(year, month, d), inMonth: true });
  }
  let next = 1;
  while (cells.length % 7 !== 0) {
    cells.push({ date: new Date(year, month + 1, next), inMonth: false });
    next += 1;
  }
  return cells;
}

export function formatMonthTitle(year: number, month: number) {
  return new Date(year, month, 1).toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "long",
  });
}

/** 직원 예약: 9시~18시(마지막 칸 17:00–18:00) 1시간 단위 */
export const EMPLOYEE_BOOKING_FIRST_HOUR = 9;
export const EMPLOYEE_BOOKING_LAST_START_HOUR = 17;

export function hourBlockOnDay(day: Date, startHour: number) {
  const blockStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), startHour, 0, 0, 0);
  const blockEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), startHour + 1, 0, 0, 0);
  return { blockStart, blockEnd };
}

/** 슬롯이 해당 날짜의 [startHour, startHour+1) 정각 구간과 정확히 일치하는지 (로컬 기준) */
export function slotMatchesLocalHour(
  s: { startAt: string; endAt: string },
  day: Date,
  startHour: number,
): boolean {
  const { blockStart, blockEnd } = hourBlockOnDay(day, startHour);
  const ss = new Date(s.startAt);
  const se = new Date(s.endAt);
  return ss.getTime() === blockStart.getTime() && se.getTime() === blockEnd.getTime();
}
