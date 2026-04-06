/** 본부 코드 — Prisma `Branch` enum 과 동일한 문자열 */

export const BRANCH_OPTIONS = [
  { value: "GANGWON", label: "강원본부" },
  { value: "SEOUL", label: "서울본부" },
  { value: "GYEONGBUK", label: "경북본부" },
  { value: "GYEONGNAM", label: "경남본부" },
  { value: "JEONNAM", label: "전남본부" },
  { value: "JEONBUK", label: "전북본부" },
  { value: "HQ", label: "본사" },
] as const;

export type BranchValue = (typeof BRANCH_OPTIONS)[number]["value"];

const BRANCH_SET = new Set<string>(BRANCH_OPTIONS.map((b) => b.value));

export function isBranchValue(s: string): s is BranchValue {
  return BRANCH_SET.has(s);
}

export function parseBranchQuery(s: string | null): BranchValue | null {
  if (!s || !isBranchValue(s)) return null;
  return s;
}

export function branchLabel(value: string): string {
  const row = BRANCH_OPTIONS.find((b) => b.value === value);
  return row?.label ?? value;
}

export const DEFAULT_BRANCH: BranchValue = "HQ";
