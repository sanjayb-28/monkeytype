import type {
  Mode,
  PersonalBest,
  PersonalBests,
} from "@monkeytype/schemas/shared";
import type { NormalizedLocalResult } from "../collections/results";

import { getFunbox } from "@monkeytype/funbox";
import type { CompletedEvent } from "@monkeytype/schemas/results";

type PersonalBestCandidate = Pick<
  CompletedEvent,
  "acc" | "bailedOut" | "funbox" | "mode" | "wpm"
> & { stopOnLetter?: boolean };

export type DesktopPersonalBestDecision = {
  isPersonalBest: boolean;
  shouldCelebrate: boolean;
};

export function getDesktopPersonalBestDecision(
  result: PersonalBestCandidate,
  previousWpm: number | undefined,
): DesktopPersonalBestDecision {
  const eligible =
    result.mode !== "quote" &&
    !result.bailedOut &&
    (!result.stopOnLetter || result.acc === 100) &&
    getFunbox(result.funbox).every((funbox) => funbox.canGetPb);
  const isPersonalBest =
    eligible && (previousWpm === undefined || result.wpm > previousWpm);

  return {
    isPersonalBest,
    // Web Monkeytype celebrates an improvement, but not the first recorded PB.
    shouldCelebrate: isPersonalBest && previousWpm !== undefined,
  };
}

function matchingBestIndex(
  bests: PersonalBest[],
  result: NormalizedLocalResult<Mode>,
): number {
  return bests.findIndex(
    (best) =>
      (best.punctuation ?? false) === result.punctuation &&
      (best.numbers ?? false) === result.numbers &&
      best.difficulty === result.difficulty &&
      best.language === result.language &&
      (best.lazyMode ?? false) === result.lazyMode,
  );
}

/** Updates one category if the result is eligible and improves it. */
export function recordDesktopPersonalBest(
  bests: PersonalBests,
  result: NormalizedLocalResult<Mode>,
): void {
  const mode = (bests[result.mode] ??= {}) as Record<string, PersonalBest[]>;
  const candidates = mode[result.mode2] ?? [];
  const index = matchingBestIndex(candidates, result);
  if (
    !getDesktopPersonalBestDecision(result, candidates[index]?.wpm)
      .isPersonalBest
  ) {
    return;
  }
  const best: PersonalBest = {
    acc: result.acc,
    consistency: result.consistency,
    difficulty: result.difficulty,
    language: result.language,
    lazyMode: result.lazyMode,
    numbers: result.numbers,
    punctuation: result.punctuation,
    raw: result.rawWpm,
    timestamp: result.timestamp,
    wpm: result.wpm,
  };
  if (index === -1) candidates.push(best);
  else candidates[index] = best;
  mode[result.mode2] = candidates;
}

/** Only removing the current best can lower a tag's record. */
export function clearMatchingDesktopPb(
  bests: PersonalBests,
  result: NormalizedLocalResult<Mode>,
): boolean {
  const candidates =
    (bests[result.mode] as Record<string, PersonalBest[]> | undefined)?.[
      result.mode2
    ] ?? [];
  const index = matchingBestIndex(candidates, result);
  if (candidates[index]?.wpm !== result.wpm) return false;
  candidates.splice(index, 1);
  return true;
}
