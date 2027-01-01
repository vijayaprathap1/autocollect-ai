import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type RefObject } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import "@fontsource-variable/inter";
import { fetchMe } from "@/lib/api";
import { cn } from "@/components/ui";
import { CONTACT_EMAIL, Logo, SiteFooter, btnGhost, btnInverse, btnOnDark, btnPrimary } from "@/components/marketing";

/**
 * Software marketing page at "/software" (the homepage is Service.tsx). Everything it claims mirrors real behaviour:
 * the reminder sequence is the default workflow, the reply outcomes and the
 * 80% review bar are the inbound service's reply-safety gate, the platform
 * cards are shipped modules, and the self-serve PLANS match apps/api/src/lib/billing.ts.
 * Figures in product illustrations are sample data and are labelled as such;
 * the time calculator only multiplies the visitor's own numbers.
 */

type Plan = {
  name: string;
  price: number;
  unit?: string;
  blurb: string;
  features: string[];
  cta: string;
  featured?: boolean;
  /** Sold by conversation, not self-serve checkout: the button emails us. */
  contact?: boolean;
};

// Starter, Growth and Pro: keep in sync with PLANS in apps/api/src/lib/billing.ts.
// "Done for you" is a service we run for bookkeeping firms, invoiced by hand.
const PLANS: Plan[] = [
  { name: "Starter", price: 0, blurb: "Try it on real invoices.", features: ["25 open invoices", "50 reminders a month", "1 seat"], cta: "Start free" },
  {
    name: "Growth",
    price: 49,
    blurb: "For a growing client list.",
    features: ["Unlimited invoices", "1,000 reminders a month", "3 seats"],
    cta: "Start with Growth",
    featured: true,
  },
  {
    name: "Pro",
    price: 149,
    blurb: "For a finance team that invoices daily.",
    features: ["Unlimited invoices", "5,000 reminders a month", "Unlimited seats"],
    cta: "Start with Pro",
  },
  {
    name: "Done for you",
    price: 149,
    unit: "/ client / mo",
    blurb: "For bookkeeping firms. We do the follow-up under your firm’s name.",
    features: [
      "Up to 30 overdue invoices per client",
      "You approve every message template",
      "We read and sort every reply",
      "Disputes paused and sent to you",
      "A report every Friday",
      "No software for your team to learn",
    ],
    cta: "Contact us",
    contact: true,
  },
];

// The default sequence every workspace starts with (days relative to the due date).
const SEQUENCE = [
  { day: "2 days before", tone: "Heads-up", subject: "Quick heads-up: invoice $4,800.00 coming due", color: "bg-sky-500", ring: "ring-sky-500/20" },
  { day: "1 day after", tone: "Now due", subject: "Invoice $4,800.00 is now due", color: "bg-amber-400", ring: "ring-amber-400/20" },
  { day: "7 days after", tone: "Past due", subject: "Reminder: invoice $4,800.00 from Harbor & Pine", color: "bg-orange-500", ring: "ring-orange-500/20" },
  { day: "14 days after", tone: "Overdue", subject: "Overdue: invoice $4,800.00 (Harbor & Pine)", color: "bg-rose-500", ring: "ring-rose-500/20" },
];

// Before → after. Each "after" is shipped behaviour.
const PAINS = [
  { before: "Updating a spreadsheet of who owes what", after: "A live aging view and a worklist ranked by risk" },
  { before: "Writing awkward follow-ups late at night", after: "Approved reminders sent in your customer’s working hours" },
  { before: "Nudging someone who already promised Friday", after: "Promises snooze reminders until the day after" },
  { before: "Missing that a customer disputed the amount", after: "Disputes pause reminders and open a case" },
];

// Sample replies for the interactive demo. Outcomes are the real reply-safety rules.
const REPLIES = [
  {
    from: "Dana · Harbor & Pine",
    quote: "The total doesn’t match our PO 4471. Can you check before we pay?",
    label: "Dispute",
    chip: "bg-rose-500/15 text-rose-300 ring-rose-400/30",
    confidence: 96,
    action: "Reminders paused",
    safe: true,
    detail: "Your team is notified and a dispute case opens, so nobody chases an amount that is being questioned.",
  },
  {
    from: "Marco · Northwind Studio",
    quote: "Approved on our side. Payment goes out on the 14th.",
    label: "Promise to pay",
    chip: "bg-violet-500/15 text-violet-300 ring-violet-400/30",
    confidence: 93,
    action: "Snoozed until the 15th",
    safe: true,
    detail: "Reminders wait until the day after the promised date, then resume only if the invoice is still unpaid.",
  },
  {
    from: "Priya · Lumen Labs",
    quote: "Could you resend the invoice as a PDF?",
    label: "Question",
    chip: "bg-sky-500/15 text-sky-300 ring-sky-400/30",
    confidence: 91,
    action: "Reply drafted",
    safe: true,
    detail: "A suggested answer waits in your reply inbox. You edit it, then decide whether it is sent.",
  },
  {
    from: "Sam · Fieldhouse Co.",
    quote: "We already paid this last week, please check your account.",
    label: "Says it’s paid",
    chip: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30",
    confidence: 89,
    action: "Paused for review",
    safe: false,
    detail: "Reminders stop while a person checks the payment, instead of the system taking the customer’s word or ignoring it.",
  },
  {
    from: "Alex · Brightline",
    quote: "Sorry for the delay, we’ll sort it soon. Also, is the amount right?",
    label: "Needs a person",
    chip: "bg-amber-500/15 text-amber-300 ring-amber-400/30",
    confidence: 62,
    action: "Sent to review",
    safe: false,
    detail: "Mixed signals and a confidence below 80% mean the AI does nothing on its own. A person makes the call.",
  },
];

const COMPARISON: [string, string, string, string][] = [
  ["Follows up on schedule", "When you remember", "Yes", "Yes"],
  ["Stops when the invoice is paid", "You have to check", "Usually", "Yes"],
  ["Reads the customer’s reply", "You do", "Rarely", "Yes"],
  ["Pauses when an invoice is disputed", "If you see it in time", "Rarely", "Yes"],
  ["Waits for a promised payment date", "If you remember", "Rarely", "Yes"],
  ["Matches bank receipts to invoices", "In a spreadsheet", "No", "Yes"],
  ["Getting started", "Nothing to set up", "A setting to switch on", "Self-serve, free plan"],
];

const FAQS = [
  {
    q: "How does the paid-faster guarantee work?",
    a: "On Growth or Pro, enter your usual days-to-pay (invoice date to payment) in the dashboard within 14 days of starting; it then locks. We compare it with invoices AutoCollect chased that were paid in the following 60 days, once at least 5 have been paid. If they weren’t paid at least 14 days faster, email us and your next 3 months on your plan are free.",
  },
  {
    q: "Will this annoy my customers?",
    a: "It is built not to. Reminders go out at the hour you choose, in your timezone, and can skip weekends. Two reminders are never sent less than about a day apart, and an invoice that arrives already long overdue gets one relevant reminder instead of the whole backlog.",
  },
  {
    q: "What happens when a customer pays?",
    a: "Reminders stop. A paid invoice in Stripe, a completed payment link, a zero balance in QuickBooks, a matched bank receipt or you marking it paid all end the sequence for that invoice.",
  },
  {
    q: "Can I change what the emails say?",
    a: "Yes. Every workspace starts with four editable templates, and nothing is sent until you have approved them. You can change the wording, the timing and the number of steps.",
  },
  {
    q: "What does the AI actually do?",
    a: "It reads replies to your reminders and sorts them into a dispute, a promise to pay or a question, then drafts a suggested response. A dispute pauses reminders and a promise snoozes them until the day after the promised date. When it is unsure, or the reply says the invoice is already paid, it hands the decision to a person. The draft is only ever a suggestion: you decide what gets sent.",
  },
  {
    q: "My clients pay in different currencies. Does that work?",
    a: "Yes. Every invoice keeps its own currency, whether it comes from Stripe, QuickBooks or a currency column in your CSV, and reminders show the amount in that currency. Plans themselves are billed in US dollars.",
  },
  {
    q: "Do I need to talk to sales or book a demo?",
    a: "Not for the software. You can sign up, import invoices and send your first reminder on the free plan without speaking to anyone. Done for you is a service for bookkeeping firms, so email us and we will talk through your first client.",
  },
  {
    q: "What is a reminder credit?",
    a: "One credit is one reminder sent. Each plan includes a monthly allowance, and a reminder that fails to send is retried rather than charged twice.",
  },
  {
    q: "How is my data protected?",
    a: "Each workspace is isolated at the database level with Postgres row-level security, passwords are hashed with argon2id, and integration tokens are encrypted at rest. Sessions are server-side, so you can see and revoke them per device. Data is stored in Seoul, South Korea; the Security page and Privacy Policy list every provider involved.",
  },
];

const NAV_LINKS = [
  { href: "#platform", label: "Platform" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#replies", label: "AI replies" },
  { href: "#security", label: "Security" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
];
const SECTION_IDS = NAV_LINKS.map((l) => l.href.slice(1));

// ─── Hooks ───────────────────────────────────────────────────────────────────

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches));
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** True once the element has scrolled into view (or always, without IntersectionObserver). */
function useInView<T extends Element>(ref: RefObject<T | null>, { once = true, margin = "0px 0px -12% 0px" } = {}) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          if (once) io.disconnect();
        } else if (!once) setInView(false);
      },
      { rootMargin: margin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, once, margin]);
  return inView;
}

/** Which in-page section is on screen, for the nav highlight. */
function useActiveSection(ids: string[]) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [ids]);
  return active;
}

// ─── Small building blocks ───────────────────────────────────────────────────

