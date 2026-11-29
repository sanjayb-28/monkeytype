// Import sorting is disabled for this file (.oxfmtrc.json): many imports run
// side effects on load, so their order matters.

// register signal tracking hook before any signals are created
import "../dev/signal-tracker";
//enable solidjs-devtools
import "solid-devtools";
import "../test/tts";
import "../input/hotkeys";
import "../../styles/desktop.scss";
import { render } from "solid-js/web";

import { setAuthState } from "../auth/state";
import { App } from "../components/core/App";
import { loadFromLocalStorage } from "../config/lifecycle";
import { setAppReady } from "../states/core";
import { showMainWindow } from "./native-window";
import { initializeDesktopSession } from "./session";

// Lock Math.random
Object.defineProperty(Math, "random", {
  value: Math.random,
  writable: false,
  configurable: false,
  enumerable: true,
});

// Freeze Math object
Object.freeze(Math);

// Lock Math on window
Object.defineProperty(window, "Math", {
  value: Math,
  writable: false,
  configurable: false,
  enumerable: true,
});

async function bootDesktop(): Promise<void> {
  await initializeDesktopSession();
  await loadFromLocalStorage();
  setAuthState("signedOut");
  render(() => <App />, document.body);
  setAppReady(true);
  await showMainWindow();
  window.dispatchEvent(new Event("resize"));
}

void bootDesktop();
