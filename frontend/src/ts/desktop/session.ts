import { loadCustomThemes } from "../queries/custom-themes";
import { loadPresets } from "../queries/presets";
import { loadTags } from "../queries/tags";
import { loadUserData } from "../queries/user";

export async function initializeDesktopSession(): Promise<void> {
  await Promise.all([
    loadUserData(),
    loadTags(),
    loadPresets(),
    loadCustomThemes(),
  ]);
}
