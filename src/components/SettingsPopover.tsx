import { useEffect, useRef, useState } from "react";
import { Check, Database, Keyboard, Power, Sparkles } from "lucide-react";
import type { AppSettings, ThemeMode } from "../types/kanban";

interface SettingsPopoverProps {
  settings: AppSettings;
  autostart: boolean;
  dbPath: string;
  onClose: () => void;
  onChangeTheme: (theme: ThemeMode) => Promise<void>;
  onChangeHideOnBlur: (enabled: boolean) => Promise<void>;
  onChangeAutostart: (enabled: boolean) => Promise<void>;
  onChangeShortcut: (shortcut: string) => Promise<string | null>;
}

const PRESET_SHORTCUTS = ["Alt+K", "Ctrl+Alt+K", "Ctrl+Shift+Space", "Ctrl+Alt+Enter"];

function formatKeyEventToShortcut(e: KeyboardEvent): string | null {
  if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) {
    return null;
  }
  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Ctrl");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");
  if (mods.length === 0) return null;

  let key = "";
  if (e.code === "Space") key = "Space";
  else if (e.code === "Enter") key = "Enter";
  else if (e.code.startsWith("Key")) key = e.code.slice(3).toUpperCase();
  else if (e.code.startsWith("Digit")) key = e.code.slice(5);
  else if (/^F\d{1,2}$/.test(e.code)) key = e.code;
  else if (e.key.length === 1) key = e.key.toUpperCase();
  else return null;

  return [...mods, key].join("+");
}

export function SettingsPopover({
  settings,
  autostart,
  dbPath,
  onClose,
  onChangeTheme,
  onChangeHideOnBlur,
  onChangeAutostart,
  onChangeShortcut,
}: SettingsPopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [recording, setRecording] = useState(false);
  const [shortcutFeedback, setShortcutFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [onClose]);

  useEffect(() => {
    if (!recording) return;
    function handleKeyDown(e: KeyboardEvent) {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecording(false);
        return;
      }
      const combo = formatKeyEventToShortcut(e);
      if (!combo) return;
      setRecording(false);
      void applyShortcut(combo);
    }
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [recording]);

  async function applyShortcut(combo: string) {
    setShortcutFeedback(null);
    const err = await onChangeShortcut(combo);
    if (err) {
      setShortcutFeedback({ type: "error", text: err });
    } else {
      setShortcutFeedback({ type: "ok", text: `Atajo actualizado a ${combo}` });
    }
  }

  return (
    <div
      ref={ref}
      className="absolute right-3 top-14 z-40 w-[300px] rounded-xl border border-[var(--border-strong)] bg-[var(--surface-popover)] p-3.5 shadow-2xl"
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">Ajustes</span>
        <span className="text-[10.5px] text-[var(--text-muted)]">v0.4.0</span>
      </div>

      {/* Global Shortcut */}
      <div className="space-y-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-primary)]">
            <Keyboard size={13.5} className="text-[var(--text-secondary)]" />
            <span>Atajo global</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setShortcutFeedback(null);
              setRecording((r) => !r);
            }}
            className={`cursor-pointer rounded-md border px-2 py-1 text-[11.5px] font-medium transition-colors ${
              recording
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            }`}
          >
            {recording ? "Presioná teclas..." : settings.shortcut}
          </button>
        </div>

        <div className="flex flex-wrap gap-1">
          {PRESET_SHORTCUTS.map((preset) => {
            const active = settings.shortcut.toLowerCase() === preset.toLowerCase();
            return (
              <button
                key={preset}
                type="button"
                onClick={() => void applyShortcut(preset)}
                className={`cursor-pointer rounded px-1.5 py-0.5 text-[10.5px] transition-colors ${
                  active
                    ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                    : "bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>

        {shortcutFeedback && (
          <p
            className={`flex items-center gap-1 text-[11px] ${
              shortcutFeedback.type === "error" ? "text-[var(--danger)]" : "text-emerald-400"
            }`}
          >
            {shortcutFeedback.type === "ok" && <Check size={12} />}
            <span>{shortcutFeedback.text}</span>
          </p>
        )}
      </div>

      {/* Behavior Toggles */}
      <div className="space-y-2.5 border-b border-[var(--border)] py-3">
        <ToggleRow
          icon={<Power size={13.5} />}
          label="Iniciar con Windows"
          description="Arranca oculto en la bandeja del sistema"
          checked={autostart}
          onChange={(v) => void onChangeAutostart(v)}
        />

        <ToggleRow
          icon={<Sparkles size={13.5} />}
          label="Ocultar al hacer clic afuera"
          description="Se repliega automáticamente si no está fijado"
          checked={settings.hideOnBlur}
          onChange={(v) => void onChangeHideOnBlur(v)}
        />
      </div>

      {/* Theme segmented selector */}
      <div className="flex items-center justify-between border-b border-[var(--border)] py-3">
        <span className="text-[12px] font-medium text-[var(--text-primary)]">Apariencia</span>
        <div className="flex rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
          {(["dark", "light"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => void onChangeTheme(t)}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                settings.theme === t
                  ? "bg-[var(--surface-elevated)] text-[var(--text-primary)] shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {t === "dark" ? "Oscuro" : "Claro"}
            </button>
          ))}
        </div>
      </div>

      {/* SQLite path info */}
      <div className="pt-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
          <Database size={12} />
          <span>Base de datos SQLite local</span>
        </div>
        <p
          title={dbPath}
          className="mt-1 truncate rounded-md bg-[var(--surface-subtle)] px-2 py-1 font-mono text-[10px] text-[var(--text-muted)]"
        >
          {dbPath}
        </p>
      </div>
    </div>
  );
}

interface ToggleRowProps {
  icon: React.ReactNode;
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function ToggleRow({ icon, label, description, checked, onChange }: ToggleRowProps) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full cursor-pointer items-center justify-between gap-3 text-left"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-primary)]">
          <span className="text-[var(--text-secondary)]">{icon}</span>
          <span>{label}</span>
        </div>
        <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">{description}</p>
      </div>
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-[18px]" : "translate-x-[3px]"
          }`}
        />
      </span>
    </button>
  );
}
