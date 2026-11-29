import "fake-indexeddb/auto";

import { afterEach, describe, expect, it, vi } from "vitest";

import type { EnvConfig } from "../../src/ts/types/virtual-env-config";

import backgroundCommands from "../../src/ts/commandline/lists/custom-background";
import fontCommands from "../../src/ts/commandline/lists/font-family";
import FileStorage from "../../src/ts/utils/file-storage";

vi.mock("virtual:env-config", async (importOriginal) => {
  const { envConfig } = await importOriginal<{ envConfig: EnvConfig }>();
  return { envConfig: { ...envConfig, isDesktop: true } };
});

describe("desktop appearance commands", () => {
  afterEach(async () => FileStorage.deleteFile("LocalBackgroundFile"));

  it.each([false, true])(
    "offers the applicable local background action when a file exists: %s",
    async (exists) => {
      if (exists) {
        await FileStorage.storeFile(
          "LocalBackgroundFile",
          "data:image/png;base64,AAAA",
        );
      }
      const list = backgroundCommands[0]?.subgroup?.list ?? [];
      expect(list.map((it) => it.id)).toEqual([
        "customLocalBackground",
        "removeCustomBackground",
      ]);
      const available = await Promise.all(
        list.map(async (command) => await command.available?.()),
      );
      expect(available).toEqual([!exists, exists]);
    },
  );

  it("keeps system font names and local font file actions", () => {
    const list =
      fontCommands[0]?.subgroup?.list.find((it) => it.id === "customFont")
        ?.subgroup?.list ?? [];
    expect(list.map((it) => it.id)).toEqual([
      "customFontName",
      "customLocalFont",
      "removeLocalFont",
    ]);
  });
});
