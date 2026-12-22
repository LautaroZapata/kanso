import { invoke } from "@tauri-apps/api/core";
import type {
  AppSettings,
  ArchivedCard,
  BoardState,
  Card,
  CardPriority,
  Column,
  LayoutMode,
  ThemeMode,
} from "../types/kanban";

export const api = {
  getBoardState: () => invoke<BoardState>("get_board_state"),

  createCard: (
    columnId: string,
    title: string,
    note?: string,
    accent?: string | null,
    priority?: CardPriority,
    dueAt?: number | null
  ) =>
    invoke<Card>("create_card", {
      columnId,
      title,
      note: note ?? "",
      accent: accent ?? null,
      priority: priority ?? "none",
      dueAt: dueAt ?? null,
    }),

  updateCard: (
    id: string,
    title: string,
    note: string,
    accent: string | null,
    priority: CardPriority,
    dueAt: number | null
  ) => invoke<Card>("update_card", { id, title, note, accent, priority, dueAt }),

  getCard: (id: string) => invoke<Card | null>("get_card", { id }),

  alertDismiss: (cardId: string) => invoke<void>("alert_dismiss", { cardId }),

  alertSnooze: (cardId: string, minutes: number) =>
    invoke<void>("alert_snooze", { cardId, minutes }),

  alertComplete: (cardId: string) => invoke<void>("alert_complete", { cardId }),

  alertOpenBoard: () => invoke<void>("alert_open_board"),

  deleteCard: (id: string) => invoke<void>("delete_card", { id }),

  moveCard: (cardId: string, targetColumnId: string, targetIndex: number) =>
    invoke<void>("move_card", { cardId, targetColumnId, targetIndex }),

  archiveCard: (cardId: string) => invoke<ArchivedCard>("archive_card", { cardId }),

  getArchivedCards: () => invoke<ArchivedCard[]>("get_archived_cards"),

  restoreArchivedCard: (id: string, targetColumnId?: string | null) =>
    invoke<Card>("restore_archived_card", { id, targetColumnId: targetColumnId ?? null }),

  deleteArchivedCard: (id: string) => invoke<void>("delete_archived_card", { id }),

  clearArchivedCards: () => invoke<number>("clear_archived_cards"),

  createColumn: (title: string, color?: string) =>
    invoke<Column>("create_column", { title, color: color ?? "slate" }),

  updateColumn: (
    id: string,
    patch: { title?: string; color?: string; collapsed?: boolean }
  ) =>
    invoke<Column>("update_column", {
      id,
      title: patch.title ?? null,
      color: patch.color ?? null,
      collapsed: patch.collapsed ?? null,
    }),

  deleteColumn: (id: string) => invoke<void>("delete_column", { id }),

  clearColumnCards: (columnId: string) =>
    invoke<number>("clear_column_cards", { columnId }),

  setTheme: (theme: ThemeMode) => invoke<AppSettings>("set_theme", { theme }),

  setLayout: (layout: LayoutMode) => invoke<AppSettings>("set_layout", { layout }),

  setPinned: (pinned: boolean) => invoke<AppSettings>("set_pinned", { pinned }),

  setHideOnBlur: (hideOnBlur: boolean) =>
    invoke<AppSettings>("set_hide_on_blur", { hideOnBlur }),

  setGlobalShortcut: (shortcut: string) =>
    invoke<AppSettings>("set_global_shortcut", { shortcut }),

  getAutostartEnabled: () => invoke<boolean>("get_autostart_enabled"),

  setAutostartEnabled: (enabled: boolean) =>
    invoke<boolean>("set_autostart_enabled", { enabled }),

  getDrawerVisible: () => invoke<boolean>("get_drawer_visible"),

  requestCloseDrawer: () => invoke<void>("request_close_drawer"),

  completeHideDrawer: () => invoke<void>("complete_hide_drawer"),
};
