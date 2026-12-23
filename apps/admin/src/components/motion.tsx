import { useEffect, useMemo, useState } from 'react';

/** 06: the circle draws first, then the tick. 470 ms in all (see .success-tick in styles.css). */
export function SuccessTick({ size = 22, label }: { size?: number; label?: string }) {
  return (
    <svg
      className="success-tick"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <circle className="success-tick-circle" cx="12" cy="12" r="10" pathLength={1} />
      <path className="success-tick-check" d="M7.5 12.4l3 3 6-6.4" pathLength={1} />
    </svg>
  );
}

/**
 * 03: digits roll up into place, 100 ms apart, left to right. Commas and
 * other characters stay still. Screen readers get the plain number.
 */
export function RollingNumber({ value, className }: { value: number; className?: string }) {
  const text = value.toLocaleString();
  let d = 0;
  return (
    <span className={`rolling ${className ?? ''}`} aria-label={text} role="text">
      {text.split('').map((ch, i) => {
        if (!/\d/.test(ch)) {
          return (
            <span key={i} className="rolling-static" aria-hidden="true">
              {ch}
            </span>
          );
        }
        const delay = d++ * 100;
        // Zero rolls a full turn to the trailing 0, so every digit visibly rolls in.
        const slot = ch === '0' ? 10 : Number(ch);
        return (
          <span key={`${i}-${text.length}`} className="rolling-digit" aria-hidden="true">
            <span className="rolling-strip" style={{ transform: `translateY(-${(slot * 100) / 11}%)`, animationDelay: `${delay}ms`, ['--to' as string]: `-${(slot * 100) / 11}%` }}>
              {'01234567890'.split('').map((n, k) => (
                <span key={k}>{n}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** Splits a list into pages of `size`. Goes back to page 1 when the list changes length. */
export function useClientPage<T>(items: T[] | undefined, size = 20) {
  const [page, setPage] = useState(1);
  const list = items ?? [];
  const pages = Math.max(1, Math.ceil(list.length / size));
  useEffect(() => setPage(1), [list.length]);
  const current = Math.min(page, pages);
  const pageItems = useMemo(() => list.slice((current - 1) * size, current * size), [list, current, size]);
  return { page: current, pageItems, setPage, pageSize: size, total: list.length };
}
