import { useCallback, useEffect, useLayoutEffect, useReducer, useRef } from "react";

export const WHEEL_ITEM_H = 32;
export const WHEEL_ROWS = 5;
const RENDER_RADIUS = 3;
const MOMENTUM_MS = 240;

interface WheelColumnProps {
  count: number;
  index: number;
  onChange: (index: number) => void;
  format: (index: number) => string;
  label: string;
  loop?: boolean;
  align?: "left" | "center" | "right";
  className?: string;
}

const H = WHEEL_ITEM_H;

/**
 * iOS-style wheel: drag with inertia, snap to rows, 3D drum rotation.
 * Also supports mouse wheel / trackpad, click-to-select and arrow keys.
 */
export function WheelColumn({
  count,
  index,
  onChange,
  format,
  label,
  loop = false,
  align = "center",
  className = "",
}: WheelColumnProps) {
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const rootRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(index * H);
  const settledRef = useRef(index);
  const animRef = useRef<{ frame: number; target: number } | null>(null);
  const dragRef = useRef<{
    startY: number;
    startOffset: number;
    moved: number;
    samples: Array<{ y: number; t: number }>;
  } | null>(null);
  const wheelAccRef = useRef(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const maxOffset = (count - 1) * H;

  const norm = useCallback(
    (i: number) => (loop ? ((i % count) + count) % count : Math.min(Math.max(i, 0), count - 1)),
    [count, loop]
  );

  const clampOffset = useCallback(
    (o: number) => (loop ? o : Math.min(Math.max(o, 0), maxOffset)),
    [loop, maxOffset]
  );

  const setOffset = (o: number) => {
    offsetRef.current = o;
    rerender();
  };

  const settle = useCallback(() => {
    const i = norm(Math.round(offsetRef.current / H));
    if (i !== settledRef.current) {
      settledRef.current = i;
      onChangeRef.current(i);
    }
  }, [norm]);

  const cancelAnim = () => {
    if (animRef.current) {
      cancelAnimationFrame(animRef.current.frame);
      animRef.current = null;
    }
  };

  const animateTo = useCallback(
    (rawTarget: number, duration?: number) => {
      cancelAnim();
      const target = clampOffset(Math.round(rawTarget / H) * H);
      const from = offsetRef.current;
      const delta = target - from;
      if (Math.abs(delta) < 0.5) {
        setOffset(target);
        settle();
        return;
      }
      const dur = duration ?? Math.min(620, 200 + (Math.abs(delta) / H) * 35);
      const start = performance.now();
      const step = (t: number) => {
        const p = Math.min(1, (t - start) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        offsetRef.current = from + delta * eased;
        rerender();
        if (p < 1) {
          animRef.current = { frame: requestAnimationFrame(step), target };
        } else {
          animRef.current = null;
          settle();
        }
      };
      animRef.current = { frame: requestAnimationFrame(step), target };
    },
    [clampOffset, settle]
  );

  // Follow external value changes (presets, other wheels) with a short glide
  useLayoutEffect(() => {
    if (dragRef.current || index === settledRef.current) return;
    settledRef.current = index;
    if (loop) {
      const cur = Math.round(offsetRef.current / H);
      let delta = index - norm(cur);
      if (delta > count / 2) delta -= count;
      if (delta < -count / 2) delta += count;
      animateTo((cur + delta) * H, 280);
    } else {
      animateTo(index * H, 280);
    }
  }, [index, loop, count, norm, animateTo]);

  useEffect(() => () => cancelAnim(), []);

  // Non-passive wheel listener so the drawer behind does not scroll
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      let steps = 0;
      if (e.deltaMode !== 0 || Math.abs(e.deltaY) >= 50) {
        steps = Math.sign(e.deltaY);
      } else {
        wheelAccRef.current += e.deltaY;
        if (Math.abs(wheelAccRef.current) >= H * 0.8) {
          steps = Math.sign(wheelAccRef.current);
          wheelAccRef.current = 0;
        }
      }
      if (steps === 0) return;
      const base = animRef.current ? animRef.current.target : offsetRef.current;
      animateTo(base + steps * H, 160);
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [animateTo]);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    cancelAnim();
    dragRef.current = {
      startY: e.clientY,
      startOffset: offsetRef.current,
      moved: 0,
      samples: [{ y: e.clientY, t: performance.now() }],
    };
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const dy = e.clientY - drag.startY;
    drag.moved = Math.max(drag.moved, Math.abs(dy));
    let next = drag.startOffset - dy;
    if (!loop) {
      // rubber band past the ends
      if (next < 0) next = next * 0.35;
      else if (next > maxOffset) next = maxOffset + (next - maxOffset) * 0.35;
    }
    const now = performance.now();
    drag.samples.push({ y: e.clientY, t: now });
    while (drag.samples.length > 2 && now - drag.samples[0].t > 90) drag.samples.shift();
    setOffset(next);
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;

    if (drag.moved < 4) {
      // Click: jump to the tapped row
      const rect = e.currentTarget.getBoundingClientRect();
      const rowDelta = Math.round((e.clientY - (rect.top + rect.height / 2)) / H);
      animateTo((Math.round(offsetRef.current / H) + rowDelta) * H);
      return;
    }

    const first = drag.samples[0];
    const last = drag.samples[drag.samples.length - 1];
    const dt = Math.max(1, last.t - first.t);
    const velocity = -(last.y - first.y) / dt; // px per ms, positive = forward
    animateTo(offsetRef.current + velocity * MOMENTUM_MS);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const map: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 };
    if (e.key in map) {
      e.preventDefault();
      e.stopPropagation();
      const base = animRef.current ? animRef.current.target : offsetRef.current;
      animateTo(base + map[e.key] * H, 160);
    } else if (!loop && (e.key === "Home" || e.key === "End")) {
      e.preventDefault();
      animateTo(e.key === "Home" ? 0 : maxOffset);
    }
  }

  const center = offsetRef.current / H;
  const rows: React.ReactNode[] = [];
  for (let k = Math.floor(center) - RENDER_RADIUS; k <= Math.ceil(center) + RENDER_RADIUS; k++) {
    if (!loop && (k < 0 || k >= count)) continue;
    const d = k - center;
    const dist = Math.abs(d);
    if (dist > RENDER_RADIUS) continue;
    rows.push(
      <div
        key={k}
        aria-hidden="true"
        className={`wheel-item ${dist < 0.5 ? "wheel-item-active" : ""}`}
        style={{
          transform: `translateY(${d * H}px) rotateX(${-d * 21}deg)`,
          opacity: Math.max(0.12, 1 - dist * 0.3),
          justifyContent: align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center",
        }}
      >
        {format(norm(k))}
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={settledRef.current}
      aria-valuetext={format(settledRef.current)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      className={`wheel-column ${className}`}
      style={{ height: WHEEL_ROWS * H }}
    >
      {rows}
    </div>
  );
}
