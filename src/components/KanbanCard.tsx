import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AlertCircle, ArrowDown, ArrowUp, Check, Copy, Minus, Pencil, Trash2, X } from "lucide-react";
import { copyTextToClipboard, formatTaskContent } from "../lib/clipboard";
import {
  ACCENT_COLORS,
  CARD_PRIORITIES,
  normalizeCardAccent,
  getPriorityMeta,
  type Card,
  type CardPriority,
} from "../types/kanban";
import { useNow } from "../lib/time";
import { DeadlineBadge, DeadlinePicker } from "./Deadline";

interface KanbanCardProps {
  card: Card;
  isDoneColumn: boolean;
  isFocused: boolean;
  isEditing: boolean;
  editInitialField: "title" | "note";
  isDimmed: boolean;
  onToggleFocus: () => void;
  onClearFocus: () => void;
  onRequestEdit: (field?: "title" | "note") => void;
  onCloseEdit: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onUpdate: (
    id: string,
    title: string,
    note: string,
    accent: string | null,
    priority: CardPriority,
    dueAt: number | null
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onQuickComplete?: (card: Card) => Promise<void>;
}

export function PriorityBadge({ priority, muted }: { priority: CardPriority; muted?: boolean }) {
  if (!priority || priority === "none") return null;
  const meta = getPriorityMeta(priority);
  if (!meta.badgeStyle) return null;

  return (
    <span
      style={meta.badgeStyle}
      className={`inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-[1px] text-[10px] font-medium leading-tight tracking-[0.01em] ${
        muted ? "opacity-55" : ""
      }`}
    >
      <PriorityIcon priority={priority} size={10} />
      <span>{meta.shortLabel}</span>
    </span>
  );
}

export function PriorityIcon({ priority, size = 11 }: { priority: CardPriority; size?: number }) {
  switch (priority) {
    case "urgent":
      return <AlertCircle size={size} strokeWidth={2.2} />;
    case "high":
      return <ArrowUp size={size} strokeWidth={2.3} />;
    case "medium":
      return <Minus size={size} strokeWidth={2.4} />;
    case "low":
      return <ArrowDown size={size} strokeWidth={2.2} />;
    default:
      return null;
  }
}

export function PriorityPicker({
  value,
  onChange,
}: {
  value: CardPriority;
  onChange: (next: CardPriority) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {CARD_PRIORITIES.map((p) => {
        const selected = value === p.id;
        return (
          <button
            key={p.id}
            type="button"
            title={p.label}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onChange(p.id)}
            style={selected && p.badgeStyle ? p.badgeStyle : undefined}
            className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium transition-colors ${
              selected
                ? p.badgeStyle
                  ? ""
                  : "border-[var(--border-strong)] bg-[var(--surface-hover)] text-[var(--text-primary)]"
                : "border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-secondary)]"
            }`}
          >
            {p.id !== "none" && <PriorityIcon priority={p.id} size={10} />}
            <span>{p.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}

export function CopyTaskButton({
  title,
  note,
  compact = false,
}: {
  title: string;
  note: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy() {
    const content = formatTaskContent(title, note);
    if (!content) return;
    const ok = await copyTextToClipboard(content);
    if (!ok) return;
    setCopied(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setCopied(false);
    }, 1600);
  }

  return (
    <button
      type="button"
      title={copied ? "Contenido copiado" : "Copiar todo el contenido de la tarea"}
      aria-label={copied ? "Contenido copiado" : "Copiar contenido de la tarea"}
      onMouseDown={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.stopPropagation();
        }
      }}
      onClick={(e) => {
        e.stopPropagation();
        void handleCopy();
      }}
      className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border font-medium transition-colors ${
        compact ? "px-1.5 py-0.5 text-[10.5px]" : "px-2 py-1 text-[11px]"
      } ${
        copied
          ? "border-transparent bg-[var(--success-soft)] text-[var(--success)]"
          : "border-[var(--card-divider)] bg-[var(--card-field-bg)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
      }`}
    >
      {copied ? <Check size={10.5} strokeWidth={2.4} /> : <Copy size={10.5} strokeWidth={2.1} />}
      <span>{copied ? "Copiado" : "Copiar"}</span>
    </button>
  );
}

export function KanbanCard({
  card,
  isDoneColumn,
  isFocused,
  isEditing,
  editInitialField,
  isDimmed,
  onToggleFocus,
  onClearFocus,
  onRequestEdit,
  onCloseEdit,
  onDirtyChange,
  onUpdate,
  onDelete,
  onQuickComplete,
}: KanbanCardProps) {
  const [title, setTitle] = useState(card.title);
  const [note, setNote] = useState(card.note);
  const [accent, setAccent] = useState<string | null>(normalizeCardAccent(card.accent));
  const [priority, setPriority] = useState<CardPriority>(card.priority ?? "none");
  const [dueAt, setDueAt] = useState<number | null>(card.dueAt ?? null);
  const [saving, setSaving] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement>(null);
  const now = useNow();

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: card.id,
    disabled: isEditing,
    data: { type: "card", card },
  });

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      cardRef.current = node;
      setNodeRef(node);
    },
    [setNodeRef]
  );

  // Sync draft state from persisted card when not actively editing
  useEffect(() => {
    if (!isEditing) {
      setTitle(card.title);
      setNote(card.note);
      setAccent(normalizeCardAccent(card.accent));
      setPriority(card.priority ?? "none");
      setDueAt(card.dueAt ?? null);
    }
  }, [card.title, card.note, card.accent, card.priority, card.dueAt, isEditing]);

  // Notify parent when edit draft diverges from saved card (avoids losing edits)
  useEffect(() => {
    if (!isEditing) return;
    const dirty =
      title !== card.title ||
      note !== card.note ||
      normalizeCardAccent(accent) !== normalizeCardAccent(card.accent) ||
      priority !== (card.priority ?? "none") ||
      dueAt !== (card.dueAt ?? null);
    onDirtyChange(dirty);
  }, [isEditing, title, note, accent, priority, dueAt, card, onDirtyChange]);

  // Auto-focus requested field when entering edit mode and keep card in view
  useEffect(() => {
    if (!isEditing) return;
    cardRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (editInitialField === "note" && noteTextareaRef.current) {
      const el = noteTextareaRef.current;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    } else if (titleInputRef.current) {
      const el = titleInputRef.current;
      el.focus();
      el.setSelectionRange(0, el.value.length, "backward");
      el.scrollLeft = 0;
    }
  }, [isEditing, editInitialField]);

  // Keep focused (expanded) card in view and focusable for Enter / Esc
  useEffect(() => {
    if (!isFocused || isEditing) return;
    const el = cardRef.current;
    if (!el) return;
    el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (!el.contains(document.activeElement)) {
      el.focus({ preventScroll: true });
    }
  }, [isFocused, isEditing]);

  // Auto-size note textarea while editing
  useLayoutEffect(() => {
    if (!isEditing) return;
    const el = noteTextareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 192)}px`;
  }, [isEditing, note]);

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : undefined,
  };

  async function handleSave() {
    const trimmed = title.trim();
    if (!trimmed) {
      setTitle(card.title);
      onCloseEdit();
      return;
    }
    setSaving(true);
    try {
      await onUpdate(card.id, trimmed, note.trim(), normalizeCardAccent(accent), priority, dueAt);
      onCloseEdit();
    } finally {
      setSaving(false);
    }
  }

  function handleCancel() {
    setTitle(card.title);
    setNote(card.note);
    setAccent(normalizeCardAccent(card.accent));
    setPriority(card.priority ?? "none");
    setDueAt(card.dueAt ?? null);
    onCloseEdit();
  }

  async function handleDelete() {
    if (isEditing) onCloseEdit();
    onClearFocus();
    await onDelete(card.id);
  }

  if (isEditing) {
    const editAccent = normalizeCardAccent(accent);
    return (
      <div
        ref={setRefs}
        style={style}
        data-kanso-card="true"
        data-editing="true"
        data-accent={editAccent ?? undefined}
        className="kanso-card w-full min-w-0 rounded-[10px] border p-2.5 transition-[background-color,border-color,box-shadow] duration-150"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            handleCancel();
          }
        }}
      >
        {/* Mode header so editing focus feels unmistakably distinct */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent)]">
            <Pencil size={9.5} strokeWidth={2.2} />
            <span>Editando</span>
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <CopyTaskButton title={title} note={note} compact />
            <button
              type="button"
              title="Cancelar edición (Esc)"
              aria-label="Cancelar edición"
              onClick={handleCancel}
              className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              <X size={12.5} />
            </button>
          </div>
        </div>

        <input
          ref={titleInputRef}
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void handleSave();
            }
          }}
          placeholder="Título de la tarea"
          className="kanso-card-field w-full rounded-md px-2 py-1.5 text-[13px] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
        />

        <textarea
          ref={noteTextareaRef}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              void handleSave();
            }
          }}
          rows={2}
          placeholder="Agregar una descripción (opcional)..."
          className="kanso-card-field kanso-card-note kanso-scroll mt-1.5 max-h-48 w-full resize-none overflow-y-auto rounded-md px-2 py-1.5 text-[12px] leading-relaxed placeholder:text-[var(--text-muted)]"
        />

        {/* Priority selector */}
        <div className="kanso-card-divider mt-2 border-t pt-2">
          <PriorityPicker value={priority} onChange={setPriority} />
        </div>

        {/* Optional deadline */}
        <div className="kanso-card-divider mt-2 border-t pt-2">
          <DeadlinePicker value={dueAt} onChange={setDueAt} />
        </div>

        {/* Pastel color selector (live-previews on card background) */}
        <div className="kanso-card-divider mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 border-t pt-2">
          <span className="text-[10.5px] font-medium text-[var(--text-muted)]">Color</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {ACCENT_COLORS.map((c) => {
              const selected = editAccent === c.id;
              return (
                <button
                  key={c.id ?? "none"}
                  type="button"
                  title={c.label}
                  aria-label={`Color ${c.label}`}
                  aria-pressed={selected}
                  onClick={() => setAccent(c.id)}
                  className={`flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform ${
                    selected
                      ? "scale-110 ring-1.5 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--card-bg)]"
                      : "opacity-80 hover:opacity-100"
                  }`}
                >
                  {c.swatchStyle ? (
                    <span
                      style={c.swatchStyle}
                      className="h-3.5 w-3.5 rounded-full border"
                    />
                  ) : (
                    <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                      <X size={8.5} strokeWidth={2.5} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Responsive footer actions (never clips even in narrow columns) */}
        <div className="kanso-card-divider mt-2 flex flex-wrap items-center justify-between gap-2 border-t pt-2">
          <button
            type="button"
            title="Eliminar tarjeta"
            aria-label="Eliminar tarjeta"
            onClick={() => void handleDelete()}
            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
          >
            <Trash2 size={13} />
          </button>

          <div className="ml-auto flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={handleCancel}
              className="cursor-pointer rounded-md px-2 py-1 text-[11.5px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="cursor-pointer rounded-md bg-[var(--accent)] px-2.5 py-1 text-[11.5px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              Guardar
            </button>
          </div>
        </div>
      </div>
    );
  }

  const cardAccent = normalizeCardAccent(card.accent);
  const isOverdue = !isDoneColumn && card.dueAt !== null && card.dueAt <= now;
  const isUrgent = !isDoneColumn && (card.priority === "urgent" || isOverdue);

  return (
    <div
      ref={setRefs}
      style={style}
      data-kanso-card="true"
      data-accent={cardAccent ?? undefined}
      data-focused={isFocused ? "true" : undefined}
      data-urgent={isUrgent ? "true" : undefined}
      aria-expanded={isFocused}
      {...attributes}
      {...listeners}
      onClick={(e) => {
        // Ignore the 2nd+ click of a double-click so edit mode opens without flickering
        if (e.detail >= 2) return;
        onToggleFocus();
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        const target = e.target as HTMLElement;
        const field = target.closest("[data-card-note]") ? "note" : "title";
        onRequestEdit(field);
      }}
      onKeyDown={(e) => {
        if (isFocused) {
          if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            onRequestEdit("title");
            return;
          }
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onClearFocus();
            return;
          }
        }
        listeners?.onKeyDown?.(e);
      }}
      className={`kanso-card kanso-card-interactive group relative min-w-0 cursor-grab rounded-[10px] border px-3 py-2.5 transition-[background-color,border-color,box-shadow,opacity] duration-150 focus:outline-none active:cursor-grabbing ${
        isDimmed ? "opacity-55 hover:opacity-100" : ""
      }`}
    >
      <div className="min-w-0 pr-6">
        <p
          className={`break-words text-[13px] font-medium leading-[1.38] ${
            isDoneColumn
              ? "text-[var(--text-secondary)] line-through decoration-[var(--text-muted)]"
              : "text-[var(--text-primary)]"
          }`}
        >
          {card.title}
        </p>

        {card.note ? (
          <p
            data-card-note="true"
            className={`kanso-card-note mt-1 whitespace-pre-line break-words text-[11.5px] leading-[1.45] ${
              isFocused ? "" : "line-clamp-2"
            }`}
          >
            {card.note}
          </p>
        ) : (
          isFocused && (
            <p
              data-card-note="true"
              className="mt-1.5 text-[11px] italic text-[var(--text-muted)]"
            >
              Sin descripción
            </p>
          )
        )}

        <CardMeta card={card} isDoneColumn={isDoneColumn} />
      </div>

      {/* Expanded single-click focus bar */}
      {isFocused && (
        <div
          className="kanso-card-divider mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-t pt-2"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <span className="min-w-0 truncate text-[10.5px] text-[var(--text-muted)]">
            Doble clic para editar
          </span>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <CopyTaskButton title={card.title} note={card.note} />
            <button
              type="button"
              title="Editar tarea (doble clic o Enter)"
              onClick={() => onRequestEdit("title")}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-1 text-[11px] font-medium text-[var(--accent)] transition-opacity hover:opacity-85"
            >
              <Pencil size={10.5} strokeWidth={2.2} />
              <span>Editar</span>
            </button>
          </div>
        </div>
      )}

      {/* Hover / focused quick action */}
      <div
        className={`absolute right-2 top-2 flex items-center gap-0.5 transition-opacity ${
          isFocused ? "opacity-100" : "opacity-0 group-hover:opacity-100"
        }`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        {!isDoneColumn && onQuickComplete ? (
          <button
            type="button"
            title="Completar y archivar"
            aria-label="Completar y archivar"
            onClick={() => void onQuickComplete(card)}
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-emerald-500/15 hover:text-emerald-400"
          >
            <Check size={13} strokeWidth={2.2} />
          </button>
        ) : (
          <button
            type="button"
            title="Eliminar tarjeta"
            aria-label="Eliminar tarjeta"
            onClick={() => void handleDelete()}
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
          >
            <Trash2 size={12.5} strokeWidth={1.9} />
          </button>
        )}
      </div>
    </div>
  );
}

function CardMeta({ card, isDoneColumn }: { card: Card; isDoneColumn: boolean }) {
  const hasPriority = card.priority && card.priority !== "none";
  if (!hasPriority && card.dueAt === null) return null;
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1">
      {hasPriority && <PriorityBadge priority={card.priority} muted={isDoneColumn} />}
      {card.dueAt !== null && <DeadlineBadge dueAt={card.dueAt} done={isDoneColumn} />}
    </div>
  );
}

export function KanbanCardOverlay({ card, isDoneColumn }: { card: Card; isDoneColumn: boolean }) {
  const cardAccent = normalizeCardAccent(card.accent);
  return (
    <div
      data-accent={cardAccent ?? undefined}
      className="kanso-card w-full cursor-grabbing rounded-[10px] border px-3 py-2.5 shadow-[var(--card-drag-shadow)] ring-1 ring-[var(--accent-ring)] scale-[1.02]"
    >
      <div className="min-w-0">
        <p
          className={`break-words text-[13px] font-medium leading-[1.38] ${
            isDoneColumn
              ? "text-[var(--text-secondary)] line-through decoration-[var(--text-muted)]"
              : "text-[var(--text-primary)]"
          }`}
        >
          {card.title}
        </p>
        {card.note && (
          <p className="kanso-card-note mt-1 line-clamp-2 whitespace-pre-line break-words text-[11.5px] leading-[1.4]">
            {card.note}
          </p>
        )}
        <CardMeta card={card} isDoneColumn={isDoneColumn} />
      </div>
    </div>
  );
}
