import { useEffect, useState } from "react";
import { AlarmClock, Check, Clock3, PanelRight, X } from "lucide-react";
import { api } from "../lib/api";
import { formatAbsolute, formatRelative, useClock } from "../lib/time";
import type { Card } from "../types/kanban";
import { PriorityBadge } from "./KanbanCard";

const SNOOZE_OPTIONS = [
  { label: "10 min", minutes: 10 },
  { label: "1 h", minutes: 60 },
];

/** Short two-tone chime via WebAudio; silently skipped if audio is unavailable. */
function playChime() {
  try {
    const ctx = new AudioContext();
    const notes = [880, 1318.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + i * 0.18;
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.65);
    });
    window.setTimeout(() => void ctx.close(), 1200);
  } catch {
    /* no audio device */
  }
}

let chimed = false;

export function AlertWindow({ cardId }: { cardId: string }) {
  const [card, setCard] = useState<Card | null>(null);
  const [busy, setBusy] = useState(false);
  const now = useClock(1_000);

  useEffect(() => {
    api
      .getBoardState()
      .then((state) => {
        document.documentElement.setAttribute("data-theme", state.settings.theme);
        setCard(state.cards.find((c) => c.id === cardId) ?? null);
      })
      .catch(() => {});
    if (!chimed) {
      chimed = true;
      playChime();
    }
  }, [cardId]);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (err) {
      console.error("[kanso] acción de alerta falló:", err);
      setBusy(false);
    }
  }

  if (!card || card.dueAt === null) {
    return <div className="h-full w-full bg-transparent" />;
  }

  return (
    <div className="h-full w-full p-2">
      <div
        role="alertdialog"
        aria-labelledby="alert-title"
        className="alert-panel relative flex h-full w-full flex-col overflow-hidden rounded-2xl border bg-[var(--surface-popover)]"
      >
        <div className="alert-pulse pointer-events-none absolute inset-x-0 top-0 h-[3px]" />

        {/* Drag handle + header */}
        <div
          data-tauri-drag-region
          className="flex cursor-move items-center gap-2 px-3.5 pb-1.5 pt-3"
        >
          <span
            data-tauri-drag-region
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] bg-[var(--due-overdue-bg)] text-[var(--due-overdue-fg)]"
          >
            <AlarmClock size={13.5} strokeWidth={2.2} />
          </span>
          <span
            data-tauri-drag-region
            className="flex-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--due-overdue-fg)]"
          >
            Fecha límite vencida
          </span>
          <button
            type="button"
            title="Cerrar aviso"
            aria-label="Cerrar aviso"
            disabled={busy}
            onClick={() => void run(() => api.alertDismiss(card.id))}
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          >
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 px-3.5">
          <p
            id="alert-title"
            className="line-clamp-2 break-words text-[14px] font-semibold leading-snug text-[var(--text-primary)]"
          >
            {card.title}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] tabular-nums text-[var(--text-secondary)]">
            <span>
              Vencía {formatAbsolute(card.dueAt, now).toLowerCase()} · {formatRelative(card.dueAt, now)}
            </span>
            {card.priority !== "none" && <PriorityBadge priority={card.priority} />}
          </div>
          {card.note && (
            <p className="mt-1 line-clamp-1 text-[11.5px] text-[var(--text-muted)]">{card.note}</p>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 border-t border-[var(--border)] px-3 py-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(() => api.alertComplete(card.id))}
            className="flex cursor-pointer items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-1.5 text-[11.5px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Check size={12.5} strokeWidth={2.4} />
            Hecha
          </button>

          <div className="flex items-center gap-0.5 rounded-md border border-[var(--border)] p-0.5">
            <Clock3 size={12} className="mx-1 text-[var(--text-muted)]" aria-hidden="true" />
            {SNOOZE_OPTIONS.map((opt) => (
              <button
                key={opt.minutes}
                type="button"
                title={`Volver a avisar en ${opt.label}`}
                disabled={busy}
                onClick={() => void run(() => api.alertSnooze(card.id, opt.minutes))}
                className="cursor-pointer rounded px-1.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            title="Abrir Kanso"
            onClick={() => void api.alertOpenBoard()}
            className="ml-auto flex cursor-pointer items-center gap-1 rounded-md px-2 py-1.5 text-[11.5px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          >
            <PanelRight size={12.5} />
            Ver tablero
          </button>
        </div>
      </div>
    </div>
  );
}
