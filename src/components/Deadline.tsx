import { useEffect, useMemo, useState } from "react";
import { AlarmClock, CalendarClock, CalendarPlus, Check, ChevronDown, X } from "lucide-react";
import {
  deadlinePresets,
  dueTone,
  formatAbsolute,
  formatFull,
  formatRelative,
  useNow,
  type DueTone,
} from "../lib/time";
import { WHEEL_ITEM_H, WheelColumn } from "./WheelPicker";

const TONE_STYLE: Record<DueTone, React.CSSProperties> = {
  overdue: {
    backgroundColor: "var(--due-overdue-bg)",
    color: "var(--due-overdue-fg)",
    borderColor: "var(--due-overdue-border)",
  },
  soon: {
    backgroundColor: "var(--due-soon-bg)",
    color: "var(--due-soon-fg)",
    borderColor: "var(--due-soon-border)",
  },
  today: {
    backgroundColor: "var(--surface-subtle)",
    color: "var(--text-primary)",
    borderColor: "var(--border-strong)",
  },
  later: {
    backgroundColor: "transparent",
    color: "var(--text-secondary)",
    borderColor: "var(--border)",
  },
};

export function DeadlineBadge({ dueAt, done }: { dueAt: number; done?: boolean }) {
  const now = useNow();
  const tone = done ? "later" : dueTone(dueAt, now);
  const Icon = tone === "overdue" ? AlarmClock : CalendarClock;

  return (
    <span
      title={`Fecha límite: ${formatFull(dueAt)}`}
      style={TONE_STYLE[tone]}
      className={`inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-[1px] text-[10px] font-medium leading-tight tabular-nums ${
        done ? "opacity-55" : ""
      }`}
    >
      <Icon size={10} strokeWidth={2.2} />
      <span>{formatAbsolute(dueAt, now)}</span>
      {!done && (tone === "overdue" || tone === "soon") && (
        <span className="opacity-80">· {tone === "overdue" ? "vencida" : formatRelative(dueAt, now)}</span>
      )}
    </span>
  );
}

const DAY_MS = 86_400_000;
const FUTURE_DAYS = 366;
const pad2 = (n: number) => String(n).padStart(2, "0");
const dayFmt = new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric", month: "short" });

