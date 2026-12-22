import { createContext, useContext, useEffect, useState } from "react";

/** Current wall-clock time, shared so every badge re-renders on the same tick. */
export const NowContext = createContext<number>(Date.now());

export function useNow() {
  return useContext(NowContext);
}

/**
 * Ticks aligned to the system clock's second boundary (every `stepMs`),
 * and re-syncs immediately when the window regains focus or visibility,
 * so sleep/resume or a manual clock change is reflected at once.
 */
export function useClock(stepMs = 15_000) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let timer: number | undefined;
    const schedule = () => {
      const current = Date.now();
      setNow(current);
      const wait = stepMs - (current % stepMs) + 5;
      timer = window.setTimeout(schedule, wait);
    };
    const resync = () => {
      window.clearTimeout(timer);
      schedule();
    };
    schedule();
    window.addEventListener("focus", resync);
    document.addEventListener("visibilitychange", resync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", resync);
      document.removeEventListener("visibilitychange", resync);
    };
  }, [stepMs]);

  return now;
}

export type DueTone = "overdue" | "soon" | "today" | "later";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function startOfDay(ms: number) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const timeFmt = new Intl.DateTimeFormat("es", { hour: "2-digit", minute: "2-digit" });
const dateFmt = new Intl.DateTimeFormat("es", { day: "numeric", month: "short" });
const dateYearFmt = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", year: "numeric" });
const dayGroupFmt = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "short" });
const weekdayFmt = new Intl.DateTimeFormat("es", { weekday: "short" });
const fullFmt = new Intl.DateTimeFormat("es", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatTimeOnly(ms: number) {
  return timeFmt.format(ms);
}

export function dayKey(ms: number) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function formatDayGroup(ms: number, now: number) {
  const diff = Math.round((startOfDay(ms) - startOfDay(now)) / DAY);
  if (diff === 0) return "Hoy";
  if (diff === -1) return "Ayer";
  const sameYear = new Date(ms).getFullYear() === new Date(now).getFullYear();
  const label = sameYear ? dayGroupFmt.format(ms) : dateYearFmt.format(ms);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatAbsolute(dueAt: number, now: number) {
  const dayDiff = Math.round((startOfDay(dueAt) - startOfDay(now)) / DAY);
  const time = timeFmt.format(dueAt);
  if (dayDiff === 0) return `Hoy ${time}`;
  if (dayDiff === 1) return `Mañana ${time}`;
  if (dayDiff === -1) return `Ayer ${time}`;
  if (dayDiff > 1 && dayDiff < 7) return `${weekdayFmt.format(dueAt)} ${time}`;
  return `${dateFmt.format(dueAt)} ${time}`;
}

export function formatFull(dueAt: number) {
  return fullFmt.format(dueAt);
}

export function formatRelative(dueAt: number, now: number) {
  const diff = dueAt - now;
  const abs = Math.abs(diff);
  let span: string;
  if (abs < MINUTE) span = "menos de 1 min";
  else if (abs < HOUR) span = `${Math.floor(abs / MINUTE)} min`;
  else if (abs < DAY) {
    const h = Math.floor(abs / HOUR);
    const m = Math.floor((abs % HOUR) / MINUTE);
    span = m > 0 && h < 6 ? `${h} h ${m} min` : `${h} h`;
  } else span = `${Math.floor(abs / DAY)} d`;
  return diff >= 0 ? `en ${span}` : `hace ${span}`;
}

export function dueTone(dueAt: number, now: number): DueTone {
  const diff = dueAt - now;
  if (diff <= 0) return "overdue";
  if (diff <= 2 * HOUR) return "soon";
  if (startOfDay(dueAt) === startOfDay(now)) return "today";
  return "later";
}

const pad = (n: number) => String(n).padStart(2, "0");

/** epoch ms -> value for <input type="datetime-local"> in local time */
export function toLocalInputValue(ms: number | null): string {
  if (ms === null) return "";
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

/** <input type="datetime-local"> value (local time) -> epoch ms */
export function fromLocalInputValue(value: string): number | null {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? null : ms;
}

export function deadlinePresets(now: number): Array<{ label: string; value: number }> {
  const at = (dayOffset: number, h: number, m = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  };
  const inOneHour = Math.ceil((now + HOUR) / (5 * MINUTE)) * (5 * MINUTE);
  const todayEvening = at(0, 18);
  const presets = [{ label: "+1 h", value: inOneHour }];
  if (todayEvening > now + 15 * MINUTE) presets.push({ label: "Hoy 18:00", value: todayEvening });
  presets.push({ label: "Mañana 9:00", value: at(1, 9) });
  const daysToMonday = ((8 - new Date(now).getDay()) % 7) || 7;
  presets.push({ label: "Lunes 9:00", value: at(daysToMonday, 9) });
  return presets;
}
