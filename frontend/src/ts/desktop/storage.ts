import type { Language } from "@monkeytype/schemas/languages";
import { PresetSchema, type Preset } from "@monkeytype/schemas/presets";
import type { Mode, PersonalBests } from "@monkeytype/schemas/shared";
import {
  CustomThemeSchema,
  type CustomTheme,
  ResultFiltersSchema,
  type ResultFilters,
  UserTagSchema,
  type UserTag,
} from "@monkeytype/schemas/users";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";

import type { NormalizedLocalResult } from "../collections/results";

import {
  recordDesktopPersonalBest,
  clearMatchingDesktopPb,
} from "./personal-best";
import { normalizeResult } from "./result-normalization";

const legacyStorageKey = "monkeytype.desktop.data.v1";
const defaultDatabaseName = "monkeytype-desktop-data";
const metadataKey = "snapshot";

export type DesktopData = {
  customThemes: CustomTheme[];
  favoriteQuotes: Partial<Record<Language, string[]>>;
  personalBests: PersonalBests;
  presets: Preset[];
  resultFilterPresets: ResultFilters[];
  results: NormalizedLocalResult<Mode>[];
  tags: (UserTag & { active: boolean })[];
  typingStats: {
    timeTyping: number;
    startedTests: number;
    completedTests: number;
  };
  xp: number;
  streak: number;
  maxStreak: number;
};

export type DesktopMetadata = Omit<DesktopData, "results">;
type DesktopUpdate = Partial<DesktopMetadata> & {
  appendResult?: NormalizedLocalResult<Mode>;
};
type DesktopWrite =
  | DesktopUpdate
  | ((
      current: DesktopMetadata,
      hasResult: (id: string) => boolean,
    ) => DesktopUpdate | undefined);

type DesktopDatabase = DBSchema & {
  metadata: {
    key: string;
    value: DesktopMetadata;
  };
  results: {
    key: string;
    value: NormalizedLocalResult<Mode>;
    indexes: { timestamp: number };
  };
};

export const defaultDesktopData = (): DesktopData => ({
  customThemes: [],
  favoriteQuotes: {},
  personalBests: {
    time: {},
    words: {},
    quote: {},
    zen: {},
    custom: {},
  },
  presets: [],
  resultFilterPresets: [],
  results: [],
  tags: [],
  typingStats: {
    timeTyping: 0,
    startedTests: 0,
    completedTests: 0,
  },
  xp: 0,
  streak: 0,
  maxStreak: 0,
});

const metadataFromData = (data: DesktopData): DesktopMetadata => ({
  customThemes: data.customThemes,
  favoriteQuotes: data.favoriteQuotes,
  personalBests: data.personalBests,
  presets: data.presets,
  resultFilterPresets: data.resultFilterPresets,
  tags: data.tags,
  typingStats: data.typingStats,
  xp: data.xp,
  streak: data.streak,
  maxStreak: data.maxStreak,
});

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const isResultCandidate = (
  value: unknown,
): value is NormalizedLocalResult<Mode> => {
  if (typeof value !== "object" || value === null) return false;
  const result = value as Partial<NormalizedLocalResult<Mode>>;
  return (
    typeof result._id === "string" &&
    result._id.length > 0 &&
    isFiniteNumber(result.timestamp) &&
    isFiniteNumber(result.wpm) &&
    isFiniteNumber(result.rawWpm) &&
    isFiniteNumber(result.acc) &&
    isFiniteNumber(result.consistency) &&
    isFiniteNumber(result.testDuration) &&
    typeof result.mode === "string" &&
    typeof result.mode2 === "string"
  );
};

const safeNonNegativeNumber = (value: unknown): number =>
  isFiniteNumber(value) && value >= 0 ? value : 0;

const sanitizeMetadata = (value: unknown): DesktopMetadata => {
  const fallback = defaultDesktopData();
  if (typeof value !== "object" || value === null) {
    return metadataFromData(fallback);
  }
  const candidate = value as Partial<DesktopMetadata>;
  const typingStats = candidate.typingStats;
  return {
    customThemes: sanitizeCustomThemes(candidate.customThemes),
    favoriteQuotes: candidate.favoriteQuotes ?? {},
    personalBests:
      candidate.personalBests ?? structuredClone(fallback.personalBests),
    presets: sanitizePresets(candidate.presets),
    resultFilterPresets: sanitizeResultFilterPresets(
      candidate.resultFilterPresets,
    ),
    tags: sanitizeTags(candidate.tags),
    typingStats: {
      completedTests: safeNonNegativeNumber(typingStats?.completedTests),
      startedTests: safeNonNegativeNumber(typingStats?.startedTests),
      timeTyping: safeNonNegativeNumber(typingStats?.timeTyping),
    },
    xp: safeNonNegativeNumber(candidate.xp),
    streak: safeNonNegativeNumber(candidate.streak),
    maxStreak: safeNonNegativeNumber(candidate.maxStreak),
  };
};