function Icon({ d, className }: { d: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("h-5 w-5", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  check: "M5 12.5l4.5 4.5L19 7.5",
  x: "M6 6l12 12M18 6L6 18",
  clock: "M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  link: "M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1",
  stop: "M9 9h6v6H9zM21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  layers: "M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  team: "M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 10a3 3 0 100-6 3 3 0 000 6zM21 19v-1a4 4 0 00-3-3.9M15.5 4.1a3 3 0 010 5.8",
  arrow: "M5 12h14M13 6l6 6-6 6",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  cash: "M3 7h18v10H3zM12 15a3 3 0 100-6 3 3 0 000 6zM6 10v.01M18 14v.01",
  gauge: "M12 14l4-4M3.5 17a9 9 0 1117 0",
  chart: "M4 19h16M7 15l3-4 3 2 4-6",
  shield: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3zM9 12l2 2 4-4",
  key: "M15 7a4 4 0 11-3.9 4.9L4 19v2h3v-2h2v-2h2l1.1-1.1A4 4 0 0115 7z",
  globe: "M21 12a9 9 0 11-18 0 9 9 0 0118 0zM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z",
  home: "M4 11l8-7 8 7v8a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1v-8z",
  invoice: "M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6",
  inbox: "M4 13l2-8h12l2 8M4 13v6h16v-6M4 13h5l1 2h4l1-2h5",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM5 20a7 7 0 0114 0",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z",
  play: "M8 5v14l11-7z",
  pause: "M8 5h3v14H8zM13 5h3v14h-3z",
};

/** Fades content up as it scrolls into view; fully visible without JS motion support. */
function Reveal({ children, className, delay = 0, as: Tag = "div" }: { children: ReactNode; className?: string; delay?: number; as?: "div" | "li" }) {
  const ref = useRef<HTMLDivElement & HTMLLIElement>(null);
  const shown = useInView(ref);
  return (
    <Tag
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={cn(
        "transition-[opacity,transform] duration-700 ease-out motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none",
        shown ? "translate-y-0 opacity-100" : "translate-y-5 opacity-0",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

/** A card with a soft light that follows the pointer (mouse and pen only). */
function Spotlight({ children, className, dark = false }: { children: ReactNode; className?: string; dark?: boolean }) {
  const onMove = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  }, []);
  return (
    <div onPointerMove={onMove} className={cn("group/spot relative isolate overflow-hidden", className)}>
      <div
        className="pointer-events-none absolute inset-0 -z-10 opacity-0 transition-opacity duration-300 group-hover/spot:opacity-100"
        style={{ background: `radial-gradient(420px circle at var(--mx, 50%) var(--my, 0%), ${dark ? "rgba(129,140,248,0.18)" : "rgba(99,102,241,0.09)"}, transparent 60%)` }}
        aria-hidden="true"
      />
      {children}
    </div>
  );
}

/** Counts up to a number once visible. */
function CountUp({ to, prefix = "", suffix = "", duration = 1200 }: { to: number; prefix?: string; suffix?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref);
  const reduced = usePrefersReducedMotion();
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!inView) return;
    if (reduced || to === 0) {
      setValue(to);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setValue(Math.round(to * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, reduced, to, duration]);
  return (
    <span ref={ref} className="tabular-nums">
      {prefix}
      {value.toLocaleString("en-US")}
      {suffix}
    </span>
  );
}

function Eyebrow({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return (
    <p
      className={cn(
        "inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] ring-1",
        light ? "bg-white/5 text-indigo-200 ring-white/10" : "bg-primary/[0.06] text-primary ring-primary/15",
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", light ? "bg-indigo-300" : "bg-primary")} />
      {children}
    </p>
  );
}

function SectionHeading({
  eyebrow,
  title,
  lead,
  light = false,
  align = "center",
}: {
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  light?: boolean;
  align?: "center" | "left";
}) {
  return (
    <Reveal className={cn("max-w-2xl", align === "center" && "mx-auto text-center")}>
      <Eyebrow light={light}>{eyebrow}</Eyebrow>
      <h2 className={cn("mt-5 text-balance text-[clamp(1.75rem,4.6vw,2.6rem)] font-semibold leading-[1.1] tracking-[-0.025em]", light ? "text-white" : "text-navy")}>{title}</h2>
      {lead && <p className={cn("mt-5 text-pretty text-base leading-relaxed sm:text-lg", light ? "text-slate-400" : "text-slate-600")}>{lead}</p>}
    </Reveal>
  );
}

/** Highlighter-pen sweep behind a key phrase. */
function Marker({ children }: { children: ReactNode }) {
  return (
    <span className="animate-marker rounded-[3px] bg-no-repeat px-0.5 text-white [background-image:linear-gradient(transparent_55%,rgba(129,140,248,0.45)_55%)] [background-position:0_85%] [box-decoration-break:clone] motion-reduce:animate-none motion-reduce:[background-size:100%_100%]">
      {children}
    </span>
  );
}

/** Soft blurred colour fields behind dark sections. */
function Aurora({ className }: { className?: string }) {
  return (
    <div className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)} aria-hidden="true">
      <div className="absolute -top-48 left-1/2 h-[620px] w-[min(1100px,180vw)] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(99,102,241,0.38),transparent)]" />
      <div className="absolute -left-40 top-40 h-[420px] w-[520px] rounded-full bg-[radial-gradient(closest-side,rgba(139,92,246,0.22),transparent)]" />
      <div className="absolute -right-32 top-24 h-[460px] w-[560px] rounded-full bg-[radial-gradient(closest-side,rgba(16,185,129,0.16),transparent)]" />
      <div className="absolute inset-0 [background-image:linear-gradient(rgba(148,163,184,0.07)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.07)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]" />
    </div>
  );
}

/** Primary call to action with a periodic light sweep to draw the eye. */
function ShineLink({ to, children, className }: { to: string; children: ReactNode; className: string }) {
  return (
    <Link to={to} className={cn("group relative overflow-hidden", className)}>
      <span
        className="pointer-events-none absolute inset-y-0 left-0 w-1/3 animate-shine bg-gradient-to-r from-transparent via-white/60 to-transparent motion-reduce:hidden"
        aria-hidden="true"
      />
      <span className="relative inline-flex items-center gap-2">{children}</span>
    </Link>
  );
}

// ─── Hero visual: the actual app, in miniature ───────────────────────────────

function MiniStat({ label, value, tone, delta, className }: { label: string; value: string; tone?: string; delta?: string; className?: string }) {
  return (
    <div className={cn("min-w-0 rounded-xl border border-slate-200/80 bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-3", className)}>
      <p className="truncate text-[9px] font-medium uppercase tracking-wide text-slate-500 sm:text-[10px]">{label}</p>
      <p className={cn("mt-1 truncate text-[13px] font-semibold tabular-nums tracking-tight sm:text-[15px]", tone ?? "text-navy")}>{value}</p>
      {delta && <p className="mt-0.5 hidden truncate text-[10px] font-medium text-emerald-600 sm:block">{delta}</p>}
    </div>
  );
}

const LIVE_EVENTS = [
  { icon: ICONS.mail, text: "Reminder sent to Harbor & Pine", tone: "text-sky-300" },
  { icon: ICONS.spark, text: "Reply read as a promise to pay", tone: "text-violet-300" },
  { icon: ICONS.clock, text: "Reminders snoozed until Saturday", tone: "text-amber-300" },
  { icon: ICONS.check, text: "INV-1042 paid · sequence stopped", tone: "text-emerald-300" },
];

/** Cycling "what just happened" line under the hero (illustrative events). */
function LiveTicker() {
  const reduced = usePrefersReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const t = window.setInterval(() => setI((n) => (n + 1) % LIVE_EVENTS.length), 2600);
    return () => window.clearInterval(t);
  }, [reduced]);
  const e = LIVE_EVENTS[i];
  return (
    <div
      className="mx-auto mt-8 flex w-fit max-w-full items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pl-2.5 pr-4 text-xs text-slate-300 backdrop-blur"
      aria-hidden="true"
    >
      <span className="relative flex h-2 w-2 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
      </span>
      <span key={i} className="flex min-w-0 animate-rise items-center gap-1.5 motion-reduce:animate-none">
        <Icon d={e.icon} className={cn("h-3.5 w-3.5 shrink-0", e.tone)} />
        <span className="truncate">{e.text}</span>
      </span>
    </div>
  );
}

function AppPreview() {
  const nav = [
    { icon: ICONS.home, label: "Dashboard", active: true },
    { icon: ICONS.list, label: "Worklist" },
    { icon: ICONS.invoice, label: "Invoices" },
    { icon: ICONS.user, label: "Customers" },
    { icon: ICONS.inbox, label: "Replies", badge: "3" },
    { icon: ICONS.cash, label: "Cash" },
    { icon: ICONS.chart, label: "Analytics" },
  ];
  const inbox = [
    { who: "Harbor & Pine", text: "We’ll pay this on Friday.", tag: "Promise", cls: "bg-violet-50 text-violet-700" },
    { who: "Lumen Labs", text: "Can you resend as a PDF?", tag: "Question", cls: "bg-sky-50 text-sky-700" },
    { who: "Northwind", text: "Amount doesn’t match the PO.", tag: "Dispute", cls: "bg-rose-50 text-rose-700" },
  ];

  // Tilt the frame back on large screens and flatten it as the visitor scrolls.
  const frameRef = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    const el = frameRef.current;
    if (!el || reduced) return;
    const mq = window.matchMedia("(min-width: 1024px)");
    let raf = 0;
    const apply = () => {
      raf = 0;
      if (!mq.matches) {
        el.style.transform = "";
        return;
      }
      const tilt = Math.max(0, 12 - window.scrollY / 30);
      el.style.transform = `perspective(1800px) rotateX(${tilt.toFixed(2)}deg)`;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };
    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    mq.addEventListener("change", apply);
    return () => {
      window.removeEventListener("scroll", onScroll);
      mq.removeEventListener("change", apply);
      cancelAnimationFrame(raf);
    };
  }, [reduced]);

  return (
    <figure className="relative mx-auto w-full max-w-5xl">
      <div
        className="absolute inset-x-4 -bottom-10 top-10 -z-10 rounded-[3rem] bg-gradient-to-r from-indigo-500/40 via-violet-500/30 to-emerald-400/30 blur-3xl sm:inset-x-10"
        aria-hidden="true"
      />

      <div ref={frameRef} className="origin-top will-change-transform">
        <div className="rounded-[18px] border border-white/10 bg-white/[0.06] p-1.5 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)] backdrop-blur sm:rounded-[22px] sm:p-2">
          <div className="overflow-hidden rounded-xl bg-[#F6F7FB] ring-1 ring-black/5 sm:rounded-2xl">
            {/* Window chrome */}
            <div className="flex items-center gap-1.5 border-b border-slate-200 bg-white px-3 py-2 sm:gap-2 sm:px-4 sm:py-2.5">
              <span className="h-2 w-2 rounded-full bg-rose-300 sm:h-2.5 sm:w-2.5" />
              <span className="h-2 w-2 rounded-full bg-amber-300 sm:h-2.5 sm:w-2.5" />
              <span className="h-2 w-2 rounded-full bg-emerald-300 sm:h-2.5 sm:w-2.5" />
              <span className="mx-auto hidden rounded-md bg-slate-100 px-16 py-1 text-[10px] text-slate-500 sm:block">AutoCollect AI · Dashboard</span>
            </div>

            <div className="flex">
              {/* Sidebar */}
              <aside className="hidden w-44 shrink-0 flex-col bg-[#0B1020] p-3 md:flex">
                <div className="flex items-center gap-2 px-1.5 pb-4 pt-1">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-indigo-500 to-violet-600">
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 17l5-5 3.5 3.5L20 8" />
                      <path d="M15 8h5v5" />
                    </svg>
                  </span>
                  <span className="text-[11px] font-semibold text-white">AutoCollect AI</span>
                </div>
                <ul className="space-y-0.5">
                  {nav.map((n) => (
                    <li
                      key={n.label}
                      className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px]", n.active ? "bg-white/10 font-medium text-white" : "text-slate-400")}
                    >
                      <Icon d={n.icon} className="h-3.5 w-3.5" />
                      {n.label}
                      {n.badge && <span className="ml-auto rounded-full bg-primary px-1.5 text-[9px] font-semibold text-white">{n.badge}</span>}
                    </li>
                  ))}
                </ul>
              </aside>

              {/* Main */}
              <div className="min-w-0 flex-1 p-3 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] text-slate-500">Tuesday, 14 April</p>
                    <p className="truncate text-sm font-semibold tracking-tight text-navy">Good morning, Jordan</p>
                  </div>
                  <span className="hidden shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[10px] text-slate-500 sm:inline-block">Search… Ctrl K</span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-4 sm:grid-cols-3 sm:gap-3 lg:grid-cols-[1.25fr_1fr_1fr_1fr]">
                  <div className="relative col-span-2 overflow-hidden rounded-xl bg-[#0B1020] p-3 text-white sm:col-span-3 sm:p-3.5 lg:col-span-1">
                    <div className="absolute -right-10 -top-10 h-28 w-28 rounded-full bg-indigo-500/40 blur-2xl" aria-hidden="true" />
                    <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Outstanding</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums tracking-tight sm:text-xl">$482,900</p>
                    <div className="mt-2.5 flex h-1.5 overflow-hidden rounded-full bg-white/10 sm:mt-3">
                      <span className="w-[80%] bg-gradient-to-r from-indigo-400 to-sky-400" />
                      <span className="w-[20%] bg-rose-400" />
                    </div>
                    <p className="mt-1.5 text-[10px] text-slate-400">80% current · 20% overdue</p>
                  </div>
                  <MiniStat label="Overdue" value="$96,400" tone="text-rose-600" />
                  <MiniStat label="Recovered (30d)" value="$138,250" tone="text-emerald-600" delta="▲ 12% vs last 30d" />
                  <MiniStat label="Avg DSO" value="31 days" className="hidden sm:block" />
                </div>

                <div className="mt-2 grid gap-2 sm:mt-3 sm:gap-3 lg:grid-cols-[1.6fr_1fr]">
                  <div className="rounded-xl border border-slate-200/80 bg-white p-3 sm:p-3.5">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold text-navy">Cash collected</p>
                      <span className="flex gap-0.5 rounded-md bg-slate-100 p-0.5 text-[9px] font-medium text-slate-500">
                        <span className="rounded px-1.5 py-0.5">7D</span>
                        <span className="rounded bg-white px-1.5 py-0.5 text-navy shadow-sm">30D</span>
                        <span className="rounded px-1.5 py-0.5">90D</span>
                      </span>
                    </div>
                    <svg viewBox="0 0 400 130" className="mt-2 h-24 w-full sm:h-32" preserveAspectRatio="none" aria-hidden="true">
                      <defs>
                        <linearGradient id="lp-area" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="rgb(99 102 241)" stopOpacity="0.32" />
                          <stop offset="100%" stopColor="rgb(99 102 241)" stopOpacity="0" />
                        </linearGradient>
                        <linearGradient id="lp-line" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#818cf8" />
                          <stop offset="100%" stopColor="#4f46e5" />
                        </linearGradient>
                      </defs>
                      {[30, 65, 100].map((y) => (
                        <line key={y} x1="0" x2="400" y1={y} y2={y} stroke="#e2e8f0" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
                      ))}
                      <path d="M0,108 C30,104 50,92 80,94 S130,70 160,74 S210,58 240,52 S300,40 330,30 S380,16 400,14 L400,130 L0,130 Z" fill="url(#lp-area)" />
                      <path
                        d="M0,108 C30,104 50,92 80,94 S130,70 160,74 S210,58 240,52 S300,40 330,30 S380,16 400,14"
                        fill="none"
                        stroke="url(#lp-line)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        pathLength={1}
                        strokeDasharray="1"
                        className="animate-draw [animation-delay:900ms] [animation-duration:1.8s] motion-reduce:animate-none"
                      />
                    </svg>
                  </div>

                  <div className="hidden rounded-xl border border-slate-200/80 bg-white p-3.5 min-[480px]:block">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold text-navy">AI inbox</p>
                      <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-semibold text-amber-700">1 needs review</span>
                    </div>
                    <ul className="mt-2.5 space-y-2">
                      {inbox.map((m, i) => (
                        <li key={m.who} style={{ animationDelay: `${1200 + i * 250}ms` }} className="flex animate-rise items-center gap-2 motion-reduce:animate-none">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[9px] font-semibold text-slate-600">
                            {m.who.slice(0, 2).toUpperCase()}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[10px] font-semibold text-navy">{m.who}</p>
                            <p className="truncate text-[10px] text-slate-500">{m.text}</p>
                          </div>
                          <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold", m.cls)}>{m.tag}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating annotations (wide screens only, where there is room beside the frame) */}
      <div className="absolute -left-6 top-1/3 hidden w-60 animate-float rounded-2xl border border-white/10 bg-[#0E1322]/90 p-3.5 text-white shadow-2xl backdrop-blur-xl motion-reduce:animate-none xl:block">
        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
          <Icon d={ICONS.spark} className="h-3 w-3" /> Reply classified
        </p>
        <p className="mt-2 text-xs text-slate-300">&ldquo;We&rsquo;ll pay this on Friday.&rdquo;</p>
        <div className="mt-2.5 flex items-center justify-between">
          <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-200 ring-1 ring-violet-400/30">Promise to pay</span>
          <span className="text-[10px] tabular-nums text-slate-400">94% sure</span>
        </div>
        <div className="mt-2 h-1 rounded-full bg-white/10">
          <div className="h-full w-[94%] rounded-full bg-gradient-to-r from-violet-400 to-indigo-400" />
        </div>
      </div>
      <div
        style={{ animationDelay: "1.5s" }}
        className="absolute -right-6 bottom-16 hidden w-56 animate-float rounded-2xl border border-emerald-500/20 bg-white p-3.5 shadow-2xl motion-reduce:animate-none xl:block"
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <Icon d={ICONS.check} className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-navy">INV-1042 paid</p>
            <p className="text-[10px] text-slate-500">$4,800 via payment link</p>
          </div>
        </div>
        <p className="mt-2.5 rounded-lg bg-slate-50 px-2 py-1.5 text-[10px] text-slate-600">Sequence stopped automatically</p>
      </div>

      <figcaption className="mt-6 text-center text-xs text-slate-500">Product illustration with sample figures</figcaption>
    </figure>
  );
}

// ─── Pain → fix, with the visitor's own time calculator ──────────────────────

function PainList() {
  const ref = useRef<HTMLUListElement>(null);
  const inView = useInView(ref);
  return (
    <ul ref={ref} className="space-y-3">
      {PAINS.map((p, i) => (
        <li key={p.before} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="flex items-start gap-3 text-sm text-slate-500 sm:text-[15px]">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-500">
              <Icon d={ICONS.x} className="h-3 w-3" />
            </span>
            <span className="min-w-0">
              <span
                style={{ transitionDelay: `${300 + i * 350}ms` }}
                className={cn(
                  "bg-no-repeat [background-image:linear-gradient(#fb7185,#fb7185)] [background-position:0_60%] transition-[background-size] duration-700 ease-out motion-reduce:transition-none",
                  inView ? "[background-size:100%_1.5px]" : "[background-size:0%_1.5px]",
                )}
              >
                {p.before}
              </span>
            </span>
          </p>
          <p
            style={{ transitionDelay: `${550 + i * 350}ms` }}
            className={cn(
              "mt-2.5 flex items-start gap-3 text-sm font-semibold text-navy transition-all duration-500 ease-out motion-reduce:translate-x-0 motion-reduce:opacity-100 motion-reduce:transition-none sm:text-[15px]",
              inView ? "translate-x-0 opacity-100" : "-translate-x-2 opacity-0",
            )}
          >
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
              <Icon d={ICONS.check} className="h-3 w-3" />
            </span>
            {p.after}
          </p>
        </li>
      ))}
    </ul>
  );
}

const RANGE_CLASS = [
  "mt-3 h-6 w-full cursor-pointer appearance-none bg-transparent focus-visible:outline-none",
  "[&::-webkit-slider-runnable-track]:h-1.5 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-[linear-gradient(90deg,#818cf8_var(--pct),rgba(255,255,255,0.12)_var(--pct))]",
  "[&::-webkit-slider-thumb]:-mt-[7px] [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_0_0_4px_rgba(129,140,248,0.35)]",
  "focus-visible:[&::-webkit-slider-thumb]:shadow-[0_0_0_6px_rgba(129,140,248,0.6)]",
  "[&::-moz-range-track]:h-1.5 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-[linear-gradient(90deg,#818cf8_var(--pct),rgba(255,255,255,0.12)_var(--pct))]",
  "[&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:shadow-[0_0_0_4px_rgba(129,140,248,0.35)]",
].join(" ");

function RangeField({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm text-slate-300">
          {label}
        </label>
        <output htmlFor={id} className="shrink-0 text-sm font-semibold tabular-nums text-white">
          {value} <span className="font-normal text-slate-400">{unit}</span>
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ "--pct": `${pct}%` } as CSSProperties}
        className={RANGE_CLASS}
      />
    </div>
  );
}

function fmt(n: number) {
  return n < 10 ? n.toFixed(1) : Math.round(n).toLocaleString("en-US");
}

function ChaseCalculator({ ctaTo, ctaLabel }: { ctaTo: string; ctaLabel: string }) {
  const [invoices, setInvoices] = useState(40);
  const [followUps, setFollowUps] = useState(3);
  const [minutes, setMinutes] = useState(8);
  const hours = (invoices * followUps * minutes) / 60;
  const days = (hours * 12) / 8;
  return (
    <div className="relative overflow-hidden rounded-3xl bg-[#0B1020] p-5 text-white shadow-[0_40px_80px_-40px_rgba(15,23,42,0.8)] min-[400px]:p-6 sm:p-8">
      <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-indigo-500/30 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-emerald-500/15 blur-3xl" aria-hidden="true" />
      <p className="relative text-xs font-semibold uppercase tracking-[0.16em] text-indigo-300">Your numbers</p>
      <h3 className="relative mt-2 text-xl font-semibold tracking-tight sm:text-2xl">How much time does chasing take?</h3>

      <div className="relative mt-7 space-y-6">
        <RangeField id="calc-invoices" label="Overdue invoices a month" value={invoices} min={5} max={300} step={5} unit="invoices" onChange={setInvoices} />
        <RangeField id="calc-followups" label="Follow-ups per invoice" value={followUps} min={1} max={8} unit="each" onChange={setFollowUps} />
        <RangeField id="calc-minutes" label="Minutes per follow-up" value={minutes} min={2} max={30} unit="min" onChange={setMinutes} />
      </div>

      <div className="relative mt-8 grid grid-cols-2 gap-3" aria-live="polite">
        <div className="min-w-0 rounded-2xl bg-white/[0.06] p-4 ring-1 ring-white/10">
          <p className="truncate text-[clamp(1.5rem,6vw,2.25rem)] font-semibold leading-none tracking-[-0.03em] tabular-nums">
            {fmt(hours)}
            <span className="ml-1 text-base font-medium text-slate-400">h</span>
          </p>
          <p className="mt-2 text-xs text-slate-400">spent chasing each month</p>
        </div>
        <div className="min-w-0 rounded-2xl bg-gradient-to-br from-indigo-500/25 to-emerald-500/15 p-4 ring-1 ring-indigo-300/20">
          <p className="truncate text-[clamp(1.5rem,6vw,2.25rem)] font-semibold leading-none tracking-[-0.03em] tabular-nums">
            {fmt(days)}
            <span className="ml-1 text-base font-medium text-slate-300">days</span>
          </p>
          <p className="mt-2 text-xs text-slate-300">of 8-hour workdays a year</p>
        </div>
      </div>
      <p className="relative mt-4 text-xs leading-relaxed text-slate-500">An estimate from the numbers you enter. AutoCollect sends, tracks and stops those follow-ups for you.</p>
      <ShineLink to={ctaTo} className={cn(btnInverse, "relative mt-6 w-full py-3.5")}>
        {ctaLabel} <Icon d={ICONS.arrow} className="h-4 w-4" />
      </ShineLink>
    </div>
  );
}

// ─── Bento visuals ───────────────────────────────────────────────────────────

function SequenceVisual() {
  const ref = useRef<HTMLOListElement>(null);
  const inView = useInView(ref);
  return (
    <ol ref={ref} className="relative mt-6 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-2">
      <span
        className={cn(
          "absolute left-[6px] right-[6px] top-[5px] hidden h-px origin-left bg-gradient-to-r from-sky-300 via-amber-300 to-rose-300 transition-transform duration-[1400ms] ease-out motion-reduce:transition-none sm:block",
          inView ? "scale-x-100" : "scale-x-0",
        )}
        aria-hidden="true"
      />
      {SEQUENCE.map((s, i) => (
        <li key={s.day} className="relative pl-5 sm:pl-0 sm:pt-5">
          <span
            style={{ transitionDelay: `${i * 300}ms` }}
            className={cn(
              "absolute left-0 top-0.5 h-3 w-3 rounded-full ring-4 transition-transform duration-300 motion-reduce:transition-none sm:top-0",
              s.color,
              s.ring,
              inView ? "scale-100" : "scale-0",
            )}
            aria-hidden="true"
          />
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{s.day}</p>
          <p className="mt-0.5 text-xs font-semibold text-navy">{s.tone}</p>
        </li>
      ))}
    </ol>
  );
}

function TriageVisual() {
  return (
    <div className="mt-6 space-y-2">
      {[
        { t: "Dispute", c: "bg-rose-50 text-rose-700 ring-rose-200", a: "Paused" },
        { t: "Promise to pay", c: "bg-violet-50 text-violet-700 ring-violet-200", a: "Snoozed" },
        { t: "Question", c: "bg-sky-50 text-sky-700 ring-sky-200", a: "Drafted" },
      ].map((r, i) => (
        <div
          key={r.t}
          style={{ transitionDelay: `${i * 40}ms` }}
          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 transition-transform duration-200 group-hover/spot:translate-x-1"
        >
          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1", r.c)}>{r.t}</span>
          <span className="text-[11px] font-medium text-slate-500">{r.a}</span>
        </div>
      ))}
    </div>
  );
}

function ForecastVisual() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const bars = [38, 52, 46, 64, 58, 76, 70, 88];
  return (
    <div ref={ref} className="flex h-28 items-end gap-1.5 sm:gap-2" aria-hidden="true">
      {bars.map((h, i) => (
        <div key={i} className="flex h-full flex-1 flex-col justify-end">
          <div
            className={cn(
              "origin-bottom rounded-t-md transition-transform duration-700 ease-out motion-reduce:transition-none",
              inView ? "scale-y-100" : "scale-y-0",
              i >= 6
                ? "bg-indigo-300/15 ring-1 ring-inset ring-indigo-300/40 [background-image:repeating-linear-gradient(45deg,rgba(165,180,252,0.28)_0_4px,transparent_4px_8px)]"
                : "bg-gradient-to-t from-primary to-indigo-400",
            )}
            style={{ height: `${h}%`, transitionDelay: `${i * 70}ms` }}
          />
        </div>
      ))}
    </div>
  );
}

