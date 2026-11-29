import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const frontendRoot = process.cwd().endsWith("/frontend")
  ? process.cwd()
  : resolve(process.cwd(), "frontend");

describe("desktop renderer shell", () => {
  it("loads the shared Solid app from the offline entry point", async () => {
    const [html, desktopEntry, webEntry] = await Promise.all([
      readFile(resolve(frontendRoot, "src/desktop.html"), "utf8"),
      readFile(resolve(frontendRoot, "src/ts/desktop/index.tsx"), "utf8"),
      readFile(resolve(frontendRoot, "src/ts/index.tsx"), "utf8"),
    ]);

    expect(html).toContain('src="ts/desktop/index.tsx"');
    expect(html).toContain('src="html/desktop-warnings.html"');
    expect(html).not.toMatch(/src="https?:|data-component=/);
    for (const entry of [desktopEntry, webEntry]) {
      expect(entry).toContain("render(() => <App />, document.body)");
    }
  });

  it("uses the same profile and XP overlay container in both nav variants", async () => {
    const nav = await readFile(
      resolve(frontendRoot, "src/ts/components/layout/header/Nav.tsx"),
      "utf8",
    );
    expect(nav.match(/<AccountXpContainer>/g)).toHaveLength(2);
    expect(nav.match(/<AccountXpBar \/>/g)).toHaveLength(1);
  });

  it("offers the commandline, practice and advanced settings modals offline", async () => {
    const desktopModals = await readFile(
      resolve(frontendRoot, "src/ts/desktop/components/DesktopModals.tsx"),
      "utf8",
    );
    for (const component of [
      "CommandlineModal",
      "PractiseWordsModal",
      "TheRestModal",
    ]) {
      expect(desktopModals).toContain(`<${component} />`);
    }
  });
});
