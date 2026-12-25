import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  mapXeroStatus,
  toMinor,
  verifyXeroSignature,
  xeroDate,
  xeroErrorMessage,
} from "./xero.js";
import { xeroSyncDue } from "../modules/integrations/xero.sync.service.js";

describe("xeroDate", () => {
  it("reads both Xero date formats", () => {
    expect(xeroDate("2026-07-20T00:00:00")).toBe("2026-07-20");
    expect(xeroDate("/Date(1784505600000+0000)/")).toBe("2026-07-20");
    expect(xeroDate(undefined)).toBeNull();
    expect(xeroDate("nonsense")).toBeNull();
  });
});

describe("toMinor", () => {
  it("rounds decimals to minor units", () => {
    expect(toMinor(12.345)).toBe(1235);
    expect(toMinor("99.9")).toBe(9990);
    expect(toMinor(undefined)).toBe(0);
    expect(toMinor("abc")).toBe(0);
  });
});

describe("mapXeroStatus", () => {
  it("maps Xero invoice statuses", () => {
    expect(mapXeroStatus({ Status: "AUTHORISED", AmountDue: 10 })).toBe("open");
    expect(mapXeroStatus({ Status: "AUTHORISED", AmountDue: 0 })).toBe("paid");
    expect(mapXeroStatus({ Status: "PAID", AmountDue: 0 })).toBe("paid");
    expect(mapXeroStatus({ Status: "VOIDED" })).toBe("void");
    expect(mapXeroStatus({ Status: "DELETED" })).toBe("void");
    expect(mapXeroStatus({ Status: "DRAFT", AmountDue: 5 })).toBeNull();
    expect(mapXeroStatus({ Status: "SUBMITTED", AmountDue: 5 })).toBeNull();
  });
});

describe("verifyXeroSignature", () => {
  const key = "test-webhook-key";
  const body = JSON.stringify({
    events: [],
    firstEventSequence: 0,
    lastEventSequence: 0,
    entropy: "X",
  });
  const good = createHmac("sha256", key).update(body).digest("base64");
  it("accepts the right signature and rejects others", () => {
    expect(verifyXeroSignature(body, good, key)).toBe(true);
    expect(
      verifyXeroSignature(
        body,
        good.replace(/.$/, good.endsWith("A") ? "B" : "A"),
        key,
      ),
    ).toBe(false);
    expect(verifyXeroSignature(body + " ", good, key)).toBe(false);
    expect(verifyXeroSignature(body, undefined, key)).toBe(false);
    expect(verifyXeroSignature(body, good, "")).toBe(false);
  });
});

describe("xeroErrorMessage", () => {
  it("prefers the first validation error", () => {
    const body = JSON.stringify({
      Message: "A validation exception occurred",
      Elements: [
        {
          ValidationErrors: [
            {
              Message:
                "Payment amount exceeds the amount outstanding on this document",
            },
          ],
        },
      ],
    });
    expect(xeroErrorMessage(body)).toBe(
      "Payment amount exceeds the amount outstanding on this document",
    );
    expect(xeroErrorMessage("plain text")).toBe("plain text");
  });
});

describe("xeroSyncDue", () => {
  const now = Date.parse("2026-12-25T12:00:00Z");
  it("syncs after the interval or when a webhook asked", () => {
    expect(xeroSyncDue({}, now)).toBe(true);
    expect(xeroSyncDue({ last_sync_at: "2026-12-25T11:58:00Z" }, now)).toBe(
      false,
    );
    expect(xeroSyncDue({ last_sync_at: "2026-12-25T11:50:00Z" }, now)).toBe(
      true,
    );
    expect(
      xeroSyncDue(
        {
          last_sync_at: "2026-12-25T11:58:00Z",
          sync_requested_at: "2026-12-25T11:59:00Z",
        },
        now,
      ),
    ).toBe(true);
  });
});
