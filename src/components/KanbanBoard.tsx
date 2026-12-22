import { useCallback, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import type { Card, CardPriority, Column, LayoutMode } from "../types/kanban";
import { KanbanCardOverlay } from "./KanbanCard";
import { KanbanColumn } from "./KanbanColumn";

interface KanbanBoardProps {
  columns: Column[];
  cards: Card[];
  archivedCount: number;
  layout: LayoutMode;
  addingColumnId: string | null;
  onSetAddingColumnId: (id: string | null) => void;
  onCardsLocalChange: (nextCards: Card[]) => void;
  onMoveCardPersist: (cardId: string, targetColumnId: string, targetIndex: number) => Promise<void>;
  onArchiveCard: (cardId: string) => Promise<void>;
  onOpenHistory: () => void;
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
  onCreateColumn: (title: string) => Promise<void>;
  onUpdateColumn: (id: string, patch: { title?: string; color?: string; collapsed?: boolean }) => Promise<void>;
  onClearColumn: (id: string) => Promise<void>;
  onDeleteColumn: (id: string) => Promise<void>;
}

const collisionDetectionStrategy: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args);
  if (pointerHits.length > 0) {
    return pointerHits;
  }
  return closestCorners(args);
};

export function KanbanBoard({
  columns,
  cards,
  archivedCount,
  layout,
  addingColumnId,
  onSetAddingColumnId,
  onCardsLocalChange,
  onMoveCardPersist,
  onArchiveCard,
  onOpenHistory,
  onCreateCard,
  onUpdateCard,
  onDeleteCard,
  onCreateColumn,
  onUpdateColumn,
  onClearColumn,
  onDeleteColumn,
}: KanbanBoardProps) {
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [focusedCardId, setFocusedCardId] = useState<string | null>(null);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editInitialField, setEditInitialField] = useState<"title" | "note">("title");
  const [addingNewCol, setAddingNewCol] = useState(false);
  const [newColTitle, setNewColTitle] = useState("");
  const cardsSnapshotRef = useRef<Card[]>(cards);
  const editingDirtyRef = useRef(false);
  const editingCardIdRef = useRef<string | null>(null);
  editingCardIdRef.current = editingCardId;

  const handleToggleFocusCard = useCallback((cardId: string) => {
    setFocusedCardId((prev) => (prev === cardId ? null : cardId));
  }, []);

  const handleRequestEditCard = useCallback((cardId: string, field: "title" | "note" = "title") => {
    const current = editingCardIdRef.current;
    if (current && current !== cardId && editingDirtyRef.current) {
      return;
    }
    editingDirtyRef.current = false;
    setEditInitialField(field);
    setFocusedCardId(cardId);
    setEditingCardId(cardId);
  }, []);

  const handleCloseEditCard = useCallback((cardId: string) => {
    if (editingCardIdRef.current === cardId) {
      editingDirtyRef.current = false;
      setEditingCardId(null);
    }
  }, []);

  const handleEditingDirtyChange = useCallback((cardId: string, dirty: boolean) => {
    if (editingCardIdRef.current === cardId) {
      editingDirtyRef.current = dirty;
    }
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const doneColumnIds = useMemo(
    () => new Set(columns.filter((c) => c.isDone).map((c) => c.id)),
    [columns]
  );

  const activeColumnsCount = useMemo(
    () => columns.filter((c) => !c.isDone).length,
    [columns]
  );

  const cardsByColumn = useMemo(() => {
    const map = new Map<string, Card[]>();
    for (const col of columns) {
      map.set(col.id, []);
    }
    const sorted = [...cards].sort((a, b) => a.position - b.position);
    for (const card of sorted) {
      const list = map.get(card.columnId);
      if (list) list.push(card);
    }
    return map;
  }, [columns, cards]);

  const activeCard = useMemo(
    () => (activeCardId ? cards.find((c) => c.id === activeCardId) ?? null : null),
    [activeCardId, cards]
  );

  const resolveColumnId = useCallback(
    (overId: string, currentCards: Card[]): string | null => {
      if (overId.startsWith("col:")) {
        return overId.slice(4);
      }
      const overCard = currentCards.find((c) => c.id === overId);
      return overCard ? overCard.columnId : null;
    },
    []
  );

  function computeReorderedCards(
    currentCards: Card[],
    draggedId: string,
    targetColId: string,
    overId: string
  ): { nextCards: Card[]; targetIndex: number } | null {
    const dragged = currentCards.find((c) => c.id === draggedId);
    if (!dragged) return null;

    const sourceColId = dragged.columnId;
    const targetList = currentCards
      .filter((c) => c.columnId === targetColId && c.id !== draggedId)
      .sort((a, b) => a.position - b.position);

    let insertIndex = targetList.length;
    if (!overId.startsWith("col:")) {
      const overIdx = targetList.findIndex((c) => c.id === overId);
      if (overIdx >= 0) {
        insertIndex = overIdx;
      }
    }

    const updatedDragged: Card = { ...dragged, columnId: targetColId };
    targetList.splice(insertIndex, 0, updatedDragged);

    const reindexedTarget = targetList.map((c, idx) => ({ ...c, position: idx }));
    const reindexedSource =
      sourceColId === targetColId
        ? []
        : currentCards
            .filter((c) => c.columnId === sourceColId && c.id !== draggedId)
            .sort((a, b) => a.position - b.position)
            .map((c, idx) => ({ ...c, position: idx }));

    const untouched = currentCards.filter(
      (c) => c.columnId !== targetColId && c.columnId !== sourceColId
    );

    return {
      nextCards: [...untouched, ...reindexedSource, ...reindexedTarget],
      targetIndex: insertIndex,
    };
  }

  function handleDragStart(event: DragStartEvent) {
    cardsSnapshotRef.current = cards;
    setFocusedCardId(null);
    setActiveCardId(String(event.active.id));
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const activeItem = cards.find((c) => c.id === activeId);
    if (!activeItem) return;

    const targetColId = resolveColumnId(overId, cards);
    if (!targetColId) return;

    // Never insert card preview into an auto-archive done column; it highlights and archives on drop.
    if (doneColumnIds.has(targetColId)) return;

    // Only move optimistically during dragOver when crossing between columns;
    // intra-column sorting is handled smoothly by SortableContext transforms and committed in onDragEnd.
    if (activeItem.columnId !== targetColId) {
      const result = computeReorderedCards(cards, activeId, targetColId, overId);
      if (result) {
        onCardsLocalChange(result.nextCards);
      }
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActiveCardId(null);

    if (!over) {
      onCardsLocalChange(cardsSnapshotRef.current);
      return;
    }

    const activeId = String(active.id);
    const overId = String(over.id);
    const currentCard = cards.find((c) => c.id === activeId);
    if (!currentCard) return;

    const targetColId = resolveColumnId(overId, cards) ?? currentCard.columnId;

    // Dropping on a done column completes and archives the card immediately
    if (doneColumnIds.has(targetColId)) {
      if (focusedCardId === activeId) setFocusedCardId(null);
      if (editingCardId === activeId) {
        editingDirtyRef.current = false;
        setEditingCardId(null);
      }
      onCardsLocalChange(cardsSnapshotRef.current.filter((c) => c.id !== activeId));
      void onArchiveCard(activeId);
      return;
    }

    const colCards = cards
      .filter((c) => c.columnId === targetColId)
      .sort((a, b) => a.position - b.position);

    let finalIndex = colCards.findIndex((c) => c.id === activeId);

    // Handle intra-column reordering cleanly with arrayMove
    if (!overId.startsWith("col:") && activeId !== overId) {
      const oldIdx = colCards.findIndex((c) => c.id === activeId);
      const newIdx = colCards.findIndex((c) => c.id === overId);
      if (oldIdx !== -1 && newIdx !== -1 && oldIdx !== newIdx) {
        const reorderedCol = arrayMove(colCards, oldIdx, newIdx).map((c, idx) => ({
          ...c,
          position: idx,
        }));
        const others = cards.filter((c) => c.columnId !== targetColId);
        onCardsLocalChange([...others, ...reorderedCol]);
        finalIndex = newIdx;
      }
    }

    void onMoveCardPersist(activeId, targetColId, Math.max(0, finalIndex));
  }

  function handleDragCancel() {
    setActiveCardId(null);
    onCardsLocalChange(cardsSnapshotRef.current);
  }

  async function handleQuickComplete(card: Card) {
    if (focusedCardId === card.id) setFocusedCardId(null);
    if (editingCardId === card.id) {
      editingDirtyRef.current = false;
      setEditingCardId(null);
    }
    onCardsLocalChange(cards.filter((c) => c.id !== card.id));
    await onArchiveCard(card.id);
  }

  async function submitNewColumn() {
    const trimmed = newColTitle.trim();
    setAddingNewCol(false);
    setNewColTitle("");
    if (!trimmed) return;
    await onCreateColumn(trimmed);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetectionStrategy}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <main
        onMouseDown={(e) => {
          if (!(e.target as HTMLElement).closest("[data-kanso-card]")) {
            setFocusedCardId(null);
          }
        }}
        className={`kanso-scroll flex-1 overflow-auto p-3 ${
          layout === "wide" ? "flex items-stretch gap-2.5" : "flex flex-col gap-2.5"
        }`}
      >
        {columns.map((col) => (
          <KanbanColumn
            key={col.id}
            column={col}
            cards={cardsByColumn.get(col.id) ?? []}
            layout={layout}
            isDoneColumn={col.isDone}
            archivedCount={archivedCount}
            canDelete={col.isDone ? columns.length > 1 : activeColumnsCount > 1}
            addingOpen={!col.isDone && addingColumnId === col.id}
            focusedCardId={focusedCardId}
            editingCardId={editingCardId}
            editInitialField={editInitialField}
            onToggleFocusCard={handleToggleFocusCard}
            onClearFocusCard={() => setFocusedCardId(null)}
            onRequestEditCard={handleRequestEditCard}
            onCloseEditCard={handleCloseEditCard}
            onEditingDirtyChange={handleEditingDirtyChange}
            onSetAddingOpen={(open) => {
              if (open) setFocusedCardId(null);
              onSetAddingColumnId(open && !col.isDone ? col.id : null);
            }}
            onCreateCard={onCreateCard}
            onUpdateCard={onUpdateCard}
            onDeleteCard={onDeleteCard}
            onQuickCompleteCard={handleQuickComplete}
            onOpenHistory={onOpenHistory}
            onUpdateColumn={onUpdateColumn}
            onClearColumn={onClearColumn}
            onDeleteColumn={onDeleteColumn}
          />
        ))}

        {/* Discreet + Add Column control */}
        {addingNewCol ? (
          <div
            className={`shrink-0 rounded-xl border border-[var(--accent-ring)] bg-[var(--surface-elevated)] p-2.5 ${
              layout === "wide" ? "w-56 self-start" : "w-full"
            }`}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setAddingNewCol(false);
                setNewColTitle("");
              }
            }}
          >
            <input
              autoFocus
              type="text"
              value={newColTitle}
              onChange={(e) => setNewColTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void submitNewColumn();
                }
              }}
              placeholder="Nombre de la columna..."
              className="w-full bg-transparent text-[12.5px] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-end gap-1">
              <button
                type="button"
                onClick={() => {
                  setAddingNewCol(false);
                  setNewColTitle("");
                }}
                className="cursor-pointer rounded-md px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void submitNewColumn()}
                className="cursor-pointer rounded-md bg-[var(--accent)] px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90"
              >
                Crear
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            title="Nueva columna"
            aria-label="Nueva columna"
            onClick={() => setAddingNewCol(true)}
            className={`flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border)] text-[12px] font-medium text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-secondary)] ${
              layout === "wide" ? "h-10 w-10 self-start" : "h-9 w-full"
            }`}
          >
            <Plus size={14} />
            {layout !== "wide" && <span>Nueva columna</span>}
          </button>
        )}
      </main>

      <DragOverlay dropAnimation={{ duration: 150, easing: "cubic-bezier(0.18, 0.67, 0.6, 1.22)" }}>
        {activeCard ? (
          <KanbanCardOverlay
            card={activeCard}
            isDoneColumn={doneColumnIds.has(activeCard.columnId)}
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
