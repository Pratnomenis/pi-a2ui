import {
  CURSOR_MARKER,
  Key,
  matchesKey,
  renderFakeCursor,
  sliceByColumn,
  truncateToWidth,
  visibleWidth,
} from "@earendil-works/pi-tui";
import { sanitizeText } from "../security/safety.js";

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export const graphemes = (value: string): string[] =>
  [...segmenter.segment(value)].map((part) => part.segment);
/** Grapheme editor used instead of Input to preserve cursor on external updates and mask secrets. */
export class TextControl {
  value = "";
  cursor = 0;
  private paste = "";
  private pasteActive = false;
  sync(value: string): void {
    if (value === this.value) return;
    const wasEmpty = this.value === "";
    this.value = value;
    this.cursor = wasEmpty
      ? graphemes(value).length
      : Math.min(this.cursor, graphemes(value).length);
  }
  input(data: string, multiline: boolean): boolean {
    const chars = graphemes(this.value);
    if (matchesKey(data, Key.left)) this.cursor = Math.max(0, this.cursor - 1);
    else if (matchesKey(data, Key.right)) this.cursor = Math.min(chars.length, this.cursor + 1);
    else if (matchesKey(data, Key.home)) this.cursor = 0;
    else if (matchesKey(data, Key.end)) this.cursor = chars.length;
    else if (matchesKey(data, Key.backspace)) {
      if (this.cursor > 0) chars.splice(--this.cursor, 1);
    } else if (matchesKey(data, Key.delete)) chars.splice(this.cursor, 1);
    else if ((matchesKey(data, Key.enter) || matchesKey(data, "shift+enter")) && multiline) {
      chars.splice(this.cursor++, 0, "\n");
    } else if (data.includes("\x1b[200~") || this.pasteActive) {
      this.pasteActive = true;
      this.paste += data.replace("\x1b[200~", "");
      if (this.paste.length > 65_536) {
        this.paste = "";
        this.pasteActive = false;
        return false;
      }
      if (!this.paste.includes("\x1b[201~")) return true;
      const safe = sanitizeText(this.paste.replace("\x1b[201~", "")).replace(
        multiline ? /$^/ : /\n/g,
        " ",
      );
      this.paste = "";
      this.pasteActive = false;
      const inserted = graphemes(safe);
      chars.splice(this.cursor, 0, ...inserted);
      this.cursor += inserted.length;
    } else if (
      !data.includes("\x1b") &&
      ![...data].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
    ) {
      const inserted = graphemes(sanitizeText(data));
      chars.splice(this.cursor, 0, ...inserted);
      this.cursor += inserted.length;
    } else return false;
    this.value = chars.join("");
    return true;
  }
  render(width: number, focused: boolean, obscured: boolean, placeholder: string): string[] {
    const chars = graphemes(this.value);
    const shown = obscured ? chars.map((char) => (char === "\n" ? "\n" : "•")) : chars;
    const before = shown.slice(0, this.cursor).join("");
    const current = shown[this.cursor] ?? " ";
    const after = shown.slice(this.cursor + 1).join("");
    const output = focused
      ? `${before}${CURSOR_MARKER}${renderFakeCursor(current === "\n" ? " " : current)}${current === "\n" ? "\n" : ""}${after}`
      : shown.join("");
    const lines = (output || placeholder).split("\n");
    const row = before.split("\n").length - 1;
    return lines.map((line, index) => {
      const column = visibleWidth(before.split("\n").pop() ?? "");
      const start = focused && index === row ? Math.max(0, column - width + 1) : 0;
      return truncateToWidth(sliceByColumn(line, start, start + width), width, "");
    });
  }
}
export class ControlState {
  text = new TextControl();
  choice = 0;
  tab = 0;
  filter = "";
}
