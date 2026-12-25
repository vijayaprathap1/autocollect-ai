import { describe, expect, it } from "vitest";
import { scrubUrl } from "./client-errors.controller.js";

describe("scrubUrl", () => {
  it("drops query strings and fragments that can carry tokens", () => {
    expect(
      scrubUrl("https://app.example.com/reset-password?token=secret#x"),
    ).toBe("/reset-password");
    expect(scrubUrl("/verify-email?token=abc")).toBe("/verify-email");
    expect(scrubUrl(undefined)).toBeUndefined();
  });
});
