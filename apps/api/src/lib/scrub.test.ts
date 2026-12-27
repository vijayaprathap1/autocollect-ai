import { describe, expect, it } from "vitest";
import { scrubText, scrubValue } from "./observability.js";
import { describeDevice } from "./security-audit.js";

describe("scrubText", () => {
  it("removes emails, phones, card-like numbers and secrets", () => {
    expect(scrubText('duplicate key value violates unique constraint "users_email_key": Key (email)=(Jane.Doe+x@Example.co.uk) already exists')).toBe(
      'duplicate key value violates unique constraint "users_email_key": Key (email)=([email]) already exists',
    );
    expect(scrubText("SMS to +44 20 7946 0958 failed")).toBe("SMS to [phone] failed");
    expect(scrubText("card 4242 4242 4242 4242 declined")).toBe("card [number] declined");
    expect(scrubText("connect postgres://app:hunter2@db.example.com:5432/x")).toBe("connect postgres://[credentials]@db.example.com:5432/x");
    expect(scrubText("Authorization: Bearer abcdef0123456789")).not.toContain("abcdef0123456789");
    expect(scrubText("key sk_live_51Habcdefghijkl leaked")).toBe("key [secret] leaked");
    expect(scrubText("openai sk-proj-abcdefghijklmnopqrstu")).toBe("openai [secret]");
    expect(scrubText('{"password":"p@ss w0rd"}')).not.toContain("p@ss");
    expect(scrubText("token=abc123&x=1")).toBe("token=[redacted]&x=1");
  });

  it("leaves ordinary diagnostics alone", () => {
    const msg = "invoice 3f2c8a1e-4b5d-4c6e-9f00-123456789abc failed at 2026-12-25 13:05:50 after 3 attempts (HTTP 429)";
    expect(scrubText(msg)).toBe(msg);
    expect(scrubText("at fn (file:///app/node_modules/@fastify/static/index.js:12:34)")).toContain("@fastify/static/index.js:12:34");
  });
});

describe("scrubValue", () => {
  it("redacts sensitive keys and scrubs nested strings", () => {
    expect(
      scrubValue({ tenantId: "t1", email: "a@b.co", nested: { note: "mail a@b.co", challengeToken: "x" }, list: ["call +12025550123"], ip: "1.2.3.4" }),
    ).toEqual({ tenantId: "t1", email: "[redacted]", nested: { note: "mail [email]", challengeToken: "[redacted]" }, list: ["call [phone]"], ip: "[redacted]" });
  });
});

describe("describeDevice", () => {
  it("summarises common user agents", () => {
    expect(describeDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36")).toBe("Chrome on Windows");
    expect(describeDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")).toBe("Safari on iOS");
    expect(describeDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0")).toBe("Edge on macOS");
    expect(describeDevice("curl/8.5.0")).toBe("Script");
    expect(describeDevice(undefined)).toBeNull();
  });
});
