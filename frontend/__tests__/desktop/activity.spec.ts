import { describe, expect, it } from "vitest";

import { buildDesktopTestActivity } from "../../src/ts/desktop/activity";

describe("desktop activity adapter", () => {
  it("retains past years and fills gaps between UTC dates", () => {
    expect(
      buildDesktopTestActivity([
        { timestamp: Date.UTC(2025, 11, 30, 23) },
        { timestamp: Date.UTC(2026, 0, 1, 22) },
        { timestamp: Date.UTC(2026, 0, 1, 0) },
      ]),
    ).toEqual({ testsByDays: [1, 0, 2], lastDay: Date.UTC(2026, 0, 1) });
  });

  it("leaves a new profile empty", () => {
    const now = new Date();
    expect(buildDesktopTestActivity([], now)).toEqual({
      testsByDays: [],
      lastDay: now.getTime(),
    });
  });
});
