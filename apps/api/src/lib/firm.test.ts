import { describe, expect, it } from "vitest";
import {
  monthBounds,
  parseClientCsv,
  parseMonth,
  reportHasActivity,
} from "./firm.js";

describe("monthBounds", () => {
  it("returns the previous month with an exclusive end", () => {
    expect(monthBounds(new Date("2027-01-01T03:00:00Z"), -1)).toEqual({
      start: "2026-12-01",
      end: "2027-01-01",
      label: "December 2026",
    });
  });
  it("handles the current month", () => {
    expect(monthBounds(new Date("2026-02-15T12:00:00Z"))).toMatchObject({
      start: "2026-02-01",
      end: "2026-03-01",
    });
  });
});

describe("parseMonth", () => {
  const now = new Date("2026-12-25T00:00:00Z");
  it("accepts past and current months", () => {
    expect(parseMonth("2026-11", now)?.start).toBe("2026-11-01");
    expect(parseMonth("2026-12", now)?.start).toBe("2026-12-01");
  });
  it("rejects malformed and future months", () => {
    expect(parseMonth("2026-13", now)).toBeNull();
    expect(parseMonth("26-01", now)).toBeNull();
    expect(parseMonth("2027-01", now)).toBeNull();
  });
});

describe("parseClientCsv", () => {
  it("parses names, time zones and emails, skipping a header", () => {
    const r = parseClientCsv(
      'name,timezone,email\nAcme Ltd,Europe/London,AP@acme.test\n\n"Smith, Jones & Co",,\nBolt Inc',
      25,
    );
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      {
        name: "Acme Ltd",
        timezone: "Europe/London",
        reportEmail: "ap@acme.test",
      },
      { name: "Smith, Jones & Co" },
      { name: "Bolt Inc" },
    ]);
  });
  it("reports bad rows and duplicates by line", () => {
    const r = parseClientCsv(
      "Acme\nacme\nBolt,Mars/Base\nCo,,not-an-email",
      25,
    );
    expect(r.rows.map((x) => x.name)).toEqual(["Acme"]);
    expect(r.errors).toEqual([
      'Line 2: "acme" is listed twice',
      'Line 3: unknown time zone "Mars/Base"',
      'Line 4: invalid email "not-an-email"',
    ]);
  });
  it("enforces the remaining client allowance", () => {
    expect(parseClientCsv("A\nB\nC", 2).errors).toEqual([
      "At most 2 clients can be added (got 3)",
    ]);
  });
});

describe("reportHasActivity", () => {
  it("skips empty months", () => {
    expect(
      reportHasActivity({ collected: 0, remindersSent: 0, outstanding: 0 }),
    ).toBe(false);
    expect(
      reportHasActivity({ collected: 0, remindersSent: 0, outstanding: 100 }),
    ).toBe(true);
  });
});
