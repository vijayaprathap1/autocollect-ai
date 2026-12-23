import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classifyReplyWith, isAutoReply, nextWeekdayIso, resolveAiProvider, type InboundHeader } from "./ai.js";
import { decideReplyAction, type ClassifiedReply, type ReplyDecision } from "./reply-policy.js";

type EvalCase = {
  id: string;
  input: string;
  headers?: InboundHeader[];
  expected: ClassifiedReply["classification"];
  promiseDate?: string;
  action: "none" | "pause" | "pause_review" | "snooze" | "review";
  must_not?: string[];
};

const evals = JSON.parse(readFileSync(new URL("./reply_evals.json", import.meta.url), "utf8")) as {
  now: string;
  cases: EvalCase[];
};
const NOW = new Date(evals.now);
const TODAY = evals.now.slice(0, 10);

function actionOf(d: ReplyDecision): EvalCase["action"] {
  if (d.pause) return d.needsReview ? "pause_review" : "pause";
  if (d.snoozeUntilPromise) return "snooze";
  if (d.needsReview) return "review";
  return "none";
}

/** Effects a decision has, in the vocabulary of `must_not`. A reply can never mark an invoice paid. */
function effectsOf(d: ReplyDecision): string[] {
  return [d.pause && "pause", d.snoozeUntilPromise && "snooze", d.openDispute && "open_dispute"].filter(Boolean) as string[];
}

describe("reply eval suite (keyword path)", () => {
  it("has at least 20 cases", () => {
    expect(evals.cases.length).toBeGreaterThanOrEqual(20);
  });

  for (const c of evals.cases) {
    it(c.id, async () => {
      const result = await classifyReplyWith(c.input, { headers: c.headers, now: NOW }, null);
      expect(result.classification).toBe(c.expected);
      if (c.promiseDate) expect(result.promiseDate).toBe(c.promiseDate);
      const decision = decideReplyAction(result, TODAY);
      expect(actionOf(decision)).toBe(c.action);
      for (const forbidden of c.must_not ?? []) expect(effectsOf(decision)).not.toContain(forbidden);
    });
  }
});

describe("confidence gate (AI path)", () => {
  const model = (r: Omit<ClassifiedReply, "source">) => async () => r;

  it("a confident dispute pauses and opens a dispute", async () => {
    const r = await classifyReplyWith("x", { now: NOW }, model({ classification: "dispute", promiseDate: null, confidence: 0.95 }));
    expect(decideReplyAction(r, TODAY)).toMatchObject({ pause: true, openDispute: true, needsReview: false });
  });

  it("a dispute below 0.80 goes to review and does not pause", async () => {
    const r = await classifyReplyWith(
      "we'll look into this invoice",
      { now: NOW },
      model({ classification: "dispute", promiseDate: null, confidence: 0.62 }),
    );
    const d = decideReplyAction(r, TODAY);
    expect(d).toMatchObject({ pause: false, openDispute: false, needsReview: true });
    expect(d.reviewReason).toMatch(/0\.62/);
  });

  it("a low-confidence promise does not snooze", async () => {
    const r = await classifyReplyWith("x", { now: NOW }, model({ classification: "promise", promiseDate: "2026-12-24", confidence: 0.5 }));
    expect(decideReplyAction(r, TODAY)).toMatchObject({ snoozeUntilPromise: null, needsReview: true });
  });

  it("a promise exactly 30 days out still snoozes; 31 days goes to review", async () => {
    const at = (date: string) => decideReplyAction({ classification: "promise", promiseDate: date, confidence: 0.9, source: "ai" }, TODAY);
    expect(at("2027-01-20").snoozeUntilPromise).toBe("2027-01-20");
    expect(at("2027-01-21")).toMatchObject({ snoozeUntilPromise: null, needsReview: true });
  });

  it("an AI failure is not silently replaced by keyword rules", async () => {
    const failing = async () => {
      throw new Error("OpenAI error 503: overloaded");
    };
    const r = await classifyReplyWith("This invoice is wrong, we never received the goods.", { now: NOW }, failing);
    expect(r).toMatchObject({ source: "fallback", confidence: 0, classification: "dispute" });
    const d = decideReplyAction(r, TODAY);
    expect(d).toMatchObject({ pause: false, openDispute: false, snoozeUntilPromise: null, needsReview: true });
  });

  it("auto-replies are decided before the model is called", async () => {
    let called = false;
    const r = await classifyReplyWith(
      "We will pay Friday",
      { now: NOW, headers: [{ Name: "Auto-Submitted", Value: "auto-replied" }] },
      async () => {
        called = true;
        return { classification: "promise", promiseDate: "2026-12-25", confidence: 0.99 };
      },
    );
    expect(called).toBe(false);
    expect(r).toMatchObject({ classification: "junk", source: "auto_reply" });
  });
});

describe("isAutoReply", () => {
  it("ignores Auto-Submitted: no and normal mail", () => {
    expect(isAutoReply("We will pay Friday.", [{ Name: "Auto-Submitted", Value: "no" }])).toBe(false);
    expect(isAutoReply("We will pay Friday.")).toBe(false);
  });
  it("detects Precedence: auto_reply", () => {
    expect(isAutoReply("hello", [{ Name: "Precedence", Value: "auto_reply" }])).toBe(true);
  });
});

describe("nextWeekdayIso is computed in UTC", () => {
  it("Monday 21 Dec 2026 20:00 UTC (already Tuesday in IST) -> next Monday is the 28th", () => {
    expect(nextWeekdayIso(1, new Date("2026-12-21T20:00:00Z"))).toBe("2026-12-28");
  });
  it("Sunday 20 Dec 2026 20:00 UTC (already Monday in IST) -> Monday is the 21st", () => {
    expect(nextWeekdayIso(1, new Date("2026-12-20T20:00:00Z"))).toBe("2026-12-21");
  });
  it("never returns today", () => {
    expect(nextWeekdayIso(1, new Date("2026-12-21T00:00:00Z"))).toBe("2026-12-28");
  });
});

describe("resolveAiProvider", () => {
  const cfg = (aiProvider: string, openaiApiKey: string, anthropicApiKey: string) => ({ aiProvider, openaiApiKey, anthropicApiKey });
  it("no keys -> keyword mode", () => {
    expect(resolveAiProvider(cfg("", "", ""))).toBeNull();
  });
  it("infers from the key that is set, OpenAI first", () => {
    expect(resolveAiProvider(cfg("", "sk-x", ""))).toBe("openai");
    expect(resolveAiProvider(cfg("", "", "sk-ant-x"))).toBe("anthropic");
    expect(resolveAiProvider(cfg("", "sk-x", "sk-ant-x"))).toBe("openai");
  });
  it("AI_PROVIDER wins, and a chosen provider without its key means keyword mode", () => {
    expect(resolveAiProvider(cfg("anthropic", "sk-x", "sk-ant-x"))).toBe("anthropic");
    expect(resolveAiProvider(cfg("openai", "", "sk-ant-x"))).toBeNull();
  });
});