const sanitizeResults = (value: unknown): NormalizedLocalResult<Mode>[] =>
  Array.isArray(value)
    ? value.filter(isResultCandidate).map((result) => normalizeResult(result))
    : [];

const sanitizePresets = (value: unknown): Preset[] =>
  Array.isArray(value)
    ? value.flatMap((preset) => {
        if (typeof preset !== "object" || preset === null) return [];
        const candidate = preset as Record<string, unknown>;
        const parsed = PresetSchema.safeParse({
          ...candidate,
          name:
            typeof candidate["name"] === "string"
              ? candidate["name"].replace(/ /g, "_")
              : candidate["name"],
        });
        return parsed.success
          ? [{ ...parsed.data, name: parsed.data.name.replace(/_/g, " ") }]
          : [];
      })
    : [];

const sanitizeCustomThemes = (value: unknown): CustomTheme[] =>
  Array.isArray(value)
    ? value.flatMap((theme) => {
        const parsed = CustomThemeSchema.safeParse(theme);
        return parsed.success ? [parsed.data] : [];
      })
    : [];

const sanitizeResultFilterPresets = (value: unknown): ResultFilters[] =>
  Array.isArray(value)
    ? value.flatMap((preset) => {
        if (typeof preset !== "object" || preset === null) return [];
        const candidate = preset as Record<string, unknown>;
        const parsed = ResultFiltersSchema.safeParse({
          ...candidate,
          name:
            typeof candidate["name"] === "string"
              ? candidate["name"].replace(/ /g, "_")
              : candidate["name"],
        });
        return parsed.success
          ? [{ ...parsed.data, name: parsed.data.name.replace(/_/g, " ") }]
          : [];
      })
    : [];

const sanitizeTags = (value: unknown): (UserTag & { active: boolean })[] =>
  Array.isArray(value)
    ? value.flatMap((tag) => {
        if (typeof tag !== "object" || tag === null) return [];
        const { active, ...candidate } = tag as Record<string, unknown>;
        const parsed = UserTagSchema.safeParse({
          ...candidate,
          name:
            typeof candidate["name"] === "string"
              ? candidate["name"].replace(/ /g, "_")
              : candidate["name"],
        });
        return parsed.success
          ? [
              {
                ...parsed.data,
                name: parsed.data.name.replace(/_/g, " "),
                active: active === true,
              },
            ]
          : [];
      })
    : [];

/** Recalculate just this result's category in tags that lost it. */
function rebuildTagBests(
  tags: DesktopData["tags"],
  lost: NormalizedLocalResult<Mode>,
  remaining: DesktopData["results"],
): DesktopData["tags"] {
  return tags.map((tag) => {
    if (!lost.tags.includes(tag._id) || tag.personalBests === undefined) {
      return tag;
    }
    const bests = structuredClone(tag.personalBests);
    if (!clearMatchingDesktopPb(bests, lost)) return tag;
    for (const result of remaining) {
      if (
        result.tags.includes(tag._id) &&
        result.mode === lost.mode &&
        result.mode2 === lost.mode2 &&
        result.language === lost.language &&
        result.difficulty === lost.difficulty &&
        result.punctuation === lost.punctuation &&
        result.numbers === lost.numbers &&
        result.lazyMode === lost.lazyMode
      ) {
        recordDesktopPersonalBest(bests, result);
      }
    }
    return { ...tag, personalBests: bests };
  });
}

function recordTagBests(
  tags: DesktopData["tags"],
  result: NormalizedLocalResult<Mode>,
): DesktopData["tags"] {
  return tags.map((tag) => {
    if (!result.tags.includes(tag._id)) return tag;
    const bests = structuredClone(
      tag.personalBests ?? defaultDesktopData().personalBests,
    );
    recordDesktopPersonalBest(bests, result);
    return { ...tag, personalBests: bests };
  });
}

const rebuildHistoryMetadata = (
  current: DesktopData,
  results: NormalizedLocalResult<Mode>[],
): DesktopData => {
  const personalBests = defaultDesktopData().personalBests;
  for (const result of results) {
    recordDesktopPersonalBest(personalBests, result);
  }

  return {
    ...current,
    personalBests,
    results,
    typingStats: {
      completedTests: results.length,
      startedTests: results.reduce(
        (total, result) => total + result.restartCount + 1,
        0,
      ),
      timeTyping: results.reduce(
        (total, result) =>
          total +
          Math.max(
            0,
            result.testDuration +
              result.incompleteTestSeconds -
              result.afkDuration,
          ),
        0,
      ),
    },
  };
};

