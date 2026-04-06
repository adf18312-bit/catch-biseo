"use client";

import { BRANCH_OPTIONS, type BranchValue } from "@/lib/branch";

export function BranchTabs({
  value,
  onChange,
  className = "",
}: {
  value: BranchValue;
  onChange: (b: BranchValue) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label="본부 선택"
      className={`flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 ${className}`}
    >
      {BRANCH_OPTIONS.map((b) => {
        const selected = value === b.value;
        return (
          <button
            key={b.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(b.value)}
            className={`rounded-lg px-2.5 py-2 text-xs font-medium transition sm:px-3 sm:text-sm ${
              selected ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {b.label}
          </button>
        );
      })}
    </div>
  );
}
