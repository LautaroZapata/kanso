import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { CheckCircle2, RotateCcw } from "lucide-react";
import { ArchiveView } from "./components/ArchiveView";
import { Header } from "./components/Header";
import { KanbanBoard } from "./components/KanbanBoard";
import { SettingsPopover } from "./components/SettingsPopover";
import { api } from "./lib/api";
import { NowContext, useClock } from "./lib/time";
import type {
  ArchivedCard,
  BoardState,
  Card,
  CardPriority,
  LayoutMode,
  ThemeMode,
} from "./types/kanban";

const CLOSE_ANIMATION_MS = 165;
const UNDO_TOAST_MS = 5_000;

export function App() {
  const [board, setBoard] = useState<BoardState | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [archivedCards, setArchivedCards] = useState<ArchivedCard[]>([]);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [undoToast, setUndoToast] = useState<{ id: string; title: string } | null>(null);
  const [autostart, setAutostart] = useState(false);
  const [addingColumnId, setAddingColumnId] = useState<string | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const historyOpenRef = useRef(false);
  const now = useClock();

  useEffect(() => {
    historyOpenRef.current = historyOpen;
  }, [historyOpen]);

  const dismissUndoToast = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoToast(null);
  }, []);

  const loadBoard = useCallback(async () => {
    try {
      const [state, autoEnabled] = await Promise.all([
        api.getBoardState(),
        api.getAutostartEnabled().catch(() => false),
      ]);
      setBoard(state);
      setAutostart(autoEnabled);
    } catch (err) {
      console.error("Error cargando Kanso:", err);
    }
  }, []);

  const loadArchive = useCallback(async () => {
    setArchiveLoading(true);
    try {
      const list = await api.getArchivedCards();
      setArchivedCards(list);
    } catch (err) {
      console.error("Error cargando historial:", err);
    } finally {
      setArchiveLoading(false);
    }
  }, []);

  useEffect(() => {
    if (historyOpen) {
      void loadArchive();
    }
  }, [historyOpen, loadArchive]);

  useEffect(() => {
    void loadBoard();
    api
      .getDrawerVisible()
      .then((visible) => {
        if (visible) {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => setDrawerOpen(true));
          });
        }
      })
      .catch(() => {});
  }, [loadBoard]);

  // Apply theme attribute to root
  useEffect(() => {
    const theme = board?.settings.theme ?? "dark";
    document.documentElement.setAttribute("data-theme", theme);
  }, [board?.settings.theme]);

  // Listen to Rust drawer lifecycle & tray sync events
  useEffect(() => {
    const unlisteners: Array<() => void> = [];

    const setup = async () => {
      unlisteners.push(
        await listen("drawer:open", () => {
          if (hideTimerRef.current !== null) {
            window.clearTimeout(hideTimerRef.current);
            hideTimerRef.current = null;
          }
          // Double RAF ensures the closed transform paints before sliding in
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              setDrawerOpen(true);
            });
          });
        })
      );

      unlisteners.push(
        await listen("drawer:close", () => {
          setSettingsOpen(false);
          setHistoryOpen(false);
          setAddingColumnId(null);
          dismissUndoToast();
          setDrawerOpen(false);
          if (hideTimerRef.current !== null) {
            window.clearTimeout(hideTimerRef.current);
          }
          hideTimerRef.current = window.setTimeout(() => {
            hideTimerRef.current = null;
            void api.completeHideDrawer();
          }, CLOSE_ANIMATION_MS);
        })
      );

      unlisteners.push(
        await listen<boolean>("settings:pinned", (e) => {
          setBoard((prev) =>
            prev ? { ...prev, settings: { ...prev.settings, pinned: e.payload } } : prev
          );
        })
      );

      unlisteners.push(
        await listen("board:changed", () => {
          void loadBoard();
          if (historyOpenRef.current) {
            void loadArchive();
          }
        })
      );

      unlisteners.push(
        await listen<boolean>("settings:autostart", (e) => {
          setAutostart(e.payload);
        })
      );
    };

    void setup();

    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, [loadBoard, loadArchive, dismissUndoToast]);

  // Keyboard shortcuts inside drawer (Esc to close/back, N for quick add, H for history)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if (e.key === "Escape") {
        if (e.defaultPrevented) {
          return;
        }
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (historyOpen && !inInput) {
          setHistoryOpen(false);
          return;
        }
        if (!inInput) {
          void api.requestCloseDrawer();
        }
        return;
      }

      if (!inInput && !e.ctrlKey && !e.altKey && !e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === "n") {
          const firstActive = board?.columns.find((c) => !c.isDone) ?? board?.columns[0];
          if (firstActive) {
            e.preventDefault();
            setSettingsOpen(false);
            setHistoryOpen(false);
            if (firstActive.collapsed && board?.settings.layout === "compact") {
              void api
                .updateColumn(firstActive.id, { collapsed: false })
                .then((updated) =>
                  setBoard((prev) =>
                    prev
                      ? {
                          ...prev,
                          columns: prev.columns.map((c) => (c.id === updated.id ? updated : c)),
                        }
                      : prev
                  )
                )
                .catch(() => {});
            }
            setAddingColumnId(firstActive.id);
          }
        } else if (key === "h") {
          e.preventDefault();
          setSettingsOpen(false);
          setAddingColumnId(null);
          setHistoryOpen((open) => !open);
        }
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [board, settingsOpen, historyOpen]);

  const activeCount = useMemo(() => {
    if (!board) return 0;
    const doneIds = new Set(board.columns.filter((c) => c.isDone).map((c) => c.id));
    return board.cards.filter((c) => !doneIds.has(c.columnId)).length;
  }, [board]);

  function openHistory() {
    setSettingsOpen(false);
    setAddingColumnId(null);
    dismissUndoToast();
    setHistoryOpen(true);
  }

  async function handleCreateCard(
    columnId: string,
    title: string,
    note: string,
    priority: CardPriority,
    dueAt: number | null
  ) {
    const created = await api.createCard(columnId, title, note, null, priority, dueAt);
    setBoard((prev) => (prev ? { ...prev, cards: [...prev.cards, created] } : prev));
  }

  async function handleUpdateCard(
    id: string,
    title: string,
    note: string,
    accent: string | null,
    priority: CardPriority,
    dueAt: number | null
  ) {
    const updated = await api.updateCard(id, title, note, accent, priority, dueAt);
    setBoard((prev) =>
      prev
        ? { ...prev, cards: prev.cards.map((c) => (c.id === id ? updated : c)) }
        : prev
    );
  }

  async function handleDeleteCard(id: string) {
    await api.deleteCard(id);
    await loadBoard();
  }

  function handleCardsLocalChange(nextCards: Card[]) {
    setBoard((prev) => (prev ? { ...prev, cards: nextCards } : prev));
  }

  async function handleMoveCardPersist(
    cardId: string,
    targetColumnId: string,
    targetIndex: number
  ) {
    try {
      await api.moveCard(cardId, targetColumnId, targetIndex);
    } finally {
      await loadBoard();
    }
  }

  async function handleArchiveCard(cardId: string) {
    try {
      const archived = await api.archiveCard(cardId);
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
      setUndoToast({ id: archived.id, title: archived.title });
      undoTimerRef.current = window.setTimeout(() => {
        undoTimerRef.current = null;
        setUndoToast(null);
      }, UNDO_TOAST_MS);
    } finally {
      await loadBoard();
      if (historyOpenRef.current) {
        await loadArchive();
      }
    }
  }

  async function handleRestoreArchivedCard(id: string) {
    dismissUndoToast();
    await api.restoreArchivedCard(id);
    await Promise.all([loadBoard(), historyOpenRef.current ? loadArchive() : Promise.resolve()]);
  }

  async function handleDeleteArchivedCard(id: string) {
    await api.deleteArchivedCard(id);
    setArchivedCards((prev) => prev.filter((c) => c.id !== id));
    await loadBoard();
  }

  async function handleClearArchivedCards() {
    await api.clearArchivedCards();
    setArchivedCards([]);
    await loadBoard();
  }

  async function handleCreateColumn(title: string) {
    await api.createColumn(title, "slate");
    await loadBoard();
  }

  async function handleUpdateColumn(
    id: string,
    patch: { title?: string; color?: string; collapsed?: boolean }
  ) {
    const updated = await api.updateColumn(id, patch);
    setBoard((prev) =>
      prev
        ? { ...prev, columns: prev.columns.map((c) => (c.id === id ? updated : c)) }
        : prev
    );
  }

  async function handleClearColumn(id: string) {
    await api.clearColumnCards(id);
    await loadBoard();
  }

  async function handleDeleteColumn(id: string) {
    await api.deleteColumn(id);
    await loadBoard();
  }

  async function handleToggleLayout() {
    if (!board) return;
    const next: LayoutMode = board.settings.layout === "compact" ? "wide" : "compact";
    const settings = await api.setLayout(next);
    setBoard((prev) => (prev ? { ...prev, settings } : prev));
  }

  async function handleTogglePin() {
    if (!board) return;
    const settings = await api.setPinned(!board.settings.pinned);
    setBoard((prev) => (prev ? { ...prev, settings } : prev));
  }

  async function handleChangeTheme(theme: ThemeMode) {
    const settings = await api.setTheme(theme);
    setBoard((prev) => (prev ? { ...prev, settings } : prev));
  }

  async function handleChangeHideOnBlur(enabled: boolean) {
    const settings = await api.setHideOnBlur(enabled);
    setBoard((prev) => (prev ? { ...prev, settings } : prev));
  }

  async function handleChangeAutostart(enabled: boolean) {
    const actual = await api.setAutostartEnabled(enabled);
    setAutostart(actual);
  }

  async function handleChangeShortcut(shortcut: string): Promise<string | null> {
    try {
      const settings = await api.setGlobalShortcut(shortcut);
      setBoard((prev) => (prev ? { ...prev, settings } : prev));
      return null;
    } catch (err) {
      return typeof err === "string" ? err : "No se pudo registrar ese atajo";
    }
  }

  if (!board) {
    return <div className="h-full w-full bg-transparent" />;
  }

  return (
    <NowContext.Provider value={now}>
    {/* Transparent outer gutter: 28px left shadow breathing room + 12px inset top/right/bottom */}
    <div
      className="flex h-full w-full py-3 pl-7 pr-3"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !board.settings.pinned && board.settings.hideOnBlur) {
          void api.requestCloseDrawer();
        }
      }}
    >
      <div
        data-state={drawerOpen ? "open" : "closed"}
        className="drawer-panel relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] backdrop-blur-xl"
      >
        <Header
          activeCount={activeCount}
          archivedCount={board.archivedCount}
          layout={board.settings.layout}
          pinned={board.settings.pinned}
          theme={board.settings.theme}
          historyOpen={historyOpen}
          settingsOpen={settingsOpen}
          onToggleHistory={() => {
            setSettingsOpen(false);
            setAddingColumnId(null);
            dismissUndoToast();
            setHistoryOpen((o) => !o);
          }}
          onToggleLayout={() => void handleToggleLayout()}
          onTogglePin={() => void handleTogglePin()}
          onToggleTheme={() =>
            void handleChangeTheme(board.settings.theme === "dark" ? "light" : "dark")
          }
          onToggleSettings={() => setSettingsOpen((o) => !o)}
          onClose={() => void api.requestCloseDrawer()}
        />

        {settingsOpen && (
          <SettingsPopover
            settings={board.settings}
            autostart={autostart}
            dbPath={board.dbPath}
            onClose={() => setSettingsOpen(false)}
            onChangeTheme={handleChangeTheme}
            onChangeHideOnBlur={handleChangeHideOnBlur}
            onChangeAutostart={handleChangeAutostart}
            onChangeShortcut={handleChangeShortcut}
          />
        )}

        {historyOpen ? (
          <ArchiveView
            cards={archivedCards}
            loading={archiveLoading}
            layout={board.settings.layout}
            onBack={() => setHistoryOpen(false)}
            onRestore={handleRestoreArchivedCard}
            onDelete={handleDeleteArchivedCard}
            onClearAll={handleClearArchivedCards}
          />
        ) : (
          <KanbanBoard
            columns={board.columns}
            cards={board.cards}
            archivedCount={board.archivedCount}
            layout={board.settings.layout}
            addingColumnId={addingColumnId}
            onSetAddingColumnId={setAddingColumnId}
            onCardsLocalChange={handleCardsLocalChange}
            onMoveCardPersist={handleMoveCardPersist}
            onArchiveCard={handleArchiveCard}
            onOpenHistory={openHistory}
            onCreateCard={handleCreateCard}
            onUpdateCard={handleUpdateCard}
            onDeleteCard={handleDeleteCard}
            onCreateColumn={handleCreateColumn}
            onUpdateColumn={handleUpdateColumn}
            onClearColumn={handleClearColumn}
            onDeleteColumn={handleDeleteColumn}
          />
        )}

        {/* Transient undo banner after auto-archiving a task */}
        {undoToast && !historyOpen && (
          <div className="pointer-events-none absolute inset-x-3 bottom-9 z-30 flex justify-center">
            <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-popover)] px-3 py-2 text-[11.5px] shadow-xl">
              <CheckCircle2 size={13.5} className="shrink-0 text-emerald-400" />
              <span className="truncate text-[var(--text-primary)]">
                Archivada: <span className="font-medium">{undoToast.title}</span>
              </span>
              <button
                type="button"
                onClick={() => void handleRestoreArchivedCard(undoToast.id)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-medium text-[var(--accent)] transition-opacity hover:opacity-85"
              >
                <RotateCcw size={11} />
                <span>Deshacer</span>
              </button>
              <button
                type="button"
                onClick={openHistory}
                className="shrink-0 cursor-pointer rounded-md px-1.5 py-0.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                Historial
              </button>
            </div>
          </div>
        )}

        {/* Subtle minimalist footer shortcut bar */}
        <footer className="flex h-7 shrink-0 items-center justify-between border-t border-[var(--border)] px-3.5 text-[10.5px] text-[var(--text-muted)]">
          {historyOpen ? (
            <>
              <span>
                <kbd className="font-sans font-medium text-[var(--text-secondary)]">Esc</kbd>{" "}
                volver al tablero
              </span>
              <span>{board.settings.pinned ? "Fijado" : "H tablero"}</span>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <span>
                  <kbd className="font-sans font-medium text-[var(--text-secondary)]">
                    {board.settings.shortcut}
                  </kbd>{" "}
                  ocultar
                </span>
                <span>
                  <kbd className="font-sans font-medium text-[var(--text-secondary)]">N</kbd> nueva
                </span>
                <span>
                  <kbd className="font-sans font-medium text-[var(--text-secondary)]">H</kbd>{" "}
                  historial
                </span>
              </div>
              <span>{board.settings.pinned ? "Fijado" : "Esc cerrar"}</span>
            </>
          )}
        </footer>
      </div>
    </div>
    </NowContext.Provider>
  );
}

export default App;
