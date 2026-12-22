/** Formats a task's title and optional description for clipboard copy. */
export function formatTaskContent(title: string, note: string): string {
  const trimmedTitle = title.trim();
  const trimmedNote = note.trim();
  if (!trimmedNote) return trimmedTitle;
  return trimmedTitle ? `${trimmedTitle}\n\n${trimmedNote}` : trimmedNote;
}

/**
 * Copies plain text to the system clipboard.
 * Uses the async Clipboard API when available and falls back to execCommand
 * for webview environments where writeText may be blocked.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea fallback
  }

  const prevFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "-9999px";
  textarea.style.left = "-9999px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);

  let ok = false;
  try {
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  } finally {
    textarea.remove();
    prevFocused?.focus({ preventScroll: true });
  }
  return ok;
}
