import { afterEach, describe, expect, it, vi } from "vitest";
import { config } from "../config.js";
import { openaiText } from "./ai.js";

describe("openaiText request/response shape", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Object.assign(config, { openaiApiKey: "", openaiModel: "" });
  });

  it("posts a chat completion with system + user messages and returns the text", async () => {
    Object.assign(config, { openaiApiKey: "sk-test", openaiModel: "test-small-model" });
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: '{"classification":"junk"}' } }] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const out = await openaiText({ max_tokens: 200, system: "SYS", messages: [{ role: "user", content: "USER" }] });

    expect(out).toBe('{"classification":"junk"}');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk-test");
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("test-small-model");
    expect(body.messages).toEqual([
      { role: "system", content: "SYS" },
      { role: "user", content: "USER" },
    ]);
    expect(body.max_completion_tokens).toBeGreaterThanOrEqual(200);
    expect(body.max_tokens).toBeUndefined();
  });

  it("throws on HTTP errors and refusals (so the reply goes to human review)", async () => {
    Object.assign(config, { openaiApiKey: "sk-test", openaiModel: "m" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("rate limited", { status: 429 })));
    await expect(openaiText({ max_tokens: 10, system: "s", messages: [{ role: "user", content: "u" }] })).rejects.toThrow(/OpenAI error 429/);

    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: null, refusal: "no" } }] }))));
    await expect(openaiText({ max_tokens: 10, system: "s", messages: [{ role: "user", content: "u" }] })).rejects.toThrow(/refused/);
  });

  it("refuses to call without OPENAI_MODEL", async () => {
    Object.assign(config, { openaiApiKey: "sk-test", openaiModel: "" });
    await expect(openaiText({ max_tokens: 10, system: "s", messages: [{ role: "user", content: "u" }] })).rejects.toThrow(/OPENAI_MODEL/);
  });
});