const readLegacyData = (storage: Storage | undefined): DesktopData | null => {
  if (storage === undefined) return null;
  try {
    const serialized = storage.getItem(legacyStorageKey);
    if (serialized === null) return null;
    const parsed = JSON.parse(serialized) as Partial<DesktopData>;
    return {
      ...sanitizeMetadata(parsed),
      results: sanitizeResults(parsed.results),
    };
  } catch (error) {
    console.error("Failed to migrate legacy Monkeytype desktop data", error);
    return null;
  }
};

export class DesktopStorage {
  private readonly dbPromise: Promise<IDBPDatabase<DesktopDatabase>>;
  private readonly legacyStorage: Storage | undefined;
  private cache = defaultDesktopData();
  private initialization?: Promise<void>;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(
    databaseName = defaultDatabaseName,
    legacyStorage: Storage | undefined = globalThis.localStorage,
  ) {
    this.legacyStorage = legacyStorage;
    this.dbPromise = openDB<DesktopDatabase>(databaseName, 1, {
      upgrade(database) {
        if (!database.objectStoreNames.contains("metadata")) {
          database.createObjectStore("metadata");
        }
        if (!database.objectStoreNames.contains("results")) {
          const results = database.createObjectStore("results", {
            keyPath: "_id",
          });
          results.createIndex("timestamp", "timestamp");
        }
      },
    });
  }

  async initialize(): Promise<DesktopData> {
    await this.ensureInitialized();
    return this.load();
  }

  async read<K extends keyof DesktopData>(field: K): Promise<DesktopData[K]> {
    await this.ensureInitialized();
    return structuredClone(this.cache[field]);
  }

  private async ensureInitialized(): Promise<void> {
    this.initialization ??= this.readInitialData().catch((error: unknown) => {
      this.initialization = undefined;
      throw error;
    });
    await this.initialization;
  }

  private async readInitialData(): Promise<void> {
    const database = await this.dbPromise;
    const [storedMetadata, storedResults] = await Promise.all([
      database.get("metadata", metadataKey),
      database.getAllFromIndex("results", "timestamp"),
    ]);

    if (storedMetadata === undefined && storedResults.length === 0) {
      const legacy = readLegacyData(this.legacyStorage);
      if (legacy !== null) {
        await this.replaceImmediately(database, legacy);
        this.legacyStorage?.removeItem(legacyStorageKey);
        this.cache = legacy;
      }
    } else {
      this.cache = {
        ...sanitizeMetadata(storedMetadata),
        results: sanitizeResults(storedResults),
      };
    }

    dispatchUpdatedEvent();
  }

  load(): DesktopData {
    return structuredClone(this.cache);
  }

  async save(update: DesktopWrite): Promise<void> {
    return this.enqueue(async () => {
      const database = await this.dbPromise;
      const change =
        typeof update === "function"
          ? update(structuredClone(metadataFromData(this.cache)), (id) =>
              this.cache.results.some((item) => item._id === id),
            )
          : update;
      if (change === undefined) return;
      const { appendResult, ...fields } = change;
      const next: DesktopData = { ...this.cache, ...fields };
      const result =
        appendResult === undefined ? undefined : normalizeResult(appendResult);
      if (result !== undefined) {
        next.results = [...this.cache.results, result];
        next.tags = recordTagBests(next.tags, result);
      }
      const metadata = structuredClone(metadataFromData(next));
      const transaction = database.transaction(
        ["metadata", "results"],
        "readwrite",
      );
      await Promise.all([
        transaction.objectStore("metadata").put(metadata, metadataKey),
        result === undefined
          ? undefined
          : transaction.objectStore("results").put(result),
        transaction.done,
      ]);
      this.cache = next;
      dispatchUpdatedEvent();
    });
  }

  async replace(
    replacement: DesktopData | ((data: DesktopData) => DesktopData),
  ): Promise<void> {
    return this.enqueue(async () => {
      const database = await this.dbPromise;
      const data =
        typeof replacement === "function"
          ? replacement(this.load())
          : replacement;
      const sanitized: DesktopData = {
        ...sanitizeMetadata(data),
        results: sanitizeResults(data.results),
      };
      await this.replaceImmediately(database, sanitized);
      this.cache = sanitized;
      dispatchUpdatedEvent();
    });
  }

