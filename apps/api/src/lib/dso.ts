/**
 * "Paid faster" maths for the guarantee: compare a workspace's baseline
 * days-to-pay (before AutoCollect) with invoices AutoCollect chased.
 * Pure and unit-tested; the SQL only supplies the inputs.
 */

/** Days after setting a baseline during which a workspace admin may still change it. */
export const BASELINE_EDIT_WINDOW_DAYS = 14;
/** Paid invoices needed before an improvement figure is shown. */
export const MIN_SAMPLE = 5;
/** Window the current figure is measured over. */
export const MEASURE_WINDOW_DAYS = 60;
/** Improvement the guarantee promises. */
export const GUARANTEE_DAYS = 14;

const DAY_MS = 86_400_000;

export function canEditBaseline(setAt: Date | null, now: Date = new Date()): boolean {
  if (!setAt) return true;
  return now.getTime() - setAt.getTime() < BASELINE_EDIT_WINDOW_DAYS * DAY_MS;
}

export type DsoProgress =
  | { status: "no_baseline" }
  | { status: "collecting"; baselineDays: number; sample: number; needed: number }
  | { status: "ready"; baselineDays: number; currentDays: number; daysFaster: number; sample: number; guaranteeMet: boolean };

export function summarizeDso(input: { baselineDays: number | null; currentDays: number | null; sample: number }): DsoProgress {
  const { baselineDays, currentDays, sample } = input;
  if (baselineDays == null) return { status: "no_baseline" };
  if (currentDays == null || sample < MIN_SAMPLE) {
    return { status: "collecting", baselineDays, sample, needed: Math.max(0, MIN_SAMPLE - sample) };
  }
  const current = Math.round(currentDays);
  const daysFaster = baselineDays - current;
  return { status: "ready", baselineDays, currentDays: current, daysFaster, sample, guaranteeMet: daysFaster >= GUARANTEE_DAYS };
}
