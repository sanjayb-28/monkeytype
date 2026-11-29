import type { OptimisticMutation } from "../queries/utils/optimistic-mutation";
import type { SessionQuery } from "../queries/utils/session-query";

import { saveDesktopData, type DesktopMetadata } from "./storage";

/** Apply the same edit to the serialized IndexedDB write and its reactive view. */
export function desktopMutation<T extends object, V>(
  query: SessionQuery<T>,
  name: string,
  applyFn: (value: T, vars: V) => void,
  persist: (data: DesktopMetadata, vars: V) => Partial<DesktopMetadata>,
): OptimisticMutation<T, V> {
  return {
    mutationKey: [...query.key, name],
    networkMode: "always",
    mutationFn: async (vars) => {
      await saveDesktopData((data) => persist(data, vars));
      return vars;
    },
    onSuccess: (vars) => query.update((data) => applyFn(data, vars)),
  };
}
