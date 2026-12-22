export type ThemeMode = "dark" | "light";
export type LayoutMode = "compact" | "wide";
export type CardPriority = "none" | "low" | "medium" | "high" | "urgent";

export interface Column {
  id: string;
  title: string;
  color: string;
  position: number;
  collapsed: boolean;
  isDone: boolean;
  createdAt: number;
}

export interface Card {
  id: string;
  columnId: string;
  title: string;
  note: string;
  accent: string | null;
  priority: CardPriority;
  position: number;
  createdAt: number;
  updatedAt: number;
  dueAt: number | null;
}

export interface ArchivedCard {
  id: string;
  title: string;
  note: string;
  accent: string | null;
  priority: CardPriority;
  createdAt: number;
  updatedAt: number;
  dueAt: number | null;
  completedAt: number;
  columnId: string | null;
  columnTitle: string;
}

export const CARD_PRIORITIES: ReadonlyArray<{
  id: CardPriority;
  label: string;
  shortLabel: string;
  badgeStyle: { backgroundColor: string; color: string; borderColor: string } | null;
}> = [
  {
    id: "none",
    label: "Sin prioridad",
    shortLabel: "Sin",
    badgeStyle: null,
  },
  {
    id: "low",
    label: "Baja",
    shortLabel: "Baja",
    badgeStyle: {
      backgroundColor: "var(--prio-low-bg)",
      color: "var(--prio-low-fg)",
      borderColor: "var(--prio-low-border)",
    },
  },
  {
    id: "medium",
    label: "Media",
    shortLabel: "Media",
    badgeStyle: {
      backgroundColor: "var(--prio-med-bg)",
      color: "var(--prio-med-fg)",
      borderColor: "var(--prio-med-border)",
    },
  },
  {
    id: "high",
    label: "Alta",
    shortLabel: "Alta",
    badgeStyle: {
      backgroundColor: "var(--prio-high-bg)",
      color: "var(--prio-high-fg)",
      borderColor: "var(--prio-high-border)",
    },
  },
  {
    id: "urgent",
    label: "Urgente",
    shortLabel: "Urgente",
    badgeStyle: {
      backgroundColor: "var(--prio-urgent-bg)",
      color: "var(--prio-urgent-fg)",
      borderColor: "var(--prio-urgent-border)",
    },
  },
];

export function getPriorityMeta(priority: CardPriority | string | null | undefined) {
  return CARD_PRIORITIES.find((p) => p.id === priority) ?? CARD_PRIORITIES[0];
}

export interface AppSettings {
  theme: ThemeMode;
  shortcut: string;
  layout: LayoutMode;
  pinned: boolean;
  hideOnBlur: boolean;
}

export interface BoardState {
  columns: Column[];
  cards: Card[];
  archivedCount: number;
  settings: AppSettings;
  dbPath: string;
}

export type CardAccent = "indigo" | "emerald" | "amber" | "rose";

export const ACCENT_COLORS: ReadonlyArray<{
  id: CardAccent | null;
  label: string;
  swatchStyle?: { backgroundColor: string; borderColor: string };
}> = [
  { id: null, label: "Sin color" },
  {
    id: "indigo",
    label: "Índigo",
    swatchStyle: {
      backgroundColor: "var(--card-indigo-swatch)",
      borderColor: "var(--card-indigo-border)",
    },
  },
  {
    id: "emerald",
    label: "Verde",
    swatchStyle: {
      backgroundColor: "var(--card-emerald-swatch)",
      borderColor: "var(--card-emerald-border)",
    },
  },
  {
    id: "amber",
    label: "Ámbar",
    swatchStyle: {
      backgroundColor: "var(--card-amber-swatch)",
      borderColor: "var(--card-amber-border)",
    },
  },
  {
    id: "rose",
    label: "Rojo",
    swatchStyle: {
      backgroundColor: "var(--card-rose-swatch)",
      borderColor: "var(--card-rose-border)",
    },
  },
];

export function normalizeCardAccent(accent: string | null | undefined): CardAccent | null {
  switch (accent) {
    case "indigo":
      return "indigo";
    case "emerald":
      return "emerald";
    case "amber":
      return "amber";
    case "rose":
    case "red":
      return "rose";
    default:
      return null;
  }
}

export const COLUMN_COLORS = [
  { id: "slate", label: "Neutro", dot: "bg-zinc-400" },
  { id: "indigo", label: "Índigo", dot: "bg-indigo-400" },
  { id: "emerald", label: "Verde", dot: "bg-emerald-400" },
  { id: "amber", label: "Ámbar", dot: "bg-amber-400" },
  { id: "rose", label: "Rosa", dot: "bg-rose-400" },
] as const;

export function getDotColorClass(color: string | null | undefined): string {
  switch (color) {
    case "indigo":
      return "bg-indigo-400";
    case "emerald":
      return "bg-emerald-400";
    case "amber":
      return "bg-amber-400";
    case "rose":
    case "red":
      return "bg-rose-400";
    default:
      return "bg-zinc-400";
  }
}
