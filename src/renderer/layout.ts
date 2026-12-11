import { truncateToWidth, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";
import type { ComponentDefinition } from "../protocol/types.js";

export interface Target {
  key: string;
  component: ComponentDefinition;
  scope: string;
  index: number | undefined;
  row: number;
  modal: string | undefined;
  navigation?: { group: string; direction: "horizontal" | "vertical" };
}
export interface Frame {
  lines: string[];
  targets: Target[];
}
export const empty = (): Frame => ({ lines: [], targets: [] });
export function lines(text: string, width: number): Frame {
  return {
    lines: wrapTextWithAnsi(text, Math.max(1, width)).map((line) =>
      truncateToWidth(line, width, ""),
    ),
    targets: [],
  };
}
export function vertical(frames: Frame[], gap = 0): Frame {
  const result = empty();
  for (const frame of frames) {
    if (result.lines.length && frame.lines.length)
      result.lines.push(...Array<string>(gap).fill(""));
    const offset = result.lines.length;
    result.targets.push(
      ...frame.targets.map((target) => ({ ...target, row: target.row + offset })),
    );
    result.lines.push(...frame.lines);
  }
  return result;
}
export function horizontal(frames: Frame[], widths: number[], gap: number, align: unknown): Frame {
  const height = Math.max(0, ...frames.map((frame) => frame.lines.length));
  const result: Frame = { lines: Array<string>(height).fill(""), targets: [] };
  frames.forEach((frame, index) => {
    const width = widths[index] ?? 1;
    const offset =
      align === "end"
        ? height - frame.lines.length
        : align === "center"
          ? Math.floor((height - frame.lines.length) / 2)
          : 0;
    result.targets.push(
      ...frame.targets.map((target) => ({ ...target, row: target.row + offset })),
    );
    for (let row = 0; row < height; row++) {
      const line = truncateToWidth(frame.lines[row - offset] ?? "", width, "");
      result.lines[row] =
        `${result.lines[row] ?? ""}${index ? " ".repeat(gap) : ""}${line}${" ".repeat(Math.max(0, width - visibleWidth(line)))}`;
    }
  });
  return result;
}
export function border(frame: Frame, width: number): Frame {
  if (width < 4) return frame;
  return {
    lines: [
      `┌${"─".repeat(width - 2)}┐`,
      ...frame.lines.map(
        (line) => `│${line}${" ".repeat(Math.max(0, width - 2 - visibleWidth(line)))}│`,
      ),
      `└${"─".repeat(width - 2)}┘`,
    ],
    targets: frame.targets.map((target) => ({ ...target, row: target.row + 1 })),
  };
}
