import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { zonedTimeToUtc } from "./schedule.js";

const vercel = JSON.parse(readFileSync(new URL("../../../../vercel.json", import.meta.url), "utf8")) as {
  crons: { path: string; schedule: string }[];
};

describe("daily Vercel cron", () => {
  const schedule = vercel.crons.find((c) => c.path === "/api/cron/dunning")!.schedule;
  const [minute, hour] = schedule.split(" ").map(Number);

  // The default send hour is 9. A once-a-day trigger must run at or after 9:00
  // and before 17:00 local time, or reminders wait and arrive out of hours.
  it.each(["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles"])("runs in working hours in %s", (tz) => {
    for (const day of ["2027-01-13", "2027-07-14"]) {
      const [y, m, d] = day.split("-").map(Number);
      const run = Date.UTC(y, m - 1, d, hour, minute);
      expect(run).toBeGreaterThanOrEqual(zonedTimeToUtc(day, 9, tz).getTime());
      expect(run).toBeLessThan(zonedTimeToUtc(day, 17, tz).getTime());
    }
  });
});
