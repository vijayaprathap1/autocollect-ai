import { describe, expect, it } from "vitest";
import { canEditBaseline, summarizeDso, MIN_SAMPLE } from "./dso.js";

describe("canEditBaseline", () => {
  const now = new Date("2026-12-24T12:00:00Z");
  it("allows setting when no baseline exists", () => expect(canEditBaseline(null, now)).toBe(true));
  it("allows changes inside the 14-day window", () => expect(canEditBaseline(new Date("2026-12-11T12:00:01Z"), now)).toBe(true));
  it("locks the baseline after 14 days", () => expect(canEditBaseline(new Date("2026-12-10T12:00:00Z"), now)).toBe(false));
});

describe("summarizeDso", () => {
  it("needs a baseline first", () => expect(summarizeDso({ baselineDays: null, currentDays: 20, sample: 9 })).toEqual({ status: "no_baseline" }));
  it("keeps collecting until enough invoices are paid", () =>
    expect(summarizeDso({ baselineDays: 45, currentDays: 30, sample: 3 })).toEqual({ status: "collecting", baselineDays: 45, sample: 3, needed: MIN_SAMPLE - 3 }));
  it("collects when nothing has been paid yet", () => expect(summarizeDso({ baselineDays: 45, currentDays: null, sample: 0 }).status).toBe("collecting"));
  it("reports the improvement and the guarantee", () =>
    expect(summarizeDso({ baselineDays: 47, currentDays: 30.6, sample: 8 })).toEqual({
      status: "ready", baselineDays: 47, currentDays: 31, daysFaster: 16, sample: 8, guaranteeMet: true,
    }));
  it("does not claim the guarantee below 14 days", () => expect(summarizeDso({ baselineDays: 40, currentDays: 30, sample: 5 })).toMatchObject({ daysFaster: 10, guaranteeMet: false }));
  it("reports a slowdown honestly", () => expect(summarizeDso({ baselineDays: 20, currentDays: 25, sample: 6 })).toMatchObject({ daysFaster: -5, guaranteeMet: false }));
});
