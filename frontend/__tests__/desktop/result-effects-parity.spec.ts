import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const frontendRoot = process.cwd().endsWith("/frontend")
  ? process.cwd()
  : resolve(process.cwd(), "frontend");

describe("desktop result effect parity", () => {
  it("keeps the original confetti renderer and its worker permission wired to validated local PBs", async () => {
    const [resultSource, electronMainSource] = await Promise.all([
      readFile(resolve(frontendRoot, "src/ts/elements/confetti.ts"), "utf8"),
      readFile(resolve(frontendRoot, "../desktop/src/main.ts"), "utf8"),
    ]);
    expect(resultSource).toContain('import confetti from "canvas-confetti";');
    expect(resultSource).toContain("if (isSlowTimer()) return;");
    expect(resultSource.match(/void confetti\(\{/g)).toHaveLength(2);
    // The Electron renderer uses Chromium's native animation and worker path.
    // Remote requests and unrelated device/browser permissions are denied, while
    // Blob workers used by canvas-confetti remain available.
    expect(electronMainSource).toContain('"http://*/*"');
    expect(electronMainSource).toContain('"wss://*/*"');
    expect(electronMainSource).toContain("setPermissionRequestHandler");
    expect(electronMainSource).toContain('"clipboard-sanitized-write"');
  });
});