function startOfDay(ms: number) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function addDays(dayStart: number, days: number) {
  const d = new Date(dayStart);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

function dayDiff(fromDayStart: number, toDayStart: number) {
  return Math.round((toDayStart - fromDayStart) / DAY_MS);
}

/** Next round hour, at least 30 min from now. */
function defaultDeadline(now: number) {
  const d = new Date(now + 30 * 60_000);
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  return d.getTime();
}

export function DeadlinePicker({
  value,
  onChange,
  defaultOpen = false,
}: {
  value: number | null;
  onChange: (next: number | null) => void;
  defaultOpen?: boolean;
}) {
  const now = useNow();
  const [open, setOpen] = useState(defaultOpen);

  // Opening an empty picker proposes a sensible starting deadline
  useEffect(() => {
    if (open && value === null) onChange(defaultDeadline(Date.now()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) {
    if (value === null) {
      return (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setOpen(true)}
          className="flex w-full cursor-pointer items-center gap-1.5 rounded-md px-1 py-1 text-[11.5px] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-secondary)]"
        >
          <CalendarPlus size={13} />
          <span>Agregar fecha límite</span>
        </button>
      );
    }
    return (
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setOpen(true)}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md px-1 py-1 text-left transition-colors hover:bg-[var(--surface-hover)]"
        >
          <DeadlineBadge dueAt={value} />
          {(dueTone(value, now) === "today" || dueTone(value, now) === "later") && (
            <span className="truncate text-[11px] text-[var(--text-muted)]">{formatRelative(value, now)}</span>
          )}
          <ChevronDown size={12} className="ml-auto shrink-0 text-[var(--text-muted)]" />
        </button>
        <ClearButton onClear={() => onChange(null)} />
      </div>
    );
  }

  return (
    <WheelPanel
      value={value ?? defaultDeadline(now)}
      now={now}
      onChange={onChange}
      onDone={() => setOpen(false)}
      onClear={() => {
        onChange(null);
        setOpen(false);
      }}
    />
  );
}

function ClearButton({ onClear }: { onClear: () => void }) {
  return (
    <button
      type="button"
      title="Quitar fecha límite"
      aria-label="Quitar fecha límite"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClear}
      className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
    >
      <X size={12.5} />
    </button>
  );
}

function WheelPanel({
  value,
  now,
  onChange,
  onDone,
  onClear,
}: {
  value: number;
  now: number;
  onChange: (next: number) => void;
  onDone: () => void;
  onClear: () => void;
}) {
  const today = startOfDay(now);
  const valueDay = startOfDay(value);
  // The day list starts today, or earlier if the stored deadline is already in the past
  const baseDay = useMemo(() => Math.min(today, valueDay), [today, valueDay]);
  const dayCount = dayDiff(baseDay, today) + FUTURE_DAYS;

  const date = new Date(value);
  const dayIndex = dayDiff(baseDay, valueDay);
  const hour = date.getHours();
  const minute = date.getMinutes();

  function compose(nextDay: number, nextHour: number, nextMinute: number) {
    const d = new Date(addDays(baseDay, nextDay));
    d.setHours(nextHour, nextMinute, 0, 0);
    onChange(d.getTime());
  }

  function formatDay(i: number) {
    const ms = addDays(baseDay, i);
    const diff = dayDiff(today, ms);
    if (diff === 0) return "Hoy";
    if (diff === 1) return "Mañana";
    if (diff === -1) return "Ayer";
    return dayFmt.format(ms).replace(/[.,]/g, "");
  }

  const isPast = value <= now;

  return (
    <div className="@container flex flex-col gap-2" onMouseDown={(e) => e.preventDefault()}>
      <div className="flex flex-wrap items-center gap-1">
        {deadlinePresets(now).map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => onChange(p.value)}
            className={`shrink-0 cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
              value === p.value
                ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                : "bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="wheel-picker relative flex items-stretch rounded-xl px-1.5">
        <div
          className="wheel-band pointer-events-none absolute inset-x-1 top-1/2 -translate-y-1/2 rounded-lg"
          style={{ height: WHEEL_ITEM_H }}
        />
        <WheelColumn
          label="Día"
          count={dayCount}
          index={dayIndex}
          onChange={(i) => compose(i, hour, minute)}
          format={formatDay}
          align="right"
          className="min-w-0 flex-1 pr-2 @[260px]:pr-3"
        />
        <WheelColumn
          label="Hora"
          loop
          count={24}
          index={hour}
          onChange={(h) => compose(dayIndex, h, minute)}
          format={pad2}
          className="w-10 shrink-0 @[260px]:w-12"
        />
        <div className="wheel-colon z-[1] flex shrink-0 items-center text-[15px] font-semibold">:</div>
        <WheelColumn
          label="Minutos"
          loop
          count={60}
          index={minute}
          onChange={(m) => compose(dayIndex, hour, m)}
          format={pad2}
          className="w-10 shrink-0 @[260px]:w-12"
        />
        <div className="hidden @[260px]:block @[260px]:flex-[0.45]" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <span
          className={`min-w-0 flex-1 truncate text-[11px] tabular-nums ${
            isPast ? "text-[var(--due-overdue-fg)]" : "text-[var(--text-secondary)]"
          }`}
        >
          {isPast ? "Ya pasó · avisará al guardar" : `Vence ${formatRelative(value, now)}`}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onClear}
            className="cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--danger)]"
          >
            Quitar
          </button>
          <button
            type="button"
            onClick={onDone}
            className="flex cursor-pointer items-center gap-1 rounded-md bg-[var(--surface-hover)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
          >
            <Check size={12} strokeWidth={2.4} />
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}
