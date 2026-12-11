import { Key, matchesKey } from "@earendil-works/pi-tui";
import type { Target } from "./layout.js";

export class Navigation {
  private targets: Target[] = [];
  focusKey: string | undefined;
  private scroll = 0;
  private height = 0;
  private followFocus = true;

  get focused(): Target | undefined {
    return this.targets.find((target) => target.key === this.focusKey);
  }

  setTargets(targets: Target[]): void {
    this.targets = targets;
    if (!this.focused) this.focusKey = targets[0]?.key;
  }

  visibleLines(lines: string[], height: number): string[] {
    this.height = height;
    const focused = this.focused;
    if (height && this.followFocus && focused) {
      if (focused.row < this.scroll) this.scroll = focused.row;
      else if (focused.row >= this.scroll + height) this.scroll = focused.row - height + 1;
    }
    this.scroll = Math.max(0, Math.min(this.scroll, lines.length - height));
    return lines.slice(this.scroll, this.scroll + height);
  }

  private move(targets: Target[], step: number): void {
    this.followFocus = true;
    if (!targets.length) return;
    const current = targets.findIndex((target) => target.key === this.focusKey);
    this.focusKey = targets[(current + step + targets.length) % targets.length]?.key;
  }

  handleInput(data: string): boolean {
    if (matchesKey(data, Key.tab) || matchesKey(data, "shift+tab")) {
      this.move(this.targets, matchesKey(data, Key.tab) ? 1 : -1);
      return true;
    }
    if (matchesKey(data, Key.pageUp) || matchesKey(data, Key.pageDown)) {
      this.followFocus = false;
      const step = matchesKey(data, Key.pageDown) ? 1 : -1;
      this.scroll = Math.max(0, this.scroll + step * Math.max(1, this.height - 1));
      return true;
    }
    const navigation = this.focused?.navigation;
    if (!navigation) return false;
    const horizontal = navigation.direction === "horizontal";
    const previous = matchesKey(data, horizontal ? Key.left : Key.up);
    const next = matchesKey(data, horizontal ? Key.right : Key.down);
    if (!previous && !next) return false;
    const group = this.targets.filter((target) => target.navigation?.group === navigation.group);
    this.move(group, next ? 1 : -1);
    return true;
  }
}
