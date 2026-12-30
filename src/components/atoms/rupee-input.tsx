"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { inr, rupeesToPaise } from "@/lib/money";
import { fieldClass, type FieldSize } from "./field";

const plain = (paise: number) => (paise === 0 ? "" : inr(paise).replace("₹", ""));

/**
 * An amount in rupees that holds integer paise. It shows Indian grouping (1,25,000) once you leave it, calls onPaise on every valid keystroke
 * (so totals move as you type) and never sends a half-typed or negative number. Empty means zero.
 */
export function RupeeInput({ paise, onPaise, invalid, size = "sm", placeholder = "0", className, ...p }: {
  paise: number; onPaise: (paise: number) => void; invalid?: boolean; size?: FieldSize; placeholder?: string; className?: string; "aria-label"?: string; id?: string; disabled?: boolean;
}) {
  const [text, setText] = useState(plain(paise));
  const [bad, setBad] = useState(false);
  const focused = useRef(false);
  // An outside change (loading another month, a reset) shows up unless the person is typing in it.
  useEffect(() => { if (!focused.current) { setText(plain(paise)); setBad(false); } }, [paise]);

  const change = (v: string) => {
    setText(v);
    if (v.trim() === "") { setBad(false); onPaise(0); return; }
    const n = rupeesToPaise(v);
    if (n === null || n < 0) { setBad(true); return; }
    setBad(false);
    onPaise(n);
  };
  return (
    <div className={cn("relative", className)}>
      <span aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[13px] text-muted">₹</span>
      <input {...p} type="text" inputMode="decimal" autoComplete="off" value={text} placeholder={placeholder}
        aria-invalid={invalid || bad || undefined}
        onFocus={() => { focused.current = true; }}
        onBlur={() => { focused.current = false; if (!bad) setText(plain(paise)); }}
        onChange={(e) => change(e.target.value)}
        className={cn(fieldClass(size, "outline", invalid || bad), "num w-full pl-6 text-right font-mono disabled:bg-tint disabled:text-muted disabled:hover:border-line")} />
    </div>
  );
}
