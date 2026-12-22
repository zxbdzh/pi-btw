import { visibleWidth } from "@earendil-works/pi-tui";
import { describe, expect, it, vi } from "vitest";
import {
  buildBtwShortcutHint,
  formatShortcutLabel,
  getBtwPrimaryShortcutLabel,
  isReservedShortcut,
  isValidShortcut,
  resolveBtwShortcutBindings,
} from "../extensions/btw-shortcuts";

describe("BTW shortcut bindings", () => {
  it("gives an explicit layout binding priority over a default focus or width binding", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const bindings = resolveBtwShortcutBindings({ PI_BTW_HEIGHT_KEYS: "ctrl+alt+f,alt+f,alt+z" });
      expect(bindings).toEqual({ focus: [], width: [], height: ["ctrl+alt+f", "alt+f", "alt+z"] });
      expect(buildBtwShortcutHint(bindings)).toBe("Esc · ↑↓ 滚动 · Ctrl+Alt+F 高度");
      expect(warn.mock.calls.map(([message]) => message)).toEqual([
        "pi-btw：PI_BTW_FOCUS_KEYS 的 ctrl+alt+f 已分配给「高度」。",
        "pi-btw：PI_BTW_FOCUS_KEYS 没有可用按键，已停用此快捷键。",
        "pi-btw：PI_BTW_WIDTH_KEYS 的 alt+f 已分配给「高度」。",
        "pi-btw：PI_BTW_WIDTH_KEYS 没有可用按键，已停用此快捷键。",
      ]);
    } finally {
      warn.mockRestore();
    }
  });

  it("uses the built-in lists when variables are unset", () => {
    expect(resolveBtwShortcutBindings({})).toEqual({
      focus: ["ctrl+alt+f"],
      width: ["alt+f"],
      height: ["alt+h"],
    });
  });

  it("disables explicitly empty lists and omits them from the hint", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const bindings = resolveBtwShortcutBindings(
        { PI_BTW_FOCUS_KEYS: " ", PI_BTW_WIDTH_KEYS: ", ,", PI_BTW_HEIGHT_KEYS: " , " },
      );
      expect(bindings).toEqual({ focus: [], width: [], height: [] });
      expect(buildBtwShortcutHint(bindings)).toBe("Esc · ↑↓ 滚动");
      expect(warn).toHaveBeenCalledTimes(3);
    } finally {
      warn.mockRestore();
    }
  });

  it("normalizes every configured list and warns once per list for rejected entries", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const bindings = resolveBtwShortcutBindings({
        PI_BTW_FOCUS_KEYS: "Ctrl+/, ctrl+alt+b, CTRL+/, ,bogus+++",
        PI_BTW_WIDTH_KEYS: "ctrl+alt+x,Ctrl+Alt+X,ctrl+alt+y",
      });
      expect(bindings).toEqual({
        focus: ["ctrl+/", "ctrl+alt+b"],
        width: ["ctrl+alt+x", "ctrl+alt+y"],
        height: ["alt+h"],
      });
      expect(warn).toHaveBeenCalledTimes(2);
      expect(warn).toHaveBeenCalledWith("pi-btw：PI_BTW_FOCUS_KEYS 已忽略空白、重复或无效的按键。");
      expect(warn).toHaveBeenCalledWith("pi-btw：PI_BTW_WIDTH_KEYS 已忽略空白、重复或无效的按键。");
    } finally {
      warn.mockRestore();
    }
  });

  it("disables a toggle whose configured list has nothing usable", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      // A typo run is still a config that replaces the defaults; reinstating them here would
      // silently undo the replacement, so the toggle goes away instead.
      expect(resolveBtwShortcutBindings({ PI_BTW_FOCUS_KEYS: "cmd+/,bogus+++" }).focus).toEqual([]);
      expect(warn).toHaveBeenCalledWith("pi-btw：PI_BTW_FOCUS_KEYS 没有可用按键，已停用此快捷键。");
    } finally {
      warn.mockRestore();
    }
  });

  it("gives conflicting keys to focus while retaining other width keys", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(resolveBtwShortcutBindings({
        PI_BTW_FOCUS_KEYS: "alt+w,ctrl+/",
        PI_BTW_WIDTH_KEYS: "ctrl+/,ctrl+b",
      })).toEqual({ focus: ["alt+w", "ctrl+/"], width: ["ctrl+b"], height: ["alt+h"] });
      expect(warn).toHaveBeenCalledWith("pi-btw：PI_BTW_WIDTH_KEYS 的 ctrl+/ 已分配给「切换焦点」。");
      expect(warn).not.toHaveBeenCalledWith("pi-btw：PI_BTW_WIDTH_KEYS 没有可用按键，已停用此快捷键。");

      // Focus taking the whole list must say the toggle is gone, not just which key lost.
      warn.mockClear();
      expect(resolveBtwShortcutBindings({
        PI_BTW_WIDTH_KEYS: "ctrl+b",
        PI_BTW_FOCUS_KEYS: "ctrl+b",
      })).toEqual({ focus: ["ctrl+b"], width: [], height: ["alt+h"] });
      expect(warn).toHaveBeenCalledWith("pi-btw：PI_BTW_WIDTH_KEYS 的 ctrl+b 已分配给「切换焦点」。");
      expect(warn).toHaveBeenCalledWith(
        "pi-btw：PI_BTW_WIDTH_KEYS 没有可用按键，已停用此快捷键。",
      );
    } finally {
      warn.mockRestore();
    }
  });

  it("treats differently spelled keystrokes as one binding but registers what was typed", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      // Order and the return/enter alias spell one keystroke, so width must drop the duplicate;
      // the survivor keeps the order typed, which is what pi's reserved-key check compares.
      expect(
        resolveBtwShortcutBindings({
          PI_BTW_FOCUS_KEYS: "alt+ctrl+w,ctrl+return",
          PI_BTW_WIDTH_KEYS: "ctrl+alt+w,ctrl+enter,alt+x",
        }),
      ).toEqual({ focus: ["alt+ctrl+w", "ctrl+return"], width: ["alt+x"], height: ["alt+h"] });
      expect(warn).toHaveBeenCalledWith(
        "pi-btw：PI_BTW_WIDTH_KEYS 的 ctrl+alt+w, ctrl+enter 已分配给「切换焦点」。",
      );
      expect(resolveBtwShortcutBindings({ PI_BTW_FOCUS_KEYS: "alt+return,alt+enter" })).toEqual({
        focus: ["alt+return"],
        width: ["alt+f"],
        height: ["alt+h"],
      });
      // pi's exact-text gate catches cycle-model-backward ("shift+ctrl+p") only spelled
      // exactly this way; a reordered spelling would pass it.
      expect(resolveBtwShortcutBindings({ PI_BTW_FOCUS_KEYS: "shift+ctrl+p" }).focus).toEqual([
        "shift+ctrl+p",
      ]);
    } finally {
      warn.mockRestore();
    }
  });

  it("shows the first configured key without guessing terminal availability", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const bindings = resolveBtwShortcutBindings({ PI_BTW_FOCUS_KEYS: "super+/,ctrl+/", PI_BTW_WIDTH_KEYS: "" });
      expect(getBtwPrimaryShortcutLabel("focus", bindings)).toBe("Super+/");
      expect(buildBtwShortcutHint(bindings)).toBe("Esc · ↑↓ 滚动 · Super+/ 切换焦点 · Alt+H 高度");
    } finally {
      warn.mockRestore();
    }
  });

  it("validates identifiers against the pi-tui key grammar", () => {
    expect(isValidShortcut("ctrl+/")).toBe(true);
    expect(isValidShortcut("super+enter")).toBe(true);
    expect(isValidShortcut("f5")).toBe(true);
    expect(isValidShortcut("a")).toBe(true);
    expect(isValidShortcut("cmd+/")).toBe(false);
    expect(isValidShortcut("control+x")).toBe(false);
    expect(isValidShortcut("ctrl+ctrl+/")).toBe(false);
    expect(isValidShortcut("ctrl+")).toBe(false);
    expect(isValidShortcut("")).toBe(false);
    // pi-tui's matchesKey() refuses any modifier on escape, so a bound "alt+escape"
    // could never fire; the grammar rejects it instead of registering a dead key.
    expect(isValidShortcut("escape")).toBe(true);
    expect(isValidShortcut("alt+escape")).toBe(false);
    expect(isValidShortcut("shift+esc")).toBe(false);
    expect(isValidShortcut("ctrl+alt+escape")).toBe(false);
  });

  it("refuses bare keys the overlay types or needs itself", () => {
    expect(isReservedShortcut("h")).toBe(true);
    expect(isReservedShortcut("shift+h")).toBe(true); // "shift+h" is just "H"
    expect(isReservedShortcut("cmd+/")).toBe(false); // malformed, so a grammar failure
    expect(isReservedShortcut("space")).toBe(true);
    expect(isReservedShortcut("escape")).toBe(true);
    expect(isReservedShortcut("enter")).toBe(true);
    expect(isReservedShortcut("tab")).toBe(true);
    expect(isReservedShortcut("up")).toBe(true);
    expect(isReservedShortcut("shift+tab")).toBe(true);
    expect(isReservedShortcut("f5")).toBe(false); // types nothing
    expect(isReservedShortcut("ctrl+h")).toBe(false); // a real modifier keeps it typeable
    expect(isReservedShortcut("alt+enter")).toBe(false);
    expect(isReservedShortcut("super+space")).toBe(false);
    expect(isReservedShortcut("shift+ctrl+/")).toBe(false);
  });

  it("drops refused entries, says why, and keeps the usable ones", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      // A refused key disables the toggle rather than reinstating "Alt+F".
      expect(resolveBtwShortcutBindings({ PI_BTW_WIDTH_KEYS: "escape" })).toEqual({
        focus: ["ctrl+alt+f"],
        width: [],
        height: ["alt+h"],
      });
      expect(warn).toHaveBeenCalledTimes(2);
      expect(warn).toHaveBeenCalledWith(
        "pi-btw：PI_BTW_WIDTH_KEYS 跳过 escape。除功能键外，按键必须带 Ctrl、Alt 或 Super，仅带 Shift 无效。",
      );
      expect(warn).toHaveBeenCalledWith(
        "pi-btw：PI_BTW_WIDTH_KEYS 没有可用按键，已停用此快捷键。",
      );

      warn.mockClear();
      // A refusal is not a typo: only the refusal line is printed.
      expect(
        resolveBtwShortcutBindings({ PI_BTW_WIDTH_KEYS: "h,ctrl+b,enter", PI_BTW_FOCUS_KEYS: "f5" }),
      ).toEqual({ focus: ["f5"], width: ["ctrl+b"], height: ["alt+h"] });
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(
        "pi-btw：PI_BTW_WIDTH_KEYS 跳过 h, enter。除功能键外，按键必须带 Ctrl、Alt 或 Super，仅带 Shift 无效。",
      );

      warn.mockClear();
      // A refusal alongside a typo reports both, then disables: the list still carries intent.
      expect(resolveBtwShortcutBindings({ PI_BTW_FOCUS_KEYS: "escape,cmd+/" })).toEqual({
        focus: [],
        width: ["alt+f"],
        height: ["alt+h"],
      });
      expect(warn).toHaveBeenCalledTimes(3);
      expect(warn).toHaveBeenCalledWith("pi-btw：PI_BTW_FOCUS_KEYS 已忽略空白、重复或无效的按键。");
      expect(warn).toHaveBeenCalledWith(
        "pi-btw：PI_BTW_FOCUS_KEYS 跳过 escape。除功能键外，按键必须带 Ctrl、Alt 或 Super，仅带 Shift 无效。",
      );
      expect(warn).toHaveBeenCalledWith(
        "pi-btw：PI_BTW_FOCUS_KEYS 没有可用按键，已停用此快捷键。",
      );

      warn.mockClear();
      // Typos alone mean the same thing: nothing bindable, so no default substitution.
      expect(resolveBtwShortcutBindings({ PI_BTW_WIDTH_KEYS: "cmd+/,bogus+++" })).toEqual({
        focus: ["ctrl+alt+f"],
        width: [],
        height: ["alt+h"],
      });
      expect(warn).toHaveBeenCalledWith(
        "pi-btw：PI_BTW_WIDTH_KEYS 没有可用按键，已停用此快捷键。",
      );
    } finally {
      warn.mockRestore();
    }
  });

  it("gives conflicting keys to focus, then width, ahead of height", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(resolveBtwShortcutBindings({
        PI_BTW_FOCUS_KEYS: "ctrl+y",
        PI_BTW_HEIGHT_KEYS: "ctrl+y,ctrl+b",
      })).toEqual({ focus: ["ctrl+y"], width: ["alt+f"], height: ["ctrl+b"] });
      expect(warn).toHaveBeenCalledWith("pi-btw：PI_BTW_HEIGHT_KEYS 的 ctrl+y 已分配给「切换焦点」。");

      warn.mockClear();
      expect(resolveBtwShortcutBindings({
        PI_BTW_WIDTH_KEYS: "ctrl+b",
        PI_BTW_HEIGHT_KEYS: "ctrl+b,ctrl+y",
      })).toEqual({ focus: ["ctrl+alt+f"], width: ["ctrl+b"], height: ["ctrl+y"] });
      expect(warn).toHaveBeenCalledWith("pi-btw：PI_BTW_HEIGHT_KEYS 的 ctrl+b 已分配给「宽度」。");

      // Conflicts can take the whole height list, so say the toggle is gone.
      warn.mockClear();
      expect(resolveBtwShortcutBindings({
        PI_BTW_WIDTH_KEYS: "ctrl+b",
        PI_BTW_HEIGHT_KEYS: "ctrl+b",
      })).toEqual({ focus: ["ctrl+alt+f"], width: ["ctrl+b"], height: [] });
      expect(warn).toHaveBeenCalledWith("pi-btw：PI_BTW_HEIGHT_KEYS 的 ctrl+b 已分配给「宽度」。");
      expect(warn).toHaveBeenCalledWith(
        "pi-btw：PI_BTW_HEIGHT_KEYS 没有可用按键，已停用此快捷键。",
      );
    } finally {
      warn.mockRestore();
    }
  });

  it("lists width and height as separate items and leaves a disabled toggle out", () => {
    expect(buildBtwShortcutHint(resolveBtwShortcutBindings({}))).toBe(
      "Esc · ↑↓ 滚动 · Ctrl+Alt+F 切换焦点 · Alt+F 宽度 · Alt+H 高度",
    );
    // 66 is the frame's inner width on a 72-column terminal (72 - 4 margin - 2 borders).
    expect(visibleWidth(buildBtwShortcutHint(resolveBtwShortcutBindings({})))).toBeLessThanOrEqual(66);
    expect(buildBtwShortcutHint({ focus: [], width: ["alt+f"], height: [] })).toBe("Esc · ↑↓ 滚动 · Alt+F 宽度");
    expect(buildBtwShortcutHint({ focus: [], width: [], height: ["alt+h"] })).toBe("Esc · ↑↓ 滚动 · Alt+H 高度");
  });

  it("formats a shortcut for display", () => {
    expect(formatShortcutLabel("alt+/")).toBe("Alt+/");
    expect(formatShortcutLabel("ctrl+alt+b")).toBe("Ctrl+Alt+B");
    expect(formatShortcutLabel("f5")).toBe("f5");
  });

  it("reports every owner a key was lost to, in focus-width order", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const bindings = resolveBtwShortcutBindings({
        PI_BTW_FOCUS_KEYS: "ctrl+y",
        PI_BTW_WIDTH_KEYS: "ctrl+b",
        PI_BTW_HEIGHT_KEYS: "ctrl+b,ctrl+y,ctrl+n",
      });
      expect(bindings.height).toEqual(["ctrl+n"]);
      expect(warn.mock.calls.map(([message]) => message)).toEqual([
        "pi-btw：PI_BTW_HEIGHT_KEYS 的 ctrl+y 已分配给「切换焦点」。",
        "pi-btw：PI_BTW_HEIGHT_KEYS 的 ctrl+b 已分配给「宽度」。",
      ]);
    } finally {
      warn.mockRestore();
    }
  });

  it("keeps each toggle's own list when all three lists are remapped", () => {
    const bindings = resolveBtwShortcutBindings({
      PI_BTW_FOCUS_KEYS: "ctrl+g",
      PI_BTW_WIDTH_KEYS: "ctrl+w",
      PI_BTW_HEIGHT_KEYS: "ctrl+h",
    });
    expect(bindings).toEqual({ focus: ["ctrl+g"], width: ["ctrl+w"], height: ["ctrl+h"] });
    expect(buildBtwShortcutHint(bindings)).toBe(
      "Esc · ↑↓ 滚动 · Ctrl+G 切换焦点 · Ctrl+W 宽度 · Ctrl+H 高度",
    );
  });

  it("names only the first key of a multi-key list in the hint", () => {
    const bindings = resolveBtwShortcutBindings({ PI_BTW_HEIGHT_KEYS: "ctrl+y,alt+j" });
    expect(getBtwPrimaryShortcutLabel("height", bindings)).toBe("Ctrl+Y");
    expect(buildBtwShortcutHint(bindings)).toContain("Ctrl+Y 高度");
    expect(buildBtwShortcutHint(bindings)).not.toContain("Alt+J");
  });
});
