import type { ReplyClassification } from "@autocollect/shared";

/** Below this confidence a reply never changes an invoice on its own. */
export const CONFIDENCE_THRESHOLD = 0.8;
/** Promises further out than this are flagged for a person instead of snoozing. */
export const MAX_PROMISE_DAYS = 30;

/** Where a classification came from. */
export type ClassificationSource =
  | "ai" // live model answer
  | "keyword" // deliberate keyword mode: no AI key configured
  | "auto_reply" // auto-reply headers or out-of-office text, decided before any model call
  | "fallback"; // the AI call failed; the label is only a keyword guess

export type ClassifiedReply = {
  classification: ReplyClassification;
  promiseDate: string | null;
  confidence: number;
  source: ClassificationSource;
};

/** What processing an inbound reply should do to its invoice. */
export type ReplyDecision = {
  /** Set the invoice to `paused` (reminders stop). */
  pause: boolean;
  /** Open a dispute record. */
  openDispute: boolean;
  /** Snooze reminders until the day after this date and record a promise. */
  snoozeUntilPromise: string | null;
  needsReview: boolean;
  reviewReason: string | null;
};

const NONE: ReplyDecision = { pause: false, openDispute: false, snoozeUntilPromise: null, needsReview: false, reviewReason: null };

function review(reason: string, extra: Partial<ReplyDecision> = {}): ReplyDecision {
  return { ...NONE, ...extra, needsReview: true, reviewReason: reason };
}

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Decide the automatic effect of a classified reply. Pure: `todayIso` is the
 * current UTC date (YYYY-MM-DD).
 *
 * Only confident, unambiguous labels act. Anything uncertain goes to a person
 * with reminders left as they were, except a claim of payment, which pauses so
 * we never chase a customer who says they have paid.
 */
export function decideReplyAction(reply: ClassifiedReply, todayIso: string): ReplyDecision {
  if (reply.source === "fallback") {
    return review(`AI classification failed; keyword guess "${reply.classification}" was not acted on`);
  }
  if (reply.classification === "junk") return NONE;

  if (reply.classification === "paid_claim") {
    // Pause even at low confidence: wrongly chasing a paying customer costs more
    // than a short pause a person will review.
    return review("Customer says the invoice is already paid: confirm the payment or ask for the remittance reference", {
      pause: true,
    });
  }

  if (reply.confidence < CONFIDENCE_THRESHOLD) {
    return review(`Low confidence (${reply.confidence.toFixed(2)}) for "${reply.classification}"; no automatic action taken`);
  }

  switch (reply.classification) {
    case "dispute":
      if (reply.promiseDate) {
        return review("Reply both raises a problem and promises payment; no automatic action taken");
      }
      return { ...NONE, pause: true, openDispute: true };
    case "promise": {
      const date = reply.promiseDate;
      if (!date) return review("Promise to pay without a date; reminders continue");
      if (date < todayIso) return review(`Promised date ${date} is in the past; reminders continue`);
      if (date > addDaysIso(todayIso, MAX_PROMISE_DAYS)) {
        return review(`Promised date ${date} is more than ${MAX_PROMISE_DAYS} days away; reminders continue`);
      }
      return { ...NONE, snoozeUntilPromise: date };
    }
    case "question":
      return NONE;
  }
}
