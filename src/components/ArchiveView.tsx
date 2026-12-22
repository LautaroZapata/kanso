import { useMemo, useState } from "react";
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { dayKey, formatDayGroup, formatFull, formatTimeOnly, useNow } from "../lib/time";
import { normalizeCardAccent, type ArchivedCard, type LayoutMode } from "../types/kanban";
import { DeadlineBadge } from "./Deadline";
import { CopyTaskButton, PriorityBadge } from "./KanbanCard";

interface ArchiveViewProps {
  cards: ArchivedCard[];
  loading: boolean;
  layout: LayoutMode;
  onBack: () => void;
  onRestore: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
}

export function ArchiveView({
  cards,
  loading,
  layout,
  onBack,
  onRestore,
  onDelete,
  onClearAll,
}: ArchiveViewProps) {
  const now = useNow();
  const [query, setQuery] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.note.toLowerCase().includes(q) ||
        c.columnTitle.toLowerCase().includes(q)
    );
  }, [cards, query]);

  const groups = useMemo(() => {
    const map = new Map<string, { key: string; label: string; items: ArchivedCard[] }>();
    for (const card of filtered) {
      const key = dayKey(card.completedAt);
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          label: formatDayGroup(card.completedAt, now),
          items: [],
        };
        map.set(key, group);
      }
      group.items.push(card);
    }
    return Array.from(map.values());
  }, [filtered, now]);

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleRestore(id: string) {
    if (busyId) return;
    setBusyId(id);
    try {
      await onRestore(id);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    if (busyId) return;
    setBusyId(id);
    try {
      await onDelete(id);
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmClear() {
    if (clearing) return;
    setClearing(true);
    try {
      await onClearAll();
      setConfirmClear(false);
      setQuery("");
    } finally {
      setClearing(false);
    }
  }

  return (
    <main className="kanso-scroll flex flex-1 flex-col overflow-hidden">
      <div
        className={`flex h-full flex-col overflow-hidden p-3 ${
          layout === "wide" ? "mx-auto w-full max-w-[660px]" : "w-full"
        }`}
      >
        {/* Top bar */}
        <div className="flex shrink-0 items-center justify-between gap-2 pb-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              title="Volver al tablero (Esc)"
              className="flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-2 text-[11.5px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft size={13} />
              <span>Tablero</span>
            </button>
            <h1 className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
              Historial
            </h1>
            <span className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[10.5px] font-medium tabular-nums text-[var(--text-secondary)]">
              {cards.length} {cards.length === 1 ? "completada" : "completadas"}
            </span>
          </div>

          {cards.length > 0 && (
            <div className="flex shrink-0 items-center gap-1">
              {confirmClear ? (
                <>
                  <button
                    type="button"
                    disabled={clearing}
                    onClick={() => setConfirmClear(false)}
                    className="cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={clearing}
                    onClick={() => void handleConfirmClear()}
                    className="cursor-pointer rounded-md bg-[var(--danger)] px-2 py-1 text-[11px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    Vaciar todo
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                >
                  <Trash2 size={12} />
                  <span>Vaciar</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Search input */}
        {cards.length > 0 && (
          <div className="relative mb-3 shrink-0">
            <Search
              size={13}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  if (query) {
                    setQuery("");
                  } else {
                    (e.currentTarget as HTMLInputElement).blur();
                  }
                }
              }}
              placeholder="Buscar por título, descripción o columna..."
              className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] pl-8 pr-7 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--accent-ring)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                title="Limpiar búsqueda"
                aria-label="Limpiar búsqueda"
                onClick={() => setQuery("")}
                className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                <X size={12} />
              </button>
            )}
          </div>
        )}

        {/* List / Empty states */}
        <div className="kanso-scroll min-h-0 flex-1 overflow-y-auto pr-0.5">
          {loading && cards.length === 0 ? (
            <div className="flex h-40 items-center justify-center text-[12px] text-[var(--text-muted)]">
              Cargando historial...
            </div>
          ) : cards.length === 0 ? (
            <div className="flex h-full min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-subtle)] px-6 py-10 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                <Archive size={18} strokeWidth={1.7} />
              </span>
              <p className="mt-3 text-[13px] font-medium text-[var(--text-primary)]">
                Todavía no hay tareas archivadas
              </p>
              <p className="mt-1 max-w-[260px] text-[11.5px] leading-relaxed text-[var(--text-muted)]">
                Cuando marques una tarea como completada, se archivará automáticamente y aparecerá acá.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] text-center">
              <p className="text-[12.5px] text-[var(--text-secondary)]">
                Sin resultados para «{query}»
              </p>
              <button
                type="button"
                onClick={() => setQuery("")}
                className="mt-2 cursor-pointer rounded-md bg-[var(--surface-hover)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
              >
                Limpiar búsqueda
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4 pb-2">
              {groups.map((group) => (
                <section key={group.key} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                      {group.label}
                    </h2>
                    <span className="text-[10.5px] tabular-nums text-[var(--text-muted)]">
                      {group.items.length}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    {group.items.map((card) => {
                      const expanded = expandedIds.has(card.id);
                      const isBusy = busyId === card.id;
                      const hasPriority = card.priority && card.priority !== "none";

                      return (
                        <article
                          key={card.id}
                          data-accent={normalizeCardAccent(card.accent) ?? undefined}
                          onClick={() => {
                            if (card.note) toggleExpanded(card.id);
                          }}
                          className={`kanso-card kanso-card-interactive group relative rounded-[10px] border px-3 py-2.5 transition-colors ${
                            card.note ? "cursor-pointer" : ""
                          } ${isBusy ? "opacity-50" : ""}`}
                        >
                          <div className="flex items-start gap-2">
                            <CheckCircle2
                              size={14}
                              strokeWidth={2}
                              className="mt-[2.5px] shrink-0 text-emerald-400/85"
                            />
                            <div className="min-w-0 flex-1 pr-12">
                              <p className="break-words text-[13px] font-medium leading-[1.38] text-[var(--text-primary)]">
                                {card.title}
                              </p>

                              {card.note && (
                                <p
                                  className={`kanso-card-note mt-1 whitespace-pre-line break-words text-[11.5px] leading-[1.45] ${
                                    expanded ? "" : "line-clamp-2"
                                  }`}
                                >
                                  {card.note}
                                </p>
                              )}

                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <span
                                  title={`Completada el ${formatFull(card.completedAt)}`}
                                  className="inline-flex items-center gap-1 text-[10.5px] tabular-nums text-[var(--text-muted)]"
                                >
                                  <Clock3 size={10} />
                                  <span>{formatTimeOnly(card.completedAt)}</span>
                                </span>

                                {card.columnTitle && (
                                  <span className="rounded-[5px] border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-[1px] text-[10px] font-medium text-[var(--text-muted)]">
                                    {card.columnTitle}
                                  </span>
                                )}

                                {hasPriority && <PriorityBadge priority={card.priority} muted />}
                                {card.dueAt !== null && <DeadlineBadge dueAt={card.dueAt} done />}
                              </div>
                            </div>
                          </div>

                          {expanded && (
                            <div
                              className="kanso-card-divider mt-2.5 flex items-center justify-end border-t pt-2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <CopyTaskButton title={card.title} note={card.note} />
                            </div>
                          )}

                          {/* Restore / Delete actions */}
                          <div
                            className="absolute right-2 top-2 flex items-center gap-0.5 opacity-65 transition-opacity group-hover:opacity-100"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              disabled={isBusy}
                              title="Restaurar al tablero"
                              aria-label="Restaurar al tablero"
                              onClick={() => void handleRestore(card.id)}
                              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                            >
                              <RotateCcw size={12.5} strokeWidth={2} />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              title="Eliminar del historial"
                              aria-label="Eliminar del historial"
                              onClick={() => void handleDelete(card.id)}
                              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                            >
                              <Trash2 size={12.5} strokeWidth={1.9} />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
