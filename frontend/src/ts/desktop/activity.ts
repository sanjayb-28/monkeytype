import type { TestActivity } from "@monkeytype/schemas/users";

const millisecondsPerDay = 24 * 60 * 60 * 1000;

/** The activity query consumes consecutive UTC day counts, ending at lastDay. */
export function buildDesktopTestActivity(
  results: readonly { timestamp: number }[],
  emptyCalendarDate = new Date(),
): TestActivity {
  if (results.length === 0) {
    return { testsByDays: [], lastDay: emptyCalendarDate.getTime() };
  }

  const counts = new Map<number, number>();
  let first = Infinity;
  let last = -Infinity;
  for (const { timestamp } of results) {
    const day = Math.floor(timestamp / millisecondsPerDay);
    first = Math.min(first, day);
    last = Math.max(last, day);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return {
    lastDay: last * millisecondsPerDay,
    testsByDays: Array.from(
      { length: last - first + 1 },
      (_, index) => counts.get(first + index) ?? 0,
    ),
  };
}
