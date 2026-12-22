import { Columns3, History, Moon, Pin, Rows3, SlidersHorizontal, Sun, X } from "lucide-react";
import type { LayoutMode, ThemeMode } from "../types/kanban";

interface HeaderProps {
  activeCount: number;
  archivedCount: number;
  layout: LayoutMode;
  pinned: boolean;
  theme: ThemeMode;
  historyOpen: boolean;
  settingsOpen: boolean;
  onToggleHistory: () => void;
  onToggleLayout: () => void;
  onTogglePin: () => void;
  onToggleTheme: () => void;
  onToggleSettings: () => void;
  onClose: () => void;
}

export function Header({
  activeCount,
  archivedCount,
  layout,
  pinned,
  theme,
  historyOpen,
  settingsOpen,
  onToggleHistory,
  onToggleLayout,
  onTogglePin,
  onToggleTheme,
  onToggleSettings,
  onClose,
}: HeaderProps) {
  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border)] px-3.5">
      {/* Left: Brand + active count */}
      <div className="flex items-center gap-2.5">
        <div
          className="flex h-6 w-6 items-center justify-center rounded-[7px] border border-[var(--border-strong)] bg-[var(--surface-elevated)]"
          aria-hidden="true"
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
            <rect x="2" y="2.5" width="3" height="11" rx="1.2" fill="var(--text-primary)" />
            <rect x="6.5" y="2.5" width="3" height="7.8" rx="1.2" fill="#818CF8" />
            <rect x="11" y="2.5" width="3" height="5" rx="1.2" fill="#34D399" />
          </svg>
        </div>
        <span className="text-[13.5px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
          Kanso
        </span>
        <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] border border-[var(--border)]">
          {activeCount} {activeCount === 1 ? "activa" : "activas"}
        </span>
      </div>

      {/* Right: Compact minimalist controls */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          title={
            historyOpen
              ? "Volver al tablero (Esc)"
              : archivedCount > 0
                ? `Historial (${archivedCount}) · H`
                : "Historial de completadas (H)"
          }
          aria-label="Historial de completadas"
          onClick={onToggleHistory}
          className={`flex h-7 cursor-pointer items-center justify-center gap-1 rounded-md transition-colors ${
            archivedCount > 0 ? "px-2" : "w-7"
          } ${
            historyOpen
              ? "bg-[var(--accent-soft)] text-[var(--accent)]"
              : "text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          }`}
        >
          <History size={14} strokeWidth={1.8} />
          {archivedCount > 0 && (
            <span className="text-[11px] font-medium tabular-nums">{archivedCount}</span>
          )}
        </button>

        <IconButton
          title={layout === "compact" ? "Expandir a 3 columnas" : "Volver a vista compacta"}
          onClick={onToggleLayout}
          active={layout === "wide"}
        >
          {layout === "compact" ? <Columns3 size={14} strokeWidth={1.8} /> : <Rows3 size={14} strokeWidth={1.8} />}
        </IconButton>

        <IconButton
          title={pinned ? "Fijado en pantalla (clic para soltar)" : "Fijar en pantalla"}
          onClick={onTogglePin}
          active={pinned}
        >
          <Pin size={14} strokeWidth={1.8} className={pinned ? "rotate-45 transition-transform" : "transition-transform"} />
        </IconButton>

        <IconButton
          title={theme === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
          onClick={onToggleTheme}
        >
          {theme === "dark" ? <Sun size={14} strokeWidth={1.8} /> : <Moon size={14} strokeWidth={1.8} />}
        </IconButton>

        <IconButton
          title="Ajustes"
          onClick={onToggleSettings}
          active={settingsOpen}
        >
          <SlidersHorizontal size={14} strokeWidth={1.8} />
        </IconButton>

        <div className="mx-1 h-3.5 w-[1px] bg-[var(--border)]" />

        <IconButton title="Ocultar (Esc)" onClick={onClose}>
          <X size={15} strokeWidth={1.8} />
        </IconButton>
      </div>
    </header>
  );
}

interface IconButtonProps {
  title: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function IconButton({ title, active, onClick, children }: IconButtonProps) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-md transition-colors ${
        active
          ? "bg-[var(--accent-soft)] text-[var(--accent)]"
          : "text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
      }`}
    >
      {children}
    </button>
  );
}
