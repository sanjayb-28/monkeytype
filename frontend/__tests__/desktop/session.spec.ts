import "fake-indexeddb/auto";

import type { CustomTheme } from "@monkeytype/schemas/users";
import { onlineManager } from "@tanstack/solid-query";
import { expect, it, vi } from "vitest";

import {
  deleteResultFilterPreset,
  insertResultFilterPreset,
} from "../../src/ts/collections/result-filter-presets";
import {
  getSingleResultQueryOptions,
  getUserAverage10Once,
  getUserDailyBestOnce,
  saveLocalResult,
  type NormalizedLocalResult,
} from "../../src/ts/collections/results";
import defaultResultFilters from "../../src/ts/constants/default-result-filters";
import { queryClient } from "../../src/ts/queries";
import { initializeDesktopSession } from "../../src/ts/desktop/session";
import {
  defaultDesktopData,
  loadDesktopData,
} from "../../src/ts/desktop/storage";
import {
  addCustomTheme,
  deleteCustomTheme,
  editCustomTheme,
  getCustomThemes,
} from "../../src/ts/queries/custom-themes";
import {
  addPreset,
  deletePreset,
  editPreset,
  getPresets,
} from "../../src/ts/queries/presets";
import {
  clearTagPBs,
  deleteTag,
  getActiveTags,
  getTag,
  insertTag,
  setActiveTags,
  updateTagName,
} from "../../src/ts/queries/tags";
import { getUserData, setQuoteFavorite } from "../../src/ts/queries/user";

vi.mock("virtual:env-config", () => ({
  envConfig: {
    isDesktop: true,
    isDevelopment: true,
    backendUrl: "https://invalid.example",
  },
}));

it("migrates the previous local profile and keeps offline edits across session reloads", async () => {
  const original = defaultDesktopData();
  original.tags = [
    {
      _id: "old_tag",
      name: "deep focus",
      active: true,
      personalBests: original.personalBests,
    },
  ];
  original.favoriteQuotes = { english: ["41"] };
  localStorage.setItem("monkeytype.desktop.data.v1", JSON.stringify(original));
  await initializeDesktopSession();

  expect(getActiveTags().map((tag) => tag.name)).toEqual(["deep focus"]);
  const colors = Array<string>(10).fill("#eeeeee") as CustomTheme["colors"];
  const writes = await Promise.all([
    addCustomTheme({ name: "dusk", colors }),
    addPreset({
      name: "sprint",
      config: { time: 15 },
      settingGroups: undefined,
    }),
    insertTag("practice"),
    setQuoteFavorite({ language: "english", quoteId: "42", favorite: true }),
  ]);
  expect(writes.every((write) => write.error === null)).toBe(true);
  const tagId = loadDesktopData().tags.find(
    (tag) => tag.name === "practice",
  )?._id;
  expect(tagId).toBeTruthy();
  if (tagId === undefined) throw new Error("Missing local tag");
  const theme = getCustomThemes()[0];
  const preset = getPresets()[0];
  if (!theme || !preset) throw new Error("Missing local theme or preset");
  setActiveTags([tagId]);
  await Promise.all([
    editCustomTheme({ themeId: theme._id, name: "night", colors }),
    editPreset({ presetId: preset._id, name: "sprint edit" }),
    updateTagName(tagId, "training"),
    insertResultFilterPreset({
      name: "training results",
      filters: structuredClone(defaultResultFilters),
    }),
  ]);

  const result: NormalizedLocalResult<"time"> = {
    _id: "saved-once",
    dayTimestamp: Date.now(),
    blindMode: false,
    quoteLength: -1,
    words: 20,
    timeTyping: 17,
    keyConsistency: 95,
    chartData: { burst: [80], err: [0], wpm: [80] },
    name: "local",
    uid: "local",
    timestamp: Date.now(),
    wpm: 80,
    acc: 99,
    rawWpm: 80,
    consistency: 95,
    testDuration: 15,
    mode: "time",
    mode2: "15",
    language: "english",
    difficulty: "normal",
    tags: [tagId],
    funbox: [],
    afkDuration: 0,
    restartCount: 1,
    incompleteTestSeconds: 2,
    punctuation: false,
    numbers: false,
    lazyMode: false,
    bailedOut: false,
    charStats: [50, 0, 0, 0],
  };
  await Promise.all(
    [1, 2].map(async () =>
      saveLocalResult({ result, xp: 15, streak: 1, isPb: true }),
    ),
  );
  await initializeDesktopSession();

  expect(getActiveTags().map((tag) => tag._id)).toEqual([tagId]);
  expect(getTag(tagId)?.personalBests?.time["15"]?.[0]?.wpm).toBe(80);
  expect(getCustomThemes()[0]?.name).toBe("night");
  expect(getPresets()[0]?.name).toBe("sprint edit");
  expect(getUserData()).toMatchObject({
    name: "local",
    favoriteQuotes: { english: ["41", "42"] },
    xp: 15,
    streak: 1,
    testActivity: { testsByDays: [1] },
    typingStats: { completedTests: 1, startedTests: 2, timeTyping: 17 },
  });
  expect(loadDesktopData().results).toHaveLength(1);
  expect(await getUserAverage10Once(result)).toMatchObject({
    wpm: 80,
    acc: 99,
  });
  expect(await getUserDailyBestOnce(result)).toMatchObject({
    wpm: 80,
    acc: 99,
  });
  onlineManager.setOnline(false);
  try {
    const detail = await queryClient.query(
      getSingleResultQueryOptions(result._id),
    );
    expect(detail).toMatchObject({ _id: result._id, wpm: 80, tags: [tagId] });
  } finally {
    onlineManager.setOnline(true);
  }
  const filterPreset = loadDesktopData().resultFilterPresets[0];
  if (!filterPreset) throw new Error("Missing local result filter");
  await Promise.all([
    clearTagPBs(tagId),
    deleteCustomTheme({ themeId: theme._id }),
    deletePreset({ presetId: preset._id }),
    deleteResultFilterPreset({ presetId: filterPreset._id }),
  ]);
  await initializeDesktopSession();
  expect(getTag(tagId)?.personalBests?.time).toEqual({});
  await deleteTag(tagId);
  expect(loadDesktopData()).toMatchObject({
    customThemes: [],
    presets: [],
    resultFilterPresets: [],
    results: [{ tags: [] }],
    tags: original.tags.map((tag) => ({ ...tag, active: false })),
  });
});
