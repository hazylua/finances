import { t } from "../shared/i18n";

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const SYNCS_PER_DAY_BY_DEFAULT = 4;

export const DEFAULT_SYNC_INTERVAL_MINUTES = MINUTES_PER_DAY / SYNCS_PER_DAY_BY_DEFAULT;

export function syncIntervalLabel(minutes: number): string {
  const { unit, count } = inLargestUnit(minutes);
  return t(`settings.interval.${unit}`, { count });
}

export function syncFrequencyLabel(minutes: number): string {
  const { unit, count } = inLargestUnit(minutes);
  return t(`settings.frequency.${unit}`, { count });
}

function inLargestUnit(minutes: number): { unit: "minutes" | "hours" | "days"; count: number } {
  if (minutes % MINUTES_PER_DAY === 0) {
    return { unit: "days", count: minutes / MINUTES_PER_DAY };
  }
  if (minutes % MINUTES_PER_HOUR === 0) {
    return { unit: "hours", count: minutes / MINUTES_PER_HOUR };
  }
  return { unit: "minutes", count: minutes };
}
