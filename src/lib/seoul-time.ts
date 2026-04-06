/** 서울(Asia/Seoul) 달력 기준 — 하루 단위 슬롯·예약 */

const TZ = "Asia/Seoul";

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function seoulDateKey(d: Date): string {
  return d.toLocaleString("sv-SE", { timeZone: TZ }).slice(0, 10);
}

/** ISO/Date 순간이 가리키는 서울 달력 날짜 (YYYY-MM-DD) */
export function seoulDateKeyFromInstant(input: Date | string): string {
  const d = typeof input === "string" ? new Date(input) : input;
  return seoulDateKey(d);
}

export function isSeoulWeekdayMonFri(d: Date): boolean {
  const w = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(d);
  return ["Mon", "Tue", "Wed", "Thu", "Fri"].includes(w);
}

/**
 * YYYY-MM-DD(서울 그날) → [그날 00:00 KST, 다음날 00:00 KST)
 * 잘못된 달력 날짜(존재하지 않는 일)는 null
 */
export function seoulDayBoundsFromDateKey(dateKey: string): { startAt: Date; endAt: Date } | null {
  if (!DATE_KEY.test(dateKey)) return null;
  const startAt = new Date(`${dateKey}T00:00:00+09:00`);
  if (Number.isNaN(startAt.getTime())) return null;
  if (seoulDateKey(startAt) !== dateKey) return null;
  const endAt = new Date(startAt.getTime() + 24 * 60 * 60 * 1000);
  return { startAt, endAt };
}

/** 서울 달력에서 다음 날짜 키 (YYYY-MM-DD) */
export function nextSeoulDateKey(dateKey: string): string | null {
  const b = seoulDayBoundsFromDateKey(dateKey);
  if (!b) return null;
  return seoulDateKey(b.endAt);
}

/** 직원 예약: 평일·아직 끝나지 않은 날(서울) */
export function validateEmployeeBookingDateKey(dateKey: string, now: Date): string | null {
  const bounds = seoulDayBoundsFromDateKey(dateKey);
  if (!bounds) return "날짜 형식이 올바르지 않습니다.";
  if (!isSeoulWeekdayMonFri(bounds.startAt)) {
    return "평일(월~금, 서울 기준)만 예약할 수 있습니다.";
  }
  if (bounds.endAt <= now) return "이미 지난 날짜는 예약할 수 없습니다.";
  return null;
}

/** 비서 일정 추가: 달력 날짜만, 아직 지나지 않은 날(그날이 끝나기 전까지) */
export function validateSecretaryDayDateKey(dateKey: string, now: Date): string | null {
  const bounds = seoulDayBoundsFromDateKey(dateKey);
  if (!bounds) return "날짜 형식이 올바르지 않습니다.";
  if (bounds.endAt <= now) return "이미 지난 날짜에는 일정을 추가할 수 없습니다.";
  return null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** UI: 하루 짜리 슬롯이면 날짜만, 아니면 시각 포함 */
export function formatSlotLabelKo(startIso: string, endIso: string): string {
  const s = new Date(startIso);
  const e = new Date(endIso);
  const dur = e.getTime() - s.getTime();
  if (Math.abs(dur - DAY_MS) < 2 * 60 * 1000) {
    return s.toLocaleDateString("ko-KR", {
      timeZone: TZ,
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long",
    });
  }
  const opt: Intl.DateTimeFormatOptions = {
    timeZone: TZ,
    month: "short",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  };
  return `${s.toLocaleString("ko-KR", opt)} — ${e.toLocaleTimeString("ko-KR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" })}`;
}
