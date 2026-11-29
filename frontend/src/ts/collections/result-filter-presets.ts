import { ResultFilters } from "@monkeytype/schemas/users";
import { queryCollectionOptions } from "@tanstack/query-db-collection";
import {
  createCollection,
  createOptimisticAction,
  useLiveQuery,
} from "@tanstack/solid-db";
import { createRoot } from "solid-js";
import Ape from "../ape";
import { createEffectOn } from "../hooks/effects";
import { queryClient } from "../queries";
import { baseKey } from "../queries/utils/keys";
import {
  replaceSpacesWithUnderscores,
  replaceUnderscoresWithSpaces,
} from "../utils/strings";
import { tempId, keepForever } from "./utils/misc";
import { fetchUserFromApi } from "../ape/user";
import { isAuthenticated } from "../auth/state";
import { envConfig } from "virtual:env-config";

const queryKeys = {
  root: () => [...baseKey("resultFilterPresets", { isUserSpecific: true })],
};

const resultFilterPresetsCollection = createCollection({
  ...queryCollectionOptions({
    ...keepForever,
    staleTime: Infinity,
    startSync: !envConfig.isDesktop,
    networkMode: envConfig.isDesktop ? "always" : "online",
    queryKey: queryKeys.root(),
    queryClient,
    enabled: () => isAuthenticated() || envConfig.isDesktop,
    getKey: (it) => it._id,
    queryFn: async () => {
      if (envConfig.isDesktop) {
        const { readDesktopField } = await import("../desktop/storage");
        return readDesktopField("resultFilterPresets");
      }
      const userData = await fetchUserFromApi();
      if (userData === undefined) return [];

      return (userData.resultFilterPresets ?? []).map((it) => ({
        ...it,
        name: replaceUnderscoresWithSpaces(it.name),
      }));
    },
  }),
  ...keepForever,
});

// Its query is created disabled: startSync runs at module load, before the
// auth state resolves, and the query never re-evaluates `enabled` on its own.
// Kick the download when the user signs in, like the other user collections.
createRoot(() =>
  createEffectOn(isAuthenticated, (hasUser) => {
    if (hasUser) {
      void resultFilterPresetsCollection.utils.refetch();
    }
  }),
);

// oxlint-disable-next-line typescript/explicit-function-return-type
export function useResultFilterPresetsLiveQuery() {
  return useLiveQuery((q) => {
    if (!isAuthenticated() && !envConfig.isDesktop) return undefined;
    return q.from({ presets: resultFilterPresetsCollection });
  });
}

type ActionType = {
  insertResultFilterPreset: {
    name: string;
    filters: ResultFilters;
  };
  deleteResultFilterPreset: {
    presetId: string;
  };
};

const actions = {
  insertResultFilterPreset: createOptimisticAction<
    ActionType["insertResultFilterPreset"]
  >({
    onMutate: ({ name, filters }) => {
      resultFilterPresetsCollection.insert({
        ...structuredClone(filters),
        _id: tempId(),
        name,
      });
    },
    mutationFn: async ({ name, filters }) => {
      const response = await Ape.users.addResultFilterPreset({
        body: {
          ...structuredClone(filters),
          name: replaceSpacesWithUnderscores(name),
        },
      });
      if (response.status !== 200) {
        throw new Error(
          `Failed to insert result filter presets: ${response.body.message}`,
        );
      }

      const newPreset: ResultFilters = {
        ...structuredClone(filters),
        _id: response.body.data,
        name,
      };

      await resultFilterPresetsCollection.utils.writeInsert(newPreset);
    },
  }),
  deleteResultFilterPreset: createOptimisticAction<
    ActionType["deleteResultFilterPreset"]
  >({
    onMutate: ({ presetId }) => {
      resultFilterPresetsCollection.delete(presetId);
    },
    mutationFn: async ({ presetId }) => {
      const response = await Ape.users.removeResultFilterPreset({
        params: { presetId },
      });

      if (response.status !== 200) {
        throw new Error(
          `Failed to delete result filter presets: ${response.body.message}`,
        );
      }

      await resultFilterPresetsCollection.utils.writeDelete(presetId);
    },
  }),
};

export async function insertResultFilterPreset(
  params: ActionType["insertResultFilterPreset"],
): Promise<void> {
  if (envConfig.isDesktop) {
    const { saveDesktopData } = await import("../desktop/storage");
    const preset = {
      ...structuredClone(params.filters),
      _id: crypto.randomUUID().replaceAll("-", ""),
      name: replaceUnderscoresWithSpaces(params.name),
    };
    await resultFilterPresetsCollection.stateWhenReady();
    await saveDesktopData((data) => ({
      resultFilterPresets: [...data.resultFilterPresets, preset],
    }));
    await resultFilterPresetsCollection.utils.writeInsert(preset);
    return;
  }
  const transaction = actions.insertResultFilterPreset(params);
  await transaction.when("settled");
}

export async function deleteResultFilterPreset(
  params: ActionType["deleteResultFilterPreset"],
): Promise<void> {
  if (envConfig.isDesktop) {
    const { saveDesktopData } = await import("../desktop/storage");
    await resultFilterPresetsCollection.stateWhenReady();
    await saveDesktopData((data) => ({
      resultFilterPresets: data.resultFilterPresets.filter(
        (item) => item._id !== params.presetId,
      ),
    }));
    await resultFilterPresetsCollection.utils.writeDelete(params.presetId);
    return;
  }
  const transaction = actions.deleteResultFilterPreset(params);
  await transaction.when("settled");
}
