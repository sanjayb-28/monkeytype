import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { EnvConfig } from "../../src/ts/types/virtual-env-config";

import { cleanupApp, renderApp } from "../__harness__/app-shell";

vi.mock("virtual:env-config", async (importOriginal) => {
  const { envConfig } = await importOriginal<{ envConfig: EnvConfig }>();
  return { envConfig: { ...envConfig, isDesktop: true } };
});
vi.mock("../../src/ts/desktop/components/DesktopAccountPage", () => ({
  DesktopAccountPage: () => "Local typing history",
}));
vi.mock("../../src/ts/desktop/components/DesktopAboutPage", () => ({
  DesktopAboutPage: () => "Local app information",
}));

describe("desktop routes", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "Date",
        "requestAnimationFrame",
        "cancelAnimationFrame",
      ],
    });
  });
  afterEach(() => {
    cleanupApp();
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it("opens the packaged entry on the test page", async () => {
    const app = renderApp({ url: "/desktop.html", authAvailable: false });
    await app.settle();
    expect(app.shownPage()).toBe("test");
    expect(app.url()).toBe("/");
  });

  it("navigates between local pages with no account or server", async () => {
    const app = renderApp({ authAvailable: false });
    await app.settle();
    for (const to of ["/account", "/about", "/settings", "/"] as const) {
      await app.navigate({ to });
      await app.settle();
      expect(app.url()).toBe(to);
      expect(app.shownPage()).toBe(to.slice(1) || "test");
    }
    expect(app.queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it("leaves online routes unavailable", async () => {
    const app = renderApp({ url: "/leaderboards", authAvailable: false });
    await app.settle();
    expect(app.shownPage()).toBe("404");
  });
});
