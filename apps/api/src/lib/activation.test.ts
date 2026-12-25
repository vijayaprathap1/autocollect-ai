import { describe, expect, it } from "vitest";
import { dueNudge, nextSetupStep } from "./activation.js";

const now = new Date("2026-12-25T12:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000);
const base = { activatedAt: null, nudge1At: null, nudge2At: null };

describe("dueNudge", () => {
  it("waits 24 hours before the first nudge", () => {
    expect(dueNudge({ ...base, createdAt: hoursAgo(23) }, now)).toBeNull();
    expect(dueNudge({ ...base, createdAt: hoursAgo(25) }, now)).toBe(1);
  });
  it("sends the second nudge after 72 hours", () => {
    expect(
      dueNudge(
        { ...base, createdAt: hoursAgo(73), nudge1At: hoursAgo(48) },
        now,
      ),
    ).toBe(2);
  });
  it("never nudges an activated workspace", () => {
    expect(
      dueNudge(
        { ...base, createdAt: hoursAgo(30), activatedAt: hoursAgo(1) },
        now,
      ),
    ).toBeNull();
  });
  it("never repeats a nudge", () => {
    expect(
      dueNudge(
        { ...base, createdAt: hoursAgo(30), nudge1At: hoursAgo(5) },
        now,
      ),
    ).toBeNull();
    expect(
      dueNudge(
        {
          ...base,
          createdAt: hoursAgo(100),
          nudge1At: hoursAgo(70),
          nudge2At: hoursAgo(20),
        },
        now,
      ),
    ).toBeNull();
  });
  it("sends only the later nudge when the first was missed", () => {
    expect(dueNudge({ ...base, createdAt: hoursAgo(80) }, now)).toBe(2);
  });
  it("leaves old workspaces alone", () => {
    expect(dueNudge({ ...base, createdAt: hoursAgo(11 * 24) }, now)).toBeNull();
  });
});

describe("nextSetupStep", () => {
  it("points at the first unfinished step", () => {
    expect(
      nextSetupStep({
        invoiceCount: 0,
        unapprovedTemplates: 3,
        workflowEnabled: false,
      }),
    ).toBe("connect");
    expect(
      nextSetupStep({
        invoiceCount: 4,
        unapprovedTemplates: 3,
        workflowEnabled: false,
      }),
    ).toBe("approve");
    expect(
      nextSetupStep({
        invoiceCount: 4,
        unapprovedTemplates: 0,
        workflowEnabled: false,
      }),
    ).toBe("enable");
  });
});
