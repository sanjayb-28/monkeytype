import "fake-indexeddb/auto";
import confetti from "canvas-confetti";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DesktopStorage,
  defaultDesktopData,
  loadDesktopData,
  replaceDesktopData,
} from "../../src/ts/desktop/storage";
import { loadTags } from "../../src/ts/queries/tags";
import { loadUserData } from "../../src/ts/queries/user";
import { resultState } from "../../src/ts/states/result";
import { getSaveStatus } from "../../src/ts/test/engine/state";
import { cleanupTestPage, renderTestPage } from "../__harness__/test-page";

vi.mock("virtual:env-config", async (importOriginal) => {
  const { envConfig } = await importOriginal<{
    envConfig: Record<string, unknown>;
  }>();
  return { envConfig: { ...envConfig, isDesktop: true } };
});

afterEach(async () => cleanupTestPage());

describe("offline result saving", () => {
  it("saves typed tests, awards XP, and celebrates only an improved personal best", async () => {
    const tagId = "000000000000000000000001";
    await replaceDesktopData({
      ...defaultDesktopData(),
      tags: [
        {
          _id: tagId,
          name: "Practice",
          active: true,
          personalBests: defaultDesktopData().personalBests,
        },
      ],
    });
    await Promise.all([loadUserData(), loadTags()]);
    const words = [
      "the",
      "fox",
      "ran",
      "to",
      "the",
      "old",
      "red",
      "barn",
      "at",
      "dawn",
    ];
    const page = await renderTestPage({ words });
    const complete = async (msPerWord: number): Promise<void> => {
      for (const [index, word] of words.entries()) {
        await page.type(index === words.length - 1 ? word : `${word} `);
        await page.advance(msPerWord);
      }
    };

    await complete(550);
    await vi.waitFor(() => expect(getSaveStatus()).toEqual({ state: "saved" }));
    const first = loadDesktopData();
    expect(first.results).toHaveLength(1);
    expect(first.results[0]).toMatchObject({
      isPb: true,
      _id: resultState.resultId,
    });
    expect(first.typingStats.completedTests).toBe(1);
    expect(first.results[0]?.tags).toEqual([tagId]);
    expect(first.tags[0]?.personalBests?.custom?.custom?.[0]?.wpm).toBe(
      first.results[0]?.wpm,
    );
    expect(first.streak).toBe(1);
    expect(first.xp).toBeGreaterThan(0);
    expect(resultState.crown.type).toBe("normal");
    expect(confetti).not.toHaveBeenCalled();

    page.restart();
    await page.advance(1000);
    vi.spyOn(DesktopStorage.prototype, "save").mockRejectedValueOnce(
      new Error("Storage write failed"),
    );
    await complete(300);
    await vi.waitFor(() =>
      expect(getSaveStatus()).toEqual({ state: "failed", canRetry: true }),
    );
    expect(loadDesktopData().results).toHaveLength(1);
    expect(resultState.crown.type).toBe("pending");
    expect(resultState.tags[0]?.isPb).toBe(false);
    expect(confetti).not.toHaveBeenCalled();
    document
      .querySelector<HTMLButtonElement>("#retrySavingResultButton")
      ?.click();
    await vi.waitFor(() => expect(getSaveStatus()).toEqual({ state: "saved" }));
    const second = loadDesktopData();
    expect(second.typingStats.completedTests).toBe(2);
    expect(second.results).toHaveLength(2);
    expect(second.results[1]).toMatchObject({
      isPb: true,
      _id: resultState.resultId,
    });
    expect(second.results[1]?.wpm).toBeGreaterThan(first.results[0]?.wpm ?? 0);
    expect(resultState.tags[0]?.isPb).toBe(true);
    expect(second.tags[0]?.personalBests?.custom?.custom?.[0]?.wpm).toBe(
      second.results[1]?.wpm,
    );
    expect(second.xp).toBeGreaterThan(first.xp);
    expect(confetti).toHaveBeenCalled();
    expect(document.querySelector("#result")?.textContent).not.toContain(
      "Sign in",
    );
  });
});