  async deleteResult(resultId: string): Promise<void> {
    return this.enqueue(async () => {
      const database = await this.dbPromise;
      const results = this.cache.results.filter(
        (result) => result._id !== resultId,
      );
      const removed = this.cache.results.find(
        (result) => result._id === resultId,
      );
      if (removed === undefined) return;
      const next = rebuildHistoryMetadata(this.cache, results);
      next.tags = rebuildTagBests(next.tags, removed, results);
      const transaction = database.transaction(
        ["metadata", "results"],
        "readwrite",
      );
      await transaction.objectStore("results").delete(resultId);
      await transaction
        .objectStore("metadata")
        .put(metadataFromData(next), metadataKey);
      await transaction.done;
      this.cache = next;
      dispatchUpdatedEvent();
    });
  }

  async updateResultTags(resultId: string, tags: string[]): Promise<void> {
    return this.enqueue(async () => {
      const result = this.cache.results.find((item) => item._id === resultId);
      if (result === undefined) throw new Error("Local result not found");

      const updated = { ...result, tags: [...tags] };
      const database = await this.dbPromise;
      const next = {
        ...this.cache,
        results: this.cache.results.map((item) =>
          item._id === resultId ? updated : item,
        ),
      };
      const removed = result.tags.filter((id) => !tags.includes(id));
      const added = tags.filter((id) => !result.tags.includes(id));
      next.tags = rebuildTagBests(
        next.tags,
        { ...result, tags: removed },
        next.results,
      );
      next.tags = recordTagBests(next.tags, { ...result, tags: added });
      const transaction = database.transaction(
        ["metadata", "results"],
        "readwrite",
      );
      await transaction.objectStore("results").put(updated);
      await transaction
        .objectStore("metadata")
        .put(metadataFromData(next), metadataKey);
      await transaction.done;
      this.cache = next;
      dispatchUpdatedEvent();
    });
  }

  async clear(): Promise<void> {
    return this.enqueue(async () => {
      const database = await this.dbPromise;
      const empty = defaultDesktopData();
      const next: DesktopData = {
        ...this.cache,
        personalBests: empty.personalBests,
        tags: this.cache.tags.map((tag) => ({
          ...tag,
          personalBests: empty.personalBests,
        })),
        results: [],
        typingStats: empty.typingStats,
        xp: 0,
        streak: 0,
        maxStreak: 0,
      };
      await this.replaceImmediately(database, next);
      this.cache = next;
      dispatchUpdatedEvent();
    });
  }

  close(): void {
    void this.dbPromise.then((database) => database.close());
  }

  private async enqueue(operation: () => Promise<void>): Promise<void> {
    const run = async (): Promise<void> => {
      await this.ensureInitialized();
      await operation();
    };
    const queued = this.writeQueue.then(run, run);
    this.writeQueue = queued.catch(() => undefined);
    return queued;
  }

  private async replaceImmediately(
    database: IDBPDatabase<DesktopDatabase>,
    data: DesktopData,
  ): Promise<void> {
    const transaction = database.transaction(
      ["metadata", "results"],
      "readwrite",
    );
    await transaction.objectStore("results").clear();
    for (const result of data.results) {
      await transaction.objectStore("results").put(normalizeResult(result));
    }
    await transaction
      .objectStore("metadata")
      .put(metadataFromData(data), metadataKey);
    await transaction.done;
  }
}

const dispatchUpdatedEvent = (): void => {
  globalThis.window?.dispatchEvent(
    new CustomEvent("monkeytype:desktop-data-updated"),
  );
};

let desktopStorage: DesktopStorage | undefined;

const getDesktopStorage = (): DesktopStorage =>
  (desktopStorage ??= new DesktopStorage());

export const initializeDesktopStorage = async (): Promise<DesktopData> =>
  getDesktopStorage().initialize();

export const readDesktopField = async <K extends keyof DesktopData>(
  field: K,
): Promise<DesktopData[K]> => getDesktopStorage().read(field);

export const loadDesktopData = (): DesktopData => getDesktopStorage().load();

export const saveDesktopData = async (update: DesktopWrite): Promise<void> =>
  getDesktopStorage().save(update);

export const replaceDesktopData = async (
  data: DesktopData | ((current: DesktopData) => DesktopData),
): Promise<void> => getDesktopStorage().replace(data);

export const deleteDesktopResult = async (resultId: string): Promise<void> =>
  getDesktopStorage().deleteResult(resultId);

export const updateDesktopResultTags = async (
  resultId: string,
  tags: string[],
): Promise<void> => getDesktopStorage().updateResultTags(resultId, tags);

export const clearDesktopData = async (): Promise<void> =>
  getDesktopStorage().clear();