// ─── Interactive reply demo (auto-plays until the visitor takes over) ────────

const DEMO_STEP_MS = 5200;

function ReplyDemo() {
  const [active, setActive] = useState(0);
  const [autoplay, setAutoplay] = useState(true);
  const [hovering, setHovering] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: false, margin: "0px" });
  const reduced = usePrefersReducedMotion();
  const playing = autoplay && inView && !hovering && !reduced;

  useEffect(() => {
    if (!playing) return;
    const t = window.setTimeout(() => setActive((n) => (n + 1) % REPLIES.length), DEMO_STEP_MS);
    return () => window.clearTimeout(t);
  }, [playing, active]);

  // On the swipeable phone row, keep the active card in view without moving the page.
  useEffect(() => {
    const list = listRef.current;
    const card = list?.children[active] as HTMLElement | undefined;
    if (!list || !card || list.scrollWidth <= list.clientWidth) return;
    list.scrollTo({ left: card.offsetLeft - 20, behavior: reduced ? "auto" : "smooth" });
  }, [active, reduced]);

  const r = REPLIES[active];
  const confident = r.confidence >= 80;
  const choose = (i: number) => {
    setActive(i);
    setAutoplay(false);
  };

  return (
    <div ref={ref} className="mt-10 sm:mt-14">
      {!reduced && (
        <div className="mb-4 flex justify-center lg:justify-end">
          <button
            type="button"
            onClick={() => setAutoplay((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-4 text-xs font-medium text-slate-300 transition-colors hover:border-white/20 hover:text-white"
          >
            <Icon d={autoplay ? ICONS.pause : ICONS.play} className="h-3.5 w-3.5" />
            {autoplay ? "Pause demo" : "Play demo"}
          </button>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-[1fr_1.15fr]" onPointerEnter={(e) => e.pointerType === "mouse" && setHovering(true)} onPointerLeave={() => setHovering(false)}>
        {/* Reply picker: a swipeable row on phones and tablets, a list from lg up */}
        <div
          ref={listRef}
          role="tablist"
          aria-label="Sample customer replies"
          className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] lg:mx-0 lg:flex-col lg:gap-2 lg:overflow-visible lg:px-0 lg:pb-0 [&::-webkit-scrollbar]:hidden"
        >
          {REPLIES.map((x, i) => (
            <button
              key={x.label}
              type="button"
              role="tab"
              id={`reply-tab-${i}`}
              aria-selected={i === active}
              aria-controls="reply-panel"
              onClick={() => choose(i)}
              className={cn(
                "relative w-[80%] shrink-0 snap-start overflow-hidden rounded-2xl border p-4 text-left transition-[background-color,border-color,box-shadow] duration-200 min-[480px]:w-[62%] md:w-[44%] lg:w-full",
                i === active
                  ? "border-indigo-400/40 bg-white/[0.07] shadow-[0_0_0_1px_rgba(129,140,248,0.25),0_20px_40px_-20px_rgba(79,70,229,0.6)]"
                  : "border-white/[0.07] bg-white/[0.02] hover:border-white/15 hover:bg-white/[0.04]",
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="truncate text-xs font-medium text-slate-400">{x.from}</p>
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1", x.chip)}>{x.label}</span>
              </div>
              <p className={cn("mt-2 text-sm leading-relaxed", i === active ? "text-white" : "text-slate-300")}>&ldquo;{x.quote}&rdquo;</p>
              {i === active && playing && (
                <span
                  key={`p-${active}`}
                  className="absolute inset-x-0 bottom-0 h-0.5 origin-left animate-progress bg-gradient-to-r from-indigo-400 to-emerald-400"
                  style={{ animationDuration: `${DEMO_STEP_MS}ms` }}
                  aria-hidden="true"
                />
              )}
            </button>
          ))}
        </div>

        <div
          id="reply-panel"
          role="tabpanel"
          aria-labelledby={`reply-tab-${active}`}
          className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.08] to-white/[0.02] p-5 sm:p-8"
        >
          <div className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-indigo-500/25 blur-3xl" aria-hidden="true" />
          <p className="relative text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">The customer wrote</p>
          <p
            key={`q-${active}`}
            className="relative mt-3 animate-fade rounded-2xl rounded-tl-md bg-white/[0.06] px-4 py-3.5 text-[15px] leading-relaxed text-white ring-1 ring-white/10"
          >
            &ldquo;{r.quote}&rdquo;
          </p>

          <div key={`a-${active}`} className="relative mt-6 animate-rise motion-reduce:animate-none">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-indigo-300">
                <Icon d={ICONS.spark} className="h-3.5 w-3.5" /> AI read it as
              </p>
              <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold ring-1", r.chip)}>{r.label}</span>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Confidence</span>
                <span className={cn("font-semibold tabular-nums", confident ? "text-white" : "text-amber-300")}>{r.confidence}%</span>
              </div>
              <div className="relative mt-2 h-2 rounded-full bg-white/10">
                <div
                  className={cn(
                    "h-full origin-left animate-[progress_0.8s_cubic-bezier(0.2,0.7,0.2,1)_both] rounded-full motion-reduce:animate-none",
                    confident ? "bg-gradient-to-r from-indigo-400 to-emerald-400" : "bg-gradient-to-r from-amber-500 to-amber-300",
                  )}
                  style={{ width: `${r.confidence}%` }}
                />
                <span className="absolute -top-1 bottom-[-4px] left-[80%] w-px bg-white/50" aria-hidden="true" />
              </div>
              <p className="mt-1.5 text-right text-[10px] text-slate-500">80% bar to act on its own</p>
            </div>

            <div className={cn("mt-6 rounded-2xl p-4 ring-1", r.safe ? "bg-emerald-500/[0.08] ring-emerald-400/20" : "bg-amber-500/[0.08] ring-amber-400/20")}>
              <p className={cn("flex items-center gap-2 text-sm font-semibold", r.safe ? "text-emerald-300" : "text-amber-300")}>
                <Icon d={r.safe ? ICONS.check : ICONS.eye} className="h-4 w-4" />
                {r.action}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{r.detail}</p>
            </div>
          </div>
          <p className="relative mt-6 text-[11px] text-slate-500">Sample replies. Confidence scores are illustrative.</p>
        </div>
      </div>
    </div>
  );
}

// ─── Page chrome ─────────────────────────────────────────────────────────────

const CARD =
  "h-full rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-[0_24px_60px_-30px_rgba(15,23,42,0.35)] sm:p-7";

// ─── Page ────────────────────────────────────────────────────────────────────

export function Landing() {
  // Signed-in visitors keep the page but get a way back into the app.
  const { data } = useQuery({ queryKey: ["me"], queryFn: fetchMe, retry: false, staleTime: 30_000 });
  const signedIn = Boolean(data?.user);
  const appHref = data?.user?.sessionType === "admin" ? "/admin" : "/dashboard";
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [showStickyCta, setShowStickyCta] = useState(false);
  const activeSection = useActiveSection(SECTION_IDS);
  const heroRef = useRef<HTMLElement>(null);
  const endRef = useRef<HTMLElement>(null);

  useEffect(() => {
    document.title = "AutoCollect AI — Accounts receivable on autopilot";
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Reached by direct link only: keep it out of search results.
  useEffect(() => {
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex";
    document.head.appendChild(robots);
    return () => robots.remove();
  }, []);

  // Mobile sticky CTA: visible once the hero is gone, hidden again at the closing CTA and footer.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    let heroVisible = true;
    let endVisible = false;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === heroRef.current) heroVisible = e.isIntersecting;
        if (e.target === endRef.current) endVisible = e.isIntersecting;
      }
      setShowStickyCta(!heroVisible && !endVisible);
    });
    if (heroRef.current) io.observe(heroRef.current);
    if (endRef.current) io.observe(endRef.current);
    return () => io.disconnect();
  }, []);

  // Mobile menu: lock page scroll, close on Escape and when the viewport grows to desktop.
  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    const mq = window.matchMedia("(min-width: 1024px)");
    const onMq = () => mq.matches && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    mq.addEventListener("change", onMq);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onMq);
    };
  }, [menuOpen]);

  const primaryCta = signedIn ? { to: appHref, label: "Open dashboard" } : { to: "/signup", label: "Start free" };

  return (
    <div className="min-h-screen overflow-x-clip scroll-smooth bg-white font-display text-ink antialiased [&_section]:scroll-mt-20">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:shadow"
      >
        Skip to content
      </a>

      {/* Navigation */}
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-40 pt-[env(safe-area-inset-top)] transition-[background-color,border-color] duration-300",
          scrolled || menuOpen ? "border-b border-white/10 bg-[#070A14]/85 backdrop-blur-xl" : "border-b border-transparent bg-transparent",
        )}
      >
        <nav
          className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] lg:pl-[max(2rem,env(safe-area-inset-left))] lg:pr-[max(2rem,env(safe-area-inset-right))]"
          aria-label="Main"
        >
          <Link to="/software" aria-label="AutoCollect AI home" className="shrink-0">
            <Logo light />
          </Link>
          <div className="hidden items-center gap-0.5 lg:flex">
            {NAV_LINKS.map((l) => {
              const on = activeSection === l.href.slice(1);
              return (
                <a
                  key={l.href}
                  href={l.href}
                  aria-current={on ? "true" : undefined}
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm font-medium transition-colors xl:px-3.5",
                    on ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white",
                  )}
                >
                  {l.label}
                </a>
              );
            })}
          </div>
          <div className="hidden shrink-0 items-center gap-2 lg:flex">
            {!signedIn && (
              <Link to="/login" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-200 hover:text-white">
                Sign in
              </Link>
            )}
            <Link to={primaryCta.to} className={cn(btnPrimary, "rounded-lg px-4 py-2")}>
              {primaryCta.label}
            </Link>
          </div>
          <button
            type="button"
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-lg text-white lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <Icon d={menuOpen ? ICONS.x : "M4 7h16M4 12h16M4 17h16"} className="h-6 w-6" />
          </button>
        </nav>
      </header>

      {menuOpen && (
        <div
          id="mobile-menu"
          className="fixed inset-x-0 bottom-0 z-40 top-[calc(4rem+env(safe-area-inset-top))] animate-fade overflow-y-auto overscroll-contain border-t border-white/10 bg-[#070A14] px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2 lg:hidden"
        >
          <div className="mx-auto flex max-w-lg flex-col">
            {NAV_LINKS.map((l, i) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setMenuOpen(false)}
                style={{ animationDelay: `${i * 40}ms` }}
                className="flex min-h-[52px] animate-rise items-center justify-between border-b border-white/[0.06] text-lg font-medium text-white motion-reduce:animate-none"
              >
                {l.label}
                <Icon d={ICONS.arrow} className="h-4 w-4 text-slate-500" />
              </a>
            ))}
            <div className="mt-6 grid gap-3 min-[400px]:grid-cols-2">
              {!signedIn && (
                <Link to="/login" className={cn(btnOnDark, "py-3.5")}>
                  Sign in
                </Link>
              )}
              <Link to={primaryCta.to} className={cn(btnPrimary, "py-3.5", signedIn && "min-[400px]:col-span-2")}>
                {primaryCta.label}
              </Link>
            </div>
            <p className="mt-6 text-center text-xs text-slate-500">Free up to 25 open invoices · No card needed</p>
          </div>
        </div>
      )}

      <main id="main">
        {/* Hero */}
        <section ref={heroRef} className="relative overflow-hidden bg-[#070A14] pt-[calc(4rem+env(safe-area-inset-top))]">
          <Aurora />
          <div className="relative mx-auto max-w-6xl px-5 lg:px-8 pb-16 pt-10 sm:pb-24 sm:pt-20 lg:pt-24 [@media(max-height:500px)]:pt-6">
            <div className="mx-auto max-w-5xl text-center">
              <a
                href="#replies"
                className="inline-flex max-w-full animate-rise items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3 text-xs font-medium text-slate-300 backdrop-blur transition-colors hover:border-white/20 motion-reduce:animate-none"
              >
                <span className="shrink-0 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                  New
                </span>
                <span className="truncate">
                  AI reply triage<span className="hidden min-[400px]:inline"> with human review</span>
                </span>
                <Icon d={ICONS.arrow} className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              </a>
              <h1
                style={{ animationDelay: "80ms" }}
                className="mt-6 animate-rise text-balance text-[clamp(2.15rem,7.4vw,4.6rem)] font-semibold leading-[1.04] tracking-[-0.035em] text-white motion-reduce:animate-none sm:mt-7 [@media(max-height:500px)]:text-[clamp(2rem,5vw,3rem)]"
              >
                Stop chasing invoices.
                <span className="block bg-gradient-to-r from-indigo-300 via-sky-300 to-emerald-300 bg-clip-text pb-1 text-transparent">Run collections on autopilot.</span>
              </h1>
              <p
                style={{ animationDelay: "160ms" }}
                className="mx-auto mt-6 max-w-2xl animate-rise text-pretty text-base leading-relaxed text-slate-400 motion-reduce:animate-none sm:mt-7 sm:text-xl"
              >
                AutoCollect sends well-timed reminder emails with a one-click payment link when you connect Stripe, <Marker>reads every reply with AI</Marker>, and gives your finance team one place to work
                disputes, promises, cash and credit.
              </p>
              <div
                style={{ animationDelay: "240ms" }}
                className="mx-auto mt-8 flex max-w-sm animate-rise flex-col gap-3 motion-reduce:animate-none min-[480px]:max-w-none min-[480px]:flex-row min-[480px]:justify-center sm:mt-10"
              >
                <ShineLink to={primaryCta.to} className={cn(btnInverse, "px-6 py-3.5")}>
                  {primaryCta.label} <Icon d={ICONS.arrow} className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </ShineLink>
                <a href="#how-it-works" className={cn(btnOnDark, "px-6 py-3.5")}>
                  See how it works
                </a>
              </div>
              <ul
                style={{ animationDelay: "320ms" }}
                className="mt-7 flex animate-rise flex-wrap justify-center gap-x-5 gap-y-2 text-[13px] text-slate-400 motion-reduce:animate-none sm:gap-x-6 sm:text-sm"
              >
                {["Free up to 25 open invoices", "No card, no demo call", "Live in minutes"].map((t) => (
                  <li key={t} className="inline-flex items-center gap-2">
                    <Icon d={ICONS.check} className="h-4 w-4 text-emerald-400" /> {t}
                  </li>
                ))}
              </ul>
              <LiveTicker />
            </div>

            <div style={{ animationDelay: "420ms" }} className="mt-12 animate-rise motion-reduce:animate-none sm:mt-16 lg:mt-20">
              <AppPreview />
            </div>
          </div>

          {/* Integrations */}
          <div className="relative border-t border-white/[0.07]">
            <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-5 lg:px-8 py-8 md:flex-row md:justify-between md:gap-5 md:py-9">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Brings invoices in from</p>
              <ul className="grid grid-cols-2 gap-x-8 gap-y-3 text-center text-base font-semibold tracking-tight text-slate-400 min-[520px]:flex min-[520px]:flex-wrap min-[520px]:justify-center sm:gap-x-12 sm:text-lg">
                {["Stripe", "QuickBooks Online", "CSV import"].map((n) => (
                  <li key={n} className="transition-colors hover:text-white">
                    {n}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Facts band */}
        <section aria-label="At a glance" className="border-b border-slate-200 bg-white">
          <dl className="mx-auto grid max-w-6xl grid-cols-2 px-5 lg:px-8 lg:grid-cols-4 lg:divide-x lg:divide-slate-200">
            {[
              { node: <CountUp to={4} suffix=" steps" duration={800} />, l: "in the default reminder sequence, every one editable" },
              { node: <CountUp to={80} suffix="%" />, l: "AI confidence required before it acts on its own" },
              { node: <CountUp to={5} suffix=" roles" duration={900} />, l: "from owner to viewer, deciding who can send and approve" },
              { node: <CountUp to={0} prefix="$" />, l: "to start, with up to 25 open invoices on the free plan" },
            ].map((f, i) => (
              <Reveal
                key={f.l}
                delay={i * 70}
                className={cn("py-8 sm:py-10 lg:px-8 lg:first:pl-0", i % 2 === 1 ? "pl-4 sm:pl-6" : "pr-4 sm:pr-6", i < 2 && "border-b border-slate-200 lg:border-b-0")}
              >
                <dt className="sr-only">{f.l}</dt>
                <dd>
                  <p className="bg-gradient-to-br from-navy to-indigo-700 bg-clip-text text-[clamp(1.75rem,6vw,2.25rem)] font-semibold tracking-[-0.03em] text-transparent">
                    {f.node}
                  </p>
                  <p className="mt-2 max-w-[15rem] text-[13px] leading-relaxed text-slate-500 sm:text-sm">{f.l}</p>
                </dd>
              </Reveal>
            ))}
          </dl>
        </section>

        {/* The cost of chasing */}
        <section className="bg-white py-20 sm:py-28">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
            <div>
              <SectionHeading
                align="left"
                eyebrow="Sound familiar?"
                title={
                  <>
                    Chasing payments is <span className="text-rose-500">unpaid work</span> nobody signed up for.
                  </>
                }
                lead="Every overdue invoice turns into reminders to write, replies to read and a spreadsheet to update. Here is what changes."
              />
              <div className="mt-8">
                <PainList />
              </div>
            </div>
            <Reveal delay={120}>
              <ChaseCalculator ctaTo={primaryCta.to} ctaLabel={signedIn ? "Open dashboard" : "Get that time back, start free"} />
            </Reveal>
          </div>
        </section>

        {/* Platform (bento) */}
        <section id="platform" className="relative bg-[#F6F7FB] py-20 sm:py-32">
          <div className="mx-auto max-w-6xl px-5 lg:px-8">
            <SectionHeading
              eyebrow="The platform"
              title={<>Everything between &ldquo;invoice sent&rdquo; and &ldquo;cash in the bank&rdquo;</>}
              lead="One workspace for the whole receivables cycle, from the first reminder to the reconciled payment."
            />
            <div className="mt-12 grid gap-4 sm:mt-16 md:grid-cols-2 lg:grid-cols-6">
              <Reveal className="md:col-span-2 lg:col-span-4">
                <Spotlight className={CARD}>
                  <div className="absolute -right-20 -top-20 -z-10 h-56 w-56 rounded-full bg-indigo-100/70 blur-3xl" aria-hidden="true" />
                  <FeatureTitle
                    icon={ICONS.mail}
                    title="Automated dunning"
                    body="Multi-step email sequences sent in your customer’s working hours, with a one-click payment link when Stripe is connected."
                  />
                  <SequenceVisual />
                </Spotlight>
              </Reveal>
              <Reveal delay={80} className="lg:col-span-2">
                <Spotlight className={CARD}>
                  <FeatureTitle icon={ICONS.spark} title="AI reply triage" body="Replies are classified and a response is drafted for you to approve." />
                  <TriageVisual />
                </Spotlight>
              </Reveal>
              {[
                { icon: ICONS.list, title: "Collector worklist", body: "A daily queue ranked by risk, with disputes, promises, tasks and saved filters so nothing slips." },
                { icon: ICONS.cash, title: "Cash application", body: "Import bank receipts, get suggested matches to open invoices and apply payments in a couple of clicks." },
                {
                  icon: ICONS.gauge,
                  title: "Credit management",
                  body: "Set credit limits per customer, review accounts that need attention and hold reminders on accounts on hold.",
                },
              ].map((f, i) => (
                <Reveal key={f.title} delay={i * 80} className="lg:col-span-2">
                  <Spotlight className={CARD}>
                    <FeatureTitle icon={f.icon} title={f.title} body={f.body} />
                  </Spotlight>
                </Reveal>
              ))}
              <Reveal className="md:col-span-2 lg:col-span-6">
                <Spotlight dark className="h-full rounded-3xl bg-[#0B1020] p-6 text-white sm:p-7">
                  <div className="absolute -left-20 bottom-0 -z-10 h-64 w-96 rounded-full bg-indigo-600/30 blur-3xl" aria-hidden="true" />
                  <div className="grid items-center gap-8 md:grid-cols-[1fr_1.2fr]">
                    <div>
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-indigo-200 ring-1 ring-white/10">
                        <Icon d={ICONS.chart} />
                      </span>
                      <h3 className="mt-5 text-xl font-semibold tracking-tight">Forecast &amp; analytics</h3>
                      <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">
                        Expected cash by week or month, DSO, collection effectiveness, aging and promise-kept rates, so the month-end number is not a surprise.
                      </p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>Expected cash by week</span>
                        <span className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-sm bg-indigo-400" /> Collected
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-sm bg-indigo-300/40 ring-1 ring-indigo-300/60" /> Forecast
                          </span>
                        </span>
                      </div>
                      <ForecastVisual />
                    </div>
                  </div>
                </Spotlight>
              </Reveal>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="bg-white py-20 sm:py-32">
          <div className="mx-auto max-w-6xl px-5 lg:px-8">
            <SectionHeading
              eyebrow="How it works"
              title="Set it up once. It follows up until the invoice is paid."
              lead="Three steps, and you approve every word before anything is sent."
            />
            <ol className="relative mt-12 grid gap-10 sm:mt-16 md:grid-cols-3 md:gap-6">
              <span className="absolute left-[16%] right-[16%] top-6 hidden h-px bg-gradient-to-r from-indigo-200 via-violet-200 to-emerald-200 md:block" aria-hidden="true" />
              {[
                {
                  title: "Connect your invoices",
                  body: "Connect Stripe or QuickBooks and open invoices import and stay in sync. Prefer a spreadsheet? Upload a CSV; re-uploading updates what is already there.",
                },
                {
                  title: "Approve your reminders",
                  body: "You start with four ready-made templates. Edit the wording and timing to match your brand, then approve them. Nothing sends until you do.",
                },
                {
                  title: "Let it run",
                  body: "Reminders go out on schedule, with a payment link when Stripe is connected. Replies are read and routed. The moment an invoice is paid, its sequence stops.",
                },
              ].map((s, i) => (
                <Reveal as="li" key={s.title} delay={i * 120} className="relative flex gap-4 text-left md:block md:text-center">
                  <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-base font-semibold text-white shadow-[0_10px_30px_-10px_rgba(99,102,241,0.8)] md:mx-auto">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-lg font-semibold tracking-tight text-navy md:mt-6">{s.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 md:mx-auto md:max-w-xs">{s.body}</p>
                  </div>
                </Reveal>
              ))}
            </ol>

            {/* The default sequence */}
            <Reveal className="mt-16 overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-5 sm:mt-20 sm:p-10">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Out of the box</p>
                  <h3 className="mt-2 text-xl font-semibold tracking-tight text-navy">The default sequence</h3>
                </div>
                <p className="text-sm text-slate-500">Polite first, firmer later. Every step is editable.</p>
              </div>
              <ol className="relative mt-8 grid gap-6 sm:mt-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
                <span className="absolute left-[6px] top-2 hidden h-px w-[calc(100%-12px)] bg-gradient-to-r from-sky-300 via-amber-300 to-rose-300 lg:block" aria-hidden="true" />
                <span className="absolute bottom-2 left-[6.5px] top-2 w-px bg-gradient-to-b from-sky-300 via-amber-300 to-rose-300 sm:hidden" aria-hidden="true" />
                {SEQUENCE.map((s) => (
                  <li key={s.day} className="relative pl-7 lg:pl-0 lg:pt-8">
                    <span className={cn("absolute left-0 top-1.5 h-3.5 w-3.5 rounded-full ring-[5px] lg:top-0", s.color, s.ring)} aria-hidden="true" />
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{s.day}</p>
                    <p className="mt-1 text-sm font-semibold text-navy">{s.tone}</p>
                    <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-transform duration-200 hover:-translate-y-0.5">
                      <p className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                        <Icon d={ICONS.mail} className="h-3 w-3" /> Subject
                      </p>
                      <p className="mt-1 text-[13px] leading-snug text-slate-700">{s.subject}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Reveal>
          </div>
        </section>

        {/* Reply handling */}
        <section id="replies" className="relative overflow-hidden bg-[#070A14] py-20 sm:py-32">
          <Aurora className="opacity-70" />
          <div className="relative mx-auto max-w-6xl px-5 lg:px-8">
            <SectionHeading
              light
              eyebrow="AI reply handling"
              title="Reminder tools send. This one also listens."
              lead={
                <>
                  When a customer replies, AutoCollect reads it, sorts it and acts on it, and <Marker>hands the decision to a person when it is not sure</Marker>. Pick a reply to
                  see what happens.
                </>
              }
            />
            <ReplyDemo />
          </div>
        </section>

        {/* Security */}
        <section id="security" className="bg-white py-20 sm:py-32">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 lg:px-8 lg:grid-cols-[0.9fr_1.4fr] lg:gap-14">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <SectionHeading
                align="left"
                eyebrow="Security & control"
                title="Built for finance data from the database up"
                lead="The controls a finance or IT reviewer asks about first are part of the product, not an add-on."
              />
              <Reveal className="mt-8 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white">
                  <Icon d={ICONS.shield} />
                </span>
                <p className="text-sm text-emerald-900">Every workspace is isolated by Postgres row-level security, enforced on every query.</p>
              </Reveal>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { icon: ICONS.layers, title: "Tenant isolation", body: "Every workspace is separated by Postgres row-level security, enforced on every query." },
                { icon: ICONS.key, title: "Two-factor sign-in", body: "Authenticator-app codes with recovery codes, plus Google sign-in and per-device session revocation." },
                { icon: ICONS.team, title: "Role-based access", body: "Owner, admin, manager, collector and viewer roles decide who can send, edit and approve." },
                { icon: ICONS.list, title: "Activity log", body: "Every reminder, reply and change is recorded, so you can see who did what and when." },
                { icon: ICONS.shield, title: "Encrypted credentials", body: "Integration tokens are encrypted at rest and passwords are hashed with argon2id." },
                { icon: ICONS.globe, title: "Privacy tooling", body: "Export a workspace’s data or delete it on request, with no advertising or tracking cookies." },
              ].map((f, i) => (
                <Reveal key={f.title} delay={(i % 2) * 80}>
                  <Spotlight className="h-full rounded-2xl border border-slate-200 bg-white p-6 transition-colors hover:border-indigo-200">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy text-indigo-200 transition-transform duration-300 group-hover/spot:-rotate-6 group-hover/spot:scale-105">
                      <Icon d={f.icon} />
                    </span>
                    <h3 className="mt-4 text-base font-semibold text-navy">{f.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{f.body}</p>
                  </Spotlight>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Details */}
        <section className="border-y border-slate-200 bg-[#F6F7FB] py-20 sm:py-32">
          <div className="mx-auto max-w-6xl px-5 lg:px-8">
            <SectionHeading eyebrow="The details" title="Considerate by design" lead="The small rules that keep automated follow-up from feeling automated." />
            <div className="mt-12 grid gap-4 sm:mt-16 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  icon: ICONS.clock,
                  title: "Their working hours",
                  body: "Choose the timezone and send hour and skip weekends, so reminders arrive at the start of your customer’s day.",
                },
                { icon: ICONS.globe, title: "Their currency", body: "Each invoice is tracked and chased in the currency it was issued in, whatever its source." },
                { icon: ICONS.link, title: "One click to pay", body: "Connect Stripe and every reminder carries a payment link, so settling the invoice takes less effort than replying to it." },
                {
                  icon: ICONS.stop,
                  title: "Stops when they pay",
                  body: "Payment in Stripe, a completed payment link, a zero QuickBooks balance, a matched bank receipt or “Mark paid” ends the sequence.",
                },
                {
                  icon: ICONS.layers,
                  title: "Never a pile-on",
                  body: "Reminders are at least about a day apart, and a long-overdue import gets one relevant message, not four at once.",
                },
                { icon: ICONS.mail, title: "Bad addresses handled", body: "Hard bounces, spam complaints and unsubscribes pause the invoice instead of sending into the void." },
              ].map((f, i) => (
                <Reveal key={f.title} delay={(i % 3) * 80}>
                  <Spotlight className="flex h-full gap-4 rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 transition-shadow hover:shadow-[0_18px_40px_-28px_rgba(15,23,42,0.4)] sm:p-6">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Icon d={f.icon} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-navy">{f.title}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{f.body}</p>
                    </div>
                  </Spotlight>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Comparison */}
        <section className="bg-white py-20 sm:py-32">
          <div className="mx-auto max-w-5xl px-5">
            <SectionHeading
              eyebrow="How it compares"
              title="More than a reminder. Less overhead than a finance suite."
              lead="Enterprise receivables suites are sold on demo calls and long rollouts. Built-in invoice reminders send and hope. AutoCollect sits in between."
            />

            {/* Phones: one card per capability */}
            <div className="mt-10 space-y-3 md:hidden">
              {COMPARISON.map(([cap, hand, basic, ours], i) => (
                <Reveal key={cap} delay={(i % 3) * 60} className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-sm font-semibold text-navy">{cap}</p>
                  <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
                    <dt className="text-slate-400">By hand</dt>
                    <dd className="text-slate-600">{hand}</dd>
                    <dt className="text-slate-400">Built-in</dt>
                    <dd className="text-slate-600">{basic}</dd>
                    <dt className="font-semibold text-primary">AutoCollect</dt>
                    <dd className="inline-flex items-center gap-1.5 font-semibold text-navy">
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                        <Icon d={ICONS.check} className="h-2.5 w-2.5" />
                      </span>
                      {ours}
                    </dd>
                  </dl>
                </Reveal>
              ))}
            </div>

            {/* Tablet and up: table */}
            <Reveal className="mt-14 hidden overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_24px_60px_-40px_rgba(15,23,42,0.4)] md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                    <th scope="col" className="px-5 py-5 font-semibold lg:px-6">
                      <span className="sr-only">Capability</span>
                    </th>
                    <th scope="col" className="px-5 py-5 font-semibold lg:px-6">
                      Chasing by hand
                    </th>
                    <th scope="col" className="px-5 py-5 font-semibold lg:px-6">
                      Built-in invoice reminders
                    </th>
                    <th scope="col" className="bg-navy px-5 py-5 font-semibold text-white lg:px-6">
                      <span className="inline-flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> AutoCollect AI
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {COMPARISON.map(([cap, hand, basic, ours]) => (
                    <tr key={cap} className="transition-colors hover:bg-slate-50/60">
                      <th scope="row" className="px-5 py-4 font-medium text-navy lg:px-6">
                        {cap}
                      </th>
                      <td className="px-5 py-4 text-slate-500 lg:px-6">{hand}</td>
                      <td className="px-5 py-4 text-slate-500 lg:px-6">{basic}</td>
                      <td className="bg-indigo-50/60 px-5 py-4 font-semibold text-navy lg:px-6">
                        <span className="inline-flex items-center gap-2">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                            <Icon d={ICONS.check} className="h-3 w-3" />
                          </span>
                          {ours}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Reveal>
            <p className="mt-4 text-center text-xs text-slate-500">
              &ldquo;Built-in invoice reminders&rdquo; describes the reminder settings typical of invoicing tools; features vary by product.
            </p>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="border-t border-slate-200 bg-[#F6F7FB] py-20 sm:py-32">
          <div className="mx-auto max-w-6xl px-5 lg:px-8">
            <SectionHeading
              eyebrow="Pricing"
              title="Start free. Upgrade when it is paying for itself."
              lead="One reminder sent uses one credit. Change or cancel your plan at any time."
            />
            <div className="mt-12 grid items-stretch gap-4 sm:mt-16 sm:grid-cols-2 lg:grid-cols-4">
              {PLANS.map((p, i) => (
                <Reveal key={p.name} delay={i * 70} className={cn("h-full", p.featured && "lg:-my-3")}>
                  {p.featured ? (
                    // Featured plan: a slowly rotating gradient border.
                    <div className="relative h-full overflow-hidden rounded-3xl p-px shadow-[0_40px_80px_-30px_rgba(79,70,229,0.7)]">
                      <div
                        className="absolute left-1/2 top-1/2 aspect-square w-[250%] -translate-x-1/2 -translate-y-1/2 animate-spin-slow bg-[conic-gradient(from_0deg,rgba(129,140,248,0.25)_0deg,rgba(129,140,248,0.25)_240deg,#818cf8_300deg,#34d399_340deg,rgba(129,140,248,0.25)_360deg)] motion-reduce:animate-none"
                        aria-hidden="true"
                      />
                      <PlanCard plan={p} signedIn={signedIn} />
                    </div>
                  ) : (
                    <PlanCard plan={p} signedIn={signedIn} />
                  )}
                </Reveal>
              ))}
            </div>
            <Reveal className="mx-auto mt-12 flex max-w-3xl flex-col items-start gap-4 rounded-3xl border border-emerald-200 bg-emerald-50/70 p-6 sm:flex-row sm:items-center sm:gap-6 sm:p-7">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-[0_10px_30px_-10px_rgba(16,185,129,0.8)]">
                <Icon d={ICONS.shield} className="h-6 w-6" />
              </span>
              <div>
                <p className="text-lg font-semibold text-navy">Paid 2 weeks faster in 60 days, or 3 months free.</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">
                  Set your usual days-to-pay when you start. If invoices AutoCollect chases aren’t paid at least 14 days faster within 60 days, your next 3 months on
                  Growth or Pro are free.{" "}
                  <a href="#faq" className="font-medium text-primary underline-offset-2 hover:underline">
                    How it’s measured
                  </a>
                </p>
              </div>
            </Reveal>
            <p className="mt-8 text-center text-sm text-slate-500">Every account starts on Starter. Growth and Pro are billed monthly through Stripe. Done for you is invoiced directly.</p>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="bg-white py-20 sm:py-32">
          <div className="mx-auto grid max-w-5xl gap-10 px-5 lg:grid-cols-[0.8fr_1.4fr] lg:gap-12">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <SectionHeading align="left" eyebrow="FAQ" title="Questions people ask first" lead="Anything else? Email us and a person will answer." />
            </div>
            <Reveal className="divide-y divide-slate-200 border-y border-slate-200">
              {FAQS.map((f) => (
                <details key={f.q} className="group">
                  <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 py-5 text-[15px] font-semibold text-navy transition-colors hover:text-primary sm:gap-6 sm:text-base [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-all group-open:rotate-45 group-open:bg-primary group-open:text-white"
                      aria-hidden="true"
                    >
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                        <path d="M12 5v14M5 12h14" />
                      </svg>
                    </span>
                  </summary>
                  <p className="animate-fade pb-6 pr-2 text-sm leading-relaxed text-slate-600 sm:pr-12">{f.a}</p>
                </details>
              ))}
            </Reveal>
          </div>
        </section>

        {/* Closing call to action */}
        <section ref={endRef} className="bg-white px-5 pb-20 sm:pb-32">
          <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-[1.75rem] bg-[#070A14] px-5 py-16 text-center sm:rounded-[2rem] sm:px-12 sm:py-24">
            <Aurora />
            <h2 className="relative mx-auto max-w-3xl text-balance text-[clamp(2rem,6vw,3.75rem)] font-semibold leading-[1.05] tracking-[-0.035em] text-white">
              Your next overdue invoice can <span className="bg-gradient-to-r from-indigo-300 via-sky-300 to-emerald-300 bg-clip-text text-transparent">chase itself.</span>
            </h2>
            <p className="relative mx-auto mt-6 max-w-xl text-base text-slate-400 sm:text-lg">
              Import your open invoices, approve four emails and let AutoCollect do the following up.
            </p>
            <div className="relative mx-auto mt-10 flex max-w-sm flex-col gap-3 min-[480px]:max-w-none min-[480px]:flex-row min-[480px]:justify-center">
              <ShineLink to={primaryCta.to} className={cn(btnInverse, "px-6 py-3.5")}>
                {primaryCta.label} <Icon d={ICONS.arrow} className="h-4 w-4" />
              </ShineLink>
              {!signedIn && (
                <Link to="/login" className={cn(btnOnDark, "px-6 py-3.5")}>
                  Sign in
                </Link>
              )}
            </div>
            <p className="relative mt-6 text-xs text-slate-500">Free up to 25 open invoices · No card · No demo call</p>
          </Reveal>
        </section>
      </main>

      <SiteFooter links={NAV_LINKS} homeTo="/software" dark />

      {/* Mobile and tablet sticky call to action */}
      {showStickyCta && !menuOpen && (
        <div className="fixed inset-x-0 bottom-0 z-30 animate-slide-up border-t border-white/10 bg-[#070A14]/90 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-3 backdrop-blur-xl motion-reduce:animate-none lg:hidden">
          <div className="mx-auto flex max-w-lg items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{signedIn ? "Back to your workspace" : "Stop chasing invoices"}</p>
              <p className="truncate text-xs text-slate-400">{signedIn ? "Your dashboard is one tap away" : "Free up to 25 open invoices"}</p>
            </div>
            <ShineLink to={primaryCta.to} className={cn(btnPrimary, "shrink-0 px-5 py-2.5")}>
              {primaryCta.label}
            </ShineLink>
          </div>
        </div>
      )}
    </div>
  );
}

function PlanCard({ plan: p, signedIn }: { plan: Plan; signedIn: boolean }) {
  return (
    <div
      className={cn(
        "relative flex h-full flex-col p-6 sm:p-7",
        p.featured
          ? "rounded-[calc(1.5rem-1px)] bg-[#0B1020] text-white lg:py-10"
          : "rounded-3xl border border-slate-200 bg-white transition-shadow hover:shadow-[0_24px_50px_-30px_rgba(15,23,42,0.35)]",
      )}
    >
      {p.featured && <div className="pointer-events-none absolute -top-16 right-0 h-40 w-40 rounded-full bg-indigo-500/40 blur-3xl" aria-hidden="true" />}
      <div className="relative flex items-center justify-between gap-2">
        <h3 className={cn("text-base font-semibold", p.featured ? "text-white" : "text-navy")}>{p.name}</h3>
        {p.featured && <span className="rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 px-2.5 py-0.5 text-[11px] font-semibold text-white">Most popular</span>}
      </div>
      <p className="relative mt-5 flex items-baseline gap-1">
        <span className={cn("text-5xl font-semibold tracking-[-0.04em]", p.featured ? "text-white" : "text-navy")}>${p.price}</span>
        <span className={cn("text-sm", p.featured ? "text-slate-400" : "text-slate-500")}>{p.unit ?? "/ month"}</span>
      </p>
      <p className={cn("relative mt-2 text-sm", p.featured ? "text-slate-400" : "text-slate-500")}>{p.blurb}</p>
      <div className={cn("relative my-6 h-px", p.featured ? "bg-white/10" : "bg-slate-200")} />
      <ul className={cn("relative flex-1 space-y-3 text-sm", p.featured ? "text-slate-200" : "text-slate-700")}>
        {p.features.map((f) => (
          <li key={f} className="flex items-start gap-2.5">
            <span
              className={cn(
                "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
                p.featured ? "bg-emerald-400/20 text-emerald-300" : "bg-emerald-50 text-emerald-600",
              )}
            >
              <Icon d={ICONS.check} className="h-3 w-3" />
            </span>
            {f}
          </li>
        ))}
      </ul>
      {p.contact ? (
        <a
          href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Done-for-you invoice follow-up")}`}
          className={cn(btnGhost, "relative mt-8 w-full py-3")}
        >
          {p.cta}
        </a>
      ) : (
        <Link to={signedIn ? "/settings?tab=billing" : "/signup"} className={cn(p.featured ? btnInverse : btnGhost, "relative mt-8 w-full py-3")}>
          {signedIn ? "Manage plan" : p.cta}
        </Link>
      )}
    </div>
  );
}

function FeatureTitle({ icon, title, body }: { icon: string; title: string; body: string }) {
  return (
    <div className="relative">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-50 to-violet-50 text-primary ring-1 ring-indigo-100 transition-transform duration-300 group-hover/spot:-rotate-6 group-hover/spot:scale-105">
        <Icon d={icon} />
      </span>
      <h3 className="mt-5 text-lg font-semibold tracking-tight text-navy">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{body}</p>
    </div>
  );
}
