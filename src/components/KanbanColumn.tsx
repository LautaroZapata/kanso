import { useEffect, useRef, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import {
  Archive,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Eraser,
  History,
  MoreHorizontal,
  Plus,
  Trash2,
} from "lucide-react";
import {
  COLUMN_COLORS,
  getDotColorClass,
  type Card,
  type CardPriority,
  type Column,
  type LayoutMode,
} from "../types/kanban";
import { DeadlinePicker } from "./Deadline";
import { KanbanCard, PriorityPicker } from "./KanbanCard";

interface KanbanColumnProps {
  column: Column;
  cards: Card[];
  layout: LayoutMode;
  isDoneColumn: boolean;
  archivedCount?: number;
  canDelete: boolean;
  addingOpen: boolean;
  focusedCardId: string | null;
  editingCardId: string | null;
  editInitialField: "title" | "note";
  onToggleFocusCard: (cardId: string) => void;
  onClearFocusCard: () => void;
  onRequestEditCard: (cardId: string, field?: "title" | "note") => void;
  onCloseEditCard: (cardId: string) => void;
  onEditingDirtyChange: (cardId: string, dirty: boolean) => void;
  onSetAddingOpen: (open: boolean) => void;
  onCreateCard: (
    columnId: string,
    title: string,
    note: string,
    priority: CardPriority,
    dueAt: number | null
  ) => Promise<void>;
  onUpdateCard: (
    id: string,
    title: string,
    note: string,
    accent: string | null,
    priority: CardPriority,
    dueAt: number | null
  ) => Promise<void>;
  onDeleteCard: (id: string) => Promise<void>;
  onQuickCompleteCard?: (card: Card) => Promise<void>;
  onOpenHistory?: () => void;
  onUpdateColumn: (id: string, patch: { title?: string; color?: string; collapsed?: boolean }) => Promise<void>;
  onClearColumn: (id: string) => Promise<void>;
  onDeleteColumn: (id: string) => Promise<void>;
}

export function KanbanColumn({
  column,
  cards,
  layout,
  isDoneColumn,
  archivedCount = 0,
  canDelete,
  addingOpen,
  focusedCardId,
  editingCardId,
  editInitialField,
  onToggleFocusCard,
  onClearFocusCard,
  onRequestEditCard,
  onCloseEditCard,
  onEditingDirtyChange,
  onSetAddingOpen,
  onCreateCard,
  onUpdateCard,
  onDeleteCard,
  onQuickCompleteCard,
  onOpenHistory,
  onUpdateColumn,
  onClearColumn,
  onDeleteColumn,
}: KanbanColumnProps) {
  const [newTitle, setNewTitle] = useState("");
  const [newNote, setNewNote] = useState("");
  const [newPriority, setNewPriority] = useState<CardPriority>("none");
  const [newDueAt, setNewDueAt] = useState<number | null>(null);
  const [showDeadline, setShowDeadline] = useState(false);
  const [noteFocused, setNoteFocused] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [colTitle, setColTitle] = useState(column.title);
  const [menuOpen, setMenuOpen] = useState(false);
  const draftContainerRef = useRef<HTMLDivElement>(null);
  const addInputRef = useRef<HTMLInputElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const { setNodeRef, isOver } = useDroppable({
    id: `col:${column.id}`,
    data: { type: "column", columnId: column.id },
  });

  useEffect(() => {
    setColTitle(column.title);
  }, [column.title]);

  useEffect(() => {
    if (addingOpen) {
      addInputRef.current?.focus();
    } else {
      resetDraft();
    }
  }, [addingOpen]);

  useEffect(() => {
    if (renaming) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [renaming]);

  useEffect(() => {
    if (!menuOpen) return;
    function onDocMouseDown(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [menuOpen]);

  async function submitNewCard() {
    const trimmedTitle = newTitle.trim();
    const trimmedNote = newNote.trim();
    if (!trimmedTitle) {
      if (trimmedNote) {
        addInputRef.current?.focus();
        return;
      }
      resetDraft();
      onSetAddingOpen(false);
      return;
    }
    const prio = newPriority;
    const due = newDueAt;
    resetDraft();
    await onCreateCard(column.id, trimmedTitle, trimmedNote, prio, due);
    addInputRef.current?.focus();
  }

  function resetDraft() {
    setNewTitle("");
    setNewNote("");
    setNewPriority("none");
    setNewDueAt(null);
    setShowDeadline(false);
    setNoteFocused(false);
  }

  function handleDraftBlur(e: React.FocusEvent<HTMLDivElement>) {
    if (draftContainerRef.current?.contains(e.relatedTarget as Node)) {
      return;
    }
    if (
      !newTitle.trim() &&
      !newNote.trim() &&
      newPriority === "none" &&
      newDueAt === null &&
      !showDeadline
    ) {
      onSetAddingOpen(false);
    }
  }

  async function submitRename() {
    const trimmed = colTitle.trim();
    setRenaming(false);
    if (!trimmed || trimmed === column.title) {
      setColTitle(column.title);
      return;
    }
    await onUpdateColumn(column.id, { title: trimmed });
  }

  const isCollapsed = layout === "compact" && column.collapsed;

  return (
    <section
      ref={isDoneColumn ? setNodeRef : undefined}
      className={`flex flex-col transition-colors ${
        layout === "wide"
          ? isDoneColumn
            ? "h-full w-[176px] shrink-0 rounded-xl border p-2.5"
            : "h-full min-w-[260px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-2.5"
          : "rounded-xl border px-1.5 py-2.5"
      } ${
        isDoneColumn
          ? isOver
            ? "border-emerald-400/50 bg-emerald-500/[0.08] ring-1 ring-emerald-400/35"
            : "border-[var(--border)] bg-[var(--surface-subtle)]"
          : "border-[var(--border)] bg-[var(--surface-subtle)]"
      }`}
    >
      {/* Column Header */}
      <div className={`group/col flex items-center justify-between gap-2 pb-2 ${isDoneColumn ? "px-1" : "px-2"}`}>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {layout === "compact" && (
            <button
              type="button"
              onClick={() => void onUpdateColumn(column.id, { collapsed: !column.collapsed })}
              className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              title={isCollapsed ? "Expandir sección" : "Colapsar sección"}
            >
              {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
            </button>
          )}

          <span className={`h-2 w-2 shrink-0 rounded-full ${getDotColorClass(column.color)}`} />

          {renaming ? (
            <input
              ref={renameInputRef}
              value={colTitle}
              onChange={(e) => setColTitle(e.target.value)}
              onBlur={() => void submitRename()}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void submitRename();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  setColTitle(column.title);
                  setRenaming(false);
                }
              }}
              className="min-w-0 flex-1 rounded bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[12px] font-semibold text-[var(--text-primary)] ring-1 ring-[var(--accent-ring)] focus:outline-none"
            />
          ) : (
            <h2
              onDoubleClick={() => setRenaming(true)}
              title="Doble clic para renombrar"
              className="truncate text-[12px] font-semibold tracking-[0.01em] text-[var(--text-primary)]"
            >
              {column.title}
            </h2>
          )}

          {isDoneColumn ? (
            <button
              type="button"
              onClick={onOpenHistory}
              title="Ver historial de tareas archivadas"
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <Archive size={9.5} />
              <span>{archivedCount}</span>
            </button>
          ) : (
            <span className="shrink-0 text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
              {cards.length}
            </span>
          )}
        </div>

        {/* Column actions */}
        <div className="relative flex items-center gap-0.5" ref={menuRef}>
          {!isDoneColumn && (
            <button
              type="button"
              title="Nueva tarjeta"
              onClick={() => {
                if (isCollapsed) {
                  void onUpdateColumn(column.id, { collapsed: false });
                }
                onSetAddingOpen(true);
              }}
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              <Plus size={14} strokeWidth={2} />
            </button>
          )}

          <button
            type="button"
            title="Opciones de columna"
            onClick={() => setMenuOpen((o) => !o)}
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] opacity-60 transition-all hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] group-hover/col:opacity-100"
          >
            <MoreHorizontal size={14} />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-7 z-30 w-44 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-popover)] p-1.5 shadow-xl">
              <div className="px-2 py-1 text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Color
              </div>
              <div className="flex items-center gap-1.5 px-2 pb-2 pt-0.5">
                {COLUMN_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    title={c.label}
                    onClick={() => {
                      void onUpdateColumn(column.id, { color: c.id });
                      setMenuOpen(false);
                    }}
                    className={`flex h-4.5 w-4.5 cursor-pointer items-center justify-center rounded-full ${
                      column.color === c.id
                        ? "ring-1 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--surface-popover)]"
                        : "opacity-75 hover:opacity-100"
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${c.dot}`} />
                  </button>
                ))}
              </div>

              <div className="my-1 h-[1px] bg-[var(--border)]" />

              {isDoneColumn && onOpenHistory && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenHistory();
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                >
                  <History size={13} />
                  <span>Ver historial</span>
                </button>
              )}

              {!isDoneColumn && cards.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void onClearColumn(column.id);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                >
                  <Eraser size={13} />
                  <span>Limpiar tarjetas</span>
                </button>
              )}

              {canDelete && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void onDeleteColumn(column.id);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] text-[var(--danger)] transition-colors hover:bg-[var(--danger-soft)]"
                >
                  <Trash2 size={13} />
                  <span>Eliminar columna</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Auto-archive drop zone for Done column */}
      {isDoneColumn ? (
        !isCollapsed && (
          <div
            className={`flex flex-col items-center justify-center rounded-lg border border-dashed text-center transition-colors ${
              layout === "wide" ? "min-h-[160px] flex-1 px-4 py-6" : "px-3 py-3"
            } ${
              isOver
                ? "border-emerald-400/60 bg-emerald-500/10 text-emerald-400"
                : "border-[var(--border)] text-[var(--text-muted)]"
            }`}
          >
            <div
              className={`flex items-center justify-center gap-1.5 ${
                layout === "wide" ? "flex-col gap-2" : "flex-row"
              }`}
            >
              <span
                className={`flex items-center justify-center rounded-lg transition-colors ${
                  layout === "wide" ? "h-8 w-8" : "h-5 w-5"
                } ${
                  isOver
                    ? "bg-emerald-500/20 text-emerald-400"
                    : "bg-[var(--surface-elevated)] text-[var(--text-muted)]"
                }`}
              >
                <Archive size={layout === "wide" ? 15 : 12} />
              </span>
              <span className="text-[11.5px] font-medium">
                {isOver ? "Soltar para completar y archivar" : "Soltá acá para archivar"}
              </span>
            </div>

            {layout === "wide" && !isOver && (
              <p className="mt-1.5 max-w-[170px] text-[10.5px] leading-relaxed text-[var(--text-muted)]">
                Las tareas completadas se archivan automáticamente
              </p>
            )}

            {onOpenHistory && !isOver && (
              <button
                type="button"
                onClick={onOpenHistory}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] ${
                  layout === "wide" ? "mt-3.5" : "mt-2"
                }`}
              >
                <History size={11.5} />
                <span>
                  Ver historial{archivedCount > 0 ? ` (${archivedCount})` : ""}
                </span>
              </button>
            )}
          </div>
        )
      ) : (
        /* Cards list / Droppable area for active columns */
        !isCollapsed && (
          <div
            ref={setNodeRef}
            className={`flex flex-col gap-1.5 rounded-lg px-1 py-1 transition-colors ${
              layout === "wide" ? "kanso-scroll min-h-[120px] flex-1 overflow-y-auto" : "min-h-[38px]"
            } ${isOver ? "bg-[var(--accent-soft)] ring-1 ring-[var(--accent-ring)]" : ""}`}
          >
            <SortableContext items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
              {cards.map((card) => (
                <KanbanCard
                  key={card.id}
                  card={card}
                  isDoneColumn={false}
                  isFocused={focusedCardId === card.id}
                  isEditing={editingCardId === card.id}
                  editInitialField={editingCardId === card.id ? editInitialField : "title"}
                  isDimmed={editingCardId !== null && editingCardId !== card.id}
                  onToggleFocus={() => onToggleFocusCard(card.id)}
                  onClearFocus={onClearFocusCard}
                  onRequestEdit={(field) => onRequestEditCard(card.id, field)}
                  onCloseEdit={() => onCloseEditCard(card.id)}
                  onDirtyChange={(dirty) => onEditingDirtyChange(card.id, dirty)}
                  onUpdate={onUpdateCard}
                  onDelete={onDeleteCard}
                  onQuickComplete={onQuickCompleteCard}
                />
              ))}
            </SortableContext>

            {cards.length === 0 && !addingOpen && (
              <button
                type="button"
                onClick={() => onSetAddingOpen(true)}
                className="flex h-9 w-full cursor-pointer items-center justify-center rounded-lg border border-dashed border-[var(--border)] text-[11.5px] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-secondary)]"
              >
                {isOver ? "Soltar acá" : "+ Agregar tarea"}
              </button>
            )}

            {addingOpen && (
              <div
                ref={draftContainerRef}
                onBlur={handleDraftBlur}
                className="rounded-[10px] border border-[var(--accent-ring)] bg-[var(--surface-elevated)] p-2.5 shadow-[var(--card-shadow)]"
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    resetDraft();
                    onSetAddingOpen(false);
                  }
                }}
              >
                <input
                  ref={addInputRef}
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void submitNewCard();
                    }
                  }}
                  placeholder="Título de la tarea..."
                  className="w-full bg-transparent text-[13px] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />

                <textarea
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  onFocus={() => setNoteFocused(true)}
                  onBlur={() => setNoteFocused(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      void submitNewCard();
                    }
                  }}
                  rows={2}
                  placeholder="Agregar una descripción (opcional)..."
                  className="mt-1.5 w-full resize-none bg-transparent text-[12px] leading-relaxed text-[var(--text-secondary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-1.5">
                  <PriorityPicker value={newPriority} onChange={setNewPriority} />
                  <button
                    type="button"
                    title="Fecha límite (opcional)"
                    aria-pressed={showDeadline}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShowDeadline((v) => !v)}
                    className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors ${
                      showDeadline || newDueAt !== null
                        ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-secondary)]"
                    }`}
                  >
                    <CalendarClock size={13} />
                  </button>
                </div>
                {showDeadline && (
                  <div className="mt-1.5 border-t border-[var(--border)] pt-1.5">
                    <DeadlinePicker value={newDueAt} onChange={setNewDueAt} defaultOpen />
                  </div>
                )}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-t border-[var(--border)] pt-1.5 text-[10.5px] text-[var(--text-muted)]">
                  <span className="min-w-0 truncate">
                    {noteFocused ? "Ctrl+Enter guarda · Esc" : "Enter guarda · Esc"}
                  </span>
                  <div className="ml-auto flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        resetDraft();
                        onSetAddingOpen(false);
                      }}
                      className="cursor-pointer rounded px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => void submitNewCard()}
                      className="cursor-pointer rounded bg-[var(--accent)] px-2 py-0.5 text-[11px] font-medium text-white hover:opacity-90"
                    >
                      Agregar
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )
      )}
    </section>
  );
}
